/**
 * mcps-agora.js — os MCPs do agente, perguntados à CLI na hora: o estado de cada servidor, as ferramentas dele e o motivo
 * de uma falha. É o que a lista do contador "MCPs" (linha de uso, embaixo da conversa) mostra ao abrir.
 *
 * A CLI responde pelo canal de controle (`initialize` e depois `mcp_status`, os pedidos do Agent SDK) sem nenhuma
 * mensagem: não há turno, então o modelo não é chamado e o limite da conta não anda. Quem chama (server.js ›
 * mcpsDoPerfil) passa os argumentos de MCP, a pasta e a conta de um turno do perfil: a lista é a que o agente teria na
 * próxima mensagem, e não uma leitura da configuração.
 */
'use strict';
const { spawn } = require('node:child_process');

/** Sem pedido nenhum, a CLI fica esperando pelo stdin. Nada fica gravado: sem turno não há sessão para guardar. */
const ARGS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence'];
/** Quanto a lista espera um servidor que ainda está ligando (um `npx` que baixa o pacote); depois vai como está. */
const PRAZO_MS = 15_000;
const PASSO_MS = 400;
const MAX_MCPS = 60;
const MAX_FERRAMENTAS = 120;

const umaLinha = (v, max) => { const t = String(v).replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };

/** O motivo de uma falha, numa linha e sem as chaves que o servidor (ou a CLI) repete de um endereço, cabeçalho ou JSON. */
function motivoLimpo(erro) {
  if (typeof erro !== 'string') return null;
  const t = erro
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]*:)[^\s/@]+@/gi, '$1…@')
    .replace(/([?&][^=&\s"']{1,60}=)[^&\s"']+/g, '$1…')
    .replace(/\b(bearer|basic)\s+[^\s"',]+/gi, '$1 …')
    .replace(/((?:api[-_ ]?key|token|secret|senha|password|authorization)["']?\s*[:=]\s*["']?)(?=[^\s"',}]*\d|[^\s"',}]{16})[^\s"',}]{6,}/gi, '$1…')
    .replace(/\b(?:sk|pk|rk|gh[pousr]|github_pat|xox[abeprs]|lin_api|ntn|whsec)[-_][A-Za-z0-9_-]{10,}/g, '…');
  const limpo = umaLinha(t, 300);
  return limpo === '' ? null : limpo;
}

/**
 * De onde o servidor vem, para a pessoa saber onde mexer: `modulo:<id>`, `app` (as pontes do turno: Navegador, Gmail e
 * Ferramentas), `plugin`, `conta` (os conectores do claude.ai), `pasta` (o .mcp.json da pasta de trabalho) ou `maquina`.
 */
function origemDe(s, { modulos = {}, pontes = [] } = {}) {
  if (Object.prototype.hasOwnProperty.call(modulos, s.name)) return `modulo:${modulos[s.name]}`;
  if (pontes.includes(s.name)) return 'app';
  if (s.name.startsWith('plugin:')) return 'plugin';
  if (s.name.startsWith('claude.ai ') || s.scope === 'claudeai') return 'conta';
  return s.scope === 'project' ? 'pasta' : 'maquina';
}

/** A resposta do `mcp_status` no formato do app (src/shared/mcps.ts › lerMcps). `total` conta também o que a lista cortou. */
function montar(servidores, origens) {
  return servidores.filter((s) => s && typeof s.name === 'string' && s.name !== '' && typeof s.status === 'string').slice(0, MAX_MCPS).map((s) => {
    const base = { nome: umaLinha(s.name, 80), estado: umaLinha(s.status, 40), origem: origemDe(s, origens) };
    if (s.status !== 'connected') { const erro = motivoLimpo(s.error); return erro === null ? base : { ...base, erro }; }
    const todas = (Array.isArray(s.tools) ? s.tools : []).filter((t) => t && typeof t.name === 'string' && t.name !== '');
    const ferramentas = todas.slice(0, MAX_FERRAMENTAS).map((t) => ({ nome: umaLinha(t.name, 100), ...(typeof t.description === 'string' && t.description.trim() !== '' ? { descricao: umaLinha(t.description, 160) } : {}) }));
    return { ...base, total: todas.length, ferramentas };
  });
}

const falha = (code, msg) => Object.assign(new Error(msg), { code });

/**
 * Sobe a CLI, pergunta e a encerra. Devolve { mcps, parcial }: `parcial` = o prazo acabou com servidor ainda ligando. Rejeita
 * com `code`: `sem_suporte` (a CLI não conhece o pedido), `prazo` (nada respondeu a tempo) ou `cli` (ela não subiu ou caiu).
 */
function perguntar({ bin, args, cwd, env, origens, prazoMs = PRAZO_MS, passoMs = PASSO_MS }) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, [...ARGS, ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = ''; let stderr = ''; let n = 0; let ultima = null; let acabou = false; let passo = null;
    const pedir = (subtype) => { if (!acabou) child.stdin.write(`${JSON.stringify({ type: 'control_request', request_id: `mcps-${++n}`, request: { subtype } })}\n`); };
    const vivo = () => child.exitCode === null && child.signalCode === null;
    function fim(erro) {
      if (acabou) return;
      acabou = true; clearTimeout(prazo); clearTimeout(passo);
      // O stdin fechado faz a CLI sair e levar os servidores que ligou; se ela não sair sozinha, é encerrada.
      child.stdin.end();
      for (const [sinal, ms] of [['SIGTERM', 2000], ['SIGKILL', 5000]]) setTimeout(() => { if (vivo()) child.kill(sinal); }, ms).unref();
      if (erro) reject(erro); else resolve({ mcps: montar(ultima, origens), parcial: ultima.some((s) => s && s.status === 'pending') });
    }
    const prazo = setTimeout(() => fim(ultima === null ? falha('prazo', 'a CLI não respondeu a tempo') : null), prazoMs);
    function ler(ev) {
      if (acabou || ev === null || typeof ev !== 'object' || ev.type !== 'control_response' || !ev.response) return;
      const r = ev.response;
      if (r.subtype !== 'success') { fim(falha('sem_suporte', motivoLimpo(r.error) || 'a CLI recusou o pedido')); return; }
      if (r.request_id === 'mcps-1') { pedir('mcp_status'); return; }
      const lista = r.response && r.response.mcpServers;
      if (!Array.isArray(lista)) { fim(falha('sem_suporte', 'a CLI respondeu sem a lista de servidores')); return; }
      ultima = lista;
      if (lista.some((s) => s && s.status === 'pending')) passo = setTimeout(() => pedir('mcp_status'), passoMs); else fim(null);
    }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
        const linha = buf.slice(0, i); buf = buf.slice(i + 1);
        let ev = null; try { ev = JSON.parse(linha); } catch (_) { continue; }
        ler(ev);
      }
    });
    child.stderr.on('data', (d) => { stderr = `${stderr}${d}`.slice(-2000); });
    child.stdin.on('error', () => {});
    child.on('error', (e) => fim(falha('cli', `não consegui iniciar a CLI: ${e.message}`)));
    child.on('close', (code) => fim(ultima === null ? falha('cli', `a CLI saiu com código ${code}${motivoLimpo(stderr) ? `: ${motivoLimpo(stderr)}` : ''}`) : null));
    pedir('initialize');
  });
}

/** Uma consulta por vez, porque cada uma sobe uma CLI e os servidores dela; duas iguais ao mesmo tempo dividem a resposta. */
function criarFila() {
  const emCurso = new Map(); let ultima = Promise.resolve();
  return (chave, rodar) => {
    const igual = emCurso.get(chave);
    if (igual !== undefined) return igual;
    const p = ultima.then(rodar).finally(() => emCurso.delete(chave));
    ultima = p.catch(() => {});
    emCurso.set(chave, p);
    return p;
  };
}

module.exports = { ARGS, PRAZO_MS, MAX_MCPS, MAX_FERRAMENTAS, motivoLimpo, origemDe, montar, perguntar, criarFila };
