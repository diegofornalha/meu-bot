#!/usr/bin/env node
/**
 * claude-global.js — o Claude Code Global da máquina: a assinatura do root servindo todos os usuários, sem que o token
 * do root chegue a nenhum deles. Serviço do root (systemd meu-bot-claude-global), só em 127.0.0.1.
 *
 * O `claude` de cada usuário fala com este intermediário (ANTHROPIC_BASE_URL) no modo assinatura, com a chave do
 * usuário no lugar do token (CLAUDE_CODE_OAUTH_TOKEN; ver a conta "global" em contas-claude.js). Aqui a chave é
 * conferida, a autorização vira o token de acesso de uma conta do root e o pedido segue para api.anthropic.com; o
 * streaming e os cabeçalhos de limite voltam intactos, então o backend do usuário vê os rate_limit_event como sempre.
 *
 * - Rodízio do root: o mesmo registro de contas do tutorial 2, na pasta do root. Uma conta do root no limite passa
 *   para a próxima antes de responder; todas no limite, volta um 429 com os cabeçalhos de limite da Anthropic
 *   (status rejected e a hora do reset), e o usuário cai para a conta própria dele na hora.
 * - Renovação: só este processo renova o token (o refreshToken gira a cada renovação; cópias quebrariam), gravando de
 *   volta no mesmo .credentials.json, de forma atômica, então o `claude` do próprio root segue funcionando.
 * - Só passam os caminhos de mensagens. A API OAuth aceita mais coisa com o mesmo token (criar chave de API, por
 *   exemplo): um usuário não pode usar o intermediário para tirar uma credencial da conta do root.
 *
 * - Contas de usuários: com `contribuicao` ligada, o usuário entrega ao rodízio a conta que acabou de logar, e ela
 *   passa a atender todos; com `exigirConta`, quem precisa de conta e não tem uma válida não conversa (regras em
 *   claude-global-contas.js; quem precisa vem do provisionador, em exigencia.json).
 *
 * Arquivos (root, 700/600): /etc/meu-bot/claude-global/config.json ({porta, contribuicao, exigirConta, tiramContas}), chaves/<usuario> (a chave de cada um),
 * uso.json (chamadas por usuário), uso-diario.json (tokens e peso por dia, usuário, conta do root e modelo; só
 * quantidades, nunca conteúdo: ver claude-global-uso.js). Sem dependências npm.
 */
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const zlib = require('node:zlib');
const contasClaude = require('./contas-claude');
const medicao = require('./claude-global-uso');
const contasDeUsuarios = require('./claude-global-contas');
const { janelasDoUso } = require('./account-status');

const ETC = process.env.MEU_BOT_CLAUDE_GLOBAL_ETC || '/etc/meu-bot/claude-global';
const CHAVES = path.join(ETC, 'chaves');
const USO = path.join(ETC, 'uso.json');
const USO_DIARIO = path.join(ETC, 'uso-diario.json');
const ROOT_CLAUDE = process.env.MEU_BOT_CLAUDE_GLOBAL_HOME || '/root/.claude';
const UPSTREAM = process.env.MEU_BOT_CLAUDE_GLOBAL_UPSTREAM || 'api.anthropic.com';
// O mesmo cliente OAuth do Claude Code (TOKEN_URL e CLIENT_ID do binário 2.1.x).
const TOKEN_URL = 'https://platform.claude.com/v1/oauth/token';
const CLIENT_ID = '9d1c250a-e61b-44d9-88ed-5944d1962f5e';
/** Renova quando faltam menos de 5 min. */
const MARGEM_MS = 5 * 60_000;
const MAX_CORPO = 64 * 1024 * 1024;
const CHAVE_RE = /^[A-Za-z0-9]{32,128}$/;
const USUARIO_RE = /^[a-z_][a-z0-9_-]{0,31}$/;
/** O que o Claude Code precisa para conversar; o resto da API (OAuth, contas) não passa. */
const PERMITIDO = [/^\/v1\/messages(\/count_tokens)?(\?.*)?$/, /^\/v1\/models(\?.*)?$/];

const log = (m) => process.stdout.write(`${new Date().toISOString()} ${m}\n`);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } };
function writeJsonAtomico(f, v, mode = 0o600) {
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, typeof v === 'string' ? v : JSON.stringify(v), { mode });
  fs.renameSync(tmp, f);
}

// ---- chaves dos usuários (relidas quando a pasta muda) ----
let chaves = new Map(); // chave → usuário
let carimboChaves = null;
function carregarChaves() {
  let st = null; try { st = fs.statSync(CHAVES); } catch (_) { chaves = new Map(); carimboChaves = null; return; }
  const nomes = fs.readdirSync(CHAVES);
  const carimbo = `${st.mtimeMs}:${nomes.length}:${nomes.map((n) => { try { return fs.statSync(path.join(CHAVES, n)).mtimeMs; } catch (_) { return 0; } }).join(',')}`;
  if (carimbo === carimboChaves) return;
  const m = new Map();
  for (const n of nomes) {
    if (!USUARIO_RE.test(n)) continue;
    const k = String(fs.readFileSync(path.join(CHAVES, n), 'utf8')).trim();
    if (CHAVE_RE.test(k)) m.set(k, n);
  }
  chaves = m; carimboChaves = carimbo;
}
function usuarioDaChave(req) {
  const auth = String(req.headers.authorization || '');
  const k = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : String(req.headers['x-api-key'] || '').trim();
  if (!CHAVE_RE.test(k)) return null;
  carregarChaves();
  return chaves.get(k) || null;
}

