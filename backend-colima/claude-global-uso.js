/**
 * claude-global-uso.js — quanto cada usuário gasta das contas do Claude do root (parte pura do claude-global.js).
 *
 * O intermediário repassa a resposta da Anthropic sem abrir; aqui uma cópia dela é lida só para tirar o `usage`
 * (tokens de entrada, de cache e de saída) e o modelo. Nada do conteúdo da conversa é guardado: só quantidades, somadas
 * por dia, usuário, conta do root e modelo, em uso-diario.json.
 *
 * O "peso" é a estimativa de quanto o pedido pesa no limite da assinatura. A Anthropic não publica essa fórmula; a
 * régua aqui é a proporção dos preços públicos da API (conferidos em 11 dez 2026), que é o que ela mesma cobra por
 * cada tipo de token em cada modelo. A unidade é o milionésimo de dólar da tabela pública: serve para comparar um
 * usuário com outro, não para cobrar ninguém.
 *
 * Medir é cortesia: nada aqui lança erro para quem chama, e o que não der para ler vira `null`. Sem dependências npm.
 */
'use strict';

const zlib = require('node:zlib');
const { StringDecoder } = require('node:string_decoder');

const FUSO = 'America/Sao_Paulo';
const DIAS_GUARDADOS = 120;
/** Uma linha do streaming maior que isto não é de uso: é descartada até a próxima quebra. */
const MAX_LINHA = 4 * 1024 * 1024;
/** Resposta sem streaming maior que isto não é lida (o pedido conta, os tokens não). */
const MAX_JSON = 16 * 1024 * 1024;
/** Modelos diferentes por usuário, conta e dia; o que passar disso soma em "outros". */
const MAX_MODELOS = 40;

/**
 * Preço público por modelo: US$ por milhão de tokens de entrada e a fração que a leitura de cache custa. Em todos, a
 * saída custa 5× a entrada, a escrita de cache de 5 min 1,25× e a de 1 h 2×. A primeira régua que casa vale; modelo
 * novo de uma família conhecida cai na linha geral dela (o preço do mais novo), e o desconhecido na do Opus.
 */
const PRECOS = [
  [/^claude-(fable|mythos)-5-1\b/, 10, 0.025],
  [/^claude-(fable|mythos)-5(-\d{8})?$/, 10, 0.1],
  [/^claude-(fable|mythos)\b/, 8, 0.025],
  [/^claude-opus-(4|5(-\d{8})?$)/, 5, 0.1],
  [/^claude-opus\b/, 4, 0.05],
  [/^claude-sonnet-4\b/, 3, 0.1],
  [/^claude-sonnet-5(-\d{8})?$/, 2, 0.1],
  [/^claude-sonnet\b/, 2, 0.05],
  [/^claude-haiku-4\b/, 1, 0.1],
  [/^claude-haiku\b/, 0.1, 0.1],
];
const PRECO_PADRAO = [5, 0.1];
const SAIDA_X = 5; const ESCRITA_5M_X = 1.25; const ESCRITA_1H_X = 2;

