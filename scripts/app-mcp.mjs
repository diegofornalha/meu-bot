#!/usr/bin/env node
/**
 * MCP de controle do app meu-bot neste Mac, para o Claude Code (um arquivo, sem npm). Fala com os sockets que cada app
 * aberto publica em /tmp/<app>-<uid>/: `term.sock` (terminal: term-api.ts) e `nav-<máquina>.sock` (Navegador:
 * nav-api.ts). Só funciona com o app aberto; nada passa pela rede. Quem pede aparece no app como "✳️ Claude Code (Mac)".
 *
 * Registro (uma vez): claude mcp add --scope user meu-bot-app -- node /caminho/scripts/app-mcp.mjs
 * Protocolo: JSON-RPC 2.0, uma mensagem por linha (initialize, tools/list, tools/call, ping, notifications).
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { appsInstalados, bundleDoApp, pastasDeApps } from './app-mcp-apps.mjs';
import { LISTAR as MIDIA_LISTAR, baixar as baixarMidia, destino as destinoMidia, escolher as escolherMidia } from './app-mcp-midia.mjs';

const UID = os.userInfo().uid;
const DONO_HDR = Buffer.from(JSON.stringify({ id: 'claude-code:mac', rotulo: 'Claude Code (Mac)', origem: 'claude-code' }), 'utf8').toString('base64');

/** Apps abertos: pasta /tmp/<app>-<uid> com term.sock; as máquinas vêm dos nav-<host>.sock. */
function apps() {
  const out = [];
  for (const d of fs.readdirSync('/tmp')) {
    const m = new RegExp(`^(meu-bot[\\w-]*)-${UID}$`).exec(d); if (!m) continue;
    const dir = path.join('/tmp', d); let files = [];
    try { files = fs.readdirSync(dir); } catch { continue; }
    if (!files.includes('term.sock')) continue;
    out.push({ app: m[1], dir, maquinas: files.filter((f) => /^nav-.+\.sock$/.test(f)).map((f) => f.slice(4, -5)) });
  }
  return out;
}
function appDe(nome) {
  const list = apps();
  if (nome) { const a = list.find((x) => x.app === nome); if (!a) throw new Error(`o app "${nome}" não está aberto (abertos: ${list.map((x) => x.app).join(', ') || 'nenhum'}); use app_abrir`); return a; }
  if (list.length === 1) return list[0];
  if (list.length === 0) throw new Error('nenhum app meu-bot aberto neste Mac: use app_abrir');
  throw new Error(`mais de um app aberto (${list.map((x) => x.app).join(', ')}): diga qual em "app"`);
}
function navSock(a, maquina) {
  if (maquina) { if (!a.maquinas.includes(maquina)) throw new Error(`o Navegador de "${maquina}" não está aberto no ${a.app} (abertos: ${a.maquinas.join(', ') || 'nenhum'}); abra a aba Navegador no app`); return path.join(a.dir, `nav-${maquina}.sock`); }
  if (a.maquinas.length === 1) return path.join(a.dir, `nav-${a.maquinas[0]}.sock`);
  if (a.maquinas.length === 0) throw new Error(`o ${a.app} está aberto, mas sem a aba Navegador (ou o agente não pode usar); abra-a no app`);
  throw new Error(`o ${a.app} tem Navegador de várias máquinas (${a.maquinas.join(', ')}): diga qual em "maquina"`);
}
function pedir(socketPath, route, body) {
  const get = body === undefined; const data = get ? '' : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request({ socketPath, path: `/${route}`, method: get ? 'GET' : 'POST', agent: false, headers: { 'X-Meu-Bot-Dono': DONO_HDR, ...(get ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }) }, timeout: 90_000 }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => { let j; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return reject(new Error(`resposta inválida do app (${res.statusCode})`)); } if (res.statusCode !== 200) return reject(new Error(j.erro || `HTTP ${res.statusCode}`)); resolve(j); });
    });
    req.on('timeout', () => { req.destroy(new Error('o app não respondeu em 90 s')); });
    req.on('error', (e) => reject(new Error(e.code === 'ENOENT' || e.code === 'ECONNREFUSED' ? 'o app fechou (socket sumiu); use apps para ver o que está aberto' : e.message)));
    if (!get) req.write(data); req.end();
  });
}
const S = (props, required = []) => ({ type: 'object', properties: props, required });
const APP = { app: { type: 'string', description: 'qual app (meu-bot, meu-bot-staging, meu-bot-inspector-staging…); opcional se só um está aberto' } };
const MAQ = { maquina: { type: 'string', description: 'máquina da janela (ex.: agente-box-lv); opcional se só uma' } };
const ALVO = { alvo: { type: 'string', enum: ['app', 'pagina'], description: 'app (padrão): a interface do app; pagina: a página embutida à vista' } };
const ABA = { aba: { type: 'number', description: 'id da aba do Navegador (veja nav_abas); sem ele, a aba desta conversa' } };
const TOOLS = [
  { name: 'apps', description: 'Apps meu-bot abertos neste Mac e as máquinas com Navegador aberto; também os apps instalados (para app_abrir).', inputSchema: S({}) },
  { name: 'app_abrir', description: 'Abre (ou traz) a janela de uma máquina num app meu-bot instalado. Leva ~10 s até os sockets aparecerem.', inputSchema: S({ app: { type: 'string' }, maquina: { type: 'string' } }, ['app', 'maquina']) },
  { name: 'terminais', description: 'Terminais abertos no app (id, máquina, número).', inputSchema: S(APP) },
  { name: 'terminal_abrir', description: 'Abre uma aba de terminal nova na janela da máquina e devolve o id e o prompt.', inputSchema: S({ ...APP, ...MAQ }) },
  { name: 'terminal_ler', description: 'Últimas linhas da tela de um terminal (sem cores).', inputSchema: S({ ...APP, id: { type: 'string' }, linhas: { type: 'number' } }, ['id']) },
  { name: 'terminal_digitar', description: 'Digita no terminal (a pessoa vê na hora). texto com enter=true roda o comando; ou tecla: enter, tab, esc, ctrl+c, ctrl+d, cima, baixo…', inputSchema: S({ ...APP, id: { type: 'string' }, texto: { type: 'string' }, enter: { type: 'boolean' }, tecla: { type: 'string' } }, ['id']) },
  { name: 'terminal_fechar', description: 'Encerra um terminal que você abriu (a aba some, como no × dela).', inputSchema: S({ ...APP, id: { type: 'string' } }, ['id']) },
  { name: 'tela_dividir', description: 'Mais uma coluna na tela do app: um terminal (id) ou uma página (navegador, tutoriais, acervo, vazia).', inputSchema: S({ ...APP, ...MAQ, id: { type: 'string' }, pagina: { type: 'string', enum: ['navegador', 'tutoriais', 'acervo', 'vazia'] } }) },
  { name: 'tela_juntar', description: 'Tira uma coluna (id do terminal ou pagina) ou todas (sem argumentos).', inputSchema: S({ ...APP, ...MAQ, id: { type: 'string' }, pagina: { type: 'string', enum: ['navegador', 'tutoriais', 'acervo'] } }) },
  { name: 'nav_abas', description: 'Abas do Navegador do app (id, url, título, quem usa).', inputSchema: S({ ...APP, ...MAQ }) },
  { name: 'nav_abrir', description: 'Abre uma url numa aba desta conversa (nova=true força aba nova; aba=N navega naquela).', inputSchema: S({ ...APP, ...MAQ, url: { type: 'string' }, nova: { type: 'boolean' }, aba: { type: 'number' } }, ['url']) },
  { name: 'nav_ler', description: 'Texto da página e os elementos clicáveis numerados.', inputSchema: S({ ...APP, ...MAQ, ...ABA }) },
  { name: 'nav_clicar', description: 'Clica no elemento n (de nav_ler), ou por texto ou seletor CSS.', inputSchema: S({ ...APP, ...MAQ, ...ABA, n: { type: 'number' }, texto: { type: 'string' }, seletor: { type: 'string' } }) },
  { name: 'nav_digitar', description: 'Digita texto no campo n (ou seletor); enter=true confirma.', inputSchema: S({ ...APP, ...MAQ, ...ABA, n: { type: 'number' }, seletor: { type: 'string' }, texto: { type: 'string' }, enter: { type: 'boolean' } }, ['texto']) },
  { name: 'nav_tecla', description: 'Aperta uma tecla na página (enter, tab, esc, down, up…).', inputSchema: S({ ...APP, ...MAQ, ...ABA, tecla: { type: 'string' } }, ['tecla']) },
  { name: 'nav_print', description: 'Captura a aba como imagem. marcas=true desenha na imagem o número de cada elemento da última leitura (nav_ler), o mesmo usado em nav_clicar e nav_digitar.', inputSchema: S({ ...APP, ...MAQ, ...ABA, marcas: { type: 'boolean' } }) },
  { name: 'nav_recarregar', description: 'Recarrega a aba.', inputSchema: S({ ...APP, ...MAQ, ...ABA }) },
  { name: 'nav_voltar', description: 'Volta uma página.', inputSchema: S({ ...APP, ...MAQ, ...ABA }) },
  { name: 'nav_js', description: 'Roda JavaScript na página e devolve o resultado (até 8000 caracteres).', inputSchema: S({ ...APP, ...MAQ, ...ABA, codigo: { type: 'string' } }, ['codigo']) },
  { name: 'nav_midia', description: 'O vídeo ou áudio que a página aberta carregou. Sem arquivo, lista o que achou (endereço, tipo, duração). Com arquivo, salva neste Mac: caminho do arquivo, ou de uma pasta (o nome sai do endereço); sem caminho, ~/Downloads. Com mais de uma mídia, escolha uma em url. Baixa o endereço público que a própria página usou: o que estiver atrás de login, ou tocado por fluxo (blob:), não vem — o motivo volta escrito.', inputSchema: S({ ...APP, ...MAQ, ...ABA, url: { type: 'string' }, arquivo: { type: 'string' } }) },
  { name: 'nav_fechar', description: 'Fecha uma aba desta conversa.', inputSchema: S({ ...APP, ...MAQ, ...ABA }) },
  { name: 'nota', description: 'Escreve uma linha na faixa de depuração do app ("vou pedir ao agente para…"): a pessoa acompanha de fora o que você vai fazer. Só aparece com o modo de depuração ligado: a resposta traz visivel=false quando ninguém viu (ligue com depuracao on=true).', inputSchema: S({ ...APP, texto: { type: 'string' } }, ['texto']) },
  { name: 'depuracao', description: 'Liga (on=true), desliga (on=false) ou volta ao padrão da variante (on=null) o modo de depuração do app; sem on, só consulta.', inputSchema: S({ ...APP, on: { type: ['boolean', 'null'] } }) },
  // O app em si (rotas /app, /janela, /pagina, /tema, /print do term.sock; 6 nov).
  { name: 'app', description: 'Este app: nome, versão, tema, as janelas de máquina abertas (qual em foco) e as máquinas conhecidas.', inputSchema: S(APP) },
  { name: 'uso', description: 'A pessoa está usando o app agora? emUso, os motivos em texto (conversa respondendo, terminais abertos, mexeu no computador há pouco), ociosoHaSeg, conversaOcupada, terminais e janelaEmFoco. Pergunte antes de fechar ou reinstalar o app (scripts/app-fechar.mjs faz isso sozinho).', inputSchema: S(APP) },
  { name: 'janela_abrir', description: 'Abre (ou traz à frente) a janela de uma máquina do ~/.ssh/config, ou "local" para este Mac.', inputSchema: S({ ...APP, maquina: { type: 'string' } }, ['maquina']) },
  { name: 'pagina_abrir', description: 'Põe uma página na frente da janela: tutoriais, acervo, inspector, modulos, extensao (a página própria de um app derivado), conta-google, gmail, computador, navegador.', inputSchema: S({ ...APP, ...MAQ, pagina: { type: 'string', enum: ['tutoriais', 'acervo', 'inspector', 'modulos', 'extensao', 'conta-google', 'gmail', 'computador', 'navegador'] } }, ['pagina']) },
  { name: 'tema', description: 'Troca o tema do app (system, light, dark); vale para todas as janelas.', inputSchema: S({ ...APP, tema: { type: 'string', enum: ['system', 'light', 'dark'] } }, ['tema']) },
  { name: 'print_janela', description: 'Captura a janela inteira do app (a da máquina pedida, ou a em foco) como imagem. marcas=true desenha o número de cada elemento da última leitura (ui_ler).', inputSchema: S({ ...APP, ...MAQ, marcas: { type: 'boolean' } }) },
  { name: 'ui_ler', description: 'A interface do app na janela: o texto à vista e os botões, links e campos numerados. O conteúdo das abas do Navegador (nav_ler) e dos terminais (terminal_ler) fica de fora.', inputSchema: S({ ...APP, ...MAQ, ...ALVO }) },
  { name: 'ui_clicar', description: 'Clica num elemento da interface do app: n (de ui_ler), ou por texto ou seletor CSS. A pessoa vê acontecer.', inputSchema: S({ ...APP, ...MAQ, ...ALVO, direito: { type: 'boolean' }, n: { type: 'number' }, texto: { type: 'string' }, seletor: { type: 'string' } }) },
  { name: 'ui_digitar', description: 'Digita num campo da interface do app (n de ui_ler, seletor, ou o campo em foco); enter=true confirma.', inputSchema: S({ ...APP, ...MAQ, n: { type: 'number' }, seletor: { type: 'string' }, texto: { type: 'string' }, enter: { type: 'boolean' } }, ['texto']) },
  { name: 'comando_listar', description: 'Tudo o que a paleta de comandos (Cmd+K) oferece nessa janela: ações, conversas, tutoriais e modelos, cada um com o id para comando_rodar.', inputSchema: S({ ...APP, ...MAQ }) },
  { name: 'comando_rodar', description: 'Roda um item da paleta de comandos pelo id (de comando_listar).', inputSchema: S({ ...APP, ...MAQ, id: { type: 'string' } }, ['id']) },
  { name: 'conversa_enviar', description: 'Manda uma mensagem ao agente na conversa da frente, como a pessoa faria. Recusa se o agente ainda está respondendo.', inputSchema: S({ ...APP, ...MAQ, texto: { type: 'string' } }, ['texto']) },
  { name: 'estado', description: 'Retrato da máquina da janela, sem depender da tela: configurações, WhatsApp, Claude Code, Ollama, Conta Google, backup, licença e módulos. Sem chaves nem senhas.', inputSchema: S({ ...APP, ...MAQ }) },
  { name: 'conversas_listar', description: 'As conversas com o agente nessa máquina: id, título, mensagens, aberta, arquivada, ocupada.', inputSchema: S({ ...APP, ...MAQ }) },
  { name: 'conversa_ler', description: 'As últimas mensagens de uma conversa (id de conversas_listar; ultimas: padrão 20, até 100).', inputSchema: S({ ...APP, ...MAQ, id: { type: 'string' }, ultimas: { type: 'number' } }, ['id']) },
  { name: 'menu_ler', description: 'Os itens do menu nativo aberto na janela (aba de conversa, contato ou grupo do WhatsApp), ou null. Abra com ui_clicar direito=true.', inputSchema: S(APP) },
  { name: 'menu_escolher', description: 'Escolhe um item do menu nativo aberto pelo rótulo (de menu_ler), ou fechar=true só fecha.', inputSchema: S({ ...APP, rotulo: { type: 'string' }, fechar: { type: 'boolean' } }) },
  { name: 'conversa_exportar', description: 'O texto de uma conversa em Markdown (padrão) ou JSON, sem abrir a janela de salvar.', inputSchema: S({ ...APP, ...MAQ, id: { type: 'string' }, formato: { type: 'string', enum: ['md', 'json'] } }, ['id']) },
  { name: 'erros_ler', description: 'Erros e avisos do console da interface do app nessa janela, quedas do processo da página e travamentos. desde (data ISO ou ms) traz só os posteriores.', inputSchema: S({ ...APP, ...MAQ, desde: { type: ['string', 'number'] }, limite: { type: 'number' } }) },
  { name: 'log_ler', description: 'Últimas linhas do log do app (meu-bot.log). filtro (texto), desde (data ISO ou ms), linhas (padrão 100, até 500).', inputSchema: S({ ...APP, linhas: { type: 'number' }, filtro: { type: 'string' }, desde: { type: ['string', 'number'] } }) },
  { name: 'ui_tecla', description: 'Aperta uma tecla na interface do app (enter, tab, esc, down, up…).', inputSchema: S({ ...APP, ...MAQ, tecla: { type: 'string' } }, ['tecla']) },
  { name: 'ui_gravacao', description: 'Modo gravação: on=true esconde o e-mail e as prévias das conversas e anota as ações de verdade que não vieram do controle; on=false volta e devolve essas ações (fora); sem on, consulta.', inputSchema: S({ ...APP, ...MAQ, on: { type: 'boolean' } }) },
];
const NAV_ROTAS = { nav_abas: 'abas', nav_abrir: 'abrir', nav_ler: 'ler', nav_clicar: 'clicar', nav_digitar: 'digitar', nav_tecla: 'tecla', nav_print: 'print', nav_recarregar: 'recarregar', nav_voltar: 'voltar', nav_js: 'js', nav_fechar: 'fechar' };
const APP_ROTAS = { app: 'app', uso: 'uso', janela_abrir: 'janela', pagina_abrir: 'pagina', tema: 'tema', print_janela: 'print', ui_ler: 'ui/ler', ui_clicar: 'ui/clicar', ui_digitar: 'ui/digitar', ui_tecla: 'ui/tecla', ui_gravacao: 'ui/gravacao', erros_ler: 'erros', log_ler: 'log', comando_listar: 'comandos', comando_rodar: 'comando', conversa_enviar: 'conversa/enviar', estado: 'estado', conversas_listar: 'conversas', conversa_ler: 'conversa/ler', menu_ler: 'menu', menu_escolher: 'menu/escolher', conversa_exportar: 'conversa/exportar' };

