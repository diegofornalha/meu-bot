import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { blocosDaMaquina, deviceParts, deviceLine, pctDe, textoDoLimite, ADMIN_ACTIONS, actionResultText, agoText, dateInputToIso, gb, healthLines, isoToDateInput, licenseSummary, personMeta, personSuffix, progressLines, timeAgo, transcriptionNote, visibleActions } from "../../dist/renderer/lib/admin-view.js";

const probe = { reachable: true, user: "box", os: "Ubuntu", error: null, backendInstalled: true, backendListening: false, claudeLoggedIn: true, statusLine: false };
const fmt = (d) => (d === null ? "" : `+${d}`);
const share = { progress: true, whatsapp: true, logs: true, chat: true };
// O catálogo como a janela recebe do main (caps.addons): a fonte é ADDONS em app/variant-core.ts.
const { ADDONS } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");
const ADDONS_ROTULOS = ADDONS.map((a) => ({ nome: a.nome, rotulo: a.rotulo }));

test("healthLines: sondagem e WhatsApp viram linhas com ✓/✗/•", () => {
  const sem = healthLines({ probe, whatsapp: null, progress: null, share }, fmt);
  assert.deepEqual(sem.map((l) => l.ok), [true, false, true, false]);
  assert.equal(sem.some((l) => /xAI|Grok/.test(l.text)), false, "o Grok virou módulo: a saúde da máquina não fala mais dele");
  assert.equal(sem.some((l) => /meu-bot .*Mac dela|sem dados ainda/.test(l.text)), false, "versão do app dela fica nos devices da licença");
  assert.equal(sem[0].text, "entra por SSH (box · Ubuntu)");
  assert.equal(sem[1].text, "backend instalado mas parado");
  const wa = { present: true, connected: true, number: "5511999990000", detail: "", dmPolicy: "allowlist", audioIn: false, audioOut: "inbound" };
  const com = healthLines({ probe, whatsapp: wa, progress: null, share: { ...share, progress: false } }, fmt);
  assert.equal(com.length, 8);
  assert.equal(com[4].text, "WhatsApp conectado (+5511999990000)");
  assert.equal(com[5].text, "responde: só a dona do número"); assert.equal(com[5].ok, null);
  assert.equal(com[6].text, "não entende áudios (sem transcrição)"); assert.equal(com[6].ok, false);
  assert.equal(com[7].text, "responde em áudio: quando recebe áudio");
  const fora = healthLines({ probe: { ...probe, reachable: false, error: "timeout" }, whatsapp: null, progress: null, share: { ...share, progress: false } }, fmt);
  assert.equal(fora[0].text, "não entra por SSH: timeout");
});

test("progressLines: tour e tutoriais, com onde parou", () => {
  const prog = { at: "2026-10-16T12:00:00Z", tour: "skipped", tutorials: [
    { id: "a", title: "Ligar o suporte", done: 2, total: 2, current: null, finished: true, comingSoon: false },
    { id: "statusline", title: "Status line", done: 1, total: 2, current: "instalar", finished: false, comingSoon: false },
    { id: "c", title: "Voz", done: 0, total: 3, current: null, finished: false, comingSoon: true },
    { id: "d", title: "WhatsApp", done: 0, total: 4, current: null, finished: false, comingSoon: false },
  ] };
  const l = progressLines(prog);
  assert.deepEqual(l.map((x) => [x.text, x.ok, x.step]), [
    ["Tour do meu-bot: pulado", false, undefined],
    ["Ligar o suporte: concluído", true, undefined],
    ["17 · Status line: 1 de 2", null, ' · parou em "instalar"'],
    ["Voz: em breve", null, undefined],
    ["WhatsApp: 0 de 4", false, undefined],
  ]);
});

