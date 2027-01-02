/**
 * contas-claude.js — várias contas do Claude Code na mesma máquina, com rodízio automático no limite de uso.
 *
 * Cada conta isolada é uma pasta (CLAUDE_CONFIG_DIR) em ~/.local/share/meu-bot/contas-claude/<id>/home com o
 * próprio login; o histórico (projects/ e companhia) é compartilhado por symlink com ~/.claude, então o
 * `claude -p --resume <sessão>` acha a conversa em qualquer conta. A conta "padrao" (home null) é o login normal
 * de ~/.claude e sempre existe, por último na ordem.
 *
 * Conta "global" (o Claude Code Global do admin): a assinatura do root servindo todos os usuários da máquina. Existe
 * só enquanto o admin deixa ~/.local/share/meu-bot/claude-global.json ({url, chave}); vem sempre primeiro, não
 * é editável aqui (a gestão é do admin) e não tem pasta própria: o `claude` usa o ~/.claude do usuário (histórico e
 * --resume dele) e fala com o intermediário do root (ANTHROPIC_BASE_URL) com a chave deste usuário no lugar do
 * token. O token do root nunca chega a esta conta. Esgotada, a fila segue para as contas próprias.
 *
 * Registro em ~/.local/share/meu-bot/contas-claude.json (contas + limiares) e contas-claude-uso.json (uso por
 * conta). Estados gravados: ok | esgotada | bloqueada | desconhecida. "aviso" nunca é gravado: é derivado na
 * leitura (pct acima do limiar com reset no futuro). `esgotada` expira sozinha em `ate` + 60 s. Tempos em epoch
 * segundos, como o account-status.js. Sem dependências npm. Mesmo arquivo em backend-colima/ e
 * backend-vm/services/ (copiar, não editar só um).
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const accountStatus = require('./account-status');

/**
 * O comando que o módulo Claude Code (meu-bot-claude) põe em `apiKeyHelper` no settings.json quando a pessoa escolhe a
 * chave de API dela. Só ele muda a escolha da conta: um apiKeyHelper de outra origem segue como sempre foi.
 */
const HELPER_DO_MODULO = '/modulos/claude/app/chave.sh';
const LIMIARES_PADRAO = { sessao: 90, semanal: 95 };
/**
 * Trocar de conta no meio de uma conversa joga fora o cache dela na Anthropic (o cache é por conta), e cada pedido
 * volta a pesar inteiro no limite. Por isso a conta que vinha respondendo fica enquanto estiver boa e a de mais folga
 * não tiver pelo menos estes pontos percentuais a menos de uso.
 */
const MARGEM_FOLGA = 10;
const ESTADOS = ['ok', 'esgotada', 'bloqueada', 'desconhecida'];
const ID_RE = /^(padrao|global|c-[a-f0-9]{8})$/;
/** Pastas de ~/.claude que toda conta compartilha (histórico, tarefas, skills…). `sessions/` NÃO: é o registro de processos vivos de cada pasta. */
const DIRS_COMPARTILHADOS = ['projects', 'todos', 'file-history', 'shell-snapshots', 'session-env', 'plans', 'tasks', 'transcripts', 'paste-cache', 'commands', 'agents', 'skills', 'plugins', 'output-styles'];
/** Dessas, as que são criadas em ~/.claude se faltarem (o link precisa existir desde a 1ª conta). */
const DIRS_CRIAR = ['projects', 'todos', 'file-history', 'plans', 'tasks', 'transcripts'];
/** Tempo padrão fora de rotação quando o limite não diz quando volta. */
const ESGOTADA_PADRAO_S = 60 * 60;
const MAX_CONTAS = 12;
/** Quantas contas do rodízio do Global a tela do usuário recebe (o root pode ter mais contas que um usuário comum). */
const MAX_RODIZIO = 40;
/** Onde o backend entrega ao intermediário a conta que o usuário acabou de logar (claude-global-contas.js). */
const ROTA_CONTAS = '/meu-bot/rodizio/contas';
/** Onde o backend pede ao intermediário para reler o uso de todas as contas do rodízio (o "Conferir tudo" do super admin). */
const ROTA_CONFERIR = '/meu-bot/rodizio/conferir';
const DONO_RE = /^[a-z_][a-z0-9_-]{0,31}$/;
/** Recusas da entrega que não mudam tentando de novo: a conta criada só para entrar no rodízio é apagada (`entregar`). */
const RECUSAS_QUE_DESCARTAM = ['plano', 'repetida', 'cheio'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** O maior número que uma conta recebe ("Conta 999"). */
const MAX_NUMERO = 999;
/** O que o admin grava para a conta global: o intermediário só nesta máquina e a chave deste usuário. */
const GLOBAL_URL_RE = /^http:\/\/127\.0\.0\.1:\d{2,5}$/;
const GLOBAL_CHAVE_RE = /^[A-Za-z0-9]{32,128}$/;

/** Onde o intermediário do Claude Code Global conta quais contas do root respondem pelo usuário (claude-global.js). */
const ROTA_RODIZIO = '/meu-bot/rodizio';
const RODIZIO_VALE_MS = 60_000, RODIZIO_VELHO_MS = 10 * 60_000;
const ESTADOS_DO_RODIZIO = ['ok', 'aviso', 'esgotada', 'bloqueada', 'desconhecida'];
/** Um e-mail que cabe numa linha da tela; o que não tem essa forma não passa. */
const EMAIL_DO_RODIZIO_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,120}$/;
/**
 * As contas do root atrás da conta "global", como o intermediário as conta (GET /meu-bot/rodizio). Dado de fora: só
 * número, estado conhecido e percentual entram; o rótulo é refeito aqui ("Conta 2"), nunca o texto que veio. null =
 * resposta fora do formato (intermediário antigo ou fora do ar). `tira` só vai quando o intermediário disse que este
 * usuário (o super admin) pode tirar aquela conta do rodízio. `email` só vem nas contas que o próprio usuário pôs e,
 * para o super admin, em todas (quem decide é o intermediário); aqui só passa o que tem forma de e-mail.
 */
function lerRodizio(bruto) {
  if (!Array.isArray(bruto)) return null;
  const int = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null);
  const janela = (j) => (j && typeof j === 'object' && typeof j.pct === 'number' && Number.isFinite(j.pct) ? { pct: Math.max(0, Math.min(100, Math.round(j.pct))), resets: int(j.resets) } : null);
  const vistos = new Set();
  const lista = [];
  for (const x of bruto.slice(0, MAX_RODIZIO)) {
    if (!x || typeof x !== 'object') continue;
    const n = Number(x.n);
    if (!Number.isInteger(n) || n < 1 || n > MAX_NUMERO || vistos.has(n)) continue;
    vistos.add(n);
    lista.push({ n, rotulo: `Conta ${n}`, estado: ESTADOS_DO_RODIZIO.includes(x.estado) ? x.estado : 'desconhecida', sessao: janela(x.sessao), semanal: janela(x.semanal), ate: int(x.ate), vistoEm: int(x.vistoEm), atual: x.atual === true, sua: x.sua === true, ...(x.tira === true ? { tira: true } : {}), ...(typeof x.email === 'string' && EMAIL_DO_RODIZIO_RE.test(x.email) ? { email: x.email } : {}) });
  }
  return lista;
}
/**
 * As regras do rodízio para este usuário, como o intermediário as conta junto da lista: a máquina aceita contas de
 * usuários, ele precisa ter uma, está em dia, e até quando vai a cortesia. Intermediário de antes não manda nada: tudo
 * desligado, e ninguém é barrado. `modeloAvancado`: `false` quando a conta dele não tem o adicional do modelo mais
 * avançado (o intermediário recusa o modelo do topo), `true` quando tem; sem o campo, a máquina não tem essa regra.
 * `confere`: só vem (`true`) quando o intermediário disse que este usuário (o super admin) pode mandar reler o uso de
 * todas as contas; intermediário de antes não diz, e a tela não mostra o "Conferir tudo".
 */
