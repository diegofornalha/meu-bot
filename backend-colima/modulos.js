'use strict';
/**
 * Módulos de produto (o app meu-bot-diego e os próximos) na máquina, do lado do backend. O meu-bot só conhece este
 * contrato; o código de cada módulo vem do repositório do produto (submódulo) e o instalador dele grava:
 *   ~/.local/share/meu-bot/modulos/<id>/ligado      (existe = ligado; o desinstalador apaga a pasta)
 *   ~/.local/share/meu-bot/modulos/<id>/turno.json  { produto, perfis: ["whatsapp"…],
 *                                                     mcp: { <nome>: <config do Claude Code> },
 *                                                     mcpPorPerfil: { <perfil>: { <nome>: <config> } },
 *                                                     regras: "regras.md",
 *                                                     bloqueadas: ["Bash", "Write"…],
 *                                                     acao: { padroes: [regex…], maxTurns, adendo } }
 *   ~/.local/share/meu-bot/modulos/<id>/provedores.json  [{ name, type: "openai", base_url, model, rotulo, reserva… }]
 *                                                     (opcional: um motor de IA a mais, no formato do providers.json)
 *   ~/.config/meu-bot/modulos/<id>.env              (credenciais, 0600; o app grava, ninguém relê pelo app)
 * A cada turno de um perfil, o server.js junta os módulos ligados daquele perfil cujo produto a licença libera:
 * MCPs num arquivo temporário 0600 (as credenciais entram por ${VAR} só ali, nunca na linha de comando), as regras no
 * prompt de sistema e o ajuste de "ação" (mais passos e um adendo quando a mensagem pede uma tarefa). `bloqueadas`
 * (backend 1.18.13) são ferramentas do Claude Code que o módulo tira do turno: nomes inteiros ("Bash", "Write",
 * "mcp__servidor__ferramenta"), sem padrão com parênteses; somam-se às do nível do WhatsApp e vão em
 * `--disallowedTools`. Serve ao módulo cujo trabalho acontece fora desta máquina (o Claude Code Compartilhado age no
 * computador da pessoa por um MCP e não pode gravar aqui). `mcpPorPerfil` (backend 1.18.40) é para o módulo em que
 * cada MCP vale num lugar (um só no chat, outro só no WhatsApp): do objeto só entra a parte do perfil do turno. Os do
 * WhatsApp só entram no nível "age": não há como saber se a ferramenta de um MCP qualquer só lê. Sem módulos, nada muda.
 * `perguntas: true` (backend 1.18.56) só vale no módulo do produto das Sugestões (perguntas.js): com ele ligado, o turno
 * do perfil roda em duas vias e o agente pergunta com opções para clicar. Aqui a licença da máquina não entra
 * (`perguntasLigadas`): o direito quem confere é o app, que só manda o cabeçalho do turno para quem o tem.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const BASE = path.join(os.homedir(), '.local', 'share', 'meu-bot', 'modulos');
const CONF = path.join(os.homedir(), '.config', 'meu-bot', 'modulos');
const ID_RE = /^[a-z][a-z0-9-]{1,40}$/;
const NOME_MCP_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_REGRAS = 8000;
// Nome de ferramenta do Claude Code, inteiro: "Bash", "NotebookEdit", "mcp__servidor__ferramenta". Sem parênteses,
// vírgula ou espaço: a lista vira um argumento só de --disallowedTools, separado por vírgula.
const FERRAMENTA_RE = /^[A-Za-z][A-Za-z0-9_-]{0,99}$/;
const MAX_BLOQUEADAS = 40;
const MAX_PROVEDORES = 8;

/** KEY=valor cru por linha (o app grava assim, sem aspas: modulos-core.ts credenciaisSh); linhas inválidas ficam de fora. */
function lerEnv(arquivo) {
  const out = {};
  let texto = '';
  try { texto = fs.readFileSync(arquivo, 'utf8'); } catch (_) { return out; }
  for (const linha of texto.split('\n')) {
    const m = /^\s*([A-Z][A-Z0-9_]{0,63})\s*=\s*(.*)$/.exec(linha);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

/** Troca ${VAR} pelos valores do módulo em todas as strings (objetos e listas); VAR ausente vira vazio. */
function expandir(v, env) {
  if (typeof v === 'string') return v.replace(/\$\{([A-Z][A-Z0-9_]{0,63})\}/g, (_, k) => (Object.prototype.hasOwnProperty.call(env, k) ? env[k] : ''));
  if (Array.isArray(v)) return v.map((x) => expandir(x, env));
  if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, expandir(x, env)]));
  return v;
}

/** Regex de uma string do turno.json; inválida = null (ignorada, nunca derruba o turno). */
function regex(s) { try { return typeof s === 'string' && s.length <= 300 ? new RegExp(s, 'i') : null; } catch (_) { return null; } }

