/**
 * Prova de ponta a ponta do Navegador em silêncio (a conversa que a pessoa não acompanha não toma a tela dela), num
 * Electron de verdade:
 *   npm run build && npx electron scripts/prova-nav-em-silencio.cjs
 * De verdade: o nav-api compilado (dist/), as abas (webviews), a captura (`print`) e a folha de estilo do app
 * (src/renderer/style.css, com as classes `nav-view-fundo` e `nav-painel-fundo`). De mentira: a lista de abas
 * (browser.ts) e a tela, que aqui é um painel mínimo com a mesma estrutura (.nav-panel > .nav-main > .nav-box >
 * webview.nav-view) e um espelho da regra do `navAplicarFundo` do renderer. Janela escondida: não mexe em app nenhum
 * aberto. Sai com 0 quando tudo confere.
 */
const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
// Pasta de dados só desta prova, sempre a mesma: limpa no começo, não acumula.
const DADOS = path.join(os.tmpdir(), 'meu-bot-prova-nav-em-silencio');
fs.rmSync(DADOS, { recursive: true, force: true });
app.setPath('userData', DADOS);
const RAIZ = path.join(__dirname, '..');
const DIST = process.env.DIST || path.join(RAIZ, 'dist', 'main');
const HOST = 'prova';
const falso = (rel, exports) => { const f = require.resolve(path.join(DIST, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };
const abas = []; let ativa = null; let win = null; let acompanhada; // undefined = a janela ainda não disse
const pedidos = [];
const { literalJs } = require(path.join(DIST, 'navegador/nav-donos-core.js'));
const naTela = (js) => win.webContents.executeJavaScript(js);
falso('maquina/tunnel.js', { log: () => {} });
falso('app/depuracao.js', { evento: () => {}, registrarAcao: () => {} });
falso('navegador/porta-do-agente.js', { servicoPorPorta: () => true, escutarEmPortaLocal: (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port))) });
falso('navegador/browser.js', {
  browserWebContents: (h) => (h === HOST ? abas.filter((w) => !w.isDestroyed()) : []), browserActiveWcId: () => ativa, browserConversa: () => acompanhada,
  browserDonos: (_h, donos) => { void naTela(`donos = ${literalJs(JSON.stringify(donos))}; aplicarFundo()`); },
  browserConsole: () => [], browserExtensions: () => [], browserServiceWorkers: () => [], browserFavorites: () => [], browserFavoriteAdd: () => [], browserFavoriteRemove: () => [],
  browserAsk: (_h, msg) => {
    pedidos.push(msg);
    if (msg.kind === 'new-tab') void naTela(`novaAba(${literalJs(msg.url)}, ${msg.fundo !== true})`);
    else if (msg.kind === 'activate') void naTela(`selecionar(${Number(msg.wcId)})`);
    return true;
  },
});
const navApi = require(path.join(DIST, 'navegador/nav-api.js'));

