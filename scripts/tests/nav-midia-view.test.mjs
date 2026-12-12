import test from "node:test";
import assert from "node:assert/strict";
import { acaoDaMidia, dicaDoBotao, linhaDaMidia, midiaEmCurso, progressoDaMidia, rotuloDoBotao } from "../../dist/renderer/lib/nav-midia-view.js";

const midia = (extra = {}) => ({ id: "0123456789ab", tipo: "arquivo", nome: "Aula 03.mp4", detalhe: "MP4 · 18 MB · cdn.site.com", recusa: null, baixa: null, ...extra });
const baixa = (estado, extra = {}) => ({ estado, fracao: null, recebido: 0, arquivo: null, nota: null, erro: null, ...extra });

test("botão da barra: só a seta com uma mídia, a contagem a partir de duas; a dica diz o que há e o que anda", () => {
  assert.equal(rotuloDoBotao([midia()]), "⬇");
  assert.equal(rotuloDoBotao([midia(), midia(), midia()]), "⬇ 3");
  assert.equal(dicaDoBotao([midia()]), "Esta página carregou 1 vídeo ou áudio. Clique para baixar.");
  assert.equal(dicaDoBotao([midia(), midia({ baixa: baixa("baixando") })]), "Esta página carregou 2 vídeos ou áudios; 1 download em andamento. Clique para ver.");
});

test("linha parada: o detalhe; mídia que o app não baixa diz o motivo e não tem botão", () => {
  assert.equal(linhaDaMidia(midia()), "MP4 · 18 MB · cdn.site.com");
  assert.deepEqual(acaoDaMidia(midia()), { acao: "baixar", rotulo: "Baixar" });
  const drm = midia({ tipo: "hls", detalhe: "HLS · 1080p · 12 min", recusa: "protegido por DRM: o app não baixa" });
  assert.equal(linhaDaMidia(drm), "HLS · 1080p · 12 min · protegido por DRM: o app não baixa");
  assert.equal(acaoDaMidia(drm), null);
});

test("baixando: porcentagem quando se sabe o tamanho, senão o que já veio; dá para cancelar", () => {
  const a = midia({ baixa: baixa("baixando", { fracao: 0.426, recebido: 7_864_320 }) });
  assert.equal(linhaDaMidia(a), "baixando… 42% (7,5 MB)"); assert.equal(progressoDaMidia(a), 42);
  assert.equal(midiaEmCurso(a), true); assert.deepEqual(acaoDaMidia(a), { acao: "cancelar", rotulo: "Cancelar" });
  const semTamanho = midia({ baixa: baixa("baixando", { recebido: 300_000 }) });
  assert.equal(linhaDaMidia(semTamanho), "baixando… 293 KB"); assert.equal(progressoDaMidia(semTamanho), null);
  assert.equal(linhaDaMidia(midia({ baixa: baixa("baixando", { fracao: 0 }) })), "baixando… 0%", "no começo, sem parênteses vazios");
  const juntando = midia({ baixa: baixa("juntando") });
  assert.equal(linhaDaMidia(juntando), "convertendo para .mp4…"); assert.equal(acaoDaMidia(juntando).acao, "cancelar"); assert.equal(midiaEmCurso(juntando), true);
});

test("fim: pronto mostra onde ficou (e a nota, se houver); erro e cancelado deixam baixar de novo", () => {
  const pronto = midia({ baixa: baixa("pronto", { fracao: 1, arquivo: "~/Downloads/Aula 03.mp4" }) });
  assert.equal(linhaDaMidia(pronto), "salvo em ~/Downloads/Aula 03.mp4"); assert.deepEqual(acaoDaMidia(pronto), { acao: "mostrar", rotulo: "Mostrar" });
  assert.equal(midiaEmCurso(pronto), false); assert.equal(progressoDaMidia(pronto), null);
  assert.equal(linhaDaMidia(midia({ baixa: baixa("pronto", { arquivo: "~/Downloads/a.ts", nota: "Arquivo .ts: abre no VLC." }) })), "salvo em ~/Downloads/a.ts. Arquivo .ts: abre no VLC.");
  const erro = midia({ baixa: baixa("erro", { erro: "o site recusou o download (403)" }) });
  assert.equal(linhaDaMidia(erro), "não baixou: o site recusou o download (403)"); assert.deepEqual(acaoDaMidia(erro), { acao: "baixar", rotulo: "Baixar de novo" });
  const cancelado = midia({ baixa: baixa("cancelado") });
  assert.equal(linhaDaMidia(cancelado), "cancelado · MP4 · 18 MB · cdn.site.com"); assert.equal(acaoDaMidia(cancelado).rotulo, "Baixar de novo");
});
