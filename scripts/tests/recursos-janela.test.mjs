// Recursos do app, lado da janela (src/renderer/recursos/recursos.ts): monta o que está ligado, desmonta o que foi
// desligado, tira o que o core pôs na tela por ele e nunca derruba a janela por causa de um recurso.
import { test } from "node:test";
import assert from "node:assert/strict";

const { ligarRecursos } = await import("../../dist/renderer/recursos/recursos.js");
const { linhaDoRecurso, recursosDeConfiguracoes } = await import("../../dist/renderer/recursos/recursos-config.js");
const info = (id, extra = {}) => ({ id, rotulo: id, descricao: `o ${id}.`, versao: "1", ligado: true, falhou: false, adicional: null, estilo: false, ...extra });

/** Uma janela de mentira: anota o que o carregador fez e deixa o teste disparar os eventos do processo principal. */
function janela(modulos, lista = []) {
  const feito = [], ouvintes = {}, invocado = [];
  const deps = {
    api: {
      recursosLista: async () => lista,
      recursoInvocar: async (recurso, nome, payload) => { invocado.push([recurso, nome, payload]); if (nome === "recusa") throw new Error("Error invoking remote method 'recurso:invoke': Error: essa mídia não está mais na lista"); return "ok"; },
      on: (canal, f) => { ouvintes[canal] = f; return () => {}; },
    },
    navegador: (id) => ({ dono: id }),
    tirarDaBarra: (id) => { feito.push(`barra-${id}`); },
    conversa: (id) => ({ dono: id }),
    soltarConversa: (id) => { feito.push(`conversa-${id}`); },
    ligarEstilo: (id) => { feito.push(`estilo+${id}`); return () => { feito.push(`estilo-${id}`); }; },
    aoMudar: (infos) => { feito.push(`pintou:${infos.map((i) => `${i.id}${i.ligado ? "+" : "-"}`).join(",")}`); },
    registrar: (linha) => { feito.push(`log:${linha}`); },
  };
  const r = ligarRecursos(deps, async (id) => { const m = modulos[id]; if (m === undefined) throw new Error("Cannot find module"); return m; });
  return { feito, ouvintes, invocado, sincronizar: r.sincronizar };
}

test("monta o recurso ligado com a API dele, entrega os eventos pelo id e desmonta ao desligar", async () => {
  const visto = [];
  let api;
  const j = janela({ aa: { montar: (a) => { api = a; visto.push("montou"); a.aoEvento((p) => visto.push(`evento:${p}`)); return { desmontar: () => { visto.push("desmontou"); } }; } } });
  await j.sincronizar([info("aa", { estilo: true }), info("bb", { ligado: false })]);
  assert.deepEqual(visto, ["montou"]);
  assert.deepEqual(api.navegador, { dono: "aa" });
  assert.deepEqual(api.conversa, { dono: "aa" }, "a conversa que o recurso recebe é a dele: os ouvintes ficam pelo id");
  assert.equal(await api.invocar("baixar", 7), "ok");
  assert.deepEqual(j.invocado, [["aa", "baixar", 7]], "o id do recurso é o do carregador, não o que o código disser");
  await assert.rejects(() => api.invocar("recusa", null), (e) => { assert.equal(e.message, "essa mídia não está mais na lista", "só a frase do handler, sem o prefixo do Electron"); return true; });
  j.invocado.length = 1;
  j.ouvintes["recurso:evento"]({ recurso: "aa", payload: "x" });
  j.ouvintes["recurso:evento"]({ recurso: "bb", payload: "de outro" });
  assert.deepEqual(visto, ["montou", "evento:x"]);
  // A mesma lista de novo (outra janela mexeu em outro recurso): nada monta duas vezes.
  await j.sincronizar([info("aa", { estilo: true }), info("bb", { ligado: false })]);
  assert.deepEqual(visto, ["montou", "evento:x"]);
  j.ouvintes["recursos:mudou"]([info("aa", { ligado: false, estilo: true }), info("bb", { ligado: false })]);
  await j.sincronizar([info("aa", { ligado: false, estilo: true }), info("bb", { ligado: false })]);
  assert.deepEqual(visto, ["montou", "evento:x", "desmontou"]);
  j.ouvintes["recurso:evento"]({ recurso: "aa", payload: "tarde" });
  assert.deepEqual(visto, ["montou", "evento:x", "desmontou"], "desligado não recebe mais evento");
  assert.deepEqual(j.feito.filter((f) => !f.startsWith("pintou")), ["estilo+aa", "barra-aa", "conversa-aa", "estilo-aa"]);
  assert.equal(j.feito.filter((f) => f.startsWith("pintou")).at(-1), "pintou:aa-,bb-");
});