// ---- uso por usuário (o admin mostra quem gasta o global) ----
const uso = readJson(USO) || {};
let usoSujo = false;
function anotarUso(usuario, conta, status) {
  const u = uso[usuario] || { chamadas: 0, limites: 0 };
  u.chamadas += 1; u.ultima = Math.floor(Date.now() / 1000); u.conta = conta;
  if (status === 429) u.limites = (u.limites || 0) + 1;
  uso[usuario] = u; usoSujo = true;
}

// ---- uso por dia (quem pesa mais no limite das contas do root) ----
// Medir é cortesia: nada daqui pode derrubar nem atrasar uma conversa, então tudo é cercado e o erro vai só para o log.
const diario = medicao.abrirDoc(readJson(USO_DIARIO));
let diarioSujo = false;
let diaPodado = null;
/** O usuário recebeu um 429 (o limite das contas do root, ou o da Anthropic passado adiante): conta no dia. */
function anotarLimite(usuario) {
  try { const agora = Date.now(); medicao.somarLimite(diario, { dia: medicao.diaDe(agora), usuario, agora }); diarioSujo = true; } catch (e) { log(`uso por dia: ${e.message}`); }
}
/** É uma conversa (e não contagem de tokens nem lista de modelos)? Só ela traz `usage` e só ela pesa no limite. */
const ehConversa = (req) => req.method === 'POST' && /^\/v1\/messages(\?.*)?$/.test(String(req.url));
/**
 * Lê o `usage` de uma cópia da resposta enquanto ela segue para o usuário, e soma no dia quando a resposta acaba.
 * Quem lê é um ouvinte a mais no mesmo fluxo: o `pipe` continua mandando os mesmos bytes, no mesmo ritmo.
 */
function medir(r, res, usuario, conta) {
  try {
    if (!r || typeof r.on !== 'function') return;
    const leitor = medicao.leitorDeUso(r.headers, (lido) => {
      try { const agora = Date.now(); medicao.somarNoDia(diario, { dia: medicao.diaDe(agora), usuario, conta, uso: lido, agora }); diarioSujo = true; } catch (e) { log(`uso por dia: ${e.message}`); }
    });
    r.on('data', (p) => leitor.escrever(p));
    // 'close' vem no fim normal e também quando a Anthropic corta a resposta: o que foi lido até ali conta.
    r.once('close', () => leitor.fim());
    // O usuário fechou no meio: o `pipe` para de puxar a resposta e o 'close' dela pode demorar; fecha a conta já.
    if (res && typeof res.once === 'function') res.once('close', () => leitor.fim());
  } catch (e) { log(`uso por dia: ${e.message}`); }
}
function gravarUso() {
  if (usoSujo) { usoSujo = false; try { writeJsonAtomico(USO, uso); } catch (e) { log(`uso: não gravei (${e.message})`); } }
  if (diarioSujo) {
    diarioSujo = false;
    try {
      const hoje = medicao.diaDe(Date.now());
      if (hoje !== diaPodado) { medicao.podar(diario, hoje); diaPodado = hoje; }
      writeJsonAtomico(USO_DIARIO, diario);
    } catch (e) { log(`uso por dia: não gravei (${e.message})`); }
  }
}
setInterval(gravarUso, 30_000).unref();

// ---- contas do root e tokens ----
// O teto é maior que o de um usuário comum: além das contas do admin, aqui ficam as que os usuários entregam.
const contas = contasClaude.abrir({ log: (m) => log(`contas: ${m}`), maxContas: 40 });
const credDe = (c) => path.join(c.home || ROOT_CLAUDE, '.credentials.json');
const renovando = new Map(); // arquivo → Promise

/**
 * Erro que é do login da conta (sem login, sem refreshToken, renovação recusada pela Anthropic): só este bloqueia a
 * conta até o admin entrar de novo. Queda de rede, timeout e 5xx não dizem nada sobre o login.
 */
function erroDeLogin(msg) { const e = new Error(msg); e.login = true; return e; }
/** A renovação foi recusada por causa do login (4xx, fora 408 e 429)? 5xx, 408 e 429 são do servidor ou passageiros. */
const recusaDeLogin = (status) => status >= 400 && status < 500 && status !== 408 && status !== 429;

async function renovar(arq) {
  const doc = readJson(arq);
  const o = doc && doc.claudeAiOauth;
  if (!o || !o.refreshToken) throw erroDeLogin('sem refreshToken no login do root');
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: o.refreshToken, client_id: CLIENT_ID, scope: (o.scopes || []).join(' ') }),
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok || !corpo.access_token) { const e = new Error(`renovação recusada (${r.status})`); e.login = recusaDeLogin(r.status); throw e; }
  // Relê antes de gravar: o `claude` do root pode ter renovado nesse meio tempo; o mais novo vence.
  const atual = readJson(arq) || doc;
  const a = atual.claudeAiOauth || o;
  if (typeof a.expiresAt === 'number' && a.expiresAt - Date.now() > MARGEM_MS && a.accessToken !== o.accessToken) return a.accessToken;
  a.accessToken = corpo.access_token;
  if (corpo.refresh_token) a.refreshToken = corpo.refresh_token;
  if (corpo.expires_in) a.expiresAt = Date.now() + corpo.expires_in * 1000;
  if (corpo.refresh_token_expires_in) a.refreshTokenExpiresAt = Date.now() + corpo.refresh_token_expires_in * 1000;
  atual.claudeAiOauth = a;
  writeJsonAtomico(arq, atual);
  log(`token renovado (${path.dirname(arq)})`);
  return a.accessToken;
}
async function tokenDe(c, forcar = false) {
  const arq = credDe(c);
  const o = (readJson(arq) || {}).claudeAiOauth;
  if (!o || !o.accessToken) throw erroDeLogin('conta do root sem login');
  if (!forcar && typeof o.expiresAt === 'number' && o.expiresAt - Date.now() > MARGEM_MS) return o.accessToken;
  if (!renovando.has(arq)) renovando.set(arq, renovar(arq).finally(() => renovando.delete(arq)));
  try { return await renovando.get(arq); } catch (e) {
    // Renovar falhou mas o token ainda vale alguns minutos: usa.
    if (!forcar && typeof o.expiresAt === 'number' && o.expiresAt > Date.now()) return o.accessToken;
    throw e;
  }
}

