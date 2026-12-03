import { test } from "node:test";
import assert from "node:assert/strict";
import { GRAVACAO_CONTROLE, GRAVACAO_DESLIGAR, GRAVACAO_ESTADO, GRAVACAO_LIGAR, EMAIL_RE, respostaGravacao } from "../../dist/main/terminal/gravacao-scripts.js";

/** Uma janela de mentira: ouvintes, body com classes e um relógio que a gente adianta. */
function janela() {
  const ouvintes = {}, classes = new Set(); let agora = 1000;
  const win = {
    addEventListener: (t, f) => { ouvintes[t] = f; }, removeEventListener: (t, f) => { if (ouvintes[t] === f) delete ouvintes[t]; },
    document: { body: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } } },
  };
  const rodar = (s) => new Function("window", "document", "addEventListener", "removeEventListener", "Date", `return ${s}`)(win, win.document, win.addEventListener, win.removeEventListener, { now: () => agora });
  const disparar = (type, extra = {}) => ouvintes[type]?.({ type, isTrusted: true, target: null, key: "a", ...extra });
  return { rodar, disparar, classes, ouvintes, passar: (ms) => { agora += ms; } };
}

test("modo gravação: esconde (classe no body), anota o que veio de fora e devolve ao desligar", () => {
  const j = janela();
  assert.deepEqual(j.rodar(GRAVACAO_LIGAR), { gravando: true });
  assert.ok(j.classes.has("gravando"));
  j.passar(500); j.disparar("pointerdown");
  j.disparar("pointerdown", { isTrusted: false });           // o clique do controle (element.click()) não conta
  j.rodar(GRAVACAO_CONTROLE); j.disparar("keydown", { key: "Escape" });   // tecla do controle: não conta
  j.passar(900); j.disparar("keydown", { key: "c" });          // depois da janela de 800 ms: de fora
  assert.equal(j.rodar(GRAVACAO_ESTADO).fora.length, 2);
  const fim = j.rodar(GRAVACAO_DESLIGAR);
  assert.equal(fim.gravando, false);
  assert.deepEqual(fim.fora.map((f) => f.tipo), ["clique", "tecla"]);
  assert.equal(fim.fora[1].tecla, "caractere", "o que se digitou não sai, só que foi um caractere");
  assert.ok(!j.classes.has("gravando"));
  assert.equal(Object.keys(j.ouvintes).length, 0, "desligado não escuta mais");
  assert.deepEqual(j.rodar(GRAVACAO_DESLIGAR), { gravando: false, fora: [] });
});

test("modo gravação: ligar de novo recomeça a contagem", () => {
  const j = janela();
  j.rodar(GRAVACAO_LIGAR); j.disparar("wheel"); j.rodar(GRAVACAO_DESLIGAR);
  j.rodar(GRAVACAO_LIGAR);
  assert.deepEqual(j.rodar(GRAVACAO_ESTADO), { gravando: true, fora: [] });
});

test("rota do modo gravação: página que não responde vira erro, não ok sem gravando", () => {
  assert.throws(() => respostaGravacao(null), /não respondeu/);
  assert.throws(() => respostaGravacao(undefined), /não respondeu/);
  assert.throws(() => respostaGravacao("x"), /não respondeu/);
  assert.deepEqual(respostaGravacao({ gravando: true }), { gravando: true });
});

test("modo gravação: o que conta como e-mail na tela (inteiro ou cortado)", () => {
  for (const t of ["diegofornalha@gmail.com", "Claude Code · m7@datab…", "conta: a.b+c@empresa.com.br"]) assert.ok(EMAIL_RE.test(t), t);
  for (const t of ["Sua conta", "Plano da conta: Pro · 4 aparelhos", "@ sozinho", "Sessão: 46% · now"]) assert.ok(!EMAIL_RE.test(t), t);
});