test("recurso que não carrega, não exporta montar, lança ou não devolve desmontar: fica no registro e a janela segue", async () => {
  const casos = {
    semmontar: {},
    lanca: { montar: () => { throw new Error("quebrou no montar"); } },
    semdesmontar: { montar: () => ({}) },
    bom: { montar: () => ({ desmontar: () => {} }) },
  };
  const j = janela(casos);
  await j.sincronizar([info("falta"), info("semmontar"), info("lanca", { estilo: true }), info("semdesmontar"), info("bom"), info("naoveio", { falhou: true })]);
  const logs = j.feito.filter((f) => f.startsWith("log:"));
  assert.equal(logs.length, 4);
  assert.match(logs[0], /\[recurso falta\] a página não carregou, o app segue sem ela: Cannot find module/);
  assert.match(logs[1], /\[recurso semmontar\].*não exporta a função montar/);
  assert.match(logs[2], /\[recurso lanca\].*quebrou no montar/);
  assert.match(logs[3], /\[recurso semdesmontar\].*não devolveu \{ desmontar \}/);
  // O que o core pôs por ele sai (o montar pode ter criado o botão antes de falhar), inclusive o estilo já ligado.
  assert.deepEqual(j.feito.filter((f) => /^(barra|estilo)/.test(f)), ["barra-falta", "barra-semmontar", "estilo+lanca", "barra-lanca", "estilo-lanca", "barra-semdesmontar"]);
  // O mesmo com a conversa: o montar pode ter se inscrito nela (e ficado com as mensagens da resposta) antes de falhar.
  assert.deepEqual(j.feito.filter((f) => f.startsWith("conversa")), ["conversa-falta", "conversa-semmontar", "conversa-lanca", "conversa-semdesmontar"]);
  assert.ok(j.feito.includes("pintou:falta+,semmontar+,lanca+,semdesmontar+,bom+,naoveio+"), "Configurações pinta a lista mesmo assim");
});

test("desmontar que lança e ouvinte de evento que lança não param os outros", async () => {
  const visto = [];
  const j = janela({
    aa: { montar: (a) => { a.aoEvento(() => { throw new Error("ouvinte quebrou"); }); a.aoEvento((p) => visto.push(p)); return { desmontar: () => { throw new Error("desmontar quebrou"); } }; } },
    bb: { montar: () => ({ desmontar: () => { visto.push("bb saiu"); } }) },
  });
  await j.sincronizar([info("aa"), info("bb")]);
  j.ouvintes["recurso:evento"]({ recurso: "aa", payload: 1 });
  await j.sincronizar([]);
  assert.deepEqual(visto, [1, "bb saiu"]);
  const logs = j.feito.filter((f) => f.startsWith("log:"));
  assert.match(logs[0], /\[recurso aa\] aoEvento lançou: ouvinte quebrou/);
  assert.match(logs[1], /\[recurso aa\] o desmontar falhou: desmontar quebrou/);
  assert.deepEqual(j.feito.filter((f) => f.startsWith("barra")), ["barra-aa", "barra-bb"], "o botão sai mesmo quando o desmontar falha");
  assert.deepEqual(j.feito.filter((f) => f.startsWith("conversa")), ["conversa-aa", "conversa-bb"], "e os ouvintes da conversa também");
});

