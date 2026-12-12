import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LISTAR, baixar, baixavel, caseiro, destino, escolher, nomeDaUrl, saltoRuim } from '../app-mcp-midia.mjs';
import crypto from 'node:crypto';
import http from 'node:http';

const HOME = '/Users/alguem';
const naoEPasta = () => false;

test('escolher: uma mídia só é a escolhida', () => {
  const lista = [{ url: 'https://cdn/x/video.mp4', tipo: 'video' }];
  assert.equal(escolher(lista).url, 'https://cdn/x/video.mp4');
});

test('escolher: com várias, pede a url em vez de adivinhar', () => {
  const lista = [{ url: 'https://cdn/a.mp4' }, { url: 'https://cdn/b.mp4' }];
  assert.throws(() => escolher(lista), /2 mídias/);
  assert.equal(escolher(lista, 'https://cdn/b.mp4').url, 'https://cdn/b.mp4');
  assert.equal(escolher(lista, 'b.mp4').url, 'https://cdn/b.mp4', 'o fim do endereço basta');
});

test('escolher: url que não está na página é recusada', () => {
  assert.throws(() => escolher([{ url: 'https://cdn/a.mp4' }], 'https://outro/x.mp4'), /não está entre as mídias/);
});

test('escolher: fluxo da memória (blob:) não tem o que baixar', () => {
  assert.throws(() => escolher([{ url: 'blob:https://site/9f-ab' }]), /blob:\/fluxo|memória/);
  assert.throws(() => escolher([{ url: 'blob:https://site/9f-ab' }], 'blob:https://site/9f-ab'), /memória/);
  assert.throws(() => escolher([]), /nenhum vídeo nem áudio/);
});

test('baixavel: só http(s)', () => {
  assert.equal(baixavel('https://cdn/a.mp4'), true);
  assert.equal(baixavel('http://cdn/a.mp4'), true);
  for (const u of ['blob:https://site/1', 'data:video/mp4;base64,AA', 'file:///etc/passwd', undefined]) assert.equal(baixavel(u), false, String(u));
});

test('nomeDaUrl: o último pedaço, limpo, e com extensão', () => {
  assert.equal(nomeDaUrl('https://cdn/renders/2026-12-12-d86330b6.mp4?x=1'), '2026-12-12-d86330b6.mp4');
  assert.equal(nomeDaUrl('https://cdn/a%20b%20c.mp3'), 'a-b-c.mp3');
  assert.equal(nomeDaUrl('https://cdn/stream/'), 'midia.mp4');
});

test('destino: sem caminho vai para ~/Downloads com o nome do endereço', () => {
  assert.equal(destino(undefined, 'https://cdn/v.mp4', HOME, naoEPasta), path.join(HOME, 'Downloads', 'v.mp4'));
});

test('destino: caminho de arquivo manda no nome; pasta recebe o nome do endereço', () => {
  assert.equal(destino('~/Desktop/filme.mp4', 'https://cdn/v.mp4', HOME, naoEPasta), path.join(HOME, 'Desktop', 'filme.mp4'));
  assert.equal(destino('~/Desktop/videos/', 'https://cdn/v.mp4', HOME, naoEPasta), path.join(HOME, 'Desktop', 'videos', 'v.mp4'));
  assert.equal(destino('~/Desktop', 'https://cdn/v.mp4', HOME, (p) => p === path.join(HOME, 'Desktop')), path.join(HOME, 'Desktop', 'v.mp4'));
});

test('destino: fora da pasta da pessoa, em pasta escondida ou subindo com .. é recusado', () => {
  assert.throws(() => destino('/tmp/x.mp4', 'https://cdn/v.mp4', HOME, naoEPasta), /dentro da sua pasta/);
  assert.throws(() => destino('~/../outro/x.mp4', 'https://cdn/v.mp4', HOME, naoEPasta), /dentro da sua pasta/);
  assert.throws(() => destino('~/.ssh/x.mp4', 'https://cdn/v.mp4', HOME, naoEPasta), /pasta escondida/);
  assert.throws(() => destino('~/.config/claude/x.mp4', 'https://cdn/v.mp4', HOME, naoEPasta), /pasta escondida/);
});

