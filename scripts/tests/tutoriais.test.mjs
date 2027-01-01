import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { TUTORIAIS, estadoCurto, listaVaziaTexto, separarArquivados, contagemDoTour, emptyContext, emptyFlags, guideTabTitle, guideView, parseTutMemory, parseTutPulados, sidebarBadge, tutorialKnown, tutorialState, GUIDE_SOURCES, tutorialBadge, tutorialNumber, visibleTutorials, tutoriaisDoApp, tutoriaisDesconhecidos, dicaResetTotal, planoResetTotal } from "../../dist/renderer/lib/tutoriais.js";
import { quemEscolhido } from "../../dist/renderer/lib/whatsapp-grupos.js";

const wa = (over = {}) => ({ present: true, gateway: "openclaw", agent: "OpenClaw", ready: false, missing: null, connected: false, state: "", number: null, loggedOut: false, detail: "", dmPolicy: null, channelConfig: null, audioIn: false, audioOut: null, ...over });
const t = TUTORIAIS.find((x) => x.id === "whatsapp-openclaw");
const byId = (id) => TUTORIAIS.find((x) => x.id === id);

test("tutoriais: ids únicos e cada passo com título, texto, alvo e regra de conclusão", () => {
  for (const tut of TUTORIAIS) {
    assert.match(tut.id, /^[a-z0-9-]+$/);
    assert.ok(tut.title && tut.short && tut.summary && tut.minutes > 0 && tut.steps.length > 0);
    for (const s of tut.steps) assert.ok(s.id && s.title && s.target && typeof s.done === "function" && (tut.comingSoon === true || s.text));
  }
  assert.equal(new Set(TUTORIAIS.map((x) => x.id)).size, TUTORIAIS.length);
});

test("selo: número, passos e minutos; sem número, só os dois", () => {
  assert.equal(tutorialBadge(t), "Tutorial 3 · 5 passos · 4 min");
  assert.equal(tutorialBadge({ ...t, minutes: 1, steps: [t.steps[0]] }, false), "1 passo · 1 min");
  assert.equal(tutorialBadge(byId("statusline")), "Tutorial 17 · 5 passos · 3 min");
});

test("trilha numerada: números 1..N únicos na ordem; `after` aponta para um tutorial anterior; só o suporte exige o pacote", () => {
  // Renumerados em 31 out, em 3 nov (quando o "Ouvir áudios" saiu) e em 21 nov (quando o Financeiro virou módulo, #312)
  // na ordem da trilha (a lista aparece na ordem do array): os que podem entrar na lista são 1..16 (o 16, modo grátis,
  // entrou em 19 nov), sem buracos; os ocultos por decisão de produto ficam no fim (17 status line; 18 o CRM, em duas versões pela licença/motor, CRM no Gmail com o CRM próprio ou CRM pelo
  // Streak no resto, nunca juntas).
  // O 4 (entrar na xAI) saiu em nov 2026, quando o Grok virou módulo. Os outros NÃO foram renumerados: textos do app, da
  // máquina (nivel-ferramentas.js cita o tutorial 7) e do guia citam os números. Fica o buraco no 4.
  assert.deepEqual(TUTORIAIS.map((x) => x.number), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 18, 19, 20, 21, 22]);
  assert.deepEqual(TUTORIAIS.filter((x) => x.oculto !== true).map((x) => x.number), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 19, 20, 21, 22], "a lista sai em ordem; o 4 ficou vago e o 19 (Este computador, dez 2026) entrou depois dos ocultos");
  // Nenhum tutorial que ficou mudou de id nem de número (o que a pessoa já concluiu, pulou ou viu é guardado pelo id).
  assert.deepEqual(Object.fromEntries(TUTORIAIS.filter((x) => x.oculto !== true).map((x) => [x.id, x.number])), {
    "claude-login": 1, "contas-claude": 2, "whatsapp-openclaw": 3, "fallback-contas": 5, suporte: 6, "whatsapp-objetivo": 7, "guarda-whatsapp": 8, navegador: 9,
    "whatsapp-grupos": 10, "contas-cli": 11, "link-publico": 12, "entrada-rapida": 13, gmail: 14, "digitando-whatsapp": 15, "ollama-local": 16, "este-computador": 19, "acesso-completo": 20, "whatsapp-uazapi": 21, cobrinha: 22,
  });
  assert.equal(TUTORIAIS.some((x) => x.id === "xai-login"), false); assert.equal(tutorialNumber("xai-login"), null);
  for (let i = 1; i < TUTORIAIS.length; i++) assert.ok(TUTORIAIS[i - 1].number <= TUTORIAIS[i].number, `${TUTORIAIS[i].id} fora da ordem dos números`);
  for (const produto of [{ planoExigido: "free", crmProprio: false, crmStreak: true }, { planoExigido: "free", crmProprio: true, crmStreak: false }]) {
    const nums = visibleTutorials({ ...emptyContext(), produto }, () => true).map((x) => x.number);
    assert.deepEqual(nums, [...new Set(nums)], `números únicos no produto ${JSON.stringify(produto)}`);
  }
  assert.deepEqual(TUTORIAIS.slice(0, 7).map((x) => x.id), ["claude-login", "contas-claude", "whatsapp-openclaw", "fallback-contas", "suporte", "whatsapp-objetivo", "guarda-whatsapp"]);
  for (const x of TUTORIAIS) if (x.after !== undefined) { const prev = byId(x.after); assert.ok(prev && prev.number < x.number, `${x.id} depois de ${x.after}`); }
  assert.deepEqual(TUTORIAIS.filter((x) => x.needsSupport).map((x) => x.id), ["suporte"]);
  assert.equal(tutorialNumber("statusline"), 17); assert.equal(tutorialNumber("nada"), null);
});

test("visibleTutorials: o 2 só depois do 1 concluído; o 5 só onde há outro modelo além do Claude; sem pré-requisito, some em vez de ir para arquivados", () => {
  const ids = (finished) => visibleTutorials(emptyContext(), finished).map((x) => x.id);
  assert.deepEqual(ids(() => false), ["claude-login", "whatsapp-openclaw", "whatsapp-objetivo"]);
  assert.deepEqual(ids((x) => x.id === "claude-login"), ["claude-login", "contas-claude", "whatsapp-openclaw", "whatsapp-objetivo", "navegador", "contas-cli", "link-publico", "entrada-rapida", "gmail"], "o 16 (status line) está oculto: o admin instala ao criar a conta");
  assert.ok(!ids((x) => x.id === "claude-login" || x.id === "navegador").includes("crm-whatsapp"), "o 17 (CRM pelo Streak) está oculto, mesmo depois do 9 (Navegador)");
  assert.ok(!ids((x) => x.id === "claude-login" || x.id === "navegador").includes("crm-gmail"), "o CRM no Gmail só com o CRM próprio liberado pela licença");
  const crm = { ...emptyContext(), produto: { planoExigido: "free", crmProprio: true, crmStreak: false } };
  const idsCrm = visibleTutorials(crm, (x) => x.id === "claude-login" || x.id === "navegador").map((x) => x.id);
  assert.ok(!idsCrm.includes("crm-gmail") && !idsCrm.includes("crm-whatsapp"), "o 17 (CRM no Gmail) está oculto e, com o CRM próprio, o do Streak também não entra");
  assert.ok(!ids(() => true).includes("fallback-contas"), "corrente ainda não lida: o 5 não aparece (e não pisca)");
  assert.deepEqual(ids(), ids(() => false), "sem `finished`, nada da trilha destravado");
});

// A lista `tutoriais` da ficha de um derivado (caps.tutoriais): o app só conhece esses. O main confere o formato dos
// ids (variant-core.ts); que eles existem no catálogo é conferido aqui, com a ficha do Claude Code Compartilhado.
const DO_COMPARTILHADO = ["claude-login", "contas-claude"];
test("tutoriais do app (ficha): a lista visível, a trilha e o reset só conhecem os da lista; null = todos", () => {
  assert.deepEqual(tutoriaisDesconhecidos(DO_COMPARTILHADO), [], "os ids da ficha do meu-bot-compartilhado existem no catálogo");
  assert.deepEqual(tutoriaisDesconhecidos(["claude-login", "nao-existe"]), ["nao-existe"]);
  assert.equal(tutoriaisDoApp(null), TUTORIAIS); assert.equal(tutoriaisDoApp(undefined), TUTORIAIS);
  assert.deepEqual(tutoriaisDoApp(["contas-claude", "claude-login"]).map((x) => x.number), [1, 2], "na ordem do catálogo, não na da ficha");
  const ids = (finished, filtro) => visibleTutorials(emptyContext(), finished, filtro).map((x) => x.id);
  // A trilha segue valendo dentro da lista: o 2 só depois do 1.
  assert.deepEqual(ids(() => false, DO_COMPARTILHADO), ["claude-login"]);
  assert.deepEqual(ids((x) => x.id === "claude-login", DO_COMPARTILHADO), ["claude-login", "contas-claude"]);
  assert.deepEqual(ids(() => true, DO_COMPARTILHADO), ["claude-login", "contas-claude"], "com tudo concluído, nada de fora da lista aparece (WhatsApp, Navegador…)");
  assert.deepEqual(ids(() => true, null), ids(() => true), "null = todos, como sempre");
  // Um `after` que a ficha deixou de fora não segura o tutorial que ela pediu.
  assert.deepEqual(ids(() => false, ["contas-claude"]), ["contas-claude"]);
  // As outras condições (pacote de suporte, outro modelo…) continuam valendo dentro da lista.
  assert.deepEqual(ids(() => true, ["fallback-contas", "claude-login"]), ["claude-login"], "corrente não lida: o 5 não aparece nem pedido pela ficha");
  // "Resetar tutoriais": só desfaz na máquina os tutoriais do app (nunca o WhatsApp de um app que não o mostra).
  const plano = planoResetTotal(tutoriaisDoApp(DO_COMPARTILHADO), () => true).map((x) => x.id);
  assert.deepEqual(plano, ["claude-login"]);
  assert.ok(planoResetTotal(TUTORIAIS, () => true).length > 1);
  // Na máquina do produto, quem não é super admin reseta os tutoriais sem sair do login do Claude.
  assert.ok(plano.includes("claude-login"));
  assert.ok(!planoResetTotal(tutoriaisDoApp(DO_COMPARTILHADO), () => true, true).map((x) => x.id).includes("claude-login"));
  assert.deepEqual(planoResetTotal(TUTORIAIS, () => true, true).map((x) => x.id), planoResetTotal(TUTORIAIS, () => true).map((x) => x.id).filter((id) => id !== "claude-login"));
  const dica = dicaResetTotal(tutoriaisDoApp(DO_COMPARTILHADO));
  assert.match(dica, /^Como numa conta nova: sai da conta do Claude Code nesta máquina/);
  assert.doesNotMatch(dica, /WhatsApp|guarda|Ollama|status line/i);
  assert.equal(dicaResetTotal([]), "Como numa conta nova: esquece o que foi marcado e volta o tour para o começo.");
});