const inteiro = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
/** O nome do modelo como veio da Anthropic, só com o que um nome de modelo tem (vira chave de objeto). */
function nomeDoModelo(v) {
  const s = String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9.\-_[\]]/g, '').slice(0, 64);
  return s === '' || s === '__proto__' ? 'desconhecido' : s;
}
function precoDe(modelo) {
  const m = nomeDoModelo(modelo).replace(/\[.*$/, '');
  for (const [re, entrada, leitura] of PRECOS) if (re.test(m)) return [entrada, leitura];
  return PRECO_PADRAO;
}

/**
 * Peso de um pedido no limite: os tokens na proporção do preço público, vezes o preço do modelo. `t` é o que o
 * leitor devolve ({entrada, cacheEscrita, cacheEscrita1h, cacheLeitura, saida}); `cacheEscrita1h` é a parte de
 * `cacheEscrita` gravada por 1 h.
 */
function pesoDe(t, modelo) {
  if (!t) return 0;
  const [entrada, leitura] = precoDe(modelo);
  const escrita = inteiro(t.cacheEscrita); const escrita1h = Math.min(inteiro(t.cacheEscrita1h), escrita);
  const unidades = inteiro(t.entrada) + (escrita - escrita1h) * ESCRITA_5M_X + escrita1h * ESCRITA_1H_X
    + inteiro(t.cacheLeitura) * leitura + inteiro(t.saida) * SAIDA_X;
  return Math.round(unidades * entrada);
}

// ---- leitura do `usage` na resposta ----

/** Junta o `usage` de um evento ao que já se sabe: os campos que vêm valem (são totais do pedido, não diferenças). */
function juntar(uso, u) {
  if (!u || typeof u !== 'object') return;
  if (u.input_tokens != null) uso.entrada = inteiro(u.input_tokens);
  if (u.cache_creation_input_tokens != null) uso.cacheEscrita = inteiro(u.cache_creation_input_tokens);
  if (u.cache_read_input_tokens != null) uso.cacheLeitura = inteiro(u.cache_read_input_tokens);
  if (u.output_tokens != null) uso.saida = inteiro(u.output_tokens);
  const c = u.cache_creation;
  if (c && typeof c === 'object' && c.ephemeral_1h_input_tokens != null) uso.cacheEscrita1h = inteiro(c.ephemeral_1h_input_tokens);
}
const novoUso = () => ({ modelo: null, entrada: 0, cacheEscrita: 0, cacheEscrita1h: 0, cacheLeitura: 0, saida: 0 });

/** Streaming (text/event-stream): só as linhas `data:` de message_start e message_delta são abertas. */
function leitorDeEventos() {
  const dec = new StringDecoder('utf8');
  const uso = novoUso(); let viu = false; let resto = ''; let descartando = false;
  const linha = (l) => {
    if (!l.startsWith('data:') || (!l.includes('message_start') && !l.includes('message_delta'))) return;
    let ev; try { ev = JSON.parse(l.slice(5)); } catch (_) { return; }
    if (!ev || typeof ev !== 'object') return;
    if (ev.type === 'message_start' && ev.message && typeof ev.message === 'object') {
      viu = true; if (ev.message.model) uso.modelo = nomeDoModelo(ev.message.model); juntar(uso, ev.message.usage);
    } else if (ev.type === 'message_delta') { viu = true; juntar(uso, ev.usage); }
  };
  return {
    texto(pedaco) {
      let t = dec.write(pedaco);
      for (;;) {
        const i = t.indexOf('\n');
        if (i < 0) break;
        if (!descartando) linha((resto + t.slice(0, i)).replace(/\r$/, ''));
        resto = ''; descartando = false; t = t.slice(i + 1);
      }
      if (descartando) return;
      if (resto.length + t.length > MAX_LINHA) { resto = ''; descartando = true; } else resto += t;
    },
    fim() { if (!descartando && resto !== '') linha(resto.replace(/\r$/, '')); return viu ? uso : null; },
  };
}
/** Resposta inteira (application/json): o objeto da mensagem traz `model` e `usage`. */
function leitorDeJson() {
  const partes = []; let tam = 0; let grande = false;
  return {
    texto(pedaco) { if (grande) return; tam += pedaco.length; if (tam > MAX_JSON) { grande = true; partes.length = 0; return; } partes.push(pedaco); },
    fim() {
      if (grande || partes.length === 0) return null;
      let j; try { j = JSON.parse(Buffer.concat(partes).toString('utf8')); } catch (_) { return null; }
      if (!j || typeof j !== 'object' || !j.usage || typeof j.usage !== 'object') return null;
      const uso = novoUso(); if (j.model) uso.modelo = nomeDoModelo(j.model); juntar(uso, j.usage);
      return uso;
    },
  };
}
/** Descompressor para a cópia (o que vai ao usuário segue como veio); null = codificação que este Node não abre. */
function descompressor(codificacao) {
  // Tolerante a resposta cortada no meio: o que chegou até ali ainda é lido.
  const z = { finishFlush: zlib.constants.Z_SYNC_FLUSH };
  if (codificacao === 'gzip' || codificacao === 'x-gzip') return zlib.createGunzip(z);
  if (codificacao === 'deflate') return zlib.createInflate(z);
  if (codificacao === 'br') return zlib.createBrotliDecompress({ finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH });
  if (codificacao === 'zstd' && typeof zlib.createZstdDecompress === 'function') return zlib.createZstdDecompress();
  return null;
}

/**
 * Leitor do uso de uma resposta da Anthropic. Recebe os cabeçalhos dela e devolve `{escrever(pedaco), fim()}`; no
 * fim, `aoTerminar` é chamado uma única vez com `{modelo, entrada, cacheEscrita, cacheEscrita1h, cacheLeitura, saida}`
 * ou `null` (não é mensagem, veio num formato que não se lê, ou algo quebrou). Nunca lança.
 */
function leitorDeUso(headers, aoTerminar) {
  let acabou = false;
  const terminar = (uso) => { if (acabou) return; acabou = true; try { aoTerminar(uso); } catch (_) { /* medir é cortesia */ } };
  const mudo = { escrever() {}, fim() { terminar(null); } };
  try {
    const h = headers || {};
    const tipo = String(h['content-type'] || '').toLowerCase();
    const leitor = tipo.includes('text/event-stream') ? leitorDeEventos() : tipo.includes('application/json') ? leitorDeJson() : null;
    if (!leitor) return mudo;
    const fechar = () => { let uso = null; try { uso = leitor.fim(); } catch (_) { uso = null; } terminar(uso); };
    const cod = String(h['content-encoding'] || '').trim().toLowerCase();
    if (cod === '' || cod === 'identity') {
      let quebrou = false;
      return {
        escrever(p) { if (quebrou || acabou) return; try { leitor.texto(p); } catch (_) { quebrou = true; } },
        fim() { if (quebrou) terminar(null); else fechar(); },
      };
    }
    const z = descompressor(cod);
    if (!z) return mudo;
    let quebrou = false;
    z.on('data', (p) => { if (quebrou) return; try { leitor.texto(p); } catch (_) { quebrou = true; } });
    // Erro do descompressor (resposta cortada, por exemplo): vale o que já tinha sido lido.
    z.on('error', () => { if (quebrou) terminar(null); else fechar(); });
    z.on('end', () => { if (quebrou) terminar(null); else fechar(); });
    return {
      escrever(p) { if (acabou) return; try { z.write(p); } catch (_) { quebrou = true; } },
      fim() { if (acabou) return; try { z.end(); } catch (_) { terminar(null); } },
    };
  } catch (_) { return mudo; }
}

// ---- baldes por dia ----

const FMT_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
/** O dia (AAAA-MM-DD) de um instante, no fuso de São Paulo: é onde o dia do cliente vira. */
function diaDe(ms) { return FMT_DIA.format(new Date(ms)); }
/** O dia `n` dias antes de `dia` (AAAA-MM-DD), por calendário. */
function diaMenos(dia, n) {
  const [a, m, d] = String(dia).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - n)).toISOString().slice(0, 10);
}
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
const objeto = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null);
/** Documento vazio ou o que veio do arquivo, se tem a forma certa. */
function abrirDoc(v) {
  const d = objeto(v);
  return d && d.v === 1 && objeto(d.dias) ? d : { v: 1, dias: {} };
}
function usuarioNoDia(doc, dia, usuario) {
  const dias = doc.dias; if (!objeto(dias[dia])) dias[dia] = {};
  const u = objeto(dias[dia][usuario]) || { limites: 0, semLeitura: 0, ultima: null, contas: {} };
  if (!objeto(u.contas)) u.contas = {};
  dias[dia][usuario] = u;
  return u;
}

