// Regras do painel do admin que não dependem do DOM. O console.js importa, o teste também.

/** Idade a partir da qual a lista do admin é relida quando a aba volta a ficar visível. */
export const VISAO_VELHA_MS = 60_000;

/**
 * Uma ação do admin que volta 404 agiu sobre algo que a lista ainda mostra mas o servidor já não tem (a conta ou o
 * device foi removido depois da leitura): a lista está velha e precisa ser relida. Os outros erros não dizem isso.
 */
export function pedeReleitura(status) {
  return status === 404;
}

/**
 * O aviso depois de um 404 numa ação sobre a conta `contaId`. `contasRelidas` é a lista que a releitura trouxe
 * (objetos com `id`), ou `null` quando a releitura falhou e não se sabe o que existe.
 * O que decide "a conta foi removida" é ela ter saído da lista relida, não o texto do erro.
 */
export function avisoDepoisDo404(erro, contaId, contasRelidas) {
  if (contasRelidas === null) return `${erro}. Não deu para reler a lista; recarregue a página.`;
  const aindaExiste = contasRelidas.some((c) => c?.id === contaId);
  if (!aindaExiste) return "Esta conta não existe mais (foi removida depois que a lista foi lida). A lista foi atualizada.";
  return `${erro}. A lista foi atualizada.`;
}

/** A lista do admin lida em `lidaEm` (ms) está velha em `agora`? Sem leitura ainda (`null`), não há o que reler. */
export function visaoVelha(lidaEm, agora) {
  return lidaEm !== null && agora - lidaEm > VISAO_VELHA_MS;
}

// ---- Cortesias e encerramentos (cortesia-core.ts no servidor).

/** O selo do plano na lista do admin, pela origem do Pro (`origemDoPro` da visão); sem Pro, o plano gravado. */
export const ROTULO_ORIGEM_PRO = { pago: "Pro pago", cortesia: "Pro cortesia", teste: "Pro em teste", organizacao: "Pro pela organização", super: "Pro", admin: "Pro (ajuste do admin)" };
export function seloDoPlano(c) {
  const o = c.origemDoPro ?? null;
  if (o !== null && ROTULO_ORIGEM_PRO[o]) return { texto: ROTULO_ORIGEM_PRO[o], tom: o === "pago" || o === "super" ? "ok" : o === "cortesia" || o === "admin" ? "aviso" : "" };
  return { texto: c.licenca?.plan === "pro" ? "Pro" : "Free", tom: "" };
}
/** Situação de uma cortesia agora: valendo, venceu (o prazo passou) ou encerrada (pelo admin, antes do prazo). */
export function estadoCortesia(c, agoraMs = Date.now()) {
  if (c.encerradaEm) return "encerrada";
  return Date.parse(c.fim) > agoraMs ? "vale" : "venceu";
}
/**
 * O que a cortesia dá, em palavras: "Pro", o nome do add-on, "2 máquinas", "1 device", "3 usuários na <org>".
 * `rotuloProduto` e `nomeDaOrg` vêm do console (catálogo e organizações da visão).
 */
