import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const b = createRequire(import.meta.url)("../../dist/main/navegador/nav-midia-baixar-core.js");

/** Como a sessão da aba faz no app, mas com o http do Node: segue redirecionamento e devolve o endereço final. */
const buscar = (url, opc = {}, saltos = 5) => new Promise((resolve, reject) => {
  const req = http.get(url, { headers: opc.cabecalhos ?? {} }, (res) => {
    if ([301, 302, 307].includes(res.statusCode) && res.headers.location && saltos > 0) { res.resume(); return resolve(buscar(new URL(res.headers.location, url).toString(), opc, saltos - 1)); }
    resolve({ status: res.statusCode, url, cabecalhos: Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, String(v)])), corpo: res });
  });
  req.on("error", reject);
  opc.sinal?.addEventListener("abort", () => req.destroy(new Error("abortado")), { once: true });
});

const CHAVE = Buffer.from("0123456789abcdef");
const cifrar = (dados, iv) => { const c = crypto.createCipheriv("aes-128-cbc", CHAVE, iv); return Buffer.concat([c.update(dados), c.final()]); };
const ivSeq = (n) => { const iv = Buffer.alloc(16); iv.writeUInt32BE(n, 12); return iv; };
const seg = (n) => Buffer.from(`pedaco-${n};`.repeat(50));
const ARQUIVO = crypto.randomBytes(300_000);
const FMP4 = Buffer.concat([Buffer.from("INIT".repeat(10)), Buffer.from("AAAA".repeat(25)), Buffer.from("BBBB".repeat(25))]); // mapa 0-39, pedaços 40-139 e 140-239

let servidor, base, pasta, pedidos;
const rotas = {
  "/arquivo.mp4": (_q, res) => { res.writeHead(200, { "content-type": "video/mp4", "content-length": ARQUIVO.length }); res.end(ARQUIVO); },
  "/vai": (_q, res) => { res.writeHead(302, { location: "/arquivo.mp4" }); res.end(); },
  "/fechado.mp4": (_q, res) => { res.writeHead(403); res.end("não"); },
  "/vazio.mp4": (_q, res) => { res.writeHead(200, { "content-type": "video/mp4" }); res.end(); },
  "/lento.mp4": (_q, res) => { res.writeHead(200, { "content-type": "video/mp4" }); res.write(Buffer.alloc(50_000)); /* nunca termina */ },
  "/hls/master.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=500000,RESOLUTION=640x360\nbaixa/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720\nalta/index.m3u8\n`),
  "/hls/baixa/index.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXTINF:4,\nx.ts\n#EXT-X-ENDLIST\n`),
  // 720p: o primeiro pedaço cifrado com IV explícito, o segundo com o IV da sequência (11), o terceiro em claro.
  "/hls/alta/index.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:10\n#EXT-X-KEY:METHOD=AES-128,URI="../chave.key",IV=0x${"ab".repeat(16)}\n#EXTINF:4,\ns0.ts\n#EXT-X-KEY:METHOD=AES-128,URI="../chave.key"\n#EXTINF:4,\ns1.ts\n#EXT-X-KEY:METHOD=NONE\n#EXTINF:2.5,\ns2.ts\n#EXT-X-ENDLIST\n`),
  "/hls/chave.key": (_q, res) => res.end(CHAVE),
  "/hls/alta/s0.ts": (_q, res) => res.end(cifrar(seg(0), Buffer.from("ab".repeat(16), "hex"))),
  "/hls/alta/s1.ts": (_q, res) => res.end(cifrar(seg(1), ivSeq(11))),
  "/hls/alta/s2.ts": (_q, res) => res.end(seg(2)),
  "/fmp4/index.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-MAP:URI="tudo.mp4",BYTERANGE="40@0"\n#EXTINF:4,\n#EXT-X-BYTERANGE:100@40\ntudo.mp4\n#EXTINF:4,\n#EXT-X-BYTERANGE:100\ntudo.mp4\n#EXT-X-ENDLIST\n`),
  "/fmp4/tudo.mp4": (q, res) => {
    const m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range ?? "");
    if (m === null) { res.writeHead(200); return res.end(FMP4); } // servidor que ignora Range: o app recorta
    res.writeHead(206, { "content-range": `bytes ${m[1]}-${m[2]}/${FMP4.length}` }); res.end(FMP4.subarray(Number(m[1]), Number(m[2]) + 1));
  },
  "/separado/master.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="pt",DEFAULT=YES,URI="audio.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1920x1080,AUDIO="a"\nvideo.m3u8\n`),
  "/separado/video.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXTINF:4,\nv0.ts\n#EXTINF:4,\nv1.ts\n#EXT-X-ENDLIST\n`),
  "/separado/audio.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXTINF:4,\na0.aac\n#EXT-X-ENDLIST\n`),
  "/separado/v0.ts": (_q, res) => res.end("V0"), "/separado/v1.ts": (_q, res) => res.end("V1"), "/separado/a0.aac": (_q, res) => res.end("A0"),
  "/drm/index.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI="skd://x",KEYFORMAT="com.apple.streamingkeydelivery"\n#EXTINF:4,\ns.ts\n#EXT-X-ENDLIST\n`),
  "/drm/s.ts": (_q, res) => res.end("cifrado"),
  "/vivo/index.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:500\n#EXTINF:4,\ns.ts\n`),
  "/falha/index.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXTINF:4,\nok.ts\n#EXTINF:4,\nsumiu.ts\n#EXT-X-ENDLIST\n`),
  "/falha/ok.ts": (_q, res) => res.end("ok"),
  "/instavel/index.m3u8": (_q, res) => res.end(`#EXTM3U\n#EXTINF:4,\ns.ts\n#EXT-X-ENDLIST\n`),
  "/instavel/s.ts": (_q, res) => { if (pedidos.filter((p) => p === "/instavel/s.ts").length < 2) { res.writeHead(503); return res.end(); } res.end("na segunda"); },
};

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "nav-midia-"));
  servidor = http.createServer((q, res) => { const p = new URL(q.url, "http://x").pathname; pedidos.push(p); const r = rotas[p]; if (r) r(q, res); else { res.writeHead(404); res.end(); } });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => { servidor.closeAllConnections(); servidor.close(); fs.rmSync(pasta, { recursive: true, force: true }); });