async function call(name, args) {
  const { app, maquina, ...resto } = args;
  if (name === 'apps') {
    return { abertos: apps().map(({ app: a, maquinas }) => ({ app: a, maquinas })), instalados: appsInstalados() };
  }
  if (name === 'app_abrir') {
    if (!/^meu-bot[\w-]*$/.test(app) || !/^[\w.-]+$/.test(maquina)) throw new Error('app ou máquina inválidos');
    const bin = bundleDoApp(app); if (bin === null) throw new Error(`o ${app} não está instalado (procurei em ${pastasDeApps().join(' e ')})`);
    await new Promise((res, rej) => execFile('open', ['-n', '-a', bin, '--args', `--host=${maquina}`], (e) => (e ? rej(e) : res())));
    const t0 = Date.now(); while (Date.now() - t0 < 25_000) { if (apps().some((x) => x.app === app)) break; await new Promise((r) => setTimeout(r, 500)); }
    return { ok: apps().some((x) => x.app === app), app, maquina };
  }
  const a = appDe(app);
  if (name === 'terminais') return pedir(path.join(a.dir, 'term.sock'), 'terminais');
  if (name === 'terminal_abrir') return pedir(path.join(a.dir, 'term.sock'), 'abrir', { maquina });
  if (name === 'terminal_ler') return pedir(path.join(a.dir, 'term.sock'), 'ler', resto);
  if (name === 'terminal_digitar') return pedir(path.join(a.dir, 'term.sock'), 'digitar', resto);
  if (name === 'terminal_fechar') return pedir(path.join(a.dir, 'term.sock'), 'fechar', { id: resto.id });
  if (name === 'tela_dividir') return pedir(path.join(a.dir, 'term.sock'), 'dividir', { ...resto, maquina });
  if (name === 'tela_juntar') return pedir(path.join(a.dir, 'term.sock'), 'juntar', { ...resto, maquina });
  if (name === 'nota') return pedir(path.join(a.dir, 'term.sock'), 'nota', { texto: resto.texto });
  if (name === 'depuracao') return pedir(path.join(a.dir, 'term.sock'), 'depuracao', 'on' in resto ? { on: resto.on } : {});
  if (name === 'app') return pedir(path.join(a.dir, 'term.sock'), 'app');
  if (APP_ROTAS[name]) return pedir(path.join(a.dir, 'term.sock'), APP_ROTAS[name], { ...resto, ...(maquina === undefined ? {} : { maquina }) });
  if (name === 'nav_midia') {
    const r = await pedir(navSock(a, maquina), 'js', { aba: resto.aba, codigo: MIDIA_LISTAR });
    let lista; try { lista = JSON.parse(String(r.resultado)); } catch { throw new Error('não consegui ler as mídias da página (a aba ainda está carregando?)'); }
    if (!Array.isArray(lista)) throw new Error('resposta inesperada da página ao procurar mídia');
    if (resto.arquivo === undefined) return { midias: lista };
    const m = escolherMidia(lista, resto.url);
    return { ...await baixarMidia(m.url, destinoMidia(resto.arquivo, m.url)), url: m.url, segundos: m.segundos ?? null };
  }
  const rota = NAV_ROTAS[name]; if (!rota) throw new Error(`ferramenta desconhecida: ${name}`);
  return pedir(navSock(a, maquina), rota, rota === 'abas' ? undefined : resto);
}