test("ao desligar, o desmontar do recurso roda antes de a conversa ser solta: ele ainda devolve à caixa o que guardava", async () => {
  const j = janela({ fila: { montar: () => ({ desmontar: () => { j.feito.push("desmontou-fila"); } }) } });
  await j.sincronizar([info("fila")]);
  await j.sincronizar([info("fila", { ligado: false })]);
  assert.deepEqual(j.feito.filter((f) => !f.startsWith("pintou")), ["desmontou-fila", "barra-fila", "conversa-fila"]);
});

test("ligar e desligar depressa: as mudanças são aplicadas uma de cada vez, na ordem", async () => {
  const visto = [];
  let soltar;
  const espera = new Promise((r) => { soltar = r; });
  const feito = [];
  const r = ligarRecursos({
    api: { recursosLista: async () => [], recursoInvocar: async () => null, on: () => () => {} },
    navegador: () => ({}), tirarDaBarra: () => {}, conversa: () => ({}), soltarConversa: () => {}, ligarEstilo: () => () => {}, aoMudar: () => {}, registrar: (l) => feito.push(l),
  }, async () => { await espera; return { montar: () => { visto.push("montou"); return { desmontar: () => { visto.push("desmontou"); } }; } }; });
  const a = r.sincronizar([info("aa")]);
  const b = r.sincronizar([info("aa", { ligado: false })]);
  const c = r.sincronizar([info("aa")]);
  soltar();
  await Promise.all([a, b, c]);
  assert.deepEqual(visto, ["montou", "desmontou", "montou"]);
  assert.deepEqual(feito, []);
});

test("a primeira leitura monta o que já estava ligado; se responder depois de uma mudança, perde para ela", async () => {
  const visto = [];
  const modulos = { aa: { montar: () => { visto.push("montou"); return { desmontar: () => { visto.push("desmontou"); } }; } } };
  const j = janela(modulos, [info("aa")]);
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(visto, ["montou"]);
  const k = janela(modulos, [info("aa")]);
  k.ouvintes["recursos:mudou"]([info("aa", { ligado: false })]);
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(visto, ["montou"], "a lista velha (ligado) não desfaz a mudança que chegou antes dela");
  assert.equal(k.feito.filter((f) => f.startsWith("pintou")).join(), "pintou:aa-");
  assert.equal(j.feito.filter((f) => f.startsWith("pintou")).join(), "pintou:aa+");
});

test("Configurações › Recursos: a linha diz quando o recurso ligado não carregou", () => {
  assert.equal(linhaDoRecurso({ descricao: "Um ⬇ na barra.", ligado: false, falhou: false }), "Um ⬇ na barra.");
  assert.equal(linhaDoRecurso({ descricao: "Um ⬇ na barra.", ligado: true, falhou: false }), "Um ⬇ na barra.");
  assert.match(linhaDoRecurso({ descricao: "Um ⬇ na barra.", ligado: true, falhou: true }), /^Um ⬇ na barra\. Não carregou nesta abertura: desligue e ligue de novo/);
  assert.equal(linhaDoRecurso({ descricao: "Um ⬇ na barra.", ligado: false, falhou: true }), "Um ⬇ na barra.");
});

test("Configurações › Recursos não lista o recurso que é um adicional: quem o instala e liga é o cartão da página Módulos", () => {
  const adicional = { addon: "meu-bot-fila", icone: "message-square-more", area: "Conversa", genero: "a", falta: "Instale.", ligado: "Ligada.", desligado: "Desligada.", venda: "Assine." };
  const infos = [info("baixar-midia", { ligado: false }), info("fila", { adicional }), info("outro")];
  assert.deepEqual(recursosDeConfiguracoes(infos).map((i) => i.id), ["baixar-midia", "outro"]);
  assert.deepEqual(recursosDeConfiguracoes([info("fila", { adicional })]), [], "só com adicionais, o grupo Recursos nem aparece");
});