test("visibleActions: transcrição só com a capacidade audio, Ativar ou Desativar conforme o estado; nota explica quando não há", () => {
  assert.deepEqual(visibleActions(null).map((o) => o.id), ["restart-gateway", "restart-backend", "support-off"]);
  const cap = (audio) => ({ parear: true, listarConversas: true, lerConversa: true, limparHistorico: true, pausar: true, grupos: true, guarda: true, politicaDm: true, audio, politicaReinicia: false, digitando: true, digitandoReinicia: false });
  const wa = (x) => ({ present: true, gateway: "openclaw", connected: true, number: null, detail: "", dmPolicy: null, capacidades: cap(true), ...x });
  const h = (whatsapp, sh = share) => ({ probe, whatsapp, progress: null, share: sh });
  assert.deepEqual(visibleActions(h(wa({ audioIn: false }))).map((o) => o.id), ["restart-gateway", "restart-backend", "transcription", "support-off"]);
  const ids = visibleActions(h(wa({ audioIn: true }))).map((o) => o.id);
  assert.ok(!ids.includes("transcription") && ids.includes("transcription-off") && ids.includes("restart-gateway"));
  assert.deepEqual(visibleActions(h({ present: false, gateway: null, capacidades: cap(false) })).map((o) => o.id), ["restart-gateway", "restart-backend", "support-off"]);
  assert.match(transcriptionNote(h({ present: false, gateway: null, capacidades: cap(false) })), /não tem agente com WhatsApp/);
  assert.match(transcriptionNote(h(wa({ gateway: "hermes", audioIn: undefined, capacidades: cap(false) }))), /não transcreve áudio pelo app/);
  assert.ok(!visibleActions(h(wa({ gateway: "hermes", audioIn: false, capacidades: cap(false) }))).some((o) => o.id === "transcription"), "sem a capacidade, nada de Ativar mesmo com audioIn=false");
  assert.match(transcriptionNote(h(null, { ...share, whatsapp: false })), /não compartilha/);
  assert.equal(transcriptionNote(h(wa({ audioIn: false }))), null);
  // Máquina sem o transcritor do root nem ffmpeg: Ativar some (é com a aba Preparar máquina) e a nota diz isso.
  assert.ok(!visibleActions(h(wa({ audioIn: false, audioMaquina: false }))).some((o) => o.id === "transcription"));
  assert.match(transcriptionNote(h(wa({ audioIn: false, audioMaquina: false }))), /Preparar máquina/);
  assert.ok(visibleActions(h(wa({ audioIn: false, audioMaquina: true }))).some((o) => o.id === "transcription"));
  assert.equal(actionResultText("Reiniciar", { ok: true, detail: "" }), "Reiniciar: feito");
  assert.equal(actionResultText("Reiniciar", { ok: false, detail: "exit 1" }), "Reiniciar: falhou · exit 1");
});

test("timeAgo e personSuffix", () => {
  const now = Date.parse("2026-10-16T12:00:00Z");
  assert.equal(timeAgo("2026-10-16T11:59:40Z", now), "visto agora");
  assert.equal(timeAgo("2026-10-16T11:30:00Z", now), "visto há 30 min");
  assert.equal(timeAgo("2026-10-16T09:00:00Z", now), "visto há 3 h");
  assert.equal(timeAgo("2026-10-13T12:00:00Z", now), "visto há 3 dias");
  assert.equal(timeAgo("lixo", now), "");
  const p = { alias: "suporte-bia-ab12", name: "Bia", machine: null, hostname: "203.0.113.7", port: 2222, local: false, on: true, seenAt: "2026-10-16T11:30:00Z", source: "caixa" };
  assert.equal(personSuffix(p, now), " · 203.0.113.7:2222 · visto há 30 min");
  assert.equal(personSuffix({ ...p, port: 22, local: true, seenAt: "" }, now), " · 203.0.113.7 · só alcançável deste Mac");
  assert.equal(personSuffix({ ...p, machine: "colima", port: 22, seenAt: "" }, now), " · colima · 203.0.113.7");
  // As mesmas partes, separadas: a sublinha da linha em duas alturas e o "visto há" que vai à direita.
  assert.deepEqual(personMeta(p, now), { linha: ["203.0.113.7:2222"], visto: "visto há 30 min" });
  assert.deepEqual(personMeta({ ...p, machine: "colima", port: 22, local: true, conta: "bia@exemplo.com", seenAt: "" }, now), { linha: ["colima", "203.0.113.7", "só alcançável deste Mac", "bia@exemplo.com"], visto: "" });
  assert.equal(personSuffix({ ...p, machine: "colima", port: 22, conta: "bia@exemplo.com" }, now), " · colima · 203.0.113.7 · bia@exemplo.com · visto há 30 min");
  // Data que não se lê: sem "visto há", e sem o " · " solto no fim.
  assert.equal(personSuffix({ ...p, port: 22, seenAt: "lixo" }, now), " · 203.0.113.7");
  // A conta que a página Suporte achou para a máquina (cache): o e-mail entra antes do "visto há".
  assert.equal(personSuffix({ ...p, conta: "bia@exemplo.com" }, now), " · 203.0.113.7:2222 · bia@exemplo.com · visto há 30 min");
  assert.equal(personSuffix({ ...p, conta: null, port: 22, seenAt: "" }, now), " · 203.0.113.7");
});