test('LISTAR: é uma expressão de uma linha, sem crase, para a ação js', () => {
  assert.match(LISTAR, /^\(\(\) => \{/);
  assert.ok(!LISTAR.includes('`'), 'crase quebraria o código enviado');
});

const servidor = async (handler) => {
  const s = http.createServer(handler);
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${s.address().port}`, fechar: () => new Promise((r) => s.close(r)) };
};

test('baixar: grava o arquivo e não deixa .parcial para trás', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = await servidor((req, res) => { res.writeHead(200, { 'content-type': 'video/mp4' }); res.end(Buffer.alloc(2048, 7)); });
  t.after(() => s.fechar());
  const alvo = path.join(dir, 'v.mp4');
  const r = await baixar(`${s.url}/v.mp4`, alvo);
  assert.equal(r.bytes, 2048);
  assert.equal(fs.readFileSync(alvo).length, 2048);
  assert.deepEqual(fs.readdirSync(dir), ['v.mp4']);
});

test('baixar: não passa por cima de um arquivo que já existe', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const alvo = path.join(dir, 'v.mp4');
  fs.writeFileSync(alvo, 'meu');
  await assert.rejects(() => baixar('https://cdn/v.mp4', alvo), /já existe/);
  assert.equal(fs.readFileSync(alvo, 'utf8'), 'meu');
});

test('baixar: recusa acima do limite e apaga o pedaço', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = await servidor((req, res) => { res.writeHead(200); res.end(Buffer.alloc(4096, 1)); });
  t.after(() => s.fechar());
  await assert.rejects(() => baixar(`${s.url}/v.mp4`, path.join(dir, 'v.mp4'), { limite: 1000 }), /limite/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('baixar: arquivo atrás de login explica o motivo', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = await servidor((req, res) => { res.writeHead(403); res.end('no'); });
  t.after(() => s.fechar());
  await assert.rejects(() => baixar(`${s.url}/v.mp4`, path.join(dir, 'v.mp4')), /não é público/);
});

test('baixar: segue redirecionamento', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = await servidor((req, res) => {
    if (req.url === '/v.mp4') { res.writeHead(302, { location: '/real.mp4' }); return res.end(); }
    res.writeHead(200); res.end(Buffer.alloc(16, 3));
  });
  t.after(() => s.fechar());
  const r = await baixar(`${s.url}/v.mp4`, path.join(dir, 'v.mp4'));
  assert.equal(r.bytes, 16);
});

test('baixar: endereço que não é http(s) nem é tentado', async () => {
  await assert.rejects(() => baixar('file:///etc/passwd', path.join(os.tmpdir(), 'x.mp4')), /http\(s\)/);
});

test('caseiro: reconhece o que só existe nesta máquina ou na rede local', () => {
  for (const h of ['localhost', '127.0.0.1', '::1', '10.0.0.5', '192.168.1.7', '172.20.3.4', '169.254.169.254', 'caixa.local', '[::1]'])
    assert.equal(caseiro(h), true, h);
  for (const h of ['json2video-cdn1.s3.amazonaws.com', '8.8.8.8', '172.15.0.1', 'exemplo.com', '93.184.216.34'])
    assert.equal(caseiro(h), false, h);
});

test('saltoRuim: redirecionamento de fora para dentro, ou de https para http, é recusado', () => {
  assert.match(saltoRuim('http://cdn.exemplo.com/v.mp4', 'http://169.254.169.254/latest/meta-data'), /rede local/);
  assert.match(saltoRuim('https://cdn.exemplo.com/v.mp4', 'https://10.0.0.9/x'), /rede local/);
  assert.match(saltoRuim('https://cdn.exemplo.com/v.mp4', 'http://127.0.0.1:8080/x'), /http/);
  assert.match(saltoRuim('https://cdn.exemplo.com/v.mp4', 'file:///etc/passwd'), /http\(s\)/);
  assert.equal(saltoRuim('https://cdn.exemplo.com/a.mp4', 'https://outro.exemplo.com/b.mp4'), '');
  assert.equal(saltoRuim('http://127.0.0.1:9/a.mp4', 'http://127.0.0.1:9/b.mp4'), '');   // já estava em casa
});

test('baixar: a conexão caindo no meio não deixa a ferramenta pendurada', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = await servidor((req, res) => {
    res.writeHead(200, { 'content-length': '4096' });
    res.write(Buffer.alloc(512, 9));
    setTimeout(() => res.socket.destroy(), 20);   // cai antes de mandar o resto
  });
  t.after(() => s.fechar());
  await assert.rejects(() => baixar(`${s.url}/v.mp4`, path.join(dir, 'v.mp4')), /caiu|socket|ECONNRESET/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

// O arquivo de saída abre fora da linha principal. Com essa fila ocupada, os dados chegam antes de o arquivo existir:
// a recusa não pode voltar (e o baixar apagar o pedaço) antes de a saída fechar, senão o pedaço nasce depois, órfão.
const ocuparFila = () => Promise.all(Array.from({ length: 8 }, () => new Promise((r) => crypto.pbkdf2('a', 'b', 400_000, 32, 'sha256', r))));

test('baixar: com o arquivo de saída ainda abrindo, a recusa pelo limite não deixa um pedaço nascer depois', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let fila;
  const s = await servidor((req, res) => { fila = ocuparFila(); res.writeHead(200); res.end(Buffer.alloc(4096, 1)); });
  t.after(() => s.fechar());
  await assert.rejects(() => baixar(`${s.url}/v.mp4`, path.join(dir, 'v.mp4'), { limite: 1000 }), /limite/);
  await fila;
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('baixar: com o arquivo de saída ainda abrindo, a queda da conexão não deixa um pedaço nascer depois', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let fila;
  const s = await servidor((req, res) => { fila = ocuparFila(); res.writeHead(200, { 'content-length': '4096' }); res.write(Buffer.alloc(512, 9)); setTimeout(() => res.socket.destroy(), 5); });
  t.after(() => s.fechar());
  await assert.rejects(() => baixar(`${s.url}/v.mp4`, path.join(dir, 'v.mp4')), /caiu|socket|ECONNRESET/);
  await fila;
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('baixar: servidor que para de mandar é cortado pelo prazo, antes ou depois de começar o arquivo, sem sobrar pedaço', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const abertos = new Set();
  const s = await servidor((req, res) => {
    abertos.add(res.socket);
    if (req.url === '/mudo.mp4') return;   // nem o cabeçalho
    res.writeHead(200, { 'content-length': '4096' }); res.write(Buffer.alloc(512, 3));   // começa e trava
  });
  t.after(async () => { for (const x of abertos) x.destroy(); await s.fechar(); });
  await assert.rejects(() => baixar(`${s.url}/mudo.mp4`, path.join(dir, 'a.mp4'), { espera: 80 }), /demorou demais/);
  await assert.rejects(() => baixar(`${s.url}/trava.mp4`, path.join(dir, 'b.mp4'), { espera: 80 }), /demorou demais/);
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('baixar: .parcial de outro download não é usado nem apagado', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = await servidor((req, res) => { res.writeHead(200); res.end(Buffer.alloc(32, 5)); });
  t.after(() => s.fechar());
  const alvo = path.join(dir, 'v.mp4');
  fs.writeFileSync(`${alvo}.parcial`, 'do outro');
  await assert.rejects(() => baixar(`${s.url}/v.mp4`, alvo), /em andamento/);
  assert.equal(fs.readFileSync(`${alvo}.parcial`, 'utf8'), 'do outro');
});
