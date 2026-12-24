// A página de vendas do meu-bot-video: o preço vem do Marketplace e nada nela é barrado pela CSP do site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { comIntervalo, paginaDoVideo } from "../dist/video-pagina.js";
import { paginaForaDoAr } from "../dist/site-core.js";

const ler = (n) => readFileSync(new URL(`../public/site/${n}`, import.meta.url), "utf8");

test("página do meu-bot-video: o preço e a conta por vídeo saem do valor do Marketplace", () => {
  const p = paginaDoVideo(ler("lp-meu-bot-video.html"), 99700);
  assert.ok(p.includes("<span>R$ 997</span>") && p.includes("R$ 124,63") && p.includes('data-preco="997"'));
  const outro = paginaDoVideo(ler("lp-meu-bot-video.html"), 19700);
  assert.ok(outro.includes("<span>R$ 197</span>") && !outro.includes("997"), "nenhum preço escrito à mão no modelo");
  assert.ok(!/\{\{|MODELO/.test(p), "sem marca do modelo sobrando");
  assert.ok(p.includes('href="/account/marketplace/videos"') && p.includes('href="/meu-bot-video"'));
});

test("página do meu-bot-video: sem estilo nem script embutido (a CSP barra), o modelo cru fora do ar e os arquivos no lugar", () => {
  const html = ler("lp-meu-bot-video.html"), js = ler("video.js");
  assert.ok(!/\sstyle=|<style|\son\w+=/i.test(html) && (html.match(/<script\b/gi) ?? []).length === (html.match(/<script src="\//g) ?? []).length && !/style="/.test(js));
  assert.ok(paginaForaDoAr("/site/lp-meu-bot-video.html") && paginaForaDoAr("/site/lp-meu-bot-video"));
  const nomes = [...js.matchAll(/\{ a: "(\w+)"/g)].map((m) => m[1]);
  assert.equal(nomes.length, 10);
  for (const n of nomes) for (const x of [".mp4", ".jpg"]) assert.ok(existsSync(new URL(`../public/site/video/${n}${x}`, import.meta.url)), n + x);
});

test("vídeo do site: o pedido parcial responde 206 (o Safari não toca sem isso); sem Range, o arquivo inteiro", async () => {
  const pedir = (r) => comIntervalo(new Response("0123456789", { headers: { "content-type": "video/mp4" } }), r);
  for (const [r, status, corpo, intervalo] of [["bytes=0-1", 206, "01", "bytes 0-1/10"], ["bytes=4-", 206, "456789", "bytes 4-9/10"], ["bytes=-3", 206, "789", "bytes 7-9/10"], ["bytes=8-99", 206, "89", "bytes 8-9/10"], ["bytes=10-", 416, "", "bytes */10"], ["bytes=5-2", 200, "0123456789", null], [null, 200, "0123456789", null], ["bytes=0-1,3-4", 200, "0123456789", null]]) {
    const res = await pedir(r);
    assert.deepEqual([res.status, await res.text(), res.headers.get("content-range")], [status, corpo, intervalo], String(r));
    assert.equal(res.headers.get("accept-ranges"), "bytes");
  }
  assert.equal((await comIntervalo(new Response(null, { status: 404 }), "bytes=0-1")).status, 404);
});