test("agoText: segundos viram 'agora'", () => {
  const now = Date.now();
  assert.equal(agoText(new Date(now - 20_000).toISOString(), now), "agora");
});

test("healthLines: disco e memória da máquina (REA do Rambox), com aviso de pouco espaço", () => {
  assert.equal(gb(40_960), "40 GB"); assert.equal(gb(1536), "1,5 GB"); assert.equal(gb(820), "820 MB");
  const base = { probe: { ...probe, diskTotalMb: 40_960, diskFreeMb: 12_288, memTotalMb: 4096, memFreeMb: 1536 }, whatsapp: null, progress: null, share: { ...share, progress: false } };
  const lines = healthLines(base, fmt);
  const disk = lines.find((l) => l.text.startsWith("disco:")), mem = lines.find((l) => l.text.startsWith("memória:"));
  assert.deepEqual([disk.text, disk.ok], ["disco: 12 GB livres de 40 GB", true]);
  assert.deepEqual([mem.text, mem.ok], ["memória: 1,5 GB livres de 4,0 GB", null]);
  const low = healthLines({ ...base, probe: { ...base.probe, diskFreeMb: 900, memFreeMb: 300 } }, fmt);
  assert.deepEqual([low.find((l) => l.text.startsWith("disco:")).ok, low.find((l) => l.text.startsWith("memória:")).ok], [false, false]);
  assert.match(low.find((l) => l.text.startsWith("disco:")).text, /pouco espaço/);
  // sem os números (máquina antiga/sondagem sem df): nenhuma linha
  assert.equal(healthLines({ ...base, probe }, fmt).some((l) => /^disco:|^memória:|^vigia:/.test(l.text)), false);
});

test("healthLines: swap, a régua de 10% do vigia e o alerta que o backend já mandou", () => {
  const base = { probe: { ...probe, memTotalMb: 8000, memFreeMb: 2400, swapTotalMb: 0, swapFreeMb: 0, backendAlerta: null }, whatsapp: null, progress: null, share: { ...share, progress: false } };
  const mem = (h) => healthLines(h, fmt).find((l) => l.text.startsWith("memória:"));
  assert.deepEqual([mem(base).text, mem(base).ok], ["memória: 2,3 GB livres de 7,8 GB · sem swap", null]);
  const comSwap = { ...base, probe: { ...base.probe, swapTotalMb: 8192, swapFreeMb: 8000 } };
  assert.equal(mem(comSwap).text, "memória: 2,3 GB livres de 7,8 GB · swap 7,8 GB livres");
  // 700 MB de 8 GB passa dos 512 MB, mas está abaixo de 10%: apertada
  const baixa = { ...base, probe: { ...base.probe, memFreeMb: 700 } };
  assert.deepEqual([mem(baixa).text, mem(baixa).ok], ["memória: 700 MB livres de 7,8 GB · sem swap · apertada", false]);
  const alerta = healthLines({ ...base, probe: { ...base.probe, backendAlerta: "memoria" } }, fmt).find((l) => l.text.startsWith("vigia:"));
  assert.deepEqual([alerta.text, alerta.ok], ["vigia: memória quase no fim (a pessoa foi avisada)", false]);
  const box = healthLines({ ...base, probe: { ...base.probe, backendAlerta: "box" } }, fmt).find((l) => l.text.startsWith("vigia:"));
  assert.deepEqual([box.text, box.ok], ["vigia: a box dela está no limite de RAM/CPU (a pessoa foi avisada): aumente a RAM máx na aba Usuários ou veja o que pesa", false]);
  assert.equal(healthLines(base, fmt).some((l) => l.text.startsWith("vigia:")), false);
});

