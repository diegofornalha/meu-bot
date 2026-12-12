import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const m = createRequire(import.meta.url)("../../dist/main/navegador/nav-midia-core.js");

const resp = (url, recurso, cabecalhos, status = 200) => ({ url, recurso, status, cabecalhos });

test("classificar: arquivo é só o que o <video>/<audio> pediu direto; vídeo por fetch são pedaços e fica de fora", () => {
  const a = m.classificar(resp("https://cdn.site.com/aula-03.mp4#t=10", "media", { "Content-Type": ["video/mp4"], "Content-Length": ["18454256"] }));
  assert.deepEqual(a, { chave: "https://cdn.site.com/aula-03.mp4", tipo: "arquivo", url: "https://cdn.site.com/aula-03.mp4", mime: "video/mp4", ext: "mp4", bytes: 18454256 });
  assert.equal(m.classificar(resp("https://cdn.site.com/seg-12.mp4", "xhr", { "content-type": "video/mp4", "content-length": "900000" })), null, "pedaço que o player junta na memória");
  assert.equal(m.classificar(resp("https://cdn.site.com/seg-12.ts", "media", { "content-type": "video/mp2t" })), null, "pedaço MPEG-TS");
  assert.equal(m.classificar(resp("https://site.com/app.js", "script", { "content-type": "text/javascript" })), null);
  assert.equal(m.classificar(resp("blob:https://site.com/123", "media", { "content-type": "video/mp4" })), null, "só http(s)");
  assert.equal(m.classificar(resp("https://cdn.site.com/a.mp4", "media", { "content-type": "video/mp4" }, 404)), null);
});

test("classificar: o player pede por faixas (206) e o tamanho total vem de Content-Range; som de interface não entra", () => {
  const a = m.classificar(resp("https://cdn.site.com/v", "media", { "content-type": "video/webm; codecs=vp9", "content-range": "bytes 0-1023/52428800", "content-length": "1024" }, 206));
  assert.equal(a.bytes, 52428800); assert.equal(a.ext, "webm"); assert.equal(a.mime, "video/webm");
  assert.equal(m.classificar(resp("https://site.com/clique.mp3", "media", { "content-type": "audio/mpeg", "content-length": "20480" })), null, "20 KB: aviso sonoro");
  const semTamanho = m.classificar(resp("https://site.com/podcast", "media", { "content-type": "audio/mpeg" }));
  assert.equal(semTamanho.bytes, null); assert.equal(semTamanho.ext, "mp3");
  const octeto = m.classificar(resp("https://site.com/dl/filme.mkv?t=1", "media", { "content-type": "application/octet-stream", "content-length": "9000000" }));
  assert.equal(octeto.ext, "mkv", "sem tipo de mídia, vale a extensão do endereço");
});

test("classificar: lista HLS pelo tipo ou pela extensão, venha de fetch ou do próprio <video>", () => {
  for (const r of [
    resp("https://cdn.site.com/hls/master.m3u8?token=abc", "xhr", { "content-type": "application/vnd.apple.mpegurl" }),
    resp("https://cdn.site.com/hls/master.m3u8?token=abc", "media", { "content-type": "text/plain" }),
    resp("https://cdn.site.com/play?id=9", "other", { "content-type": "application/x-mpegURL; charset=utf-8" }),
  ]) assert.equal(m.classificar(r)?.tipo, "hls", r.url);
});

test("Referer como o navegador mandaria: inteiro na mesma origem, só a origem para outro site, nada de https para http", () => {
  assert.equal(m.refererPara("https://site.com/v/a.mp4", "https://site.com/assistir?v=9#t=3"), "https://site.com/assistir?v=9");
  assert.equal(m.refererPara("https://cdn.outro.com/a.mp4", "https://site.com/assistir?v=9"), "https://site.com/");
  assert.equal(m.refererPara("http://cdn.outro.com/a.mp4", "https://site.com/assistir"), null, "de https para http o navegador não manda");
  assert.equal(m.refererPara("https://cdn.outro.com/a.mp4", "https://usuario:senha@site.com/x"), "https://site.com/", "credencial do endereço nunca vai");
  assert.equal(m.refererPara("https://site.com/a.mp4", "https://usuario:senha@site.com/x"), "https://site.com/x");
  for (const pagina of [null, "", "about:blank", "chrome-extension://abc/popup.html", "lixo"]) assert.equal(m.refererPara("https://site.com/a.mp4", pagina), null, String(pagina));
});