const send = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const rl = readline.createInterface({ input: process.stdin });
/**
 * Chamadas em andamento: ao fechar a entrada, espera-as terminar (app_abrir leva segundos) antes de sair. A saída
 * espera o stdout esvaziar: num pipe a escrita é assíncrona, e um `process.exit` logo depois de um PNG (nav_print,
 * print_janela) cortava a resposta em 64 KB.
 */
let pendentes = 0; let fechando = false;
const sair = () => { process.stdout.write('', () => process.exit(0)); };
const terminou = () => { pendentes -= 1; if (fechando && pendentes === 0) sair(); };
rl.on('line', async (line) => {
  pendentes += 1;
  try { await tratar(line); } finally { terminou(); }
});
async function tratar(line) {
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'meu-bot-app', version: '1.0.0' } } });
  if (typeof method === 'string' && method.startsWith('notifications/')) return;
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
  if (method === 'tools/call') {
    const name = params?.name; const args = params?.arguments || {};
    try {
      if (!TOOLS.some((t) => t.name === name)) throw new Error(`ferramenta desconhecida: ${name}`);
      const r = await call(name, args);
      if (name === 'nav_print' || name === 'print_janela') return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'image', data: r.png_base64, mimeType: 'image/png' }] } });
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(r) }] } });
    } catch (e) { return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Erro: ${e.message}` }], isError: true } }); }
  }
  if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `método não suportado: ${method}` } });
}
rl.on('close', () => { fechando = true; if (pendentes === 0) sair(); });