export function oQueACortesiaDa(c, rotuloProduto = (p) => p, nomeDaOrg = (id) => id) {
  const n = c.quantidade ?? 1, plural = (um, varios) => `${n} ${n === 1 ? um : varios}`;
  if (c.tipo === "pro") return "Pro";
  if (c.tipo === "addon") return rotuloProduto(c.produto);
  if (c.tipo === "maquina") return plural("máquina", "máquinas");
  if (c.tipo === "device") return plural("device", "devices");
  if (c.tipo === "assento") return `${plural("usuário", "usuários")} na ${nomeDaOrg(c.orgId)}`;
  return c.tipo;
}
/** As cortesias da ficha da conta: as que valem primeiro (a que acaba antes no topo), depois as dos últimos 90 dias. */
export function cortesiasDaFicha(cs, agoraMs = Date.now()) {
  const desde = agoraMs - 90 * 86400000;
  const vale = cs.filter((c) => estadoCortesia(c, agoraMs) === "vale").sort((a, b) => Date.parse(a.fim) - Date.parse(b.fim));
  const antigas = cs.filter((c) => estadoCortesia(c, agoraMs) !== "vale" && Date.parse(c.encerradaEm ?? c.fim) > desde).sort((a, b) => Date.parse(b.encerradaEm ?? b.fim) - Date.parse(a.encerradaEm ?? a.fim));
  return { vale, antigas };
}
/** Os motivos de encerramento (MOTIVOS_ENCERRAMENTO no servidor), com o texto da tela. */
export const MOTIVOS_ENCERRAR = [["reembolso", "Reembolso pedido pela pessoa"], ["disputa", "Disputa ou estorno"], ["pedido-da-pessoa", "A pessoa pediu para cancelar"], ["erro-ou-teste", "Erro ou compra de teste"], ["outro", "Outro (escreva)"]];
export const rotuloMotivo = (m) => MOTIVOS_ENCERRAR.find(([v]) => v === m)?.[1] ?? m;
/** O que foi encerrado, numa linha do histórico. */
export const ROTULO_ALVO = { pro: "Pro", addon: "Add-on", extra: "Unidade extra", cortesia: "Cortesia" };
/** A data "até" do formulário (AAAA-MM-DD) vira o fim do dia em UTC, como o "Vale até" do editor. */
export const fimDoDia = (dia) => (/^\d{4}-\d{2}-\d{2}$/.test(dia) ? `${dia}T23:59:59.000Z` : null);
/** O dia (AAAA-MM-DD) daqui a `dias` dias: o padrão do "até" de uma cortesia nova (30) e o limite (365). */
export const diaDaqui = (dias, agoraMs = Date.now()) => new Date(agoraMs + dias * 86400000).toISOString().slice(0, 10);

/** Na visão de admin o pessoal de cada página fica recolhido em "Minha conta"; o Marketplace não tem visão de admin, então fica aberto. */
export const pessoalAberto = (admin, secao) => !admin || secao === "marketplace";

// ---- Devices de todas as contas: abas por sistema (o app roda em Mac, Windows e Linux).

/** As abas da tabela de devices do admin, na ordem da tela. */
export const ABAS_SISTEMA = [["todos", "Todos"], ["mac", "Mac"], ["windows", "Windows"], ["linux", "Linux"]];
/**
 * O sistema de um device pelo `platform` que o app manda (`process.platform`): darwin, win32, linux. Device é o
 * computador onde o app abre, então "linux" aqui é o Linux de mesa de alguém, nunca a VPS do agente (essa é máquina,
 * outra lista). Sem plataforma (conta que desligou os dados de uso) ou desconhecida: "outro", que só aparece em Todos.
 */
export function sistemaDoDevice(platform) {
  const p = String(platform ?? "").toLowerCase();
  return p === "darwin" ? "mac" : p === "win32" ? "windows" : p === "linux" ? "linux" : "outro";
}
/** Quantos devices cada aba mostra (`todos` conta também os sem sistema). */
export function contarPorSistema(devices) {
  const n = { todos: devices.length, mac: 0, windows: 0, linux: 0 };
  for (const d of devices) { const s = sistemaDoDevice(d?.platform); if (s !== "outro") n[s] += 1; }
  return n;
}
/** O device entra na aba? */
export const naAba = (device, aba) => aba === "todos" || sistemaDoDevice(device?.platform) === aba;
/** O nome do sistema na coluna Device ("Mac", "Windows", "Linux"); desconhecido: o que o app mandou. */
export const rotuloSistema = (platform) => ({ mac: "Mac", windows: "Windows", linux: "Linux" })[sistemaDoDevice(platform)] ?? String(platform ?? "");

// ---- O diagnóstico que o app de um computador manda (o que o admin lê quando não alcança o computador por SSH).