let n = 0;
const alvo = (ext) => path.join(pasta, `t${++n}.${ext}`);
const livre = () => { const id = ++n; return (ext, sufixo = "") => path.join(pasta, `h${id}${sufixo}.${ext}`); };
const sobras = () => fs.readdirSync(pasta).filter((f) => f.endsWith(".parcial"));
const novo = () => { pedidos = []; };

test("arquivo: grava igual ao servidor, com progresso até 100%, e não deixa .parcial", async () => {
  novo(); const a = alvo("mp4"), vistos = [];
  const r = await b.baixarArquivo(buscar, `${base}/arquivo.mp4`, a, { aoProgresso: (p) => vistos.push(p.fracao) });
  assert.equal(r.bytes, ARQUIVO.length);
  assert.ok(fs.readFileSync(a).equals(ARQUIVO));
  assert.equal(vistos.at(-1), 1); assert.deepEqual(sobras(), []);
});

test("arquivo: segue redirecionamento; nunca grava por cima", async () => {
  novo(); const a = alvo("mp4");
  await b.baixarArquivo(buscar, `${base}/vai`, a);
  assert.ok(fs.readFileSync(a).equals(ARQUIVO));
  await assert.rejects(b.baixarArquivo(buscar, `${base}/arquivo.mp4`, a), (e) => e.codigo === "recusado" && /já existe/.test(e.message));
  assert.ok(fs.readFileSync(a).equals(ARQUIVO), "o arquivo que já estava continua igual");
});

test("arquivo: 403 explica, o limite corta e apaga o pedaço, resposta vazia não vira arquivo", async () => {
  novo();
  await assert.rejects(b.baixarArquivo(buscar, `${base}/fechado.mp4`, alvo("mp4")), (e) => e.codigo === "recusado" && /recarregue a página/.test(e.message));
  await assert.rejects(b.baixarArquivo(buscar, `${base}/arquivo.mp4`, alvo("mp4"), { limite: 1000 }), (e) => e.codigo === "limite");
  await assert.rejects(b.baixarArquivo(buscar, `${base}/vazio.mp4`, alvo("mp4")), (e) => e.codigo === "vazio");
  await assert.rejects(b.baixarArquivo(buscar, `${base}/nao-existe.mp4`, alvo("mp4")), (e) => e.codigo === "recusado");
  assert.deepEqual(sobras(), []); assert.deepEqual(fs.readdirSync(pasta).filter((f) => /^t(3|4|5|6)\./.test(f)), []);
});

