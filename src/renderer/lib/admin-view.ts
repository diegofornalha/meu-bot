/**
 * Variante: admin. Textos e linhas da página "Suporte" do meu-bot-admin e do seletor de pessoas, sem DOM.
 * Puro: testável com node --test. O desenho fica em admin/suporte-page.ts e admin/picker-chrome.ts.
 */
import type { Abertura, AdminAction, AdminHealth, ChaveDeAcesso, LicenseDevice, LicenseView, PrepararVisao, MedidorDaBox, MedidorVisao, ElasticaVisao, ElasticaModo, SupportPerson, SupportProgress, UsuariosVisao } from "../../shared/ipc";
import { tutorialNumber } from "./tutoriais.js";
import { tam, toneEspaco } from "./espaco.js";

/** Preparar máquina: um item por linha; ok → ✓, falta → ✗ com o detalhe, humano → • com o que a pessoa faz. */
export function linhasPreparar(v: Pick<PrepararVisao, "itens">): HealthLine[] {
  return v.itens.map((i) => { const l: HealthLine = { text: i.titulo, ok: i.estado === "ok" ? true : i.estado === "falta" ? false : null }; if (i.detalhe !== "") l.step = ` · ${i.detalhe}`; return l; });
}

/** Backend de uma box atrás do que o app traz: sem versão gravada conta como antigo; compara número a número (1.10 > 1.9). */
export function backendAtras(instalada: string | null, doApp: string | null): boolean {
  if (doApp === null) return false;
  if (instalada === null) return true;
  const a = instalada.split(".").map(Number); const b = doApp.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] ?? 0; const y = b[i] ?? 0; if (x !== y) return x < y; }
  return false;
}

/** Limite de disco de uma conta em % do disco principal, arredondado; null = sem limite ou disco não lido. */
export const pctDe = (limiteKb: number | null, discoKb: number | null): number | null => (limiteKb === null || discoKb === null || discoKb === 0 ? null : Math.round((limiteKb * 100) / discoKb));
/**
 * O texto do campo "% do disco" de uma conta, o mesmo para mostrar e para Salvar: o rascunho digitado ou, sem ele, o %
 * atual. Vazio = sem limite. Antes o Salvar lia só o rascunho: salvar sem editar (como a dica "sem folga" manda) zerava o limite.
 */
export const textoDoLimite = (rascunho: string | undefined, limiteKb: number | null, discoKb: number | null): string => {
  if (rascunho !== undefined) return rascunho;
  const pct = pctDe(limiteKb, discoKb);
  return pct === null ? "" : String(pct);
};

export const ADMIN_ACTIONS: readonly { id: AdminAction; label: string; confirm: string }[] = [
  { id: "install-backend", label: "Instalar o backend do meu-bot", confirm: "Confirmar? instala na conta dela (porta livre escolhida sozinha)" },
  { id: "restart-gateway", label: "Reiniciar o gateway do WhatsApp", confirm: "Confirmar? o WhatsApp dela cai por ~1 min" },
  { id: "restart-backend", label: "Reiniciar o backend do meu-bot", confirm: "Confirmar? conversas em andamento caem" },
  { id: "transcription", label: "Ativar a transcrição de áudio", confirm: "Confirmar? baixa ~500 MB na máquina dela" },
  { id: "transcription-off", label: "Desativar a transcrição de áudio", confirm: "Confirmar? o agente dela deixa de entender áudios" },
  { id: "support-off", label: "Desligar o suporte desta pessoa", confirm: "Confirmar? o seu acesso a esta máquina acaba agora" },
  { id: "support-on", label: "Religar o suporte deste Mac", confirm: "Confirmar? o admin volta a entrar neste Mac" },
];

/** Uma linha da lista de saúde/progresso: ✓ (ok), ✗ (bad) ou • (null). */
export interface HealthLine { text: string; ok: boolean | null; step?: string }

/** MB → "12 GB" / "820 MB" (uma casa só abaixo de 10 GB). */
export const gb = (mb: number): string => (mb >= 10_240 ? `${Math.round(mb / 1024)} GB` : mb >= 1024 ? `${(mb / 1024).toFixed(1).replace(".", ",")} GB` : `${Math.round(mb)} MB`);