/**
 * Módulos ligados para `perfil`, já filtrados pela licença (`produtoOk(nome)`). Devolve
 * { mcp: {nome: config}, origens: {nome: id do módulo que o trouxe}, regras: [texto], acoes: [{ padroes: RegExp[], maxTurns, adendo }], bloqueadas: [nome], ids: [id] }.
 * `bloqueadas` é a união, sem repetição, do que cada módulo que entrou no turno pede (até MAX_BLOQUEADAS nomes por
 * módulo; o que não é nome de ferramenta fica de fora, como o resto do arquivo). Como a lista existe para restringir,
 * o que ficou de fora não some calado: `bloqueadasRecusadas` traz uma linha por módulo ("<id>: …") para o log do turno.
 * `nivel` é o do WhatsApp (nivel-ferramentas.js); sem ele, o `mcpPorPerfil` do WhatsApp não entra.
 */
function paraPerfil(perfil, produtoOk, { base = BASE, conf = CONF, nivel = null } = {}) {
  const out = { mcp: {}, origens: {}, regras: [], acoes: [], bloqueadas: [], bloqueadasRecusadas: [], ids: [] };
  let ids = [];
  try { ids = fs.readdirSync(base).filter((d) => ID_RE.test(d)).sort(); } catch (_) { return out; }
  for (const id of ids) {
    const dir = path.join(base, id);
    if (!fs.existsSync(path.join(dir, 'ligado'))) continue;
    let t;
    try { t = JSON.parse(fs.readFileSync(path.join(dir, 'turno.json'), 'utf8')); } catch (_) { continue; }
    if (t === null || typeof t !== 'object' || typeof t.produto !== 'string' || !produtoOk(t.produto)) continue;
    const perfis = Array.isArray(t.perfis) ? t.perfis : [];
    if (!perfis.includes(perfil) && !perfis.includes('*')) continue;
    out.ids.push(id);
    const env = lerEnv(path.join(conf, `${id}.env`));
    const juntar = (mcp) => {
      if (mcp === null || typeof mcp !== 'object') return;
      for (const [nome, cfg] of Object.entries(mcp)) if (NOME_MCP_RE.test(nome) && cfg !== null && typeof cfg === 'object') { out.mcp[nome] = expandir(cfg, env); out.origens[nome] = id; }
    };
    juntar(t.mcp);
    const doPerfil = t.mcpPorPerfil;
    if (doPerfil !== null && typeof doPerfil === 'object' && Object.prototype.hasOwnProperty.call(doPerfil, perfil) && (perfil !== 'whatsapp' || nivel === 'age')) juntar(doPerfil[perfil]);
    if (typeof t.regras === 'string' && /^[\w.-]+\.md$/.test(t.regras)) {
      try { const r = fs.readFileSync(path.join(dir, t.regras), 'utf8').trim(); if (r !== '') out.regras.push(r.slice(0, MAX_REGRAS)); } catch (_) { /* sem regras */ }
    }
    if (Array.isArray(t.bloqueadas)) {
      const ruins = t.bloqueadas.filter((n) => !nomeDeFerramenta(n)).length;
      if (ruins > 0) out.bloqueadasRecusadas.push(`${id}: ${ruins} de ${t.bloqueadas.length} não ${ruins === 1 ? 'é nome' : 'são nomes'} de ferramenta (nome inteiro, sem parênteses, vírgula ou espaço)`);
      if (t.bloqueadas.length > MAX_BLOQUEADAS) out.bloqueadasRecusadas.push(`${id}: só os ${MAX_BLOQUEADAS} primeiros de ${t.bloqueadas.length} valem`);
      out.bloqueadas = unirBloqueadas(out.bloqueadas, t.bloqueadas.slice(0, MAX_BLOQUEADAS));
    } else if (t.bloqueadas !== undefined) out.bloqueadasRecusadas.push(`${id}: bloqueadas não é lista`);
    const a = t.acao;
    if (a !== null && typeof a === 'object' && Array.isArray(a.padroes)) {
      const padroes = a.padroes.map(regex).filter((r) => r !== null);
      const maxTurns = Number.isInteger(a.maxTurns) && a.maxTurns >= 1 && a.maxTurns <= 200 ? a.maxTurns : null;
      if (padroes.length > 0) out.acoes.push({ padroes, maxTurns, adendo: typeof a.adendo === 'string' ? a.adendo.slice(0, 2000) : '' });
    }
  }
  return out;
}

/**
 * Há um módulo ligado, do produto `produto`, que pede `perguntas: true` para este perfil? Lido a cada turno, como o
 * resto. Só o produto das Sugestões liga as perguntas: o `turno.json` de outro produto (um fork, um módulo importado
 * pelo link) com o mesmo campo não liga nada.
 */