test("arquivo: cancelar no meio para o download e apaga o pedaço", async () => {
  novo(); const a = alvo("mp4"), c = new AbortController();
  const p = b.baixarArquivo(buscar, `${base}/lento.mp4`, a, { sinal: c.signal, aoProgresso: () => c.abort() });
  await assert.rejects(p, (e) => e.codigo === "cancelado");
  assert.equal(fs.existsSync(a), false); assert.deepEqual(sobras(), []);
});

test("HLS: da mestre pega a melhor qualidade, decifra AES-128 (IV da lista e da sequência) e junta na ordem", async () => {
  novo(); const vistos = [];
  const r = await b.baixarHls(buscar, `${base}/hls/master.m3u8`, livre(), { aoProgresso: (p) => vistos.push(p.fracao) });
  assert.equal(path.extname(r.arquivo), ".ts"); assert.equal(r.audio, null);
  assert.ok(fs.readFileSync(r.arquivo).equals(Buffer.concat([seg(0), seg(1), seg(2)])));
  assert.equal(pedidos.includes("/hls/baixa/x.ts"), false, "a qualidade menor não é baixada");
  assert.equal(pedidos.filter((p) => p === "/hls/chave.key").length, 1, "a chave é pedida uma vez só");
  assert.equal(vistos.at(-1), 1); assert.deepEqual(sobras(), []);
});

test("HLS fMP4: o mapa vai na frente e os pedaços vêm por faixa de bytes do mesmo arquivo", async () => {
  novo();
  const r = await b.baixarHls(buscar, `${base}/fmp4/index.m3u8`, livre());
  assert.equal(path.extname(r.arquivo), ".mp4");
  assert.ok(fs.readFileSync(r.arquivo).equals(FMP4), "mapa + pedaço 1 + pedaço 2 = o arquivo original");
});

test("HLS com áudio separado: sai um arquivo de vídeo e um de áudio, para quem chama juntar", async () => {
  novo();
  const r = await b.baixarHls(buscar, `${base}/separado/master.m3u8`, livre());
  assert.equal(fs.readFileSync(r.arquivo, "utf8"), "V0V1");
  assert.match(path.basename(r.audio), / \(áudio\)\.aac$/); assert.equal(fs.readFileSync(r.audio, "utf8"), "A0");
  assert.equal(r.bytes, 6);
});

test("HLS: DRM e ao vivo são recusados com o motivo, sem baixar pedaço nenhum", async () => {
  novo();
  await assert.rejects(b.baixarHls(buscar, `${base}/drm/index.m3u8`, livre()), (e) => e.codigo === "drm" && /DRM/.test(e.message));
  await assert.rejects(b.baixarHls(buscar, `${base}/vivo/index.m3u8`, livre()), (e) => e.codigo === "ao-vivo");
  assert.deepEqual(pedidos.filter((p) => p.endsWith(".ts")), []);
  assert.deepEqual(await b.resumirHls(buscar, `${base}/drm/index.m3u8`).then((x) => x.recusa), b.RECUSA_DRM);
  assert.deepEqual(await b.resumirHls(buscar, `${base}/vivo/index.m3u8`).then((x) => x.recusa), b.RECUSA_AO_VIVO);
});

test("HLS: pedaço que sumiu derruba o download inteiro e não sobra arquivo; 503 passageiro é tentado de novo", async () => {
  novo(); const l = livre();
  await assert.rejects(b.baixarHls(buscar, `${base}/falha/index.m3u8`, l), (e) => e.codigo === "recusado");
  assert.equal(fs.existsSync(l("ts")), false); assert.deepEqual(sobras(), []);
  novo();
  const r = await b.baixarHls(buscar, `${base}/instavel/index.m3u8`, livre());
  assert.equal(fs.readFileSync(r.arquivo, "utf8"), "na segunda");
});

test("resumo de uma transmissão sem baixar: qualidade, duração, áudio separado e as listas filhas", async () => {
  novo();
  const r = await b.resumirHls(buscar, `${base}/hls/master.m3u8`);
  assert.deepEqual({ altura: r.altura, segundos: r.segundos, audioSeparado: r.audioSeparado, recusa: r.recusa }, { altura: 720, segundos: 10.5, audioSeparado: false, recusa: null });
  assert.deepEqual(r.filhas, [`${base}/hls/baixa/index.m3u8`, `${base}/hls/alta/index.m3u8`]);
  assert.equal((await b.resumirHls(buscar, `${base}/separado/master.m3u8`)).audioSeparado, true);
  assert.deepEqual(pedidos.filter((p) => /\.(ts|aac|key)$/.test(p)), [], "resumir não baixa mídia");
});
