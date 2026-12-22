/**
 * Prova de ponta a ponta da ajuda da pessoa no Navegador (src/main/navegador/nav-pessoa.ts), num Electron de verdade:
 *   npm run build && npx electron scripts/prova-ajuda-da-pessoa.cjs
 * O nav-api, o nav-pessoa e os scripts são os compilados (dist/); a aba é um webview de verdade numa janela escondida;
 * "a pessoa" é entrada de verdade pelo CDP (Input.dispatchMouseEvent/KeyEvent, o mesmo caminho do mouse e do teclado);
 * o agente fala por HTTP com o cabeçalho X-Meu-Bot-Dono, como o servidor da máquina. De mentira: só a lista de abas
 * (browser.ts, com as mesmas quatro ligações dele), o log e a faixa de depuração (que aqui só guarda as linhas).
 * Não mexe no mouse nem em app nenhum aberto. Sai com 0 quando tudo confere.
 */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
// Pasta de dados só desta prova, sempre a mesma (o Electron ainda grava nela ao sair): limpa no começo, não acumula.
const DADOS = path.join(os.tmpdir(), 'meu-bot-prova-ajuda');
fs.rmSync(DADOS, { recursive: true, force: true });
app.setPath('userData', DADOS);
const DIST = process.env.DIST || path.join(__dirname, '..', 'dist', 'main');
const HOST = 'prova';
const falso = (rel, exports) => { const f = require.resolve(path.join(DIST, rel)); require.cache[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };
const abas = []; let ativa = null; let win = null;
const depuracao = [];
falso('maquina/tunnel.js', { log: () => {} });
falso('app/depuracao.js', { evento: (e) => depuracao.push(`evento ${e.rota}: ${e.resumo}`), registrarAcao: (p) => { const q = p.resultado && p.resultado.pessoa ? p.resultado.pessoa.quantos : 0; depuracao.push(`acao ${p.rota}${p.erro ? ' ERRO' : ''}${q ? ` avisou ${q}` : ''}`); } });
falso('navegador/porta-do-agente.js', { servicoPorPorta: () => true, escutarEmPortaLocal: (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port))) });
falso('navegador/browser.js', {
  browserWebContents: (h) => (h === HOST ? abas.filter((w) => !w.isDestroyed()) : []), browserActiveWcId: () => ativa, browserDonos: () => {}, browserConsole: () => [], browserExtensions: () => [], browserServiceWorkers: () => [],
  browserFavorites: () => [], browserFavoriteAdd: () => [], browserFavoriteRemove: () => [],
  browserAsk: (_h, msg) => { if (msg.kind === 'new-tab') void win.webContents.executeJavaScript(`(() => { const w = document.createElement('webview'); w.src = ${literalJs(msg.url)}; w.style.cssText = 'display:inline-flex;width:900px;height:650px'; document.body.append(w); })()`); return true; },
});
const navApi = require(path.join(DIST, 'navegador/nav-api.js'));
const pessoa = require(path.join(DIST, 'navegador/nav-pessoa.js'));
const core = require(path.join(DIST, 'navegador/nav-pessoa-core.js'));
// Texto que entra num script da página passa pelo mesmo literal do app (escapa <, >, U+2028 e U+2029 além do JSON).
const { literalJs } = require(path.join(DIST, 'navegador/nav-donos-core.js'));

const PAGINA = (titulo) => `<!doctype html><meta charset=utf8><title>${titulo}</title><body style="margin:0;font:16px sans-serif">
<button id=agendar style="position:absolute;left:200px;top:100px;width:200px;height:60px">Programar</button>
<div style="position:absolute;left:500px;top:100px"><span><button style="width:160px;height:60px">Salvar rascunho</button></span></div>
<input aria-label="Título" style="position:absolute;left:200px;top:220px;width:300px;height:40px">
<input type=password aria-label="Senha do banco" id=senha style="position:absolute;left:200px;top:300px;width:300px;height:40px">
<a href="/dois" style="position:absolute;left:200px;top:380px;display:block;width:200px;height:40px">Ir para dois</a>
<p id=texto style="position:absolute;left:200px;top:460px;width:400px;height:40px;margin:0">Um parágrafo qualquer</p>
<div id=sombra style="position:absolute;left:200px;top:540px;width:200px;height:50px"></div>
<script>window.cliques=0;document.getElementById('agendar').addEventListener('click',()=>{window.cliques++});
document.getElementById('sombra').attachShadow({mode:'open'}).innerHTML='<button style="width:200px;height:50px">Dentro da sombra</button>';</script>`;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
const confere = (nome, ok, extra) => { if (!ok) falhas++; console.log(`${ok ? 'ok  ' : 'FALHOU'} ${nome}${!ok && extra !== undefined ? `\n       ${String(extra).slice(0, 900)}` : ''}`); };

