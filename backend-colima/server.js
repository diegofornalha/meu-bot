/**
 * server.js — backend OpenAI-compatível mínimo para o meu-bot, rodando na VM local do Colima.
 *
 * Sem dependências npm: só node:http. Cada turno spawna a CLI do Claude Code (login de assinatura,
 * sem API key) em modo -p com stream-json. Contrato igual ao backend da grokbot-1:
 *  - Authorization: Bearer $OPENAI_COMPAT_KEY (lido do .env ao lado deste arquivo).
 *  - GET /v1/models; POST /v1/chat/completions {model, messages, stream}.
 *  - stream=true sem cabeçalho → SSE legado (texto inteiro num chunk).
 *  - stream=true + X-Stream-Mode: live → SSE token a token, ": ping" a cada 15 s, finish_reason,
 *    usage e [DONE]; fechar a conexão aborta a CLI.
 *  - X-Conversation-Id + X-Conversation-Seen → retoma a sessão da CLI com --resume quando possível;
 *    resposta leva X-Session-Resumed: true|false.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { motorWhatsapp } = require('./motor-whatsapp');
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const sessions = require('./session-map');
const toolEvents = require('./tool-events');
const navegador = require('./navegador');
const gmailPonte = require('./gmail');
const ferramentasPonte = require('./ferramentas');
const pontes = require('./pontes');
const navWhatsapp = require('./navegador-whatsapp');
const NAVEGADOR_MCP = path.join(os.homedir(), '.local/share/meu-bot/navegador-mcp.mjs');
const GMAIL_MCP = path.join(os.homedir(), '.local/share/meu-bot/gmail-mcp.mjs');
// O conector das Ferramentas mora na pasta do backend (vai e se atualiza com ele; sem instalador próprio).
const FERRAMENTAS_MCP = path.join(__dirname, 'ferramentas-mcp.js');
/** Piso de passos por mensagem quando o Navegador está ligado, para o perfil que tem menos (o "whatsapp", com 30). */
const BROWSER_MAX_TURNS = 100;
const providers = require('./providers');
const nivel = require('./nivel-ferramentas');
const limiteTurno = require('./limite-turno');
const usoTurno = require('./uso-turno');
const semClaude = require('./sem-claude');
const modulos = require('./modulos');
const { readClaudeStatus, refreshRateLimits } = require('./account-status');
const contasClaude = require('./contas-claude');
const modeloClaude = require('./modelo-claude');
const licenca = require('./licenca');
const { createCrmApi } = require('./crm-api');
const saudeMaquina = require('./saude-maquina');
const cotaMod = require('./cota');
const { faxinar } = require('./faxina');
const suporteMensagens = require('./suporte-mensagens');
const { regrasDosAnexos } = require('./anexos');
const moduloEscrever = require('./modulo-escrever');
const moduloTarefa = require('./modulo-tarefa');
const lateral = require('./lateral');
const desenhos = require('./desenhos.js');
const esforcoClaude = require('./esforco-claude');
const perguntas = require('./perguntas');
const mcpsAgora = require('./mcps-agora');

const ROOT = __dirname;
const ENV = loadEnv(path.join(ROOT, '.env'));
const KEY = ENV.OPENAI_COMPAT_KEY || process.env.OPENAI_COMPAT_KEY || '';
/** Chave própria do agente do WhatsApp (CRM_AGENT_KEY): identifica quem chama; o CRM recusa exclusão vinda dela. */
const AGENT_KEY = ENV.CRM_AGENT_KEY || process.env.CRM_AGENT_KEY || '';
/** Chave dos módulos de produto (MODULOS_KEY): só abre /v1/meu-bot/avisar (modulos.js), /v1/meu-bot/escrever (modulo-escrever.js), /v1/meu-bot/tarefa (modulo-tarefa.js) e /v1/meu-bot/modulo-acesso. */
const MODULOS_KEY = ENV.MODULOS_KEY || process.env.MODULOS_KEY || '';
const HOST = ENV.HOST || '127.0.0.1';
const PORT = Number(ENV.PORT || 8080);
const CLAUDE_BIN = ENV.CLAUDE_BIN || path.join(os.homedir(), '.local', 'bin', 'claude');
/** Versão da CLI (para saber se aceita --system-prompt-snapshot off); lida uma vez, em segundo plano. */
let CLAUDE_VERSION = '';
try { require('node:child_process').execFile(CLAUDE_BIN, ['--version'], { timeout: 10000 }, (e, out) => { if (!e) CLAUDE_VERSION = String(out).trim(); }); } catch (_) { /* fica vazio: sem a flag */ }
/** O nível que o app pediu, só nos turnos que são da pessoa: o WhatsApp e os textos dos módulos seguem o da conta. */
const esforcoDoTurno = (profile, req) => (esforcoClaude.cliTemEsforco(CLAUDE_VERSION) && !profile.nivel && !profile.semFerramentas ? esforcoClaude.lerPedido(req.headers['x-meu-bot-claude-effort']) : null);
/** Perguntas com opções (perguntas.js): as que esperam a pessoa agora, de todos os turnos em andamento. */
const perguntasEsperando = perguntas.criarEspera();
/** A CLI recusou as opções de duas vias: até o backend reiniciar, todo turno volta a ir em uma via. */
let perguntasQuebradas = false;
/**
 * O turno roda em duas vias (o agente pode perguntar com opções)? O app pediu no cabeçalho (ele sabe desenhar o cartão
 * e já conferiu o direito da conta), é uma conversa ao vivo do agente ou do Planejar, a CLI aceita o modo e o módulo
 * Sugestões está ligado nesta máquina. Qualquer outro turno segue em uma via, como sempre.
 */
const perguntasNoTurno = (name, live, req) => !perguntasQuebradas && perguntas.pedido({ nome: name, live, cabecalho: req.headers['x-meu-bot-perguntas'], versao: CLAUDE_VERSION }) && modulos.perguntasLigadas(name, perguntas.PRODUTO);
const WORKSPACE = ENV.WORKSPACE || path.join(os.homedir(), 'chat-workspace');
/** Limites de um turno da CLI: silêncio (TURN_IDLE_MS, 15 min) e total (TURN_TIMEOUT_MS, 2 h). Veja limite-turno.js. */
const LIMITES_TURNO = limiteTurno.limitesDoTurno(ENV);

const AGENT_WORKSPACE = ENV.AGENT_WORKSPACE || path.join(os.homedir(), 'agent-workspace');
/** Fotos da pasta de trabalho antes e depois de cada resposta (desfazer.js). */
const arquivos = require('./desfazer').criar({ raiz: AGENT_WORKSPACE, casa: path.join(os.homedir(), '.local', 'share', 'meu-bot-desfazer'), log: (l) => log(l) });
/**
 * Diário das conversas que não passam pelo Claude Code (outro provedor, Hermes): sem ele, elas só existiriam no app. Uma
 * conversa por arquivo, uma linha JSON por mensagem ({at, role, model, provider, text}). O meu-bot-admin lista e lê;
 * "Copiar ID" aponta para cá; "Excluir" no app apaga (rota DELETE abaixo).
 */
const APP_CONVERSAS = path.join(os.homedir(), '.local', 'share', 'meu-bot', 'conversas');
/**
 * Segurança: quais Macs já usaram o meu-bot desta máquina (maquinas.json) e como avisar quando aparece um novo
 * (alertas.json: WhatsApp da própria pessoa; o e-mail saiu em 30 out). Como o aviso de "login numa máquina nova"
 * do Rambox. O app se apresenta em POST /v1/meu-bot/hello a cada abertura; o primeiro Mac de todos não avisa
 * (é a instalação), os seguintes avisam e ficam no registro de auditoria da máquina (auditoria.py).
 */
const MEU_BOT_DIR = path.join(os.homedir(), '.local', 'share', 'meu-bot');
const MACHINES_FILE = path.join(MEU_BOT_DIR, 'maquinas.json');
const ALERTS_FILE = path.join(MEU_BOT_DIR, 'alertas.json');
/**
 * Histórico de aberturas (uma linha JSON por hello): quando, qual app (meu-bot = produção, meu-bot-staging…), a
 * versão e o Mac. O maquinas.json guarda só a última versão por app; o admin lê este arquivo para ver o uso ao longo
 * do tempo. Fica nas últimas ABERTURAS_MAX linhas.
 */
const ABERTURAS_FILE = path.join(MEU_BOT_DIR, 'aberturas.jsonl');
const ABERTURAS_MAX = 300;
function anotarAbertura(m) {
  try {
    const linha = JSON.stringify({ em: new Date().toISOString(), id: m.id, mac: m.name, user: m.user, produto: typeof m.produto === 'string' && m.produto !== '' ? m.produto : 'meu-bot', versao: m.app, ...(typeof m.conta === 'string' ? { conta: m.conta } : {}) });
    fs.mkdirSync(MEU_BOT_DIR, { recursive: true });
    fs.appendFileSync(ABERTURAS_FILE, `${linha}\n`, { mode: 0o600 });
    const todas = fs.readFileSync(ABERTURAS_FILE, 'utf8').split('\n').filter(Boolean);
    if (todas.length > ABERTURAS_MAX + 100) fs.writeFileSync(ABERTURAS_FILE, `${todas.slice(-ABERTURAS_MAX).join('\n')}\n`, { mode: 0o600 });
  } catch (e) { log(`aberturas: não anotei (${e.message})`); }
}
/** Licença da conta (plano, status, validade, limite de devices): o admin é dono e grava por SSH; o app só lê. */
const LICENSE_FILE = path.join(MEU_BOT_DIR, 'licenca.json');
/** A licença da conta da pessoa para esta máquina, assinada pela API (o app grava; `licenca.js` confere). */
const LICENSE_CONTA_FILE = path.join(MEU_BOT_DIR, 'licenca-conta.json');
/** O id desta máquina ({id: uuid}), que o app cria ao aplicar a licença da conta; a licença assinada é presa a ele. */
const MAQUINA_FILE = path.join(MEU_BOT_DIR, 'maquina.json');
/** Espelho da licença em vigor para quem lê arquivo cru (o job do CRM); só existe quando a licença da conta vale. */
const LICENSE_VIGOR_FILE = path.join(MEU_BOT_DIR, 'licenca-vigor.json');
/**
 * Versão mínima do meu-bot que este backend atende (vai na resposta do hello e no /health): abaixo dela o app
 * mostra "Atualização necessária" e só volta ao normal depois de reiniciar na versão nova. A constante acompanha
 * o backend (sobe quando uma rota muda de forma); o admin força uma mínima maior gravando por SSH
 * ~/.local/share/meu-bot/app-minima.json com {"versao": "x.y.z"}.
 */
const APP_MINIMA = '0.3.0';
const APP_MINIMA_FILE = path.join(MEU_BOT_DIR, 'app-minima.json');
const VERSAO_RE = /^\d+(\.\d+){1,3}(-[0-9A-Za-z.-]+)?$/;
function appMinima() {
  const v = readJson(APP_MINIMA_FILE, {}).versao;
  return typeof v === 'string' && VERSAO_RE.test(v) ? v : APP_MINIMA;
}
/** CRM próprio: rotas /v1/crm/* sobre ~/.local/share/meu-bot/crm/db (crm-api.js); exige o Pro ou o adicional CRM (licenca.crmOk). */
const CRM_CONFIG = path.join(MEU_BOT_DIR, 'crm.json');
const CRM_DB = process.env.MEU_BOT_CRM_DB || path.join(MEU_BOT_DIR, 'crm', 'db');
const readJson = (f, fallback) => { try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return v && typeof v === 'object' ? v : fallback; } catch (_) { return fallback; } };
function writeJson(f, v) { fs.mkdirSync(MEU_BOT_DIR, { recursive: true, mode: 0o700 }); const tmp = `${f}.tmp`; fs.writeFileSync(tmp, JSON.stringify(v, null, 1), { mode: 0o600 }); fs.renameSync(tmp, f); }
const alertPrefs = () => { const a = readJson(ALERTS_FILE, {}); return { whatsapp: a.whatsapp !== false }; };
/**
 * Registro de auditoria da máquina (quem: "sistema"): o auditoria.py ao lado é o dono do formato e da corrente. Na
 * subida, uma cópia vai para ~/.local/share/meu-bot/auditoria.py, que os plugins do OpenClaw usam (pausa automática).
 */