test("tutoriais 1 e 2 sozinhos (Claude Code Compartilhado): os textos não mandam a um tutorial que o app não mostra", () => {
  const doApp = tutoriaisDoApp(DO_COMPARTILHADO);
  const numeros = new Set(doApp.map((x) => x.number));
  for (const tut of doApp) for (const texto of [tut.summary, ...tut.steps.map((s) => s.text ?? "")]) {
    for (const m of texto.matchAll(/tutorial (\d+)/gi)) assert.ok(numeros.has(Number(m[1])), `${tut.id}: "${m[0]}" não está na lista do app`);
  }
});

test("tutorial 16 · Modo grátis (Ollama): conferir → instalar → ollama-local respondeu; só onde é possível", () => {
  const t17 = byId("ollama-local");
  assert.equal(t17.number, 16); assert.equal(t17.needsOllama, true); assert.equal(t17.after, undefined);
  const st = (over = {}) => ({ possivel: true, instalado: false, rodando: false, pronto: false, modelo: null, recomendado: { id: "qwen2.5:7b", rotulo: "Qwen 2.5 7B", downloadMb: 4700 }, memMb: 16384, livreMb: 50000, necessarioMb: 7300, versao: "0.40.15", ...over });
  const c = (possible, status) => ({ ...emptyContext(), ollama: { possible, status } });
  assert.equal(guideView(t17, null, emptyFlags(), c(true, null)).current, 0, "não consultado: conferir");
  assert.equal(guideView(t17, null, emptyFlags(), c(true, st({ livreMb: 1000 }))).current, 0, "sem espaço: fica no conferir");
  assert.equal(guideView(t17, null, emptyFlags(), c(true, st())).current, 1, "Mac ok: instalar");
  assert.equal(guideView(t17, null, emptyFlags(), c(true, st({ instalado: true, rodando: true, pronto: true, modelo: "qwen2.5:7b", livreMb: 1000 }))).current, 2, "instalado: ver responder (o espaço já não importa)");
  assert.equal(guideView(t17, null, { ...emptyFlags(), ollamaReplied: true }, c(true, st({ pronto: true, modelo: "qwen2.5:7b" }))).finished, true);
  assert.equal(guideView(t17, null, { ...emptyFlags(), ollamaReplied: true }, c(true, st({ pronto: false, modelo: "qwen2.5:7b" }))).current, 1, "parou: volta ao instalar");
  assert.deepEqual([t17.steps[0].body, t17.steps[1].body, t17.steps[2].target], ["ollama-check", "ollama-prepare", "chat"]);
  const ids = (possible) => visibleTutorials(c(possible, null), () => false).map((x) => x.id);
  assert.ok(ids(true).includes("ollama-local"));
  assert.ok(!ids(null).includes("ollama-local"), "não consultado: esconde (como a guarda)");
  assert.ok(!ids(false).includes("ollama-local"), "outra máquina, Intel ou fora do staging: some");
});

test("tutorial 1 · Entrar no Claude Code: login → e-mail (ou \"Vi minha conta\") → primeira resposta; sequencial", () => {
  const t1 = byId("claude-login");
  const c = (claude) => ({ ...emptyContext(), claude: { loggedIn: null, email: null, firstReply: false, ...claude } });
  assert.equal(guideView(t1, null, emptyFlags(), c({})).current, 0, "não consultado ainda");
  assert.equal(guideView(t1, null, emptyFlags(), c({ loggedIn: false })).current, 0);
  assert.equal(guideView(t1, null, emptyFlags(), c({ loggedIn: true })).current, 1, "logado sem e-mail: conferir");
  assert.equal(guideView(t1, null, { ...emptyFlags(), claudeSeen: true }, c({ loggedIn: true })).current, 2, "\"Vi minha conta\" destrava");
  assert.equal(guideView(t1, null, emptyFlags(), c({ loggedIn: true, email: "a@b" })).current, 2);
  assert.equal(guideView(t1, null, emptyFlags(), c({ loggedIn: true, email: "a@b", firstReply: true })).finished, true);
  assert.equal(guideView(t1, null, emptyFlags(), c({ loggedIn: false, email: "a@b", firstReply: true })).current, 0, "deslogou: volta ao passo 1");
  assert.equal(t1.steps[0].body, "claude-login"); assert.equal(t1.steps[2].target, "chat");
  assert.equal(guideTabTitle(t1, guideView(t1, null, emptyFlags(), c({ loggedIn: true, email: "a@b" }))), "1 · Claude 2/3");
});

test("tutorial 2 · Mais contas do Claude: um passo só, que se marca com a primeira conta a mais", () => {
  const t2 = byId("contas-claude");
  assert.equal(t2.number, 2); assert.equal(t2.minutes, 2);
  assert.deepEqual(t2.steps.map((x) => x.id), ["adicionar"], "saíram \"ordem\" e \"troca\", que eram só leitura");
  assert.equal(t2.steps[0].manual, undefined, "sem botão \"Entendi\": o passo se marca pelo fato");
  const c = emptyContext();
  assert.equal(t2.steps[0].done(null, emptyFlags(), c), false);
  assert.equal(t2.steps[0].done(null, emptyFlags(), { ...c, claude: { ...c.claude, contasExtras: 1 } }), true);
  assert.ok(!("contasOrdemVista" in emptyFlags()) && !("contasTrocaVista" in emptyFlags()), "as flags dos passos que saíram não ficam no progresso");
  // Desenho de 19 dez 2026: resumo de uma frase; concluído, o passo diz quantas contas e "Refazer" reabre a explicação.
  assert.equal(t2.summary, "Entre com mais de uma conta e o agente alterna entre elas sozinho. Você nunca para por causa de limite.");
  assert.equal(t2.steps[0].refazer, true); assert.equal(t2.steps[0].rotuloRefazer, "Refazer");
  assert.equal(t2.steps[0].body, undefined, "a lista não é corpo do passo: o guia a desenha logo abaixo dele");
  assert.equal(t2.steps[0].resumo({ ...c, claude: { ...c.claude, contasExtras: 2, global: true } }, null), "2 contas suas no rodízio");
  assert.equal(t2.steps[0].resumo({ ...c, claude: { ...c.claude, contasExtras: 1 } }, null), "1 conta além da principal");
  assert.equal(t2.steps[0].resumo(c, null), null);
  // Os outros passos que reabrem guardam uma escolha: o botão deles continua "Trocar" (sem rótulo próprio).
  for (const tut of TUTORIAIS) for (const st of tut.steps) if (tut.id !== "contas-claude") assert.equal(st.rotuloRefazer, undefined, `${tut.id}/${st.id}`);
});

test("tutorial 5 · Fallback: outro modelo pronto → escolher primário → ver a reserva assumir (ou \"Entendi\"); sem depender de conta de fora", () => {
  const t5 = byId("fallback-contas");
  assert.equal(t5.number, 5); assert.equal(t5.after, undefined, "não vem depois de nenhum outro: o modo grátis chega aqui sem o Claude");
  assert.equal(t5.needsOutroModelo, true); assert.deepEqual(t5.needs, ["fallback"]); assert.ok(t5.comingSoon !== true);
  assert.deepEqual(t5.steps.map((x) => x.id), ["contas", "ordem", "reserva"], "os passos guardam os ids de antes");
  assert.doesNotMatch(JSON.stringify([t5.title, t5.summary, t5.steps.map((x) => [x.title, x.text])]), /Grok|xAI|tutorial 4/);
  // Um provedor de módulo (nome neutro) ao lado do Claude.
  const chain = [{ name: "agente", available: true }, { name: "nuvem", available: true, rotulo: "Nuvem" }];
  const c = (over) => ({ ...emptyContext(), claude: { loggedIn: true, email: "a@b", firstReply: true }, fallback: { primary: "agente", chain }, ...over });
  assert.equal(guideView(t5, null, emptyFlags(), c({ fallback: { primary: "agente", chain: [{ name: "agente", available: true }, { name: "nuvem", available: false }] } })).current, 0, "o outro modelo ainda não responde: passo 1");
  assert.equal(guideView(t5, null, emptyFlags(), c({})).current, 1, "outro modelo pronto: escolher");
  assert.equal(guideView(t5, null, emptyFlags(), c({ claude: { loggedIn: false, email: null, firstReply: false } })).current, 1, "sem o Claude logado também se escolhe (é o caso do modo grátis)");
  assert.equal(guideView(t5, null, { ...emptyFlags(), fallbackChosen: true }, c({ fallback: { primary: "claudecode", chain } })).current, 1, "primário fora da corrente não conta");
  assert.equal(guideView(t5, null, { ...emptyFlags(), fallbackChosen: true }, c({ fallback: { primary: "nuvem", chain } })).current, 2, "escolheu o outro modelo: ver a reserva");
  assert.equal(guideView(t5, null, { ...emptyFlags(), fallbackChosen: true, fallbackSeen: true }, c({})).finished, true);
  assert.equal(t5.steps[1].body, "fallback-order"); assert.deepEqual(t5.steps[2].manual, { label: "Entendi como funciona", flag: "fallbackSeen" });
  assert.equal(tutorialBadge(t5), "Tutorial 5 · 3 passos · 2 min");
  // Visível só com outro modelo na corrente; nada concluído antes é exigido.
  const ids = (cadeia) => visibleTutorials({ ...emptyContext(), fallback: { primary: "agente", chain: cadeia } }, () => false).map((x) => x.id);
  assert.ok(ids(chain).includes("fallback-contas"));
  assert.ok(!ids(null).includes("fallback-contas"), "corrente não lida: esconde");
  assert.ok(!ids([{ name: "agente", available: true }]).includes("fallback-contas"), "só o Claude: não há o que escolher");
  assert.ok(!ids([{ name: "agente", available: true }, { name: "rene", available: true }]).includes("fallback-contas"), "perfis do Claude não são outro modelo");
});

