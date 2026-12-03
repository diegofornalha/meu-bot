import { test } from "node:test";
import assert from "node:assert/strict";
import { GRAVACAO_CONTROLE, GRAVACAO_DESLIGAR, GRAVACAO_ESTADO, GRAVACAO_LIGAR, EMAIL_RE, marcadorPessoal, respostaGravacao } from "../../dist/main/terminal/gravacao-scripts.js";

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

/** DOM de mentira, só o que o marcador usa. */
class Txt { constructor(v) { this.nodeType = 3; this.nodeValue = v; this.parentElement = null; } }
class El {
  constructor(tag, filhos = [], extra = {}) { this.nodeType = 1; this.tagName = tag; this.childNodes = []; this.attrs = {}; this.cls = new Set(); this.parentElement = null; Object.assign(this, extra); for (const f of filhos) this.appendChild(f); }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get textContent() { return this.childNodes.map((n) => n.nodeType === 3 ? n.nodeValue : n.textContent).join(""); }
  get classList() { const c = this.cls; return { add: (x) => c.add(x), remove: (x) => c.delete(x), contains: (x) => c.has(x) }; }
  hasAttribute(a) { return a in this.attrs; } setAttribute(a, v) { this.attrs[a] = v; }
  appendChild(n) { if (n.parentElement) n.parentElement.childNodes = n.parentElement.childNodes.filter((x) => x !== n); n.parentElement = this; this.childNodes.push(n); }
  replaceChild(novo, velho) { const i = this.childNodes.indexOf(velho); if (novo.parentElement) novo.parentElement.childNodes = novo.parentElement.childNodes.filter((x) => x !== novo); this.childNodes[i] = novo; novo.parentElement = this; velho.parentElement = null; }
  todos() { return this.childNodes.filter((n) => n.nodeType === 1).flatMap((n) => [n, ...n.todos()]); }
}
const doc = (body) => ({ createElement: (t) => new El(t.toUpperCase()), querySelectorAll: (s) => body.todos().filter((e) => s.startsWith(".") ? e.cls.has(s.slice(1)) : e.hasAttribute(s.slice(1, -1))) });

test("modo gravação: esconde só o que mostra e-mail e desfaz ao desligar", () => {
  const sozinho = new El("STRONG", [new Txt("diegofornalha@gmail.com")]);
  const misto = new El("DIV", [new El("SPAN", [new Txt("•")]), new Txt("Claude Code · m7@datab…"), new El("BUTTON", [new Txt("sair")])]);
  const campo = new El("INPUT", [], { value: "a@empresa.com" });
  const limpo = new El("P", [new Txt("Plano da conta: Pro")]);
  const body = new El("BODY", [sozinho, misto, campo, limpo]);
  const m = marcadorPessoal(doc(body), EMAIL_RE, "gp");
  m.marca(body);
  assert.ok(sozinho.cls.has("gp"), "texto sozinho: o próprio elemento");
  assert.ok(!misto.cls.has("gp"), "contêiner com outros elementos fica à vista");
  const envolto = misto.childNodes[1];
  assert.equal(envolto.tagName, "SPAN"); assert.ok(envolto.cls.has("gp")); assert.equal(envolto.textContent, "Claude Code · m7@datab…");
  assert.ok(campo.cls.has("gp"), "campo com e-mail no valor");
  assert.ok(!limpo.cls.has("gp"));
  // o texto perde o e-mail: volta a aparecer
  sozinho.childNodes[0].nodeValue = "Entrar"; m.marca(sozinho.childNodes[0]);
  assert.ok(!sozinho.cls.has("gp"));
  m.limpa();
  assert.equal(misto.childNodes[1].nodeType, 3, "desligar tira o span e devolve o texto ao lugar");
  assert.equal(misto.textContent, "•Claude Code · m7@datab…sair");
  assert.ok(!campo.cls.has("gp"));
});

test("modo gravação: o script leva o marcador inteiro (roda na página sem nada de fora)", () => {
  assert.match(GRAVACAO_LIGAR, /function marcadorPessoal\(doc, re, cls\)/);
  assert.match(GRAVACAO_DESLIGAR, /g\.pessoal\.limpa\(\)/);
});