const AUDITORIA_PY = path.join(__dirname, 'auditoria.py');
try { fs.mkdirSync(MEU_BOT_DIR, { recursive: true, mode: 0o700 }); fs.copyFileSync(AUDITORIA_PY, path.join(MEU_BOT_DIR, 'auditoria.py')); } catch (_) { /* sem o arquivo (backend antigo): sem registro */ }
function auditar(acao, alvo) {
  const b64 = Buffer.from(JSON.stringify({ quem: { tipo: 'sistema', nome: 'backend' }, app: 'backend', acao, alvo: String(alvo ?? '').slice(0, 120) }), 'utf8').toString('base64url');
  require('node:child_process').execFile('python3', [AUDITORIA_PY, 'gravar', b64], { timeout: 15_000 }, (err) => { if (err) log(`auditoria: não gravou ${acao}: ${err.message}`); });
}
/** Número do próprio WhatsApp (creds do OpenClaw); null sem pareamento. */
function selfWhatsappNumber() {
  try { const c = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.openclaw', 'credentials', 'whatsapp', 'default', 'creds.json'), 'utf8')); const m = /^(\d{8,15})[:@]/.exec((c.me && c.me.id) || ''); return m ? m[1] : null; } catch (_) { return null; }
}
/** Aviso ao próprio dono (Mac novo, vigia): pelo gateway da máquina, OpenClaw ou Hermes (sendWhatsapp). */
const sendWhatsappSelf = (text) => sendWhatsapp({ texto: text });
/**
 * WhatsApp pelo motor da máquina, pela mesma regra do app (motor-whatsapp.js: a escolha em whatsapp-agente; sem ela, o
 * Hermes com WhatsApp configurado, senão o binário que existir). `para` = número E.164 sem o "+" (padrão: o próprio
 * dono); `midia` = caminho de arquivo na máquina. OpenClaw: `openclaw message send` (--media). Hermes:
 * `hermes send --to whatsapp[:<número>]` (MEDIA:<caminho>). PicoClaw ainda não envia por aqui.
 */
const PATH_MOTORES = `${os.homedir()}/.openclaw/bin:${os.homedir()}/.local/bin:${process.env.PATH || ''}`;
const usaHermes = () => motorWhatsapp({ PATH: PATH_MOTORES }).motor === 'hermes';
function sendWhatsapp({ texto, para, midia }) {
  const env = { ...process.env, PATH: PATH_MOTORES };
  const hermes = usaHermes();
  const num = para || (hermes ? null : selfWhatsappNumber());
  if (!hermes && !num) return Promise.resolve(false);
  const [cmd, args] = hermes
    ? ['hermes', ['send', '--to', num ? `whatsapp:${num}` : 'whatsapp', '-q', midia ? `${texto}\nMEDIA:${midia}` : texto]]
    : ['openclaw', ['message', 'send', '--channel', 'whatsapp', '--target', `+${num}`, '-m', texto, ...(midia ? ['--media', midia] : [])]];
  return new Promise((resolve) => {
    execFile(cmd, args, { env, timeout: 120000 }, (err, _out, stderr) => {
      if (err) log(`WhatsApp (${cmd}) falhou: ${(stderr || err.message).toString().trim().split('\n').pop()}`);
      resolve(!err);
    });
  });
}
/** IPs com sessão SSH aberta agora (quem está entrando nesta máquina), melhor esforço. */
function sshPeers() {
  try { return [...new Set(require('child_process').execSync("ss -Htn state established '( sport = :22 )' 2>/dev/null | awk '{print $NF}' | sed 's/:[0-9]*$//'", { encoding: 'utf8', timeout: 3000 }).split('\n').map((s) => s.trim()).filter(Boolean))]; } catch (_) { return []; }
}
/** A licença que o admin gravou, criando o arquivo com os defaults (e carimbando "membro desde") na 1ª vez. */
function licencaDoAdmin() {
  const raw = readJson(LICENSE_FILE, null);
  if (raw === null) { const lic = licenca.defaultLicense(); writeJson(LICENSE_FILE, lic); return lic; }
  const lic = licenca.parseLicense(raw);
  if (licenca.legadoCrmContratado(raw)) migrarLicencaLegada(raw, lic);
  return lic;
}
/**
 * A licença em vigor com a origem: a do admin somada à da conta da pessoa, se o `licenca-conta.json` confere
 * (assinatura da API, prazo e o id desta máquina, `maquina.json`). Todo gate do backend passa por aqui.
 */
function licencaComOrigem() {
  const maq = readJson(MAQUINA_FILE, null);
  const r = licenca.licencaEmVigor(licencaDoAdmin(), readJson(LICENSE_CONTA_FILE, null), maq !== null && typeof maq.id === 'string' ? maq.id : null);
  espelharVigor(r);
  return r;
}
let vigorGravado = null;
/** Último erro ao gravar o espelho: avisa uma vez por erro, não a cada gate (disco cheio encheria o log). */
let ultimoErroVigor = null;
/**
 * O job do CRM (um plugin do OpenClaw, longe deste processo) e o motor do CRM leem a licença de um arquivo cru. Quando
 * a licença da conta vale (o Pro, ou só os add-ons dela, como o CRM avulso), o backend deixa a licença em vigor em
 * `licenca-vigor.json` para eles; com a validade cortada no prazo da emissão, para o espelho não valer mais que a
 * licença assinada. Só do admin: o espelho sai.
 */
function espelharVigor(r) {
  try {
    if (r.exp === null) { if (vigorGravado !== '') { fs.rmSync(LICENSE_VIGOR_FILE, { force: true }); vigorGravado = ''; } return; }
    const ate = r.license.expiresAt === null || Date.parse(r.exp) < Date.parse(r.license.expiresAt) ? r.exp : r.license.expiresAt;
    const txt = JSON.stringify({ ...r.license, expiresAt: ate });
    if (txt === vigorGravado) return;
    writeJson(LICENSE_VIGOR_FILE, JSON.parse(txt)); vigorGravado = txt;
    ultimoErroVigor = null;
  } catch (e) { if (ultimoErroVigor !== e.message) { ultimoErroVigor = e.message; log(`licença: não gravei o espelho em vigor (${e.message}); o job do CRM segue lendo só a licença do admin`); } }
}
/** A licença em vigor nesta máquina (a do admin somada à da conta). */
function ensureLicense() { return licencaComOrigem().license; }
/**
 * Uma vez por máquina: a licença de antes de 22 out (plano personalizado ou add-on meu-bot-crm) é regravada já no
 * formato novo (personalizado → Pro + Finance; meu-bot-crm sai, o CRM vem do Pro). Quem tinha o CRM contratado seguia
 * no CRM próprio mesmo com a chave do Streak; sem motor gravado, ele é fixado no próprio para nada mudar em silêncio.
 */
function migrarLicencaLegada(raw, lic) {
  try {
    const crm = readJson(CRM_CONFIG, null);
    if (raw.status !== 'expired' && crm !== null && crm.motor !== 'proprio' && crm.motor !== 'streak') writeJson(CRM_CONFIG, { ...crm, motor: 'proprio' });
    writeJson(LICENSE_FILE, { ...lic, updatedAt: new Date().toISOString(), updatedBy: 'system' });
    log(`licença migrada: plano ${raw.plan} → ${lic.plan}; add-ons ${JSON.stringify(lic.produtos)}`);
  } catch (e) { log(`licença: migração falhou (${e.message}); segue lendo o formato antigo`); }
}
/** Licença + devices (ativos/pendentes) da conta, como o app e o admin veem. */
function licenseView() {
  const { license, origem } = licencaComOrigem();
  const all = readJson(MACHINES_FILE, {}) || {};
  const devices = Object.entries(all).map(([id, v]) => ({
    id, name: v.name, user: v.user, platform: v.platform, app: v.app, apps: v.apps && typeof v.apps === 'object' ? v.apps : {},
    firstSeen: v.firstSeen, lastSeen: v.lastSeen,
    status: licenca.deviceStatus(v), requestedAt: typeof v.requestedAt === 'string' ? v.requestedAt : null,
  })).sort((a, b) => (Date.parse(b.lastSeen) || 0) - (Date.parse(a.lastSeen) || 0));
  const activeCount = devices.filter((d) => d.status === 'active').length;
  const pendingCount = devices.filter((d) => d.status === 'pending').length;
  // `origem`: 'conta' quando o plano vem da licença da conta da pessoa; 'admin' quando é o que o admin gravou.
  return { license, devices, activeCount, pendingCount, deviceLimit: license.deviceLimit, origem };
}
let crmApiInst = null;
/** Instância única da API do CRM (abre o db na 1ª chamada; sem CRM instalado só cria a pasta vazia). */
/**
 * Texto gerado pelo mesmo motor do chat, chamando este próprio servidor: segue a escolha de conta, o modelo e o limite
 * de sempre. O erro leva o `code` do motor. Sem `convId`, nada liga este pedido a outro.
 */
function pedirTexto({ model, messages, convId = null, sinal, minutos = 3 }) {
  const body = JSON.stringify({ model, messages, stream: false });
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/v1/chat/completions', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), Authorization: `Bearer ${KEY}`, ...(convId === null ? {} : { 'X-Conversation-Id': convId }) }, timeout: minutos * 60_000, ...(sinal ? { signal: sinal } : {}) }, (res) => {
      let t = ''; res.setEncoding('utf8'); res.on('data', (c) => { t += c; }); res.on('error', reject);
      res.on('end', () => { try { const j = JSON.parse(t); if (res.statusCode !== 200) reject(Object.assign(new Error(j.error?.message ?? `motor respondeu ${res.statusCode}`), { code: j.error?.code })); else resolve(String(j.choices?.[0]?.message?.content ?? '')); } catch (e) { reject(new Error(`resposta inválida do motor: ${e.message}`)); } });
    });
    req.on('timeout', () => req.destroy(new Error(`o motor não respondeu em ${minutos} min`)));
    req.on('error', reject); req.write(body); req.end();
  });
}
/** O resumo da caixa no CRM (perfil "claudecode": só texto, sem ferramentas). Conversa nova a cada pedido. */
const iaTexto = (prompt, convId) => pedirTexto({ model: 'claudecode', messages: [{ role: 'user', content: prompt }], convId });
/** POST /v1/meu-bot/escrever: o texto que um módulo pede ao Claude desta máquina (modulo-escrever.js). */
const escreverParaModulo = moduloEscrever.criar({ gerar: (messages, sinal) => pedirTexto({ model: 'escritor', messages, sinal, minutos: 5 }), sortear: () => crypto.randomBytes(6).toString('hex'), log });
/** POST /v1/meu-bot/tarefa: a tarefa que um módulo do Pro pede ao agente, na hora marcada (modulo-tarefa.js). */
const tarefaDeModulo = moduloTarefa.criar({
  // Só a Agenda pede tarefas: outro módulo do Pro (o MCP) não ganha um turno com os poderes do agente.
  liberado: (produto) => produto === MODELS.tarefa.semModulo && licenca.moduloOk(ensureLicense(), produto),
  // O prazo é o do turno (limite-turno.js), com folga: quem encerra e explica é ele.
  gerar: (messages, sinal) => pedirTexto({ model: 'tarefa', messages, sinal, minutos: Math.ceil(LIMITES_TURNO.totalMs / 60_000) + 2 }), log,
});
async function rotaEscrever(req, res, atender = escreverParaModulo) {
  // O módulo desistiu (a pessoa clicou em Parar): o turno do Claude para junto.
  const abort = new AbortController(); res.on('close', () => { if (!res.writableFinished) abort.abort(); });
  try { return json(res, 200, await atender(await readBody(req, moduloEscrever.MAX_CORPO), abort.signal)); }
  catch (e) { if (!abort.signal.aborted) json(res, e.status || 503, { error: { message: e.message, type: e.status && e.status < 500 ? 'invalid_request_error' : 'server_error', code: e.code || 'cli_failed' } }); }
}
// ---- WhatsApp em silêncio quando o Claude está fora (sem-claude.js) ----
const FUSO_MAQUINA = (() => { try { return fs.readFileSync(path.join(os.homedir(), '.local', 'share', 'meu-bot', 'fuso'), 'utf8').trim() || undefined; } catch (_) { return undefined; } })();
/**
 * Tenta o Claude sozinha (perfil só texto), para nenhuma mensagem de cliente servir de teste. Cada tentativa é uma
 * conversa nova, com id próprio (sem id o cabeçalho X-Conversation-Id sai indefinido e o pedido nem parte).
 */
const sondaSemClaude = semClaude.criarSonda({
  tentar: () => iaTexto('Responda apenas: ok', `sonda-sem-claude-${Date.now()}`),
  aoVoltar: () => semClaudeVoltou(),
  aoFalhar: (e) => { semClaude.marcar(e && e.message); },
});
/** Nenhum provedor respondeu ao WhatsApp: grava (ou renova) a marca, avisa o dono na primeira vez e liga a sonda. */
function semClaudeCaiu(motivo) {
  try {
    const m = semClaude.marcar(motivo);
    if (m.novo) {
      log(`sem Claude: marca gravada (${motivo}); o WhatsApp fica em silêncio até a sonda ver o Claude de volta`);
      void sendWhatsappSelf(semClaude.avisoCaiu({ desde: m.desde, motivo: String(motivo || '').slice(0, 120) }, FUSO_MAQUINA));
    }
    sondaSemClaude.ligar();
  } catch (e) { log(`sem Claude: não gravei a marca (${e.message})`); }
}
/** O Claude respondeu: tira a marca, para a sonda e avisa o dono com quantas mensagens ficaram guardadas. */
function semClaudeVoltou() {
  try {
    sondaSemClaude.parar();
    const m = semClaude.limpar();
    if (!m) return;
    const n = semClaude.guardadasDesde(m.desde);
    log(`sem Claude: voltou (fora desde ${m.desde}; ${n} mensagem(ns) guardada(s))`);
    void sendWhatsappSelf(semClaude.avisoVoltou(m, n, Date.now(), FUSO_MAQUINA));
  } catch (e) { log(`sem Claude: não tirei a marca (${e.message})`); }
}
function crmApi() {
  if (crmApiInst === null) {
    crmApiInst = createCrmApi({ dir: CRM_DB, configFile: CRM_CONFIG, licenseOk: () => licenca.crmOk(ensureLicense()), readJson, writeJson, json, readBody, log, iaTexto, semearIndicacao: true });
  }
  return crmApiInst;
}
async function announceMachine(m) {
  const machines = readJson(MACHINES_FILE, null);
  const first = machines === null; // primeiro Mac de todos: a própria instalação, sem aviso
  const all = machines || {};
  const now = new Date().toISOString();
  const known = all[m.id];
  const license = ensureLicense();
  // Novo, ou pendente, entra ativo se cabe no limite, senão "pending" (mão levantada); ativo continua enquanto está
  // entre os mais antigos que cabem (o limite caiu: um device extra venceu).
  const status = licenca.admitDevice(license, all, m.id);
  // O Mac que esperava vaga entrou sozinho (o limite subiu): fica no log, já que não passa pela mão do admin.
  if (known && licenca.deviceStatus(known) === 'active' && status === 'pending') log(`device ${m.id} (${m.name}) voltou a esperar vaga: o limite caiu para ${license.deviceLimit} e ele é dos mais novos`);
  if (known && licenca.deviceStatus(known) === 'pending' && status === 'active') log(`device ${m.id} (${m.name}) liberado sozinho: passou a caber no limite de ${license.deviceLimit}`);
  const prev = known || {};
  all[m.id] = {
    name: m.name, user: m.user, platform: m.platform, app: m.app,
    // Um Mac pode ter o meu-bot e o meu-bot-crm: cada app que se apresenta fica em apps[produto].
    apps: licenca.mergeApps(prev.apps, m.produto, m.app),
    firstSeen: known ? known.firstSeen : now, lastSeen: now, ips: sshPeers().slice(0, 5),
    status,
    ...(status === 'pending' ? { requestedAt: prev.requestedAt || now } : {}),
  };
  writeJson(MACHINES_FILE, all);
  if (known || first) return { fresh: false, status, deviceLimit: license.deviceLimit };
  const when = new Date().toLocaleString('pt-BR', { timeZone: process.env.TZ || 'America/Sao_Paulo' });
  const ips = all[m.id].ips.length ? ` · IP ${all[m.id].ips.join(', ')}` : '';
  const extra = status === 'pending'
    ? `\n\nEste device passou do limite do seu plano (${license.deviceLimit}). O pedido foi enviado ao admin para liberar um device a mais.`
    : '';
  const produto = typeof m.produto === 'string' && m.produto !== '' ? m.produto : 'meu-bot';
  const text = `${produto}: um Mac novo acabou de usar a sua máquina.\n\nNome: ${m.name} (${m.user})\nSistema: ${m.platform}\n${produto} ${m.app}${ips}\nQuando: ${when}${extra}\n\nSe não foi você, abra o meu-bot em Configurações › Suporte e peça ajuda ao admin.`;
  auditar(status === 'pending' ? 'device.pedido' : 'device.novo', `${m.name} (${m.user}, ${m.platform})`);
  const ok = alertPrefs().whatsapp ? await sendWhatsappSelf(text) : null;
  log(`máquina nova ${m.name} (${m.id}) status=${status}: whatsapp=${ok}`);
  return { fresh: true, status, deviceLimit: license.deviceLimit };
}
const MACHINE_FIELD_RE = /^[\p{L}\p{N} ._()-]{1,60}$/u;
const appConvFile = (convId) => path.join(APP_CONVERSAS, `${convId}.jsonl`);
function appendAppTranscript(convId, messages, model, provider, text) {
  try {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const at = new Date().toISOString();
    const lines = [];
    if (lastUser) lines.push(JSON.stringify({ at, role: 'user', model, provider, text: messageText(lastUser) }));
    lines.push(JSON.stringify({ at, role: 'assistant', model, provider, text }));
    fs.mkdirSync(APP_CONVERSAS, { recursive: true, mode: 0o700 });
    const f = appConvFile(convId);
    const fresh = !fs.existsSync(f);
    fs.appendFileSync(f, `${lines.join('\n')}\n`, { mode: 0o600 });
    if (fresh) fs.chmodSync(f, 0o600);
  } catch (e) { log(`diário ${convId}: não gravei (${e.message})`); }
}
const MODELS = {
  claudecode: { maxTurns: 8, cwd: WORKSPACE, bypass: false, description: 'chat puro via Claude Code (assinatura)' },
  // 250 passos: cada chamada de ferramenta é um passo, e o agente também dirige o navegador pelo MCP de controle do app,
  // que não liga o BROWSER_MAX_TURNS. Com 30, uma leva de 9 Shorts (uns 10 passos cada) parou três vezes, uma delas
  // logo depois do clique em "Programar" (13 dez 2026). O que segura um turno sem fim é o limite-turno.js.
  agente: { maxTurns: 250, cwd: AGENT_WORKSPACE, bypass: true, description: 'agente com ferramentas, sem pedir permissão (--dangerously-skip-permissions), cwd ~/agent-workspace' },
  // Planejar: o agente estuda e propõe, sem mexer em nada. A trava é a lista de ferramentas (só as que leem existem no
  // turno), e não o `--permission-mode plan` da CLI, que ainda deixa o Bash gravar (prova de 28 dez 2026). `sessao`: usa
  // a mesma sessão do agente, que ao executar o plano continua de onde o estudo parou.
  planejar: { maxTurns: 80, cwd: AGENT_WORKSPACE, bypass: false, soLeitura: true, sessao: 'agente', description: 'estuda e propõe um plano, só com ferramentas de leitura; a conversa segue no agente' },
  // Pergunta ao lado de uma conversa (lateral.js): lê, não age, e trabalha numa cópia da sessão dela.
  lateral: { maxTurns: 30, cwd: AGENT_WORKSPACE, bypass: false, soLeitura: true, oculto: true, lateral: true, regra: lateral.REGRA, description: 'pergunta ao lado de uma conversa, só com ferramentas de leitura' },
  // Só para /v1/meu-bot/tarefa (modulo-tarefa.js): o agente sem ninguém olhando. Os módulos são os do agente, menos o que
  // pede as tarefas (`semModulo`): uma tarefa não agenda outras.
  tarefa: { maxTurns: 250, cwd: AGENT_WORKSPACE, bypass: true, oculto: true, modulosDe: 'agente', semModulo: 'meu-bot-agenda', regra: moduloTarefa.REGRA, description: 'tarefa agendada: o agente, sem ninguém na conversa' },
  // O WhatsApp do Hermes chama este: o agente, com as ferramentas do nível do tutorial 7 (nivel-ferramentas.js).
  whatsapp: { maxTurns: 30, cwd: AGENT_WORKSPACE, bypass: true, nivel: true, description: 'agente do WhatsApp (Hermes): como o agente, com as ferramentas do nível de liberdade do tutorial 7' },
  // Só para /v1/meu-bot/escrever (modulo-escrever.js). Nenhuma ferramenta existe no turno, nem as que só leem arquivo: o
  // material vem de fora (a fala de um vídeo, por exemplo). `oculto`: não aparece na lista de modelos do app.
  escritor: { maxTurns: 1, cwd: WORKSPACE, bypass: false, semFerramentas: true, oculto: true, description: 'texto para os módulos, sem ferramentas' },
};

const CONV_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;

/**
 * providers.json: a ordem de fallback e os provedores OpenAI-compatíveis da máquina, mais os que os módulos ligados
 * e liberados pela licença trazem (modulos.provedores). Os dos módulos são relidos a cada uso: ligar ou desligar um módulo vale na hora, sem reiniciar
 * o backend e cortar quem está respondendo. O providers.json só é relido junto com eles ou na subida.
 */
const provedoresDeModulos = () => { try { const lic = licenseView().license; return modulos.provedores((produto) => licenca.moduloOk(lic, produto)); } catch (e) { log(`provedores de módulos: ${e.message}`); return []; } };
let provedoresLidos = { marca: null, lista: [] };
function provedoresAgora() {
  const extras = provedoresDeModulos(), marca = JSON.stringify(extras);
  if (marca !== provedoresLidos.marca) provedoresLidos = { marca, lista: providers.load(path.join(ROOT, 'providers.json'), { ...process.env, ...ENV }, log, extras) };
  return provedoresLidos.lista;
}
const listedModels = () => [
  ...Object.entries(MODELS).filter(([, p]) => !p.oculto).map(([id, p]) => ({ id, object: 'model', created: 0, owned_by: 'meu-bot', description: p.description })),
  ...providers.openaiModels(provedoresAgora()).map((p) => ({ id: p.name, object: 'model', created: 0, owned_by: p.base_url, description: p.description })),
];

function loadEnv(file) {
  const out = {};
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!m || line.trim().startsWith('#')) continue;
      out[m[1]] = m[2].replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
    }
  } catch (_) { /* sem .env: só variáveis de ambiente */ }
  return out;
}

function log(...a) { console.log(new Date().toISOString(), '[backend]', ...a); }
let lastLimitsWhy = null;
/** Conta do Claude que respondeu por último (id); é a que o /status descreve. */
let ultimaConta = 'padrao';
/**
 * Algum turno já respondeu desde que o backend subiu? Antes disso o /status descreve a conta que responderia agora
 * (a mesma escolha do turno), não a padrão: no Claude Code Compartilhado é a conta global, e é dela que saem o modelo
 * em uso e o cadeado do modelo mais avançado que o botão do app mostra logo ao abrir.
 */