test("o seletor de primário e reserva (tutorial 5) é alcançável só com o modo grátis: ollama-local na corrente, sem Claude e sem xAI", () => {
  const t5 = byId("fallback-contas");
  const chain = [{ name: "agente", available: false }, { name: "ollama-local", available: true }];
  const ctx = { ...emptyContext(), claude: { ...emptyContext().claude, loggedIn: false }, ollama: { possible: true, status: null }, fallback: { primary: "ollama-local", chain } };
  assert.ok(visibleTutorials(ctx, () => false).some((x) => x.id === "fallback-contas"), "aparece sem nenhum outro tutorial concluído");
  const v = guideView(t5, null, emptyFlags(), ctx);
  assert.equal(v.current, 1, "o passo 1 já está feito: o passo atual é o do seletor");
  assert.equal(t5.steps[v.current].body, "fallback-order");
  assert.equal(guideView(t5, null, { ...emptyFlags(), fallbackChosen: true }, ctx).current, 2, "ollama-local escolhido como primário conta");
  // Flags e lembranças de quando o tutorial 4 existia não quebram nada: campo a mais é ignorado.
  assert.equal(guideView(t5, null, { ...emptyFlags(), grokReplied: true, fallbackChosen: true, fallbackSeen: true }, ctx).finished, true);
  assert.equal(tutorialState(t5, null, emptyFlags(), ctx, true), "done", "quem concluiu com o Grok continua com ele concluído");
});

test("o Grok saiu do app: nenhum tutorial depende dele, e os que ele escondia (11 e 12) aparecem sem xAI", () => {
  assert.equal(GUIDE_SOURCES.includes("xai"), false); assert.equal("xai" in emptyContext(), false); assert.equal("grokReplied" in emptyFlags(), false);
  for (const tut of TUTORIAIS) { assert.equal(tut.needsXai, undefined, tut.id); assert.notEqual(tut.after, "xai-login", tut.id); assert.ok(!tut.needs.includes("xai"), tut.id); }
  const vis = visibleTutorials(emptyContext(), (x) => x.id === "claude-login").map((x) => x.id);
  assert.ok(vis.includes("contas-cli") && vis.includes("link-publico"), "com o 1 concluído, o 11 e o 12 aparecem");
  assert.ok(visibleTutorials(emptyContext(), () => true).every((x) => x.id !== "xai-login"));
});

test("tutorial 8 · Guarda do WhatsApp: depois do 3; ativa → entendi", () => {
  const t8 = byId("guarda-whatsapp");
  assert.equal(t8.after, "whatsapp-openclaw"); assert.equal(t8.steps[0].body, "guarda-install");
  const c = (g) => ({ ...emptyContext(), guarda: { installed: g } });
  assert.equal(guideView(t8, null, emptyFlags(), c(null)).current, 0);
  assert.equal(guideView(t8, null, emptyFlags(), c(true)).current, 1);
  assert.equal(guideView(t8, null, { ...emptyFlags(), guardaSeen: true }, c(true)).finished, true);
  assert.equal(guideView(t8, null, { ...emptyFlags(), guardaSeen: true }, c(false)).current, 0, "tirou a guarda: volta ao passo 1");
  const comGuarda = { ...emptyContext(), guarda: { installed: null, possible: true } };
  assert.ok(!visibleTutorials(comGuarda, () => false).map((x) => x.id).includes("guarda-whatsapp"));
  assert.ok(visibleTutorials(comGuarda, (x) => x.id === "whatsapp-openclaw").map((x) => x.id).includes("guarda-whatsapp"));
});

test("selo da lateral: número = pendências (interruptor desliga); pulso = novidade (não obedece ao interruptor)", () => {
  assert.deepEqual(sidebarBadge({ todo: 3, novos: 0, avisar: true }), { text: "3", pulse: false });
  assert.deepEqual(sidebarBadge({ todo: 3, novos: 2, avisar: true }), { text: "3", pulse: true });
  assert.equal(sidebarBadge({ todo: 3, novos: 0, avisar: false }), null);
  assert.deepEqual(sidebarBadge({ todo: 3, novos: 2, avisar: false }), { text: "2", pulse: true });
  assert.equal(sidebarBadge({ todo: 0, novos: 0, avisar: true }), null);
});

test("tour na contagem: pulado não soma no número da lateral (a página já o mostra em Arquivados)", () => {
  assert.deepEqual(contagemDoTour(undefined), { todo: 1, archived: 0, pulados: 0 });
  assert.deepEqual(contagemDoTour("skipped"), { todo: 0, archived: 1, pulados: 1 });
  assert.deepEqual(contagemDoTour("done"), { todo: 0, archived: 1, pulados: 0 });
});

test("guia do WhatsApp: o estado real marca os passos; QR já lido pula direto para a escolha", () => {
  assert.deepEqual(guideView(t, null, emptyFlags()), { done: [false, false, false, false, false], current: 0, finished: false });
  // Escolher o agente: feito com a escolha gravada ou com um dos dois já atendendo; sem nada na máquina, é o passo 1.
  assert.equal(guideView(t, wa({ present: false, gateway: null }), emptyFlags()).current, 0);
  assert.equal(guideView(t, wa({ present: false, gateway: null, escolha: "hermes" }), emptyFlags()).current, 1);
  assert.equal(guideView(t, wa({ gateway: "hermes", escolha: null }), emptyFlags()).current, 1);
  assert.equal(guideView(t, wa({ ready: true }), emptyFlags()).current, 2);
  // Pareado: direto para quem o agente responde (a transcrição liga sozinha; saiu dos tutoriais em 3 nov).
  const v = guideView(t, wa({ ready: true, connected: true, dmPolicy: "allowlist" }), emptyFlags());
  assert.deepEqual(v.done, [true, true, true, false, false]);
  assert.equal(v.current, 3, "o padrão gravado sozinho não conta como escolha");
  assert.ok(!t.steps.some((s) => s.id === "audio"), "a transcrição não é mais passo do tutorial 3");
  const pareado = { ready: true, connected: true, dmPolicy: "allowlist" };
  assert.equal(guideView(t, wa({ ...pareado, dmPolicy: "open" }), emptyFlags()).current, 4, "open é escolha explícita");
  assert.equal(guideView(t, wa(pareado), { policyChosen: true, tested: false }).current, 4, "escolheu quem responde: falta o teste");
  assert.equal(guideView(t, wa(pareado), { policyChosen: true, tested: true }).finished, true, "sem transcrição, o tutorial 3 conclui");
});

test("tutorial 15 (digitando…): depois do 3, só onde o agente aceita o ajuste; a escolha gravada conclui o passo 1, conferir é à mão", () => {
  const d = TUTORIAIS.find((x) => x.id === "digitando-whatsapp");
  assert.equal(d.number, 15); assert.equal(d.after, "whatsapp-openclaw"); assert.deepEqual(d.needs, ["whatsapp"]); assert.equal(d.needsDigitando, true);
  assert.deepEqual(d.steps.map((s) => s.body), ["digitando-escolher", undefined]);
  assert.equal(guideView(d, null, emptyFlags()).current, 0);
  assert.equal(guideView(d, wa({ ready: true, connected: true }), emptyFlags()).current, 0, "chave vazia (automático) ainda não é escolha");
  assert.equal(guideView(d, wa({ ready: true, connected: true, typingMode: null }), emptyFlags()).current, 0);
  assert.equal(guideView(d, wa({ ready: true, connected: true, typingMode: "thinking" }), emptyFlags()).current, 0, "modo ajustado à mão fora dos dois cartões não conclui");
  assert.equal(guideView(d, wa({ ready: true, connected: false, typingMode: "instant" }), emptyFlags()).current, 0, "desconectado não conta");
  assert.equal(guideView(d, wa({ ready: true, connected: true, typingMode: "instant" }), emptyFlags()).current, 1, "mostrar: falta conferir");
  assert.equal(guideView(d, wa({ ready: true, connected: true, typingMode: "never" }), emptyFlags()).current, 1, "não mostrar também é escolha");
  assert.equal(guideView(d, wa({ ready: true, connected: true, typingMode: "never" }), { ...emptyFlags(), digitandoVisto: true }).finished, true);
  assert.equal(guideView(d, wa({ ready: true, connected: true }), { ...emptyFlags(), digitandoVisto: true }).finished, false, "conferir não pula a escolha");
  const done = (x) => x.id === "claude-login" || x.id === "whatsapp-openclaw";
  const ids = (possible) => visibleTutorials({ ...emptyContext(), digitando: { possible } }, done).map((x) => x.id);
  assert.ok(ids(true).includes("digitando-whatsapp"));
  assert.ok(!ids(null).includes("digitando-whatsapp"), "sem status ainda, fica de fora (senão aparecia e sumia)");
  assert.ok(!ids(false).includes("digitando-whatsapp"), "agente sem o ajuste (PicoClaw) não vê o tutorial");
  assert.ok(!visibleTutorials({ ...emptyContext(), digitando: { possible: true } }, (x) => x.id === "claude-login").map((x) => x.id).includes("digitando-whatsapp"), "só com o 3 concluído");
  for (const st of d.steps) assert.ok(!/OpenClaw/.test(st.title) && !/OpenClaw/.test(st.text), `passo ${st.id} sem nome de produto`);
  assert.ok(!/OpenClaw/.test(d.summary));
});

test("título da aba do guia: progresso, e ✓ quando termina", () => {
  assert.equal(guideTabTitle(t, guideView(t, wa({ ready: true, connected: true }), emptyFlags())), "3 · WhatsApp 3/5");
  assert.equal(guideTabTitle(t, guideView(t, wa({ ready: true, connected: true, dmPolicy: "open" }), { policyChosen: true, tested: true })), "3 · WhatsApp ✓");
});