/** Os passos do preparo do "Este Windows", em palavras de quem dá suporte. */
export const ROTULO_WSL = { "sem-suporte": "este Windows não roda o WSL", "sem-wsl": "falta instalar o WSL", "precisa-reiniciar": "falta reiniciar o Windows", "sem-distro": "falta baixar o Ubuntu", "sem-sshd": "falta preparar o Ubuntu", pronto: "pronto" };
/** As fases da ponte "Este computador", em palavras de quem dá suporte. */
export const ROTULO_PONTE = { desligada: "desligada", subindo: "ligando", ligada: "ligada", erro: "não ligou" };
/** O "Este Windows" deste resumo pede ajuda: o preparo não chegou ao fim ou o último terminou em erro. */
export const comProblema = (d) => d != null && ((d.wsl != null && d.wsl !== "pronto") || d.preparoOk === false);
/** O selo da linha do device: `{ texto, tom }` com tom "ok", "mau", "aviso" ou "" (sem diagnóstico). */
export function seloDiagnostico(d) {
  if (d == null) return { texto: "sem diagnóstico", tom: "" };
  if (d.wsl != null && d.wsl !== "pronto") return { texto: `Este Windows: ${ROTULO_WSL[d.wsl] ?? d.wsl}`, tom: "mau" };
  if (d.preparoOk === false) return { texto: "Este Windows: o preparo falhou", tom: "mau" };
  if (d.erros > 0) return { texto: d.erros === 1 ? "1 erro no log" : `${d.erros} erros no log`, tom: "aviso" };
  return { texto: "em ordem", tom: "ok" };
}
/**
 * O painel de um diagnóstico, em blocos `{ titulo, linhas }` de texto puro (a tela só pinta). `c` é o corpo que o app
 * mandou, já saneado pelo Worker; corpo que não é objeto vira um bloco só, dizendo isso.
 */
export function blocosDoDiagnostico(c, quando = "") {
  if (c === null || typeof c !== "object") return [{ titulo: "Diagnóstico", linhas: ["o conteúdo guardado não pôde ser lido"] }];
  const sistema = { darwin: "macOS", win32: "Windows", linux: "Linux" }[c.plataforma] ?? String(c.plataforma ?? "?");
  const blocos = [{ titulo: "Computador", linhas: [
    `${c.app ?? "?"} ${c.versao ?? "?"}${c.commit ? ` · commit ${c.commit}` : ""}${c.origem ? ` · ${c.origem}` : ""}${c.empacotado === false ? " · não empacotado" : ""}`,
    `${sistema}${c.so ? ` ${c.so}` : ""}${c.arch ? ` · ${c.arch}` : ""}`,
    ...(quando ? [`recebido em ${quando}`] : []),
    ...(c.atualizacao ? [`atualização: ${c.atualizacao}`] : []),
  ] }];
  if (c.wsl != null) {
    const p = c.wsl.preparo;
    blocos.push({ titulo: "Este Windows", linhas: [
      `${ROTULO_WSL[c.wsl.estado] ?? c.wsl.estado}${c.wsl.texto ? ` · ${c.wsl.texto}` : ""}`,
      ...(p == null ? ["o preparo ainda não rodou neste computador"] : [`último preparo: ${p.ok ? "terminou bem" : `parou em "${p.estado}"`}${p.erro ? ` · ${p.erro}` : ""}`, ...(p.log ?? [])]),
    ] });
  }
  if (c.ponte != null && typeof c.ponte === "object") {
    const pt = c.ponte;
    blocos.push({ titulo: "Este computador", linhas: [
      `${ROTULO_PONTE[pt.fase] ?? pt.fase}${pt.acesso === "completo" ? " · acesso completo" : " · só a pasta"}${pt.pasta ? "" : " · nenhuma pasta escolhida"}${pt.detalhe ? ` · ${pt.detalhe}` : ""}`,
      ...(pt.erro ? [`não ligou: ${pt.erro}`] : []),
      ...(Array.isArray(pt.log) ? pt.log : []),
    ] });
  }
  const erros = Array.isArray(c.erros) ? c.erros : [];
  blocos.push({ titulo: erros.length === 0 ? "Erros no log" : `Erros no log (${erros.length})`, linhas: erros.length === 0 ? ["nenhum nas últimas linhas"] : erros });
  // O que veio de fora do app (sem rede, o computador dormiu): fica à vista, mas não entra na contagem de erros.
  const ambiente = Array.isArray(c.ambiente) ? c.ambiente : [];
  if (ambiente.length > 0) blocos.push({ titulo: `Rede e sono (${ambiente.length})`, linhas: ambiente });
  return blocos;
}

// ---- A ficha de uma conta pelo endereço: /account/plan/<id da conta> (o meu-bot-admin-gestao abre o console assim).

/** O id da conta que o caminho pede, ou null. Só o formato dos ids de conta (letras, dígitos e hífen, até 40). */
export function contaDoCaminho(pathname) {
  return /^\/account\/plan\/([A-Za-z0-9-]{1,40})\/?$/.exec(String(pathname ?? ""))?.[1] ?? null;
}