/**
 * Soma um pedido de conversa no balde do dia. `uso` é o que o leitor devolveu; `null` (a resposta não foi lida) conta
 * em `semLeitura`, para a tela dizer que a medição perdeu pedidos em vez de mostrar um número baixo como se fosse tudo.
 */
function somarNoDia(doc, { dia, usuario, conta, uso, agora }) {
  if (!DIA_RE.test(String(dia)) || !usuario) return;
  const u = usuarioNoDia(doc, dia, usuario);
  if (Number.isFinite(agora)) u.ultima = Math.floor(agora / 1000);
  if (!uso) { u.semLeitura = inteiro(u.semLeitura) + 1; return; }
  const id = String(conta || 'sem-conta');
  if (!objeto(u.contas[id])) u.contas[id] = {};
  const modelos = u.contas[id];
  let modelo = nomeDoModelo(uso.modelo);
  if (!objeto(modelos[modelo]) && Object.keys(modelos).length >= MAX_MODELOS) modelo = 'outros';
  const b = objeto(modelos[modelo]) || { pedidos: 0, entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0, peso: 0 };
  b.pedidos = inteiro(b.pedidos) + 1;
  b.entrada = inteiro(b.entrada) + inteiro(uso.entrada);
  b.cacheEscrita = inteiro(b.cacheEscrita) + inteiro(uso.cacheEscrita);
  b.cacheLeitura = inteiro(b.cacheLeitura) + inteiro(uso.cacheLeitura);
  b.saida = inteiro(b.saida) + inteiro(uso.saida);
  b.peso = inteiro(b.peso) + pesoDe(uso, uso.modelo);
  modelos[modelo] = b;
}
/** O usuário recebeu um 429 de limite: conta no dia. */
function somarLimite(doc, { dia, usuario, agora }) {
  if (!DIA_RE.test(String(dia)) || !usuario) return;
  const u = usuarioNoDia(doc, dia, usuario);
  u.limites = inteiro(u.limites) + 1;
  if (Number.isFinite(agora)) u.ultima = Math.floor(agora / 1000);
}
/** Tira os dias mais velhos que `manter` dias (e o que não tem cara de dia). Devolve quantos saíram. */
function podar(doc, hoje, manter = DIAS_GUARDADOS) {
  const corte = diaMenos(hoje, manter);
  let n = 0;
  for (const dia of Object.keys(doc.dias)) if (!DIA_RE.test(dia) || dia < corte) { delete doc.dias[dia]; n += 1; }
  return n;
}