test("isoToDateInput / dateInputToIso: ida e volta, vazio e inválido", () => {
  assert.equal(isoToDateInput("2027-10-15T00:00:00.000Z"), "2027-10-15");
  assert.equal(isoToDateInput(null), "");
  assert.equal(isoToDateInput("não-data"), "");
  assert.equal(dateInputToIso("2027-10-15"), "2027-10-15T00:00:00.000Z");
  assert.equal(dateInputToIso(""), null, "vazio limpa a validade");
  assert.equal(dateInputToIso("15/10/2027"), null, "formato errado vira null");
  // Round-trip: input → ISO → input.
  assert.equal(isoToDateInput(dateInputToIso("2026-01-02")), "2026-01-02");
});

test("licenseSummary: mostra validade e marca expirada no passado", () => {
  const lic = { plan: "pro", status: "active", interval: "year", memberSince: "2026-10-15T00:00:00.000Z", trialEnd: null, expiresAt: "2020-01-01T00:00:00.000Z", deviceLimit: 2, updatedAt: "2026-10-17T00:00:00.000Z", updatedBy: "admin" };
  const view = { license: lic, devices: [], activeCount: 0, pendingCount: 0, deviceLimit: 2 };
  const lines = licenseSummary(view, Date.parse("2026-10-17T00:00:00.000Z"));
  const exp = lines.find((l) => l.text.startsWith("Expira:"));
  assert.ok(exp, "tem linha de validade");
  assert.equal(exp.ok, false, "validade no passado marca vermelho");
  assert.match(lines[0].text, /^Plano: Pro$/, "backend antigo sem `produtos` não quebra");
  const comProdutos = licenseSummary({ ...view, license: { ...lic, produtos: ["meu-bot-finance", "meu-bot-fit"] } }, Date.now(), ADDONS_ROTULOS);
  assert.equal(comProdutos[0].text, "Plano: Pro + Finanças, meu-bot-fit");
});

test("visibleActions: Instalar o backend só sem backend (com ele, Reiniciar); sem saúde, não aparece", () => {
  const h = (backendInstalled) => ({ probe: { reachable: true, backendInstalled }, whatsapp: null, share: {}, progress: null, license: null });
  const ids = (x) => visibleActions(x).map((o) => o.id);
  assert.ok(ids(h(false)).includes("install-backend")); assert.ok(!ids(h(false)).includes("restart-backend"));
  assert.ok(!ids(h(true)).includes("install-backend")); assert.ok(ids(h(true)).includes("restart-backend"));
  assert.ok(!ids(null).includes("install-backend"));
});

test("deviceParts separa nome, metadados, status e visto há; deviceLine é a junção", () => {
  const now = Date.parse("2026-10-22T12:00:00Z");
  const d = { id: "abc", name: "cursor", platform: "macOS 25.6.0", app: "", apps: { "meu-bot-staging": { version: "0.1.0" } }, status: "active", lastSeen: "2026-10-22T11:55:00Z" };
  const p = deviceParts(d, now);
  assert.equal(p.name, "cursor"); assert.equal(p.meta, "macOS 25.6.0 · meu-bot-staging 0.1.0"); assert.equal(p.status, "Ativo"); assert.ok(p.ok); assert.ok(p.seen !== "");
  assert.equal(deviceLine(d, now).text, `cursor · macOS 25.6.0 · meu-bot-staging 0.1.0 · Ativo · ${p.seen}`);
  const q = deviceParts({ ...d, name: "", status: "pending", lastSeen: "" }, now);
  assert.equal(q.name, "abc"); assert.equal(q.seen, "mão levantada"); assert.equal(q.ok, false);
});

test("add-ons com nome para o admin: o rótulo vem do catálogo da janela (caps.addons); MVP fora dele fica com o id", async () => {
  const { produtoLabel } = await import("../../dist/renderer/lib/admin-view.js");
  assert.equal(produtoLabel("meu-bot-finance", ADDONS_ROTULOS), "Finanças"); assert.equal(produtoLabel("meu-bot-fit", ADDONS_ROTULOS), "meu-bot-fit");
  assert.equal(produtoLabel("meu-bot-finance"), "meu-bot-finance", "sem catálogo, o id");
  const view = { license: { plan: "pro", status: "active", produtos: ["meu-bot-finance"], memberSince: null, interval: null, trialEnd: null, expiresAt: null }, activeCount: 1, deviceLimit: 1, pendingCount: 0 };
  assert.equal(licenseSummary(view, Date.now(), ADDONS_ROTULOS)[0].text, "Plano: Pro + Finanças");
});