const COR = { '/vermelho': 'rgb(255,0,0)', '/verde': 'rgb(0,255,0)', '/azul': 'rgb(0,0,255)', '/amarelo': 'rgb(255,255,0)' };
// As páginas são fixas, montadas uma vez: nada do pedido (a rota) é devolvido no HTML.
const PAGINAS = new Map(Object.entries(COR).map(([rota, cor]) => [rota, `<!doctype html><meta charset=utf8><title>${rota.slice(1)}</title><body style="margin:0;background:${cor}"><button>Programar</button></body>`]));
const EM_BRANCO = '<!doctype html><meta charset=utf8><title>em branco</title><body></body>';
// A tela: a conversa (o que a pessoa vê quando o Navegador não é a página à vista) e o painel do Navegador por baixo.
const TELA = `<!doctype html><meta charset=utf8><style>${fs.readFileSync(path.join(RAIZ, 'src', 'renderer', 'style.css'), 'utf8')}</style>
<body style="margin:0"><div style="position:relative;width:1000px;height:760px">
<section id=conversa style="position:absolute;inset:0;background:rgb(18,52,86)"></section>
<section class="nav-panel" id=painel hidden><div class="nav-main"><div class="nav-box" id=box></div></div></section></div>
<script>
let donos = {}; const painel = document.getElementById('painel'), box = document.getElementById('box'), conversa = document.getElementById('conversa');
const vistas = () => [...box.querySelectorAll('webview')];
const idDe = (w) => { try { return w.getWebContentsId(); } catch { return null; } };
// Espelho do navAplicarFundo (src/renderer/navegador/navegador.ts).
function aplicarFundo() {
  let alguma = false;
  for (const w of vistas()) { const wc = idDe(w); const comDono = wc !== null && donos[wc] !== undefined; const fundo = comDono && w.hidden === true; w.classList.toggle('nav-view-fundo', fundo); w.inert = fundo; alguma = alguma || comDono; }
  const fundo = alguma && painel.hidden; painel.classList.toggle('nav-painel-fundo', fundo); painel.inert = fundo;
}
new MutationObserver(() => aplicarFundo()).observe(painel, { attributes: true, attributeFilter: ['hidden'] });
function mostrarNavegador(sim) { painel.hidden = !sim; conversa.hidden = sim; }
function selecionar(wc) { for (const w of vistas()) w.hidden = idDe(w) !== wc; mostrarNavegador(true); aplicarFundo(); }
function novaAba(url, frente) { const w = document.createElement('webview'); w.className = 'nav-view'; w.src = url; w.hidden = !frente; if (frente) { for (const o of vistas()) o.hidden = true; mostrarNavegador(true); } box.append(w); aplicarFundo(); }
</script>`;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
const confere = (nome, ok, extra) => { if (!ok) falhas++; console.log(`${ok ? 'ok  ' : 'FALHOU'} ${nome}${!ok && extra !== undefined ? `\n       ${String(extra).slice(0, 900)}` : ''}`); };
/** A cor do meio de uma imagem, como "r,g,b" (o bitmap do Electron vem em BGRA). */
const corDoMeio = (img) => { const s = img.getSize(); if (s.width === 0) return 'vazia'; const b = img.toBitmap(); const o = (Math.floor(s.height / 2) * s.width + Math.floor(s.width / 2)) * 4; return `${b[o + 2]},${b[o + 1]},${b[o]}`; };
const perto = (cor, alvo) => { const a = cor.split(',').map(Number), b = alvo.split(',').map(Number); return a.length === 3 && a.every((v, i) => Math.abs(v - b[i]) <= 12); };