/**
 * Resumo dos últimos `dias` dias até `hoje`, por usuário: o que a aba Claude Code Global mostra. Devolve
 * `{usuario: {peso, pedidos, entrada, cacheEscrita, cacheLeitura, saida, limites, semLeitura, ultima}}`.
 */
function resumir(doc, hoje, dias) {
  const desde = diaMenos(hoje, Math.max(1, inteiro(dias)) - 1);
  const out = {};
  for (const [dia, usuarios] of Object.entries(abrirDoc(doc).dias)) {
    if (!DIA_RE.test(dia) || dia < desde || dia > hoje || !objeto(usuarios)) continue;
    for (const [nome, u] of Object.entries(usuarios)) {
      if (!objeto(u)) continue;
      const r = out[nome] || { peso: 0, pedidos: 0, entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0, limites: 0, semLeitura: 0, ultima: null };
      r.limites += inteiro(u.limites); r.semLeitura += inteiro(u.semLeitura);
      if (inteiro(u.ultima) > inteiro(r.ultima)) r.ultima = inteiro(u.ultima);
      for (const modelos of Object.values(objeto(u.contas) || {})) {
        for (const b of Object.values(objeto(modelos) || {})) {
          if (!objeto(b)) continue;
          for (const k of ['peso', 'pedidos', 'entrada', 'cacheEscrita', 'cacheLeitura', 'saida']) r[k] += inteiro(b[k]);
        }
      }
      out[nome] = r;
    }
  }
  return out;
}

module.exports = { leitorDeUso, pesoDe, precoDe, nomeDoModelo, diaDe, diaMenos, abrirDoc, somarNoDia, somarLimite, podar, resumir, DIAS_GUARDADOS, FUSO };