test("admin: backendAtras compara número a número e trata sem versão como antigo", async () => {
  const { backendAtras } = await import("../../dist/renderer/lib/admin-view.js");
  assert.equal(backendAtras("1.8.2", "1.9.0"), true); assert.equal(backendAtras("1.9.0", "1.9.0"), false); assert.equal(backendAtras("1.10.0", "1.9.0"), false);
  assert.equal(backendAtras("1.9", "1.9.0"), false); assert.equal(backendAtras(null, "1.9.0"), true); assert.equal(backendAtras("1.8.2", null), false);
});

test("admin: toda ação oferecida em ADMIN_ACTIONS é aceita pelo handler admin:action do main", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../../dist/main/admin/ipc.js", import.meta.url), "utf8");
  const guard = /admin:action[\s\S]*?ação inválida/.exec(src)?.[0] ?? "";
  for (const a of ADMIN_ACTIONS) assert.ok(guard.includes(`"${a.id}"`), `o main recusa a ação ${a.id} que a tela oferece`);
});

test("admin: linhasPreparar vira ✓ / ✗ / • com o detalhe no passo", async () => {
  const { linhasPreparar } = await import("../../dist/renderer/lib/admin-view.js");
  const l = linhasPreparar({ itens: [{ id: "swap", titulo: "Swap", estado: "ok", detalhe: "8 GB", opcional: false }, { id: "gh", titulo: "gh", estado: "falta", detalhe: "", opcional: false }, { id: "link-publico", titulo: "Link", estado: "humano", detalhe: "entre na Cloudflare", opcional: false, pagina: "link-publico" }] });
  assert.deepEqual(l, [{ text: "Swap", ok: true, step: " · 8 GB" }, { text: "gh", ok: false }, { text: "Link", ok: null, step: " · entre na Cloudflare" }]);
});

test("maquinasParaAdotar: todo alias do ~/.ssh/config menos local, suporte-* e quem já é pessoa", async () => {
  const { maquinasParaAdotar } = await import("../../dist/renderer/lib/admin-view.js");
  const people = [{ alias: "suporte-box-ab12", machine: "meu-root" }, { alias: "suporte-lv-cd34", machine: null }];
  assert.deepEqual(
    maquinasParaAdotar(["local", "grokbot-1", "suporte-box-ab12", "meu-root", "meu-root-hermes", "grokbot-1", "agente-box"], people),
    ["grokbot-1", "meu-root-hermes", "agente-box"],
  );
  assert.deepEqual(maquinasParaAdotar([], people), []);
});

test("visibleActions: este Mac não tem Instalar nem Reiniciar o backend (o backend é o dos apps)", () => {
  const h = { probe: { reachable: true, backendInstalled: false }, whatsapp: null };
  assert.ok(visibleActions(h).some((o) => o.id === "install-backend"), "outra pessoa sem backend: Instalar aparece");
  const ids = visibleActions(h, true).map((o) => o.id);
  assert.ok(!ids.includes("install-backend") && !ids.includes("restart-backend"));
  assert.ok(!ids.includes("restart-gateway") && ids.includes("support-off"), "gateway do WhatsApp só existe nas máquinas");
});

test("visibleActions: Religar o suporte só no este Mac desligado; desligado nas outras pessoas não sobra ação", () => {
  const h = { probe: { reachable: true, backendInstalled: true }, whatsapp: null };
  assert.ok(!visibleActions(h, true).some((o) => o.id === "support-on"), "ligado: sem Religar");
  assert.deepEqual(visibleActions(h, true, true).map((o) => o.id), ["support-on"], "este Mac desligado: só Religar");
  assert.deepEqual(visibleActions(h, false, true).map((o) => o.id), [], "outra pessoa desligada: quem religa é ela");
  assert.ok(!visibleActions(h).some((o) => o.id === "support-on"));
});

