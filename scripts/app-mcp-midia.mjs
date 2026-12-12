// Mídia da página aberta no Navegador, para a ferramenta `nav_midia` do app-mcp.mjs: achar o que a página carregou
// (vídeo, áudio) e salvar o arquivo neste Mac. O download sai do endereço público que a página usa — o mesmo que o
// navegador buscou. Arquivo atrás de login ou servido por fluxo (blob:/MSE) não é baixado aqui; o motivo volta escrito.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';

/** Lido dentro da página (nav_js): os elementos de mídia e o que a rede já trouxe com cara de arquivo de mídia. */
export const LISTAR = `(() => {
  const EXT = /\\.(mp4|m4v|webm|mov|mkv|mp3|m4a|wav|ogg|opus|aac|flac)(\\?|#|$)/i;
  const vistos = new Map();
  const por = (url, extra) => { if (!url) return; const u = String(url).split('#')[0]; if (!vistos.has(u)) vistos.set(u, { url: u, ...extra }); };
  for (const e of document.querySelectorAll('video,audio')) por(e.currentSrc || e.src, { tipo: e.tagName.toLowerCase(), segundos: Number.isFinite(e.duration) ? Math.round(e.duration * 100) / 100 : null });
  for (const e of document.querySelectorAll('source')) por(e.src, { tipo: (e.parentElement && e.parentElement.tagName || 'source').toLowerCase(), segundos: null });
  for (const e of performance.getEntriesByType('resource')) if (EXT.test(e.name)) por(e.name, { tipo: 'rede', segundos: null });
  return JSON.stringify([...vistos.values()].slice(0, 20));   // a ação js devolve no máximo 8000 caracteres
})()`;

/** Só o que dá para buscar por endereço. blob:/data:/mediasource vêm da memória da página e não têm arquivo para pedir. */
export const baixavel = (url) => /^https?:\/\//i.test(String(url ?? ''));

/**
 * Qual item baixar: com `url`, o que casar com ela (igual ou terminando nela); sem `url`, o único da lista.
 * Com mais de um e sem escolha, devolve a lista para a pessoa escolher em vez de adivinhar.
 */
export function escolher(lista, url) {
  const podem = lista.filter((m) => baixavel(m.url));
  if (url !== undefined && url !== '') {
    const achado = lista.find((m) => m.url === url) ?? lista.find((m) => m.url.endsWith(String(url)));
    if (achado === undefined) throw new Error('essa url não está entre as mídias da página (chame sem arquivo para ver a lista)');
    if (!baixavel(achado.url)) throw new Error(`essa mídia não tem endereço para baixar (${achado.url.slice(0, 24)}…): a página a toca a partir da memória`);
    return achado;
  }
  if (podem.length === 1) return podem[0];
  if (podem.length === 0) throw new Error(lista.length === 0 ? 'a página não carregou nenhum vídeo nem áudio' : 'a mídia desta página não tem endereço para baixar (blob:/fluxo): nada a salvar');
  throw new Error(`a página tem ${podem.length} mídias: repita com url=<uma delas>`);
}

const LIMPO = (s) => s.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

/** Nome a partir do endereço, quando a pessoa não deu um: o último pedaço do caminho, ou "midia" com a extensão dele. */
export function nomeDaUrl(url) {
  const fim = decodeURIComponent(String(url).split('#')[0].split('?')[0].split('/').pop() || '');
  const nome = LIMPO(fim);
  return /\.[a-z0-9]{2,5}$/i.test(nome) ? nome : `${nome || 'midia'}.mp4`;
}

/**
 * Onde gravar: dentro da pasta da pessoa, fora de pasta escondida, sem ".." nem link simbólico. Caminho terminado em
 * "/" (ou pasta que já existe) é a pasta: o nome sai do endereço. Sem nada, ~/Downloads.
 */
export function destino(arquivo, url, home = os.homedir(), existePasta = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } }) {
  const dado = String(arquivo ?? '').trim();
  const bruto = dado === '' ? path.join(home, 'Downloads') : path.resolve(dado.replace(/^~(?=\/|$)/, home));
  const pasta = dado.endsWith('/') || dado === '' || existePasta(bruto) ? bruto : path.dirname(bruto);
  const nome = pasta === bruto ? nomeDaUrl(url) : path.basename(bruto);
  const alvo = path.join(pasta, nome);
  const base = home + path.sep;
  if (!alvo.startsWith(base)) throw new Error('o arquivo precisa ficar dentro da sua pasta de usuário');
  if (alvo.split(path.sep).some((p) => p.startsWith('.') && p !== '')) throw new Error('não gravo em pasta escondida (que começa com ponto)');
  if (nome === '' || nome === '.' || nome === '..') throw new Error('nome de arquivo inválido');
  return alvo;
}

const LIMITE = 2 * 1024 * 1024 * 1024;   // 2 GB: um vídeo longo cabe, um engano não enche o disco