// ---- repasse ----
function cabecalhos(req, token, tamanho) {
  const h = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (['host', 'connection', 'content-length', 'authorization', 'x-api-key', 'cookie', 'proxy-authorization'].includes(k)) continue;
    h[k] = v;
  }
  h.authorization = `Bearer ${token}`;
  const beta = new Set(String(h['anthropic-beta'] || '').split(',').map((s) => s.trim()).filter(Boolean));
  beta.add('oauth-2025-04-20');
  h['anthropic-beta'] = [...beta].join(',');
  h['content-length'] = String(tamanho);
  return h;
}
function enviar(req, corpo, token) {
  return new Promise((resolve, reject) => {
    const up = https.request({ host: UPSTREAM, path: req.url, method: req.method, headers: cabecalhos(req, token, corpo.length) }, resolve);
    up.on('error', reject);
    up.end(corpo);
  });
}
/**
 * Uso da conta do root pelos cabeçalhos da resposta (anthropic-ratelimit-unified-5h/7d-utilization 0..1 e -reset em
 * epoch s): anotado no registro, ele faz valer os limiares do rodízio (sessão/semana %), e a conta que passou do
 * limiar sai da frente antes de bater o limite.
 */
function anotarUsoDaConta(c, r) {
  const janela = (k) => {
    const u = Number(r.headers[`anthropic-ratelimit-unified-${k}-utilization`]);
    if (!Number.isFinite(u)) return undefined;
    const t = Number(r.headers[`anthropic-ratelimit-unified-${k}-reset`]);
    return { pct: u <= 1 ? Math.round(u * 100) : Math.round(u), resets: Number.isFinite(t) && t > 0 ? Math.floor(t > 1e12 ? t / 1000 : t) : null };
  };
  const sessao = janela('5h'); const semanal = janela('7d');
  if (sessao || semanal) { try { contas.registrarUso(c.id, { sessao, semanal }); } catch (_) { /* uso é cortesia */ } }
}
const resetDe = (r) => { const v = Number(r.headers['anthropic-ratelimit-unified-reset']); return Number.isFinite(v) && v > 0 ? Math.floor(v > 1e12 ? v / 1000 : v) : null; };
/**
 * O 429 é o limite da assinatura (e não um aperto passageiro do servidor)? A Anthropic marca o limite de verdade com
 * `anthropic-ratelimit-unified-status: rejected` (ou a janela 5h/7d rejeitada); o passageiro vem sem isso.
 */
function limiteDaAssinatura(r) {
  const h = (r && r.headers) || {};
  return ['anthropic-ratelimit-unified-status', 'anthropic-ratelimit-unified-5h-status', 'anthropic-ratelimit-unified-7d-status']
    .some((k) => String(h[k] || '').toLowerCase() === 'rejected');
}
// ---- conta recusada pela Anthropic (403, permissão, autenticação) ----
const MAX_RECUSA = 64 * 1024;
/** O corpo (pequeno) de uma resposta de erro da Anthropic, para poder decidir e ainda devolvê-la intacta. */
function lerCorpo(r, max = MAX_RECUSA) {
  if (!r || typeof r.on !== 'function') return Promise.resolve(Buffer.from(r && typeof r.corpo === 'string' ? r.corpo : ''));
  return new Promise((resolve) => {
    const partes = []; let tam = 0; let fim = false;
    const acabar = () => { if (!fim) { fim = true; resolve(Buffer.concat(partes)); } };
    r.on('data', (d) => { if (tam < max) { partes.push(d.subarray(0, max - tam)); tam += d.length; } });
    r.on('end', acabar); r.on('error', acabar); r.on('close', acabar);
  });
}
/** O erro da Anthropic dentro do corpo (comprimido ou não): o tipo e a mensagem, curta e numa linha só; '' no que não dá para ler. */
function erroDaAnthropic(corpo, headers) {
  let b = corpo;
  try {
    const enc = String((headers || {})['content-encoding'] || '').toLowerCase();
    if (enc === 'gzip') b = zlib.gunzipSync(b); else if (enc === 'br') b = zlib.brotliDecompressSync(b); else if (enc === 'deflate') b = zlib.inflateSync(b);
  } catch (_) { return { tipo: '', mensagem: '' }; }
  let e = null;
  try { const j = JSON.parse(b.toString('utf8')); e = j && j.error && typeof j.error === 'object' ? j.error : null; } catch (_) { e = null; }
  const texto = (v) => (typeof v === 'string' ? v : '');
  return { tipo: texto(e && e.type), mensagem: texto(e && e.message).replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g, '<e-mail>').replace(/\s+/g, ' ').trim().slice(0, 160) };
}
/**
 * A resposta é uma recusa da conta (e não um erro do pedido)? O 403, e qualquer outro 4xx que a Anthropic classifique
 * como de permissão ou de autenticação. O 401 e o 429 têm tratamento próprio antes daqui.
 */