test("este Mac: a linha do backend é a dos apps abertos; nenhum aberto é neutro; Reiniciar gateway some", async () => {
  const { linhaAppsDoMac } = await import("../../dist/renderer/lib/admin-view.js");
  assert.deepEqual(linhaAppsDoMac([{ nome: "meu-bot", porta: 8790, noAr: false }, { nome: "meu-bot-staging", porta: 8791, noAr: true }]), { text: "backend dos apps no ar: meu-bot-staging (8791)", ok: true });
  assert.equal(linhaAppsDoMac([{ nome: "meu-bot", porta: 8790, noAr: false }]).ok, null);
  const h = { probe: { reachable: true, backendInstalled: true }, whatsapp: null };
  assert.ok(!visibleActions(h, true).some((o) => o.id === "restart-gateway"));
  assert.ok(visibleActions(h).some((o) => o.id === "restart-gateway"));
});

test("limite de disco: Salvar sem editar mantém o % que o campo mostra (não vira \"sem limite\")", () => {
  const disco = 412630000; // ~400 GB, o disco da máquina do box-kevo
  const umPorCento = Math.floor(disco / 100);
  assert.equal(pctDe(umPorCento, disco), 1);
  assert.equal(pctDe(null, disco), null); assert.equal(pctDe(umPorCento, null), null); assert.equal(pctDe(umPorCento, 0), null);
  // Sem rascunho: o % atual (antes o Salvar lia "" e gravava 0 = sem limite).
  assert.equal(textoDoLimite(undefined, umPorCento, disco), "1");
  assert.equal(textoDoLimite(undefined, null, disco), "");
  // Com rascunho, vale o que a pessoa digitou, inclusive apagar tudo (vazio = sem limite de propósito).
  assert.equal(textoDoLimite("5", umPorCento, disco), "5");
  assert.equal(textoDoLimite("", umPorCento, disco), "");
});

test("healthLines: status line do meu-bot, de outra origem (a global de um Mac) e ausente são três estados", () => {
  const linha = (p) => healthLines({ probe: { ...probe, ...p }, whatsapp: null, progress: null, share }, fmt).find((l) => /status line/.test(l.text));
  assert.deepEqual(linha({ statusLine: true }), { text: "status line instalada", ok: true });
  assert.deepEqual(linha({ statusLine: false, statusLineAlheia: true }), { text: "status line de outra origem: aparece no terminal, mas os limites do Claude não chegam ao meu-bot", ok: null });
  assert.deepEqual(linha({ statusLine: false }), { text: "sem status line", ok: false });
  assert.deepEqual(linha({ statusLine: true, statusLineAlheia: true }), { text: "status line instalada", ok: true });
});


test("notaDasSuspensas: diz quantas e quais boxes suspensas ficaram fora da lista; arquivada e suporte desligado não contam", async () => {
  const { notaDasSuspensas } = await import("../../dist/renderer/lib/admin-view.js");
  const p = (name, suspensa, extra = {}) => ({ name, suspensa, archived: false, on: true, ...extra });
  assert.equal(notaDasSuspensas([p("box-1", false), p("box-2", false)]), null);
  assert.equal(notaDasSuspensas([p("box-1", false), p("box-3", true)]), "1 box suspensa na máquina, fora da lista: box-3. Volta sozinha quando for reativada.");
  assert.equal(notaDasSuspensas([p("box-3", true), p("box-5", true), p("box-6", true, { archived: true }), p("box-7", true, { on: false })]), "2 boxes suspensas na máquina, fora da lista: box-3, box-5. Voltam sozinhas quando forem reativadas.");
});