test("nome do arquivo: o do endereço quando é nome de gente; nome de máquina perde para o título da página", () => {
  assert.equal(m.nomeDoArquivo("Qualquer título", "https://cdn.site.com/v/Aula%2003%20-%20Fun%C3%A7%C3%B5es.mp4?x=1", "mp4"), "Aula 03 - Funções.mp4");
  assert.equal(m.nomeDoArquivo("Curso: Aula 3 / Funções?", "https://cdn.site.com/hls/master.m3u8", "ts"), "Curso Aula 3 Funções.ts");
  assert.equal(m.nomeDoArquivo("Meu vídeo", "https://cdn.site.com/9f8a7b6c5d4e3f2a1b0c.mp4", "mp4"), "Meu vídeo.mp4", "hash não é nome");
  assert.equal(m.nomeDoArquivo("", "https://cdn.site.com/videoplayback", "mp4"), "videoplayback.mp4", "sem título, o que houver");
  assert.equal(m.nomeDoArquivo("", "https://cdn.site.com/", "mp3"), "midia.mp3");
  assert.equal(m.nomeDoArquivo("Aula", "https://cdn.site.com/index_720-2.m3u8", "ts"), "Aula.ts", "nome de máquina com números");
  // O nome vem do endereço, que é do site: a regra não pode ter repetição dentro de repetição (o CodeQL acusou
  // retrocesso exponencial em "hls" seguido de muitos zeros; com a regra antiga esta linha não terminava).
  assert.equal(m.nomeDoArquivo("Aula", `https://cdn.site.com/hls${"0".repeat(90)}x.mp4`, "mp4"), `hls${"0".repeat(90)}x.mp4`);
  assert.equal(m.nomeLimpo("../../etc/passwd"), "etc passwd", "nada de barra nem de ponto na frente");
  assert.ok(m.nomeLimpo("a".repeat(500)).length <= 100);
});

test("nome livre: não grava por cima; acha o primeiro (n) vago", () => {
  const tem = new Set(["a.mp4", "a (2).mp4"]);
  assert.equal(m.nomeLivre("b.mp4", (n) => tem.has(n)), "b.mp4");
  assert.equal(m.nomeLivre("a.mp4", (n) => tem.has(n)), "a (3).mp4");
});

test("textos: tamanho e duração como a pessoa lê", () => {
  assert.equal(m.bytesLegiveis(18454256), "18 MB"); assert.equal(m.bytesLegiveis(5 * 1024 * 1024 + 300000), "5,3 MB");
  assert.equal(m.bytesLegiveis(3 * 1024 ** 3), "3,00 GB"); assert.equal(m.bytesLegiveis(2048), "2 KB");
  assert.equal(m.duracaoLegivel(42), "42 s"); assert.equal(m.duracaoLegivel(725), "12 min"); assert.equal(m.duracaoLegivel(3900), "1 h 05 min");
  assert.equal(m.detalheHls(1080, 725), "HLS · 1080p · 12 min"); assert.equal(m.detalheHls(null, null), "HLS");
});

const MESTRE = `#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Português",LANGUAGE="pt",DEFAULT=YES,URI="audio/pt.m3u8"
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",LANGUAGE="en",DEFAULT=NO,URI="audio/en.m3u8"
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="sub",NAME="pt",URI="sub/pt.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,CODECS="avc1.4d401e,mp4a.40.2",AUDIO="aud"
360p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080,CODECS="avc1.640028,mp4a.40.2",AUDIO="aud"
1080p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720,AUDIO="aud"
https://outro.cdn.com/720p/index.m3u8
`;

test("lista mestre: qualidades com endereço absoluto, áudio separado do grupo, a melhor é a mais alta", () => {
  const p = m.lerPlaylist(MESTRE, "https://cdn.site.com/v/9/master.m3u8?t=1");
  assert.equal(p.tipo, "mestre");
  assert.deepEqual(p.variantes.map((v) => [v.url, v.altura, v.banda]), [
    ["https://cdn.site.com/v/9/360p/index.m3u8", 360, 800000],
    ["https://cdn.site.com/v/9/1080p/index.m3u8", 1080, 5000000],
    ["https://outro.cdn.com/720p/index.m3u8", 720, 2500000],
  ]);
  assert.equal(p.audios.length, 2, "legenda não é áudio");
  const v = m.melhorVariante(p.variantes);
  assert.equal(v.altura, 1080);
  assert.equal(m.audioDaVariante(v, p.audios).url, "https://cdn.site.com/v/9/audio/pt.m3u8", "o padrão do grupo");
  assert.equal(m.audioDaVariante({ ...v, audio: null }, p.audios), null);
  assert.equal(m.melhorVariante([]), null);
  assert.equal(m.melhorVariante([{ url: "a", banda: 1, altura: null, largura: null, audio: null }, { url: "b", banda: 9, altura: null, largura: null, audio: null }]).url, "b", "sem resolução, a maior banda");
});