const ehRecusaDaConta = (status, tipo) => status === 403 || (status >= 400 && status < 500 && (tipo === 'permission_error' || tipo === 'authentication_error'));
/** Devolve ao Claude Code a recusa guardada, como veio (mesmo status, cabeçalhos e corpo). */
function devolverRecusa(res, x) {
  const h = { ...x.headers }; delete h['transfer-encoding']; delete h.connection; h['content-length'] = String(x.corpo.length);
  res.writeHead(x.statusCode, h);
  res.end(x.corpo);
}
/**
 * A recusa da Anthropic numa conversa foi desta conta, e não do pedido? Só dá para dizer quando outra conta recebeu o
 * mesmo pedido e não o recusou assim (respondeu, ou bateu o limite): aí a recusada sai do rodízio (`bloqueada`, com
 * o motivo que a Anthropic deu) e o admin a vê "fora do rodízio". Caso de 16 dez 2026: a organização de uma conta
 * desligou o uso da assinatura no Claude Code; a conta seguia "ok", era a de mais folga, e todo pedido que caía nela
 * voltava com a recusa, sem tentar as outras.
 */
function bloquearRecusadas(cs, recusadas) {
  for (const x of recusadas) {
    const motivo = `recusada pela Anthropic (${x.statusCode})${x.mensagem !== '' ? `: ${x.mensagem}` : ''}`;
    try { cs.marcar(x.id, 'bloqueada', motivo); } catch (_) { /* o registro é cortesia aqui */ }
    log(`conta ${x.id}: ${motivo}; fora do rodízio até o admin conferir`);
  }
}

function erro(res, status, tipo, msg) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ type: 'error', error: { type: tipo, message: msg } }));
}
const hora = (epochS) => new Date(epochS * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/**
 * Todas as contas do root no limite: responde como a Anthropic responde um limite de verdade (429 com
 * `anthropic-ratelimit-unified-status: rejected` e o reset), e não um 429 qualquer. Com o 429 nu, o Claude Code
 * entendia "transitório" e ficava tentando de novo por minutos, sem emitir o rate_limit_event rejeitado que faz o
 * porteiro (OpenClaw, terminal) e o backend (app) caírem para a próxima conta; a pessoa via "trabalhando" sem fim.
 * `ate` é o epoch (s) em que a primeira conta volta; sem ele, o padrão do rodízio.
 */
function respostaEsgotado(res, ate) {
  const agora = Math.floor(Date.now() / 1000);
  const reset = Number.isFinite(ate) && ate > agora ? Math.floor(ate) : agora + contasClaude.ESGOTADA_PADRAO_S;
  cabecalhosDeLimite(res, reset, agora);
  res.end(JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: `o Claude Code Global está no limite até ${hora(reset)}; quem tem conta própria segue por ela` } }));
  return reset;
}
/**
 * Nenhuma conta do root em condição de atender e nenhuma volta sozinha: todas sem login (ou desligadas). Não é
 * limite, e dizer "no limite até <agora + 1 h>" escondeu por 62 h que o login do root tinha caído (28 nov a 1 dez
 * 2026): a hora andava com o relógio e ninguém foi entrar de novo. A resposta segue a de limite nos cabeçalhos (é o
 * que faz o usuário cair para a conta própria dele), com um reset curto para o global ser tentado de novo logo
 * depois de o admin entrar, e a mensagem diz o que houve e quem resolve.
 */
function respostaSemLogin(res) {
  const agora = Math.floor(Date.now() / 1000);
  const reset = agora + contasClaude.GLOBAL_SEM_LOGIN_ESPERA_S;
  cabecalhosDeLimite(res, reset, agora);
  res.end(JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'o Claude Code Global está sem login: o admin precisa entrar de novo (aba Claude Code Global); quem tem conta própria segue por ela' } }));
  return reset;
}
function cabecalhosDeLimite(res, reset, agora) {
  res.writeHead(429, {
    'content-type': 'application/json',
    'retry-after': String(Math.max(1, reset - agora)),
    'anthropic-ratelimit-unified-status': 'rejected',
    'anthropic-ratelimit-unified-reset': String(reset),
    'anthropic-ratelimit-unified-representative-window': 'five_hour',
    'anthropic-ratelimit-unified-5h-status': 'rejected',
    'anthropic-ratelimit-unified-5h-utilization': '1',
    'anthropic-ratelimit-unified-5h-reset': String(reset),
  });
}