test("guia é sequencial: marcações antigas não acendem passos à frente de um pendente", () => {
  const v = guideView(t, wa({ ready: true, connected: false }), { policyChosen: true, tested: true });
  assert.deepEqual(v.done, [true, true, false, false, false]);
  assert.equal(v.current, 2);
  assert.equal(guideTabTitle(t, v), "3 · WhatsApp 2/5");
});

test("tutorial do suporte: some sem o pacote; passos pelo estado real; conclui quando a entrega chega", async () => {

  const sup = TUTORIAIS.find((x) => x.id === "suporte");
  assert.equal(sup.number, 6, "depois do fallback: o buraco de quem não tem o pacote fica entre os opcionais");
  const s = (over) => ({ ...emptyContext(), support: { available: true, admin: "Lucas", on: false, name: "", log: [], deliveredAt: null, ...over } });
  assert.ok(!visibleTutorials(emptyContext()).includes(sup));
  assert.ok(!visibleTutorials(s({ available: false })).includes(sup));
  assert.ok(visibleTutorials(s({})).includes(sup));
  const wa0 = wa();
  // Dois passos: "Dizer seu nome" (salvar liga; só o admin desliga) e "O que o admin recebe" (conclui com a entrega).
  assert.equal(sup.steps.length, 2);
  assert.equal(guideView(sup, wa0, emptyFlags(), s({})).current, 0);
  assert.equal(guideView(sup, wa0, emptyFlags(), s({ name: "Bia" })).current, 0, "nome sem suporte ligado ainda é o passo 1");
  assert.equal(guideView(sup, wa0, emptyFlags(), s({ name: "Bia", on: true })).current, 1, "ligado, falta a entrega");
  assert.equal(guideView(sup, wa0, emptyFlags(), s({ name: "Bia", on: true, deliveredAt: "2026-10-16T12:00:00Z" })).finished, true);
  assert.equal(guideView(sup, wa0, emptyFlags(), s({ name: "Bia", on: false, deliveredAt: "2026-10-16T12:00:00Z" })).current, 0, "desligado pelo admin volta ao começo");
  for (const st of sup.steps) assert.doesNotMatch(`${st.title} ${st.text}`, /Lucas|\{admin\}/, "sem o nome de quem dá o suporte");
});

test("tutorial da status line: oculto da lista (o admin instala ao criar a conta); o guia continua existindo: o adicional, instalar, depois os limites no rodapé", async () => {
  const sl = TUTORIAIS.find((x) => x.id === "statusline");
  assert.equal(sl.number, 17); assert.equal(sl.oculto, true);
  assert.ok(!visibleTutorials(emptyContext()).includes(sl), "sem o 1 concluído não aparece");
  assert.ok(!visibleTutorials(emptyContext(), (x) => x.id === "claude-login").includes(sl), "nem com o 1 concluído: saiu da lista em 30 out");
  assert.ok(!visibleTutorials(emptyContext(), () => true).includes(sl));
  const ALL = { model: true, ctx: true, account: true, session: true, weekly: true };
  const c = (installed, limits, segments = null, liberado = true) => ({ ...emptyContext(), statusLine: { installed, limits, segments, liberado } });
  // O passo 1 é o adicional Status line (ou o Pro): sem ele o guia para na oferta, mesmo com a coleta instalada pelo admin.
  assert.equal(sl.steps[0].body, "statusline-adicional");
  assert.equal(guideView(sl, null, emptyFlags(), c(true, true, ALL, null)).current, 0, "estado do adicional ainda não lido");
  assert.equal(guideView(sl, null, emptyFlags(), c(true, true, ALL, false)).current, 0, "sem o adicional nem o Pro: a oferta");
  assert.equal(guideView(sl, null, emptyFlags(), c(null, false)).current, 1, "ainda não consultado");
  assert.equal(guideView(sl, null, emptyFlags(), c(false, true)).current, 1);
  assert.equal(guideView(sl, null, emptyFlags(), c(true, false)).current, 2, "instalada: falta escolher o que aparece");
  assert.equal(guideView(sl, null, emptyFlags(), c(true, false, ALL)).current, 3, "escolheu: falta conferir no terminal");
  assert.equal(guideView(sl, null, { ...emptyFlags(), statusTested: true }, c(true, false, ALL)).current, 4, "conferiu: faltam os limites");
  assert.equal(guideView(sl, null, { ...emptyFlags(), statusTested: true }, c(true, true, ALL)).finished, true);
  assert.equal(guideView(sl, null, { ...emptyFlags(), statusTested: true }, c(true, true)).current, 2, "sem escolher não pula");
  const { GUIDE_ACTION_LABEL } = await import("../../dist/renderer/lib/tutoriais.js");
  assert.equal(sl.steps.at(-1).target, "chat", "o último passo leva à conversa, onde a status line aparece");
  assert.equal(GUIDE_ACTION_LABEL.chat, "Ir para a conversa");
});

test("tutorial 7 · objetivo do WhatsApp: objetivo → nível → skill salva (tudo lido da máquina); deixou de ser Em breve", () => {
  const t7 = byId("whatsapp-objetivo");
  assert.ok(t7.comingSoon !== true); assert.equal(t7.number, 7); assert.ok(t7.reset !== undefined);
  assert.deepEqual(t7.steps.map((s) => s.body), ["objective-choice", "objective-level", "objective-skill"]);
  const c = (objective) => ({ ...emptyContext(), objective: objective === null ? null : { available: true, objective: null, level: null, savedAt: null, skill: "objetivo-whatsapp", skillPresent: false, skills: [], ...objective } });
  assert.equal(guideView(t7, null, emptyFlags(), c(null)).current, 0, "não consultado");
  assert.equal(guideView(t7, null, emptyFlags(), c({})).current, 0);
  const obj = { id: "vendas", label: "Vender", text: "" };
  assert.equal(guideView(t7, null, emptyFlags(), c({ objective: obj })).current, 1, "objetivo salvo: nível");
  assert.equal(guideView(t7, null, emptyFlags(), c({ objective: obj, level: "conversa" })).current, 2, "nível salvo: skill");
  assert.equal(guideView(t7, null, emptyFlags(), c({ objective: obj, level: "conversa", savedAt: "2026-10-17T03:00:00Z" })).finished, false, "savedAt sem o arquivo na máquina não conclui");
  assert.equal(guideView(t7, null, emptyFlags(), c({ objective: obj, level: "conversa", savedAt: "2026-10-17T03:00:00Z", skillPresent: true })).finished, true);
});

test("fontes: todo tutorial declara de onde vêm os fatos; antes de chegarem, o estado é 'verificando' ou o lembrado", () => {
  for (const x of TUTORIAIS) { assert.ok(x.needs.length > 0, `${x.id} sem needs`); for (const s of x.needs) assert.ok(GUIDE_SOURCES.includes(s), `${x.id}: fonte ${s}`); }
  const nav = TUTORIAIS.find((x) => x.id === "navegador");
  const ctx = emptyContext();
  assert.equal(tutorialKnown(nav, ctx), false);
  assert.equal(tutorialState(nav, null, emptyFlags(), ctx, null), "unknown");
  assert.equal(tutorialState(nav, null, emptyFlags(), ctx, true), "done", "sem a fonte, vale a lembrança");
  assert.equal(tutorialState(nav, null, emptyFlags(), ctx, false), "todo");
  const known = { ...ctx, known: { ...ctx.known, navegador: true }, navegador: { access: "free", installed: null, tabs: 0, extensions: 0, agentOn: false } };
  assert.equal(tutorialKnown(nav, known), true);
  assert.equal(tutorialState(nav, null, emptyFlags(), known, true), "done", "concluído fica concluído mesmo com a fonte dizendo outra coisa (só Refazer apaga)");
  assert.equal(tutorialState(nav, null, emptyFlags(), known, false), "todo", "lembrança de 'a fazer' não segura nada: vale o estado real");
  const soon = { ...nav, comingSoon: true };
  assert.equal(tutorialState(soon, null, emptyFlags(), known, true), "todo");
});

test("parseTutMemory: só ids válidos com booleano; lixo vira vazio", () => {
  assert.deepEqual(parseTutMemory('{"navegador":true,"statusline":false,"x y":true,"crm-whatsapp":"sim"}'), { navegador: true, statusline: false });
  assert.deepEqual(parseTutMemory("nope"), {});
  assert.deepEqual(parseTutMemory(null), {});
  assert.deepEqual(parseTutMemory("[true]"), {});
});

test("tutorial 10 (grupos): escolher, quem aciona (nunca herdado), ligar e testar; pelo estado real da máquina", () => {
  const t12 = byId("whatsapp-grupos");
  assert.equal(t12.number, 10);
  assert.equal(t12.after, "whatsapp-openclaw");
  assert.deepEqual(t12.steps.map((s) => s.id), ["grupo", "quem", "modo", "teste"]);
  const G1 = { jid: "120363000000000001@g.us", nome: "Casa", membros: 2, participantes: [], agente: "desligado", sessionKey: null, updatedAt: null };
  const G2 = { ...G1, jid: "120363000000000002@g.us", nome: "Time", agente: "mencao" };
  const info = (over = {}) => ({ grupos: [G1], quemAciona: [], quemAcionaHerdado: true, todosAdmitidos: false, cacheEm: null, skill: true, self: null, ...over });
  const ctx = (grupos) => ({ ...emptyContext(), grupos });
  const at = (c, f = emptyFlags()) => guideView(t12, null, f, c).current;
  // Sem grupos lidos ou sem escolha: passo 1.
  assert.equal(at(ctx({ info: null, alvo: null, respondeu: false })), 0);
  assert.equal(at(ctx({ info: info(), alvo: null, respondeu: false })), 0);
  // Escolheu, mas a lista é herdada das diretas (com "todo mundo" seria ["*"]): passo 2.
  assert.equal(at(ctx({ info: info({ quemAciona: "todos" }), alvo: G1.jid, respondeu: false })), 1);
  // Lista própria: passo 3 até ligar; ligado: passo 4; respondeu (ou "Testei"): concluído.
  assert.equal(at(ctx({ info: info({ quemAciona: ["5511999998888"], quemAcionaHerdado: false }), alvo: G1.jid, respondeu: false })), 2);
  const ligado = info({ grupos: [G1, G2], quemAciona: ["5511999998888"], quemAcionaHerdado: false });
  assert.equal(at(ctx({ info: ligado, alvo: G2.jid, respondeu: false })), 3);
  assert.equal(guideView(t12, null, emptyFlags(), ctx({ info: ligado, alvo: G2.jid, respondeu: true })).finished, true);
  assert.equal(guideView(t12, null, { ...emptyFlags(), gruposTested: true }, ctx({ info: ligado, alvo: G2.jid, respondeu: false })).finished, true);
  // Sem escolha guardada, o primeiro grupo com o agente ligado é o do tutorial; escolha que sumiu também cai nele.
  assert.equal(quemEscolhido(info({ quemAciona: "todos", quemAcionaHerdado: false })), true);
  assert.equal(quemEscolhido(info({ quemAciona: ["5511999998888"], quemAcionaHerdado: true })), false);
});