/** "este Mac": o backend é o de cada app aberto; nenhum aberto não é defeito (sobe quando um abrir). */
export function linhaAppsDoMac(apps: readonly { nome: string; porta: number; noAr: boolean }[]): HealthLine {
  const noAr = apps.filter((a) => a.noAr);
  return noAr.length > 0
    ? { text: `backend dos apps no ar: ${noAr.map((a) => `${a.nome} (${a.porta})`).join(", ")}`, ok: true }
    : { text: "nenhum app meu-bot aberto: o backend de cada app sobe quando ele abre", ok: null };
}
export function healthLines(h: AdminHealth, fmtPhone: (digits: string | null) => string): HealthLine[] {
  const p = h.probe;
  const lines: HealthLine[] = [];
  // Versão e última abertura do app dela ficam nos devices da licença (cada app se apresenta ao abrir), não aqui.
  lines.push(
    { text: p.reachable ? `entra por SSH (${p.user ?? "?"} · ${p.os ?? "?"})` : `não entra por SSH: ${p.error ?? "sem detalhes"}`, ok: p.reachable },
    h.appsDoMac !== undefined ? linhaAppsDoMac(h.appsDoMac) : { text: p.backendListening ? "backend do meu-bot no ar" : p.backendInstalled ? "backend instalado mas parado" : "sem o backend do meu-bot", ok: p.backendListening },
    { text: p.claudeLoggedIn ? "Claude Code logado" : "Claude Code deslogado", ok: p.claudeLoggedIn },
    p.statusLine ? { text: "status line instalada", ok: true }
      : p.statusLineAlheia === true ? { text: "status line de outra origem: aparece no terminal, mas os limites do Claude não chegam ao meu-bot", ok: null }
        : { text: "sem status line", ok: false },
  );
  // Disco da home e memória (como o Rambox mede): o whisper baixa ~500 MB e o OpenClaw enche de transcripts.
  if (typeof p.diskTotalMb === "number" && p.diskTotalMb > 0 && typeof p.diskFreeMb === "number") {
    lines.push({ text: `disco: ${gb(p.diskFreeMb)} livres de ${gb(p.diskTotalMb)}${p.diskFreeMb < 2048 ? " · pouco espaço" : ""}`, ok: p.diskFreeMb >= 2048 });
  }
  // Memória "apertada" com a mesma régua do vigia do backend (saude-maquina.js: menos de 10% livre) ou abaixo de 512 MB.
  if (typeof p.memTotalMb === "number" && p.memTotalMb > 0 && typeof p.memFreeMb === "number") {
    const apertada = p.memFreeMb < 512 || p.memFreeMb / p.memTotalMb < 0.1;
    const swap = p.swapTotalMb === 0 ? " · sem swap" : typeof p.swapTotalMb === "number" && typeof p.swapFreeMb === "number" ? ` · swap ${gb(p.swapFreeMb)} livres` : "";
    lines.push({ text: `memória: ${gb(p.memFreeMb)} livres de ${gb(p.memTotalMb)}${swap}${apertada ? " · apertada" : ""}`, ok: apertada ? false : null });
  }
  // Alerta do vigia (o backend já avisou o dono pelo WhatsApp): a box dela no limite, memória da máquina acabando por 90 s, disco cheio ou travando.
  if (p.backendAlerta !== null && p.backendAlerta !== undefined) {
    lines.push({ text: p.backendAlerta === "box" ? "vigia: a box dela está no limite de RAM/CPU (a pessoa foi avisada): aumente a RAM máx na aba Usuários ou veja o que pesa" : p.backendAlerta === "memoria" ? "vigia: memória quase no fim (a pessoa foi avisada)" : p.backendAlerta === "disco" ? "vigia: disco quase cheio (a pessoa foi avisada)" : "vigia: o backend está travando (a pessoa foi avisada)", ok: false });
  }
  const wa = h.whatsapp;
  if (wa !== null && wa.present) {
    lines.push({ text: wa.connected ? `WhatsApp conectado${wa.number !== null ? ` (${fmtPhone(wa.number)})` : ""}` : `WhatsApp: ${wa.detail}`, ok: wa.connected });
    if (wa.dmPolicy !== null) lines.push({ text: `responde: ${wa.dmPolicy === "open" ? "todo mundo" : wa.dmPolicy === "allowlist" ? "só a dona do número" : wa.dmPolicy}`, ok: null });
    if (wa.audioIn !== undefined) lines.push({ text: wa.audioIn ? "entende áudios" : "não entende áudios (sem transcrição)", ok: wa.audioIn });
    if (wa.audioOut !== undefined) lines.push({ text: `responde em áudio: ${wa.audioOut === "inbound" ? "quando recebe áudio" : wa.audioOut === "always" ? "sempre" : "nunca"}`, ok: null });
  }
  return lines;
}

/** Rótulos do plano/status, como as telas de billing do Rambox. */
export const PLAN_LABEL: Record<LicenseView["license"]["plan"], string> = { free: "Free", pro: "Pro" };
export const STATUS_LABEL: Record<LicenseView["license"]["status"], string> = { free: "Free", trialing: "Trial", active: "Ativo", expired: "Expirado" };
/** Ciclo de cobrança legível; "-" quando não há (ex.: em trial), como a tela colada. */
export const billingCycleText = (interval: LicenseView["license"]["interval"]): string => (interval === "month" ? "mensal" : interval === "year" ? "anual" : "-");