test("rotulosDeAcesso: uma chave da classe fica com o rótulo curto; duas ou mais ganham o que as distingue", async () => {
  const { rotulosDeAcesso } = await import("../../dist/renderer/lib/admin-view.js");
  const k = (classe, comentario = "", desteMac = null) => ({ classe, comentario, desteMac });
  const rot = (chaves) => rotulosDeAcesso(chaves).map((r) => r?.rotulo ?? null);
  // Uma de cada: como era.
  assert.deepEqual(rot([k("voce", "", "app"), k("cliente", "meu-bot-cliente:5d401a74:260e"), k("entrega", "meu-bot-entrega")]), ["você", "cliente", "entrega"]);
  // O root com as duas chaves do Mac do super admin: antes "você você".
  assert.deepEqual(rot([k("voce", "x@mac", "pessoal"), k("voce", "meu-bot-admin:x", "app")]), ["você · chave pessoal", "você · app admin"]);
  // A box com dois aparelhos da mesma conta: antes "cliente cliente".
  assert.deepEqual(rot([k("voce", "", "app"), k("cliente", "meu-bot-cliente:5d401a74:260e"), k("cliente", "meu-bot-cliente:5d401a74:9eb5")]), ["você", "cliente · aparelho 1", "cliente · aparelho 2"]);
  // Clientes de contas diferentes na mesma box: a conta distingue; dois aparelhos da mesma conta ainda são numerados.
  assert.deepEqual(rot([k("cliente", "meu-bot-cliente:5d401a74:a"), k("cliente", "meu-bot-cliente:c21c8b85:b")]), ["cliente · conta 5d40", "cliente · conta c21c"]);
  assert.deepEqual(rot([k("cliente", "meu-bot-cliente:5d401a74:a"), k("cliente", "meu-bot-cliente:c21c8b85:b"), k("cliente", "meu-bot-cliente:5d401a74:c")]), ["cliente · conta 5d40 · aparelho 1", "cliente · conta c21c", "cliente · conta 5d40 · aparelho 2"]);
  // Entregas: caixa, ponte e auditoria; duas pessoais do Mac (id_ed25519 e id_rsa) são numeradas.
  assert.deepEqual(rot([k("entrega", "meu-bot-entrega"), k("entrega", "meu-bot-auditoria:entrega"), k("entrega", "meu-bot-ponte-local")]), ["entrega · caixa", "entrega · auditoria", "entrega · ponte"]);
  assert.deepEqual(rot([k("voce", "", "pessoal"), k("voce", "", "pessoal"), k("voce", "", "app")]), ["você · chave pessoal 1", "você · chave pessoal 2", "você · app admin"]);
  // Admin e desconhecida continuam com o cartão (nome do admin, impressão), e não entram na conta das repetidas.
  assert.deepEqual(rot([k("admin", "meu-bot-admin:Fulano"), k("desconhecida", "alguem@mac"), k("cliente", "meu-bot-cliente:5d401a74:a")]), [null, null, "cliente"]);
  // O título diz qual chave é: a conta e o aparelho do cliente, e de onde vem cada chave deste Mac.
  const d = rotulosDeAcesso([k("voce", "", "app"), k("voce", "", "pessoal"), k("cliente", "meu-bot-cliente:5d401a74:260ebfeb-0e40")]).map((r) => r.detalhe);
  assert.match(d[0], /meu-bot-admin/); assert.match(d[1], /pessoal/); assert.match(d[2], /conta 5d401a74 · aparelho 260ebfeb-0e40/);
});

// Blocos de número da aba Usuários (Disco, RAM, Boxes, CPU): a conta que antes ficava no meio do desenho da página.
const GB = 1024 * 1024;
const usuarioDoBloco = (limiteKb, ramKb = 0) => ({ limiteKb, ramKb });
const maquinaDoBloco = (o = {}) => ({ usuarios: [], discoKb: 100 * GB, cota: true, ram: { totalKb: 7.8 * GB, usoKb: 2.8 * GB, rootKb: 1.7 * GB, swapKb: 4 * GB, swapUsoKb: 1.6 * GB }, capacidade: { boxes: 0, cabem: 1, capMb: 4915, padraoMb: 3072, reservaAplicada: true, cpuNucleos: 2, cpuPrometidoPct: 0 }, ...o });