test("tutorial 18 (CRM no Gmail): passo do primeiro pipeline antes do teste; conclui pelo pipeline padrão do WhatsApp", () => {
  const t10 = byId("crm-gmail");
  assert.deepEqual(t10.steps.map((s) => s.id), ["instalar", "gmail", "pipeline", "importar", "testar"]);
  const base = { ...emptyContext(), crm: { access: "ok", info: { installed: true }, local: null }, navegador: { ...emptyContext().navegador, extensaoEmbutida: true, tabs: 1 } };
  const feito = { ...emptyFlags(), crmImportSeen: true, crmSeen: true };
  const comLocal = (local) => ({ ...base, crm: { ...base.crm, local } });
  // Sem pipeline (box-lv): para no passo novo, mesmo com "importei" e "recebi" marcados.
  assert.equal(guideView(t10, null, feito, comLocal({ pipelines: [], padrao: null })).current, 2);
  // Vários pipelines e nenhum padrão: ainda pendente.
  assert.equal(guideView(t10, null, feito, comLocal({ pipelines: [{ key: "p_a", name: "A", boxes: 0 }, { key: "p_b", name: "B", boxes: 0 }], padrao: null })).current, 2);
  // Com padrão (agente-box): concluído.
  assert.equal(guideView(t10, null, feito, comLocal({ pipelines: [{ key: "p_a", name: "A", boxes: 3 }], padrao: "p_a" })).finished, true);
});

test("passos que são fatos (abriu um site, viu o Gmail, o agente respondeu no grupo) ficam lembrados: a janela carregando não reabre o tutorial", () => {
  const t9 = byId("navegador");
  const abrir = t9.steps.find((s) => s.id === "abrir");
  assert.equal(abrir.lembrar, true);
  const ctx = (tabs) => ({ ...emptyContext(), navegador: { ...emptyContext().navegador, access: "ok", installed: true, tabs } });
  const f = emptyFlags();
  // Ainda sem abas nesta janela (o Navegador está restaurando): sem a lembrança, o tutorial voltava a "falta fazer".
  assert.equal(guideView(t9, null, f, ctx(0)).current, 2);
  assert.equal(guideView(t9, null, { ...f, feitos: ["abrir"] }, ctx(0)).current, 3);
  assert.equal(guideView(t9, null, f, ctx(2)).current, 3);
  // O agente navegou com sucesso: conclui na hora, sem esperar a consulta da instalação nem a contagem de abas.
  const semConsulta = { ...emptyContext(), navegador: { ...emptyContext().navegador, access: "ok", installed: null, tabs: 0 } };
  assert.equal(guideView(t9, null, { ...f, navAgentUsed: true }, semConsulta).finished, true);
  for (const [tut, passo] of [["crm-gmail", "gmail"], ["statusline", "limites"], ["whatsapp-grupos", "teste"]]) assert.equal(byId(tut).steps.find((s) => s.id === passo).lembrar, true, `${tut}/${passo}`);
});

test("tutorial 11 · contas: entrar no Cloudflare, Cloudflare conectado; GitHub conectado ou \"Não uso GitHub\"; aparece depois do 1", () => {
  const t = byId("contas-cli");
  const c = (contas) => ({ ...emptyContext(), contas });
  const cf = (conectado) => ({ id: "cloudflare", presente: true, conectado, conta: conectado ? "a@b" : null, amplo: false });
  const gh = (conectado) => ({ id: "github", presente: true, conectado, conta: conectado ? "lv" : null, amplo: false });
  assert.equal(guideView(t, null, emptyFlags(), c(null)).current, 0, "não consultado ainda");
  assert.equal(guideView(t, null, emptyFlags(), c([cf(false), gh(true)])).current, 0, "sequencial: primeiro entrar no Cloudflare");
  assert.equal(guideView(t, null, { ...emptyFlags(), cloudflareLogado: true }, c([cf(false), gh(true)])).current, 1, "logado: falta conectar; o GitHub não pula o Cloudflare");
  assert.equal(guideView(t, null, emptyFlags(), c([cf(true), gh(false)])).current, 2, "conectado já conta como logado");
  assert.equal(guideView(t, null, { ...emptyFlags(), githubPulado: true }, c([cf(true), gh(false)])).finished, true);
  assert.equal(guideView(t, null, emptyFlags(), c([cf(true), gh(true)])).finished, true);
  assert.deepEqual(t.steps.map((s) => s.body), ["cloudflare-entrar", "conta-cloudflare", "conta-github"]);
  assert.equal(t.needsXai, undefined); assert.equal(t.after, "claude-login");
  assert.ok(visibleTutorials(emptyContext(), () => true).some((x) => x.id === "contas-cli"), "aparece depois do 1, sem depender da xAI");
  assert.ok(!visibleTutorials(emptyContext(), () => false).some((x) => x.id === "contas-cli"), "antes do 1, não");
});

test("parseTutPulados: só ids válidos, sem repetir; lixo vira vazio", () => {
  assert.deepEqual([...parseTutPulados('["fallback-contas","xai-login","fallback-contas","X Y",3]')], ["fallback-contas", "xai-login"], "id de tutorial que saiu fica na lista sem efeito");
  assert.equal(parseTutPulados(null).size, 0); assert.equal(parseTutPulados("").size, 0);
  assert.equal(parseTutPulados("lixo").size, 0); assert.equal(parseTutPulados('{"a":1}').size, 0);
});

test("tutorial 8 (guarda) só aparece onde o agente aceita a guarda; sem status ainda, não aparece (senão aparecia e sumia)", () => {
  const done = (x) => x.id === "claude-login" || x.id === "whatsapp-openclaw";
  const ids = (possible) => visibleTutorials({ ...emptyContext(), guarda: { installed: null, possible } }, done).map((x) => x.id);
  assert.ok(ids(true).includes("guarda-whatsapp"));
  assert.ok(!ids(null).includes("guarda-whatsapp"), "ainda consultando a máquina: fica de fora até confirmar");
  assert.ok(!ids(false).includes("guarda-whatsapp"), "máquina com agente sem guarda (Hermes) não vê o tutorial");
  const t8 = TUTORIAIS.find((x) => x.id === "guarda-whatsapp");
  for (const st of t8.steps) assert.ok(!/OpenClaw/.test(st.title) && !/toda máquina com OpenClaw/.test(st.text), `passo ${st.id} sem nome de produto`);
  assert.ok(!/OpenClaw/.test(t8.summary) && !/OpenClaw/.test(t8.reset.what));
});

test("tutorial 10 enxuto: etapa feita mostra o resultado numa linha (com 'Trocar'); grupo, quem chama e modo", async () => {
  const { nomeDoGrupo, quemResumo } = await import("../../dist/renderer/lib/whatsapp-grupos.js");
  const t = byId("whatsapp-grupos");
  const g = { jid: "123@g.us", nome: "status", apelido: null, agente: "mencao" };
  const info = { grupos: [g], quemAciona: ["5521999990000"], quemAcionaHerdado: false, self: "5521888880000", todosAdmitidos: false, cacheEm: null, skill: true };
  const c = { ...emptyContext(), grupos: { info, alvo: "123@g.us", respondeu: false } };
  assert.equal(nomeDoGrupo(g), "status"); assert.equal(nomeDoGrupo({ ...g, apelido: "Casa" }), "Casa");
  const [grupo, quem, modo] = t.steps;
  assert.equal(grupo.resumo(c), "Grupo: status");
  assert.equal(quem.resumo(c), "Quem chama: só você");
  assert.equal(quemResumo({ ...info, quemAciona: ["5521999990000", "5511777770000", "5511666660000"] }), "Quem chama: você + 2");
  assert.equal(quemResumo({ ...info, quemAciona: "todos" }), "Quem chama: todo mundo do grupo");
  assert.equal(modo.resumo(c), "Responde só quando chamado");
  assert.equal(modo.resumo({ ...c, grupos: { ...c.grupos, info: { ...info, grupos: [{ ...g, agente: "sempre" }] } } }), "Responde sempre que tiver algo útil");
  for (const s of [grupo, quem, modo]) assert.equal(s.refazer, true, `${s.id} com "Trocar"`);
});

test("tutorial 3 (WhatsApp): o passo do agente, concluído, tem \"Trocar\" (escolheu o errado, volta sem refazer o tutorial)", () => {
  const escolher = byId("whatsapp-openclaw").steps[0];
  assert.equal(escolher.id, "escolher");
  assert.equal(escolher.refazer, true);
  assert.equal(escolher.resumo(emptyContext(), { escolha: "hermes" }), "Agente: Hermes");
});

