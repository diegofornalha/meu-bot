// Acesso pela web: a página que usa o meu-bot pelo celular. O login é o do console (mesma origem e mesma sessão); a
// conversa vai cifrada até o computador (ligacao.js). Aqui ficam as telas e o que é guardado neste navegador.
import { marked } from "./vendor/marked.js";
import DOMPurify from "./vendor/purify.js";
import { novaIdentidade } from "./cripto.js";
import { Ligacao } from "./ligacao.js";
import { acharConversa, codigoLegivel, comLeitura, comSinal, conversaAberta, doEndereco, enderecoDe, escolhas, lugarDe, nomeDaMaquina, nomeDoNavegador, porData, quando } from "./remoto-core.js";

const cfg = window.MEU_BOT_CONTA;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto !== undefined) e.textContent = texto; return e; };
const mostrar = (e, sim) => { e.hidden = !sim; };

// ---- sessão: a mesma do console (CH_SESSAO em console.js)
const CH_SESSAO = "meu-bot-console-sessao", CH_LOGIN = "meu-bot-remoto-login", CH_ULTIMO = "meu-bot-remoto-ultimo";
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } }, set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } } };
const sessao = () => { const s = ls.get(CH_SESSAO); return s !== null && typeof s.acesso === "string" && Date.parse(s.expiraEm ?? "") > Date.now() + 30_000 ? s : null; };
async function api(metodo, rota, corpo) {
  const s = sessao(), headers = { accept: "application/json" };
  if (corpo !== undefined) headers["content-type"] = "application/json";
  if (s !== null) headers.authorization = `Bearer ${s.acesso}`;
  try { const r = await fetch(`${cfg.api}${rota}`, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); return { status: r.status, corpo: await r.json().catch(() => null) }; }
  catch { return { status: 0, corpo: null }; }
}
const b64url = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const aleatorio = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function entrar() {
  const verifier = aleatorio(48), state = aleatorio(32), challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  ls.set(CH_LOGIN, { state, verifier, em: Date.now(), conversa: pedida ?? doEndereco(location.pathname) });
  location.href = `${cfg.auth}/entrar?${new URLSearchParams({ esquema: "web", state, challenge, app: "meu-bot-console", retorno: `${cfg.console}/remoto` })}`;
}
/** A volta do login (#code&state). Devolve um erro para mostrar, ou null. */
async function voltarDoLogin() {
  const q = new URLSearchParams(location.hash.slice(1)), code = q.get("code"), state = q.get("state");
  if (code === null) return null;
  history.replaceState(null, "", "/remoto");
  const p = ls.get(CH_LOGIN);
  ls.set(CH_LOGIN, null); pedida ??= p?.conversa ?? null;
  if (p === null || p.state !== state || Date.now() - p.em > 600_000) return "Este login passou do prazo. Entre de novo.";
  const r = await api("POST", "/token", { grant: "web", code, verifier: p.verifier });
  if (r.status !== 200 || typeof r.corpo?.acesso !== "string") return r.corpo?.erro ?? "Não deu para entrar agora. Tente de novo.";
  ls.set(CH_SESSAO, { acesso: r.corpo.acesso, expiraEm: r.corpo.expiraEm });
  return null;
}

// ---- o que fica neste navegador: a chave dele (que nem esta página consegue ler) e a chave de cada computador aprovado
const banco = new Promise((ok, nao) => { const r = indexedDB.open("meu-bot-remoto", 1); r.onupgradeneeded = () => { r.result.createObjectStore("guardado"); }; r.onsuccess = () => { ok(r.result); }; r.onerror = () => { nao(r.error); }; });
banco.catch(() => { /* quem usa mostra o motivo */ });
const pedirAoBanco = async (modo, f) => { const db = await banco; return new Promise((ok, nao) => { const r = f(db.transaction("guardado", modo).objectStore("guardado")); r.onsuccess = () => { ok(r.result); }; r.onerror = () => { nao(r.error); }; }); };
const guardar = (k, v) => pedirAoBanco("readwrite", (s) => (v === null ? s.delete(k) : s.put(v, k)));
const pegar = async (k) => (await pedirAoBanco("readonly", (s) => s.get(k))) ?? null;
async function minhaIdentidade() {
  const tem = await pegar("identidade");
  if (tem !== null) return tem;
  const nova = await novaIdentidade();
  await guardar("identidade", nova);
  return nova;
}