test("lista de mídia: pedaços, duração, sequência, chave AES-128 e fim", () => {
  const p = m.lerPlaylist(`#EXTM3U
#EXT-X-TARGETDURATION:6
#EXT-X-MEDIA-SEQUENCE:7
#EXT-X-KEY:METHOD=AES-128,URI="chave.key",IV=0x000102030405060708090A0B0C0D0E0F
#EXTINF:6.0,
seg7.ts
#EXTINF:4.5,
seg8.ts
#EXT-X-KEY:METHOD=NONE
#EXTINF:2,
https://outro.cdn.com/seg9.ts
#EXT-X-ENDLIST
`, "https://cdn.site.com/v/1080p/index.m3u8");
  assert.equal(p.tipo, "midia"); assert.equal(p.fim, true); assert.equal(p.protegida, null); assert.equal(p.segundos, 12.5);
  assert.deepEqual(p.segmentos.map((s) => [s.url, s.seq, s.chave?.url ?? null]), [
    ["https://cdn.site.com/v/1080p/seg7.ts", 7, "https://cdn.site.com/v/1080p/chave.key"],
    ["https://cdn.site.com/v/1080p/seg8.ts", 8, "https://cdn.site.com/v/1080p/chave.key"],
    ["https://outro.cdn.com/seg9.ts", 9, null],
  ]);
  assert.equal(p.segmentos[0].chave.iv, "000102030405060708090a0b0c0d0e0f");
  assert.equal(m.extensaoHls(p.segmentos), "ts");
});

test("lista de mídia: fMP4 com mapa e pedaços por faixa de bytes do mesmo arquivo", () => {
  const p = m.lerPlaylist(`#EXTM3U
#EXT-X-PLAYLIST-TYPE:VOD
#EXT-X-MAP:URI="tudo.mp4",BYTERANGE="800@0"
#EXTINF:4,
#EXT-X-BYTERANGE:1000@800
tudo.mp4
#EXTINF:4,
#EXT-X-BYTERANGE:500
tudo.mp4
`, "https://cdn.site.com/v/index.m3u8");
  assert.equal(p.fim, true, "VOD sem ENDLIST ainda é uma lista completa");
  assert.deepEqual(p.segmentos.map((s) => s.faixa), [{ inicio: 800, tamanho: 1000 }, { inicio: 1800, tamanho: 500 }], "sem @, continua de onde a anterior parou");
  assert.deepEqual(p.segmentos[0].mapa, { url: "https://cdn.site.com/v/tudo.mp4", faixa: { inicio: 0, tamanho: 800 } });
  assert.equal(m.extensaoHls(p.segmentos), "mp4");
});

test("lista de mídia: DRM é reconhecido (e não vira chave), ao vivo não tem fim", () => {
  const fairplay = m.lerPlaylist(`#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI="skd://chave",KEYFORMAT="com.apple.streamingkeydelivery"\n#EXTINF:4,\na.ts\n#EXT-X-ENDLIST\n`, "https://c.com/i.m3u8");
  assert.match(fairplay.protegida, /DRM/); assert.equal(fairplay.segmentos[0].chave, null);
  const sample = m.lerPlaylist(`#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI="https://c.com/k"\n#EXTINF:4,\na.ts\n#EXT-X-ENDLIST\n`, "https://c.com/i.m3u8");
  assert.match(sample.protegida, /SAMPLE-AES/);
  const vivo = m.lerPlaylist(`#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:900\n#EXTINF:4,\na.ts\n#EXTINF:4,\nb.ts\n`, "https://c.com/i.m3u8");
  assert.equal(vivo.fim, false); assert.equal(vivo.protegida, null);
  assert.throws(() => m.lerPlaylist("<html>404</html>", "https://c.com/i.m3u8"), /não é uma lista HLS/);
  assert.equal(m.lerPlaylist(`#EXTM3U\n#EXTINF:4,\nfile:///etc/passwd\n#EXTINF:4,\nok.ts\n#EXT-X-ENDLIST`, "https://c.com/i.m3u8").segmentos.length, 1, "pedaço fora de http(s) não entra");
});

test("IV do pedaço: o da lista, ou o número de sequência em 16 bytes", () => {
  assert.deepEqual([...m.ivDoSegmento({ seq: 5, chave: { url: "k", iv: "000102030405060708090a0b0c0d0e0f" } })], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual([...m.ivDoSegmento({ seq: 258, chave: { url: "k", iv: null } })], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2]);
  assert.deepEqual(m.atributosHls('BANDWIDTH=1,CODECS="a,b",NAME="x y"'), { BANDWIDTH: "1", CODECS: "a,b", NAME: "x y" }, "vírgula dentro das aspas não separa");
});