function perguntasLigadas(perfil, produto, { base = BASE } = {}) {
  let ids = [];
  try { ids = fs.readdirSync(base).filter((d) => ID_RE.test(d)).sort(); } catch (_) { return false; }
  for (const id of ids) {
    const dir = path.join(base, id);
    if (!fs.existsSync(path.join(dir, 'ligado'))) continue;
    let t;
    try { t = JSON.parse(fs.readFileSync(path.join(dir, 'turno.json'), 'utf8')); } catch (_) { continue; }
    if (t === null || typeof t !== 'object' || t.produto !== produto || t.perguntas !== true) continue;
    const perfis = Array.isArray(t.perfis) ? t.perfis : [];
    if (perfis.includes(perfil) || perfis.includes('*')) return true;
  }
  return false;
}

/**
 * Junta listas de ferramentas bloqueadas (a do nível do WhatsApp e a dos módulos) numa só, sem repetição e só com
 * nomes de ferramenta válidos; a ordem é a de chegada. O que não é lista ou não é nome fica de fora.
 */
const nomeDeFerramenta = (nome) => typeof nome === 'string' && FERRAMENTA_RE.test(nome);

function unirBloqueadas(...listas) {
  const out = [];
  for (const lista of listas) {
    if (!Array.isArray(lista)) continue;
    for (const nome of lista) if (nomeDeFerramenta(nome) && !out.includes(nome)) out.push(nome);
  }
  return out;
}

/** A mensagem pede uma ação (bate num padrão de algum módulo)? { maxTurns, adendo } com o maior teto; null = conversa. */
function ajusteDaAcao(acoes, texto) {
  const t = String(texto || '');
  const batem = acoes.filter((a) => a.padroes.some((r) => r.test(t)));
  if (batem.length === 0) return null;
  const tetos = batem.map((a) => a.maxTurns).filter((n) => n !== null);
  return { maxTurns: tetos.length > 0 ? Math.max(...tetos) : null, adendo: batem.map((a) => a.adendo).filter(Boolean).join('\n\n') };
}

/** Grava os MCPs do turno num arquivo 0600 (o --mcp-config lê dele); devolve o caminho. Quem chama apaga no fim. */
function arquivoMcp(mcp, { base = BASE } = {}) {
  const dir = path.join(base, '.turnos');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const f = path.join(dir, `${crypto.randomBytes(8).toString('hex')}.json`);
  fs.writeFileSync(f, JSON.stringify({ mcpServers: mcp }), { mode: 0o600 });
  return f;
}

/**
 * Provedores que os módulos ligados e liberados pela licença trazem (provedores.json de cada um), para o
 * providers.load juntar aos da máquina. Lido uma vez, na subida do backend: o instalador do módulo reinicia o backend.
 * Só `openai` (endpoint compatível): um módulo não redefine os modelos do Claude. Cada entrada leva `modulo: <id>`.
 * `key_env` é resolvido só no ~/.config/meu-bot/modulos/<id>.env do módulo, nunca no ambiente da máquina.
 */
function provedores(produtoOk, { base = BASE, conf = CONF } = {}) {
  const out = [];
  let ids = [];
  try { ids = fs.readdirSync(base).filter((d) => ID_RE.test(d)).sort(); } catch (_) { return out; }
  for (const id of ids) {
    const dir = path.join(base, id);
    if (!fs.existsSync(path.join(dir, 'ligado'))) continue;
    let t; let lista;
    try { t = JSON.parse(fs.readFileSync(path.join(dir, 'turno.json'), 'utf8')); } catch (_) { continue; }
    if (t === null || typeof t !== 'object' || typeof t.produto !== 'string' || !produtoOk(t.produto)) continue;
    try { lista = JSON.parse(fs.readFileSync(path.join(dir, 'provedores.json'), 'utf8')); } catch (_) { continue; }
    if (!Array.isArray(lista)) continue;
    const env = lerEnv(path.join(conf, `${id}.env`));
    for (const bruto of lista.slice(0, MAX_PROVEDORES)) {
      if (bruto === null || typeof bruto !== 'object' || String(bruto.type || '').toLowerCase() !== 'openai') continue;
      // A chave só vem das credenciais do próprio módulo (<id>.env): `key_env` nomeia uma delas e vira `key`; chave
      // literal no arquivo e variável do ambiente da máquina não valem.
      const { key: _literal, key_env: nomeDaChave, ...p } = bruto;
      const chave = typeof nomeDaChave === 'string' && Object.prototype.hasOwnProperty.call(env, nomeDaChave) ? env[nomeDaChave] : '';
      out.push({ ...p, ...(chave !== '' ? { key: chave } : {}), modulo: id });
    }
  }
  return out;
}

module.exports = { BASE, CONF, lerEnv, expandir, paraPerfil, perguntasLigadas, unirBloqueadas, ajusteDaAcao, arquivoMcp, provedores };