// ---- a tela de aviso: login, escolha, código e o que deu errado
function aviso({ titulo = "meu-bot pela web", sub = "", texto = "", codigo = null, lista = null, acao = null, outra = null }) {
  mostrar($("app"), false); mostrar($("aviso"), true);
  $("aviso-titulo").textContent = titulo; $("aviso-sub").textContent = sub; $("aviso-texto").textContent = texto;
  mostrar($("aviso-codigo"), codigo !== null); $("aviso-codigo").textContent = codigo ?? "";
  mostrar($("aviso-escolhas"), lista !== null); $("aviso-escolhas").replaceChildren(...(lista ?? []));
  for (const [b, a] of [[$("aviso-acao"), acao], [$("aviso-outra"), outra]]) { mostrar(b, a !== null); b.textContent = a?.rotulo ?? ""; b.disabled = false; b.onclick = a === null ? null : () => { b.disabled = true; void a.fazer(); }; }
}
const SAIR = { rotulo: "Sair da conta", fazer: sair };
const TROCAR = { rotulo: "Escolher outro computador", fazer: () => escolher(false) };
const pedirLogin = (erro = null) => { aviso({ sub: "Use o seu meu-bot daqui.", texto: erro ?? "Entre com a mesma conta que você usa no computador.", acao: { rotulo: "Entrar com Google ou e-mail", fazer: entrar } }); };

let ligacao = null, atual = null, conversas = [], maquinas = [], podeApagar = false, aberta = null, enviando = false, quantas = 20;
/** A conversa do endereço (/remoto/<id>), à espera da lista do computador. Sobrevive ao login. */
let pedida = null;

function soltar() { ligacao?.desligar(); ligacao = null; }
async function sair() { soltar(); pedida = null; history.replaceState(null, "", "/remoto"); await api("POST", "/sessao/sair", {}); ls.set(CH_SESSAO, null); ls.set(CH_ULTIMO, null); pedirLogin(); }

/** `direto`: abre sozinho o último computador usado, ou o único que existe. */
async function escolher(direto) {
  soltar(); if (aberta !== null) history.replaceState(null, "", "/remoto"); fecharConversa(false);
  if (sessao() === null) { pedirLogin(); return; }
  aviso({ texto: "Procurando os seus computadores…" });
  const r = await api("GET", "/conta/remoto/computadores");
  if (r.status === 401) { ls.set(CH_SESSAO, null); pedirLogin("Sua entrada venceu. Entre de novo."); return; }
  if (r.status !== 200) { aviso({ texto: r.corpo?.erro ?? "Sem resposta do servidor. Confira a internet.", acao: { rotulo: "Tentar de novo", fazer: () => escolher(direto) } }); return; }
  if (!r.corpo.liberado) { aviso({ texto: "Esta conta não tem o Acesso pela web. No computador, abra o meu-bot em Módulos › Adicionais.", acao: { rotulo: "Conferir de novo", fazer: () => escolher(direto) }, outra: SAIR }); return; }
  const todas = escolhas(r.corpo.computadores);
  if (todas.length === 0) { aviso({ texto: "Nenhum computador com o acesso ligado. No computador, abra o meu-bot em Módulos › Adicionais › Acesso pela web e ligue \"Permitir acesso pela web\".", acao: { rotulo: "Já liguei, procurar", fazer: () => escolher(direto) }, outra: SAIR }); return; }
  const ultimo = todas.find((e) => lugarDe(e) === ls.get(CH_ULTIMO)) ?? (todas.length === 1 ? todas[0] : null);
  if (direto && ultimo !== null) { await usar(ultimo); return; }
  aviso({ sub: "Qual computador?", lista: todas.map((e) => {
    const li = el("li"), b = el("button", "linha"); b.type = "button";
    b.append(el("strong", "", e.detalhe === null ? e.nome : `${e.nome} · ${e.detalhe}`), e.noAr ? el("span", "viva", "no ar") : el("span", "", e.vistoEm === null ? "fora do ar" : `fora do ar, visto ${quando(e.vistoEm)}`));
    b.addEventListener("click", () => { void usar(e); });
    li.append(b); return li;
  }), outra: SAIR });
}