function lerRegrasDoRodizio(j) {
  const o = j && typeof j === 'object' ? j : {};
  const exige = o.exige === true;
  return { aceitaContas: o.aceitaContas === true, exige, emDia: !exige || o.emDia === true, suas: Number.isInteger(o.suas) && o.suas >= 0 && o.suas <= 99 ? o.suas : 0, cortesiaAte: typeof o.cortesiaAte === 'string' && /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(o.cortesiaAte) ? o.cortesiaAte : null, ...(o.confere === true ? { confere: true } : {}), ...(typeof o.modeloAvancado === 'boolean' ? { modeloAvancado: o.modeloAvancado } : {}) };
}

const agoraS = () => Math.floor(Date.now() / 1000);
const num = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const readJson = (f) => { try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return v && typeof v === 'object' ? v : null; } catch (_) { return null; } };
function writeJson(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(v, null, 1)}\n`, { mode: 0o600 });
  fs.renameSync(tmp, f);
}
const existe = (p) => { try { fs.lstatSync(p); return true; } catch (_) { return false; } };

/** Janela de uso saneada: {pct 0..100, resets epoch s | null} ou null sem pct. */
function janela(j) {
  if (!j || typeof j !== 'object') return null;
  const pct = num(j.pct);
  if (pct === null) return null;
  const resets = num(j.resets);
  return { pct: Math.max(0, Math.min(100, Math.round(pct))), resets: resets !== null && resets > 0 ? Math.floor(resets) : null };
}

/** Quanto dura cada janela do limite: é até quando vale a leitura que veio sem a hora da virada. */
const DURA_S = { sessao: 5 * 3600, semanal: 7 * 86_400 };
/**
 * Os limites que a tela mostra na conta "global": {conta, sessao, semanal, vistoEm}. São os da conta do rodízio que
 * respondeu por último a este usuário (`rodizio`, a lista do intermediário, que lê o uso em toda resposta da
 * Anthropic), com o rótulo dela. Rótulo e números são sempre da mesma conta: se a lista não diz quem respondeu, não há
 * número. O registro local (`uso`) só serve sem a lista (intermediário de antes): ele anda pelo rate_limit_event, e a
 * CLI só põe o percentual ali quando avisa que a conta está perto do limite; entre um aviso e outro ele fica parado (a
 * linha passou seis dias em 97% e 36%, até 29 dez 2026). Janela que já virou sai: o que se leu antes não vale mais.
 */
function limitesDeQuemRespondeu(rodizio, uso, t = agoraS()) {
  const atual = Array.isArray(rodizio) ? rodizio.find((x) => x.atual) || null : null;
  const fonte = Array.isArray(rodizio) ? atual : uso || null;
  const vistoEm = (fonte && num(fonte.vistoEm)) || 0;
  const valida = (nome) => { const j = fonte && janela(fonte[nome]); return j && (j.resets || vistoEm + DURA_S[nome]) > t ? j : null; };
  const sessao = valida('sessao'); const semanal = valida('semanal');
  return { conta: atual ? atual.rotulo : null, sessao, semanal, vistoEm: (sessao || semanal) && vistoEm > 0 ? vistoEm : null };
}

/**
 * Evento do stream-json com limite de uso: o Claude Code manda objetos com `rateLimitType` (five_hour, seven_day,
 * seven_day_opus…), `status` (allowed | allowed_warning | rejected), `utilization` (0..1 ou 0..100) e `resetsAt`
 * (epoch s ou ms). O percentual só vem nos avisos: com `allowed` a CLI manda a hora da virada sem ele (visto na
 * 2.1.312). Procura em qualquer nível raso do evento. Devolve null se não há nada; senão
 * {janelas: {sessao?, semanal?}, rejeitado, resets, tipo}. Só five_hour e seven_day viram pct; os demais tipos
 * (por modelo) só contam para `rejeitado`.
 */
function analisarRateLimit(ev) {
  const alvo = acharRateLimit(ev, 0);
  if (alvo === null) return null;
  const tipo = String(alvo.rateLimitType);
  const u = num(alvo.utilization);
  const pct = u === null ? null : u <= 1 ? Math.round(u * 100) : Math.round(u);
  const r = num(alvo.resetsAt);
  const resets = r === null ? null : r > 1e12 ? Math.floor(r / 1000) : Math.floor(r);
  const janelas = {};
  if (pct !== null) {
    if (tipo === 'five_hour') janelas.sessao = { pct, resets };
    else if (tipo === 'seven_day') janelas.semanal = { pct, resets };
  }
  return { janelas, rejeitado: alvo.status === 'rejected', resets, tipo };
}
function acharRateLimit(v, prof) {
  if (!v || typeof v !== 'object' || prof > 4) return null;
  if (typeof v.rateLimitType === 'string') return v;
  for (const k of Object.keys(v)) { const r = acharRateLimit(v[k], prof + 1); if (r !== null) return r; }
  return null;
}

/** Nome do serviço no Keychain do macOS para uma pasta de config (o mesmo que account-status.js usa). */
const servicoKeychain = accountStatus.servicoKeychain;

/**
 * Abre o registro desta máquina. Tudo injetável para teste: base (pasta do meu-bot), claudeHome (~/.claude),
 * claudeJson (~/.claude.json), agora() em epoch s, temCredencial(configDir) (Keychain/credentials.json).
 */
function abrir(opts = {}) {
  const base = opts.base || path.join(os.homedir(), '.local', 'share', 'meu-bot');
  const claudeHome = opts.claudeHome || path.join(os.homedir(), '.claude');
  const claudeJson = opts.claudeJson || path.join(os.homedir(), '.claude.json');
  const agora = typeof opts.agora === 'function' ? opts.agora : agoraS;
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const temCredencial = typeof opts.temCredencial === 'function' ? opts.temCredencial : (configDir) => accountStatus.readAccessToken(os.homedir(), agora() * 1000, process.platform === 'darwin', configDir) !== null;
  const REGISTRO = path.join(base, 'contas-claude.json');
  const USO = path.join(base, 'contas-claude-uso.json');
  const PASTA = path.join(base, 'contas-claude');
  /**
   * O registro do root é o do Claude Code Global: as contas dele respondem por todos os usuários da máquina
   * (claude-global.js). O módulo Mais contas do Claude não manda nelas: pausá-las tiraria o Claude de todo mundo.
   */
  const atendeOutros = opts.atendeOutros === undefined ? typeof process.getuid === 'function' && process.getuid() === 0 : opts.atendeOutros === true;
  /** O root, que guarda também as contas que os usuários entregam, abre com um teto maior. */
  const maxContas = Number.isInteger(opts.maxContas) && opts.maxContas >= 1 && opts.maxContas <= 200 ? opts.maxContas : MAX_CONTAS;
  /** Trocas de conta feitas fora do backend (porteiro do `claude`: WhatsApp pelo OpenClaw, Terminal), uma linha JSON por evento. */
  const EVENTOS = path.join(base, 'contas-claude-eventos.jsonl');
  /** Conta global: gravado pelo admin (root) com dono este usuário e 0600. */
  const GLOBAL = opts.globalFile || path.join(base, 'claude-global.json');

  let reg = null; // { contas: [...], limiares }
  let uso = null; // { [id]: {sessao, semanal, estado, motivo, ate, vistoEm} }
  // Carimbo (mtime+tamanho) dos arquivos na última leitura: o backend fica vivo por dias e o porteiro do `claude`
  // (claude-porteiro.js, outro processo) grava nos mesmos arquivos; sem reler, um não enxergava o outro.
  let carimbos = { reg: null, uso: null, global: null };
  const carimbo = (f) => { try { const st = fs.statSync(f); return `${st.mtimeMs}:${st.size}`; } catch (_) { return null; } };
  const carimbar = () => { carimbos = { reg: carimbo(REGISTRO), uso: carimbo(USO), global: carimbo(GLOBAL) }; };

  /**
   * A conta global como o admin a deixou ({url, chave}); null sem ela (o admin desligou ou nunca ligou). O e-mail da
   * conta do root não é do usuário: um arquivo de antes (que o trazia) é regravado aqui sem ele, e ninguém o lê.
   */
  function lerGlobal() {
    const g = readJson(GLOBAL);
    if (!g || !GLOBAL_URL_RE.test(String(g.url)) || !GLOBAL_CHAVE_RE.test(String(g.chave))) return null;
    if ('email' in g) { try { writeJson(GLOBAL, { url: g.url, chave: g.chave }); } catch (_) { /* fica para a próxima leitura */ } }
    return { url: g.url, chave: g.chave };
  }
  /** As contas do root atrás da global, como foram lidas do intermediário por último; null = não se soube ler. */
  let rodizio = null;
  /** As regras que vieram com a lista (lerRegrasDoRodizio); sem leitura, ninguém é exigido. */
  let regras = lerRegrasDoRodizio(null);
  let rodizioTentadoEm = 0, rodizioLidoEm = 0, rodizioLendo = null;
  /**
   * Relê as contas do rodízio (GET /meu-bot/rodizio no intermediário, com a chave deste usuário) quando a leitura tem
   * mais de 1 min. Nunca rejeita nem demora mais de 3 s: intermediário de antes (403) ou fora do ar deixa a lista
   * como estava e, depois de 10 min sem conseguir, sem lista (a tela mostra só "Claude Code Global"). `dep` troca o
   * fetch e o relógio no teste; `dep.forcar` relê agora (depois de entregar uma conta).
   */
  function atualizarRodizio(dep = {}) {
    const buscar = dep.fetch || globalThis.fetch; const agoraMs = dep.agoraMs || Date.now;
    const g = lerGlobal();
    if (!g) { rodizio = null; regras = lerRegrasDoRodizio(null); rodizioTentadoEm = 0; rodizioLidoEm = 0; return Promise.resolve(rodizio); }
    if (rodizioLendo) return rodizioLendo;
    if (dep.forcar !== true && rodizioTentadoEm !== 0 && agoraMs() - rodizioTentadoEm < RODIZIO_VALE_MS) return Promise.resolve(rodizio);
    rodizioTentadoEm = agoraMs();
    rodizioLendo = Promise.resolve()
      .then(() => buscar(`${g.url}${ROTA_RODIZIO}`, { headers: { authorization: `Bearer ${g.chave}`, accept: 'application/json' }, signal: AbortSignal.timeout(3000) }))
      .then(async (r) => {
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        const lido = lerRodizio(j && j.contas);
        if (lido === null) throw new Error('fora do formato');
        rodizio = lido; regras = lerRegrasDoRodizio(j); rodizioLidoEm = agoraMs();
      })
      // Sem leitura por muito tempo a lista some, e com ela a exigência: quem barra de verdade é o intermediário.
      .catch(() => { if (agoraMs() - rodizioLidoEm > RODIZIO_VELHO_MS) { rodizio = null; regras = lerRegrasDoRodizio(null); } })
      .then(() => { rodizioLendo = null; return rodizio; });
    return rodizioLendo;
  }
  /** Um turno acabou de sair pela global: quem respondeu e o uso dela mudaram, e a próxima leitura não espera o minuto. */
  function rodizioMudou() { rodizioTentadoEm = 0; }
  /** Os limites da conta global para a tela (a linha de uso e o cartão dela): limitesDeQuemRespondeu, agora. */
  function limitesDoGlobal() { return limitesDeQuemRespondeu(rodizio, usoEfetivo('global'), agora()); }

  /**
   * Entrega ao rodízio do Claude Code Global a conta isolada `id`, que o usuário acabou de logar: manda o login dela ao
   * intermediário (com a chave deste usuário) e, aceito, apaga a conta daqui. Dali em diante ela atende todos, e só o
   * admin a tira. Devolve {ok: true, n} (com `aviso` quando a conta entrou lá mas não saiu daqui) ou
   * {ok: false, status, codigo, mensagem}. Repetir depois de uma queda é seguro: o intermediário reconhece a mesma
   * conta do mesmo dono e só troca o login. Com `dep.descartar` (a conta foi criada agora, só para isto), a recusa que
   * não muda tentando de novo (sem plano pago, conta que já está no rodízio, usuário no teto) apaga a conta daqui: ela
   * não fica como conta "só minha", que no Compartilhado não existe. A recusa então vem com `descartada: true`.
   */
  async function entregar(id, dep = {}) {
    const buscar = dep.fetch || globalThis.fetch;
    const nao = (status, codigo, mensagem) => ({ ok: false, status, codigo, mensagem });
    carregar();
    const c = conta(id);
    if (!c || c.global || c.home === null) return nao(404, 'conta', 'conta não encontrada (só uma conta adicionada aqui pode ir para o rodízio)');
    const g = lerGlobal();
    if (!g) return nao(409, 'sem_global', 'esta máquina não tem o Claude Code Global ligado para você');
    const cred = readJson(path.join(c.home, '.credentials.json'));
    if (!cred || !cred.claudeAiOauth) return nao(409, 'sem_login', 'esta conta ainda não tem login: entre nela primeiro');
    let r; let j = null;
    try {
      r = await buscar(`${g.url}${ROTA_CONTAS}`, { method: 'POST', headers: { authorization: `Bearer ${g.chave}`, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ claudeAiOauth: cred.claudeAiOauth }), signal: AbortSignal.timeout(45_000) });
      j = await r.json().catch(() => null);
    } catch (_) { return nao(502, 'rede', 'o Claude Code Global desta máquina não respondeu; tente de novo'); }
    if (r.status !== 200) {
      const e = j && j.erro && typeof j.erro === 'object' ? j.erro : {};
      // 403 sem o nosso corpo = intermediário de antes disto ("só atende conversas").
      const antigo = r.status === 403 && typeof e.codigo !== 'string';
      const recusa = nao(r.status, antigo ? 'antigo' : typeof e.codigo === 'string' ? e.codigo.slice(0, 40) : 'erro', antigo ? 'o Claude Code Global desta máquina ainda não aceita contas de usuários (o admin precisa atualizá-lo)' : typeof e.mensagem === 'string' ? e.mensagem.slice(0, 300) : `o Claude Code Global recusou a conta (${r.status})`);
      if (dep.descartar === true && RECUSAS_QUE_DESCARTAM.includes(recusa.codigo)) { try { remover(c.id); recusa.descartada = true; } catch (err) { log(`conta ${c.id} recusada no rodízio, mas não saiu daqui: ${err.message}`); } }
      return recusa;
    }
    // Aceita: o login daqui não vale mais (o intermediário girou o refreshToken). A pasta sai; o histórico fica.
    let aviso = null;
    try { remover(c.id); }
    catch (e) {
      // Ficou aqui com um login que não vale mais: sem dizer, a pessoa veria sucesso e uma conta quebrada na lista.
      log(`conta ${c.id} entregue ao rodízio, mas não saiu daqui: ${e.message}`);
      aviso = 'a conta entrou no rodízio, mas não consegui tirá-la desta lista: o login dela aqui não vale mais, remova-a';
    }
    await atualizarRodizio({ ...dep, forcar: true });
    return { ok: true, n: j && Number.isInteger(j.n) ? j.n : null, ...(aviso !== null ? { aviso } : {}) };
  }

  /**
   * O super admin tira do rodízio do Claude Code Global a conta de número `n` (DELETE no intermediário, com a chave
   * deste usuário). Quem decide se ele pode é o intermediário, pelo que a conta-api disse à máquina; aqui só vai o
   * pedido. Devolve {ok: true, n} ou {ok: false, status, codigo, mensagem}, e a lista do rodízio é relida na hora.
   */
  async function tirarDoRodizio(n, dep = {}) {
    const buscar = dep.fetch || globalThis.fetch;
    const nao = (status, codigo, mensagem) => ({ ok: false, status, codigo, mensagem });
    if (!Number.isInteger(n) || n < 1 || n > MAX_NUMERO) return nao(400, 'conta', 'conta inválida');
    const g = lerGlobal();
    if (!g) return nao(409, 'sem_global', 'esta máquina não tem o Claude Code Global ligado para você');
    let r; let j = null;
    try {
      r = await buscar(`${g.url}${ROTA_CONTAS}/${n}`, { method: 'DELETE', headers: { authorization: `Bearer ${g.chave}`, accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
      j = await r.json().catch(() => null);
    } catch (_) { return nao(502, 'rede', 'o Claude Code Global desta máquina não respondeu; tente de novo'); }
    if (r.status !== 200) {
      const e = j && j.erro && typeof j.erro === 'object' ? j.erro : {};
      // 403 sem o nosso corpo = intermediário de antes disto ("só atende conversas").
      const antigo = r.status === 403 && typeof e.codigo !== 'string';
      return nao(r.status, antigo ? 'antigo' : typeof e.codigo === 'string' ? e.codigo.slice(0, 40) : 'erro', antigo ? 'o Claude Code Global desta máquina ainda não tira contas pelo app (o admin precisa atualizá-lo)' : typeof e.mensagem === 'string' ? e.mensagem.slice(0, 300) : `o Claude Code Global respondeu ${r.status}`);
    }
    await atualizarRodizio({ ...dep, forcar: true });
    return { ok: true, n };
  }

  /**
   * O super admin manda o intermediário reler agora o uso de todas as contas do rodízio (POST, com a chave deste
   * usuário). Quem decide se ele pode é o intermediário; aqui só vai o pedido. Devolve {ok: true, conferidas, falhas}
   * ou {ok: false, status, codigo, mensagem}; a lista do rodízio é relida na hora, com os percentuais novos.
   */
  async function conferirRodizio(dep = {}) {
    const buscar = dep.fetch || globalThis.fetch;
    const nao = (status, codigo, mensagem) => ({ ok: false, status, codigo, mensagem });
    const g = lerGlobal();
    if (!g) return nao(409, 'sem_global', 'esta máquina não tem o Claude Code Global ligado para você');
    let r; let j = null;
    try {
      r = await buscar(`${g.url}${ROTA_CONFERIR}`, { method: 'POST', headers: { authorization: `Bearer ${g.chave}`, accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
      j = await r.json().catch(() => null);
    } catch (_) { return nao(502, 'rede', 'o Claude Code Global desta máquina não respondeu; tente de novo'); }
    if (r.status !== 200) {
      const e = j && j.erro && typeof j.erro === 'object' ? j.erro : {};
      // 403 sem o nosso corpo = intermediário de antes disto ("só atende conversas").
      const antigo = r.status === 403 && typeof e.codigo !== 'string';
      return nao(r.status, antigo ? 'antigo' : typeof e.codigo === 'string' ? e.codigo.slice(0, 40) : 'erro', antigo ? 'o Claude Code Global desta máquina ainda não confere as contas pelo app (o admin precisa atualizá-lo)' : typeof e.mensagem === 'string' ? e.mensagem.slice(0, 300) : `o Claude Code Global respondeu ${r.status}`);
    }
    await atualizarRodizio({ ...dep, forcar: true });
    const inteiro = (v) => (Number.isInteger(v) && v >= 0 && v <= MAX_NUMERO ? v : 0);
    return { ok: true, conferidas: inteiro(j && j.conferidas), falhas: inteiro(j && j.falhas) };
  }

  function carregar() {
    if (reg !== null && carimbos.reg === carimbo(REGISTRO) && carimbos.uso === carimbo(USO) && carimbos.global === carimbo(GLOBAL)) return;
    const raw = readJson(REGISTRO) || {};
    const contas = Array.isArray(raw.contas) ? raw.contas.map(sanearConta).filter(Boolean) : [];
    if (!contas.some((c) => c.id === 'padrao')) contas.push({ id: 'padrao', rotulo: 'Login padrão', home: null, ordem: 1000, ativa: true, criadaEm: agora(), email: null });
    // A global não mora no registro: existe enquanto o arquivo do admin existe, sempre primeira e sempre ativa.
    const g = lerGlobal();
    if (g !== null) contas.unshift({ id: 'global', rotulo: 'Claude Code Global', home: null, ordem: 0, ativa: true, criadaEm: agora(), email: null, global: true });
    const ultimoNumero = numerar(contas, raw.ultimoNumero);
    reg = { contas, limiares: sanearLimiares(raw.limiares), ultimoNumero };
    const u = readJson(USO) || {};
    uso = {};
    for (const [id, v] of Object.entries(u)) if (ID_RE.test(id) && contas.some((c) => c.id === id)) uso[id] = sanearUso(v);
    carimbar();
  }
  /**
   * O número fixo de cada conta ("Conta 3"): dado uma vez e não reaproveitado, nem depois que a conta sai, para o nome
   * nunca passar a apontar para outra conta. O registro guarda o maior já dado (`ultimoNumero`); registro de antes disto
   * parte do maior que ainda existe. Conta sem número recebe o seu pela posição que tinha; conta repetida perde o dela.
   * Devolve o maior número já dado.
   */
  function numerar(contas, ultimoGravado) {
    const proprias = contas.filter((c) => !c.global);
    const usados = new Set();
    for (const c of proprias) { if (c.numero !== undefined && usados.has(c.numero)) delete c.numero; else if (c.numero !== undefined) usados.add(c.numero); }
    const gravado = num(ultimoGravado);
    let ultimo = Math.max(gravado !== null && Number.isInteger(gravado) && gravado >= 1 && gravado <= MAX_NUMERO ? gravado : 0, ...usados);
    for (const c of [...proprias].sort((a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id))) {
      if (c.numero !== undefined) continue;
      c.numero = proximoNumero(usados, ultimo); usados.add(c.numero); ultimo = Math.max(ultimo, c.numero);
    }
    return ultimo;
  }
  /** O próximo número a dar: um acima do maior já dado. Só no teto (MAX_NUMERO) volta ao menor que está livre. */
  function proximoNumero(usados, ultimo) {
    if (ultimo < MAX_NUMERO) return ultimo + 1;
    for (let n = 1; n <= MAX_NUMERO; n++) if (!usados.has(n)) return n;
    return MAX_NUMERO;
  }
  function sanearConta(c) {
    if (!c || typeof c !== 'object' || !ID_RE.test(String(c.id))) return null;
    const home = typeof c.home === 'string' && c.home !== '' ? c.home : null;
    if ((c.id === 'padrao') !== (home === null)) return null;
    const numero = num(c.numero);
    const dono = typeof c.dono === 'string' && DONO_RE.test(c.dono) ? c.dono : null;
    const contaUuid = typeof c.contaUuid === 'string' && UUID_RE.test(c.contaUuid) ? c.contaUuid : null;
    return { id: c.id, rotulo: String(c.rotulo || c.id).slice(0, 60), home, ordem: num(c.ordem) ?? 100, ativa: c.ativa !== false, criadaEm: num(c.criadaEm) ?? agora(), email: typeof c.email === 'string' && c.email !== '' ? c.email : null, ...(numero !== null && Number.isInteger(numero) && numero >= 1 && numero <= MAX_NUMERO ? { numero } : {}), ...(dono !== null ? { dono } : {}), ...(contaUuid !== null ? { contaUuid } : {}), ...(c.doPlano === true && c.id !== 'padrao' ? { doPlano: true } : {}), ...(c.pausada === true && c.id !== 'padrao' ? { pausada: true } : {}) };
  }
  function sanearLimiares(l) {
    const t = l && typeof l === 'object' ? l : {};
    const clamp = (v, d) => { const n = num(v); return n === null ? d : Math.max(50, Math.min(100, Math.round(n))); };
    return { sessao: clamp(t.sessao, LIMIARES_PADRAO.sessao), semanal: clamp(t.semanal, LIMIARES_PADRAO.semanal) };
  }
  function sanearUso(v) {
    const u = v && typeof v === 'object' ? v : {};
    const out = { estado: ESTADOS.includes(u.estado) ? u.estado : 'desconhecida' };
    const s = janela(u.sessao); if (s) out.sessao = s;
    const w = janela(u.semanal); if (w) out.semanal = w;
    if (typeof u.motivo === 'string' && u.motivo !== '') out.motivo = u.motivo.slice(0, 200);
    const ate = num(u.ate); if (ate !== null && ate > 0) out.ate = Math.floor(ate);
    const visto = num(u.vistoEm); if (visto !== null && visto > 0) out.vistoEm = Math.floor(visto);
    return out;
  }
  const salvarReg = () => { writeJson(REGISTRO, { versao: 1, limiares: reg.limiares, ultimoNumero: reg.ultimoNumero, contas: reg.contas.filter((c) => !c.global) }); carimbar(); };
  /**
   * Grava o uso por conta mesclando com o que está no disco (read-modify-write): outro processo pode ter marcado
   * outra conta nesse meio tempo, e sobrescrever o arquivo inteiro apagaria isso. O que está na memória vence para
   * as contas que ela conhece; contas que saíram do registro caem fora.
   */
  const salvarUso = () => {
    const disco = readJson(USO) || {};
    const fora = {};
    for (const [id, v] of Object.entries(disco)) if (ID_RE.test(id) && reg.contas.some((c) => c.id === id) && !(id in uso)) fora[id] = sanearUso(v);
    const junto = { ...fora, ...uso };
    writeJson(USO, junto);
    uso = junto; carimbar();
  };

  const conta = (id) => { carregar(); return reg.contas.find((c) => c.id === id) || null; };
  const configDir = (c) => (c && c.home ? c.home : null);

  /**
   * A pessoa escolheu a chave de API dela (módulo Claude Code)? Então quem responde é a conta padrão com a chave, sem
   * rodízio: nem o limite da assinatura a para, nem a falha da chave passa o turno para outra conta (ou o contrário),
   * para ninguém gastar sem saber. No Claude Code Global a conta é do admin, e a chave não vale.
   */
  function porChave() {
    if (lerGlobal() !== null) return false;
    const s = readJson(path.join(claudeHome, 'settings.json'));
    return !!s && typeof s.apiKeyHelper === 'string' && s.apiKeyHelper.includes(HELPER_DO_MODULO);
  }

  /** Logada: padrão → ~/.claude.json tem oauthAccount; isolada → <home>/.claude.json tem oauthAccount, ou há credencial (arquivo/Keychain). */
  function logada(c) {
    if (!c) return false;
    if (c.global) return lerGlobal() !== null;
    if (c.home === null) { const j = readJson(claudeJson); return !!(j && j.oauthAccount) || porChave(); }
    const j = readJson(path.join(c.home, '.claude.json'));
    if (j && j.oauthAccount) return true;
    if (existe(path.join(c.home, '.credentials.json'))) return true;
    try { return temCredencial(c.home); } catch (_) { return false; }
  }
  /** E-mail do login (oauthAccount.emailAddress) na pasta da conta; null sem login. */
  function emailDe(c) {
    if (c.global) return null; // a conta é do root: o e-mail dela não chega ao usuário
    const j = readJson(c.home === null ? claudeJson : path.join(c.home, '.claude.json'));
    const e = j && j.oauthAccount && typeof j.oauthAccount.emailAddress === 'string' ? j.oauthAccount.emailAddress : '';
    return /^[^@\s]+@[^@\s]+$/.test(e) ? e : null;
  }

  /** Variáveis de ambiente para o `claude` desta conta: a pasta isolada e nada de API key herdada. {} para a padrão. */
  function ambiente(c) {
    if (c && c.global) {
      // Modo assinatura (CLAUDE_CODE_OAUTH_TOKEN) com a chave do usuário: o CLI manda os rate_limit_event como em
      // qualquer conta, e o intermediário troca a chave pelo token do root. Sem CLAUDE_CONFIG_DIR: ~/.claude do usuário.
      const g = lerGlobal();
      if (g === null) return {};
      return { CLAUDE_CODE_OAUTH_TOKEN: g.chave, ANTHROPIC_BASE_URL: g.url, ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '' };
    }
    // Com a chave da pessoa, uma ANTHROPIC_API_KEY do ambiente passaria na frente dela.
    if (!c || c.home === null) return porChave() ? { ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '' } : {};
    return { CLAUDE_CONFIG_DIR: c.home, ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '', ANTHROPIC_BASE_URL: '' };
  }

  const menorReset = (u) => [u.sessao && u.sessao.resets, u.semanal && u.semanal.resets].filter((x) => typeof x === 'number' && x > 0).sort((a, b) => a - b)[0] ?? null;

  /** Estado efetivo agora: aplica a expiração de `esgotada` e deriva `aviso` dos limiares. */
  function usoEfetivo(id, t = agora()) {
    carregar();
    const u = uso[id] || { estado: 'desconhecida' };
    if (u.estado === 'esgotada' && typeof u.ate === 'number' && u.ate + 60 < t) {
      const { ate, motivo, ...resto } = u; return { ...resto, estado: 'desconhecida' };
    }
    const acima = (j, lim) => !!j && j.pct >= lim && (j.resets === null || j.resets === undefined || j.resets > t);
    if (u.estado === 'ok' || u.estado === 'desconhecida') {
      if (acima(u.sessao, reg.limiares.sessao) || acima(u.semanal, reg.limiares.semanal)) return { ...u, estado: 'aviso', ate: menorReset(u) };
    }
    return u;
  }

  /**
   * Relato de uso fresco (evento do stream ou API). Atualiza as janelas; o estado vira `ok`, salvo `esgotada` com
   * `ate` no futuro (o limite já foi visto; um relato atrasado de outra conversa não ressuscita a conta antes da
   * hora) e `bloqueada` por motivo que não é login (conta suspensa/cobrança).
   */
  function registrarUso(id, janelas) {
    carregar();
    if (!conta(id)) return null;
    if (id === 'padrao' && porChave()) return usoEfetivo(id); // o uso visto é o da chave, não o da assinatura
    const u = uso[id] || { estado: 'desconhecida' };
    const t = agora();
    const s = janela(janelas && janelas.sessao); if (s) u.sessao = s;
    const w = janela(janelas && janelas.semanal); if (w) u.semanal = w;
    u.vistoEm = t;
    const presa = (u.estado === 'esgotada' && typeof u.ate === 'number' && u.ate + 60 >= t) || (u.estado === 'bloqueada' && !/login/i.test(u.motivo || ''));
    if (!presa) { u.estado = 'ok'; delete u.ate; delete u.motivo; }
    uso[id] = u; salvarUso();
    return usoEfetivo(id);
  }

  /** Marca a conta fora de rotação: `esgotada` até `ate` (padrão +60 min) ou `bloqueada` (sem prazo). */
  function marcar(id, estado, motivo, ate) {
    carregar();
    if (!conta(id) || (estado !== 'esgotada' && estado !== 'bloqueada')) return null;
    // A recusa foi da chave de API: a conta da pessoa não tem nada com isso.
    if (id === 'padrao' && porChave()) { log(`chave de API: ${motivo}`); return usoEfetivo(id); }
    const u = uso[id] || {};
    u.estado = estado; u.motivo = String(motivo || '').slice(0, 200); u.vistoEm = agora();
    if (estado === 'esgotada') { const a = num(ate); u.ate = a !== null && a > agora() ? Math.floor(a) : agora() + ESGOTADA_PADRAO_S; } else delete u.ate;
    uso[id] = u; salvarUso();
    log(`conta ${id} ${estado}${u.ate ? ` até ${new Date(u.ate * 1000).toISOString()}` : ''}: ${u.motivo}`);
    return usoEfetivo(id);
  }
  /** "Usar agora": a pessoa sabe que a conta voltou (o limite visto era engano ou resetou antes). Só sai de `esgotada`. */
  function usarAgora(id) {
    carregar();
    const u = uso[id];
    if (!u || u.estado !== 'esgotada') return usoEfetivo(id);
    u.estado = 'desconhecida'; delete u.ate; delete u.motivo; salvarUso();
    return usoEfetivo(id);
  }
  function desbloquear(id) {
    carregar();
    const u = uso[id];
    if (!u || u.estado !== 'bloqueada') return usoEfetivo(id);
    u.estado = 'desconhecida'; delete u.motivo; salvarUso();
    return usoEfetivo(id);
  }

  /** Quanto da conta já foi (o maior entre sessão e semana, em %); -1 = ainda não se leu o uso dela. */
  function usado(c) {
    const t = agora();
    const pctDe = (j) => (!j ? -1 : j.resets !== null && j.resets !== undefined && j.resets <= t ? 0 : j.pct);
    const u = uso[c.id] || {};
    return Math.max(pctDe(u.sessao), pctDe(u.semanal));
  }
  /** Como a lista aparece na tela: a global primeiro, depois a ordem em que as contas foram criadas. */
  const naOrdem = (lista) => [...lista].sort((a, b) => (!!a.global !== !!b.global ? (a.global ? -1 : 1) : a.ordem - b.ordem || a.id.localeCompare(b.id)));
  /** Quem responde primeiro: a conta com mais folga de limite; a que ainda não tem leitura fica por último. */
  function ordenar(lista) {
    return [...lista].sort((a, b) => {
      // A fila tem duas fontes: o global do root primeiro, as contas próprias como reserva.
      if (!!a.global !== !!b.global) return a.global ? -1 : 1;
      const ua = usado(a); const ub = usado(b);
      if (ua !== ub) { if (ua < 0) return 1; if (ub < 0) return -1; return ua - ub; }
      return a.ordem - b.ordem || a.id.localeCompare(b.id);
    });
  }

  /** No rodízio: ligada pela pessoa e não pausada (`pausar`). */
  const responde = (c) => c.ativa && c.pausada !== true;
  /** A melhor conta disponível: ativa, sem pausa, logada, fora de `excluir`, `ok|desconhecida` primeiro; `aviso` só com permitirAviso. Nunca esgotada/bloqueada. */
  function escolher({ excluir = [], permitirAviso = false, preferir = null } = {}) {
    carregar();
    if (porChave()) return excluir.includes('padrao') ? null : conta('padrao');
    const candidatas = ordenar(reg.contas.filter((c) => responde(c) && !excluir.includes(c.id) && logada(c)));
    const est = (c) => usoEfetivo(c.id).estado;
    const boas = candidatas.filter((c) => est(c) === 'ok' || est(c) === 'desconhecida');
    if (boas.length === 0) return (permitirAviso ? candidatas.find((c) => est(c) === 'aviso') : undefined) || null;
    // `preferir`: a conta que vinha respondendo a quem pede. Fica enquanto a diferença para a melhor for pequena (MARGEM_FOLGA).
    const melhor = boas[0];
    const fica = typeof preferir === 'string' ? boas.find((c) => c.id === preferir) : undefined;
    if (fica && fica !== melhor && !!fica.global === !!melhor.global && usado(fica) >= 0 && usado(fica) - Math.max(usado(melhor), 0) < MARGEM_FOLGA) return fica;
    return melhor;
  }
  /** Menor `ate` entre as contas ativas e logadas esgotadas (epoch s); null se nenhuma volta sozinha. */
  function proximaDisponivelEm() {
    carregar();
    if (porChave()) return null;
    const ts = reg.contas.filter((c) => responde(c) && logada(c)).map((c) => usoEfetivo(c.id)).filter((u) => u.estado === 'esgotada' && typeof u.ate === 'number').map((u) => u.ate);
    return ts.length ? Math.min(...ts) : null;
  }

  /** Cria a pasta da conta com o histórico compartilhado (symlinks), settings copiados e .claude.json sem o login. */
  function provisionar(home) {
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    for (const d of DIRS_COMPARTILHADOS) {
      const alvo = path.join(claudeHome, d); const link = path.join(home, d);
      if (existe(link)) continue;
      if (DIRS_CRIAR.includes(d)) fs.mkdirSync(alvo, { recursive: true });
      if (!existe(alvo)) continue;
      try { fs.symlinkSync(alvo, link, 'dir'); } catch (e) { log(`conta: sem link ${d} (${e.message}); a conta fica com histórico próprio`); }
    }
    const settings = path.join(claudeHome, 'settings.json');
    if (existe(settings) && !existe(path.join(home, 'settings.json'))) { try { fs.copyFileSync(settings, path.join(home, 'settings.json')); } catch (_) { /* opcional */ } }
    const md = path.join(claudeHome, 'CLAUDE.md');
    if (existe(md) && !existe(path.join(home, 'CLAUDE.md'))) { try { fs.writeFileSync(path.join(home, 'CLAUDE.md'), `@${md}\n`, { mode: 0o600 }); } catch (_) { /* opcional */ } }
    const destino = path.join(home, '.claude.json');
    const atual = readJson(destino) || {};
    const padrao = readJson(claudeJson) || {};
    const mesclado = { ...padrao, ...atual, projects: { ...(padrao.projects && typeof padrao.projects === 'object' ? padrao.projects : {}), ...(atual.projects && typeof atual.projects === 'object' ? atual.projects : {}) }, hasCompletedOnboarding: true };
    if (!atual.oauthAccount) delete mesclado.oauthAccount;
    for (const k of ['userID', 'cachedGrowthBookFeatures', 'cachedStatsigGates', 's1mAccessCache', 'claudeCodeFirstTokenDate']) delete mesclado[k];
    try { writeJson(destino, mesclado); } catch (_) { try { writeJson(destino, { hasCompletedOnboarding: true }); } catch (_2) { /* sem .claude.json: o CLI cria */ } }
  }

  /** `extra`: no registro do root, de quem é a conta que um usuário entregou ao rodízio (`dono`) e qual conta do Claude é (`contaUuid`). `doPlano`: conta a mais, que só vale enquanto a pessoa tiver o plano (`pausar`). */
  function criar(rotulo, extra = {}) {
    carregar();
    if (reg.contas.length >= maxContas) throw new Error(`no máximo ${maxContas} contas por máquina`);
    const id = `c-${crypto.randomBytes(4).toString('hex')}`;
    const home = path.join(PASTA, id, 'home');
    provisionar(home);
    const ordem = reg.contas.filter((c) => c.id !== 'padrao').reduce((m, c) => Math.max(m, c.ordem), 0) + 1;
    const nome = String(rotulo || '').trim().slice(0, 60) || `Claude · conta ${ordem}`;
    const c = { id, rotulo: nome, home, ordem, ativa: true, criadaEm: agora(), email: null, numero: proximoNumero(new Set(reg.contas.map((o) => o.numero)), reg.ultimoNumero), ...(typeof extra.dono === 'string' && DONO_RE.test(extra.dono) ? { dono: extra.dono } : {}), ...(typeof extra.contaUuid === 'string' && UUID_RE.test(extra.contaUuid) ? { contaUuid: extra.contaUuid } : {}), ...(extra.doPlano === true ? { doPlano: true } : {}) };
    reg.ultimoNumero = Math.max(reg.ultimoNumero, c.numero);
    reg.contas.push(c); salvarReg();
    log(`conta ${id} criada (${nome}) em ${home}`);
    return c;
  }

  function atualizar(id, patch) {
    carregar();
    const c = conta(id);
    if (!c) return null;
    if (c.global) throw new Error('a conta global é gerida pelo admin');
    const p = patch && typeof patch === 'object' ? patch : {};
    if (typeof p.rotulo === 'string' && p.rotulo.trim() !== '') {
      const nome = p.rotulo.trim().slice(0, 60);
      if (reg.contas.some((o) => o.id !== id && o.rotulo.toLowerCase() === nome.toLowerCase())) throw new Error('já existe uma conta com esse nome');
      c.rotulo = nome;
    }
    if (typeof p.ativa === 'boolean') c.ativa = p.ativa;
    if (num(p.ordem) !== null && id !== 'padrao') c.ordem = Math.max(1, Math.round(num(p.ordem)));
    salvarReg();
    return c;
  }

  /**
   * As contas pausadas passam a ser as de `ids`; as outras voltam ao rodízio. Não toca no login nem no ligar e desligar
   * da pessoa. Quem decide quais é o app: no fim do plano, as que entraram por ele (`doPlano`); com o módulo Mais contas
   * do Claude desligado nesta máquina, todas as que não são a da pessoa. A do login da máquina nunca se pausa, e no
   * registro do root só as do plano.
   */
  function pausar(ids) {
    carregar();
    const quais = new Set(Array.isArray(ids) ? ids : []);
    let mudou = 0;
    for (const c of reg.contas) {
      if (c.id === 'padrao' || c.global || (atendeOutros && c.doPlano !== true) || (c.pausada === true) === quais.has(c.id)) continue;
      if (quais.has(c.id)) c.pausada = true; else delete c.pausada;
      mudou++;
    }
    if (mudou > 0) salvarReg();
    return mudou;
  }

  /** Remove a conta e a pasta dela. Desfaz os symlinks antes do rm: o histórico real (em ~/.claude) nunca é apagado. */
  function remover(id) {
    carregar();
    const c = conta(id);
    if (!c) return false;
    if (c.id === 'padrao') throw new Error('a conta padrão não pode ser removida');
    if (c.global) throw new Error('a conta global é gerida pelo admin');
    const home = path.resolve(c.home);
    const raiz = path.resolve(PASTA) + path.sep;
    if (!home.startsWith(raiz)) throw new Error(`pasta da conta fora de ${PASTA}; não removo`);
    if (existe(home)) {
      for (const nome of fs.readdirSync(home)) { const p = path.join(home, nome); if (fs.lstatSync(p).isSymbolicLink()) fs.unlinkSync(p); }
      for (const d of DIRS_COMPARTILHADOS) { const p = path.join(home, d); if (existe(p) && fs.lstatSync(p).isSymbolicLink()) throw new Error(`link ${d} ainda existe; não removo a pasta`); }
      fs.rmSync(path.dirname(home), { recursive: true, force: true });
    }
    reg.contas = reg.contas.filter((o) => o.id !== id); delete uso[id];
    salvarReg(); salvarUso();
    log(`conta ${id} removida`);
    return true;
  }

  /** Relê login e e-mail da conta (depois de um `claude auth login`); devolve a vista dela. */
  function conferir(id) {
    carregar();
    const c = conta(id);
    if (!c) return null;
    const email = emailDe(c);
    if (email !== c.email) { c.email = email; if (!c.global) salvarReg(); }
    if (logada(c)) desbloquear(id);
    return vista(c);
  }

  function limiares() { carregar(); return { ...reg.limiares }; }
  function definirLimiares(t) { carregar(); reg.limiares = sanearLimiares({ ...reg.limiares, ...(t && typeof t === 'object' ? t : {}) }); salvarReg(); return { ...reg.limiares }; }

  /** Como o app vê uma conta. */
  function vista(c) {
    const u = usoEfetivo(c.id);
    const lim = c.global ? limitesDoGlobal() : u;
    // O e-mail vem do login de verdade (o registro só guarda o visto na criação; a padrão nem isso): a tela mostra quem está logado.
    return { id: c.id, rotulo: c.rotulo, email: c.global ? null : emailDe(c) || c.email, ...(c.global ? { rodizio, regras: { ...regras } } : {}), ...(c.dono ? { dono: c.dono } : {}), ...(c.contaUuid ? { contaUuid: c.contaUuid } : {}), padrao: c.id === 'padrao', global: !!c.global, ...(c.numero !== undefined ? { numero: c.numero } : {}), home: c.home, ordem: c.ordem, ativa: c.ativa, ...(c.doPlano ? { doPlano: true } : {}), ...(c.pausada ? { pausada: true } : {}), logada: logada(c), uso: { sessao: lim.sessao || null, semanal: lim.semanal || null, estado: u.estado, motivo: u.motivo || null, ate: u.ate || null, vistoEm: lim.vistoEm || null } };
  }
  function listar() {
    carregar();
    const atual = escolher({ permitirAviso: true });
    // `pausaPeloModulo`: esta máquina sabe pausar qualquer conta a mais, e o app pode pedir o módulo nela.
    return { ...(atendeOutros ? {} : { pausaPeloModulo: true }), contas: naOrdem(reg.contas).map(vista), limiares: { ...reg.limiares }, atual: atual ? atual.id : null, proximaEm: atual ? null : proximaDisponivelEm() };
  }
  /** Resumo para o /status: a conta em uso e quantas há. */
  function resumo(idAtual) {
    carregar();
    const c = conta(idAtual) || escolher({ permitirAviso: true });
    const esgotadas = reg.contas.filter((o) => responde(o) && ['esgotada', 'bloqueada'].includes(usoEfetivo(o.id).estado)).length;
    return { atual: c ? c.id : null, rotulo: c ? c.rotulo : null, total: reg.contas.length, esgotadas, proximaEm: c ? null : proximaDisponivelEm() };
  }

  /** Anota uma troca de conta ({origem, de, para, motivo, resets}); `em` é agora. Só acrescenta; nunca falha quem chamou. */
  function registrarEvento(ev) {
    try {
      fs.mkdirSync(base, { recursive: true, mode: 0o700 });
      const linha = { em: agora(), origem: String(ev.origem || 'cli').slice(0, 20), de: ev.de ? String(ev.de).slice(0, 60) : null, para: ev.para ? String(ev.para).slice(0, 60) : null, motivo: String(ev.motivo || '').slice(0, 200), resets: num(ev.resets) };
      fs.appendFileSync(EVENTOS, `${JSON.stringify(linha)}\n`, { mode: 0o600 });
    } catch (_) { /* diário é cortesia */ }
  }
  /** Últimos `n` eventos (mais recente por último). */
  function eventos(n = 20) {
    try {
      const linhas = fs.readFileSync(EVENTOS, 'utf8').split('\n').filter((l) => l.trim() !== '');
      return linhas.slice(-n).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter((e) => e && typeof e === 'object');
    } catch (_) { return []; }
  }

  return { conta, configDir, porChave, logada, emailDe, ambiente, lerGlobal, atualizarRodizio, rodizioMudou, rodizio: () => rodizio, limitesDoGlobal, regrasDoRodizio: () => ({ ...regras }), entregar, tirarDoRodizio, conferirRodizio, usoEfetivo, registrarUso, marcar, usarAgora, desbloquear, escolher, proximaDisponivelEm, criar, atualizar, pausar, remover, conferir, limiares, definirLimiares, listar, vista, resumo, provisionar, registrarEvento, eventos, PASTA, REGISTRO, USO, EVENTOS, GLOBAL };
}

/**
 * A CLI recusou o login da conta (deslogada, token vencido que não renovou, OAuth inválido)? Vale para o texto da
 * resposta e para o stderr. O "Failed to authenticate: OAuth session expired and could not be refreshed" (10 nov 2026)
 * passava como cli_failed comum: a conta vencida seguia primeira da fila e o chat parava, com outra conta logada.
 */
function pareceDeslogado(texto) {
  const t = String(texto || '');
  return /^\s*not logged in/i.test(t) || /please run \/?login/i.test(t)
    || /authentication_failed|failed to authenticate|invalid.*(oauth|token)|login expired|oauth (session|token) (has )?expired|could not be refreshed/i.test(t);
}

/** Global sem login: de quanto em quanto o backend do usuário tenta o global de novo (o admin pode ter entrado). */
const GLOBAL_SEM_LOGIN_ESPERA_S = 10 * 60;
/**
 * O erro que a CLI devolveu é a recusa do Claude Code Global (claude-global.js)? O intermediário responde um 429 com
 * os cabeçalhos de limite, mas o Claude Code 2.1.312 não emite mais o rate_limit_event rejeitado para ele: mostra
 * "API Error: Server is temporarily limiting requests (not your usage limit) · <mensagem do intermediário>" e o turno
 * caía como cli_failed, direto no provedor de reserva, com a conta própria da pessoa logada e sem uso (1 dez 2026).
 * Reconhece pelo texto do intermediário: {tipo: 'sem_login' | 'limite' | 'sem_conta' | 'sem_modelo', resets (epoch s) | null}; null se não é dele.
 * O "até HH:MM" é a hora local desta máquina (o intermediário roda nela); já passada, é a de amanhã.
 */
function analisarErroGlobal(texto, agoraMs = Date.now()) {
  const t = String(texto || '');
  // Quem precisa de conta própria no rodízio e não tem (claude-global-contas.js, MSG_SEM_CONTA): não é limite nem login do root.
  if (/falta a sua conta do Claude no rodízio/i.test(t)) return { tipo: 'sem_conta', resets: null };
  // O modelo do topo pedido sem o adicional (claude-global-contas.js, MSG_SEM_MODELO): o turno refaz no modelo de baixo.
  if (/modelo mais avançado do Claude é um adicional/i.test(t)) return { tipo: 'sem_modelo', resets: null };
  if (/Claude Code Global está sem login/i.test(t)) return { tipo: 'sem_login', resets: Math.floor(agoraMs / 1000) + GLOBAL_SEM_LOGIN_ESPERA_S };
  const m = /Claude Code Global está no limite(?: até (\d{2}):(\d{2}))?/i.exec(t);
  if (m === null) return null;
  if (m[1] === undefined) return { tipo: 'limite', resets: null };
  const d = new Date(agoraMs); d.setHours(Number(m[1]), Number(m[2]), 59, 0);
  if (d.getTime() <= agoraMs) d.setDate(d.getDate() + 1);
  return { tipo: 'limite', resets: Math.floor(d.getTime() / 1000) };
}

module.exports = { abrir, lerRodizio, lerRegrasDoRodizio, limitesDeQuemRespondeu, ROTA_RODIZIO, ROTA_CONTAS, analisarRateLimit, analisarErroGlobal, pareceDeslogado, servicoKeychain, LIMIARES_PADRAO, MARGEM_FOLGA, MAX_NUMERO, DIRS_COMPARTILHADOS, ESGOTADA_PADRAO_S, GLOBAL_SEM_LOGIN_ESPERA_S };