test("tutorial 12 (link público): só na conta que pode ter link; ligado pelo admin → passo 1; algo no ar → passo 2; nome trocado ou \"deixar como está\" → concluído", () => {
  const t = byId("link-publico");
  assert.equal(t.number, 12); assert.deepEqual(t.needs, ["linkpublico"]); assert.equal(t.after, "claude-login"); assert.equal(t.needsXai, undefined); assert.equal(t.needsLinkPublico, true);
  assert.ok(!visibleTutorials({ ...emptyContext(), linkPublicoPossivel: false }, () => true).some((x) => x.id === "link-publico"), "na janela do root não aparece: o link é das contas de usuário");
  assert.ok(visibleTutorials(emptyContext(), () => true).some((x) => x.id === "link-publico"));
  const ctx = (lp) => ({ ...emptyContext(), linkPublico: lp, known: { ...emptyContext().known, linkpublico: true } });
  const lp = { url: "https://box-2.agentesgrok.com/", nome: "box-2", dominio: "agentesgrok.com", arquivos: 0, usuario: "box-2" };
  assert.equal(guideView(t, null, emptyFlags(), ctx(null)).current, 0, "desligado: espera o admin");
  assert.equal(guideView(t, null, emptyFlags(), ctx(lp)).current, 1, "ligado, nada no ar: pedir o primeiro link");
  assert.equal(guideView(t, null, emptyFlags(), ctx({ ...lp, arquivos: 2 })).current, 2, "algo no ar: escolher o nome");
  assert.equal(guideView(t, null, emptyFlags(), ctx({ ...lp, arquivos: 2, nome: "daniel", url: "https://daniel.agentesgrok.com/" })).finished, true, "nome trocado");
  assert.equal(guideView(t, null, { ...emptyFlags(), linkNomeVisto: true }, ctx({ ...lp, arquivos: 1 })).finished, true, "deixou como está");
  assert.equal(tutorialKnown(t, emptyContext()), false, "sem a consulta, verificando");
});

test("tutorial 22 (jogo da cobrinha): só onde há a página Módulos; instalar segue o estado e fica lembrado; jogar se marca sozinho; tirar é opcional", () => {
  const t = TUTORIAIS.find((x) => x.id === "cobrinha");
  assert.equal(t.number, 22); assert.equal(t.needsCobrinha, true); assert.equal(t.after, undefined); assert.deepEqual(t.needs, ["cobrinha"]);
  const c = (possivel, ligada) => ({ ...emptyContext(), cobrinha: { possivel, ligada }, known: { ...emptyContext().known, cobrinha: possivel !== null && ligada !== null } });
  const tem = (ctx) => visibleTutorials(ctx).some((x) => x.id === "cobrinha");
  assert.equal(tem(c(true, false)), true);
  assert.equal(tem(c(false, false)), false, "app sem a página Módulos: não há onde instalar");
  assert.equal(tem(c(null, null)), false, "janela ainda abrindo: o cartão não aparece para sumir depois");
  assert.equal(tutorialKnown(t, c(null, null)), false);
  assert.equal(guideView(t, null, emptyFlags(), c(true, false)).current, 0, "sem o módulo é o padrão: passo 1");
  assert.equal(guideView(t, null, emptyFlags(), c(true, true)).current, 1, "ligado: fechar as abas e jogar");
  assert.equal(guideView(t, null, { ...emptyFlags(), cobrinhaJogou: true }, c(true, true)).current, 2, "a cobrinha apareceu: resta saber como tirar");
  assert.equal(guideView(t, null, { ...emptyFlags(), cobrinhaJogou: true, cobrinhaVolta: true }, c(true, true)).finished, true);
  // Tirar o módulo (o passo 3 ensina) não reabre o tutorial: o passo 1 fica lembrado em `feitos`.
  assert.equal(guideView(t, null, { ...emptyFlags(), cobrinhaJogou: true, cobrinhaVolta: true }, c(true, false)).current, 0, "sem a lembrança, voltaria ao passo 1");
  assert.equal(guideView(t, null, { ...emptyFlags(), cobrinhaJogou: true, cobrinhaVolta: true, feitos: ["ligar"] }, c(true, false)).finished, true);
  assert.equal(t.steps[0].lembrar, true); assert.equal(t.steps[0].refazer, true);
  assert.equal(t.steps[0].resumo(c(true, true)), "Módulo ligado"); assert.equal(t.steps[0].resumo(c(true, false)), "Agora: sem o módulo (o padrão)");
  // O módulo se instala pelo cartão (a prévia de Meus módulos) e se tira em Meus módulos: o guia não liga nem desliga sozinho.
  assert.equal(t.steps[0].title, "Instalar o módulo"); assert.match(t.steps[0].text, /clique em "Instalar" no cartão "Jogo da cobrinha"/); assert.match(t.steps[0].text, /Meus módulos/);
  assert.match(t.steps[2].text, /em "Meus módulos", clique em "Remover"/); assert.match(t.summary, /você instala se quiser e remove quando cansar/);
  assert.equal(t.steps[1].manual, undefined, "o passo de jogar não tem botão: quem marca é o app, quando a cobrinha aparece");
  assert.match(t.steps[2].text, /página Módulos, que é a tela padrão/);
});

test("registro de passos (tutoriais/passos.ts): cada body dos tutoriais tem quem desenhe; repetir é erro; `false` devolve o botão de ação", async () => {
  const { registrarPassos, renderPasso, conferirPassos, limparPassos } = await import("../../dist/renderer/tutoriais/passos.js");
  limparPassos();
  const bodies = [...new Set(TUTORIAIS.flatMap((t) => t.steps.map((s) => s.body)).filter((b) => b !== undefined))];
  assert.deepEqual(conferirPassos(TUTORIAIS).sort(), [...bodies].sort(), "sem registro, falta tudo");
  const chamados = [];
  registrarPassos(Object.fromEntries(bodies.map((b) => [b, (_txt, step) => { chamados.push(step.body); return b === "reply-choice" ? false : undefined; }])));
  assert.deepEqual(conferirPassos(TUTORIAIS), []);
  assert.throws(() => registrarPassos({ "crm-pro": () => undefined }), /duas vezes/);
  const txt = { append() {} };
  const passo = (b) => TUTORIAIS.flatMap((t) => t.steps.map((s) => [t, s])).find(([, s]) => s.body === b);
  const [t1, s1] = passo("crm-pro"); assert.equal(renderPasso("crm-pro", txt, s1, t1), true);
  const [t2, s2] = passo("reply-choice"); assert.equal(renderPasso("reply-choice", txt, s2, t2), false, "sem status do WhatsApp, o passo deixa o botão de ação aparecer");
  assert.deepEqual(chamados, ["crm-pro", "reply-choice"]);
  limparPassos();
});

test("tutorial 14 · Gmail (Pro): Pro → Conta Google → ler, buscar, lixeira + desfazer; os três últimos são fatos lembrados", () => {
  const g = byId("gmail");
  assert.equal(g.number, 14); assert.equal(g.after, "claude-login"); assert.deepEqual(g.needs, ["google"]);
  assert.deepEqual(g.steps.map((s) => s.id), ["pro", "conectar", "ler", "buscar", "lixeira"]);
  assert.deepEqual(g.steps.map((s) => s.body), ["gmail-pro", "gmail-conectar", "gmail-ler", "gmail-buscar", "gmail-lixeira"]);
  assert.deepEqual(g.steps.map((s) => s.lembrar === true), [false, false, true, true, true]);
  const c = (gmail) => ({ ...emptyContext(), known: { ...emptyContext().known, google: true }, gmail: { ...emptyContext().gmail, ...gmail } });
  assert.equal(guideView(g, null, emptyFlags(), c({})).current, 0);
  assert.equal(guideView(g, null, emptyFlags(), c({ access: "free" })).current, 0, "free: parado no Pro");
  assert.equal(guideView(g, null, emptyFlags(), c({ access: "ok" })).current, 1);
  assert.equal(guideView(g, null, emptyFlags(), c({ access: "ok", conectado: true })).current, 2);
  assert.equal(guideView(g, null, emptyFlags(), c({ access: "ok", conectado: true, lido: true, buscou: true })).current, 4);
  assert.equal(guideView(g, null, emptyFlags(), c({ access: "ok", conectado: true, lido: true, buscou: true, lixeira: true })).current, 4, "lixeira sem desfazer não conclui");
  assert.equal(guideView(g, null, emptyFlags(), c({ access: "ok", conectado: true, lido: true, buscou: true, lixeira: true, desfez: true })).finished, true);
  assert.equal(guideView(g, null, { ...emptyFlags(), feitos: ["ler", "buscar", "lixeira"] }, c({ access: "ok", conectado: true })).finished, true, "fatos lembrados valem mesmo com a janela recém-aberta");
  assert.equal(tutorialState(g, null, emptyFlags(), emptyContext(), null), "unknown", "sem a fonte google, verificando");
  assert.ok(visibleTutorials(emptyContext(), (x) => x.id === "claude-login").some((x) => x.id === "gmail"), "entra na trilha depois do 1");
  assert.equal(byId("crm-gmail").steps.find((s) => s.body === "crm-gmail").title, "Abrir o Gmail web no Navegador (com a barra do CRM)");
});

test("linha de arquivado: estado curto diz o número e se foi concluído ou pulado; pulado já começado diz até onde foi", () => {
  assert.equal(estadoCurto({ number: 3, estado: "concluido" }), "Tutorial 3 · concluído");
  assert.equal(estadoCurto({ number: 3, estado: "concluido", feitos: 5, passos: 5 }), "Tutorial 3 · concluído");
  assert.equal(estadoCurto({ number: 4, estado: "pulado" }), "Tutorial 4 · pulado");
  assert.equal(estadoCurto({ number: 4, estado: "pulado", feitos: 0, passos: 5 }), "Tutorial 4 · pulado");
  assert.equal(estadoCurto({ number: 4, estado: "pulado", feitos: 2, passos: 5 }), "Tutorial 4 · pulado · 2 de 5");
  // O tour não tem número.
  assert.equal(estadoCurto({ number: null, estado: "pulado" }), "Tour · pulado");
  assert.equal(estadoCurto({ number: null, estado: "concluido" }), "Tour · concluído");
});

test("arquivados: pulado não é concluído; cada grupo sai pelo número, o tour (0) primeiro, sem mexer na lista recebida", () => {
  const itens = [{ n: 5, estado: "concluido" }, { n: 4, estado: "pulado" }, { n: 0, estado: "concluido" }, { n: 2, estado: "pulado" }, { n: 1, estado: "concluido" }];
  const copia = itens.map((x) => ({ ...x }));
  const g = separarArquivados(itens);
  assert.deepEqual(g.pulados.map((x) => x.n), [2, 4]);
  assert.deepEqual(g.concluidos.map((x) => x.n), [0, 1, 5]);
  assert.deepEqual(itens, copia);
  assert.deepEqual(separarArquivados([]), { pulados: [], concluidos: [] });
});

