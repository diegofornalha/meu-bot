/**
 * suporte-mensagens.js — mensagens do suporte para a pessoa, dentro do chat dela. O admin (meu-bot-admin-gestao, à mão
 * ou pelo MCP como "Suporte Claude") acrescenta uma linha em suporte-mensagens.jsonl por SSH; o app da pessoa busca
 * as que ainda não chegaram (GET /v1/meu-bot/suporte-mensagens), põe na conversa certa e confirma a entrega (POST
 * …/entregue). A confirmação vai para outro arquivo (suporte-entregues.json): o admin só acrescenta, o backend só
 * grava o recibo, e um nunca reescreve o arquivo do outro.
 *
 * Na tela da pessoa toda mensagem aparece como "Suporte Claude", não importa quem escreveu; `via` (admin|mcp) é só
 * para o registro. Linha: {"v":1,"id":"<hex 16-32>","conv":"<id da conversa do app>","via":"admin"|"mcp",
 * "texto":"…","em":"<ISO>"}. Linhas que não casam são ignoradas. Testes: scripts/tests/suporte-mensagens.test.mjs.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ID_RE = /^[0-9a-f]{16,32}$/;
/** O mesmo formato de id de conversa da rota /v1/meu-bot/session. */
const CONV_RE = /^[A-Za-z0-9_-]{1,80}$/;
const TEXTO_MAX = 4000;
/** Recibos guardados no máximo (os mais novos ficam). */
const RECIBOS_MAX = 2000;

/** Uma linha do arquivo → mensagem, ou null se não casa. */
function mensagemDe(linha) {
  let o;
  try { o = JSON.parse(linha); } catch (_) { return null; }
  if (!o || typeof o !== 'object' || o.v !== 1) return null;
  if (typeof o.id !== 'string' || !ID_RE.test(o.id)) return null;
  if (typeof o.conv !== 'string' || !CONV_RE.test(o.conv)) return null;
  if (typeof o.texto !== 'string' || o.texto.trim() === '') return null;
  if (typeof o.em !== 'string' || Number.isNaN(Date.parse(o.em))) return null;
  const via = o.via === 'mcp' ? 'mcp' : 'admin';
  return { id: o.id, conv: o.conv, via, texto: o.texto.slice(0, TEXTO_MAX), em: o.em };
}

/** Conteúdo do .jsonl → mensagens válidas, sem id repetido (vale a primeira), na ordem do arquivo. */
function lerMensagens(conteudo) {
  const vistas = new Set(); const out = [];
  for (const linha of String(conteudo || '').split('\n')) {
    if (linha.trim() === '') continue;
    const m = mensagemDe(linha);
    if (m === null || vistas.has(m.id)) continue;
    vistas.add(m.id); out.push(m);
  }
  return out;
}

/** Recibos ({id: ISO}) lidos de um objeto qualquer: só os pares válidos. */
function lerRecibos(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [id, em] of Object.entries(obj)) if (ID_RE.test(id) && typeof em === 'string') out[id] = em;
  return out;
}

/** As mensagens com o estado de entrega; `conv` opcional filtra uma conversa. */
function comEstado(msgs, recibos, conv) {
  return msgs.filter((m) => !conv || m.conv === conv).map((m) => (recibos[m.id] ? { ...m, entregueEm: recibos[m.id] } : m));
}

/** Marca como entregues os ids que existem e ainda não tinham recibo; devolve os recibos novos e quantos mudaram. */
function marcar(recibos, msgs, ids, em) {
  const existe = new Set(msgs.map((m) => m.id));
  const novos = { ...recibos }; let mudou = 0;
  for (const id of Array.isArray(ids) ? ids : []) {
    if (typeof id !== 'string' || !existe.has(id) || novos[id]) continue;
    novos[id] = em; mudou++;
  }
  const chaves = Object.keys(novos);
  if (chaves.length > RECIBOS_MAX) for (const k of chaves.slice(0, chaves.length - RECIBOS_MAX)) delete novos[k];
  return { recibos: novos, mudou };
}

/** A caixa numa pasta (a do meu-bot da máquina): ler e confirmar. */
function caixa(dir) {
  const arqMsgs = path.join(dir, 'suporte-mensagens.jsonl');
  const arqRecibos = path.join(dir, 'suporte-entregues.json');
  const ler = () => { try { return lerMensagens(fs.readFileSync(arqMsgs, 'utf8')); } catch (_) { return []; } };
  const recibos = () => { try { return lerRecibos(JSON.parse(fs.readFileSync(arqRecibos, 'utf8'))); } catch (_) { return {}; } };
  return {
    /** Sem `conv`: só as que ainda não chegaram (o app busca assim). Com `conv`: todas daquela conversa. */
    listar(conv) {
      const r = recibos(); const todas = comEstado(ler(), r, conv);
      return conv ? todas : todas.filter((m) => !m.entregueEm);
    },
    entregar(ids, em = new Date().toISOString()) {
      const { recibos: novos, mudou } = marcar(recibos(), ler(), ids, em);
      if (mudou > 0) {
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        const tmp = `${arqRecibos}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(novos), { mode: 0o600 });
        fs.renameSync(tmp, arqRecibos);
      }
      return mudou;
    },
  };
}

module.exports = { ID_RE, CONV_RE, TEXTO_MAX, mensagemDe, lerMensagens, lerRecibos, comEstado, marcar, caixa };