let algumaRespondeu = false;
/** O que a pessoa lê quando precisa de uma conta própria no rodízio do Compartilhado e não tem (erro `conta_exigida`). */
const MSG_CONTA_EXIGIDA = 'falta a sua conta do Claude no rodízio: entre com ela para usar o Claude Code Compartilhado';
/**
 * Renova o cache de limites da conta pela API de uso (quando está velho) e passa o resultado ao registro de contas.
 * Devolve o motivo de refreshRateLimits. O `claude -p` não roda a status line; é daqui (e dos rate_limit_event do
 * stream) que o uso de cada conta vem.
 */
async function atualizarUsoPelaApi(c, maxAgeS) {
  // Global: o token é do root e nunca chega aqui; o uso vem do intermediário, na lista do rodízio (limitesDoGlobal).
  if (c && c.global) return 'global';
  // Chave de API da pessoa: o uso é cobrado na conta dela na Anthropic, sem as janelas da assinatura.
  if (contas.porChave()) return 'chave';
  const configDir = contas.configDir(c);
  const why = await refreshRateLimits(maxAgeS === undefined ? { configDir } : { configDir, maxAgeS });
  const s = readClaudeStatus(os.homedir(), configDir);
  if (s.sessionPct !== null || s.weeklyPct !== null) {
    contas.registrarUso(c.id, { sessao: s.sessionPct !== null ? { pct: s.sessionPct, resets: s.sessionResets } : undefined, semanal: s.weeklyPct !== null ? { pct: s.weeklyPct, resets: s.weeklyResets } : undefined });
  }
  return why;
}
/**
 * O /status da conta global: qual conta do rodízio respondeu por último ("Conta 2") e os limites dela, como o
 * intermediário os contou (sem ler o ~/.claude do usuário). O e-mail é do root e não vem.
 */
function statusGlobal() {
  const { conta, sessao, semanal, vistoEm } = contas.limitesDoGlobal();
  return { email: null, assento: 'global', conta, sessionPct: sessao ? sessao.pct : null, weeklyPct: semanal ? semanal.pct : null, sessionResets: sessao ? sessao.resets : null, weeklyResets: semanal ? semanal.resets : null, updated: vistoEm, segments: readClaudeStatus(os.homedir()).segments };
}
/** O /status com a chave de API da pessoa: nem e-mail nem limites, que são os da assinatura e não valem aqui. */
const statusChave = () => ({ email: null, assento: 'chave', sessionPct: null, weeklyPct: null, sessionResets: null, weeklyResets: null, updated: null, segments: readClaudeStatus(os.homedir()).segments });
/** "HH:MM" no fuso da máquina para um epoch em segundos. */
const horaLocal = (epochS) => new Date(epochS * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: process.env.TZ || 'America/Sao_Paulo' });

function json(res, status, body, extraHeaders = {}) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(data), ...extraHeaders });
  res.end(data);
}

/**
 * Quem está chamando, pela chave que usou: 'app' (OPENAI_COMPAT_KEY), 'agente' (CRM_AGENT_KEY) ou 'modulo'
 * (MODULOS_KEY, só as rotas de aviso, de escrita e de acesso). null = inválida.
 * É o servidor que carimba a identidade; nenhum cabeçalho do cliente eleva ninguém.
 */
function papelDe(req) {
  if (!KEY) return 'app';
  const hdr = req.headers['authorization'] || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7).trim() : '';
  const bate = (k) => k !== '' && token.length === k.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(k));
  if (bate(KEY)) return 'app';
  if (bate(AGENT_KEY)) return 'agente';
  if (bate(MODULOS_KEY)) return 'modulo';
  return null;
}
function authOk(req) { return papelDe(req) !== null; }

function readBody(req, limit = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('corpo grande demais')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function messageText(m) {
  if (!m) return '';
  if (typeof m.content === 'string') return m.content;
  if (Array.isArray(m.content)) return m.content.map((b) => (b && typeof b.text === 'string' ? b.text : '')).join('');
  return '';
}

/** Achata mensagens OpenAI num prompt único; 'system' vai para --append-system-prompt. */
function flatten(messages) {
  const sys = []; const convo = [];
  for (const m of messages) {
    const text = messageText(m);
    if (!text) continue;
    if (m.role === 'system') sys.push(text);
    else if (m.role === 'assistant') convo.push(`Assistant: ${text}`);
    else convo.push(`User: ${text}`);
  }
  return { system: sys.join('\n\n'), prompt: convo.join('\n\n') };
}

function sysHash(messages) {
  const s = messages.filter((m) => m && m.role === 'system').map(messageText).join('\n');
  return crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
}

/**
 * Roda a CLI uma vez. onDelta recebe texto incremental. Resolve {text, usage, sessionId, deltas}.
 * Rejeita com Error({code:'resume_failed'|'cli_failed'|'aborted'|'timeout'}).
 */
/**
 * Limite do modelo da conta (ex.: "You've reached your Fable limit"): a CLI devolve isso como texto de resposta.
 * Reconhecido antes de chegar ao cliente (as primeiras ~120 letras ficam retidas até descartar a hipótese) e vira
 * erro `model_limit`; o chamador refaz o turno um degrau abaixo na escada do modelo-claude.js (Fable → Opus → Sonnet
 * → Haiku) e fica nele até o limite passar (LIMIT_HOLD_MS), sem bater de novo no limite a cada mensagem.
 */
const LIMIT_RE = /you(?:'|’)?ve (?:reached|hit) your [\w .-]{1,40}limit/i;
/** A escada desta máquina. MODEL_FALLBACK (o .env de antes da escada) segue valendo como o nome do degrau da família dele. */
const escada = modeloClaude.criar({ reserva: ENV.MODEL_FALLBACK || process.env.MODEL_FALLBACK });
/**
 * Quem respondeu de fato a cada pedido de modelo (modelo-claude.js, `pedidoDe` → nome real): a conta que fixa um nome
 * sem versão ("opus[1m]") ou nenhum deixa a escolha com a CLI, e o menu do app tem de mostrar o que respondeu, não o
 * que se supõe. Fica em arquivo para o nome valer logo depois de o backend reiniciar.
 */
const VISTOS_FILE = path.join(MEU_BOT_DIR, 'modelos-vistos.json');
const VISTOS_MAX = 40;
const modelosVistos = {};
for (const [k, n] of Object.entries(readJson(VISTOS_FILE, {})).slice(-VISTOS_MAX)) if (modeloClaude.ehNomeReal(n)) modelosVistos[k] = n;
function anotarModeloVisto(model, daConta, real) {
  if (!modeloClaude.ehNomeReal(real)) return;
  const k = modeloClaude.pedidoDe(model, daConta);
  if (modelosVistos[k] === real) return;
  delete modelosVistos[k]; modelosVistos[k] = real;
  const chaves = Object.keys(modelosVistos);
  for (const velha of chaves.slice(0, Math.max(0, chaves.length - VISTOS_MAX))) delete modelosVistos[velha];
  try { writeJson(VISTOS_FILE, modelosVistos); } catch (_) { /* sem disco: vale só em memória */ }
  // Pedi uma versão e veio outra: algo na máquina (ou na conta) está trocando o modelo. Vai ao log uma vez por troca.
  if (model && modeloClaude.rotulo(real) !== modeloClaude.rotulo(model)) log(`modelo: pedi ${model}, respondeu ${real}`);
}
const LIMIT_HOLD_MS = Number(process.env.LIMIT_HOLD_MS) > 0 ? Number(process.env.LIMIT_HOLD_MS) : 60 * 60 * 1000;
// O que a próxima conta recebe quando o limite corta a resposta no meio: a sessão retomada já tem o pedido da pessoa
// e o que foi feito, então o pedido não é repetido.
const CONTINUAR_TURNO = 'A resposta anterior parou no meio porque a conta bateu o limite de uso; a conversa segue agora em outra conta. Continue exatamente de onde parou, sem repetir o que já escreveu. Se havia um comando ou um ajudante (subagente) em andamento, confira o que ficou feito e refaça só o que faltar.';
/** Degraus no limite, por conta (`<id da conta>:<degrau>` → {until, what}): o limite de uma conta não vaza para as outras. */
const limiteModelo = new Map();
/** De quem é o limite: o da assinatura não vale para a chave de API, nem o contrário. */
const idDoLimite = (conta) => (contas.porChave() ? 'chave' : conta ? conta.id : 'padrao');
const limiteModeloAtivo = (contaId, chave) => { const l = limiteModelo.get(`${contaId}:${chave}`); return !!l && Date.now() < l.until; };
/**
 * Contas do Claude Code desta máquina (contas-claude.js): a padrão (~/.claude) e as isoladas, com rodízio ao bater
 * o limite. A ordem de reação num turno é: próxima conta (mesmo modelo, mesma sessão) → o degrau de baixo na mesma
 * conta, até o Haiku → o próximo provedor da corrente, se a máquina tiver um (providers.json ou módulo).
 */
const contas = contasClaude.abrir({ log });
/** Só para teste: MEU_BOT_FORCAR_LIMITE=<id da conta>[:<n>] faz a n-ésima chamada daquela conta (padrão: a 1ª) parecer "limite atingido". */
const forcar = /^(padrao|c-[a-f0-9]{8})(?::(\d+))?$/.exec(ENV.MEU_BOT_FORCAR_LIMITE || process.env.MEU_BOT_FORCAR_LIMITE || '');
let forcarLimite = forcar ? forcar[1] : '';
let forcarNa = forcar && forcar[2] ? Number(forcar[2]) : 1;
/** O `model` do settings.json da conta ('' = ela não fixa modelo): é o degrau de partida de quem não escolheu no app. */
function modeloDaConta(conta) {
  const dir = contas.configDir(conta) || path.join(os.homedir(), '.claude');
  try { return String(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).model || ''); } catch (_) { return ''; }
}
/**
 * O modelo mais avançado é um adicional pago no Claude Code Compartilhado (17 dez 2026). A conta global desta box não
 * pode usá-lo quando a regra do rodízio diz `modeloAvancado: false` (contas-claude.js, `lerRegrasDoRodizio`); quem
 * barra de verdade é o Claude Code Global, e aqui o turno já parte do modelo de baixo para não bater na recusa. Só a
 * conta global: a conta do Claude da própria pessoa não passa pelo intermediário e segue com o modelo que quiser.
 */
const semModeloAvancado = (conta) => !!conta && conta.global === true && contas.regrasDoRodizio().modeloAvancado === false;
/** O que a conversa diz quando o modelo do topo foi pedido sem o adicional. */
const MOTIVO_SEM_MODELO = 'o modelo mais avançado é um adicional do Claude Code Compartilhado, contratado no Marketplace';
/**
 * Quando a conversa foi avisada pela última vez (0 = nunca, desde que o backend subiu). Não é um aviso por mensagem: o
 * app de antes pode pedir o topo em todo turno (um aviso por hora), e o settings.json da conta que fixa o topo pede
 * sempre (um aviso só; o app novo já conta uma vez, no botão de modelo).
 */
let avisouSemModeloEm = 0;
/**
 * O plano do modelo para um turno desta conta: o pedido do app (ou o da conta), descendo o que está no limite.
 * `recusado`: o intermediário acabou de recusar o topo neste turno (a regra lida aqui estava atrasada).
 */
function planoDoModelo(conta, pedido, recusado = false) {
  const contaId = idDoLimite(conta);
  return escada.plano({ pedido, daConta: modeloDaConta(conta), limitado: (chave) => limiteModeloAtivo(contaId, chave), semTopo: semModeloAvancado(conta) || (recusado && !!conta && conta.global === true) });
}
/** Nome legível do modelo que responderia agora ("Fable 5.2"; o degrau de baixo durante o limite); null = a conta não diz. */
const rotuloDoTurno = (pm, conta) => escada.rotuloDoPlano(pm, modeloDaConta(conta), modelosVistos);
const currentModelLabel = (conta, pedido) => rotuloDoTurno(planoDoModelo(conta, pedido), conta);
/** Para o botão de modelo do app: os degraus, o da conta, o que responde agora, os que estão no limite e os que pedem o adicional (`bloqueados`). */
function modelosParaOApp(conta, pedido) {
  const contaId = idDoLimite(conta);
  const daConta = modeloDaConta(conta);
  return { lista: escada.lista(daConta, modelosVistos), padrao: modeloClaude.familia(daConta), emUso: planoDoModelo(conta, pedido).chave, limitados: escada.degraus.map((d) => d.chave).filter((k) => limiteModeloAtivo(contaId, k)), bloqueados: semModeloAvancado(conta) ? [modeloClaude.TOPO] : [] };
}

/**
 * O que decide quais MCPs a CLI liga e com que permissão, conta e pasta de casa ela roda. Um lugar só, para o turno
 * (runClaude) e a lista do contador de MCPs do app (mcpsDoPerfil) nunca dizerem coisas diferentes.
 */
const permissaoDaCli = (bypass) => (bypass ? ['--dangerously-skip-permissions'] : ['--permission-mode', 'default']);
const argsDosMcps = ({ browser, gmail, ferramentas, mcpModulos }) => [
  // Pontes do app ligadas neste turno (Navegador, Gmail): os MCPs entram pela porta do túnel reverso de cada um (pontes.js).
  ...pontes.pontesCliArgs({ browser, gmail, ferramentas, nodeBin: process.execPath, navegadorMcp: NAVEGADOR_MCP, gmailMcp: GMAIL_MCP, ferramentasMcp: FERRAMENTAS_MCP, snapshotOff: navegador.cliSupportsSnapshotOff(CLAUDE_VERSION) }),
  // Módulos de produto ligados para este perfil (modulos.js): os MCPs deles vêm de um arquivo 0600 do turno.
  ...(mcpModulos ? ['--mcp-config', mcpModulos] : []),
];
function ambienteDaCli(bypass, conta) {
  // MEU_BOT_PORTEIRO=0: se CLAUDE_BIN for o porteiro (claude-porteiro.sh), ele passa direto; o rodízio aqui já escolheu a conta.
  // Backend como root (VPS dedicada, ex.: meu-root): o Claude Code recusa --dangerously-skip-permissions como root, e
  // todo turno do agente caía no provedor de reserva. IS_SANDBOX=1 é o jeito dele de aceitar numa máquina dedicada (28 out).
  const sandbox = bypass && typeof process.getuid === 'function' && process.getuid() === 0 ? { IS_SANDBOX: '1' } : {};
  return { ...process.env, HOME: os.homedir(), MEU_BOT_PORTEIRO: '0', ...sandbox, ...contas.ambiente(conta) };
}

function runClaude({ prompt, system, cwd, maxTurns, bypass, resume, signal, onDelta, onTool, onMcps, browser, gmail, ferramentas, model, conta, bloqueadas, mcpModulos, leituras, semFerramentas, soLeitura, esforco, bifurcar, onSessao, duasVias, onPergunta }) {
  return new Promise((resolve, reject) => {
    const contaId = conta ? conta.id : 'padrao';
    // Limite forçado (teste): a conta parece esgotada antes de a CLI subir.
    if (forcarLimite !== '' && forcarLimite === contaId && --forcarNa <= 0) { forcarLimite = ''; const e = new Error('limite de uso forçado (MEU_BOT_FORCAR_LIMITE)'); e.code = 'conta_limite'; e.resets = Math.floor(Date.now() / 1000) + 5 * 60; reject(e); return; }
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--max-turns', String(maxTurns)];
    args.push(...permissaoDaCli(bypass));
    // Perguntas com opções (perguntas.js): a CLI em duas vias. O stdin fica aberto até o resultado, e o que a CLI
    // precisar decidir (a pergunta à pessoa, uma permissão) chega pelo stdout como control_request.
    if (duasVias) args.push(...perguntas.ARGS);
    args.push(...argsDosMcps({ browser, gmail, ferramentas, mcpModulos }));
    if (Array.isArray(bloqueadas) && bloqueadas.length > 0) args.push('--disallowedTools', bloqueadas.join(','));
    // Anexos do app (anexos.js): uma regra Read(...) por arquivo, cada uma um argumento (o caminho pode ter espaço).
    if (Array.isArray(leituras) && leituras.length > 0) args.push('--allowedTools', ...leituras);
    // Nenhuma ferramenta, MCP da conta ou skill; e a conversa não fica gravada na máquina.
    if (semFerramentas) args.push('--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence');
    // Planejar: nenhuma outra ferramenta existe no turno, nem as dos MCPs que a conta ou a máquina tenham.
    // Em duas vias a pergunta à pessoa também existe, fora da lista das que rodam sem pedir: é o pedido dela que traz a pergunta.
    if (soLeitura) args.push('--tools', duasVias ? `${esforcoClaude.SO_LEITURA},${perguntas.FERRAMENTA}` : esforcoClaude.SO_LEITURA, '--allowedTools', esforcoClaude.SO_LEITURA, '--strict-mcp-config');
    if (esforco) args.push('--effort', esforco);
    if (system) args.push('--append-system-prompt', system);
    if (resume) args.push('--resume', resume, ...(bifurcar ? ['--fork-session'] : []));
    if (model) args.push('--model', model);
    fs.mkdirSync(cwd, { recursive: true });
    const child = spawn(CLAUDE_BIN, args, { cwd, env: ambienteDaCli(bypass, conta), stdio: ['pipe', 'pipe', 'pipe'] });
    let text = ''; let deltas = 0; let usage = null; let sessionId = resume || null; let stderr = '';
    let limiteVisto = null; // último rate_limit_event (para o `ate` da conta)
    let resultText = null; let finished = false; let blockOpen = false; let sawTextBlock = false;
    const toolNames = new Map(); // tool_use_id → nome (o tool_result só traz o id)
    // Perguntas deste turno que esperam a pessoa (id que o app recebeu → request_id da CLI).
    const esperando = new Map();
    const vigia = limiteTurno.vigiarTurno(LIMITES_TURNO, (qual) => fail('timeout', limiteTurno.mensagemDoLimite(qual, LIMITES_TURNO, esperando.size > 0)));
    /** A pergunta já não espera (respondida, pulada, cancelada pela CLI ou o turno acabou): o relógio do silêncio volta e o app tira o cartão. */
    function fimDaPergunta(idP) {
      if (!esperando.delete(idP)) return;
      if (esperando.size === 0) vigia.retomar();
      if (onPergunta) onPergunta({ id: idP, fim: true });
    }
    function soltarPerguntas() { for (const idP of [...esperando.keys()]) { perguntasEsperando.soltar(idP); fimDaPergunta(idP); } }
    /** Uma linha de controle para a CLI, pelo stdin (só em duas vias). Lança se a CLI já fechou. */
    function escrever(linha) {
      if (finished || child.stdin.destroyed || child.stdin.writableEnded) throw new Error('a CLI já fechou');
      child.stdin.write(`${JSON.stringify(linha)}\n`);
    }
    const onAbort = () => fail('aborted', 'cliente fechou a conexão');
    if (signal) { if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true }); }

    /** Login recusado: a conta sai de rotação (volta sozinha quando a pessoa entra de novo) e o erro é 'auth'. */
    function deslogada() {
      if (contas.porChave()) { fail('auth', 'a Anthropic recusou a sua chave de API: confira na página Claude Code, em Módulos'); return; }
      contas.marcar(contaId, 'bloqueada', contaId === 'global' ? 'o Claude Code Global recusou: o admin precisa conferir' : 'login vencido: entre de novo nesta conta');
      fail('auth', conta && conta.home ? `Claude Code deslogado na conta "${conta.rotulo}": entre de novo` : 'Claude Code deslogado nesta máquina: rode `claude /login`');
    }
    function fail(code, msg, extra) {
      if (finished) return; finished = true; vigia.parar(); soltarPerguntas();
      try { child.kill('SIGTERM'); } catch (_) {}
      setTimeout(() => { try { child.kill('SIGKILL'); } catch (_) {} }, 3000).unref();
      const e = new Error(msg); e.code = code; e.stderr = stderr.slice(-2000);
      if (code === 'conta_limite' && limiteVisto && limiteVisto.resets) e.resets = limiteVisto.resets;
      // A sessão em que a CLI estava: quem chama retoma dali quando o limite corta a resposta no meio.
      if (sessionId) e.sessionId = sessionId;
      if (extra) Object.assign(e, extra);
      reject(e);
    }
    // As primeiras letras ficam retidas: se forem o aviso de limite do modelo, o turno falha sem nada ter saído.
    let held = ''; let released = false;
    function release() { if (released) return; released = true; if (held && onDelta) onDelta(held); held = ''; }
    function emit(t) {
      if (!t) return; text += t; deltas++;
      if (released) { if (onDelta) onDelta(t); return; }
      held += t;
      if (LIMIT_RE.test(held)) { fail('model_limit', held.trim().split('\n')[0].slice(0, 200)); return; }
      if (held.length >= 120) release();
    }

    let buf = '';
    child.stdout.on('data', (d) => {
      vigia.sinal(); // a CLI está viva: zera o relógio do silêncio
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue;
        let ev; try { ev = JSON.parse(line); } catch (_) { continue; }
        handle(ev);
      }
    });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.stdin.on('error', () => {});
    const notas = pontes.pontesTurnoNotas({ browser, gmail, ferramentas, browserNote: navegador.browserTurnNote, gmailNote: gmailPonte.gmailTurnNote, ferramentasNote: ferramentasPonte.ferramentasTurnNote });
    const entrada = notas.length > 0 ? `${notas.join('\n')}\n\n${prompt}` : prompt;
    // Uma via: o pedido e fim. Duas vias: o pedido numa linha JSON, e o stdin segue aberto para as respostas até o resultado.
    if (duasVias) child.stdin.write(perguntas.linhaDoUsuario(entrada)); else child.stdin.end(entrada);

    /**
     * Duas vias: a CLI pede uma decisão e espera a resposta pelo stdin. Só a pergunta com opções vai para a pessoa;
     * permissão de outra ferramenta é recusada (em uma via a CLI já a recusava sozinha, sem perguntar a ninguém), e
     * pedido que este backend não conhece ganha um erro, para a CLI não ficar esperando calada.
     */
    function pedidoDeControle(ev) {
      const rid = ev.request_id;
      const r = ev.request !== null && typeof ev.request === 'object' ? ev.request : {};
      const responder = (linha) => { try { escrever(linha); } catch (_) { /* a CLI fechou: o fim do turno cuida */ } };
      if (r.subtype !== 'can_use_tool') { responder(perguntas.erroDeControle(rid, `pedido de controle sem suporte: ${String(r.subtype)}`)); return; }
      if (r.tool_name !== perguntas.FERRAMENTA || !onPergunta) { responder(perguntas.recusa(rid, perguntas.MSG_SEM_PERMISSAO)); return; }
      let idP = null;
      const p = perguntasEsperando.registrar(rid, r.input, (linha) => { escrever(linha); fimDaPergunta(idP); });
      if (p === null) { responder(perguntas.recusa(rid, perguntas.MSG_INVALIDA)); return; }
      idP = p.id; esperando.set(idP, rid);
      release(); // o que o agente escreveu antes de perguntar aparece antes do cartão
      vigia.pausar(); // esperar a pessoa não é silêncio da CLI
      onPergunta(p);
    }

    // O modelo que respondeu, pelo nome que a Anthropic devolve (só o turno principal: subagente pode usar outro).
    let modeloAnotado = false;
    function handle(ev) {
      if (ev.type === 'control_request') { if (duasVias) pedidoDeControle(ev); return; }
      // A CLI desistiu de um pedido que esperava resposta (o turno foi interrompido do lado dela): o cartão sai da tela.
      if (ev.type === 'control_cancel_request') { for (const [idP, rid] of [...esperando]) if (rid === ev.request_id) { perguntasEsperando.soltar(idP); fimDaPergunta(idP); } return; }
      if (ev.session_id && !sessionId) sessionId = ev.session_id;
      if (!modeloAnotado && !ev.parent_tool_use_id) {
        const m = ev.type === 'assistant' ? ev.message : ev.type === 'stream_event' && ev.event && ev.event.type === 'message_start' ? ev.event.message : null;
        if (m && modeloClaude.ehNomeReal(m.model)) { modeloAnotado = true; anotarModeloVisto(model, modeloDaConta(conta), m.model); }
      }
      // Uso da conta, direto do Claude Code (system/rate_limit_event): registra as janelas; `rejected` é o limite duro,
      // e o turno falha como `conta_limite` antes de qualquer texto sair — quem chama tenta a próxima conta.
      if (ev.type === 'rate_limit_event' || ev.rate_limit_info || ev.type === 'system' || ev.type === 'result') {
        const rl = contasClaude.analisarRateLimit(ev);
        if (rl !== null) {
          limiteVisto = rl;
          if (Object.keys(rl.janelas).length) contas.registrarUso(contaId, rl.janelas);
          if (rl.rejeitado) { fail('conta_limite', `limite de uso da conta (${rl.tipo})`); return; }
        }
      }
      if (onTool && (ev.type === 'assistant' || ev.type === 'user')) { for (const t of toolEvents.toolEventsFrom(ev, toolNames)) onTool(t); }
      if (onMcps) { const mcps = toolEvents.mcpsDoInicio(ev); if (mcps !== null) onMcps(mcps); }
      if (ev.type === 'system' && ev.session_id) { sessionId = ev.session_id; if (onSessao) onSessao(sessionId); }
      if (ev.type === 'stream_event' && ev.event) {
        const e = ev.event;
        if (e.type === 'content_block_start' && e.content_block && e.content_block.type === 'text') {
          if (sawTextBlock && text && !text.endsWith('\n\n')) emit('\n\n');
          blockOpen = true; sawTextBlock = true;
        } else if (e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta') {
          emit(e.delta.text);
        } else if (e.type === 'content_block_stop') {
          blockOpen = false;
        }
      } else if (ev.type === 'result') {
        // Duas vias: o turno acabou, e é o stdin fechado que faz a CLI sair (em uma via ele fechou no começo).
        if (duasVias) { try { child.stdin.end(); } catch (_) { /* já fechado */ } }
        if (ev.session_id) sessionId = ev.session_id;
        // O custo que a CLI calcula viaja junto do usage: no fim do turno os dois saem em x_meu_bot.uso (uso-turno.js).
        usage = usoTurno.comCusto(ev.usage || null, ev.total_cost_usd);
        if (typeof ev.result === 'string') resultText = ev.result;
        if (resultText && LIMIT_RE.test(resultText) && !released) { fail('model_limit', resultText.trim().split('\n')[0].slice(0, 200)); return; }
        // Limite de passos desta mensagem: a resposta parava no meio sem dizer nada. Avisa e diz como seguir.
        if (ev.subtype === 'error_max_turns' && text) emit(`\n\n_(Parei aqui: cheguei ao limite de ${maxTurns} passos desta mensagem. Mande "continua" que eu sigo de onde parei.)_`);
        if (ev.is_error && !text) {
          if (contasClaude.pareceDeslogado(`${resultText.slice(0, 300)}\n${stderr.slice(-500)}`)) { deslogada(); return; }
          // O global recusou (sem login ou todas as contas do root no limite) e a CLI não emitiu o evento de limite:
          // vale como limite desta conta, para o turno seguir na conta própria da pessoa em vez de cair de provedor.
          const doGlobal = contaId === 'global' ? contasClaude.analisarErroGlobal(resultText) : null;
          // O intermediário barrou por falta da conta própria (a leitura daqui estava atrasada): relê e devolve o mesmo erro.
          if (doGlobal !== null && doGlobal.tipo === 'sem_conta') { contas.atualizarRodizio({ forcar: true }).catch(() => {}); fail('conta_exigida', MSG_CONTA_EXIGIDA); return; }
          // O intermediário recusou o modelo do topo (sem o adicional): o chamador refaz o turno no modelo de baixo.
          if (doGlobal !== null && doGlobal.tipo === 'sem_modelo') { fail('modelo_barrado', MOTIVO_SEM_MODELO); return; }
          if (doGlobal !== null) {
            const semLogin = doGlobal.tipo === 'sem_login';
            fail('conta_limite', semLogin ? 'o Claude Code Global está sem login: o admin precisa entrar de novo' : String(resultText).split(' · ').pop().slice(0, 200), {
              ...(doGlobal.resets ? { resets: doGlobal.resets } : {}), semReserva: true,
              aviso: semLogin ? 'o Claude Code Global está sem login (avise o admin); a conversa continua na próxima conta' : 'o Claude Code Global está no limite; a conversa continua na próxima conta',
            });
            return;
          }
          fail(looksLikeResumeFailure(ev, stderr) ? 'resume_failed' : 'cli_failed', resultText || ev.subtype || 'erro da CLI');
        }
      }
    }

    child.on('error', (e) => fail('cli_failed', `não consegui iniciar a CLI: ${e.message}`));
    child.on('close', (code) => {
      if (finished) return; finished = true; vigia.parar(); soltarPerguntas();
      if (signal) signal.removeEventListener('abort', onAbort);
      if (!deltas && resultText) { text = resultText; }
      if (LIMIT_RE.test(text.slice(0, 300))) { const e = new Error(text.trim().split('\n')[0].slice(0, 200)); e.code = 'model_limit'; return reject(e); }
      release();
      if (!text) {
        const code2 = looksLikeResumeFailure(null, stderr) ? 'resume_failed' : 'cli_failed';
        const e = new Error(`CLI saiu com código ${code} sem texto`); e.code = code2; e.stderr = stderr.slice(-2000); return reject(e);
      }
      // fail() só age com o turno em aberto: reabre para ele rejeitar e marcar a conta.
      if (contasClaude.pareceDeslogado(`${text.slice(0, 300)}\n${stderr.slice(-500)}`)) { finished = false; deslogada(); return; }
      resolve({ text, usage, sessionId, deltas, blockOpen });
    });
  });
}