app.whenReady().then(async () => {
  const srv = http.createServer((q, s) => { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf8' }); s.end(q.url === '/tela' ? TELA : PAGINAS.get(q.url) ?? EM_BRANCO); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  win = new BrowserWindow({ show: false, width: 1000, height: 760, useContentSize: true, webPreferences: { webviewTag: true } });
  win.webContents.on('did-attach-webview', (_e, wc) => { abas.push(wc); });
  await win.loadURL(`${base}/tela`);
  const alvo = await navApi.startNavApi(HOST);
  const senha = navApi.navSenha(HOST);
  const dono = (id, rotulo, origem = 'meu-bot') => Buffer.from(JSON.stringify({ id, rotulo, origem })).toString('base64');
  const A = dono('meu-bot:conversa-a', 'agendar-shorts'), B = dono('meu-bot:conversa-b', 'v157'), W = dono('agent:main:whatsapp:dm:1', 'Maria', 'whatsapp');
  const pede = (quem, rota, corpo) => new Promise((resolve, reject) => {
    const dados = JSON.stringify(corpo || {});
    const req = http.request({ host: '127.0.0.1', port: alvo.porta, path: `/${rota}`, method: 'POST', agent: false, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(dados), 'X-Meu-Bot-Dono': quem, 'X-Meu-Bot-Senha': senha } }, (res) => {
      let o = ''; res.setEncoding('utf8'); res.on('data', (c) => { o += c; });
      res.on('end', () => { let j = {}; try { j = JSON.parse(o); } catch { j = { bruto: o }; } resolve({ status: res.statusCode, ...j }); });
    });
    req.on('error', reject); req.write(dados); req.end();
  });
  const print = async (quem, aba) => { const r = await pede(quem, 'print', { aba }); return r.status === 200 && typeof r.png_base64 === 'string' ? corDoMeio(nativeImage.createFromBuffer(Buffer.from(r.png_base64, 'base64'))) : `erro ${r.status}: ${r.error || r.erro || r.bruto || ''}`; };
  const telaDaPessoa = async () => corDoMeio(await win.webContents.capturePage());
  const ultimo = () => pedidos[pedidos.length - 1];
  try {
    // 0. A janela ainda não disse qual conversa a pessoa acompanha: regra de antes, a aba nasce na frente.
    let r = await pede(B, 'abrir', { url: `${base}/amarelo` });
    confere('0. sem a janela dizer a conversa acompanhada, abrir segue na frente (regra de antes)', r.status === 200 && ultimo().kind === 'new-tab' && ultimo().fundo === false, JSON.stringify([r, ultimo()]));
    const abaAntiga = r.aba;
    await pede(B, 'fechar', { aba: abaAntiga }).catch(() => undefined);

    // 1. A pessoa acompanha a conversa A: o abrir dela vem para a frente, como sempre.
    acompanhada = 'conversa-a';
    r = await pede(A, 'abrir', { url: `${base}/vermelho` });
    const abaA = r.aba; ativa = abaA;
    confere('1. a conversa acompanhada abre na frente', r.status === 200 && ultimo().kind === 'new-tab' && ultimo().fundo === false, JSON.stringify(ultimo()));
    await espera(500);
    confere('1. a pessoa vê a aba dela (vermelho)', perto(await telaDaPessoa(), '255,0,0'), await telaDaPessoa());

    // 2. A pessoa volta para a conversa (o Navegador sai da vista). A conversa B, que ela não acompanha, abre uma aba.
    await naTela('mostrarNavegador(false)'); await espera(300);
    confere('2. com a conversa na frente, a pessoa vê a conversa', perto(await telaDaPessoa(), '18,52,86'), await telaDaPessoa());
    const antes = pedidos.length;
    r = await pede(B, 'abrir', { url: `${base}/verde`, nova: true });
    const abaB = r.aba;
    confere('2. a conversa não acompanhada abre em segundo plano', r.status === 200 && pedidos.length === antes + 1 && ultimo().kind === 'new-tab' && ultimo().fundo === true, JSON.stringify([r, pedidos.slice(antes)]));
    await espera(600);
    confere('2. a tela da pessoa não mudou (continua na conversa)', perto(await telaDaPessoa(), '18,52,86') && (await naTela('painel.hidden')) === true, await telaDaPessoa());
    const wcB = abas.find((w) => w.id === abaB);
    const tam = await wcB.executeJavaScript('innerWidth + "x" + innerHeight');
    confere('2. a página da aba em segundo plano tem tamanho de verdade (não 0×0)', /^[1-9]\d{2,}x[1-9]\d{2,}$/.test(tam), tam);
    confere('2. o print da aba em segundo plano sai certo (verde)', perto(await print(B, abaB), '0,255,0'), await print(B, abaB));
    const lido = await pede(B, 'ler', { aba: abaB });
    confere('2. a leitura da aba em segundo plano acha o botão', lido.status === 200 && JSON.stringify(lido.elements || []).includes('Programar'), JSON.stringify(lido).slice(0, 300));

    // 3. A mesma conversa carrega outra página na aba dela: nada de "activate", e o print acompanha.
    const n3 = pedidos.length;
    r = await pede(B, 'abrir', { url: `${base}/azul`, aba: abaB });
    await espera(400);
    confere('3. carregar outra página na aba dela não pede a frente', r.status === 200 && pedidos.slice(n3).every((p) => p.kind !== 'activate'), JSON.stringify(pedidos.slice(n3)));
    confere('3. o print mostra a página nova (azul) e a pessoa segue na conversa', perto(await print(B, abaB), '0,0,255') && perto(await telaDaPessoa(), '18,52,86'), `${await print(B, abaB)} · ${await telaDaPessoa()}`);

    // 4. A pessoa abre o Navegador: vê a aba DELA (vermelho); a da conversa B segue montada por trás e o print funciona.
    await naTela('mostrarNavegador(true)'); await espera(400);
    confere('4. com o Navegador à vista, a pessoa vê a aba da frente, não a do agente', perto(await telaDaPessoa(), '255,0,0'), await telaDaPessoa());
    confere('4. o print da aba de trás continua certo', perto(await print(B, abaB), '0,0,255'), await print(B, abaB));
    confere('4. a aba de trás está fora do alcance (inert, sem ponteiro)', (await naTela(`(() => { const w = vistas().find((x) => idDe(x) === ${abaB}); return w.inert === true && getComputedStyle(w).pointerEvents === 'none' && w.hidden === true; })()`)) === true);

    // 5. Controle: sem a classe (o display:none de antes), a aba fica 0×0 e o print é recusado com aviso (não sai vazio nem com erro cru).
    await naTela(`(() => { const w = vistas().find((x) => idDe(x) === ${abaB}); w.classList.remove('nav-view-fundo'); })()`); await espera(400);
    const semClasse = await print(B, abaB);
    confere('5. escondida do jeito antigo, o print avisa em vez de sair vazio', /^erro \d+: .*o print não saiu: a aba não está desenhada/.test(semClasse), semClasse);
    await naTela('aplicarFundo()'); await espera(400);
    confere('5. com a classe de volta, o print volta', perto(await print(B, abaB), '0,0,255'), await print(B, abaB));

    // 6. A conversa acompanhada carrega outra página na aba dela: pede a frente, como antes. WhatsApp: sempre em silêncio.
    const n6 = pedidos.length;
    r = await pede(A, 'abrir', { url: `${base}/amarelo`, aba: abaA });
    confere('6. a conversa acompanhada continua trazendo a aba dela para a frente', r.status === 200 && pedidos.slice(n6).some((p) => p.kind === 'activate' && p.wcId === abaA), JSON.stringify(pedidos.slice(n6)));
    r = await pede(W, 'abrir', { url: `${base}/verde`, nova: true });
    confere('6. o WhatsApp segue em segundo plano', r.status === 200 && ultimo().kind === 'new-tab' && ultimo().fundo === true, JSON.stringify(ultimo()));

    // 7. A pessoa passa a acompanhar a conversa B: agora é ela que abre na frente, e a A fica em silêncio.
    acompanhada = 'conversa-b';
    const n7 = pedidos.length;
    r = await pede(B, 'abrir', { url: `${base}/verde`, aba: abaB });
    confere('7. trocou a conversa acompanhada: a B passa a vir para a frente', r.status === 200 && pedidos.slice(n7).some((p) => p.kind === 'activate' && p.wcId === abaB), JSON.stringify(pedidos.slice(n7)));
    const n7b = pedidos.length;
    r = await pede(A, 'abrir', { url: `${base}/vermelho`, aba: abaA });
    confere('7. e a A, que deixou de ser acompanhada, não pede mais a frente', r.status === 200 && pedidos.slice(n7b).every((p) => p.kind !== 'activate'), JSON.stringify(pedidos.slice(n7b)));
  } catch (e) { falhas++; console.log(`FALHOU com erro: ${e && e.stack ? e.stack : e}`); }
  console.log(falhas === 0 ? 'TUDO CERTO' : `${falhas} falha(s)`);
  srv.close(); try { await navApi.stopNavApi(HOST); } catch { /* já parado */ }
  app.exit(falhas === 0 ? 0 : 1);
});
setTimeout(() => { console.log('FALHOU: a prova não terminou em 4 min'); app.exit(2); }, 240000);
