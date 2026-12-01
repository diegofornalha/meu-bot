// O app lê o catálogo à venda do /config.js do console (src/main/modulos/modulos-assinar-core.ts, ofertasDoConfigJs, na
// raiz do repositório): é de lá que a página Módulos tira o preço e a página do Marketplace do botão "Assinar". Este
// teste segura o formato de que o app depende; mudar o config.js sem mudar o app deixa a oferta sumir em silêncio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const PREFIXO = "window.MEU_BOT_CONTA = ";

test("config.js do console: pagamentos, add-ons (nome, rótulo, centavos) e o slug de cada um no marketplace, no formato que o app lê", async () => {
  const persist = mkdtempSync(join(tmpdir(), "conta-d1-"));
  const { getPlatformProxy } = req("wrangler");
  const px = await getPlatformProxy({ configPath: api + "/wrangler.toml", environment: "staging", persist: { path: persist } });
  try {
    const DB = px.env.DB;
    for (const f of readdirSync(api + "/migrations").sort()) {
      const sql = readFileSync(api + "/migrations/" + f, "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
      for (const st of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(st).run();
    }
    const worker = (await import("../dist/index.js")).default;
    const ADDONS = '{"meu-bot-finance":{"produto":"prod_financas1","centavos":99700,"rotulo":"Finanças"},"meu-bot-video":{"produto":"prod_video1","centavos":19700,"rotulo":"Vídeos"}}';
    const env = { ...px.env, DB, GA_ID: "", ABACATEPAY_KEY: "abc_dev_x", ABACATEPAY_WEBHOOK_SECRET: "s".repeat(40), ABACATEPAY_ADDONS: ADDONS };
    const ler = async (e) => {
      const r = await worker.fetch(new Request(`${e.CONSOLE_ORIGIN}/config.js`), e, { waitUntil() {} });
      assert.equal(r.status, 200);
      const t = (await r.text()).trim();
      assert.ok(t.startsWith(PREFIXO), t.slice(0, 40));
      return JSON.parse(t.slice(PREFIXO.length).replace(/;\s*$/, ""));
    };
    const cfg = await ler(env);
    assert.equal(cfg.pagamentos, "1");
    assert.equal(typeof cfg.addons, "string", "addons vem como JSON dentro de texto");
    assert.deepEqual(JSON.parse(cfg.addons), [{ nome: "meu-bot-finance", rotulo: "Finanças", centavos: 99700 }, { nome: "meu-bot-video", rotulo: "Vídeos", centavos: 19700 }]);
    const slugs = Object.fromEntries(JSON.parse(cfg.marketplace).map((i) => [i.id, i.slug]));
    assert.equal(slugs["meu-bot-finance"], "financas");
    assert.match(slugs["meu-bot-video"], /^[a-z0-9-]{1,60}$/, "todo add-on à venda tem a página dele no Marketplace");
    // Pagamentos desligados: nada à venda (o app cai no aviso sem preço).
    const desligado = await ler({ ...env, ABACATEPAY_KEY: "" });
    assert.equal(desligado.pagamentos, "");
    assert.deepEqual(JSON.parse(desligado.addons), []);
  } finally {
    await px.dispose();
    rmSync(persist, { recursive: true, force: true });
  }
});