function looksLikeResumeFailure(ev, stderr) {
  const s = `${ev && ev.result ? ev.result : ''}\n${stderr || ''}`;
  return /no conversation found|session.*not found|could not resume|invalid session|unable to resume/i.test(s);
}

/** Quando vale tentar de novo depois do limite (epoch s): o reset da conta que parou ou a volta de outra, o que vier antes; null sem hora. */
function voltaDoLimite(resets) {
  const agora = Math.floor(Date.now() / 1000);
  const horas = [resets, contas.proximaDisponivelEm()].filter((n) => typeof n === 'number' && n > agora);
  return horas.length ? Math.min(...horas) : null;
}

/** Decide prompt e --resume a partir dos cabeçalhos de conversa (mesma regra do backend original). */
function planPrompt({ messages, convId, seenHdr, key, cwd, hash }) {
  const flat = flatten(messages);
  const fallback = { prompt: flat.prompt, system: flat.system, resume: null };
  if (!convId) return fallback;
  const entry = sessions.get(key);
  if (!entry) return fallback;
  if (entry.cwd !== cwd || entry.sysHash !== hash || !sessions.sessionFileExists(cwd, entry.sessionId)) { sessions.del(key); return fallback; }
  const convo = messages.filter((m) => m.role !== 'system' && messageText(m));
  const hdr = Number.parseInt(String(seenHdr ?? ''), 10);
  const seen = Number.isInteger(hdr) ? hdr : entry.seen;
  if (!(seen > 0 && seen < convo.length)) return fallback;
  const fresh = convo.slice(seen);
  if (!fresh.some((m) => m.role === 'user')) return fallback;
  const prompt = fresh.length === 1 ? messageText(fresh[0]) : flatten(fresh).prompt;
  return { prompt, system: flat.system, resume: entry.sessionId };
}

function convoCount(messages) { return messages.filter((m) => m.role !== 'system' && messageText(m)).length; }

function chunk(id, created, model, delta, finish_reason = null) {
  return { id, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta, finish_reason }] };
}
function usageChunk(id, created, model, usage) {
  const input = (usage && usage.input_tokens) || 0; const output = (usage && usage.output_tokens) || 0;
  // Tokens de cache e custo estimado (só o Claude Code informa): fora do `usage`, que os apps antigos leem como está.
  const extra = usoTurno.usoExtra(usage);
  return { id, object: 'chat.completion.chunk', created, model, choices: [], usage: { prompt_tokens: input, completion_tokens: output, total_tokens: input + output }, ...(extra === null ? {} : { x_meu_bot: { uso: extra } }) };
}
function usageObj(usage) {
  const input = (usage && usage.input_tokens) || 0; const output = (usage && usage.output_tokens) || 0;
  return { prompt_tokens: input, completion_tokens: output, total_tokens: input + output };
}

const aoLado = lateral.criar({ sessions, log });
/**
 * As pontes do app que este pedido liga: a porta que o app mandou, a licença desta máquina e o conector instalado.
 * `turnoWa` é o turno do WhatsApp (navegador-whatsapp.js), que traz o Navegador do dono por um passe; null fora dele.
 */
function pontesDoPedido(req, turnoWa) {
  // Navegador do agente (módulo Pro, ou o adicional dele): só com a porta válida, a licença que o libera
  // (licenca.navegadorOk) e o MCP instalado na máquina.
  let browser = null;
  const browserPort = navegador.parseBrowserPort(req.headers['x-meu-bot-browser-port']);
  if (browserPort !== null) {
    const lic = licenseView().license;
    if (!licenca.navegadorOk(lic)) log(`navegador pedido sem Pro nem o adicional (plano ${lic.plan}/${lic.status}); ignorado`);
    else if (!fs.existsSync(NAVEGADOR_MCP)) log(`navegador pedido, mas ${NAVEGADOR_MCP} não existe; ignorado`);
    else browser = { port: browserPort };
  } else if (turnoWa !== null && (turnoWa.browser !== null || turnoWa.motivo !== null)) {
    // Navegador do dono para quem ele marcou no app (navegador-whatsapp.js): a mesma regra de licença e de MCP instalado.
    const lic = licenseView().license;
    if (turnoWa.browser === null) log(`navegador no whatsapp: negado (${turnoWa.motivo})`);
    else if (!licenca.navegadorOk(lic)) log(`navegador no whatsapp sem Pro nem o adicional (plano ${lic.plan}/${lic.status}); ignorado`);
    else if (!fs.existsSync(NAVEGADOR_MCP)) log(`navegador no whatsapp, mas ${NAVEGADOR_MCP} não existe; ignorado`);
    else { browser = turnoWa.browser; log(`navegador no whatsapp: ligado neste turno para +${turnoWa.numero}`); }
  }
  // Gmail do agente (módulo Pro, 31 out, ou o adicional Google e E-mail): a regra do Navegador, com o próprio MCP e a
  // própria porta (licenca.googleOk).
  let gmail = null;
  const gmailPort = gmailPonte.parseGmailPort(req.headers['x-meu-bot-gmail-port']);
  if (gmailPort !== null) {
    const lic = licenseView().license;
    if (!licenca.googleOk(lic)) log(`gmail pedido sem Pro nem o adicional (plano ${lic.plan}/${lic.status}); ignorado`);
    else if (!fs.existsSync(GMAIL_MCP)) log(`gmail pedido, mas ${GMAIL_MCP} não existe; ignorado`);
    else gmail = { port: gmailPort };
  }
  // Ferramentas (os apps que a pessoa contratou, 21 nov): a mesma regra, com o conector que vem na pasta do backend.
  // Quem decide o que pode (o que a conta comprou, conectar, confirmar na conversa) é o app, do outro lado do túnel.
  let ferramentas = null;
  const ferramentasPort = ferramentasPonte.parseFerramentasPort(req.headers['x-meu-bot-ferramentas-port']);
  if (ferramentasPort !== null) {
    const lic = licenseView().license;
    if (!licenca.proOk(lic)) log(`ferramentas pedidas sem Pro (plano ${lic.plan}/${lic.status}); ignorado`);
    else if (!fs.existsSync(FERRAMENTAS_MCP)) log(`ferramentas pedidas, mas ${FERRAMENTAS_MCP} não existe; ignorado`);
    else ferramentas = { port: ferramentasPort };
  }
  return { browser, gmail, ferramentas };
}