app.whenReady().then(async () => {
  const srv = http.createServer((q, s) => { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf8' }); s.end(PAGINA(q.url === '/dois' ? 'Dois' : q.url === '/tres' ? 'Três' : 'Um')); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  win = new BrowserWindow({ show: false, width: 1000, height: 800, webPreferences: { webviewTag: true } });
  // As mesmas quatro ligações do browser.ts (did-attach-webview).
  win.webContents.on('did-attach-webview', (_e, wc) => {
    abas.push(wc); if (ativa === null) ativa = wc.id;
    wc.on('did-navigate', (_e2, url) => { pessoa.aoNavegar(HOST, wc.id, url, false); });
    wc.on('did-navigate-in-page', (_e2, url, principal) => { if (principal) pessoa.aoNavegar(HOST, wc.id, url, true); });
    wc.on('input-event', (_e2, input) => { pessoa.aoEntrada(HOST, wc, input); });
    wc.on('destroyed', () => { pessoa.aoFechar(wc.id); });
  });
  await win.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0"></body>'));
  const alvo = await navApi.startNavApi(HOST);
  const senha = navApi.navSenha(HOST);
  const dono = (id, rotulo) => Buffer.from(JSON.stringify({ id, rotulo, origem: 'meu-bot' })).toString('base64');
  const A = dono('meu-bot:conversa-a', 'agendar-shorts'), B = dono('meu-bot:conversa-b', 'outra conversa');
  const pede = (quem, rota, corpo) => new Promise((resolve, reject) => {
    const dados = JSON.stringify(corpo || {});
    const req = http.request({ host: '127.0.0.1', port: alvo.porta, path: `/${rota}`, method: 'POST', agent: false, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(dados), 'X-Meu-Bot-Dono': quem, 'X-Meu-Bot-Senha': senha } }, (res) => { let o = ''; res.setEncoding('utf8'); res.on('data', (c) => { o += c; }); res.on('end', () => resolve({ status: res.statusCode, ...JSON.parse(o || '{}') })); });
    req.on('error', reject); req.write(dados); req.end();
  });
  const cdp = new Map();
  const depurador = (wc) => { if (!cdp.has(wc.id)) { wc.debugger.attach('1.3'); cdp.set(wc.id, true); } return wc.debugger; };
  const centro = (wc, sel) => wc.executeJavaScript(`(() => { let e = document.querySelector(${literalJs(sel)}); if (e.shadowRoot) e = e.shadowRoot.querySelector('button'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  const pessoaClica = async (wc, sel, semEsperar = false) => { const p = await centro(wc, sel); for (const type of ['mousePressed', 'mouseReleased']) await depurador(wc).sendCommand('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); if (!semEsperar) await espera(350); };
  const pessoaDigita = async (wc, texto) => { for (const ch of texto) { await depurador(wc).sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch }); await depurador(wc).sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }); } await espera(350); };
  const temAviso = (r) => typeof r.text === 'string' && r.text.startsWith(core.CABECALHO);
  try {
    // 1. A conversa A abre a aba dela; a primeira leitura não traz aviso (a carga foi do agente).
    const aberta = await pede(A, 'abrir', { url: `${base}/` });
    const wc = abas.find((w) => w.id === aberta.aba);
    confere('1. abrir cria a aba da conversa', aberta.status === 200 && wc !== undefined && aberta.dono === 'esta conversa', JSON.stringify(aberta));
    wc.setZoomFactor(0.5); await espera(400);
    let lido = await pede(A, 'ler', {});
    confere('1. primeira leitura sem aviso (a carga da aba é do agente)', lido.status === 200 && !temAviso(lido) && lido.pessoa === undefined, lido.text);
    const nProgramar = Number((lido.elements.find((l) => l.includes('Programar')) || '').split('.')[0]);

    // 2. A pessoa clica em "Programar" (zoom 50%): a leitura seguinte conta, com nome, número e seletor; a outra não repete.
    await pessoaClica(wc, '#agendar');
    confere('2. o clique da pessoa chegou à página', (await wc.executeJavaScript('window.cliques')) === 1);
    lido = await pede(A, 'ler', {});
    const l2 = lido.text.split('\n')[1] || '';
    confere('2. a leitura traz o aviso no começo do texto', temAviso(lido), lido.text.slice(0, 300));
    confere(`2. linha certa: botão, n ${nProgramar} da última leitura e seletor`, l2.includes(`clicou em [botão] "Programar" (n ${nProgramar} da sua última leitura; seletor: #agendar)`) && /^- há \d+ s · aba \d+ · /.test(l2), l2);
    confere('2. o resto da leitura continua lá', lido.text.includes('Um parágrafo qualquer') && lido.pessoa.quantos === 1);
    lido = await pede(A, 'ler', {});
    confere('2. a leitura seguinte não repete', !temAviso(lido) && lido.pessoa === undefined);

    // 2b. O agente age no instante seguinte ao clique: o aviso espera o nome do elemento, não sai "um ponto sem elemento".
    await pessoaClica(wc, '#agendar', true);
    lido = await pede(A, 'ler', {});
    confere('2b. leitura imediatamente depois do clique já traz o nome', temAviso(lido) && lido.text.split('\n')[1].includes('clicou em [botão] "Programar"'), lido.text.split('\n\n')[0]);

    // 3. A pessoa clica no campo e digita; o agente tenta clicar pelo que leu antes: recusado uma vez, sem o texto digitado.
    await pessoaClica(wc, 'input[aria-label="Título"]'); await pessoaDigita(wc, 'segredo123');
    const antes = await wc.executeJavaScript('window.cliques');
    let r = await pede(A, 'clicar', { n: nProgramar });
    confere('3. clicar às cegas é recusado (409) e a página não foi clicada', r.status === 409 && /^Não fiz esta ação/.test(r.erro) && (await wc.executeJavaScript('window.cliques')) === antes, JSON.stringify(r));
    confere('3. a recusa conta o clique no campo e a digitação, com seletor', r.erro.includes('clicou em [campo] "Título"') && r.erro.includes('digitou em [campo] "Título"') && r.erro.includes('seletor: input[aria-label="Título"]') && r.erro.includes('(o texto não é registrado)'), r.erro);
    confere('3. o texto digitado não aparece em lugar nenhum', !JSON.stringify(r).includes('segredo') && !depuracao.join('\n').includes('segredo'));
    r = await pede(A, 'clicar', { n: nProgramar });
    confere('3. repetir a ação funciona (a recusa é uma vez só)', r.status === 200 && (await wc.executeJavaScript('window.cliques')) === antes + 1, JSON.stringify(r));

    // 4. O que o próprio agente faz não vira aviso: clique por script, digitar, tecla.
    await pede(A, 'digitar', { seletor: 'input[aria-label="Título"]', texto: 'do agente' });
    await pede(A, 'tecla', { tecla: 'tab' }); await pede(A, 'tecla', { tecla: 'x' }); await pede(A, 'clicar', { seletor: '#agendar' });
    await espera(400);
    lido = await pede(A, 'ler', {});
    confere('4. ações do agente (clicar, digitar, tecla) não geram aviso', !temAviso(lido), lido.text.slice(0, 400));

    // 5. Campo de senha, elemento sem id, texto solto e shadow DOM.
    await pessoaClica(wc, '#senha'); await pessoaDigita(wc, 'hunter2');
    await pessoaClica(wc, 'span > button'); await pessoaClica(wc, '#texto'); await pessoaClica(wc, '#sombra');
    lido = await pede(A, 'ler', {});
    const t5 = lido.text.split('\n\n')[0];
    confere('5. senha: "um campo de senha", sem nome, sem seletor, sem o texto', t5.includes('clicou em um campo de senha') && t5.includes('digitou em um campo de senha') && !t5.includes('Senha do banco') && !t5.includes('#senha') && !t5.includes('hunter'), t5);
    confere('5. botão sem id: seletor pelo caminho', /clicou em \[botão\] "Salvar rascunho" \(n \d+ da sua última leitura; seletor: .*button\)$/m.test(t5), t5);
    confere('5. texto solto vira [elemento] com seletor', t5.includes('clicou em [elemento] "Um parágrafo qualquer"') && t5.includes('seletor: #texto'), t5);
    confere('5. dentro de shadow DOM: nome sem seletor', /clicou em \[botão\] "Dentro da sombra"(?! \([^)]*seletor)/.test(t5), t5);
    const seletorDoBotao = (/"Salvar rascunho" \(n \d+ da sua última leitura; seletor: (.*button)\)$/m.exec(t5) || [])[1];
    confere('5. o seletor entregue acha exatamente o botão clicado', (await wc.executeJavaScript(`(() => { const l = document.querySelectorAll(${literalJs(seletorDoBotao || 'x-nada')}); return l.length === 1 && l[0].innerText; })()`)) === 'Salvar rascunho', seletorDoBotao);

    // 6. A pessoa clica num link: o aviso diz para onde levou. O print não consome o aviso.
    await pessoaClica(wc, 'a[href="/dois"]'); await espera(600);
    const foto = await pede(A, 'print', {});
    confere('6. print não consome o aviso', foto.status === 200 && typeof foto.png_base64 === 'string' && foto.pessoa === undefined);
    lido = await pede(A, 'ler', {});
    confere('6. clique no link + para onde a página foi', lido.text.split('\n')[1].includes(`clicou em [link] "Ir para dois"`) && lido.text.split('\n')[1].includes(`→ a página foi para ${base}/dois`) && lido.text.split('\n\n')[0].split('\n').length === 2, lido.text.split('\n\n')[0]);

    // 7. Outra conversa lendo a mesma aba não recebe a ajuda; a dona recebe depois.
    await pessoaClica(wc, '#agendar');
    const deB = await pede(B, 'ler', { aba: wc.id });
    confere('7. outra conversa lê a aba e não vê a ajuda', deB.status === 200 && !temAviso(deB) && deB.pessoa === undefined, deB.text && deB.text.slice(0, 200));
    lido = await pede(A, 'ler', {});
    confere('7. a conversa dona recebe', temAviso(lido) && lido.text.includes('clicou em [botão] "Programar"'));

    // 8. Aba sem dono (da pessoa): nada é registrado.
    await win.webContents.executeJavaScript(`(() => { const w = document.createElement('webview'); w.src = ${literalJs(base + '/')}; w.style.cssText = 'display:inline-flex;width:900px;height:650px'; document.body.append(w); })()`);
    await espera(1500);
    const daPessoa = abas.find((w) => w.id !== wc.id);
    const nDep = depuracao.length;
    await pessoaClica(daPessoa, '#agendar'); await pessoaDigita(daPessoa, 'abc');
    confere('8. a pessoa clicou na aba dela (o clique chegou)', (await daPessoa.executeJavaScript('window.cliques')) === 1);
    const lerDaPessoa = await pede(B, 'ler', { aba: daPessoa.id });
    confere('8. aba sem dono: nada registrado, nada na faixa', !temAviso(lerDaPessoa) && depuracao.slice(nDep).every((l) => !l.startsWith('evento /pessoa')), depuracao.slice(nDep).join(' | '));

    // 9. Página que muda sem clique (barra de endereço, o próprio site): aviso neutro, passados os 5 s da ação do agente.
    await pede(A, 'ler', {}); await espera(core.ECO_DO_AGENTE_MS + 300);
    await wc.loadURL(`${base}/tres`); await espera(500);
    lido = await pede(A, 'ler', {});
    confere('9. mudança de página sem clique: neutra, sem atribuir à pessoa', lido.text.startsWith(core.CABECALHO_NEUTRO) && lido.text.split('\n')[1].includes(`a página foi para ${base}/tres sem clique dela registrado`), lido.text.split('\n\n')[0]);

    // 9b. Só a página mudou (sem ato da pessoa): o clicar do agente NÃO é recusado; o aviso neutro fica para a leitura.
    await espera(core.ECO_DO_AGENTE_MS + 300); await wc.loadURL(`${base}/`); await espera(500);
    r = await pede(A, 'clicar', { seletor: '#agendar' });
    confere('9b. página mudou sozinha: clicar não é recusado', r.status === 200 && r.pessoa === undefined, JSON.stringify(r).slice(0, 300));
    lido = await pede(A, 'ler', {});
    confere('9b. e a leitura seguinte ainda conta a mudança', lido.text.startsWith(core.CABECALHO_NEUTRO), lido.text.slice(0, 200));

    // 10. Navegar pelo agente (abrir, recarregar) não vira aviso.
    await pede(A, 'abrir', { url: `${base}/dois` }); await pede(A, 'recarregar', {}); await espera(300);
    lido = await pede(A, 'ler', {});
    confere('10. abrir e recarregar do agente não geram aviso', !temAviso(lido) && lido.title === 'Dois', lido.text.slice(0, 300));

    // 11. A faixa de depuração: a pessoa vê a ajuda registrada e a entrega.
    const d = depuracao.join('\n');
    confere('11. faixa: "você clicou em … o agente fica sabendo"', d.includes('evento /pessoa: você clicou em [botão] "Programar" na aba') && d.includes('o agente fica sabendo na próxima ação dele'));
    confere('11. faixa: a leitura que entregou diz quantos avisou', /acao \/ler avisou \d/.test(d) && d.includes('acao /clicar ERRO'));
  } catch (e) { falhas++; console.log('ERRO na prova:', e && e.stack || e); }
  console.log(`\n${falhas === 0 ? 'TUDO CERTO' : `${falhas} FALHA(S)`} · electron ${process.versions.electron}`);
  navApi.stopNavApi(HOST); srv.close();
  app.exit(falhas === 0 ? 0 : 1);
});
setTimeout(() => { console.log('TEMPO ESGOTADO'); app.exit(2); }, 90000);