// ---- contas de usuários no rodízio ----
/** Um arquivo JSON relido só quando muda (o admin liga e desliga sem reiniciar o serviço, que cortaria as conversas). */
function arquivoVivo(arq, ler) {
  let carimbo; let valor = ler(null);
  return () => {
    let c = null; try { const st = fs.statSync(arq); c = `${st.mtimeMs}:${st.size}`; } catch (_) { c = null; }
    if (c !== carimbo) { carimbo = c; valor = ler(c === null ? null : readJson(arq)); }
    return valor;
  };
}
const configViva = arquivoVivo(path.join(ETC, 'config.json'), contasDeUsuarios.lerConfig);
const exigenciaViva = arquivoVivo(path.join(ETC, 'exigencia.json'), contasDeUsuarios.lerExigencia);
const MAX_ENTREGA = 32 * 1024;
const entregando = new Set();
/** Um aviso por usuário a cada 10 min no log: quem pede o modelo mais avançado sem o adicional pode insistir. */
const semModeloEm = new Map();
function anotarSemModelo(usuario, modelo) {
  const agora = Date.now();
  if (agora - (semModeloEm.get(usuario) || 0) < 10 * 60_000) return;
  semModeloEm.set(usuario, agora); log(`${usuario}: pediu o ${modelo} sem o adicional do modelo mais avançado; pedido recusado`);
}
/** Um aviso por usuário a cada 10 min no log: quem está sem conta tenta de novo a cada mensagem. */
const semContaEm = new Map();
function anotarSemConta(usuario) {
  const agora = Date.now();
  if (agora - (semContaEm.get(usuario) || 0) < 10 * 60_000) return;
  semContaEm.set(usuario, agora); log(`${usuario}: sem conta própria válida no rodízio; conversa recusada`);
}
/** O perfil da conta na Anthropic (de quem é, qual o plano). Token recusado é erro de login; o resto é da rede. */
async function perfilDe(accessToken) {
  const r = await fetch(`https://${UPSTREAM}/api/oauth/profile`, { headers: { authorization: `Bearer ${accessToken}`, 'anthropic-beta': 'oauth-2025-04-20', accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  if (r.status === 401 || r.status === 403) throw erroDeLogin(`perfil recusado (${r.status})`);
  if (!r.ok) throw new Error(`perfil: HTTP ${r.status}`);
  return r.json();
}
/**
 * O uso da conta na Anthropic agora (sessão de 5 h e semana), para o "Conferir tudo" do super admin. Ler o uso não
 * gasta limite. Resposta que não é 200 é erro: quem chama conta a falha e deixa a conta como estava.
 */
async function usoDe(accessToken) {
  const r = await fetch(`https://${UPSTREAM}/api/oauth/usage`, { headers: { authorization: `Bearer ${accessToken}`, 'anthropic-beta': 'oauth-2025-04-20', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`uso: HTTP ${r.status}`);
  return janelasDoUso(await r.json());
}
/** Renova um login que ainda não está em disco (o que o usuário entregou); devolve as credenciais novas. */
async function renovarCredenciais(cred) {
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: cred.refreshToken, client_id: CLIENT_ID, scope: (cred.scopes || []).join(' ') }),
    signal: AbortSignal.timeout(20_000),
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok || !corpo.access_token) { const e = new Error(`renovação recusada (${r.status})`); e.login = recusaDeLogin(r.status); throw e; }
  const nova = { ...cred, accessToken: corpo.access_token };
  if (corpo.refresh_token) nova.refreshToken = corpo.refresh_token;
  if (corpo.expires_in) nova.expiresAt = Date.now() + corpo.expires_in * 1000;
  if (corpo.refresh_token_expires_in) nova.refreshTokenExpiresAt = Date.now() + corpo.refresh_token_expires_in * 1000;
  return nova;
}
/** Grava o login na pasta da conta (só o root lê) e, no .claude.json dela, de quem é: é de lá que o admin vê o e-mail. */
function gravarConta(home, cred, perfil) {
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  writeJsonAtomico(path.join(home, '.credentials.json'), { claudeAiOauth: cred });
  const arq = path.join(home, '.claude.json');
  const doc = readJson(arq) || { hasCompletedOnboarding: true };
  doc.oauthAccount = { ...(perfil.email !== null ? { emailAddress: perfil.email } : {}), accountUuid: perfil.uuid, ...(perfil.organizacao !== null ? { organizationUuid: perfil.organizacao } : {}) };
  writeJsonAtomico(arq, doc);
}
const ENTREGA = { perfil: perfilDe, renovar: renovarCredenciais, gravar: gravarConta };
/** O "Conferir tudo" do super admin: o token de cada conta e a leitura do uso; a falha de uma conta só vai para o log. */
const CONFERENCIA = { token: (c) => tokenDe(c), uso: usoDe, falhou: (c, e) => log(`conta ${c.id}: uso não lido (${e && e.message ? e.message : 'erro'}); fica como estava`) };
/** A última conferência desta máquina (um pedido por vez, e outro só 30 s depois: claude-global-contas.js). */
const conferencia = { em: 0, rodando: false };

// ---- o rodízio visto pelo usuário ----
/** Onde o backend de cada usuário pergunta quais contas do root respondem por ele (o mesmo caminho que ele chama). */
const { ROTA_RODIZIO } = contasClaude;
/** A conta do root que respondeu por último a cada usuário (só na memória; some ao reiniciar). */
const ultimaContaDe = new Map();
const ESTADOS_DO_RODIZIO = new Set(['ok', 'aviso', 'esgotada', 'bloqueada', 'desconhecida']);
/** Um e-mail que cabe numa linha da tela (o dado vem do login da conta; nada além disso passa). */
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,120}$/;
/**
 * O que o usuário pode saber das contas do root que respondem por ele: o número fixo ("Conta 1"), o estado e os
 * percentuais da sessão e da semana, qual delas o atendeu por último e se foi ele quem a pôs no rodízio (`sua`). Nunca
 * o id, o dono, nem o rótulo que o admin escreveu (pode ter nome ou e-mail). O e-mail da conta só vai em dois casos:
 * na conta que o próprio usuário pôs (`sua`: ele sabe com qual entrou) e, em todas, para quem tira contas (`tira`: o
 * super admin, que administra o rodízio e precisa saber qual conta está removendo). Os outros participantes seguem
 * vendo só o número. Conta desligada do rodízio não aparece, e o número das outras não muda.
 * Com `tira` (o usuário é o super admin ou alguém que o admin marcou na máquina, `podeTirar`), cada conta que ele pode tirar vem marcada (`tira: true`): todas
 * as de número fixo, menos a do login do root. É pela marca que o app dele mostra o "Remover".
 */
function rodizioPara(usuario, cs = contas, tira = false) {
  const int = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : null);
  const janela = (j) => (j && typeof j.pct === 'number' && Number.isFinite(j.pct) ? { pct: Math.max(0, Math.min(100, Math.round(j.pct))), resets: int(j.resets) } : null);
  const ultima = ultimaContaDe.get(usuario) || null;
  return contasDeUsuarios.numeradas(cs.listar().contas).filter(({ c }) => c.ativa).map((x) => {
    const { c, n } = x;
    const u = c.uso || {};
    const sua = typeof c.dono === 'string' && c.dono === usuario;
    const email = typeof c.email === 'string' && EMAIL_RE.test(c.email) ? c.email : null;
    return { n, rotulo: `Conta ${n}`, estado: !c.logada ? 'bloqueada' : ESTADOS_DO_RODIZIO.has(u.estado) ? u.estado : 'desconhecida', sessao: janela(u.sessao), semanal: janela(u.semanal), ate: int(u.ate), vistoEm: int(u.vistoEm), atual: c.id === ultima, sua, ...(tira && contasDeUsuarios.saiPeloApp(x) ? { tira: true } : {}), ...(email !== null && (sua || tira) ? { email } : {}) };
  }).sort((a, b) => a.n - b.n); // pela ordem dos números: a conta que acabou de entrar não passa à frente da "Conta 1"
}