/** Os módulos ligados nesta máquina que entram no turno deste perfil, já com o que a licença libera (modulos.js › paraPerfil). */
function modulosDoPerfil(nome, nivelDoTurno) {
  const profile = MODELS[nome], lic = licenseView().license;
  return modulos.paraPerfil(profile.modulosDe || nome, (produto) => produto !== profile.semModulo && licenca.moduloOk(lic, produto), { nivel: nivelDoTurno });
}

const filaDosMcps = mcpsAgora.criarFila();
/**
 * Os MCPs do agente agora (mcps-agora.js), para a lista que o app abre no contador da linha de uso: as pontes, os
 * módulos, a pasta, a permissão e a conta de um turno deste perfil, sem mensagem nenhuma ao modelo.
 */
async function mcpsDoPerfil(req, nome) {
  // Sem folga de memória, a CLI a mais atrapalharia as conversas em andamento: o app fica com a lista que já tem.
  if (!filaDeFolga.folga(Date.now()).ok) throw Object.assign(new Error('a box está sem folga de memória'), { code: 'sem_folga' });
  const profile = MODELS[nome];
  const { browser, gmail, ferramentas } = pontesDoPedido(req, null);
  const doModulo = modulosDoPerfil(nome, 'age');
  const conta = contas.escolher({ permitirAviso: true, preferir: ultimaConta }) || contas.conta('padrao');
  const chave = JSON.stringify([nome, browser, gmail, ferramentas, doModulo.mcp, conta ? conta.id : 'padrao']);
  return filaDosMcps(chave, async () => {
    const t0 = Date.now();
    const mcpModulos = Object.keys(doModulo.mcp).length > 0 ? modulos.arquivoMcp(doModulo.mcp) : null;
    try {
      fs.mkdirSync(profile.cwd, { recursive: true });
      const args = [...permissaoDaCli(profile.bypass), ...argsDosMcps({ browser, gmail, ferramentas, mcpModulos }), ...(profile.soLeitura ? ['--strict-mcp-config'] : [])];
      const pontesLigadas = Object.entries({ navegador: browser, gmail, ferramentas }).filter(([, p]) => p !== null).map(([n]) => n);
      const r = await mcpsAgora.perguntar({ bin: CLAUDE_BIN, args, cwd: profile.cwd, env: ambienteDaCli(profile.bypass, conta), origens: { modulos: doModulo.origens, pontes: pontesLigadas } });
      log(`mcps do ${nome}: ${r.mcps.filter((m) => m.estado === 'connected').length} de ${r.mcps.length} ligados${r.parcial ? ' (algum ainda ligando)' : ''} em ${Date.now() - t0} ms`);
      return r;
    } finally { if (mcpModulos) fs.rm(mcpModulos, { force: true }, () => {}); }
  });
}