async function usar(e) {
  soltar();
  atual = e; conversas = []; ls.set(CH_ULTIMO, lugarDe(e));
  let identidade;
  try { identidade = await minhaIdentidade(); } catch { aviso({ texto: "Este navegador não deixa guardar a chave de acesso. Saia da navegação anônima e abra de novo.", outra: TROCAR }); return; }
  const l = new Ligacao({
    lugar: lugarDe(e), nome: nomeDoNavegador(navigator.userAgent), identidade,
    pinos: { ler: (lugar) => pegar(`pino:${lugar}`), gravar: (lugar, chave) => guardar(`pino:${lugar}`, chave) },
    pedirPasse: async () => {
      if (sessao() === null) return { fim: "login" };
      const r = await api("POST", "/conta/remoto/passe", { device: e.device, app: e.app, papel: "navegador" });
      return r.status === 200 ? { passe: r.corpo.passe } : r.status === 401 ? { fim: "login" } : r.status === 403 ? { fim: "sem-acesso" } : null;
    },
    abrir: (passe) => new WebSocket(`${cfg.api.replace(/^http/, "ws")}/remoto/ws`, ["meu-bot-remoto.v1", `passe.${passe}`]),
    mudou: (s) => { if (ligacao === l) pintarLigacao(s); },
    aoVivo: (s) => { if (ligacao === l) sinal(s); },
  });
  ligacao = l;
  await l.ligar();
}

const PAROU = {
  "sem-acesso": "O acesso a este computador acabou: ele foi removido no computador, ou a assinatura venceu.",
  negado: "O computador não permitiu este navegador, ou passaram os 5 minutos.",
  removido: "Este navegador foi removido no computador. Para voltar a usar, peça acesso de novo.",
  ocupado: "Outro navegador está pedindo acesso agora. Espere um pouco e peça de novo.",
  tentativas: "Muitos pedidos de acesso nesta hora. Por segurança, o computador só aceita navegador novo mais tarde.",
  caiu: "A conexão caiu antes de pedir o acesso.",
  falhou: "O computador encerrou a conexão.",
};
function pintarLigacao(s) {
  const nome = atual.detalhe === null ? atual.nome : `${atual.nome} · ${atual.detalhe}`, l = ligacao;
  const usando = !$("app").hidden;
  $("ponto").classList.toggle("viva", s.fase === "dentro");
  if (s.fase === "dentro") { mostrar($("aviso"), false); mostrar($("app"), true); $("pc-nome").textContent = nome; faixa(null); enviando = false; if (aberta !== null) aberta = { ...aberta, acabou: false, vivo: null }; pintarConversa(); void carregar(); return; }
  // No meio do uso, uma queda não tira a pessoa da tela: a faixa diz o que houve e a página religa sozinha.
  if (usando && s.fase === "ligando") { faixa("Ligando de novo ao computador…"); pintarConversa(); return; }
  if (usando && s.fase === "fora") { faixa(foraDoAr(s)); pintarConversa(); return; }
  if (s.fase === "ligando") { aviso({ sub: nome, texto: "Ligando ao computador…", outra: TROCAR }); return; }
  if (s.fase === "fora") { aviso({ sub: nome, texto: `${foraDoAr(s)} Esta página entra sozinha quando ele voltar.`, outra: TROCAR }); return; }
  if (s.fase === "pedir") { aviso({ sub: nome, texto: "É a primeira vez deste navegador. O computador vai perguntar se pode, com um código igual ao que aparece aqui.", acao: { rotulo: "Pedir acesso", fazer: () => l.pedirAcesso() }, outra: TROCAR }); return; }
  if (s.fase === "codigo") { aviso({ sub: nome, codigo: codigoLegivel(s.codigo), texto: "Confira se o mesmo código está na tela do computador e clique em Permitir lá. Vale 5 minutos.", outra: TROCAR }); return; }
  if (s.fase === "confirmar") { aviso({ sub: nome, codigo: codigoLegivel(s.codigo), texto: "O computador mostrou este mesmo código e você clicou em Permitir? Se nada apareceu lá, ou o código era outro, não continue.", acao: { rotulo: "Sim, era este código", fazer: () => l.confirmar() }, outra: { rotulo: "Não", fazer: naoEraOCodigo } }); return; }
  if (s.motivo === "login") { pedirLogin("Sua entrada venceu. Entre de novo para continuar."); return; }
  if (s.motivo === "chave") { aviso({ sub: nome, texto: "A chave deste computador mudou desde a última vez. Isso acontece se você reinstalou o meu-bot ou saiu da conta nele. Se não foi o caso, não continue.", acao: { rotulo: "Fui eu, pedir acesso de novo", fazer: () => l.pedirAcesso(true) }, outra: TROCAR }); return; }
  aviso({ sub: nome, texto: PAROU[s.motivo] ?? PAROU.falhou, acao: s.motivo === "sem-acesso" ? { rotulo: "Tentar de novo", fazer: () => l.ligar() } : { rotulo: "Pedir acesso de novo", fazer: () => l.pedirAcesso() }, outra: TROCAR });
}
/** Se a pessoa permitiu lá um código que não era o daqui, quem entrou foi outro: só no computador dá para tirar. */
function naoEraOCodigo() { soltar(); aviso({ texto: "Este navegador não vai usar o computador. Se você clicou em Permitir lá, abra Módulos › Acesso pela web no computador e toque em \"Remover acesso\" em todos os que não reconhecer.", acao: { rotulo: "Voltar aos computadores", fazer: () => escolher(false) } }); }
const foraDoAr = (s) => `Computador fora do ar${s.vistoEm === null ? "" : `, visto ${quando(s.vistoEm)}`}. Ele pode estar desligado, dormindo ou sem internet.`;
function faixa(texto) { for (const f of [$("faixa"), $("faixa-conversa")]) { mostrar(f, texto !== null); f.textContent = texto ?? ""; } }