/** "15 de out. de 2026" a partir de um ISO; "-" se a data não vale. */
export function fmtDate(iso: string | null): string {
  if (iso === null || iso === "") return "-";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "-" : new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

/** O resumo da conta (plano, status, membro desde, ciclo, validade, devices), como o painel do Rambox. */
/** Add-on como a janela recebe do main (caps.addons, catálogo em app/variant-core.ts). */
export type AddonRotulo = { nome: string; rotulo: string };
/** Nome do add-on para ler ("Financeiro"); MVP fora do catálogo fica com o id. */
export const produtoLabel = (id: string, addons: readonly AddonRotulo[] = []): string => addons.find((a) => a.nome === id)?.rotulo ?? id;
/**
 * A licença em campos (rótulo, valor e o que acompanha o valor), a fonte das duas telas: as Configurações › Sua conta
 * desenham cada campo numa linha da tabela (add-ons em selos, aparelhos com medidor) e o admin lê o texto corrido de
 * `licenseSummary`. `ok` é o tom: true = certo, false = pede atenção, null = só informa.
 */
export interface CampoDaLicenca {
  id: "plano" | "status" | "desde" | "ciclo" | "trial" | "expira" | "aparelhos";
  rotulo: string;
  valor: string;
  /** Add-ons contratados por cima do plano, já com o nome de ler (só no campo "plano"). */
  selos: string[];
  /** O que vem depois do valor ("2 pedido(s) de aparelho"); "" = nada. */
  nota: string;
  ok: boolean | null;
  /** Quanto do limite está em uso, de 0 a 100 (só no campo "aparelhos"); null = sem medidor. */
  pct: number | null;
}
export function camposDaLicenca(view: LicenseView, now: number = Date.now(), addons: readonly AddonRotulo[] = []): CampoDaLicenca[] {
  const l = view.license;
  // `produtos` pode faltar num backend antigo (licença sem o campo): trata como nenhum.
  const produtos = (l.produtos ?? []).map((p) => produtoLabel(p, addons));
  const campo = (id: CampoDaLicenca["id"], rotulo: string, valor: string, ok: boolean | null): CampoDaLicenca => ({ id, rotulo, valor, selos: [], nota: "", ok, pct: null });
  const campos: CampoDaLicenca[] = [
    { ...campo("plano", "Plano", PLAN_LABEL[l.plan], l.plan !== "free" || produtos.length > 0 ? true : null), selos: produtos },
    campo("status", "Status", STATUS_LABEL[l.status], l.status === "active" ? true : l.status === "expired" ? false : null),
    campo("desde", "Membro desde", fmtDate(l.memberSince), null),
    campo("ciclo", "Ciclo de cobrança", billingCycleText(l.interval), null),
  ];
  if (l.status === "trialing" && l.trialEnd !== null) campos.push(campo("trial", "Trial termina", fmtDate(l.trialEnd), null));
  if (l.expiresAt !== null) campos.push(campo("expira", "Expira", fmtDate(l.expiresAt), Date.parse(l.expiresAt) < now ? false : null));
  campos.push({
    ...campo("aparelhos", "Aparelhos", `${view.activeCount}/${view.deviceLimit} ativos`, view.pendingCount > 0 ? false : null),
    nota: view.pendingCount > 0 ? `${view.pendingCount} pedido(s) de aparelho` : "",
    pct: view.deviceLimit > 0 ? Math.min(100, Math.max(0, Math.round((view.activeCount * 100) / view.deviceLimit))) : null,
  });
  return campos;
}
/** Os mesmos campos em texto corrido, uma linha cada ("Plano: Pro + Finanças", "Aparelhos: 1/2 ativos · 1 pedido(s) de aparelho"). */
export function licenseSummary(view: LicenseView, now: number = Date.now(), addons: readonly AddonRotulo[] = []): HealthLine[] {
  return camposDaLicenca(view, now, addons).map((c) => ({ text: `${c.rotulo}: ${c.valor}${c.selos.length > 0 ? ` + ${c.selos.join(", ")}` : ""}${c.nota !== "" ? ` · ${c.nota}` : ""}`, ok: c.ok }));
}

/** ISO → "2027-10-15" para preencher um <input type=date>; "" quando nulo/inválido. */
export function isoToDateInput(iso: string | null): string {
  if (iso === null || iso === "") return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t).toISOString().slice(0, 10);
}
/** "2027-10-15" (valor de <input type=date>) → ISO meia-noite UTC; null se vazio ou inválido (limpa o campo). */
export function dateInputToIso(value: string): string | null {
  const v = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const t = Date.parse(`${v}T00:00:00.000Z`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** Rótulo de status de um device. */
export const deviceStatusLabel = (s: LicenseDevice["status"]): string => (s === "pending" ? "Pendente" : "Ativo");
/** "meu-bot 0.2.0 · meu-bot-crm 0.2.0" quando o device já se apresentou com mais de um app; senão a versão do app (registro antigo). */
export function appsText(d: Pick<LicenseDevice, "app" | "apps">): string {
  const names = Object.keys(d.apps ?? {}).sort();
  if (names.length === 0) return d.app !== "" ? d.app : "?";
  return names.map((n) => `${n} ${d.apps[n]?.version || "?"}`).join(" · ");
}
/** Um device em partes: nome em destaque, metadados (sistema · apps) em cinza, status e "visto há" (ou "mão levantada"). */
export interface DeviceParts { name: string; meta: string; status: string; seen: string; ok: boolean }
export function deviceParts(d: LicenseDevice, now: number = Date.now()): DeviceParts {
  const seen = d.status === "pending" ? "mão levantada" : d.lastSeen !== "" ? timeAgo(d.lastSeen, now) : "";
  return { name: d.name !== "" ? d.name : d.id, meta: `${d.platform !== "" ? d.platform : "?"} · ${appsText(d)}`, status: deviceStatusLabel(d.status), seen, ok: d.status !== "pending" };
}
/** Uma linha de device para a tabela de máquinas (nome + sistema + apps/versão + status + visto há). */
export function deviceLine(d: LicenseDevice, now: number = Date.now()): HealthLine {
  const p = deviceParts(d, now);
  return { text: `${p.name} · ${p.meta} · ${p.status}${p.seen !== "" ? ` · ${p.seen}` : ""}`, ok: p.ok };
}

/** Canal pelo nome do app: meu-bot-staging (e outros -staging) é staging; o resto é produção. */
export const canalDoProduto = (produto: string): "staging" | "produção" => (/-staging$/.test(produto) ? "staging" : "produção");
const quandoCurto = (iso: string): string => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
/** Uso do app: a última abertura de cada app (produção, staging…), mais recente primeiro, com a versão. */
export function usoResumo(ab: readonly Abertura[], now: number = Date.now()): HealthLine[] {
  const ultima = new Map<string, Abertura>();
  for (const a of ab) if (!ultima.has(a.produto)) ultima.set(a.produto, a);
  return [...ultima.values()].map((a) => ({ text: `${canalDoProduto(a.produto) === "staging" ? "Staging" : "Produção"} (${a.produto}): versão ${a.versao}${a.conta !== "" ? ` · conta ${a.conta}` : ""} · aberto ${agoText(a.em, now) || quandoCurto(a.em)}`, ok: null }));
}
/** Uma linha do histórico: quando, app (canal), versão e o Mac. */
export const aberturaTexto = (a: Abertura): string =>
  `${quandoCurto(a.em)} · ${a.produto} (${canalDoProduto(a.produto)}) ${a.versao}${a.conta !== "" ? ` · ${a.conta}` : ""}${a.mac !== "" ? ` · Mac ${a.mac}` : ""}`;
export const USO_VAZIO_TEXTO = "Ainda sem registro: as aberturas aparecem aqui quando o app da pessoa abrir com o backend atualizado.";

export function progressLines(prog: SupportProgress): HealthLine[] {
  const lines: HealthLine[] = [
    { text: prog.tour === "done" ? "Tour do meu-bot: feito" : prog.tour === "skipped" ? "Tour do meu-bot: pulado" : "Tour do meu-bot: não feito", ok: prog.tour === "done" },
  ];
  for (const t of prog.tutorials) {
    // O payload traz só o id; o número fixo vem da trilha ("17 · Status line do Claude"), para o suporte dizer "faz o 17".
    const n = tutorialNumber(t.id);
    const name = n === null ? t.title : `${n} · ${t.title}`;
    if (t.comingSoon) { lines.push({ text: `${name}: em breve`, ok: null }); continue; }
    const line: HealthLine = { text: `${name}: ${t.finished ? "concluído" : `${t.done} de ${t.total}`}`, ok: t.finished ? true : t.done > 0 ? null : false };
    if (!t.finished && t.current !== null) line.step = ` · parou em "${t.current}"`;
    lines.push(line);
  }
  return lines;
}

export const progressEmptyText = (who: string): string =>
  `Ainda sem dados: o meu-bot de ${who} grava o progresso na máquina quando ela abre o app com o suporte ligado.`;

export const progressUpdatedText = (at: string): string =>
  `Atualizado ${new Date(at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}, quando o meu-bot dela estava aberto.`;

/**
 * Ações que fazem sentido: reiniciar sempre; transcrição só em máquina cujo agente transcreve áudio (capacidade
 * `audio`: Ativar quando ela não entende áudios, Desativar quando entende). Sem saúde ainda, só o que não depende dela.
 */
/** `machine` da pessoa "este Mac" (o Mac do próprio admin, adotado pelo seletor; support-admin.ts esteMacComoPessoa). */
export const ESTE_MAC_MAQUINA = "este-mac";
/**
 * Por que este Mac não tem Instalar/Reiniciar o backend: o backend dele é o dos apps meu-bot (cada app sobe o seu ao
 * abrir). O instalador é o das VMs Linux: aqui, sem systemd, ele subia o backend em primeiro plano e o "Rodando…" não
 * acabava (10 nov 2026).
 */
export const ESTE_MAC_BACKEND_TEXTO = "Neste Mac o backend é o dos apps meu-bot: cada app (meu-bot, staging…) sobe o seu ao abrir; para reiniciar, feche e abra o app. O agente do WhatsApp (e o gateway dele) só roda nas máquinas, por isso não há o que reiniciar aqui.";
/**
 * `desligado`: o admin acabou de desligar o suporte nesta janela. No este Mac sobra só "Religar" (o admin pode, a
 * máquina é dele); nas outras pessoas não sobra nada: quem religa é ela, no app dela.
 */
export const visibleActions = (h: AdminHealth | null, esteMac = false, desligado = false): readonly (typeof ADMIN_ACTIONS)[number][] =>
  ADMIN_ACTIONS.filter((o) => {
    if (o.id === "support-on") return esteMac && desligado;
    if (desligado) return false;
    if (esteMac && (o.id === "install-backend" || o.id === "restart-backend" || o.id === "restart-gateway")) return false;
    // Instalar só aparece quando a máquina está sem backend (com ele, "Reiniciar"); sem saúde ainda, não aparece.
    if (o.id === "install-backend") return h !== null && h.probe.reachable && !h.probe.backendInstalled;
    if (o.id === "restart-backend") return h === null || h.probe.backendInstalled;
    if (o.id !== "transcription" && o.id !== "transcription-off") return true;
    const wa = h?.whatsapp ?? null;
    if (wa === null || !wa.present || !wa.capacidades.audio) return false;
    // Ativar só quando a máquina tem o necessário (transcritor do root ou ffmpeg); sem isso é a aba Preparar máquina.
    return o.id === "transcription" ? wa.audioIn === false && wa.audioMaquina !== false : wa.audioIn === true;
  });

/** Por que não há ação de transcrição (null = há). */
export function transcriptionNote(h: AdminHealth | null): string | null {
  if (h === null) return null;
  if (h.whatsapp === null) return h.share.whatsapp ? "Transcrição de áudio: a máquina não tem agente com WhatsApp." : "Transcrição de áudio: ela não compartilha o WhatsApp.";
  if (!h.whatsapp.present) return "Transcrição de áudio: a máquina não tem agente com WhatsApp (a transcrição é dele).";
  if (!h.whatsapp.capacidades.audio) return `Transcrição de áudio: o agente desta máquina (${h.whatsapp.gateway ?? "desconhecido"}) não transcreve áudio pelo app.`;
  if (h.whatsapp.audioIn === false && h.whatsapp.audioMaquina === false) return "Transcrição de áudio: a máquina não tem o transcritor compartilhado nem o ffmpeg. Como root: Preparar máquina › Transcritor de áudio; o app da pessoa liga sozinho depois.";
  return null;
}

export const actionResultText = (label: string, r: { ok: boolean; detail: string }): string =>
  `${label}: ${r.ok ? "feito" : "falhou"}${r.detail !== "" ? ` · ${r.detail}` : ""}`;

/** "há …" / "agora" a partir de um ISO; "" se a data não vale. */
export function agoText(iso: string, now: number = Date.now()): string {
  const min = Math.round((now - new Date(iso).getTime()) / 60_000);
  return Number.isNaN(min) ? "" : min < 1 ? "agora" : min < 60 ? `há ${min} min` : min < 48 * 60 ? `há ${Math.round(min / 60)} h` : `há ${Math.round(min / 1440)} dias`;
}
/** "visto há …" a partir de um ISO; "" se a data não vale. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const t = agoText(iso, now);
  return t === "" ? "" : `visto ${t}`;
}

/**
 * A pessoa na lista do seletor, em partes: a sublinha (máquina como ela a chama, endereço, alcance e conta) e o
 * "visto há", que vai à direita da linha. "" em `visto` quando não há data, ou ela não se lê.
 */
export function personMeta(p: SupportPerson, now: number = Date.now()): { linha: string[]; visto: string } {
  const linha = [...(p.machine !== null ? [p.machine] : []), `${p.hostname}${p.port !== 22 ? `:${p.port}` : ""}`, ...(p.local ? ["só alcançável deste Mac"] : []), ...(p.conta ? [p.conta] : [])];
  return { linha, visto: p.seenAt !== "" ? timeAgo(p.seenAt, now) : "" };
}
/** As mesmas partes numa linha só, cada uma depois de " · " (o texto corrido de antes das duas alturas). */
export const personSuffix = (p: SupportPerson, now: number = Date.now()): string => {
  const m = personMeta(p, now);
  return [...m.linha, ...(m.visto !== "" ? [m.visto] : [])].map((x) => ` · ${x}`).join("");
};

export const EMPTY_PEOPLE_TEXT = "Ninguém ainda. Clique em \"Sincronizar ssh\" para trazer as máquinas do seu ~/.ssh/config, ou use \"Adicionar\" com o código dela ou um host (ssh agente-box). Com a caixa de entrada configurada (scripts/suporte-setup.mjs), quem ligar \"Permitir suporte\" no meu-bot aparece aqui sozinho.";
/** O que um selo do cartão "Quem entra" mostra: o rótulo e o que o título (ao passar o mouse) acrescenta sobre a chave. */
export interface RotuloDeAcesso { rotulo: string; detalhe: string }
type ChaveParaRotulo = Pick<ChaveDeAcesso, "classe" | "comentario" | "desteMac">;
/** `meu-bot-cliente:<conta>:<aparelho>`: a conta e o aparelho que a linha do cliente diz ter (vazio = não diz). */
const clienteDe = (comentario: string): { conta: string; aparelho: string } => { const m = /^meu-bot-cliente:([^:]*):?(.*)$/.exec(comentario); return { conta: m?.[1] ?? "", aparelho: m?.[2] ?? "" }; };
const entregaDe = (comentario: string): string => (comentario === "meu-bot-entrega" ? "caixa" : comentario === "meu-bot-ponte-local" ? "ponte" : comentario.startsWith("meu-bot-auditoria:") ? "auditoria" : "outra");
/**
 * Os rótulos das chaves de uma conta no cartão "Quem entra" (você, cliente e entrega; as outras classes devolvem null
 * e o cartão as escreve com o nome do admin ou a impressão). Uma chave só da classe fica com o rótulo curto; duas ou
 * mais ganham o que as distingue, porque "você você" e "cliente cliente" pareciam a mesma chave repetida:
 * - você: a chave do app admin e a pessoal deste Mac;
 * - cliente: a conta (quando a box tem clientes de contas diferentes) e o aparelho, numerado na ordem do arquivo;
 * - entrega: caixa, ponte ou auditoria.
 * O que ainda ficar igual na mesma conta é numerado.
 */
export function rotulosDeAcesso(chaves: readonly ChaveParaRotulo[]): (RotuloDeAcesso | null)[] {
  const quantas = (classe: ChaveParaRotulo["classe"]): number => chaves.filter((k) => k.classe === classe).length;
  const contasDeCliente = new Set(chaves.filter((k) => k.classe === "cliente").map((k) => clienteDe(k.comentario).conta));
  const out = chaves.map((k): RotuloDeAcesso | null => {
    if (k.classe === "voce") {
      const app = k.desteMac === "app";
      return { rotulo: quantas("voce") < 2 ? "você" : app ? "você · app admin" : "você · chave pessoal", detalhe: app ? "a chave que o app admin deste Mac usa (~/.ssh/meu-bot-admin)" : "chave pessoal deste Mac (~/.ssh/id_…)" };
    }
    if (k.classe === "cliente") {
      const { conta, aparelho } = clienteDe(k.comentario);
      return { rotulo: contasDeCliente.size > 1 && conta !== "" ? `cliente · conta ${conta.slice(0, 4)}` : "cliente", detalhe: `o app da pessoa (é o que a linha diz ser)${conta !== "" ? ` · conta ${conta}` : ""}${aparelho !== "" ? ` · aparelho ${aparelho}` : ""}` };
    }
    if (k.classe === "entrega") {
      const tipo = entregaDe(k.comentario);
      return { rotulo: quantas("entrega") < 2 || tipo === "outra" ? "entrega" : `entrega · ${tipo}`, detalhe: `chave de entrega (é o que a linha diz ser): ${tipo === "caixa" ? "a caixa de entrada do suporte" : tipo === "ponte" ? "a ponte com o computador da pessoa" : tipo === "auditoria" ? "a central de auditoria" : "caixa, ponte ou auditoria"}` };
    }
    return null;
  });
  // O que sobrou igual na mesma conta (dois aparelhos da mesma conta, duas chaves pessoais): numera na ordem em que aparecem.
  const vistos = new Map<string, number>();
  const repetidos = new Set(out.map((r) => r?.rotulo).filter((r, i, todos): r is string => r !== undefined && todos.indexOf(r) !== i));
  for (const [i, r] of out.entries()) {
    if (r === null || !repetidos.has(r.rotulo)) continue;
    const n = (vistos.get(r.rotulo) ?? 0) + 1; vistos.set(r.rotulo, n);
    r.rotulo = chaves[i]!.classe === "cliente" ? `${r.rotulo} · aparelho ${n}` : `${r.rotulo} ${n}`;
  }
  return out;
}

/** Título do selo "suspensa" (aba Usuários) e da nota do seletor: o que é e por que o app não entra nela. */
export const SUSPENSA_TITULO = "A conta está expirada na máquina: é assim que uma box é suspensa. O SSH a recusa até com a chave certa, então o app não tenta entrar nela (nem atualizar o backend). Ela volta sozinha quando for reativada.";
/**
 * A nota do seletor do admin para as boxes suspensas, que ficam fora da lista: quantas e quais (arquivada não conta,
 * já estava escondida). null = nenhuma. Sem a nota, a box sumia da lista sem dizer por quê.
 */
export function notaDasSuspensas(people: readonly Pick<SupportPerson, "name" | "suspensa" | "archived" | "on">[]): string | null {
  const nomes = people.filter((p) => p.suspensa && p.on && !p.archived).map((p) => p.name);
  if (nomes.length === 0) return null;
  return `${nomes.length === 1 ? "1 box suspensa" : `${nomes.length} boxes suspensas`} na máquina, fora da lista: ${nomes.join(", ")}. ${nomes.length === 1 ? "Volta sozinha quando for reativada." : "Voltam sozinhas quando forem reativadas."}`;
}
/**
 * Máquinas do ~/.ssh/config deste Mac que o "Sincronizar ssh" do admin ainda precisa pôr na lista: todo alias que o meu-bot mostraria
 * (menos "local"), tirando os aliases de suporte (`suporte-…`, são as próprias pessoas) e as máquinas que já são
 * pessoa (`machine`). Ordem de chegada, sem repetir.
 */
export function maquinasParaAdotar(aliases: readonly string[], people: readonly Pick<SupportPerson, "alias" | "machine">[]): string[] {
  const fora = new Set<string>(["local"]);
  for (const p of people) { fora.add(p.alias); if (p.machine !== null) fora.add(p.machine); }
  const out: string[] = [];
  for (const a of aliases) if (!fora.has(a) && !a.startsWith("suporte-") && !out.includes(a)) out.push(a);
  return out;
}

export const MISSING_ADMIN_KEY_TEXT = "⚠ falta a chave ~/.ssh/meu-bot-admin neste Mac: rode node scripts/suporte-setup.mjs no projeto.";

/**
 * Um bloco de número da aba Usuários (Disco, RAM, Boxes, CPU): o valor grande, o resto da frase ao lado dele, a barra
 * (0 a 100, ou null), as linhas de detalhe e o tom do bloco. `alerta` é a linha que explica o tom.
 */
export interface BlocoDeNumero {
  id: "disco" | "ram" | "boxes" | "cpu" | "gargalo";
  rotulo: string; valor: string; resto: string;
  barraPct: number | null; nivel: "warn" | "bad" | null;
  detalhe: string[]; alerta: string | null; tom: "aviso" | "erro" | null;
  /** Explicação longa, para a dica do bloco. */
  dica: string;
}
/** "2,8 GB" de "7,8 GB" vira "2,8" de "7,8 GB": a unidade igual não se repete. */
const semUnidadeRepetida = (parte: string, todo: string): string => { const [n, u] = parte.split(" "); return u !== undefined && todo.endsWith(` ${u}`) ? n! : parte; };
const DICA_CAPACIDADE = "Cabem = teto dos usuários ÷ teto padrão por box (RECURSOS_PADRAO). CPU prometida acima dos núcleos é normal: as boxes ficam ociosas quase sempre (o Claude roda na API); o peso de CPU divide por igual quando disputam.";

/**
 * Os blocos da máquina na aba Usuários, na ordem da tela. Bloco sem dado (disco não lido, RAM não lida, máquina sem
 * capacidade calculada, núcleos desconhecidos) não aparece. Disco distribuído acima de 100% é erro (os limites
 * prometem mais do que existe); mais boxes do que cabem na RAM é aviso (a coluna Pressão mostra o efeito).
 */
export function blocosDaMaquina(v: Pick<UsuariosVisao, "usuarios" | "discoKb" | "cota" | "ram" | "capacidade">): BlocoDeNumero[] {
  const out: BlocoDeNumero[] = [];
  if (v.discoKb !== null) {
    const distribuido = v.usuarios.reduce((s, u) => s + (pctDe(u.limiteKb, v.discoKb) ?? 0), 0);
    const passou = distribuido > 100;
    out.push({
      id: "disco", rotulo: "Disco", valor: tam(v.discoKb), resto: "", barraPct: null, nivel: null,
      detalhe: [`distribuído: ${distribuido}% · livre: ${Math.max(0, 100 - distribuido)}%`, ...(v.cota ? [] : ["cota de disco ainda desligada nesta máquina"])],
      alerta: passou ? "passou de 100%: se todos encherem, o disco acaba antes dos limites" : null, tom: passou ? "erro" : null,
      dica: "O limite de cada usuário é uma fatia (%) do disco. Distribuído é a soma das fatias; livre é o que ainda dá para prometer.",
    });
  }
  if (v.ram !== null) {
    const pct = Math.round((v.ram.usoKb * 100) / Math.max(1, v.ram.totalKb));
    const total = tam(v.ram.totalKb);
    const usuarios = v.usuarios.reduce((s, u) => s + u.ramKb, 0);
    out.push({
      id: "ram", rotulo: "RAM", valor: semUnidadeRepetida(tam(v.ram.usoKb), total), resto: `de ${total} (${pct}%)`,
      barraPct: Math.min(100, Math.max(0, pct)), nivel: toneEspaco(pct),
      detalhe: [`root: ${tam(v.ram.rootKb)} · usuários: ${tam(usuarios)} · swap: ${v.ram.swapKb > 0 ? `${tam(v.ram.swapUsoKb)} de ${tam(v.ram.swapKb)}` : "nenhuma"}`],
      alerta: null, tom: null,
      dica: "Os agentes (OpenClaw, Hermes, Claude) ficam ligados e cada um usa centenas de MB. A coluna RAM da tabela diz quem usa quanto.",
    });
  }
  const c = v.capacidade;
  if (c !== null) {
    const passou = c.boxes > c.cabem;
    out.push({
      id: "boxes", rotulo: "Boxes", valor: String(c.boxes), resto: `de ${c.cabem}`, barraPct: null, nivel: null,
      detalhe: [`${c.padraoMb} MB de RAM cada, teto dos usuários ${tam(c.capMb * 1024)}`, ...(c.reservaAplicada ? [] : ["reserva do sistema ainda não aplicada"])],
      alerta: passou ? "mais boxes do que cabem na RAM: acompanhe a coluna Pressão" : null, tom: passou ? "aviso" : null,
      dica: DICA_CAPACIDADE,
    });
    const nucleos = c.cpuNucleos ?? 0;
    if (nucleos > 0) {
      const prometidos = Math.round(c.cpuPrometidoPct / 100);
      out.push({
        id: "cpu", rotulo: "CPU", valor: String(nucleos), resto: nucleos === 1 ? "núcleo" : "núcleos", barraPct: null, nivel: null,
        detalhe: [`${prometidos} ${prometidos === 1 ? "prometido" : "prometidos"}`], alerta: null, tom: null, dica: DICA_CAPACIDADE,
      });
    }
  }
  return out;
}

const mbTexto = (mb: number): string => tam(Math.round(mb) * 1024);
const DICA_GARGALO = "Pelo uso medido de minuto em minuto pelo medidor de recursos desta máquina, não pela soma dos tetos: teto não é reserva, a memória que um usuário não usa fica livre para os outros. Memória: o pior momento da memória própria de todos os usuários juntos contra o teto deles. Processador: a carga em 95% do tempo contra os núcleos.";
/**
 * O bloco "Gargalo" da aba Usuários: onde a máquina aperta primeiro, pelo histórico do medidor. null = nada a mostrar
 * (quem não é o super admin não recebe o histórico). Sem medidor ou sem leitura ainda, o bloco diz o que falta.
 */
export function blocoGargalo(r: MedidorVisao | null): BlocoDeNumero | null {
  if (r === null) return null;
  const vazio = (resto: string, detalhe: string): BlocoDeNumero => ({ id: "gargalo", rotulo: "Gargalo", valor: "—", resto, barraPct: null, nivel: null, detalhe: [detalhe], alerta: null, tom: null, dica: DICA_GARGALO });
  if (r.resumo.estado === "sem-medidor") return vazio("sem histórico", "O medidor de recursos ainda não está nesta máquina: instale em Preparar máquina.");
  const g = r.gargalo;
  if (r.resumo.estado === "vazio" || g === null) return vazio("medindo", "O medidor acabou de ser ligado: a primeira leitura sai em 1 minuto.");
  const nome = g.recurso === "ram" ? "a memória" : "o processador";
  const horas = g.desde !== null && g.ate !== null ? Math.max(1, Math.round((g.ate - g.desde) / 3_600_000)) : null;
  const periodo = horas === null ? "" : horas < 48 ? `${horas} h` : `${Math.round(horas / 24)} dias`;
  const detalhe = [g.nivel === "ok" ? `sem gargalo: o recurso mais usado é ${nome}` : `o gargalo é ${nome}`, ...g.itens.map((i) => i.texto)];
  if (g.cabemMais !== null && g.tipicoMb !== null) detalhe.push(`${g.cabemMais === 0 ? "não cabe mais nenhum usuário" : g.cabemMais === 1 ? "cabe mais 1 usuário" : `cabem mais ${g.cabemMais} usuários`} como os de hoje (uso típico: ${mbTexto(g.tipicoMb)} cada)`);
  if (g.apertadas.length > 0) detalhe.push(`ficaram sem folga no período: ${g.apertadas.join(", ")}`);
  if (periodo !== "") detalhe.push(`medido em ${periodo}, ${g.leituras} leituras`);
  return {
    id: "gargalo", rotulo: "Gargalo", valor: `${g.usoPct}%`, resto: g.recurso === "ram" ? "da memória no pior momento" : "do processador em 95% do tempo",
    barraPct: Math.min(100, Math.max(0, g.usoPct)), nivel: g.nivel === "erro" ? "bad" : g.nivel === "aviso" ? "warn" : null, detalhe,
    alerta: g.nivel === "erro" ? "a máquina está no limite para os usuários que tem: mais um usuário pesado trava os outros" : g.nivel === "aviso" ? "a máquina está ficando pequena: planeje antes de pôr mais usuários" : null,
    tom: g.nivel === "erro" ? "erro" : g.nivel === "aviso" ? "aviso" : null, dica: DICA_GARGALO,
  };
}

/** A faixa que a tela propõe ao marcar uma box como elástica (MB): a mesma de ELASTICA_PADRAO, no processo principal. */
export const ELASTICA_FAIXA_PADRAO = { baseMb: 3072, maxMb: 10240 } as const;
/** O que a linha de um usuário mostra da memória elástica: se está marcada, a faixa, a frase do estado e o detalhe do título. */
export interface ElasticaDaLinha { marcada: boolean; baseMb: number; maxMb: number; texto: string | null; titulo: string; tom: "aviso" | "erro" | null }
const VERBO: Record<string, [string, string]> = { sobe: ["subiu", "subiria"], desce: ["desceu", "desceria"], cede: ["cedeu", "cederia"], ajuste: ["foi ajustado", "seria ajustado"], erro: ["não mudou", "não mudaria"] };
const horaCurta = (ms: number, agora: number): string => {
  const d = new Date(ms), p = (n: number): string => String(n).padStart(2, "0");
  return agora - ms < 20 * 3_600_000 ? `às ${p(d.getHours())}:${p(d.getMinutes())}` : `em ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
};
/**
 * A memória elástica na linha de um usuário (só o super admin recebe `e`; null = nada a mostrar). `tetoMb` é o teto de
 * agora na máquina. Em simulação a frase diz o que o teto seria; ligado, o teto e a última mudança, com o motivo.
 * Mais de 3 pedidos de subida negados em 24 h viram aviso: a máquina ficou pequena para os usuários que tem.
 */
export function elasticaDaLinha(e: ElasticaVisao | null, nome: string, tetoMb: number | null, agora: number): ElasticaDaLinha | null {
  if (e === null) return null;
  const b = e.boxes.find((x) => x.nome === nome);
  if (b === undefined) return { marcada: false, ...ELASTICA_FAIXA_PADRAO, texto: null, titulo: "Memória elástica: o teto de RAM desta box acompanha o uso, entre o base e o máximo, um degrau de 1024 MB por vez. Sem a marca, o teto é fixo.", tom: null };
  const partes: string[] = [];
  if (e.modo === "desligado") partes.push("desligada na máquina");
  else if (e.modo === "simulacao") partes.push(b.simuladoMb === null ? "simulação: esperando a primeira leitura" : `simulação: o teto seria ${b.simuladoMb} MB`);
  else partes.push(tetoMb === null ? "sem teto agora" : `teto em ${tetoMb} MB`);
  const u = b.ultima;
  if (u !== null && e.modo !== "desligado") {
    const v = VERBO[u.tipo]?.[u.modo === "simulacao" ? 1 : 0] ?? u.tipo;
    partes.push(u.tipo === "erro" ? `${horaCurta(u.quando, agora)}: ${u.motivo}` : `${v} para ${u.paraMb} MB ${horaCurta(u.quando, agora)}${u.motivo !== "" ? ` (${u.motivo})` : ""}`);
  }
  const pequena = b.negados24h > 3;
  if (b.negados24h > 0) partes.push(`${b.negados24h} pedido${b.negados24h === 1 ? "" : "s"} de subida negado${b.negados24h === 1 ? "" : "s"} em 24 h por falta de folga na máquina${pequena ? ": ela ficou pequena para os usuários que tem" : ""}`);
  return {
    marcada: true, baseMb: b.baseMb, maxMb: b.maxMb, texto: partes.join(" · "), tom: u?.tipo === "erro" && e.modo === "ligado" ? "erro" : pequena ? "aviso" : null,
    titulo: `Memória elástica de ${b.baseMb} a ${b.maxMb} MB: sobe um degrau de 1024 MB quando a memória própria passa de 70% do aperto ou há espera por memória, se a máquina tem folga; desce quando o uso de 30 min cabe com folga no degrau de baixo; cede quando a máquina inteira aperta. Nunca abaixo do base.`,
  };
}
/** A linha do modo da memória elástica na aba Usuários: a frase e o que cada botão faz. null = nada a mostrar (sem box marcada, ou quem não é o super admin). */
export function elasticaDoModo(e: ElasticaVisao | null): { texto: string; botoes: { modo: ElasticaModo; rotulo: string; dica: string }[] } | null {
  if (e === null || e.boxes.length === 0) return null;
  const n = e.boxes.length, quem = n === 1 ? `a box ${e.boxes[0]!.nome}` : `${n} boxes`;
  const simular = { modo: "simulacao" as const, rotulo: e.modo === "ligado" ? "Voltar à simulação" : "Simular", dica: "Só registra o que faria com o teto das boxes marcadas; nada muda na máquina" };
  const ligar = { modo: "ligado" as const, rotulo: "Ligar de verdade", dica: "O teto de RAM das boxes marcadas passa a mudar sozinho, dentro da faixa de cada uma; confira antes o que a simulação registrou" };
  const desligar = { modo: "desligado" as const, rotulo: "Desligar", dica: "Para de simular e de mudar: cada box fica com o teto em que está" };
  if (e.modo === "simulacao") return { texto: `Memória elástica em simulação (${quem}): registra o que faria com o teto, sem mudar nada na máquina.`, botoes: [ligar, desligar] };
  if (e.modo === "ligado") return { texto: `Memória elástica ligada (${quem}): o teto de RAM acompanha o uso, dentro da faixa de cada box.`, botoes: [simular, desligar] };
  return { texto: `Memória elástica desligada (${quem} marcada${n === 1 ? "" : "s"}): os tetos ficam como estão.`, botoes: [simular] };
}

/** Uma barra do histórico de um usuário: a altura (0 a 100), se passou de 85% do aperto, e o que dizer ao passar o mouse. */
export interface BarraDoHistorico { pct: number | null; alto: boolean; titulo: string }
export interface HistoricoDaBox { barras: BarraDoHistorico[]; /** Onde fica o aperto na mesma escala (0 a 100); null = sem teto. */ linhaPct: number | null; texto: string; titulo: string }
/**
 * O histórico de memória de um usuário para a célula RAM: 24 barras (o maior valor de cada hora), a linha do aperto, uma
 * frase curta e o título com todos os números (é ele que faz as vezes de tabela). null sem leitura nas últimas 24 h.
 */
export function historicoDaBox(b: MedidorDaBox | undefined): HistoricoDaBox | null {
  if (b === undefined || b.serie24h.every((v) => v === null)) return null;
  const maior = Math.max(...b.serie24h.map((v) => v ?? 0), b.propriaMaxMb ?? 0);
  const escala = Math.max(b.apertoMb ?? 0, maior, 1);
  const n = b.serie24h.length;
  const barras = b.serie24h.map((v, i): BarraDoHistorico => {
    const ha = n - 1 - i, quando = ha === 0 ? "na última hora" : ha === 1 ? "há 1 h" : `há ${ha} h`;
    return v === null ? { pct: null, alto: false, titulo: `${quando}: sem leitura` } : { pct: Math.round((v * 100) / escala), alto: b.apertoMb !== null && v >= b.apertoMb * 0.85, titulo: `${quando}: até ${mbTexto(v)}` };
  });
  const partes = [`Memória própria, o maior valor de cada hora nas últimas 24 h${b.apertoMb !== null ? ` (a linha é o aperto, ${mbTexto(b.apertoMb)})` : ""}`];
  if (b.propriaP50Mb !== null && b.propriaP95Mb !== null && b.propriaMaxMb !== null) partes.push(`no período: metade do tempo até ${mbTexto(b.propriaP50Mb)}, 95% do tempo até ${mbTexto(b.propriaP95Mb)}, pico de ${mbTexto(b.propriaMaxMb)}`);
  partes.push(b.minutosApertada === 0 ? "nenhum minuto sem folga" : `${b.minutosApertada} min sem folga`);
  if (b.conversasMax !== null && b.conversasMax > 0) partes.push(`até ${b.conversasMax} ${b.conversasMax === 1 ? "conversa" : "conversas"} ao mesmo tempo${b.mbPorConversa !== null ? `, cerca de ${mbTexto(b.mbPorConversa)} por conversa` : ""}`);
  if (b.estranguladoPct !== null && b.estranguladoPct >= 1) partes.push(`processador segurado pela cota em ${b.estranguladoPct}% do tempo`);
  if (b.mortes > 0) partes.push(`${b.mortes} ${b.mortes === 1 ? "processo morto" : "processos mortos"} por falta de memória`);
  return { barras, linhaPct: b.apertoMb === null ? null : Math.round((b.apertoMb * 100) / escala), texto: `pico ${mbTexto(maior)}${b.minutosApertada > 0 ? ` · ${b.minutosApertada} min sem folga` : ""}`, titulo: `${partes.join(" · ")}.` };
}