/**
 * Um pedido pelo rodízio das contas do root. `dep` troca o registro das contas, o envio e o token: é por onde o teste
 * encena a queda de rede e o login recusado sem falar com a Anthropic.
 */
async function atender(req, res, corpo, usuario, dep = {}) {
  const cs = dep.contas || contas; const mandar = dep.enviar || enviar; const token = dep.tokenDe || tokenDe;
  const tentadas = [];
  let ultimo429 = null;
  let semRede = null; // a última falha de rede (não é da conta): sem nenhuma resposta, vira 502 e o Claude Code tenta de novo
  const recusadas = []; // as contas que a Anthropic recusou neste pedido (403, permissão, autenticação); a resposta fica guardada
  for (;;) {
    // A conta que vinha respondendo a este usuário fica enquanto estiver boa: trocar no meio da conversa perde o cache dela.
    const c = cs.escolher({ excluir: tentadas, permitirAviso: true, preferir: ultimaContaDe.get(usuario) || null });
    if (!c) {
      // O 429 da própria Anthropic traz os cabeçalhos de limite: passa intacto. Sem ele (todas já marcadas antes
      // deste pedido), a resposta sintética leva os mesmos cabeçalhos, senão o Claude Code fica tentando de novo.
      if (ultimo429) { bloquearRecusadas(cs, recusadas); anotarUso(usuario, null, 429); anotarLimite(usuario); res.writeHead(ultimo429.statusCode, ultimo429.headers); return ultimo429.pipe(res); }
      // Todas as contas tentadas recusaram o pedido: não dá para dizer que é de uma conta (pode ser do pedido). A
      // recusa volta como veio, e ninguém sai do rodízio.
      if (recusadas.length > 0) { const x = recusadas[recusadas.length - 1]; anotarUso(usuario, x.id, x.statusCode); log(`${usuario}: ${recusadas.length} conta(s) recusaram o pedido (${x.statusCode})${x.mensagem !== '' ? ` (${x.mensagem})` : ''}; a recusa volta como veio`); return devolverRecusa(res, x); }
      // Nenhuma conta respondeu e o motivo foi a rede: não é limite. Dizer "no limite" faria o backend desistir do
      // Claude; o 502 o Claude Code repete sozinho.
      if (semRede) { anotarUso(usuario, null, 502); return erro(res, 502, 'api_error', 'o Claude Code Global não conseguiu falar com a Anthropic'); }
      anotarUso(usuario, null, 429); anotarLimite(usuario);
      let ate = null; try { ate = cs.proximaDisponivelEm(); } catch (_) { ate = null; }
      // Nenhuma conta esgotada com hora para voltar: o que falta é login, não cota.
      if (!ate) { log(`${usuario}: nenhuma conta do root com login (entre de novo na aba Claude Code Global do admin)`); return respostaSemLogin(res); }
      log(`${usuario}: todas as contas do root no limite (a primeira volta ${hora(ate)})`);
      return respostaEsgotado(res, ate);
    }
    tentadas.push(c.id);
    let r;
    try {
      r = await mandar(req, corpo, await token(c));
      if (r.statusCode === 401) { r.resume(); r = await mandar(req, corpo, await token(c, true)); }
    } catch (e) {
      // Só o erro do login bloqueia a conta. Um `read ECONNRESET` no meio do pedido era gravado como "login do root"
      // e a conta ficava bloqueada até alguém desbloquear no admin: em 23 nov 2026, 21 h sem Claude na máquina.
      if (e && e.login) cs.marcar(c.id, 'bloqueada', `login do root: ${e.message}`);
      else semRede = e;
      log(`conta ${c.id}: ${e.message}${e && e.login ? '' : ' (falha de rede; conta mantida no rodízio)'}`);
      continue;
    }
    if (r.statusCode === 401) { r.resume(); cs.marcar(c.id, 'bloqueada', 'login do root recusado: entre de novo no admin'); continue; }
    if (r.statusCode === 429) {
      // Só o 429 de limite da assinatura tira a conta do rodízio. O passageiro ("Server is temporarily limiting
      // requests (not your usage limit)") não diz nada sobre a conta: marcado, deixava a máquina inteira uma hora
      // sem Claude com as contas em 13% de uso. Ele tenta a próxima conta e, sem nenhuma, volta intacto ao Claude
      // Code, que sabe esperar e tentar de novo.
      if (limiteDaAssinatura(r)) cs.marcar(c.id, 'esgotada', 'limite da assinatura', resetDe(r));
      else log(`conta ${c.id}: 429 passageiro da Anthropic (não é o limite da assinatura); conta mantida no rodízio`);
      if (ultimo429) ultimo429.resume();
      ultimo429 = r;
      continue;
    }
    // Erro 4xx numa conversa: o corpo é pequeno, então é lido aqui para saber se a recusa é da conta (403, permissão,
    // autenticação: organização que desligou o Claude Code, conta suspensa). Se for, a resposta fica guardada e a
    // próxima conta tenta; quem decide se a recusada sai do rodízio é o que as outras responderem
    // (`bloquearRecusadas`). Se não for (pedido inválido, por exemplo), segue para a pessoa como veio.
    if (r.statusCode >= 400 && r.statusCode < 500 && ehConversa(req)) {
      const corpo4xx = await lerCorpo(r);
      const e = erroDaAnthropic(corpo4xx, r.headers);
      const x = { id: c.id, statusCode: r.statusCode, headers: r.headers || {}, corpo: corpo4xx, mensagem: e.mensagem };
      if (ehRecusaDaConta(r.statusCode, e.tipo)) { recusadas.push(x); continue; }
      if (ultimo429) ultimo429.resume();
      bloquearRecusadas(cs, recusadas);
      anotarUsoDaConta(c, r);
      anotarUso(usuario, c.id, r.statusCode);
      return devolverRecusa(res, x);
    }
    if (ultimo429) ultimo429.resume();
    bloquearRecusadas(cs, recusadas);
    anotarUsoDaConta(c, r);
    anotarUso(usuario, c.id, r.statusCode);
    if (r.statusCode < 400) ultimaContaDe.set(usuario, c.id);
    if (ehConversa(req) && r.statusCode >= 200 && r.statusCode < 300) medir(r, res, usuario, c.id);
    res.writeHead(r.statusCode, r.headers);
    return r.pipe(res);
  }
}