// ---- conversas
async function carregar() {
  try {
    const r = await ligacao.pedir("listar");
    conversas = porData(r.conversas); maquinas = r.maquinas; podeApagar = r.apaga === true; pintarLista();
    if (pedida !== null) { const id = pedida; pedida = null; abrirPedida(id); }
    else if (aberta !== null) await reler();
  } catch (e) { if (ligacao?.estado.fase === "dentro") faixa(e.message); }
}
function pintarLista() {
  const varias = maquinas.length > 1;
  $("conversas").replaceChildren(...(conversas.length === 0 ? [el("li", "nada", "Nenhuma conversa ainda. Toque em Nova para começar.")] : conversas.map((c) => {
    const li = el("li"), b = el("button", "linha"); b.type = "button";
    if (aberta?.id === c.id) b.setAttribute("aria-current", "true");
    b.append(el("strong", "", c.titulo), c.ocupada ? el("span", "viva", "respondendo…") : el("span", "", `${varias ? `${nomeDaMaquina(c.maquina)} · ` : ""}${quando(c.atualizadaEm)}`));
    b.addEventListener("click", () => { abrirConversa(c); });
    li.append(b); if (podeApagar) li.append(lixeira(c)); return li;
  })));
}
/** O primeiro toque pergunta, o segundo (em até 4 s) apaga: no celular é fácil esbarrar, e apagar não tem volta. */
function lixeira(c) {
  const b = el("button", "lixeira"), rotulo = (t) => { b.setAttribute("aria-label", `${t}: ${c.titulo}`); };
  b.type = "button"; b.append(document.importNode($("icone-lixeira").content, true)); rotulo("Apagar conversa");
  let prazo = null;
  const desarmar = () => { clearTimeout(prazo); prazo = null; b.classList.remove("armada"); b.replaceChildren(document.importNode($("icone-lixeira").content, true)); rotulo("Apagar conversa"); };
  b.addEventListener("click", () => {
    if (prazo === null) { b.classList.add("armada"); b.textContent = "Apagar?"; rotulo("Confirmar: apagar conversa"); prazo = setTimeout(desarmar, 4000); return; }
    clearTimeout(prazo); b.disabled = true;
    void apagar(c.id).catch((e) => { b.disabled = false; desarmar(); faixa(`Não apaguei: ${e.message}`); });
  });
  return b;
}
async function apagar(id) {
  await ligacao.pedir("apagar", { conversa: id });
  conversas = conversas.filter((c) => c.id !== id); faixa(null);
  if (aberta?.id === id) { if (history.state?.conversa) history.back(); else fecharConversa(); } else pintarLista();
}
function abrirConversa(c) {
  if (aberta?.id === c.id) return;
  // Uma entrada só no histórico: trocar de conversa ou recarregar não faz o "voltar" passar por todas.
  if (history.state?.conversa) history.replaceState({ conversa: true }, "", enderecoDe(c)); else history.pushState({ conversa: true }, "", enderecoDe(c));
  aberta = { ...conversaAberta(c.id), sessao: c.sessao ?? null, titulo: c.titulo }; quantas = 20; enviando = false; $("texto").value = "";
  $("app").classList.add("aberta"); pintarLista(); pintarConversa(true); void reler(true);
}
function fecharConversa(relerLista = true) {
  aberta = null; $("app").classList.remove("aberta");
  if (relerLista) { pintarLista(); if (ligacao?.estado.fase === "dentro") void carregar(); }
}
function abrirPedida(id) {
  const c = acharConversa(conversas, id);
  if (c !== null) { abrirConversa(c); return; }
  history.replaceState(null, "", "/remoto"); if (aberta !== null) fecharConversa(false);
  faixa("A conversa deste link não está neste computador. Ela pode ter sido apagada ou arquivada, ou ser de outro computador.");
}
window.addEventListener("popstate", () => {
  const id = doEndereco(location.pathname);
  if (id === null) { pedida = null; if (aberta !== null) fecharConversa(); } else if (ligacao?.estado.fase === "dentro") abrirPedida(id); else pedida = id;
});