async function chatCompletions(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req) || '{}'); } catch (e) { return json(res, 400, { error: { message: `JSON inválido: ${e.message}`, type: 'invalid_request_error' } }); }
  const model = String(body.model || 'claudecode');
  // A lista deste turno: não muda no meio dele se um módulo for ligado ou desligado.
  const provedores = provedoresAgora();
  const openaiProvider = providers.byName(provedores, model);
  if (!MODELS[model] && !(openaiProvider && openaiProvider.type === 'openai' && openaiProvider.available)) {
    return json(res, 404, { error: { message: `modelo desconhecido: ${model}`, type: 'invalid_request_error', code: 'model_not_found' } });
  }
  let messages = Array.isArray(body.messages) ? body.messages.filter((m) => m && typeof m.role === 'string') : [];
  // WhatsApp do Hermes: o passe do plugin meu-bot-navegador sai das mensagens aqui (o modelo nunca o vê); se vale, o turno ganha o Navegador mais abaixo.
  const turnoWa = model === 'whatsapp' ? navWhatsapp.resolverTurno({ messages, dir: MEU_BOT_DIR, agoraMs: Date.now() }) : null;
  if (turnoWa !== null) messages = turnoWa.messages;
  if (!messages.some((m) => m.role === 'user')) return json(res, 400, { error: { message: 'messages precisa ter ao menos um user', type: 'invalid_request_error' } });
  // Anexos do app: a leitura de cada arquivo anexado fica liberada neste turno (só nos perfis do Claude Code).
  const leituras = regrasDosAnexos(body.x_meu_bot_anexos);
  const stream = body.stream === true;
  const live = stream && String(req.headers['x-stream-mode'] || '').toLowerCase() === 'live';
  // Modelo do Claude que a pessoa escolheu no app (botão embaixo do balão): vale para os perfis do Claude deste turno.
  const pedidoDeModelo = modeloClaude.lerPedido(req.headers['x-meu-bot-claude-model']);

  const { browser, gmail, ferramentas } = pontesDoPedido(req, turnoWa);
  const convRaw = req.headers['x-conversation-id'];
  const convId = typeof convRaw === 'string' && CONV_ID_RE.test(convRaw) ? convRaw : null;
  // Dono das abas que este turno abrir no Navegador (cada conversa trabalha nas próprias abas): id da conversa + título.
  if (browser !== null && convId !== null && !browser.dono) browser.dono = { id: `meu-bot:${convId}`, rotulo: navegador.parseRotulo(req.headers['x-meu-bot-browser-rotulo']) };
  if (gmail !== null && convId !== null) gmail.dono = { id: `meu-bot:${convId}`, rotulo: navegador.parseRotulo(req.headers['x-meu-bot-browser-rotulo']) };
  // A conversa dona do pedido: é nela que o app mostra o cartão de conectar ou de confirmar. O turno do WhatsApp
  // (modelo "whatsapp") não tem tela: o dono vai marcado com a origem, e o app não mostra cartão (decidirUso: leitura
  // roda, escrita só com um "Permitir sempre" dado antes). Sem isso o cartão ficaria esperando numa conversa que ninguém vê.
  if (ferramentas !== null) {
    if (turnoWa !== null) ferramentas.dono = { id: turnoWa.browser && turnoWa.browser.dono ? turnoWa.browser.dono.id : `whatsapp:${turnoWa.numero || 'desconhecido'}`, rotulo: 'WhatsApp', origem: 'whatsapp' };
    else if (convId !== null) ferramentas.dono = { id: `meu-bot:${convId}`, rotulo: navegador.parseRotulo(req.headers['x-meu-bot-browser-rotulo']) };
  }
  const hash = sysHash(messages);
  const id = `chatcmpl-${crypto.randomBytes(8).toString('hex')}`;
  const created = Math.floor(Date.now() / 1000);
  const t0 = Date.now();
  // Corrente: o pedido primeiro, depois os outros por prioridade. Fora do providers.json → só ele.
  // "whatsapp" segue a mesma corrente do "agente" (os provedores de reserva, se houver), começando por ele.
  const attempts = model === 'whatsapp' ? ['whatsapp', ...providers.chain(provedores, 'agente').slice(1)] : providers.chain(provedores, model);
  if (attempts.length === 0) attempts.push(model);
  const env = { ...process.env, ...ENV };

  const run = async () => {
    const abort = new AbortController();
    res.on('close', () => { if (!res.writableFinished) abort.abort(); });

    let used = model; let resumed = false; let usedKey = null; let usedProfile = null; let contaUsada = null;
    let headersSent = false; let heartbeat = null; let firstDeltaAt = 0; let usouFerramenta = false;
    const pendingNotes = []; // fallbacks ocorridos antes de abrir o SSE ({from, to, reason, tipo?})

    const startSse = () => {
      if (headersSent) return;
      headersSent = true;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive',
        'X-Accel-Buffering': 'no', 'X-Session-Resumed': resumed ? 'true' : 'false', 'X-Provider': used,
      });
      res.flushHeaders && res.flushHeaders();
      res.write(`data: ${JSON.stringify(chunk(id, created, used, { role: 'assistant', content: '' }))}\n\n`);
      for (const n of pendingNotes.splice(0)) res.write(`data: ${JSON.stringify(providers.fallbackChunk(id, created, used, n.from, n.to, n.reason, n.tipo))}\n\n`);
      heartbeat = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n'); }, 15000);
    };
    // Os MCPs do turno (x_meu_bot.mcps): a CLI diz a lista antes de responder, e a tentativa ainda pode falhar (sessão que
    // sumiu, conta no limite, outro provedor). Fica guardada e só sai com a primeira coisa que a tentativa mandar: a lista
    // é sempre a de quem respondeu, e ela sozinha não abre o SSE (depois de aberto, o turno não é mais refeito).
    let mcpsGuardados = null;
    const onMcps = live ? (mcps) => { mcpsGuardados = mcps; } : null;
    const soltarMcps = () => { if (mcpsGuardados === null) return; res.write(`data: ${JSON.stringify(toolEvents.mcpsChunk(id, created, used, mcpsGuardados))}\n\n`); mcpsGuardados = null; };
    const onDelta = live ? (t) => { if (!firstDeltaAt) firstDeltaAt = Date.now(); startSse(); soltarMcps(); res.write(`data: ${JSON.stringify(chunk(id, created, used, { content: t }))}\n\n`); } : null;
    // Atividade do agente (ferramentas): só no modo live, como chunk próprio; não conta como texto para o fallback.
    const onTool = live ? (t) => { usouFerramenta = true; startSse(); soltarMcps(); res.write(`data: ${JSON.stringify(toolEvents.toolChunk(id, created, used, t))}\n\n`); } : null;

    // Pergunta com opções (perguntas.js): pedaço próprio, só no modo live; `fim` avisa que ela já não espera resposta.
    const onPergunta = live ? (p) => { if (res.writableEnded || res.destroyed) return; startSse(); res.write(`data: ${JSON.stringify(perguntas.chunk(id, created, used, p))}\n\n`); } : null;

    /** Aviso de troca (provedor, modelo ou conta) no stream, ou guardado até abrir o SSE. */
    const avisar = (from, to, reason, tipo) => {
      const note = { from, to, reason, ...(tipo ? { tipo } : {}) };
      if (headersSent) res.write(`data: ${JSON.stringify(providers.fallbackChunk(id, created, used, note.from, note.to, note.reason, note.tipo))}\n\n`);
      else pendingNotes.push(note);
    };

    /**
     * Um provedor claude: escolhe a conta, planeja resume pela chave dele e refaz sem resume se a sessão sumiu.
     * No limite de uso, a ordem é: próxima conta com a mesma sessão (o histórico é compartilhado, o --resume continua
     * a conversa) → Opus na mesma conta por LIMIT_HOLD_MS → quem chamou desce para o próximo provedor (se houver).
     */
    const runClaudeProvider = async (name) => {
      const profile = MODELS[name];
      const key = convId && !profile.lateral ? `${profile.sessao || name}:${convId}` : null; // a cópia da pergunta ao lado some no fim: nunca vai ao session-map
      // Pergunta ao lado: parte de uma cópia da sessão da conversa, que pode estar no meio de um turno (por isso sem fila).
      const convDoLado = String(req.headers['x-meu-bot-lateral-de'] || '');
      const origem = profile.lateral && CONV_ID_RE.test(convDoLado) ? aoLado.achar(convDoLado) : null;
      const doTurno = profile.lateral ? lateral.preparar(messages, origem !== null) : messages;
      const cwd = origem !== null ? origem.cwd : profile.cwd;
      const copias = new Set();
      const onSessao = profile.lateral ? (s) => copias.add(s) : convId && !profile.semFerramentas ? (s) => aoLado.anotar(convId, s, cwd) : null;
      const avisoDoLado = profile.lateral && CONV_ID_RE.test(convDoLado) ? `\n\n${aoLado.aviso(convDoLado)}` : '';
      const doLado = (ms) => { const f = flatten(ms); return { ...f, prompt: `${f.prompt}${avisoDoLado}` }; };
      let plan = profile.lateral ? { ...doLado(doTurno), resume: origem !== null ? origem.sessionId : null } : planPrompt({ messages, convId, seenHdr: req.headers['x-conversation-seen'], key, cwd, hash });
      // WhatsApp do Hermes: o nível do tutorial 7, lido a cada turno (mudou no app, vale na próxima mensagem).
      const nivelTurno = profile.nivel ? nivel.nivelAtual() : 'age';
      const bloqueadasNivel = profile.nivel ? nivel.ferramentasBloqueadas(nivelTurno) : [];
      // Junto do nível, o aviso de que as respostas a áudio saem em voz (quando a voz está ligada no Hermes desta conta).
      const avisoNivel = profile.nivel ? [nivel.avisoDoNivel(nivelTurno), nivel.avisoDaVoz()].filter(Boolean).join('\n\n') : '';
      // O modelo sabe quem é (a pergunta "qual modelo é você?" não depende do que ele acha de si).
      // Módulos de produto (meu-bot-diego…) ligados para este perfil e liberados pela licença: regras, MCPs e o ajuste
      // de "ação" (mensagem que pede uma tarefa ganha mais passos e um adendo). Sem módulos, tudo como antes.
      let doModulo = { mcp: {}, regras: [], acoes: [], bloqueadas: [], bloqueadasRecusadas: [], ids: [] };
      // O perfil sem ferramentas também não leva MCP nem regra de módulo.
      if (profile.semFerramentas !== true) try { doModulo = modulosDoPerfil(name, nivelTurno); } catch (e) { log(`módulos: ${e.message}`); }
      // Ferramentas fora do turno: as do nível (só o WhatsApp tem) mais as que os módulos deste perfil pedem
      // (turno.json `bloqueadas`), em qualquer perfil Claude. Vão juntas em --disallowedTools (runClaude).
      const bloqueadas = modulos.unirBloqueadas(bloqueadasNivel, doModulo.bloqueadas);
      // A lista é uma trava: o que o backend não aceitou dela aparece no log, para quem fez o módulo saber que não valeu.
      if (doModulo.bloqueadasRecusadas.length > 0) log(`módulos: bloqueadas recusadas no turno ${name}: ${doModulo.bloqueadasRecusadas.join('; ')}`);
      const ultimaFala = [...messages].reverse().find((m) => m.role === 'user');
      const acao = modulos.ajusteDaAcao(doModulo.acoes, ultimaFala ? messageText(ultimaFala) : '');
      const regrasModulos = [...doModulo.regras, ...(acao && acao.adendo ? [acao.adendo] : [])].join('\n\n');
      let identity = `Você responde dentro do meu-bot pelo Claude Code, perfil "${name}" (Anthropic). Se perguntarem qual modelo ou IA você é, diga exatamente isso.${browser ? `\n\n${navegador.BROWSER_RULE}${browser.dono && browser.dono.origem === 'whatsapp' ? `\n\n${navegador.NAV_WA_RULE}` : ''}` : ''}${gmail ? `\n\n${gmailPonte.GMAIL_RULE}` : ''}${ferramentas ? `\n\n${ferramentasPonte.FERRAMENTAS_RULE}` : ''}${avisoNivel ? `\n\n${avisoNivel}` : ''}${regrasModulos ? `\n\n${regrasModulos}` : ''}`;
      if (profile.regra) identity += `\n\n${profile.regra}`;
      if (profile.soLeitura) identity += `\n\n${esforcoClaude.REGRA_PLANEJAR}`;
      const regraDesenhos = desenhos.regraDoTurno(profile, req.headers['x-meu-bot-desenhos']);
      if (regraDesenhos) identity += `\n\n${regraDesenhos}`;
      plan = { ...plan, system: plan.system ? `${identity}\n\n${plan.system}` : identity };
      resumed = Boolean(plan.resume);
      // Claude Code Compartilhado: quem precisa ter uma conta própria no rodízio e não tem não conversa pelo Claude.
      // O erro é definitivo (não desce para outro provedor): o app mostra o login no lugar da resposta.
      if (contas.conta('global') !== null) {
        await contas.atualizarRodizio();
        const rg = contas.regrasDoRodizio();
        if (rg.exige && !rg.emDia) { const e = new Error(MSG_CONTA_EXIGIDA); e.code = 'conta_exigida'; throw e; }
      }
      // A melhor conta agora (uma em aviso só se não há outra). Sem nenhuma: erro com a hora em que a próxima volta;
      // o chamador desce para o próximo provedor, como em qualquer falha antes de sair texto.
      const tentadas = [];
      let conta = contas.escolher({ permitirAviso: true, preferir: ultimaConta });
      if (conta === null) {
        const volta = contas.proximaDisponivelEm();
        const e = new Error(volta ? `todas as contas do Claude estão no limite; a próxima volta às ${horaLocal(volta)}` : 'nenhuma conta do Claude logada nesta máquina');
        e.code = 'sem_conta'; throw e;
      }
      // O modelo do turno: o que a pessoa escolheu no app (ou o da conta), já no degrau de baixo se o dele está no limite.
      let recusouModelo = false;
      let pm = planoDoModelo(conta, pedidoDeModelo, recusouModelo);
      let model = pm.model;
      // O topo foi pedido (pelo app, ou pelo settings.json da conta) sem o adicional: a conversa diz, sem repetir a cada mensagem.
      const avisarSemModelo = () => {
        const pedidoDoApp = pedidoDeModelo === modeloClaude.TOPO;
        if (avisouSemModeloEm !== 0 && (!pedidoDoApp || Date.now() - avisouSemModeloEm < LIMIT_HOLD_MS)) return;
        avisouSemModeloEm = Date.now();
        avisar(modeloClaude.rotulo(escada.idDe(modeloClaude.TOPO)), rotuloDoTurno(pm, conta), MOTIVO_SEM_MODELO);
      };
      if (pm.barrado) avisarSemModelo();
      // Fora do modelo da conta, o modelo sabe qual é (a identidade padrão não diz o modelo).
      const withModel = (p) => (model ? { ...p, system: `${p.system}\n\nNeste turno o modelo é o ${modeloClaude.rotulo(model)} (${model})${pm.desceu ? ': o modelo de antes bateu o limite de uso.' : pm.porRegra ? ': o modelo mais avançado é um adicional que esta conta não tem.' : pm.apelido ? ', o padrão desta máquina.' : ', escolhido no app.'}` } : p);
      // Com o Navegador, cada clique, leitura e print é um passo: 30 acabava no meio de um formulário (Cloudflare, 22 out).
      const maxTurns = Math.max(browser ? Math.max(profile.maxTurns, BROWSER_MAX_TURNS) : profile.maxTurns, acao && acao.maxTurns ? acao.maxTurns : 0);
      let mcpModulos = null;
      if (Object.keys(doModulo.mcp).length > 0) { try { mcpModulos = modulos.arquivoMcp(doModulo.mcp); } catch (e) { log(`módulos: MCP do turno não gravado (${e.message})`); } }
      if (doModulo.ids.length > 0) log(`módulos no turno ${name}: ${doModulo.ids.join(', ')}${acao ? ' (ação)' : ''}${doModulo.bloqueadas.length > 0 ? ` (sem ${doModulo.bloqueadas.join(', ')})` : ''}`);
      // Perguntas com opções (módulo Sugestões): o turno vai em duas vias, sem o modo de plano da CLI (o do meu-bot é o
      // perfil Planejar), e o agente fica sabendo do cartão. Lido a cada chamada: a rede de segurança abaixo desliga.
      let duasVias = perguntasNoTurno(name, live, req);
      const comPerguntas = (p) => (duasVias ? { ...p, system: `${p.system}\n\n${perguntas.REGRA}` } : p);
      const call = () => runClaude({ ...comPerguntas(withModel(plan)), cwd, maxTurns, bifurcar: profile.lateral === true, onSessao, bypass: profile.bypass, signal: abort.signal, onDelta, onTool, onMcps, browser, gmail, ferramentas, model, conta, bloqueadas: duasVias ? modulos.unirBloqueadas(bloqueadas, perguntas.BLOQUEADAS) : bloqueadas, mcpModulos, leituras, semFerramentas: profile.semFerramentas === true, soLeitura: profile.soLeitura === true, esforco: esforcoDoTurno(profile, req), duasVias, onPergunta: duasVias ? onPergunta : null });
      let out;
      try {
      for (let tries = 0; ; tries++) {
        try { out = await call(); break; }
        catch (e) {
          if (e.code === 'resume_failed' && plan.resume && !headersSent && tries < 3) {
            log(`resume falhou para ${key}; refazendo sem resume`);
            if (key) sessions.del(key);
            plan = { ...(profile.lateral ? doLado(lateral.preparar(messages, false)) : flatten(messages)), resume: null }; resumed = false;
            plan = { ...plan, system: plan.system ? `${identity}\n\n${plan.system}` : identity };
            continue;
          }
          // A CLI recusou as opções de duas vias (uma versão que as mudou): o turno é refeito em uma via, e o modo fica
          // desligado até o backend reiniciar. O agente volta a perguntar em texto; nada mais muda para a pessoa.
          if (duasVias && !firstDeltaAt && !usouFerramenta && perguntas.recusouAsOpcoes(e)) {
            duasVias = false; perguntasQuebradas = true;
            log(`perguntas: a CLI recusou as duas vias (${String(e.stderr || e.message).replace(/\s+/g, ' ').trim().slice(-200)}); os turnos voltam a ir em uma via até o backend reiniciar`);
            continue;
          }
          // Conta com o login vencido (já marcada bloqueada): o mesmo turno segue na próxima conta logada.
          if (e.code === 'auth' && !firstDeltaAt && tries < 8) {
            tentadas.push(conta.id);
            const proxima = contas.escolher({ excluir: tentadas, permitirAviso: true });
            if (proxima !== null) {
              log(`conta ${conta.id} (${conta.rotulo}) com o login vencido; continuando na conta ${proxima.id} (${proxima.rotulo})`);
              avisar(conta.rotulo, proxima.rotulo, 'login vencido nesta conta; a conversa continua na próxima conta', 'conta');
              conta = proxima; pm = planoDoModelo(conta, pedidoDeModelo, recusouModelo); model = pm.model;
              continue;
            }
          }
          // O Claude Code Global recusou o modelo do topo (a regra lida aqui estava atrasada): relê as regras e refaz
          // o turno uma vez, partindo do modelo de baixo. Não é limite: nenhuma conta nem degrau é marcado.
          if (e.code === 'modelo_barrado' && !firstDeltaAt && !recusouModelo) {
            recusouModelo = true;
            await contas.atualizarRodizio({ forcar: true }).catch(() => {});
            pm = planoDoModelo(conta, pedidoDeModelo, true); model = pm.model;
            log(`o Claude Code Global recusou o modelo mais avançado (sem o adicional); refazendo com ${model || 'o modelo da conta'}`);
            avisarSemModelo();
            continue;
          }
          // Limite no meio da resposta (já saiu texto para o cliente): a conta sai de rotação e o mesmo turno segue na
          // próxima, retomando a sessão que a CLI deixou, com o pedido fixo de continuar. Sem isso o turno acabava em
          // "[erro …: limite de uso da conta]" e a conversa ficava parada até alguém escrever, mesmo com outra conta livre.
          if (e.code === 'conta_limite' && firstDeltaAt && e.sessionId && tries < 8) {
            tentadas.push(conta.id);
            const proxima = contas.escolher({ excluir: tentadas, permitirAviso: true });
            if (proxima !== null) {
              contas.marcar(conta.id, 'esgotada', e.message, e.resets);
              log(`conta ${conta.id} (${conta.rotulo}) no limite no meio da resposta (${e.message}); retomando a sessão na conta ${proxima.id} (${proxima.rotulo})`);
              avisar(conta.rotulo, proxima.rotulo, 'limite de uso da conta no meio da resposta; a conversa continua na próxima conta', 'conta');
              conta = proxima; pm = planoDoModelo(conta, pedidoDeModelo, recusouModelo); model = pm.model;
              plan = { ...plan, prompt: CONTINUAR_TURNO, resume: e.sessionId };
              onDelta('\n\n'); // a continuação começa num parágrafo novo
              continue;
            }
          }
          const limite = e.code === 'conta_limite' || e.code === 'model_limit';
          if (limite && !firstDeltaAt && tries < 8) {
            tentadas.push(conta.id);
            const proxima = contas.escolher({ excluir: tentadas, permitirAviso: true });
            // 1) Outra conta: esta sai de rotação (limite duro até o reset; limite de texto pelo tempo do reserva) e o
            //    mesmo turno segue na próxima, com o mesmo --resume.
            if (proxima !== null) {
              contas.marcar(conta.id, 'esgotada', e.code === 'conta_limite' ? e.message : `limite do modelo: ${e.message}`, e.code === 'conta_limite' ? e.resets : Math.floor((Date.now() + LIMIT_HOLD_MS) / 1000));
              log(`conta ${conta.id} (${conta.rotulo}) no limite (${e.message}); continuando na conta ${proxima.id} (${proxima.rotulo})`);
              avisar(conta.rotulo, proxima.rotulo, e.aviso || 'limite de uso da conta; a conversa continua na próxima conta', 'conta');
              conta = proxima; pm = planoDoModelo(conta, pedidoDeModelo, recusouModelo); model = pm.model;
              continue;
            }
            // 2) Sem outra conta: o degrau de baixo nesta mesma conta (Fable → Opus → Sonnet → Haiku), que fica valendo
            //    por LIMIT_HOLD_MS. O global recusando não tem reserva: o outro modelo passaria pelo mesmo intermediário.
            if (!e.semReserva) {
              const caiu = rotuloDoTurno(pm, conta) || (/your ([\w .-]{1,30}?) limit/i.exec(e.message) || [])[1] || 'modelo da conta';
              limiteModelo.set(`${idDoLimite(conta)}:${pm.chave}`, { until: Date.now() + LIMIT_HOLD_MS, what: e.message });
              const novo = planoDoModelo(conta, pedidoDeModelo, recusouModelo);
              // Sem degrau livre abaixo (o Haiku também bateu): o erro segue, e quem chamou desce de provedor.
              if (!novo.semSaida) {
                pm = novo; model = pm.model;
                const para = rotuloDoTurno(pm, conta);
                log(`limite (${e.message}) e nenhuma outra conta; refazendo com ${model || 'o modelo da conta'} e mantendo por ${Math.round(LIMIT_HOLD_MS / 60000)} min`);
                // Aviso curto em português: "Fable 5.2 falhou (limite de uso da conta); respondendo com Opus 5.5".
                avisar(caiu, para, `limite de uso da conta; o ${para} segue por ${Math.round(LIMIT_HOLD_MS / 60000)} min`);
                continue;
              }
            }
          }
          // O limite cortou a resposta e não há conta para seguir: a sessão fica guardada como num turno que terminou,
          // para o "continue" seguinte retomar dali (um 1º turno parado assim perdia a sessão e recomeçava de um resumo).
          if (e.code === 'conta_limite' && firstDeltaAt && e.sessionId && key) sessions.put(key, { sessionId: e.sessionId, cwd: profile.cwd, sysHash: hash, seen: convoCount(messages) + 1, contaId: conta.id });
          throw e;
        }
      }
      } finally { if (mcpModulos) fs.rm(mcpModulos, { force: true }, () => {}); if (profile.lateral) aoLado.limpar(copias, cwd, origem); }
      usedKey = key; usedProfile = profile; contaUsada = conta;
      return out;
    };

    let out;
    try {
      // Freio de conversas: sem folga de memória na box, o turno do app espera a vez (o SSE abre já, para o aviso aparecer e o ping manter a conexão).
      if (live && model !== 'whatsapp') await esperarFolga({ avisar: (motivo) => { startSse(); avisar('Sua box', 'a fila de espera', motivo, 'espera'); }, signal: abort.signal, res });
      for (let i = 0; i < attempts.length; i++) {
        const name = attempts[i];
        const next = attempts[i + 1];
        used = name; mcpsGuardados = null;
        try {
          if (MODELS[name]) out = await runClaudeProvider(name);
          else { resumed = false; usedKey = null; usedProfile = null; out = await providers.openaiCompletion({ provider: providers.byName(provedores, name), env, messages, signal: abort.signal, onDelta, convId }); }
          break;
        } catch (e) {
          // Já saiu texto para o cliente, não há próximo, ou o agente foi cortado pelo limite do turno no meio do trabalho: o erro é definitivo.
          if (!providers.tentaOProximo({ code: e.code, saiuTexto: Boolean(firstDeltaAt), usouFerramenta, haProximo: next !== undefined })) throw e;
          log(`${name} falhou (${e.code || '?'}: ${e.message}); caindo para ${next}`);
          const note = { from: name, to: next, reason: e.message };
          if (headersSent) res.write(`data: ${JSON.stringify(providers.fallbackChunk(id, created, next, note.from, note.to, note.reason))}\n\n`);
          else pendingNotes.push(note);
        }
      }
    } catch (e) {
      if (heartbeat) clearInterval(heartbeat);
      if (e.code === 'aborted') { log(`abortado pelo cliente após ${Date.now() - t0} ms`); try { res.end(); } catch (_) {} return; }
      log(`erro: ${e.code || '?'} ${e.message}${e.stderr ? ` | stderr: ${e.stderr.slice(-300).replace(/\s+/g, ' ')}` : ''}`);
      if (headersSent) {
        // O texto "[erro …]" segue igual (app antigo); o app novo lê o código e, no limite, a hora em que vale tentar de novo.
        const fim = chunk(id, created, used, { content: `\n\n[erro ${used}: ${e.message}]` }, 'stop');
        const volta = e.code === 'conta_limite' ? voltaDoLimite(e.resets) : null;
        fim.x_meu_bot = { erro: { code: e.code || 'cli_failed', ...(volta === null ? {} : { resets: volta }) } };
        res.write(`data: ${JSON.stringify(fim)}\n\n`);
        res.write('data: [DONE]\n\n'); res.end(); return;
      }
      // WhatsApp sem nenhum provedor: marca para o plugin de pausa segurar as próximas mensagens (silêncio para o contato).
      if (model === 'whatsapp') semClaudeCaiu(e.message);
      const status = e.code === 'auth' ? 401 : 503;
      return json(res, status, { error: { message: e.message, type: e.code === 'auth' ? 'authentication_error' : 'server_error', code: e.code || 'cli_failed' } }, { 'X-Session-Resumed': 'false' });
    }

    // Um turno do WhatsApp respondido prova que o Claude voltou, sem esperar a sonda.
    if (model === 'whatsapp') semClaudeVoltou();
    if (usedKey && out.sessionId) sessions.put(usedKey, { sessionId: out.sessionId, cwd: usedProfile.cwd, sysHash: hash, seen: convoCount(messages) + 1, contaId: contaUsada ? contaUsada.id : 'padrao' });
    if (contaUsada !== null) { ultimaConta = contaUsada.id; algumaRespondeu = true; if (contaUsada.global) contas.rodizioMudou(); }
    log(`${used}${used !== model ? ` (fallback de ${model})` : ''}${contaUsada ? ` conta=${contaUsada.id}` : ''} ${live ? 'live' : stream ? 'stream' : 'json'} resumed=${resumed} first_delta_ms=${firstDeltaAt ? firstDeltaAt - t0 : '-'} total_ms=${Date.now() - t0} chars=${out.text.length} deltas=${out.deltas}`);
    // Fora do Claude Code não há .jsonl: o diário é a transcrição desta conversa na máquina.
    if (!MODELS[used] && convId) appendAppTranscript(convId, messages, model, used, out.text);

    if (live) {
      startSse(); soltarMcps();
      if (!out.deltas) res.write(`data: ${JSON.stringify(chunk(id, created, used, { content: out.text }))}\n\n`);
      clearInterval(heartbeat);
      res.write(`data: ${JSON.stringify(chunk(id, created, used, {}, 'stop'))}\n\n`);
      res.write(`data: ${JSON.stringify(usageChunk(id, created, used, out.usage))}\n\n`);
      res.write('data: [DONE]\n\n'); res.end(); return;
    }
    const extra = { 'X-Session-Resumed': resumed ? 'true' : 'false', 'X-Provider': used };
    if (stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', ...extra });
      res.write(`data: ${JSON.stringify(chunk(id, created, used, { role: 'assistant', content: '' }))}\n\n`);
      for (const n of pendingNotes.splice(0)) res.write(`data: ${JSON.stringify(providers.fallbackChunk(id, created, used, n.from, n.to, n.reason, n.tipo))}\n\n`);
      res.write(`data: ${JSON.stringify(chunk(id, created, used, { content: out.text }))}\n\n`);
      res.write(`data: ${JSON.stringify(chunk(id, created, used, {}, 'stop'))}\n\n`);
      res.write('data: [DONE]\n\n'); res.end(); return;
    }
    json(res, 200, {
      id, object: 'chat.completion', created, model: used,
      choices: [{ index: 0, message: { role: 'assistant', content: out.text }, finish_reason: 'stop' }],
      usage: usageObj(out.usage),
      ...(pendingNotes.length ? { x_meu_bot: { fallback: pendingNotes[pendingNotes.length - 1] } } : {}),
    }, extra);
  };

  // Lock por conversa+modelo pedido: dois turnos da mesma conversa não correm em paralelo.
  const lockKey = convId ? `${(MODELS[model] && MODELS[model].sessao) || model}:${convId}` : null;
  // A pergunta ao lado (lateral.js) precisa saber se a conversa está no meio de um turno.
  const rodar = convId ? async () => { aoLado.comecou(convId); try { return await run(); } finally { aoLado.terminou(convId); } } : run;
  // Desfazer (desfazer.js): foto da pasta de trabalho antes e depois. Turno sem o pedido do app (WhatsApp, tarefa) só conta
  // como "ao mesmo tempo": o que mudou enquanto ele rodava pode não ser da resposta.
  const mexeNaPasta = attempts.some((n) => MODELS[n] && MODELS[n].bypass && MODELS[n].cwd === AGENT_WORKSPACE);
  const comFoto = !mexeNaPasta ? rodar : async () => {
    const fim = await arquivos.comecar(req.headers['x-meu-bot-desfazer'] || null);
    // Parado pela pessoa: a CLI ainda grava por um instante ao fechar, e a foto de depois espera por isso.
    try { if (res.destroyed) return; return await rodar(); } finally { if (res.writableEnded && !res.destroyed) fim(); else setTimeout(fim, 1500); }
  };
  if (lockKey) return sessions.withLock(lockKey, comFoto);
  return comFoto();
}