/** Busca o endereço e grava, seguindo redirecionamento; grava num .parcial e só então renomeia. */
export async function baixar(url, alvo, { limite = LIMITE, saltos = 5, espera = 120_000 } = {}) {
  if (!baixavel(url)) throw new Error('só baixo endereços http(s)');
  if (fs.existsSync(alvo)) throw new Error(`já existe um arquivo em ${alvo}: apague-o ou escolha outro nome`);
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  // dentro da pasta da pessoa, nenhum pedaço do caminho pode ser link (acima dela o próprio sistema usa links, como /tmp)
  for (let p = path.dirname(alvo), base = os.homedir() + path.sep; p.startsWith(base); p = path.dirname(p)) {
    if (fs.lstatSync(p).isSymbolicLink()) throw new Error('caminho com link simbólico: recusado');
  }
  const tmp = `${alvo}.parcial`;
  try {
    const { bytes, tipo } = await buscar(url, tmp, { limite, saltos, espera });
    // link + unlink em vez de rename: se o alvo nasceu durante o download, o link falha em vez de sobrescrever em silêncio
    try { fs.linkSync(tmp, alvo); } catch (e) {
      throw e.code === 'EEXIST' ? new Error(`já existe um arquivo em ${alvo}: apague-o ou escolha outro nome`) : e;
    }
    fs.unlinkSync(tmp);
    return { arquivo: alvo.replace(os.homedir(), '~'), bytes, tipo };
  } catch (e) { if (!e.deOutro) { try { fs.unlinkSync(tmp); } catch { /* nem chegou a criar */ } } throw e; }
}

/**
 * O endereço veio da página, que não é de confiança: o salto não desce para http e, vindo de fora, não entra na
 * máquina nem na rede local. Devolve o motivo da recusa, ou '' quando o salto pode ser seguido.
 */
export function saltoRuim(de, para) {
  const origem = new URL(de), destino = new URL(para);
  if (!/^https?:$/.test(destino.protocol)) return 'o servidor mandou seguir para um endereço que não é http(s)';
  if (origem.protocol === 'https:' && destino.protocol === 'http:') return 'o servidor mandou sair de https para http: recusado';
  if (caseiro(destino.hostname) && !caseiro(origem.hostname)) return 'o servidor mandou seguir para um endereço desta máquina ou da rede local: recusado';
  return '';
}

/** Endereço que só existe dentro desta máquina ou da rede local: um redirecionamento nunca leva a ferramenta para lá. */
export function caseiro(host) {
  const h = String(host).toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h === '') return true;
  if (/^(::1?|::ffff:127(\.\d+){3})$/.test(h) || /^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h)) return true;
  const ip = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ip) return false;
  const [a, b] = ip.slice(1).map(Number);
  return a === 127 || a === 10 || a === 0 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}

/**
 * Depois que o arquivo de saída começa a abrir, o resultado só volta quando ele fecha: o `baixar` apaga o .parcial ao
 * receber o erro, e um arquivo que ainda estivesse abrindo nasceria depois disso, órfão. O primeiro motivo é o que vale.
 */
function buscar(url, tmp, { limite, saltos, espera }) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    let falhar = reject;   // antes da resposta não há arquivo: o erro volta direto
    const req = mod.get(url, { headers: { 'user-agent': 'meu-bot' } }, (res) => {
      const { statusCode = 0, headers } = res;
      if ([301, 302, 303, 307, 308].includes(statusCode) && typeof headers.location === 'string') {
        res.resume();
        if (saltos <= 0) return reject(new Error('redirecionamentos demais'));
        const dest = new URL(headers.location, url);
        const recusa = saltoRuim(url, dest);
        if (recusa) return reject(new Error(recusa));
        return resolve(buscar(dest.toString(), tmp, { limite, saltos: saltos - 1, espera }));
      }
      if (statusCode === 401 || statusCode === 403) { res.resume(); return reject(new Error(`o servidor recusou (${statusCode}): esse arquivo não é público, só a página logada o abre`)); }
      if (statusCode !== 200) { res.resume(); return reject(new Error(`o servidor respondeu ${statusCode}`)); }
      const tamanho = Number(headers['content-length'] ?? 0);
      if (tamanho > limite) { res.resume(); return reject(new Error(`o arquivo tem ${Math.round(tamanho / 1e6)} MB, acima do limite`)); }
      let bytes = 0, falha = null, gravou = false;
      const saida = fs.createWriteStream(tmp, { flags: 'wx' });   // 'wx': não escreve por cima de um .parcial nem segue link
      const parar = (e) => { falha ??= e; res.destroy(); saida.destroy(); };
      falhar = parar;
      res.on('data', (c) => { bytes += c.length; if (bytes > limite) parar(new Error('o arquivo passou do limite de tamanho')); });
      res.pipe(saida);
      // a queda da conexão não passa pelo pipe: sem isto, 'finish' nunca vem e a ferramenta fica pendurada
      res.on('error', parar);
      res.on('aborted', () => parar(new Error('a conexão caiu no meio do download')));
      saida.on('error', (e) => {
        if (e.code !== 'EEXIST') return parar(e);
        const x = new Error(`já há um download em andamento para ${tmp}`); x.deOutro = true; parar(x);
      });
      saida.on('finish', () => { gravou = true; });
      saida.on('close', () => {
        if (falha !== null) reject(falha);
        else if (gravou) resolve({ bytes, tipo: String(headers['content-type'] ?? '') });
        else reject(new Error('a conexão caiu no meio do download'));
      });
    });
    req.setTimeout(espera, () => { const e = new Error('o servidor demorou demais'); falhar(e); req.destroy(e); });
    req.on('error', (e) => falhar(e));
  });
}