async function reler(noFim = false) {
  const id = aberta?.id;
  if (id === undefined) return;
  try { const r = await ligacao.pedir("ler", { conversa: id, ultimas: quantas }); if (aberta?.id === id) { aberta = comLeitura(aberta, r); if (history.state?.conversa) history.replaceState({ conversa: true }, "", enderecoDe(aberta)); pintarConversa(noFim); } }
  catch (e) { if (aberta?.id === id && ligacao?.estado.fase === "dentro") faixa(e.message); }
}
let ultimoSinal = 0;
// Resposta em andamento e silêncio (um aviso se perdeu, ou o agente trabalha calado): confere com o computador.
setInterval(() => { if (aberta?.ocupada && !document.hidden && ligacao?.estado.fase === "dentro" && Date.now() - ultimoSinal > 10_000) { ultimoSinal = Date.now(); void reler(); } }, 5000);
function sinal(s) {
  ultimoSinal = Date.now();
  if (aberta === null) return;
  const r = comSinal(aberta, s, enviando);
  aberta = r.c;
  if (s.conversa === aberta.id && s.s !== "texto") enviando = false;
  agendarPintura();
  if (r.reler) void reler();
  // O .jsonl de uma conversa nova só é conhecido um instante depois da primeira resposta.
  if (s.s === "fim" && s.conversa === aberta.id && aberta.sessao === null) setTimeout(() => { void reler(); }, 3000);
}