function servir(porta, dep = {}) {
  const srv = http.createServer((req, res) => {
    // Teste de conexão do Claude Code: responde aqui, sem levar nada para fora.
    if (req.method === 'HEAD' && req.url === '/api/hello') { res.writeHead(200); return res.end(); }
    if (req.method === 'GET' && req.url === '/saude') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"ok":true}'); }
    const usuario = usuarioDaChave(req);
    if (!usuario) return erro(res, 401, 'authentication_error', 'chave do Claude Code Global inválida: o admin precisa ligar o global para este usuário');
    const cs = dep.contas || contas; const cfg = dep.config || configViva; const exg = dep.exigencia || exigenciaViva;
    // As contas do rodízio, para a tela do usuário: só número, estado e percentuais (rodizioPara), e a situação dele.
    if (req.method === 'GET' && req.url === ROTA_RODIZIO) {
      let corpo;
      try {
        const s = contasDeUsuarios.situacaoDe(usuario, cs.listar().contas, cfg(), exg());
        // O adicional do modelo mais avançado: a tela do usuário mostra o cadeado quando a regra dele diz `false`.
        const modeloDele = contasDeUsuarios.modeloAvancadoDe(usuario, exg());
        // `confere`: este usuário tira contas, então também manda reler o uso de todas (o "Conferir tudo" da tela dele).
        const tira = contasDeUsuarios.podeTirar(usuario, exg(), cfg());
        corpo = JSON.stringify({ contas: rodizioPara(usuario, cs, tira), aceitaContas: s.aceitaContas, exige: s.exige, emDia: s.emDia, suas: s.suas, cortesiaAte: s.cortesiaAte, ...(tira ? { confere: true } : {}), ...(modeloDele === null ? {} : { modeloAvancado: modeloDele }) });
      } catch (e) { log(`${usuario}: rodízio: ${e.message}`); return erro(res, 500, 'api_error', 'o Claude Code Global não conseguiu ler as contas'); }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(corpo);
    }
    // A conta que o usuário acabou de logar entra no rodízio (claude-global-contas.js). Uma entrega por vez por usuário.
    if (req.method === 'POST' && req.url === contasDeUsuarios.ROTA_CONTAS) {
      const responder = (status, corpo) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(corpo)); };
      if (entregando.has(usuario)) return responder(429, { erro: { codigo: 'ocupado', mensagem: 'já há uma entrega sua em andamento; aguarde' } });
      entregando.add(usuario);
      const pedacos = []; let n = 0; let demais = false; let chegou = false;
      req.on('data', (d) => { n += d.length; if (n > MAX_ENTREGA) { demais = true; return; } pedacos.push(d); });
      // Pedido que caiu antes de chegar inteiro não deixa o usuário preso em "entrega em andamento".
      req.on('close', () => { if (!chegou) entregando.delete(usuario); });
      req.on('end', () => {
        chegou = true;
        let corpo = null;
        if (!demais) { try { corpo = JSON.parse(Buffer.concat(pedacos).toString('utf8')); } catch (_) { corpo = null; } }
        contasDeUsuarios.receber({ usuario, corpo, cs, config: cfg(), dep: dep.entrega || ENTREGA })
          .then((r) => { log(`${usuario}: entrega de conta → ${r.status}${r.status === 200 ? ` (Conta ${r.corpo.n}${r.corpo.de_novo ? ', de novo' : ''})` : ` (${r.corpo.erro.codigo})`}`); responder(r.status, r.corpo); })
          .catch((e) => { log(`${usuario}: entrega de conta: ${e.message}`); responder(500, { erro: { codigo: 'erro', mensagem: 'o Claude Code Global não conseguiu receber a conta' } }); })
          .finally(() => entregando.delete(usuario));
      });
      return undefined;
    }
    // O super admin tira uma conta do rodízio pelo número dela (claude-global-contas.js: quem pode é o exigencia.json ou a marca do admin no config.json).
    const tirar = req.method === 'DELETE' ? contasDeUsuarios.ROTA_TIRAR_RE.exec(String(req.url)) : null;
    if (tirar !== null) {
      req.resume();
      let r;
      try { r = contasDeUsuarios.tirar({ usuario, n: Number(tirar[1]), cs, exigencia: exg(), config: cfg() }); }
      catch (e) { log(`${usuario}: tirar a Conta ${tirar[1]} do rodízio: ${e.message}`); r = { status: 500, corpo: { erro: { codigo: 'erro', mensagem: 'o Claude Code Global não conseguiu tirar a conta' } } }; }
      if (r.status === 200) {
        // Quem vinha sendo atendido por ela passa a ser atendido por outra na próxima mensagem.
        for (const [u, id] of ultimaContaDe) if (id === r.id) ultimaContaDe.delete(u);
        log(`${usuario}: tirou a Conta ${r.corpo.n} do rodízio (${r.id}${r.dono !== null ? `, de ${r.dono}` : ''})`);
      } else log(`${usuario}: tirar a Conta ${tirar[1]} do rodízio → ${r.status} (${r.corpo.erro.codigo})`);
      res.writeHead(r.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(r.corpo));
    }
    // O super admin manda reler agora o uso de todas as contas do rodízio (claude-global-contas.js: quem pode é quem tira contas).
    if (req.method === 'POST' && req.url === contasDeUsuarios.ROTA_CONFERIR) {
      req.resume();
      const responder = (r) => { res.writeHead(r.status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(r.corpo)); };
      contasDeUsuarios.conferirTudo({ usuario, cs, exigencia: exg(), config: cfg(), dep: dep.conferencia || CONFERENCIA, estado: dep.estadoDaConferencia || conferencia })
        .then((r) => { log(`${usuario}: conferir as contas do rodízio → ${r.status}${r.status === 200 ? ` (${r.corpo.conferidas} lida(s), ${r.corpo.falhas} sem resposta)` : ` (${r.corpo.erro.codigo})`}`); responder(r); })
        .catch((e) => { log(`${usuario}: conferir as contas do rodízio: ${e.message}`); responder({ status: 500, corpo: { erro: { codigo: 'erro', mensagem: 'o Claude Code Global não conseguiu conferir as contas' } } }); });
      return undefined;
    }
    if (!PERMITIDO.some((re) => re.test(req.url))) { log(`${usuario}: recusado ${req.method} ${req.url}`); return erro(res, 403, 'permission_error', 'o Claude Code Global só atende conversas'); }
    // Quem precisa ter conta no rodízio e não tem uma válida não conversa: o app dele mostra o login.
    try {
      const regra = cfg().exigirConta ? exg().get(usuario) : undefined;
      if (regra && regra.exige && !contasDeUsuarios.situacaoDe(usuario, cs.listar().contas, cfg(), exg()).emDia) {
        req.resume(); anotarSemConta(usuario);
        return erro(res, 403, 'permission_error', contasDeUsuarios.MSG_SEM_CONTA);
      }
    } catch (e) { log(`${usuario}: exigência: ${e.message}`); /* na dúvida, atende: ninguém fica sem o rodízio por um erro daqui */ }
    const partes = []; let tam = 0;
    req.on('data', (d) => { tam += d.length; if (tam > MAX_CORPO) { req.destroy(); return; } partes.push(d); });
    req.on('end', () => {
      const pedido = Buffer.concat(partes);
      // O modelo mais avançado é um adicional: quem a regra diz que não o tem recebe a recusa aqui, antes de qualquer
      // conta do rodízio ser tocada. Não depende de `exigirConta`: a regra só chega com o adicional à venda. Só o
      // POST tem conversa (o GET de /v1/models vem sem corpo).
      if (req.method === 'POST') {
        const veto = contasDeUsuarios.modeloBarrado(exg().get(usuario), pedido, req.headers['content-encoding']);
        if (veto !== null && veto.modelo) { anotarSemModelo(usuario, veto.modelo); return erro(res, 403, 'permission_error', contasDeUsuarios.MSG_SEM_MODELO); }
        if (veto !== null) return erro(res, 400, 'invalid_request_error', 'o Claude Code Global não conseguiu ler o pedido: o corpo precisa ser o JSON da conversa');
      }
      atender(req, res, pedido, usuario, dep).catch((e) => { log(`${usuario}: ${e.message}`); if (!res.headersSent) erro(res, 502, 'api_error', 'o Claude Code Global não conseguiu falar com a Anthropic'); else res.end(); });
    });
  });
  srv.listen(porta, '127.0.0.1', () => log(`ouvindo 127.0.0.1:${porta}`));
  return srv;
}

if (require.main === module) {
  const cfg = readJson(path.join(ETC, 'config.json')) || {};
  const porta = Number(process.env.MEU_BOT_CLAUDE_GLOBAL_PORTA || cfg.porta);
  if (!Number.isInteger(porta) || porta < 1024 || porta > 65535) { log(`porta inválida em ${ETC}/config.json`); process.exit(1); }
  servir(porta);
  // Atualização e reinício do serviço: grava o que ainda está só na memória (até 30 s de uso) antes de sair.
  for (const sinal of ['SIGTERM', 'SIGINT']) process.on(sinal, () => { gravarUso(); process.exit(0); });
}

module.exports = { lerCorpo, erroDaAnthropic, ehRecusaDaConta, rodizioPara, ROTA_RODIZIO, ultimaContaDe, gravarConta, arquivoVivo, usoDiario: () => diario, gravarUso, ehConversa, servir, atender, usuarioDaChave, cabecalhos, anotarUsoDaConta, respostaEsgotado, respostaSemLogin, limiteDaAssinatura, erroDeLogin, recusaDeLogin, PERMITIDO, CHAVE_RE, USUARIO_RE, carregarChaves };