/** Pedidos de chat em andamento: o app só reinstala o backend (que reinicia o serviço) com zero. */
let chatsAtivos = 0;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health' && req.method === 'GET') return json(res, 200, { ok: true, models: listedModels().map((m) => m.id), ativos: chatsAtivos, esperando: filaDeFolga.esperando, appMinima: appMinima(), ...(vigia.ultima ? { maquina: vigia.ultima } : {}), ...(vigiaCota.ultima ? { cota: vigiaCota.ultima } : {}) });
  if (!authOk(req)) return json(res, 401, { error: { message: 'chave inválida', type: 'authentication_error', code: 'invalid_api_key' } });
  if (url.pathname === '/v1/meu-bot/escrever' && req.method === 'POST' && papelDe(req) !== 'agente') return rotaEscrever(req, res);
  if (url.pathname === '/v1/meu-bot/tarefa' && req.method === 'POST' && papelDe(req) !== 'agente') return rotaEscrever(req, res, tarefaDeModulo);
  // Módulos de produto (MODULOS_KEY): fora a escrita, só a rota de aviso. Manda texto (e um arquivo) pelo WhatsApp da máquina ao dono
  // ou a um número; quem decide o destino é a opção do módulo, gravada pela pessoa no app.
  if (papelDe(req) === 'modulo') {
    // A página de um módulo pergunta se ele vale nesta máquina (só informa; quem trava é o turno) e o nível do WhatsApp.
    if (url.pathname === '/v1/meu-bot/modulo-acesso' && req.method === 'GET') {
      const lic = ensureLicense();
      // `teste` e `ate`: a página avisa que o período de teste do Pro está valendo, ou que acabou.
      return json(res, 200, { liberado: licenca.moduloOk(lic, String(url.searchParams.get('produto') || '')), teste: lic.status === 'trialing', ate: lic.expiresAt ?? lic.trialEnd, nivelWhatsapp: nivel.nivelAtual() });
    }
    if (url.pathname !== '/v1/meu-bot/avisar' || req.method !== 'POST') return json(res, 403, { error: { message: 'a chave dos módulos só abre /v1/meu-bot/avisar, /v1/meu-bot/escrever, /v1/meu-bot/tarefa e /v1/meu-bot/modulo-acesso', type: 'permission_error' } });
    let b; try { b = JSON.parse(await readBody(req, 64 * 1024)); } catch (_) { return json(res, 400, { error: { message: 'JSON inválido', type: 'invalid_request_error' } }); }
    const texto = typeof b.texto === 'string' ? b.texto.trim().slice(0, 4000) : '';
    const para = typeof b.para === 'string' ? b.para.replace(/\D/g, '') : '';
    const midia = typeof b.midia === 'string' ? b.midia : '';
    if (texto === '' && midia === '') return json(res, 400, { error: { message: 'texto ou midia', type: 'invalid_request_error' } });
    if (para !== '' && !/^\d{10,15}$/.test(para)) return json(res, 400, { error: { message: 'para: número com DDI e DDD', type: 'invalid_request_error' } });
    if (midia !== '' && !(path.isAbsolute(midia) && path.normalize(midia).startsWith(`${os.homedir()}/`) && fs.existsSync(midia))) return json(res, 400, { error: { message: 'midia: arquivo dentro do HOME', type: 'invalid_request_error' } });
    const ok = await sendWhatsapp({ texto, para: para || null, midia: midia || null });
    log(`aviso de módulo ${ok ? 'enviado' : 'falhou'}${para ? ` para +${para.slice(0, 4)}…` : ' ao dono'}${midia ? ' com arquivo' : ''}`);
    return json(res, ok ? 200 : 502, { ok });
  }
  // Status line do app: conta e limites do Claude Code desta máquina. O cache de limites é renovado aqui
  // quando está velho (o claude -p não roda a status line); o motivo de não renovar vai ao log quando muda.
  if (url.pathname === '/v1/meu-bot/status' && req.method === 'GET') {
    // A conta descrita é a que respondeu por último (ou a que responderia agora): e-mail e limites dela.
    const c = (algumaRespondeu ? contas.conta(ultimaConta) : null) || contas.escolher({ permitirAviso: true, preferir: ultimaConta }) || contas.conta('padrao');
    // O app manda o modelo que a pessoa escolheu: o nome e o "em uso" da resposta são os do turno que ele faria agora.
    const pedidoStatus = modeloClaude.lerPedido(req.headers['x-meu-bot-claude-model']);
    Promise.all([atualizarUsoPelaApi(c), c.global ? contas.atualizarRodizio() : null]).then(([why]) => {
      if (why !== lastLimitsWhy) { lastLimitsWhy = why; if (why !== 'fresh') log(`limites da conta ${c.id}: ${why}`); }
      json(res, 200, { claude: c.global ? statusGlobal() : contas.porChave() ? statusChave() : readClaudeStatus(os.homedir(), contas.configDir(c)), model: currentModelLabel(c, pedidoStatus), modelos: modelosParaOApp(c, pedidoStatus), esforcos: esforcoClaude.cliTemEsforco(CLAUDE_VERSION) ? esforcoClaude.NIVEIS : [], lateral: true, perguntas: !perguntasQuebradas && perguntas.cliTemPerguntas(CLAUDE_VERSION), providers: provedoresAgora().map((p) => ({ name: p.name, type: p.type, available: p.available, reserva: p.reserva !== false, ...(p.rotulo ? { rotulo: p.rotulo } : {}), ...(p.modulo ? { modulo: p.modulo } : {}) })), contas: contas.resumo(c.id), cota: vigiaCota.ultima });
    });
    return;
  }
  // Os MCPs do agente agora (mcps-agora.js): a lista do contador da linha de uso do app. 200 com `erro`: o backendJson do
  // app só lê o corpo de um 200, e ele fica com a lista da última resposta.
  if (url.pathname === '/v1/meu-bot/mcps' && req.method === 'GET') {
    if (papelDe(req) !== 'app') return json(res, 403, { error: { message: 'só o app pergunta pelos MCPs', type: 'permission_error' } });
    const nome = url.searchParams.get('perfil') || 'agente';
    if (!Object.prototype.hasOwnProperty.call(MODELS, nome) || MODELS[nome].oculto || MODELS[nome].nivel) return json(res, 404, { error: { message: `perfil desconhecido: ${nome}`, type: 'invalid_request_error', code: 'model_not_found' } });
    try { return json(res, 200, await mcpsDoPerfil(req, nome)); }
    catch (e) { log(`mcps do ${nome}: ${e.code || '?'} ${mcpsAgora.motivoLimpo(e.message)}`); return json(res, 200, { erro: e.code || 'cli' }); }
  }
  // Espaço da conta (Configurações › Espaço): a cota relida agora (`fresco=1` ignora o cache de 30 s, depois de apagar algo).
  if (url.pathname === '/v1/meu-bot/cota' && req.method === 'GET') { lerCota({ forcar: url.searchParams.get('fresco') === '1' }).then((c) => json(res, 200, { cota: c })); return; }
  // Contas do Claude desta máquina (contas-claude.js): listar, criar (pasta isolada com o histórico compartilhado),
  // ajustar, remover, "usar agora", conferir o login e os limiares do rodízio. O app roda o
  // `claude auth login` na pasta que o POST devolve.
  // `eventos`: trocas feitas fora do backend (porteiro do claude: WhatsApp pelo OpenClaw, Terminal), as 20 últimas.
  if (url.pathname === '/v1/meu-bot/contas-claude' && req.method === 'GET') { await contas.atualizarRodizio(); return json(res, 200, { ...contas.listar(), eventos: contas.eventos(20) }); }
  if (url.pathname.startsWith('/v1/meu-bot/contas-claude') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    let p = {};
    if (req.method !== 'DELETE') { try { p = JSON.parse(await readBody(req, 16 * 1024) || '{}'); } catch (_) { return json(res, 400, { error: { message: 'JSON inválido', type: 'invalid_request_error' } }); } }
    const erro = (e) => json(res, 400, { error: { message: e.message, type: 'invalid_request_error' } });
    try {
      if (url.pathname === '/v1/meu-bot/contas-claude' && req.method === 'POST') {
        const c = contas.criar(typeof p.rotulo === 'string' ? p.rotulo : '', { doPlano: p.doPlano === true });
        auditar('conta-claude.criada', c.rotulo);
        return json(res, 200, { conta: contas.vista(c), ...contas.listar() });
      }
      if (url.pathname === '/v1/meu-bot/contas-claude/limiares' && req.method === 'PUT') { contas.definirLimiares(p); return json(res, 200, contas.listar()); }
      // As contas a mais: o app diz quais ficam pausadas (o plano acabou, ou o módulo está desligado nesta máquina); as outras voltam.
      if (url.pathname === '/v1/meu-bot/contas-claude/pausadas' && req.method === 'PUT') {
        const n = contas.pausar(p.ids);
        if (n > 0) auditar('conta-claude.plano', `${n} conta(s)`);
        return json(res, 200, contas.listar());
      }
      // A ordem manual acabou (responde sempre a conta com mais folga): o app de antes ainda chama, e recebe a lista como está.
      if (url.pathname === '/v1/meu-bot/contas-claude/ordem' && req.method === 'PUT') return json(res, 200, contas.listar());
      // O super admin tira uma conta do rodízio do Claude Code Global pelo número dela ("Conta 3"). Quem decide se
      // este usuário pode é o intermediário (o que a conta-api disse à máquina); aqui o pedido só passa adiante.
      const tira = req.method === 'DELETE' ? /^\/v1\/meu-bot\/contas-claude\/rodizio\/([1-9]\d{0,2})$/.exec(url.pathname) : null;
      if (tira !== null) {
        const r = await contas.tirarDoRodizio(Number(tira[1]));
        if (!r.ok) return json(res, r.status >= 400 && r.status < 600 ? r.status : 502, { error: { message: r.mensagem, type: 'invalid_request_error', code: r.codigo } });
        auditar('conta-claude.tirada-do-rodizio', `Conta ${r.n}`);
        return json(res, 200, { ...contas.listar(), tirada: { n: r.n } });
      }
      // "Conferir tudo" do super admin: o intermediário relê o uso de todas as contas do rodízio (quem decide se este
      // usuário pode é ele) e, de quebra, as contas daqui com login são relidas também. A lista volta com os números novos.
      if (url.pathname === '/v1/meu-bot/contas-claude/rodizio/conferir' && req.method === 'POST') {
        const r = await contas.conferirRodizio();
        if (!r.ok) return json(res, r.status >= 400 && r.status < 600 ? r.status : 502, { error: { message: r.mensagem, type: 'invalid_request_error', code: r.codigo } });
        let conferidas = r.conferidas; let falhas = r.falhas;
        for (const c of contas.listar().contas) {
          if (c.global || !c.logada) continue;
          contas.conferir(c.id);
          const why = await atualizarUsoPelaApi(contas.conta(c.id), 0);
          if (why === 'updated' || why === 'fresh') conferidas++; else falhas++;
        }
        auditar('conta-claude.rodizio-conferido', `${conferidas} conta(s)`);
        return json(res, 200, { ...contas.listar(), conferido: { conferidas, falhas } });
      }
      const m = /^\/v1\/meu-bot\/contas-claude\/(padrao|c-[a-f0-9]{8})(?:\/(usar-agora|conferir|compartilhar))?$/.exec(url.pathname);
      if (m === null) return json(res, 404, { error: { message: 'conta inválida', type: 'invalid_request_error' } });
      const c = contas.conta(m[1]);
      if (c === null) return json(res, 404, { error: { message: 'conta não existe', type: 'invalid_request_error' } });
      if (m[2] === 'usar-agora' && req.method === 'POST') { contas.usarAgora(c.id); auditar('conta-claude.usar-agora', c.rotulo); return json(res, 200, contas.listar()); }
      if (m[2] === 'conferir' && req.method === 'POST') { contas.conferir(c.id); await atualizarUsoPelaApi(c, 0); return json(res, 200, contas.listar()); }
      // A conta que a pessoa acabou de logar vai para o rodízio do Claude Code Global e passa a atender todos (só o
      // admin a tira de lá). Aceita, ela sai daqui; recusada, fica como estava e o motivo vai para a tela.
      if (m[2] === 'compartilhar' && req.method === 'POST') {
        const r = await contas.entregar(c.id, { descartar: !!p && p.descartar === true });
        if (!r.ok) return json(res, r.status >= 400 && r.status < 600 ? r.status : 502, { error: { message: r.mensagem, type: 'invalid_request_error', code: r.codigo, ...(r.descartada ? { descartada: true } : {}) } });
        auditar('conta-claude.no-rodizio', r.n !== null ? `Conta ${r.n}` : c.rotulo);
        return json(res, 200, { ...contas.listar(), entregue: { n: r.n, ...(r.aviso ? { aviso: r.aviso } : {}) } });
      }
      if (m[2] === undefined && req.method === 'PATCH') { contas.atualizar(c.id, p); return json(res, 200, contas.listar()); }
      if (m[2] === undefined && req.method === 'DELETE') { contas.remover(c.id); auditar('conta-claude.removida', c.rotulo); return json(res, 200, contas.listar()); }
      return json(res, 404, { error: { message: `rota desconhecida: ${req.method} ${url.pathname}`, type: 'invalid_request_error' } });
    } catch (e) { return erro(e); }
  }
  if (url.pathname === '/v1/models' && req.method === 'GET') {
    return json(res, 200, { object: 'list', data: listedModels() });
  }
  // O app se apresenta: qual Mac está usando esta máquina. Novo → aviso à pessoa (WhatsApp/e-mail) e registro.
  if (url.pathname === '/v1/meu-bot/hello' && req.method === 'POST') {
    let m;
    try { m = JSON.parse(await readBody(req, 64 * 1024) || '{}'); } catch (_) { return json(res, 400, { error: { message: 'JSON inválido', type: 'invalid_request_error' } }); }
    const ok = m && /^[a-f0-9]{12}$/.test(m.id) && [m.name, m.user, m.platform, m.app].every((v) => typeof v === 'string' && MACHINE_FIELD_RE.test(v))
      && (m.produto === undefined || (typeof m.produto === 'string' && /^meu-bot(-[a-z0-9-]{1,30})?$/.test(m.produto)))
      && (m.conta === undefined || (typeof m.conta === 'string' && /^[^@\s]{1,64}@[^@\s]{1,120}$/.test(m.conta)));
    if (!ok) return json(res, 400, { error: { message: 'máquina inválida', type: 'invalid_request_error' } });
    const r = await announceMachine({ id: m.id, name: m.name, user: m.user, platform: m.platform, app: m.app, produto: m.produto });
    anotarAbertura(m);
    return json(res, 200, { ...r, appMinima: appMinima() });
  }
  // Licença e devices da conta: o app mostra o próprio painel (plano/status/membro desde) e a tabela de máquinas.
  if (url.pathname === '/v1/meu-bot/license' && req.method === 'GET') return json(res, 200, licenseView());
  // CRM próprio (meu-bot-crm): extensão do Gmail (pelo app), agente (crm.mjs), job do WhatsApp e importador.
  // O Financeiro saiu do backend (issue #312): é o módulo Finanças, com serviço próprio na máquina. Quem ainda chama aqui
  // (um plugin antigo que ficou instalado) recebe a frase que diz onde ele está.
  if (url.pathname.startsWith('/v1/finance/') || url.pathname === '/v1/finance') return json(res, 409, { error: { code: 'finance_modulo', type: 'invalid_request_error', message: 'o Financeiro desta máquina agora é o módulo Finanças: ligue-o e abra-o pela página Módulos do meu-bot' } });
  if (url.pathname.startsWith('/v1/crm/') || url.pathname === '/v1/crm') { crmApi().handle(req, res, url, papelDe(req)).catch((e) => { log(`crm falhou: ${e.stack || e.message}`); if (!res.headersSent) json(res, 500, { error: { message: e.message, type: 'server_error' } }); }); return; }
  // Mensagens do suporte para o chat da pessoa (suporte-mensagens.js): o admin acrescenta por SSH; só o app lê e confirma
  // (o agente da máquina e os módulos não: não é deles saber nem marcar o que o suporte escreveu).
  if (url.pathname === '/v1/meu-bot/suporte-mensagens' || url.pathname === '/v1/meu-bot/suporte-mensagens/entregue') {
    if (papelDe(req) !== 'app') return json(res, 403, { error: { message: 'só o app lê as mensagens do suporte', type: 'permission_error' } });
    const cx = suporteMensagens.caixa(MEU_BOT_DIR);
    if (url.pathname === '/v1/meu-bot/suporte-mensagens' && req.method === 'GET') {
      const conv = url.searchParams.get('conv') || '';
      if (conv !== '' && !suporteMensagens.CONV_RE.test(conv)) return json(res, 400, { error: { message: 'conv inválido', type: 'invalid_request_error' } });
      return json(res, 200, { mensagens: cx.listar(conv || undefined) });
    }
    if (url.pathname === '/v1/meu-bot/suporte-mensagens/entregue' && req.method === 'POST') {
      let b;
      try { b = JSON.parse(await readBody(req, 64 * 1024) || '{}'); } catch (_) { return json(res, 400, { error: { message: 'JSON inválido', type: 'invalid_request_error' } }); }
      try { return json(res, 200, { ok: true, marcadas: cx.entregar(Array.isArray(b.ids) ? b.ids.slice(0, 200) : []) }); } catch (e) { return json(res, 500, { error: { message: e.message, type: 'server_error' } }); }
    }
    return json(res, 405, { error: { message: 'método não aceito', type: 'invalid_request_error' } });
  }
  // Desfazer o que uma resposta mexeu: GET diz o que mudou (ou a diferença de um arquivo), POST desfaz ou refaz.
  if (url.pathname === '/v1/meu-bot/desfazer' && (req.method === 'GET' || req.method === 'POST')) {
    if (papelDe(req) !== 'app') return json(res, 403, { error: { message: 'só o app desfaz', type: 'permission_error' } });
    try {
      if (req.method === 'GET') { const turno = url.searchParams.get('turno'), arquivo = url.searchParams.get('arquivo'); return json(res, 200, arquivo === null ? await arquivos.ver(turno) : await arquivos.diferenca(turno, arquivo)); }
      let p; try { p = JSON.parse(await readBody(req, 16 * 1024) || '{}'); } catch (_) { return json(res, 400, { error: { message: 'JSON inválido', type: 'invalid_request_error' } }); }
      return json(res, 200, await arquivos.aplicar(p.turno, p.refazer === true));
    } catch (e) {
      // 200 com `erro`: o backendJson do app só lê o corpo de um 200, e a frase é para a pessoa.
      const dela = ['pedido', 'sumiu', 'ocupado'].includes(e.code); if (!dela) log(`desfazer: ${e.message}`);
      return json(res, 200, { erro: dela ? e.message : 'não deu para mexer nos arquivos agora' });
    }
  }
  // Resposta a uma pergunta com opções (perguntas.js): as escolhas da pessoa, ou `pular` quando ela fecha o cartão.
  if (url.pathname === '/v1/meu-bot/pergunta' && req.method === 'POST') {
    if (papelDe(req) !== 'app') return json(res, 403, { error: { message: 'só o app responde às perguntas', type: 'permission_error' } });
    let p; try { p = JSON.parse(await readBody(req, 64 * 1024) || '{}'); } catch (_) { return json(res, 400, { error: { message: 'JSON inválido', type: 'invalid_request_error' } }); }
    // 200 com `erro`: o backendJson do app só lê o corpo de um 200, e a frase é para a pessoa.
    return json(res, 200, perguntasEsperando.responder(p !== null && typeof p === 'object' ? p.id : null, p));
  }
  if (url.pathname === '/v1/meu-bot/alerts' && req.method === 'GET') return json(res, 200, alertPrefs());
  if (url.pathname === '/v1/meu-bot/alerts' && req.method === 'PUT') {
    let p;
    try { p = JSON.parse(await readBody(req, 16 * 1024) || '{}'); } catch (_) { return json(res, 400, { error: { message: 'JSON inválido', type: 'invalid_request_error' } }); }
    writeJson(ALERTS_FILE, { whatsapp: p.whatsapp !== false });
    return json(res, 200, { ok: true, ...alertPrefs() });
  }
  // A pessoa excluiu a conversa no app: a transcrição do Claude Code desta máquina vai junto (nos dois perfis),
  // e o mapa esquece a sessão. Mantém o histórico da máquina só com o que ainda existe no app.
  // "Copiar referência" no app: a sessão do Claude Code (o .jsonl nesta máquina) por trás da conversa, por perfil.
  if (url.pathname === '/v1/meu-bot/session' && req.method === 'GET') {
    const convId = url.searchParams.get('conv') || '';
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(convId)) return json(res, 400, { error: { message: 'conv inválido', type: 'invalid_request_error' } });
    const out = [];
    for (const name of Object.keys(MODELS)) {
      const entry = sessions.get(`${name}:${convId}`);
      if (!entry || !entry.sessionId || !entry.cwd) continue;
      out.push({ profile: name, sessionId: entry.sessionId, cwd: entry.cwd, file: path.join(sessions.projectDir(entry.cwd), `${entry.sessionId}.jsonl`) });
    }
    // Diário (outro provedor, Hermes): a conversa tem arquivo aqui mesmo sem sessão do Claude Code.
    if (fs.existsSync(appConvFile(convId))) out.push({ profile: 'app', sessionId: convId, cwd: APP_CONVERSAS, file: appConvFile(convId) });
    return json(res, 200, { sessions: out });
  }
  if (url.pathname === '/v1/meu-bot/session' && req.method === 'DELETE') {
    const convId = url.searchParams.get('conv') || '';
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(convId)) return json(res, 400, { error: { message: 'conv inválido', type: 'invalid_request_error' } });
    let removed = 0;
    // O mapa só lembra a sessão por horas (TTL): o app manda as que guardou, e elas saem das pastas dos perfis.
    const pedidas = (url.searchParams.get('sessoes') || '').split(',').filter((s) => /^[A-Za-z0-9-]{8,80}$/.test(s)).slice(-100);
    const pastas = new Set(Object.values(MODELS).map((m) => m.cwd).filter(Boolean).map((c) => sessions.projectDir(c)));
    for (const id of pedidas) for (const pasta of pastas) { try { fs.unlinkSync(path.join(pasta, `${id}.jsonl`)); removed++; } catch (_) { /* não é desta pasta */ } }
    for (const name of Object.keys(MODELS)) {
      const key = `${name}:${convId}`;
      const entry = sessions.get(key);
      if (!entry) continue;
      try { fs.unlinkSync(path.join(sessions.projectDir(entry.cwd), `${entry.sessionId}.jsonl`)); removed++; } catch (_) { /* já não havia */ }
      sessions.del(key);
    }
    try { fs.unlinkSync(appConvFile(convId)); removed++; } catch (_) { /* sem diário */ }
    if (removed) log(`conversa ${convId}: ${removed} transcrição(ões) apagada(s) a pedido do app`);
    return json(res, 200, { removed, pedidas: pedidas.length });
  }
  if (url.pathname === '/v1/chat/completions' && req.method === 'POST') {
    chatsAtivos += 1; res.once('close', () => { chatsAtivos -= 1; });
    // Limite de devices: um device "pending" (passou do limite, aguarda o admin) não usa o agente ainda.
    const devId = String(req.headers['x-device-id'] || '');
    if (/^[a-f0-9]{12}$/.test(devId)) {
      const entry = (readJson(MACHINES_FILE, {}) || {})[devId];
      if (entry && licenca.deviceStatus(entry) === 'pending') {
        return json(res, 403, { error: { message: 'este computador passou do limite de devices do plano: adicione um device na conta ou peça ao admin', type: 'forbidden', code: 'device_pending' } });
      }
    }
    chatCompletions(req, res).catch((e) => { log(`falha inesperada: ${e.stack || e.message}`); if (!res.headersSent) json(res, 500, { error: { message: e.message, type: 'server_error' } }); else { try { res.end(); } catch (_) {} } });
    return;
  }
  json(res, 404, { error: { message: `rota desconhecida: ${req.method} ${url.pathname}`, type: 'invalid_request_error' } });
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 70000;
server.requestTimeout = 0;
// Na subida: migra a licença de antes de 22 out (personalizado/meu-bot-crm) antes que o job do CRM a leia crua.
try { ensureLicense(); } catch (e) { log(`licença: ${e.message}`); }
// O backend reiniciou no meio de uma queda: a marca ainda vale, a sonda continua.
if (semClaude.estado()) sondaSemClaude.ligar();
server.listen(PORT, HOST, () => log(`ouvindo em http://${HOST}:${PORT} modelos=${listedModels().map((m) => m.id).join(',')} fallback=${provedoresAgora().map((p) => `${p.name}${p.available ? '' : '(indisponível)'}`).join('→')} claude=${CLAUDE_BIN} workspace=${WORKSPACE} auth=${KEY ? 'bearer' : 'DESLIGADA'}`));