test("lista sem pendentes: aponta os pulados (que ficam à vista), não manda ligar interruptor por eles, e só diz 'nenhum' sem nenhum", () => {
  assert.equal(listaVaziaTexto({ pulados: 0, concluidos: 0, mostraConcluidos: false }), "Nenhum tutorial ainda.");
  assert.equal(listaVaziaTexto({ pulados: 0, concluidos: 0, mostraConcluidos: true }), "Nenhum tutorial ainda.");
  assert.equal(listaVaziaTexto({ pulados: 1, concluidos: 0, mostraConcluidos: false }), 'Nada pendente. O tutorial pulado está logo abaixo: "Retomar" traz de volta.');
  assert.equal(listaVaziaTexto({ pulados: 3, concluidos: 8, mostraConcluidos: false }), 'Nada pendente. Os 3 tutoriais pulados estão logo abaixo: "Retomar" traz de volta.');
  assert.equal(listaVaziaTexto({ pulados: 0, concluidos: 8, mostraConcluidos: true }), "Tudo feito por aqui.");
  assert.equal(listaVaziaTexto({ pulados: 0, concluidos: 8, mostraConcluidos: false }), 'Tudo feito por aqui. Ligue "concluídos" para rever um tutorial.');
  for (const c of [{ pulados: 2, concluidos: 1, mostraConcluidos: true }, { pulados: 0, concluidos: 4, mostraConcluidos: false }]) assert.doesNotMatch(listaVaziaTexto(c), /Nenhum tutorial|arquivados/);
});

test("resetar tutoriais: só concluídos com reset, o login do Claude por último", async () => {
  const { planoResetTotal } = await import("../../dist/renderer/lib/tutoriais.js");
  const todos = planoResetTotal(TUTORIAIS, () => true).map((x) => x.id);
  assert.equal(todos.at(-1), "claude-login");
  assert.ok(todos.includes("whatsapp-openclaw") && todos.includes("statusline"));
  for (const id of todos) assert.ok(byId(id).reset !== undefined);
  assert.ok(!todos.includes("contas-claude"), "sem reset não entra");
  const so = planoResetTotal(TUTORIAIS, (x) => x.id === "guarda-whatsapp").map((x) => x.id);
  assert.deepEqual(so, ["guarda-whatsapp"]);
});

test("resetar tutoriais: um desfazer que falha não para os outros, fica de fora do esquecer e aparece no recado", async () => {
  const { planoResetTotal, desfazerTodos, recadoResetTotal } = await import("../../dist/renderer/lib/tutoriais.js");
  const plano = planoResetTotal(TUTORIAIS, () => true);
  assert.ok(plano.length >= 3);
  const quebra = plano[0];
  const chamados = [];
  const r = await desfazerTodos(plano, async (t) => { chamados.push(t.id); if (t.id === quebra.id) throw new Error("logout falhou"); }, (e) => e.message);
  assert.deepEqual(chamados, plano.map((t) => t.id), "todos foram tentados, na ordem");
  assert.deepEqual([...r.falharam], [quebra.id]);
  assert.equal(r.falhas.length, 1);
  assert.match(r.falhas[0], /logout falhou/);
  const recado = recadoResetTotal(r.falhas);
  assert.equal(recado.bad, true);
  assert.ok(recado.text.includes(quebra.short) && recado.text.includes("logout falhou"));
  const ok = recadoResetTotal((await desfazerTodos(plano, async () => {}, String)).falhas);
  assert.equal(ok.bad, false);
});

