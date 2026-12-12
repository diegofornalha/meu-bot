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
    fs.renameSync(tmp, alvo);
    return { arquivo: alvo.replace(os.homedir(), '~'), bytes, tipo };
  } catch (e) { try { fs.unlinkSync(tmp); } catch { /* nem chegou a criar */ } throw e; }
}

function buscar(url, tmp, { limite, saltos, espera }) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'user-agent': 'meu-bot' } }, (res) => {
      const { statusCode = 0, headers } = res;
      if ([301, 302, 303, 307, 308].includes(statusCode) && typeof headers.location === 'string') {
        res.resume();
        if (saltos <= 0) return reject(new Error('redirecionamentos demais'));
        return resolve(buscar(new URL(headers.location, url).toString(), tmp, { limite, saltos: saltos - 1, espera }));
      }
      if (statusCode === 401 || statusCode === 403) { res.resume(); return reject(new Error(`o servidor recusou (${statusCode}): esse arquivo não é público, só a página logada o abre`)); }
      if (statusCode !== 200) { res.resume(); return reject(new Error(`o servidor respondeu ${statusCode}`)); }
      const tamanho = Number(headers['content-length'] ?? 0);
      if (tamanho > limite) { res.resume(); return reject(new Error(`o arquivo tem ${Math.round(tamanho / 1e6)} MB, acima do limite`)); }
      let bytes = 0;
      const saida = fs.createWriteStream(tmp);
      res.on('data', (c) => { bytes += c.length; if (bytes > limite) { res.destroy(); saida.destroy(); reject(new Error('o arquivo passou do limite de tamanho')); } });
      res.pipe(saida);
      saida.on('error', reject);
      saida.on('finish', () => resolve({ bytes, tipo: String(headers['content-type'] ?? '') }));
    });
    req.setTimeout(espera, () => { req.destroy(new Error('o servidor demorou demais')); });
    req.on('error', reject);
  });
}