/**
 * Vigia da máquina (saude-maquina.js): memória, swap, disco do HOME, atraso do event loop e a própria box (o cgroup
 * da fatia deste usuário, lido de /proc/self/cgroup) a cada 30 s; o resultado vai no /health (`maquina`) e os avisos
 * pelo mesmo caminho do "Mac novo" (alertas.json, só WhatsApp). Os horários dos últimos avisos ficam em
 * saude-avisos.json (o intervalo de 6 h vale depois de reiniciar; a chave `cota` é do vigia da cota, abaixo). Testes:
 * MEU_BOT_VIGIA_MEM_PCT=100 faz a memória parecer sempre abaixo do limite; MEU_BOT_VIGIA_BOX_PCT=1 faz a box parecer
 * sempre no limite. Uma vez por dia, a faxina (faxina.js) dos arquivos que crescem.
 */
const SAUDE_AVISOS = path.join(MEU_BOT_DIR, 'saude-avisos.json');
const avisosGravados = readJson(SAUDE_AVISOS, {});
const memMinTeste = Number(ENV.MEU_BOT_VIGIA_MEM_PCT || process.env.MEU_BOT_VIGIA_MEM_PCT || '');
const boxPctTeste = Number(ENV.MEU_BOT_VIGIA_BOX_PCT || process.env.MEU_BOT_VIGIA_BOX_PCT || '');
const vigia = new saudeMaquina.Vigia({ ...(memMinTeste > 0 ? { memMinPct: memMinTeste } : {}), ...(boxPctTeste > 0 ? { boxPct: boxPctTeste } : {}) }, { ...avisosGravados, cota: undefined });
const vigiaCota = new cotaMod.VigiaCota(avisosGravados.cota && typeof avisosGravados.cota === 'object' ? avisosGravados.cota : {});
/** Os dois vigias dividem o arquivo: os tipos do vigia da máquina na raiz e os níveis da cota em `cota`. */
function gravarAvisos() { try { writeJson(SAUDE_AVISOS, { ...vigia.avisadoEm, cota: vigiaCota.avisado }); } catch (_) { /* sem disco: avisa mesmo assim */ } }
// Só para teste: MEU_BOT_BOX_DIR aponta para uma pasta com os arquivos do cgroup (memory.current, memory.stat…), no lugar da fatia de verdade.
const BOX_DIR = ENV.MEU_BOT_BOX_DIR || process.env.MEU_BOT_BOX_DIR || (() => { try { const p = saudeMaquina.caminhoDaBox(fs.readFileSync('/proc/self/cgroup', 'utf8')); return p ? `/sys/fs/cgroup${p}` : null; } catch (_) { return null; } })();
function lerBoxAgora() {
  if (BOX_DIR === null) return null;
  const ler = (f) => { try { return fs.readFileSync(`${BOX_DIR}/${f}`, 'utf8'); } catch (_) { return ''; } };
  return saudeMaquina.lerBox({ current: ler('memory.current'), stat: ler('memory.stat'), high: ler('memory.high'), max: ler('memory.max'), swapCurrent: ler('memory.swap.current'), events: ler('memory.events'), pressure: ler('memory.pressure'), cpuPressure: ler('cpu.pressure'), cpuStat: ler('cpu.stat') });
}
/**
 * Freio de conversas (saude-maquina.js, FilaDeFolga): o turno do app que chega com a box sem folga de memória espera a
 * vez, com aviso na conversa, em vez de começar e travar as que já rodam; com nenhuma em andamento, passa. O WhatsApp fica de fora (um turno por vez, e
 * o contato não vê aviso). Quantas esperam vai no /health (`esperando`). Só para teste: MEU_BOT_FREIO_CONFERIR_MS.
 */
const freioConferirMs = Number(ENV.MEU_BOT_FREIO_CONFERIR_MS || process.env.MEU_BOT_FREIO_CONFERIR_MS || '') || saudeMaquina.FREIO.conferirMs;
const filaDeFolga = new saudeMaquina.FilaDeFolga(() => lerBoxAgora());
setInterval(() => { if (filaDeFolga.esperando > 0) filaDeFolga.passo(Date.now()); }, freioConferirMs).unref();
async function esperarFolga({ avisar, signal, res }) {
  const p = filaDeFolga.entrar(Date.now());
  let fim = p.fim;
  if (p.espera) {
    log(`freio: conversa na fila (${filaDeFolga.esperando} esperando memória na box)`);
    avisar(p.motivo);
    const aoAbortar = () => p.sair(Object.assign(new Error('abortado pelo cliente na fila do freio'), { code: 'aborted' }));
    if (signal.aborted) aoAbortar(); else signal.addEventListener('abort', aoAbortar, { once: true });
    try { const r = await p.promessa; fim = r.fim; log(`freio: conversa liberada depois de ${Math.round(r.esperouMs / 1000)} s na fila`); }
    finally { signal.removeEventListener('abort', aoAbortar); }
  }
  // A conversa conta como em andamento até a resposta fechar (terminou, deu erro ou a pessoa fechou).
  if (res.destroyed || res.writableEnded) fim(); else res.once('close', fim);
}
const atraso = require('node:perf_hooks').monitorEventLoopDelay({ resolution: 50 });
atraso.enable();
function lerSaude() {
  let mem = null;
  try { mem = saudeMaquina.lerMeminfo(fs.readFileSync('/proc/meminfo', 'utf8')); } catch (_) { /* fora do Linux */ }
  if (mem === null) return;
  let disco = null;
  try { disco = saudeMaquina.discoLivrePct(fs.statfsSync(os.homedir())); } catch (_) { /* Node sem statfs */ }
  const lagMs = Math.round(atraso.max / 1e6); atraso.reset();
  const box = lerBoxAgora();
  const { avisar } = vigia.registrar({ ...mem, discoLivrePct: disco, lagMs, box, em: new Date().toISOString() });
  if (avisar.length === 0) return;
  gravarAvisos();
  const prefs = alertPrefs();
  for (const a of avisar) {
    const text = `meu-bot: ${a.texto}`;
    log(`vigia: ${a.tipo}: ${a.texto}`);
    auditar(`maquina.${a.tipo}`, a.tipo === 'box' && box ? `${box.anonMB}/${box.tetoMB === null ? 'sem teto' : `${box.tetoMB} MB`}, psi mem ${box.psiMem60}% cpu ${box.psiCpu60}%` : a.tipo === 'disco' ? `${disco}% livre` : a.tipo === 'lag' ? `${lagMs} ms` : `${mem.memLivreMB}/${mem.memTotalMB} MB`);
    (prefs.whatsapp ? sendWhatsappSelf(text) : Promise.resolve(null)).then((r) => log(`vigia: aviso ${a.tipo} whatsapp=${r}`));
  }
}

/**
 * Vigia da cota (cota.js): a cota de disco desta conta (`quota -wu`, como a pessoa) e o que ocupa (du de uma lista fixa
 * de pastas), a cada 10 min e nunca com uma resposta em andamento; avisa o dono pelo WhatsApp ao cruzar 80, 95 e 100%,
 * uma vez por cruzamento (rearma 5 pontos abaixo), com o que ocupa, como liberar e como ter mais (o link de pagamento
 * da licença, se houver). O resultado vai no /health e no /v1/meu-bot/status (`cota`) e em GET /v1/meu-bot/cota.
 * A cota macia é o limite que a pessoa vê; a dura (folga de 10%, 7 dias) é o que deixa este aviso ainda sair.
 */
let lendoCota = null;
function lerCota({ forcar = false } = {}) {
  if (lendoCota !== null) return lendoCota;
  const u = vigiaCota.ultima;
  if (!forcar && u !== null && Date.now() - Date.parse(u.em) < 30_000) return Promise.resolve(u);
  if (!forcar && chatsAtivos > 0) return Promise.resolve(u);
  const home = os.homedir();
  const exec = (cmd, args, timeout) => new Promise((resolve) => execFile(cmd, args, { timeout, maxBuffer: 1024 * 1024 }, (err, out) => resolve(err && !out ? null : String(out || ''))));
  lendoCota = (async () => {
    const q = cotaMod.lerQuota(await exec('quota', ['-wu', os.userInfo().username], 10_000));
    let leitura = null;
    if (q !== null) {
      const args = cotaMod.duArgs(home);
      const du = `${(await exec('nice', ['-n', '10', 'du', ...args.normal], 60_000)) || ''}\n${args.link.length > 1 ? (await exec('nice', ['-n', '10', 'du', ...args.link], 30_000)) || '' : ''}`;
      const limiteKb = cotaMod.limiteKbDe(q);
      const pct = cotaMod.pctDe(q.usadoKb, limiteKb);
      leitura = { usadoKb: q.usadoKb, limiteKb, hardKb: q.hardKb > 0 && q.hardKb !== limiteKb ? q.hardKb : null, pct, nivel: cotaMod.nivelDe(pct), grace: q.grace, itens: cotaMod.montarItens(cotaMod.lerDu(du), home, q.usadoKb), em: new Date().toISOString() };
    }
    let link = null; try { const lic = ensureLicense(); link = lic.pagamento && typeof lic.pagamento.link === 'string' && lic.pagamento.link !== '' ? lic.pagamento.link : null; } catch (_) { /* sem licença */ }
    const antes = JSON.stringify(vigiaCota.avisado);
    const { avisar } = vigiaCota.registrar(leitura, Date.now(), { link });
    // Grava também quando só rearmou (baixou 5 pontos): senão um reinício traria o nível velho e o próximo cruzamento passaria em silêncio.
    if (avisar.length > 0 || JSON.stringify(vigiaCota.avisado) !== antes) gravarAvisos();
    if (avisar.length > 0) {
      const prefs = alertPrefs();
      for (const a of avisar) {
        log(`cota: aviso ${a.nivel}: ${leitura.pct}% de ${cotaMod.fmtGb(leitura.limiteKb)}`);
        auditar('cota.aviso', `${leitura.pct}% de ${cotaMod.fmtGb(leitura.limiteKb)}`);
        (prefs.whatsapp ? sendWhatsappSelf(a.texto) : Promise.resolve(null)).then((r) => log(`cota: aviso ${a.nivel} whatsapp=${r}`));
      }
    }
    return vigiaCota.ultima;
  })().catch((e) => { log(`cota: não li a cota: ${e.message}`); return vigiaCota.ultima; }).finally(() => { lendoCota = null; });
  return lendoCota;
}
// Módulos de produto: onde está este backend e a chave das rotas de aviso e de escrita (0600, como o .env), para os serviços dos
// módulos (automações, vídeos) mandarem WhatsApp sem conhecer a pasta do backend.
if (MODULOS_KEY) { try { fs.mkdirSync(modulos.BASE, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(modulos.BASE, 'backend.json'), JSON.stringify({ url: `http://127.0.0.1:${PORT}`, chave: MODULOS_KEY }), { mode: 0o600 }); } catch (e) { log(`módulos: backend.json não gravado (${e.message})`); } }
setTimeout(lerSaude, 5000).unref();
setInterval(lerSaude, 30_000).unref();
setTimeout(() => { void lerCota(); }, 20_000).unref();
setInterval(() => { void lerCota(); }, 10 * 60_000).unref();
const faxinaDiaria = () => {
  arquivos.limpar().then((l) => { if (l) log(`faxina: ${l}`); }, (e) => log(`faxina: ${e.message}`));
  for (const f of faxinar({ eventos: [contas.EVENTOS], logs: [path.join(__dirname, 'backend.log'), path.join(os.homedir(), '.cache', 'meu-bot', 'vigia-gateway.log')] })) log(`faxina: ${f}`);
};
setTimeout(faxinaDiaria, 60_000).unref();
setInterval(faxinaDiaria, 24 * 3600_000).unref();

process.on('SIGTERM', () => { log('SIGTERM; encerrando'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