// Tutorial 19 · Este computador (ponte local, o app Claude Code Compartilhado): a ficha publicada lista os três.
const DO_COMPARTILHADO_COM_PONTE = ["claude-login", "contas-claude", "este-computador", "acesso-completo"];
test("tutorial 19 · Este computador: entender → escolher a pasta → ligar → pedir no chat → ver o arquivo; só no app com a ponte", () => {
  const t19 = byId("este-computador");
  assert.equal(t19.number, 19); assert.equal(t19.needsPonte, true); assert.equal(t19.after, "claude-login"); assert.deepEqual(t19.needs, ["ponte"]);
  assert.equal(t19.reset, undefined, "\"Resetar tutoriais\" não desliga a ponte nem esquece a pasta");
  assert.deepEqual(t19.steps.map((s) => [s.id, s.body, s.target]), [["entender", undefined, "none"], ["pasta", "ponte-pasta", "none"], ["ligar", "ponte-ligar", "none"], ["pedido", undefined, "chat"], ["ver", undefined, "none"]]);
  assert.equal(tutorialBadge(t19), "Tutorial 19 · 5 passos · 3 min");
  const c = (ponte) => ({ ...emptyContext(), ponte: { possivel: true, pasta: null, ligada: false, ...ponte } });
  const f = (over = {}) => ({ ...emptyFlags(), ...over });
  assert.equal(guideView(t19, null, f(), c({})).current, 0);
  assert.equal(guideView(t19, null, f({ ponteEntendi: true }), c({})).current, 1, "sem pasta: escolher");
  assert.equal(guideView(t19, null, f({ ponteEntendi: true }), c({ pasta: "/Users/ana/Desktop/claude" })).current, 2, "pasta escolhida: ligar");
  assert.equal(t19.steps[1].resumo(c({ pasta: "/Users/ana/Desktop/claude" })), "Pasta: /Users/ana/Desktop/claude");
  assert.equal(t19.steps[1].resumo(c({})), null);
  assert.equal(guideView(t19, null, f({ ponteEntendi: true }), c({ pasta: "/p", ligada: true })).current, 3, "ligada: pedir no chat");
  assert.equal(guideView(t19, null, f({ ponteEntendi: true }), c({ pasta: null, ligada: true })).current, 1, "ligada sem pasta não existe: fica no escolher");
  assert.equal(guideView(t19, null, f({ ponteEntendi: true, pontePedido: true }), c({ pasta: "/p", ligada: true })).current, 4);
  assert.equal(guideView(t19, null, f({ ponteEntendi: true, pontePedido: true, ponteVisto: true }), c({ pasta: "/p", ligada: true })).finished, true);
  // Sequencial: marcar "vi" sem ter ligado não conclui.
  assert.equal(guideView(t19, null, f({ ponteEntendi: true, pontePedido: true, ponteVisto: true }), c({ pasta: "/p" })).current, 2);
  // Escolher e ligar ficam lembrados: desligar a ponte depois não reabre o tutorial.
  assert.deepEqual(t19.steps.map((s) => s.lembrar === true), [false, true, true, true, false]);
  assert.equal(guideView(t19, null, f({ ponteEntendi: true, pontePedido: true, ponteVisto: true, feitos: ["pasta", "ligar", "pedido"] }), c({ pasta: "/p", ligada: false })).finished, true);
  assert.equal(guideTabTitle(t19, guideView(t19, null, f({ ponteEntendi: true }), c({ pasta: "/p" }))), "19 · Este computador 2/5");
  // O pedido do passo 4 é o que o botão leva ao chat, no modo Agente; sem a ponte ligada o botão avisa em vez de mandar.
  const guia = readFileSync(new URL("../../src/renderer/tutoriais/tutoriais.ts", import.meta.url), "utf8");
  assert.match(guia, /if \(t\.id === "este-computador"\) \{\n[^\n]*\n\s+if \(!ctx\.guideCtx\(\)\.ponte\.ligada\) \{[^\n]*return; \}\n\s+void ctx\.goToChatFromGuide\("Crie uma pasta chamada teste com um arquivo ola\.txt de boas-vindas\.", "[^"]+", "agente"\);/);
  assert.match(t19.steps[3].text, /Crie uma pasta chamada teste com um arquivo ola\.txt de boas-vindas/);
  // Os limites, em uma frase, no último passo.
  assert.match(t19.steps[4].text, /só alcança essa pasta, desligar o interruptor corta o acesso na hora, e quem administra a máquina compartilhada alcança/); assert.match(t19.steps[4].text, /o tutorial 20 mostra o acesso completo/);
  // Linguagem de leigo: sem jargão.
  assert.doesNotMatch(JSON.stringify([t19.title, t19.summary, t19.steps.map((s) => [s.title, s.text])]), /VPS|SSH|sshd|sandbox|ponte|túnel|backend|servidor/i);
  // Visível só onde a ponte existe (ficha `ponteLocal`, num Mac), depois do tutorial 1.
  const ids = (possivel, filtro = null) => visibleTutorials({ ...emptyContext(), ponte: { possivel, pasta: null, ligada: false } }, (x) => x.id === "claude-login", filtro).map((x) => x.id);
  assert.ok(ids(true).includes("este-computador"));
  assert.ok(!ids(false).includes("este-computador"), "meu-bot comum, ou o app no Windows: some");
  assert.ok(!ids(null).includes("este-computador"), "não consultado: esconde (não pisca)");
  assert.ok(!visibleTutorials({ ...emptyContext(), ponte: { possivel: true, pasta: null, ligada: false } }, () => false).map((x) => x.id).includes("este-computador"), "só depois de entrar no Claude Code");
  // A ficha do Claude Code Compartilhado com o tutorial novo.
  assert.deepEqual(tutoriaisDesconhecidos(DO_COMPARTILHADO_COM_PONTE), []);
  assert.deepEqual(ids(true, DO_COMPARTILHADO_COM_PONTE), ["claude-login", "contas-claude", "este-computador"], "o 20 só depois de concluir o 19");
  assert.deepEqual(ids(false, DO_COMPARTILHADO_COM_PONTE), ["claude-login", "contas-claude"]);
  assert.deepEqual(planoResetTotal(tutoriaisDoApp(DO_COMPARTILHADO_COM_PONTE), () => true).map((x) => x.id), ["claude-login"]);
  const numeros = new Set(tutoriaisDoApp(DO_COMPARTILHADO_COM_PONTE).map((x) => x.number));
  for (const texto of [t19.summary, ...t19.steps.map((s) => s.text)]) for (const m of texto.matchAll(/tutorial (\d+)/gi)) assert.ok(numeros.has(Number(m[1])), m[0]);
  // Os corpos dos passos 2 e 3 e a fonte `ponte` são registrados pelo dono da linha da lateral, na montagem da janela.
  const dono = readFileSync(new URL("../../src/renderer/agente/ponte-local.ts", import.meta.url), "utf8");
  assert.match(dono, /registrarFonte\("ponte", \(\) => \(\{\n\s+known: !ctx\.caps\.ponteLocalPedida \|\| consultado,/);
  assert.match(dono, /possivel: !ctx\.caps\.ponteLocalPedida \? false : consultado \? estado\.disponivel : null, pasta: estado\.pasta, ligada: estado\.fase === "ligada"/);
  assert.match(dono, /registrarPassos\(\{\n\s+"ponte-pasta":[^\n]*\n\s+"ponte-ligar":/);
  assert.match(readFileSync(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8"), /\nligarOllama\(\);\nligarPonteLocal\(\);\n/);
});

test("tutorial 20 · Acesso completo: entender → ligar → pedir fora da pasta → voltar; depois do 19, só no app com a ponte", () => {
  const t20 = byId("acesso-completo");
  assert.deepEqual([t20.number, t20.needsPonte, t20.after, t20.needs], [20, true, "este-computador", ["ponte"]]);
  assert.deepEqual(t20.steps.map((s) => [s.id, s.target, s.lembrar === true]), [["entender", "none", false], ["ligar", "none", true], ["pedido", "chat", true], ["voltar", "none", false]]);
  assert.equal(t20.steps[1].body, "ponte-completo", "o botão que liga o acesso completo mora no passo 2, não na lateral");
  // Tutorial concluído e de volta em só a pasta: o passo 2 diz o nível de agora e "Trocar" reabre o botão (senão não haveria onde ligar de novo).
  assert.equal(t20.steps[1].refazer, true);
  assert.equal(t20.steps[1].resumo({ ponte: { completo: false } }), "Agora: só a pasta");
  assert.equal(t20.steps[1].resumo({ ponte: { completo: true } }), "Acesso completo escolhido");
  assert.equal(tutorialBadge(t20), "Tutorial 20 · 4 passos · 2 min");
  const c = (ponte) => ({ ...emptyContext(), ponte: { possivel: true, pasta: "/p", ligada: false, completo: false, ...ponte } });
  const f = (x = {}) => ({ ...emptyFlags(), ...x });
  assert.equal(guideView(t20, null, f(), c({})).current, 0);
  assert.equal(guideView(t20, null, f({ completoEntendi: true }), c({ ligada: true })).current, 1, "ligado só na pasta: falta o acesso completo");
  assert.equal(guideView(t20, null, f({ completoEntendi: true }), c({ completo: true })).current, 1, "acesso completo escolhido mas desligado");
  assert.equal(guideView(t20, null, f({ completoEntendi: true }), c({ ligada: true, completo: true })).current, 2);
  assert.equal(guideView(t20, null, f({ completoEntendi: true, completoPedido: true }), c({ ligada: true, completo: true })).current, 3);
  // Voltar para "só a pasta" não reabre o tutorial: o passo 2 fica lembrado.
  assert.equal(guideView(t20, null, f({ completoEntendi: true, completoPedido: true, completoVolta: true, feitos: ["ligar", "pedido"] }), c({ ligada: true })).finished, true);
  // O que a lateral deixou de dizer está aqui, em palavras de quem usa.
  const texto = t20.steps.map((s) => s.text).join("\n");
  for (const dito of [/qualquer comando no seu computador, com os seus poderes/, /Quem administra a máquina compartilhada também alcança/, /confirme na janela que abre/, /"Acesso completo" marcado no seletor/, /"Só a pasta", no seletor/, /Desligar o interruptor corta todo o acesso na hora/, /Abra a Calculadora/]) assert.match(texto, dito);
  assert.doesNotMatch(JSON.stringify([t20.title, t20.summary, texto]), /VPS|SSH|sshd|sandbox|ponte|túnel|backend|servidor/i);
  // O botão do passo 3 leva o pedido ao chat, e avisa em vez de mandar se o acesso completo não está ligado.
  const guia = readFileSync(new URL("../../src/renderer/tutoriais/tutoriais.ts", import.meta.url), "utf8");
  assert.match(guia, /if \(t\.id === "acesso-completo"\) \{\n[^\n]*\n\s+if \(!p\.ligada \|\| !p\.completo\) \{[^\n]*return; \}\n\s+void ctx\.goToChatFromGuide\("Abra a Calculadora\."/);
  const dono = readFileSync(new URL("../../src/renderer/agente/ponte-local.ts", import.meta.url), "utf8");
  assert.match(dono, /"ponte-completo": \(txt\) => \{ txt\.append\(guiaCompleto\.box\)/);
  assert.match(dono, /"Ligar o acesso completo"\); ligarBtn\.type = "button";/);
  assert.match(dono, /ponteDefinirAcesso\("completo"\)/);
  // Na trilha do Claude Code Compartilhado: aparece quando o 19 termina.
  const feito = (ids) => (x) => ids.includes(x.id);
  const vis = (ids) => visibleTutorials(c({}), feito(ids), DO_COMPARTILHADO_COM_PONTE).map((x) => x.id);
  assert.ok(!vis(["claude-login"]).includes("acesso-completo"));
  assert.ok(vis(["claude-login", "este-computador"]).includes("acesso-completo"));
});

test("tutorial 21 (WhatsApp pela UAZAPI): só onde o Hermes usa a UAZAPI; os passos seguem o que a máquina leu dela", () => {
  const t21 = byId("whatsapp-uazapi");
  assert.deepEqual([t21.number, t21.needsUazapi, t21.after, t21.needs], [21, true, undefined, ["whatsapp", "uazapi"]]);
  assert.equal(tutorialBadge(t21), "Tutorial 21 · 4 passos · 4 min");
  assert.deepEqual(t21.steps.map((s) => [s.id, s.body ?? null, s.refazer === true]), [["instancia", "uazapi-instancia", true], ["numero", "uazapi-numero", true], ["webhook", "uazapi-webhook", true], ["teste", null, false]]);
  // Visível só com a máquina reconhecida; sem status ainda (null) ou no bridge nativo, não aparece nem some depois.
  const c = (uazapi) => ({ ...emptyContext(), uazapi });
  const vis = (uazapi) => visibleTutorials(c(uazapi)).some((x) => x.id === "whatsapp-uazapi");
  assert.deepEqual([vis({ possivel: null, info: null }), vis({ possivel: false, info: null }), vis({ possivel: true, info: null })], [false, false, true]);
  // Enquanto a máquina não leu a UAZAPI, o cartão fica "verificando", fora da contagem.
  const known = (uazapi) => ({ ...c({ possivel: true, info: null }), known: { ...emptyContext().known, whatsapp: true, uazapi } });
  assert.equal(tutorialState(t21, null, emptyFlags(), known(false), null), "unknown");
  assert.equal(tutorialState(t21, null, emptyFlags(), known(true), null), "todo");
  const webhook = (x = {}) => ({ ativo: true, endereco: "https://tunel.exemplo.com", eventos: ["messages"], saude: "ok", ultimoErro: null, falhas: 0, ultimaEntrega: null, ...x });
  const info = (x = {}) => ({ url: "https://empresa.uazapi.com", temToken: true, tokenFim: "abcd", erro: null, temSegredo: true,
    instancia: { estado: "connected", nome: "atendimento", perfil: null, numero: "5516999990000", qr: null, codigo: null, ultimaQueda: null, motivoDaQueda: null }, webhooks: [webhook()], ...x });
  const passo = (i, flags = emptyFlags()) => guideView(t21, null, flags, c({ possivel: true, info: i }));
  assert.equal(passo(null).current, 0);
  assert.equal(passo(info({ instancia: null, erro: "a UAZAPI recusou o token da instância" })).current, 0, "token recusado: o passo 1 volta a pedir");
  assert.equal(passo(info({ instancia: { ...info().instancia, estado: "disconnected", numero: null } })).current, 1);
  assert.equal(passo(info({ instancia: { ...info().instancia, estado: "connecting", numero: null } })).current, 1);
  assert.equal(passo(info({ webhooks: [] })).current, 2);
  assert.equal(passo(info({ webhooks: null })).current, 2);
  assert.equal(passo(info({ webhooks: [webhook({ saude: "failing" })] })).current, 2);
  assert.equal(passo(info({ webhooks: [webhook({ ativo: false })] })).current, 2);
  assert.equal(passo(info({ webhooks: [webhook({ saude: "unknown" })] })).current, 3, "a UAZAPI sem estatística ainda não é falha");
  assert.equal(passo(info()).current, 3);
  assert.equal(passo(info(), { ...emptyFlags(), tested: true }).finished, true);
  // Concluído, cada linha diz o que está valendo (e "Trocar" reabre o passo).
  const ctx = c({ possivel: true, info: info() });
  assert.deepEqual(t21.steps.slice(0, 3).map((s) => s.resumo(ctx, null)), ["Servidor: empresa.uazapi.com", "Número: +5516999990000", "Entrega: tunel.exemplo.com"]);
  assert.deepEqual(t21.steps.slice(0, 3).map((s) => s.resumo(c({ possivel: true, info: null }), null)), [null, null, null]);
  // O token não aparece em texto nenhum do tutorial, e o passo do QR do tutorial 3 leva para cá numa máquina com a UAZAPI.
  const guia = readFileSync(new URL("../../src/renderer/tutoriais/tutoriais.ts", import.meta.url), "utf8");
  assert.match(guia, /if \(ctx\.waStatus\.provedor === "uazapi"\) \{ const u = TUTORIAIS\.find\(\(x\) => x\.id === "whatsapp-uazapi"\); if \(u !== undefined\) openGuide\(u\); return; \}/);
  const tela = readFileSync(new URL("../../src/renderer/whatsapp/uazapi-guia.ts", import.meta.url), "utf8");
  assert.match(tela, /registrarPassos\(\{ "uazapi-instancia": [^\n]*"uazapi-numero": [^\n]*"uazapi-webhook": /);
  assert.match(tela, /token\.type = "password"/);
});