// O texto do agente é dele, não nosso: passa pela limpeza antes de virar página, sem imagem, formulário nem estilo.
// Lista fechada, sem `id` nem `class`: a resposta não se passa por um botão da página nem toma o lugar de um. Não usar
// USE_PROFILES aqui: ele troca as duas listas pelas dele.
const LIMPEZA = { ALLOWED_TAGS: ["#text", "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "del", "s", "u", "sub", "sup", "code", "pre", "kbd", "blockquote", "ul", "ol", "li", "a", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "details", "summary"], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, ADD_URI_SAFE_ATTR: ["start", "colspan", "rowspan"], ALLOWED_ATTR: ["href", "title", "start", "colspan", "rowspan", "target", "rel"], ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i };
DOMPurify.addHook("afterSanitizeAttributes", (n) => { if (n.tagName === "A") { n.setAttribute("target", "_blank"); n.setAttribute("rel", "noopener noreferrer"); } });
const paraHtml = (texto) => DOMPurify.sanitize(marked.parse(texto, { async: false, gfm: true, breaks: true }), { ...LIMPEZA, RETURN_DOM_FRAGMENT: true }) ?? texto; // null: não deu para limpar, vai como texto puro
const bolhaDoAgente = (texto) => { const d = el("div", "m m-agente"); d.append(paraHtml(texto)); return d; };
/** As bolhas prontas, para não refazer a conversa inteira a cada pedaço ao vivo. */
let bolhas = new Map();
function pintarConversa(noFim = false) {
  if (aberta === null) return;
  const caixa = $("mensagens"), seguia = noFim || caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 80, prontas = new Map(), nos = [];
  if (aberta.total > aberta.mensagens.length && aberta.mensagens.length > 0 && quantas < 100) { const b = el("button", "btn btn-ghost", "Ver mais antigas"); b.type = "button"; b.addEventListener("click", () => { quantas = 100; b.disabled = true; void reler(); }); nos.push(b); }
  for (const m of aberta.mensagens) {
    const k = `${aberta.id}:${m.indice}:${m.de}:${m.texto}`, n = bolhas.get(k) ?? (m.de === "pessoa" ? el("div", "m m-pessoa", m.texto) : bolhaDoAgente(m.texto));
    prontas.set(k, n); nos.push(n);
  }
  bolhas = prontas;
  if (aberta.vivo !== null && aberta.vivo !== "") nos.push(bolhaDoAgente(aberta.vivo)); else if (aberta.ocupada) nos.push(el("p", "m-aviso", "O agente está respondendo…"));
  for (const a of aberta.avisos) nos.push(el("p", a.ruim ? "m-aviso ruim" : "m-aviso", a.texto));
  caixa.replaceChildren(...nos);
  $("titulo").textContent = aberta.titulo;
  const dentro = ligacao?.estado.fase === "dentro", ocupada = aberta.ocupada || enviando;
  mostrar($("enviar"), !ocupada); mostrar($("parar"), ocupada);
  $("enviar").disabled = $("parar").disabled = !dentro;
  if (seguia) caixa.scrollTop = caixa.scrollHeight;
}
let pintura = null;
function agendarPintura() { pintura ??= setTimeout(() => { pintura = null; pintarConversa(); }, 120); }

const caixa = $("texto");
const ajustarAltura = () => { caixa.rows = Math.min(8, Math.max(1, caixa.value.split("\n").length)); };
caixa.addEventListener("input", ajustarAltura);
// Enter manda só com teclado de verdade; no celular ele pula linha.
caixa.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover: hover) and (pointer: fine)").matches) { e.preventDefault(); $("escrever").requestSubmit(); } });
$("escrever").addEventListener("submit", (e) => { e.preventDefault(); void enviar(); });
async function enviar() {
  const texto = caixa.value.trim(), c = aberta;
  if (texto === "" || c === null || c.ocupada || enviando || ligacao?.estado.fase !== "dentro") return;
  enviando = true; caixa.value = ""; ajustarAltura();
  const antes = c.mensagens, indice = (antes.at(-1)?.indice ?? -1) + 1;
  aberta = { ...c, avisos: [], mensagens: [...antes, { indice, de: "pessoa", texto }], total: c.total + 1 };
  pintarConversa(true);
  try { await ligacao.pedir("enviar", { conversa: c.id, texto }); }
  catch (x) {
    if (aberta?.id !== c.id) return;
    // Sem resposta, a mensagem pode ter chegado: a conversa é relida antes de a pessoa mandar de novo.
    enviando = false; if (caixa.value === "") { caixa.value = texto; ajustarAltura(); }
    aberta = { ...aberta, mensagens: antes, total: c.total, avisos: [{ ruim: true, texto: `Não mandei: ${x.message}` }] };
    pintarConversa(true); void reler();
  }
}
$("parar").addEventListener("click", () => { if (aberta !== null) ligacao.pedir("parar", { conversa: aberta.id }).catch((e) => { faixa(e.message); }); });
$("voltar").addEventListener("click", () => { history.back(); });

$("nova").addEventListener("click", () => {
  mostrar($("menu-pc"), false);
  if (maquinas.length <= 1) { void criar(maquinas[0] ?? "local"); return; }
  $("maquinas").replaceChildren(...maquinas.map((m) => { const b = el("button", "btn btn-ghost", nomeDaMaquina(m)); b.type = "button"; b.addEventListener("click", () => { mostrar($("menu-nova"), false); void criar(m); }); return b; }));
  mostrar($("menu-nova"), $("menu-nova").hidden);
});
async function criar(maquina) {
  $("nova").disabled = true;
  try { const r = await ligacao.pedir("criar", { maquina }); abrirConversa({ id: r.conversa, titulo: "Nova conversa" }); caixa.focus(); }
  catch (e) { faixa(e.message); }
  $("nova").disabled = false;
}
$("pc").addEventListener("click", () => { mostrar($("menu-nova"), false); mostrar($("menu-pc"), $("menu-pc").hidden); });
$("trocar").addEventListener("click", () => { mostrar($("menu-pc"), false); void escolher(false); });
$("sair").addEventListener("click", () => { mostrar($("menu-pc"), false); void sair(); });

document.addEventListener("visibilitychange", () => { if (!document.hidden) ligacao?.acordar(); });
window.addEventListener("online", () => { ligacao?.acordar(); });

pedida = doEndereco(location.pathname);
if (pedida === null || !history.state?.conversa) history.replaceState(null, "", `/remoto${location.hash}`);
const erroDoLogin = await voltarDoLogin();
if (erroDoLogin !== null) pedirLogin(erroDoLogin); else await escolher(true);