test("blocosDaMaquina: os quatro blocos, na ordem da tela, com os números da imagem do desenho", () => {
  const b = blocosDaMaquina(maquinaDoBloco({ discoKb: 98.2 * GB, cota: false, usuarios: [usuarioDoBloco(null, 1.1 * GB)] }));
  assert.deepEqual(b.map((x) => x.id), ["disco", "ram", "boxes", "cpu"]);
  const [disco, ram, boxes, cpu] = b;
  assert.equal(disco.valor, "98,2 GB");
  assert.deepEqual(disco.detalhe, ["distribuído: 0% · livre: 100%", "cota de disco ainda desligada nesta máquina"]);
  assert.equal(disco.tom, null);
  // a unidade igual não se repete: "2,8 de 7,8 GB (36%)"
  assert.equal(`${ram.valor} ${ram.resto}`, "2,8 de 7,8 GB (36%)");
  assert.equal(ram.barraPct, 36);
  assert.equal(ram.nivel, null);
  assert.deepEqual(ram.detalhe, ["root: 1,7 GB · usuários: 1,1 GB · swap: 1,6 GB de 4,0 GB"]);
  assert.equal(`${boxes.valor} ${boxes.resto}`, "0 de 1");
  assert.deepEqual(boxes.detalhe, ["3072 MB de RAM cada, teto dos usuários 4,8 GB"]);
  assert.equal(`${cpu.valor} ${cpu.resto}`, "2 núcleos");
  assert.deepEqual(cpu.detalhe, ["0 prometidos"]);
});

test("blocosDaMaquina: disco prometido acima de 100% é erro; com cota ligada a linha da cota some", () => {
  const [disco] = blocosDaMaquina(maquinaDoBloco({ usuarios: [usuarioDoBloco(60 * GB), usuarioDoBloco(50 * GB)] }));
  assert.deepEqual(disco.detalhe, ["distribuído: 110% · livre: 0%"]);
  assert.equal(disco.tom, "erro");
  assert.match(disco.alerta, /passou de 100%/);
});

test("blocosDaMaquina: RAM perto do fim muda a barra (80% âmbar, 95% vermelho); sem swap diz 'nenhuma'; unidades diferentes ficam", () => {
  const ram = (usoKb, o = {}) => blocosDaMaquina(maquinaDoBloco({ ram: { totalKb: 16 * GB, usoKb, rootKb: 900 * 1024, swapKb: 0, swapUsoKb: 0, ...o } })).find((x) => x.id === "ram");
  assert.equal(ram(8 * GB).nivel, null);
  assert.equal(ram(13 * GB).nivel, "warn");
  assert.equal(ram(15.5 * GB).nivel, "bad");
  assert.match(ram(8 * GB).detalhe[0], /swap: nenhuma$/);
  assert.equal(`${ram(600 * 1024).valor} ${ram(600 * 1024).resto}`, "600 MB de 16,0 GB (4%)");
  assert.equal(ram(20 * GB).barraPct, 100);
});

test("blocosDaMaquina: mais boxes do que cabem é aviso; reserva não aplicada aparece; um núcleo no singular", () => {
  const b = blocosDaMaquina(maquinaDoBloco({ capacidade: { boxes: 4, cabem: 3, capMb: 12288, padraoMb: 3072, reservaAplicada: false, cpuNucleos: 1, cpuPrometidoPct: 100 } }));
  const boxes = b.find((x) => x.id === "boxes"); const cpu = b.find((x) => x.id === "cpu");
  assert.equal(boxes.tom, "aviso");
  assert.match(boxes.alerta, /mais boxes do que cabem na RAM/);
  assert.deepEqual(boxes.detalhe, ["3072 MB de RAM cada, teto dos usuários 12,0 GB", "reserva do sistema ainda não aplicada"]);
  assert.equal(`${cpu.valor} ${cpu.resto}`, "1 núcleo");
  assert.deepEqual(cpu.detalhe, ["1 prometido"]);
});

test("blocosDaMaquina: bloco sem dado não aparece (disco não lido, RAM não lida, sem capacidade, núcleos desconhecidos)", () => {
  assert.deepEqual(blocosDaMaquina(maquinaDoBloco({ discoKb: null, ram: null, capacidade: null })), []);
  assert.deepEqual(blocosDaMaquina(maquinaDoBloco({ discoKb: null, ram: null })).map((x) => x.id), ["boxes", "cpu"]);
  assert.deepEqual(blocosDaMaquina(maquinaDoBloco({ capacidade: { boxes: 1, cabem: 2, capMb: 8192, padraoMb: 3072, reservaAplicada: true, cpuNucleos: null, cpuPrometidoPct: 0 } })).map((x) => x.id), ["disco", "ram", "boxes"]);
});
