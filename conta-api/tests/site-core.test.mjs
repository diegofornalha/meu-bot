// http → https: o Worker atende os dois esquemas, então o redirecionamento é dele (e o HSTS, em SEGURANCA).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { varsDoWrangler } from "../../scripts/release-core.mjs";
import { llmsPorPagamentos, paginaDaPromoDesligada, caminhoCanonico, ehAliasDoSite, paraHttps, redirecionamentoInicial, semBarraFinal, paginaForaDoAr, PAGINAS_FORA_DO_AR } from "../dist/site-core.js";

test("paraHttps: http vira https com caminho e query; https e lixo ficam null", () => {
  assert.equal(paraHttps("http://agentesgrok.com/"), "https://agentesgrok.com/");
  assert.equal(paraHttps("http://agentesgrok.com/obrigado?ver=1#x"), "https://agentesgrok.com/obrigado?ver=1#x");
  assert.equal(paraHttps("http://console.agentesgrok.com:80/account/plan"), "https://console.agentesgrok.com/account/plan");
  assert.equal(paraHttps("https://agentesgrok.com/"), null);
  assert.equal(paraHttps("nada"), null);
});

test("semBarraFinal: /baixar/ vira /baixar; a raiz e caminhos sem barra ficam null", () => {
  assert.equal(semBarraFinal("/baixar/"), "/baixar");
  assert.equal(semBarraFinal("/guias/ia-que-le-seu-gmail//"), "/guias/ia-que-le-seu-gmail");
  assert.equal(semBarraFinal("/grok-no-whatsapp"), null);
  assert.equal(semBarraFinal("/"), null);
  assert.equal(semBarraFinal("//"), null);
});

test("ehAliasDoSite: www e .com.br (com e sem www) são aliases; o principal, subdomínios e lixo não", () => {
  const s = "https://agentesgrok.com";
  for (const h of ["www.agentesgrok.com", "agentesgrok.com.br", "www.agentesgrok.com.br", "AgentesGrok.com.br"]) assert.equal(ehAliasDoSite(h, s), true, h);
  for (const h of ["agentesgrok.com", "auth.agentesgrok.com", "console.agentesgrok.com.br", "agentesgrok.com.br.evil.com"]) assert.equal(ehAliasDoSite(h, s), false, h);
  assert.equal(ehAliasDoSite("www.site-staging.agentesgrok.com", "https://site-staging.agentesgrok.com"), true);
  assert.equal(ehAliasDoSite("x", "lixo"), false);
});

test("redirecionamentoInicial: alias vai direto ao site principal em um salto (http ou https); o resto em http vira https", () => {
  const s = "https://agentesgrok.com";
  assert.equal(redirecionamentoInicial("http://www.agentesgrok.com/baixar?utm_source=x", s), "https://agentesgrok.com/baixar?utm_source=x");
  assert.equal(redirecionamentoInicial("https://www.agentesgrok.com/", s), "https://agentesgrok.com/");
  assert.equal(redirecionamentoInicial("http://agentesgrok.com.br/perguntas", s), "https://agentesgrok.com/perguntas");
  assert.equal(redirecionamentoInicial("http://www.agentesgrok.com.br/?gclid=1", s), "https://agentesgrok.com/?gclid=1");
  assert.equal(redirecionamentoInicial("http://agentesgrok.com/termos?a=1", s), "https://agentesgrok.com/termos?a=1");
  assert.equal(redirecionamentoInicial("http://console.agentesgrok.com/account/plan", s), "https://console.agentesgrok.com/account/plan");
  assert.equal(redirecionamentoInicial("https://agentesgrok.com/", s), null);
  assert.equal(redirecionamentoInicial("https://console.agentesgrok.com/", s), null);
  assert.equal(redirecionamentoInicial("nada", s), null);
});

test("caminhoCanonico: /index.html vira /, barra final sai; o canônico fica null", () => {
  assert.equal(caminhoCanonico("/index.html"), "/");
  assert.equal(caminhoCanonico("/baixar/"), "/baixar");
  assert.equal(caminhoCanonico("/"), null);
  assert.equal(caminhoCanonico("/perguntas"), null);
  assert.equal(caminhoCanonico("/guias/index.html"), null);
});

test("llmsPorPagamentos: a linha marcada sai sem a marca com pagamentos ligados e some com eles desligados", () => {
  const t = "- Plano: R$ 97.\n  Assine no console. <!--se-pagamentos-->\n- Outro";
  assert.equal(llmsPorPagamentos(t, true), "- Plano: R$ 97.\n  Assine no console.\n- Outro");
  assert.equal(llmsPorPagamentos(t, false), "- Plano: R$ 97.\n- Outro");
});

test("paginaForaDoAr: o rascunho dos planos e o modelo das páginas de app não saem em nenhum ambiente, em nenhuma forma do caminho do arquivo", () => {
  for (const c of ["/site/suporte.html", "/site/suporte", "/site/suporte/", "/site/app.html", "/site/app"]) assert.equal(paginaForaDoAr(c), true, c);
  // A página do Windows (versão de teste) e as outras saem nos dois ambientes.
  for (const c of ["/site/baixar-windows.html", "/site/perguntas.html", "/site/index.html", "/site/suporte.css"]) assert.equal(paginaForaDoAr(c), false, c);
  // /suporte não está no mapa de páginas: o caminho segue cru, não é um arquivo do site e cai na 404.
  assert.equal(paginaForaDoAr("/suporte"), false);
  for (const a of PAGINAS_FORA_DO_AR) assert.ok(readFileSync(new URL(`../public${a}`, import.meta.url), "utf8").includes("NÃO É SERVIDA"), `${a} diz no topo que não é servida`);
});

// O staging mostra o que o cliente vai ver na produção: nenhuma página troca conteúdo por ambiente. O que identifica
// o staging (faixa, selo e título) vem do site.js; noindex, /config.js, /health e a medição são do Worker.
const arquivosDoSite = (dir = new URL("../public/site/", import.meta.url)) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? arquivosDoSite(new URL(`${e.name}/`, dir)) : /\.(html|js|css|txt)$/.test(e.name) ? [new URL(e.name, dir)] : []);

test("site: nenhum arquivo marca conteúdo por canal (data-canal), e o Worker não reescreve a home por ambiente", () => {
  const arquivos = arquivosDoSite();
  assert.ok(arquivos.length > 10, "achou os arquivos do site");
  for (const a of arquivos) assert.ok(!/data-canal|dataset\.canal/.test(readFileSync(a, "utf8")), `${a.pathname} tem conteúdo por canal`);
  const worker = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  assert.ok(!/HTMLRewriter|porCanal/.test(worker), "o Worker entrega o HTML do site como está no repositório, igual nos dois canais");
});

test("site: no site.js o canal só identifica o ambiente (faixa, selo e título), e só um bloco depende dele", () => {
  const js = readFileSync(new URL("../public/site/site.js", import.meta.url), "utf8");
  assert.equal(js.match(/cfg\.canal/g)?.length, 1, "um uso só de cfg.canal");
  const bloco = /if \(cfg\.canal === "staging"\) \{([\s\S]*?)\n  \}/.exec(js)?.[1] ?? "";
  for (const marca of ['"rasc"', '"selo-canal"', 'document.title += " · staging"']) assert.ok(bloco.includes(marca), marca);
  assert.equal(bloco.trim().split("\n").length, 3, "faixa, selo e título; nada mais");
});

test("site: nenhuma página publicada aponta para o rascunho /suporte", () => {
  const fora = PAGINAS_FORA_DO_AR.map((a) => a.replace("/site/", ""));
  for (const a of arquivosDoSite()) {
    if (fora.some((f) => a.pathname.endsWith(`/public/site/${f}`))) continue;
    assert.ok(!/href="\/suporte\b/.test(readFileSync(a, "utf8")), `${a.pathname} linka /suporte`);
  }
});

test("home: o preço do Finanças escrito na página é o do catálogo de produção (wrangler.toml)", () => {
  const { producao } = varsDoWrangler(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"));
  assert.ok(producao.ABACATEPAY_ADDONS, "catálogo de produção no wrangler.toml");
  const centavos = JSON.parse(producao.ABACATEPAY_ADDONS)["meu-bot-finance"].centavos;
  const home = readFileSync(new URL("../public/site/index.html", import.meta.url), "utf8");
  assert.ok(home.includes(`R$ ${(centavos / 100).toLocaleString("pt-BR")} por mês, à parte do plano do agente.`), `a home deve mostrar R$ ${centavos / 100}`);
});

test("home: o preço por dia é o do plano de R$ 97 dividido por 30", () => {
  const centavos = Number(varsDoWrangler(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8")).producao.ABACATEPAY_PRECO_CENTAVOS);
  assert.ok(centavos > 0, "preço do plano no wrangler.toml");
  const porDia = (centavos / 100 / 30).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const home = readFileSync(new URL("../public/site/index.html", import.meta.url), "utf8");
  assert.ok(home.includes(`R$ ${porDia} por dia`), `a home deve dizer R$ ${porDia} por dia`);
  assert.ok(home.includes(`São R$ ${centavos / 100} por mês`), "e o valor do mês ao lado");
});

test("carrossel da home: o próximo quadro dá a volta nas pontas e o quadro à vista sai da rolagem", () => {
  const window = {};
  vm.runInNewContext(readFileSync(new URL("../public/site/carrossel.js", import.meta.url), "utf8"), { window });
  const { proximo, maisPerto } = window.MEU_BOT_CARROSSEL;
  assert.equal(proximo(0, 5, 1), 1);
  assert.equal(proximo(4, 5, 1), 0, "do último volta ao primeiro");
  assert.equal(proximo(0, 5, -1), 4, "do primeiro vai ao último");
  assert.equal(proximo(2, 0, 1), 0, "sem quadros");
  assert.equal(maisPerto(0, 400, 5), 0);
  assert.equal(maisPerto(790, 400, 5), 2);
  assert.equal(maisPerto(99999, 400, 5), 4, "não passa do último");
  assert.equal(maisPerto(100, 0, 5), 0, "largura ainda desconhecida");
});

test("celular da home: iPad conta como celular, o link para o Mac leva a campanha e a conversa leva o anúncio", () => {
  const window = {};
  vm.runInNewContext(readFileSync(new URL("../public/site/celular.js", import.meta.url), "utf8"), { window, URL, URLSearchParams });
  const { ehCelular, linkParaMac, refDoAnuncio, zapComRef, codigoVisita, corpoDoLead } = window.MEU_BOT_CELULAR;
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
  assert.equal(ehCelular("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5), true);
  assert.equal(ehCelular("Mozilla/5.0 (Linux; Android 15)", 5), true);
  assert.equal(ehCelular(mac, 0), false, "Mac de verdade");
  assert.equal(ehCelular(mac, 5), true, "o iPad se apresenta como Mac, mas tem tela de toque");
  assert.equal(ehCelular("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10), false, "notebook Windows com toque não é celular");

  const anuncio = "?utm_source=google&utm_medium=cpc&utm_campaign=grok-mac-teste&utm_content=empresario&gclid=AbCdEf1234567890";
  const PROD = "https://agentesgrok.com", STAGING = "https://site-staging.agentesgrok.com";
  assert.equal(linkParaMac(anuncio, "celular", PROD), "https://agentesgrok.com/?utm_source=google&utm_medium=cpc&utm_campaign=grok-mac-teste&utm_content=empresario-celular", "a campanha segue, o clique não");
  assert.equal(linkParaMac("?utm_source=google&utm_campaign=x", "windows", PROD), "https://agentesgrok.com/?utm_source=google&utm_campaign=x&utm_content=windows", "sem utm_content, o sufixo é o conteúdo");
  assert.equal(linkParaMac("", "celular", PROD), "https://agentesgrok.com/?utm_source=celular", "sem campanha, como era");
  assert.equal(linkParaMac("?gclid=AbCdEf1234567890", "celular", PROD), "https://agentesgrok.com/?utm_source=celular");
  assert.equal(linkParaMac("?utm_source=a%20b&utm_campaign=x", "celular", PROD), "https://agentesgrok.com/?utm_source=celular", "valor fora do formato não segue");
  // O link é o do site em que a pessoa está: quem testa no staging manda para si o staging, não a produção.
  assert.equal(linkParaMac("", "celular", STAGING), "https://site-staging.agentesgrok.com/?utm_source=celular");
  assert.equal(linkParaMac(anuncio, "windows", STAGING), "https://site-staging.agentesgrok.com/?utm_source=google&utm_medium=cpc&utm_campaign=grok-mac-teste&utm_content=empresario-windows");
  assert.equal(linkParaMac("", "celular", "http://localhost:8787"), "http://localhost:8787/?utm_source=celular", "o Worker rodando local");
  // Sem a origem, ou com algo que não é uma origem http, cai na produção (nunca num link quebrado).
  for (const o of [undefined, null, "", "null", "file://", "javascript:alert(1)", "https://x.com/caminho", "https://x.com?a=1"]) assert.equal(linkParaMac("", "celular", o), "https://agentesgrok.com/?utm_source=celular", String(o));
  // E o site.js passa a origem da página.
  assert.match(readFileSync(new URL("../public/site/site.js", import.meta.url), "utf8"), /cel\.linkParaMac\(location\.search, [^;]+, location\.origin\)/);

  assert.equal(refDoAnuncio(anuncio), "empresario");
  assert.equal(refDoAnuncio("?utm_source=google&utm_campaign=grok-mac-teste"), "grok-mac-teste");
  assert.equal(refDoAnuncio(""), null);
  const zap = "https://wa.me/5521923670743?text=Ol%C3%A1!%20Quero%20saber%20mais.";
  assert.equal(new URL(zapComRef(zap, "empresario")).searchParams.get("text"), "Olá! Quero saber mais. (ref: empresario)");
  assert.equal(zapComRef(zap, null), zap, "sem anúncio, o link fica como está");
  // O código da visita vai junto da referência, ou sozinho; o servidor aceita o que o site gera.
  assert.equal(new URL(zapComRef(zap, "empresario", "ABC234")).searchParams.get("text"), "Olá! Quero saber mais. (ref: empresario · cód: ABC234)");
  assert.equal(new URL(zapComRef(zap, null, "ABC234")).searchParams.get("text"), "Olá! Quero saber mais. (cód: ABC234)");
  assert.equal(codigoVisita(Uint8Array.from([0, 31, 32, 255, 8, 13])), "A9A9JP", "cada byte escolhe um dos 32 símbolos");
  assert.equal(codigoVisita(new Uint8Array(3)), null);
  assert.deepEqual({ ...corpoDoLead("ABC234", "celular", anuncio, { clientId: "1.1700000000", sessionId: "1700000001" }, "AbCdEf1234567890") }, { codigo: "ABC234", origem: "celular", gaClientId: "1.1700000000", gaSessionId: "1700000001", gclid: "AbCdEf1234567890", utmSource: "google", utmMedium: "cpc", utmCampaign: "grok-mac-teste", utmContent: "empresario" });
  assert.deepEqual({ ...corpoDoLead("ABC234", undefined, "?utm_source=a%20b", null, null) }, { codigo: "ABC234", origem: "site", gaClientId: null, gaSessionId: null, gclid: null, utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null });
});

test("home: no celular a conversa no WhatsApp vem antes de mandar o link, e o celular.js carrega antes do site.js", () => {
  const home = readFileSync(new URL("../public/site/index.html", import.meta.url), "utf8");
  assert.ok(home.indexOf('id="cta-cel-zap"') > 0 && home.indexOf('id="cta-cel-zap"') < home.indexOf('id="cta-cel-wa"'));
  assert.match(home, /id="cta-cel-zap"[^>]*data-ev="falar_whatsapp"[^>]*data-origem="celular"[^>]*href="https:\/\/wa\.me\/5521923670743\?/);
  assert.ok(home.indexOf("/site/celular.js") > 0 && home.indexOf("/site/celular.js") < home.indexOf("/site/site.js"));
});

test("teste grátis: os dias escritos no site, no login e no app são os do TRIAL_DIAS dos dois ambientes", () => {
  // Que os dois ambientes têm o mesmo TRIAL_DIAS é regra da paridade (tests/paridade-ambientes.test.mjs); aqui só os textos.
  const dias = [varsDoWrangler(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8")).producao.TRIAL_DIAS];
  assert.match(dias[0] ?? "", /^\d+$/, "TRIAL_DIAS de produção no wrangler.toml");
  const pub = new URL("../public/", import.meta.url);
  const arquivos = readdirSync(pub, { recursive: true }).filter((f) => /\.(html|txt)$/.test(String(f))).map((f) => new URL(String(f), pub));
  arquivos.push(new URL("../../src/renderer/picker.html", import.meta.url), new URL("../../README.md", import.meta.url));
  // Frases que falam do teste grátis: "N dias grátis", "grátis por N dias", "teste de N dias", "N dias de teste", "fim dos N dias", "testa N dias", "por N dias".
  const frases = [/(\d+) dias grátis/g, /grátis (?:por|de) (\d+) dias/g, /teste (?:de|por) (\d+) dias/g, /(\d+) dias de teste/g, /fim dos (\d+) dias/g, /testa (\d+) dias/g, /teste (?:o [^.<]{0,40} )?por (\d+) dias/g, /<small>por (\d+) dias<\/small>/g];
  let achados = 0;
  for (const u of arquivos) {
    const t = readFileSync(u, "utf8");
    for (const re of frases) for (const m of t.matchAll(re)) { achados++; assert.equal(m[1], dias[0], `${u.pathname.split("/conta-api/").pop()}: "${m[0]}" não bate com TRIAL_DIAS=${dias[0]}`); }
  }
  assert.ok(achados >= 40, `esperava dezenas de menções ao teste grátis, achei ${achados}`);
});

test("promoção: a página só sai com a promoção ligada, também pelo caminho do arquivo; as outras não mudam", () => {
  // Desligada, não sai por nenhuma forma do caminho do arquivo (os static assets resolvem as três para o mesmo arquivo).
  for (const c of ["/site/promocao.html", "/site/promocao", "/site/promocao/"]) {
    assert.equal(paginaDaPromoDesligada(c, false), true, c);
    assert.equal(paginaDaPromoDesligada(c, true), false, c);
  }
  assert.equal(paginaDaPromoDesligada("/site/promocao.css", false), false);
  assert.equal(paginaDaPromoDesligada("/site/perguntas.html", false), false);
  // Desligada, /promocao não está no mapa de páginas: o caminho segue cru, não é um arquivo e cai na 404 do site.
  assert.equal(paginaDaPromoDesligada("/promocao", false), false);
});

test("promoção: o prazo e o preço escritos no site são os do PROMO_DIAS e do PROMO_PRECO_CENTAVOS dos dois ambientes", () => {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const dias = [...toml.matchAll(/^PROMO_DIAS = "(\d+)"$/gm)].map((m) => m[1]);
  const centavos = [...toml.matchAll(/^PROMO_PRECO_CENTAVOS = "(\d+)"$/gm)].map((m) => Number(m[1]));
  assert.equal(dias.length, 2, "PROMO_DIAS em produção e no staging");
  assert.equal(centavos.length, 2, "PROMO_PRECO_CENTAVOS em produção e no staging");
  assert.equal(dias[0], dias[1]); assert.equal(centavos[0], centavos[1]);
  assert.equal([...toml.matchAll(/^PROMO_CUPOM = "([^"]*)"$/gm)].length, 2, "PROMO_CUPOM em produção e no staging");
  const preco = centavos[0] % 100 === 0 ? String(centavos[0] / 100) : (centavos[0] / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  const pub = new URL("../public/", import.meta.url);
  const arquivos = readdirSync(pub, { recursive: true }).filter((f) => /\.(html|txt|js)$/.test(String(f))).map((f) => String(f))
    // A promoção mensal (28 a 3) é outra, com o preço dela: conferida em oferta-mensal.test.mjs.
    .filter((f) => f !== "site/oferta.html");
  // O prazo da promoção ("N dias para assinar") é outra frase que não a do teste grátis; o preço vem sempre depois de "primeiro mês".
  const prazo = /(\d+) dias para assinar/g, valor = /primeiro mês(?: do Pro)?(?: sai)? por R\$ (\d+(?:,\d{2})?)/gi;
  const achados = {};
  for (const f of arquivos) {
    const t = readFileSync(new URL(f, pub), "utf8");
    let n = 0;
    for (const m of t.matchAll(prazo)) { n++; assert.equal(m[1], dias[0], `${f}: "${m[0]}" não bate com PROMO_DIAS=${dias[0]}`); }
    for (const m of t.matchAll(valor)) { n++; assert.equal(m[1], preco, `${f}: "${m[0]}" não bate com PROMO_PRECO_CENTAVOS=${centavos[0]}`); }
    if (n > 0) achados[f] = n;
  }
  assert.ok((achados["site/promocao.html"] ?? 0) >= 5, `a página da promoção diz o prazo e o preço (achei ${achados["site/promocao.html"] ?? 0})`);
  assert.ok(achados["site/termos.html"] > 0, "os termos citam a promoção");
});

test("promoção: a página é noindex, para quem já testou, e nada no site a divulga (só o console a linka)", () => {
  const dir = new URL("../public/site/", import.meta.url);
  const p = readFileSync(new URL("promocao.html", dir), "utf8");
  assert.match(p, /<h1>Primeiro mês do Pro por R\$ 1<\/h1>/);
  assert.match(p, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(p, /rel="canonical"/);
  assert.match(p, /Seu teste grátis acabou\? Você tem \d+ dias para assinar com o primeiro mês por R\$ 1\. Depois, R\$ 97 por mês\./);
  assert.match(p, /class="btn btn-primary" href="\/console" data-ev="plano_interesse" data-plano="promo-primeiro-mes">Assinar no console</);
  assert.equal([...p.matchAll(/class="btn/g)].length, 1, "um botão só: o do console");
  assert.match(p, /href="\/obrigado" data-ev="baixar_mac" data-origem="promocao">Teste grátis por \d+ dias</);
  assert.match(p, /Quem assina durante o teste paga o preço normal desde o primeiro mês\./);
  // Nenhuma outra página, o llms.txt ou o robots.txt leva a /promocao; a home e as perguntas nem citam a promoção.
  for (const f of readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(html|txt|js)$/.test(f) && f !== "promocao.html")) {
    const t = readFileSync(new URL(f, dir), "utf8");
    assert.doesNotMatch(t, /\/promocao/, `${f} não pode linkar a página da promoção`);
    // A promoção mensal é pública: a página dela e a faixa da home (site.js) falam do primeiro mês, com o preço vindo do servidor.
    if (!["termos.html", "oferta.html", "site.js"].includes(f)) assert.doesNotMatch(t, /primeiro mês(?: do Pro)?(?: sai)? por R\$|dias para assinar|data-promo/i, `${f} não pode citar a promoção`);
  }
  const worker = readFileSync(new URL("../src/novidades-core.ts", import.meta.url), "utf8");
  assert.doesNotMatch(worker, /promocao/, "fora do sitemap");
  // O console linka as regras a partir do cartão da promoção.
  assert.match(readFileSync(new URL("../public/console/console.js", import.meta.url), "utf8"), /a\.href = `\$\{cfg\.site\}\/promocao`/);
});

// O Worker de verdade (dist/index.js) com as vars de cada ambiente do wrangler.toml e os arquivos de public/ no lugar
// dos static assets: o que cada site responde.
const siteDosDoisCanais = async () => {
  const worker = (await import("../dist/index.js")).default;
  const vars = varsDoWrangler(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"));
  const ASSETS = { fetch: async (r) => { try { return new Response(readFileSync(new URL(`../public${new URL(r.url).pathname}`, import.meta.url)), { headers: { "content-type": "text/html; charset=utf-8" } }); } catch { return new Response(null, { status: 404 }); } } };
  const pedir = async (canal, caminho, mais = {}) => {
    const env = { ...vars[canal], ASSETS, ...mais };
    const r = await worker.fetch(new Request(env.SITE_ORIGIN + caminho), env, { waitUntil() {} });
    return { status: r.status, corpo: await r.text(), cabecalhos: Object.fromEntries(r.headers) };
  };
  return { pedir };
};

test("site: a home servida pelo Worker é a mesma nos dois canais; só o noindex difere", async () => {
  const { pedir } = await siteDosDoisCanais();
  const p = await pedir("producao", "/"), s = await pedir("staging", "/");
  assert.deepEqual([p.status, s.status], [200, 200]);
  assert.ok(p.corpo.includes('id="precos"') && p.corpo.includes("R$ 97"), "a home tem os planos");
  assert.equal(s.corpo, p.corpo, "o HTML da home do staging é o da produção, byte a byte");
  assert.equal(p.corpo, readFileSync(new URL("../public/site/index.html", import.meta.url), "utf8"), "e é o arquivo do repositório, sem reescrita");
  const diferentes = [...new Set([...Object.keys(p.cabecalhos), ...Object.keys(s.cabecalhos)])].filter((k) => p.cabecalhos[k] !== s.cabecalhos[k]).sort();
  assert.deepEqual(diferentes, ["x-robots-tag"]);
  assert.deepEqual([p.cabecalhos["x-robots-tag"], s.cabecalhos["x-robots-tag"]], [undefined, "noindex, nofollow"]);
  // O que identifica o ambiente: o canal no /config.js.
  for (const canal of ["producao", "staging"]) assert.ok((await pedir(canal, "/config.js")).corpo.includes(`"canal":"${canal}"`), canal);
});

test("site: o rascunho /suporte responde a 404 do site nos dois canais, também pelo caminho do arquivo", async () => {
  const { pedir } = await siteDosDoisCanais();
  const pagina404 = readFileSync(new URL("../public/site/404.html", import.meta.url), "utf8");
  for (const canal of ["producao", "staging"]) for (const caminho of ["/suporte", "/site/suporte.html", "/site/suporte"]) {
    const r = await pedir(canal, caminho);
    assert.deepEqual([r.status, r.corpo === pagina404], [404, true], `${canal} ${caminho}`);
  }
});

test("site: /mbp é a página do protocolo dos módulos, igual nos dois canais, na versão que o app lê", async () => {
  const { pedir } = await siteDosDoisCanais();
  const pagina = readFileSync(new URL("../public/site/mbp.html", import.meta.url), "utf8");
  for (const canal of ["producao", "staging"]) {
    const r = await pedir(canal, "/mbp");
    assert.deepEqual([r.status, r.corpo === pagina], [200, true], canal);
  }
  // A versão da página é a do validador que o app carrega (scripts/mbp/validar.mjs): MBP novo muda a página junto.
  const { MBP } = await import("../../scripts/mbp/validar.mjs");
  assert.match(pagina, new RegExp(`<p class="meta">MBP ${MBP} · atualizado em `));
  assert.ok(pagina.includes(`<code>"mbp": ${MBP}</code>`) && pagina.includes(`O que o selo MBP ${MBP} diz a quem instala`));
  assert.ok(pagina.includes('<link rel="canonical" href="https://agentesgrok.com/mbp">'));
  // As três regras que a pessoa vê, e o aviso de que o selo não é revisão de código.
  for (const frase of ["O que liga também desliga.", "Desligar não apaga nada seu.", "Quem libera é a licença, nunca o módulo.", "Ele não diz que alguém revisou o código"]) assert.ok(pagina.includes(frase), frase);
  // Os links do protocolo: o repositório e os três documentos, todos na conta dos módulos.
  const links = [...pagina.matchAll(/href="(https:\/\/github\.com\/[^"]+)"/g)].map((m) => m[1]);
  for (const doc of ["GUIA.md", "MBP.md", "ERROS.md"]) assert.ok(links.includes(`https://github.com/meu-bot-modulos/meu-bot-protocol/blob/main/${doc}`), doc);
  assert.deepEqual(links.filter((l) => !l.startsWith("https://github.com/meu-bot-modulos") && l !== "https://github.com/diegofornalha/meu-bot"), []);
  // A data que a página diz é a do sitemap (REVISAO_PAGINAS), e o llms.txt a cita.
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const m = /atualizado em (\d{1,2}) de ([a-zç]+) de (\d{4})\./.exec(pagina);
  const { REVISAO_PAGINAS } = await import("../dist/novidades-core.js");
  assert.equal(`${m[3]}-${String(MESES.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`, REVISAO_PAGINAS["/mbp"]);
  assert.ok(pagina.includes(`"dateModified": "${REVISAO_PAGINAS["/mbp"]}"`));
  assert.match(readFileSync(new URL("../public/site/llms.txt", import.meta.url), "utf8"), /^- \[MBP, o protocolo dos módulos\]\(https:\/\/agentesgrok\.com\/mbp\): /m, "a linha da página no llms.txt");
});

test("site: o atalho da conversa aberto no navegador (app antigo) cai na página que manda atualizar, não na 404", async () => {
  const { pedir } = await siteDosDoisCanais();
  const pagina = readFileSync(new URL("../public/site/link-do-app.html", import.meta.url), "utf8");
  assert.ok(pagina.includes('<meta name="robots" content="noindex, nofollow">') && pagina.includes("Atualizar agora") && !/ponte/i.test(pagina));
  // Os mesmos endereços que o app intercepta (src/shared/suporte-remoto.ts e src/shared/ponte-local.ts).
  const atalhos = [...readFileSync(new URL("../../src/shared/suporte-remoto.ts", import.meta.url), "utf8").matchAll(/"https:\/\/agentesgrok\.com(\/app\/[^"]+)"/g), ...readFileSync(new URL("../../src/shared/ponte-local.ts", import.meta.url), "utf8").matchAll(/"https:\/\/agentesgrok\.com(\/app\/[^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(atalhos.sort(), ["/app/este-computador?acesso=completo", "/app/este-computador?acesso=pasta", "/app/suporte?permitir=1"]);
  for (const canal of ["producao", "staging"]) for (const caminho of atalhos) {
    const r = await pedir(canal, caminho);
    assert.deepEqual([r.status, r.corpo === pagina], [200, true], `${canal} ${caminho}`);
  }
  // Com barra no fim, o 301 de sempre para o caminho canônico, com a query.
  const barra = await pedir("producao", "/app/suporte/?permitir=1");
  assert.deepEqual([barra.status, barra.cabecalhos.location], [301, "https://agentesgrok.com/app/suporte?permitir=1"]);
  // Fora dos atalhos, /app/… segue na 404 do site.
  assert.equal((await pedir("producao", "/app/outra-coisa")).status, 404);
});

test("site: com a promoção desligada, a página dela responde a 404 do site por todos os caminhos; ligada, /promocao sai", async () => {
  const { pedir } = await siteDosDoisCanais();
  const pagina404 = readFileSync(new URL("../public/site/404.html", import.meta.url), "utf8");
  for (const canal of ["producao", "staging"]) {
    for (const caminho of ["/promocao", "/site/promocao.html", "/site/promocao"]) {
      const r = await pedir(canal, caminho, { PROMO_CUPOM: "" });
      assert.deepEqual([r.status, r.corpo === pagina404], [404, true], `${canal} ${caminho}`);
    }
    const ligada = await pedir(canal, "/promocao", { PROMO_CUPOM: "PRIMEIROMES", ABACATEPAY_KEY: "abc_dev_x", ABACATEPAY_WEBHOOK_SECRET: "s".repeat(40) });
    assert.equal(ligada.status, 200, `${canal}: ligada, a página sai`);
    assert.equal(ligada.corpo, readFileSync(new URL("../public/site/promocao.html", import.meta.url), "utf8"));
  }
});

test("acessibilidade da home e dos planos: uma região principal, logo fora do nome do link e bolinhas do carrossel com nome e área de toque", () => {
  const ler = (nome) => readFileSync(new URL(`../public/site/${nome}`, import.meta.url), "utf8");
  for (const nome of ["index.html", "suporte.html"]) {
    const html = ler(nome);
    assert.equal(html.match(/<main[\s>]/g)?.length, 1, `${nome}: um <main>`);
    assert.ok(html.indexOf("</header>") < html.indexOf("<main") && html.indexOf("</main>") < html.indexOf("<footer"), `${nome}: o <main> fica entre o cabeçalho e o rodapé`);
    // O link da marca: o nome acessível é o texto visível ("meu-bot"); o logo "mb" não entra nele.
    assert.ok(html.includes('<a class="marca" href="/"><span class="logo" aria-hidden="true">mb</span><span>meu-bot</span></a>'), `${nome}: marca`);
  }
  const home = ler("index.html");
  const bolinhas = home.match(/id="carrossel-bolinhas">(.*?)<\/div>/s)?.[1] ?? "";
  const botoes = bolinhas.match(/<button[^>]*>/g) ?? [];
  assert.ok(botoes.length >= 2, "achou as bolinhas");
  for (const b of botoes) assert.match(b, /aria-label="[^"]+"/, b);
  // Todo aria-label de link com texto visível começa por esse texto (WCAG 2.5.3).
  for (const [, rotulo, texto] of home.matchAll(/<a [^>]*aria-label="([^"]+)"[^>]*>([^<]+)<\/a>/g)) assert.ok(rotulo.toLowerCase().startsWith(texto.replace(/[→\s]+$/, "").toLowerCase()), `"${rotulo}" × "${texto}"`);
  const css = ler("home.css");
  assert.match(css, /\.bolinhas button \{[^}]*min-width: 24px; height: 24px;/, "área de toque de 24 px");
  assert.match(css, /\.feito-por strong \{[^}]*color: var\(--ok-tx\)/, "rótulo dos pedidos no verde de contraste 4,5+");
});

// Um endereço por app: agentesgrok.com/<app> é a página e /download/<app> o arquivo, iguais nos dois sites.
test("site: /meu-bot é a página de download do meu-bot; /baixar leva a ela com 301, guardando a query", async () => {
  const { pedir } = await siteDosDoisCanais();
  for (const canal of ["producao", "staging"]) {
    const p = await pedir(canal, "/meu-bot");
    assert.equal(p.status, 200);
    assert.equal(p.corpo, readFileSync(new URL("../public/site/baixar.html", import.meta.url), "utf8"), "é o arquivo do repositório, sem reescrita");
    assert.ok(p.corpo.includes('<link rel="canonical" href="https://agentesgrok.com/meu-bot">'));
    // Mac ou Windows, como nas páginas dos outros apps: no Windows, o meu-bot estável (desde 9 dez 2026).
    assert.ok(p.corpo.includes('data-plataformas>') && p.corpo.includes('data-ev="baixar_mac" data-origem="baixar" data-plataforma="mac"'));
    assert.ok(p.corpo.includes('href="/download/meu-bot/windows" data-ev="baixar_app" data-app="meu-bot" data-plataforma="windows"'));
    assert.ok(p.corpo.includes('data-download="/download/meu-bot/windows.json"') && !p.corpo.includes("versão de teste"));
    const velho = await pedir(canal, "/baixar?utm_source=celular");
    assert.equal(velho.status, 301);
    assert.match(velho.cabecalhos.location, /\/meu-bot\?utm_source=celular$/);
  }
  // Nenhuma página do site linka mais o endereço antigo.
  for (const u of arquivosDoSite()) assert.ok(!/href="\/baixar"/.test(readFileSync(u, "utf8")), `${u.pathname} ainda linka /baixar`);
});

test("site: a página de cada app de teste sai igual nos dois sites, fora do Google, com o botão e a versão daquele app", async () => {
  const { pedir } = await siteDosDoisCanais();
  for (const app of ["meu-bot-staging", "meu-bot-video-staging", "meu-bot-compartilhado-staging"]) {
    const p = await pedir("producao", `/${app}`), s = await pedir("staging", `/${app}`);
    assert.deepEqual([p.status, s.status], [200, 200], app);
    assert.equal(s.corpo, p.corpo, `${app}: o HTML do staging é o da produção`);
    assert.ok(p.corpo.includes('<meta name="robots" content="noindex, nofollow">'), `${app}: fora do Google também na produção`);
    assert.ok(p.corpo.includes(`href="/download/${app}" data-ev="baixar_app" data-app="${app}"`), `${app}: o botão baixa este app`);
    assert.ok(p.corpo.includes(`data-download="/download/${app}.json"`), `${app}: a versão vem deste app`);
    // Mac ou Windows: todo app do site oferece Windows, e o botão baixa o instalador deste app.
    assert.ok(p.corpo.includes(`href="/download/${app}/windows" data-ev="baixar_app" data-app="${app}" data-plataforma="windows"`), `${app}: botão do Windows`);
    assert.ok(p.corpo.includes(`data-download="/download/${app}/windows.json"`), `${app}: versão do Windows`);
    assert.ok(p.corpo.includes('href="/baixar-windows"'), `${app}: o que o Windows faz e não faz`);
    assert.ok(!/<!--APP_/.test(p.corpo) && !p.corpo.includes("NÃO É SERVIDA"), `${app}: sem marcador nem aviso do modelo sobrando`);
    assert.ok(!/R\$/.test(p.corpo), `${app}: sem preço (isso é do Marketplace de cada ambiente)`);
    assert.equal(p.cabecalhos["content-security-policy"] !== undefined, true);
  }
  // O estável de um derivado ainda de uso interno: a página existe, com os dois botões, e fica fora do Google.
  const v = await pedir("producao", "/meu-bot-video");
  assert.equal(v.status, 200);
  assert.ok(v.corpo.includes('<meta name="robots" content="noindex, nofollow">') && !v.corpo.includes('rel="canonical"'), "estável de uso interno: fora do Google");
  assert.ok(v.corpo.includes('href="/download/meu-bot-video" data-ev="baixar_app" data-app="meu-bot-video" data-plataforma="mac"'));
  assert.ok(v.corpo.includes('href="/download/meu-bot-video/windows" data-ev="baixar_app" data-app="meu-bot-video" data-plataforma="windows"'), "no Windows, o estável oferece o instalador estável dele");
  assert.ok(!v.corpo.includes("o que existe hoje é a <strong>versão de teste</strong>"));
  // À venda em produção (10/12/2026): a página estável não diz mais "uso interno" e leva ao Marketplace; a de teste mantém o aviso.
  assert.ok(!v.corpo.includes("uso interno") && v.corpo.includes('href="/marketplace/videos"'), "Vídeos estável: no padrão da página do Compartilhado");
  // O mesmo para o meu-bot-compartilhado (CCC), que nasce de uso interno.
  const c = await pedir("producao", "/meu-bot-compartilhado");
  assert.equal(c.status, 200);
  assert.ok(c.corpo.includes('<meta name="robots" content="noindex, nofollow">') && !c.corpo.includes('rel="canonical"'), "meu-bot-compartilhado: fora do Google");
  assert.ok(c.corpo.includes('href="/download/meu-bot-compartilhado" data-ev="baixar_app" data-app="meu-bot-compartilhado" data-plataforma="mac"'));
  // O estável do CCC não oferece a versão de teste em lugar nenhum; no Windows, o instalador estável dele.
  assert.ok(c.corpo.includes('href="/download/meu-bot-compartilhado/windows" data-ev="baixar_app" data-app="meu-bot-compartilhado" data-plataforma="windows"'));
  assert.ok(!c.corpo.includes("meu-bot-compartilhado-staging"), "produção não leva ao staging");
  assert.ok(c.corpo.includes("Claude Code Compartilhado (CCC)") && !/R\$/.test(c.corpo));
  // O texto do CCC é o do produto de hoje, igual nas duas páginas: abre direto na máquina compartilhada, rodízio de contas
  // de todos os participantes (cada um entra com a dele), assinatura mensal sem teste grátis e ainda fechada ao público, login
  // pelo Google. Nada do texto antigo ("numa página só, a de Módulos", "em construção") e nada de preço.
  const ct = await pedir("producao", "/meu-bot-compartilhado-staging");
  for (const [nome, corpo] of [["estável", c.corpo], ["de teste", ct.corpo]]) {
    for (const t of ["abre direto numa <strong>máquina compartilhada na nuvem</strong>", "Você não configura servidor nem escolhe máquina", "rodízio de contas do Claude que é de todos os participantes", "Você entra com uma conta do Claude sua, com plano pago (Pro, Max ou Team)", "Entre com a sua conta do Claude", "Mais contas do Claude", "uma assinatura mensal, sem teste grátis", "libera sozinha depois do pagamento", "Entre com a sua conta Google", "Uma conta Google, para entrar."]) assert.ok(corpo.includes(t), `CCC ${nome}: falta "${t}"`);
    for (const velho of [/numa página só/, /página Módulos/, /[Ee]m construção/, /escolha a máquina/, /R\$/, /—/]) assert.ok(!velho.test(corpo.slice(corpo.indexOf("<h1>"), corpo.indexOf("<h2>Atualizações"))), `CCC ${nome}: sobrou ${velho}`);
    assert.ok(/<meta name="description" content="[^"]*máquina compartilhada na nuvem[^"]*">/.test(corpo), `CCC ${nome}: a descrição é a nova`);
  }
  // Sem release estável do app: a página não diz que ela existe. O texto manda à de teste, e a linha da versão (site.js)
  // mostra o data-vazio quando /download/<app>.json responde 503.
  assert.ok(c.corpo.includes("que sai junto com cada versão estável do meu-bot") && c.corpo.includes('data-vazio="A versão estável ainda não saiu." data-sem-versao-esconde="acao"') && c.corpo.includes('<p class="acao" id="acao" data-plataformas>'));
  assert.ok(v.corpo.includes('data-vazio="A versão estável ainda não saiu: por enquanto, baixe a versão de teste."') && !v.corpo.includes("data-sem-versao-esconde"), "o Vídeos segue como era");
  assert.ok(!c.corpo.includes("fase de teste") && !c.corpo.includes("não está aberta ao público"), "à venda em produção: a página estável não diz mais que a assinatura é de teste");
  assert.ok(c.corpo.includes('href="/marketplace/claude-code-compartilhado"'));
  assert.ok(ct.corpo.includes("<strong>Versão de teste, com a assinatura ainda em fase de teste.</strong>"));
  assert.ok(ct.corpo.includes("Ela ainda não está aberta ao público"), "a página de teste segue dizendo que a venda é de teste");
  // O modelo sozinho não é página, e app que não está na lista cai na 404 do site.
  for (const c of ["/site/app.html", "/meu-bot-inexistente"]) assert.equal((await pedir("producao", c)).status, 404, c);
  // O evento do botão é próprio: não conta como download do meu-bot.
  assert.match(readFileSync(new URL("../public/site/site.js", import.meta.url), "utf8"), /a\.dataset\.ev === "baixar_app"\) ga\.evento\("baixar_app"/);
});

test("site: /download/<app> manda ao arquivo da release mais nova do app, o .json diz a versão; sem release, 503 e a página de releases do repositório dele", async () => {
  const { pedir } = await siteDosDoisCanais();
  const real = globalThis.fetch; const pedidos = [];
  const comGitHub = async (resposta, fn) => { globalThis.fetch = async (u) => { pedidos.push(String(u)); return resposta(); }; try { return await fn(); } finally { globalThis.fetch = real; } };
  const releases = [{ published_at: "2026-12-01T00:00:00Z", assets: [{ name: "meu-bot-video-staging-1.3.0-staging.6-arm64.dmg", browser_download_url: "https://github.com/diegofornalha/meu-bot-video-app/releases/download/v1.3.0-staging.6/meu-bot-video-staging-1.3.0-staging.6-arm64.dmg", size: 135000000 }] }];
  for (const canal of ["producao", "staging"]) {
    await comGitHub(() => new Response(JSON.stringify(releases), { status: 200 }), async () => {
      const j = await pedir(canal, "/download/meu-bot-video-staging.json");
      assert.equal(j.status, 200); assert.equal(JSON.parse(j.corpo).versao, "1.3.0-staging.6");
      const r = await pedir(canal, "/download/meu-bot-video-staging");
      assert.equal(r.status, 302); assert.match(r.cabecalhos.location, /meu-bot-video-app\/releases\/download\/v1\.3\.0-staging\.6\/meu-bot-video-staging-1\.3\.0-staging\.6-arm64\.dmg$/);
    });
    await comGitHub(() => new Response("{}", { status: 404 }), async () => {
      const j = await pedir(canal, "/download/meu-bot-video-staging.json");
      assert.equal(j.status, 503); assert.match(JSON.parse(j.corpo).erro, /ainda não tem versão publicada/);
      const r = await pedir(canal, "/download/meu-bot-video-staging");
      assert.equal(r.status, 302); assert.equal(r.cabecalhos.location, "https://github.com/diegofornalha/meu-bot-video-app/releases");
    });
  }
  // O canal vem do nome do app, não do site: o pedido ao GitHub é o do repositório daquele app, igual nos dois sites.
  assert.ok(pedidos.length > 0 && pedidos.every((u) => u === "https://api.github.com/repos/diegofornalha/meu-bot-video-app/releases?per_page=30"), pedidos.join(" "));
});

test("site: /download/<app>/windows manda ao instalador do Windows daquele app; app sem Windows cai na 404", async () => {
  const { pedir } = await siteDosDoisCanais();
  const real = globalThis.fetch; const pedidos = [];
  const comGitHub = async (resposta, fn) => { globalThis.fetch = async (u) => { pedidos.push(String(u)); return resposta(); }; try { return await fn(); } finally { globalThis.fetch = real; } };
  const exe = "meu-bot-staging-1.3.0-staging.6-x64-setup.exe", url = `https://github.com/diegofornalha/meu-bot/releases/download/v1.3.0-staging.6/${exe}`;
  const releases = [{ published_at: "2026-12-01T00:00:00Z", assets: [{ name: "meu-bot-staging-1.3.0-staging.6-arm64.dmg", browser_download_url: "https://x/mac.dmg", size: 1 }, { name: exe, browser_download_url: url, size: 98000000, digest: `sha256:${"a".repeat(64)}` }] }];
  for (const canal of ["producao", "staging"]) {
    await comGitHub(() => new Response(JSON.stringify(releases), { status: 200 }), async () => {
      const j = await pedir(canal, "/download/meu-bot-staging/windows.json");
      assert.equal(j.status, 200); assert.equal(JSON.parse(j.corpo).versao, "1.3.0-staging.6"); assert.equal(JSON.parse(j.corpo).sha256, "a".repeat(64));
      const r = await pedir(canal, "/download/meu-bot-staging/windows");
      assert.equal(r.status, 302); assert.equal(r.cabecalhos.location, url);
      // O estável sem o .exe estável em nenhuma release: o instalador do app de teste, como antes (a pessoa nunca fica sem arquivo).
      assert.equal((await pedir(canal, "/download/meu-bot/windows")).cabecalhos.location, url);
    });
    await comGitHub(() => new Response("{}", { status: 404 }), async () => {
      assert.equal((await pedir(canal, "/download/meu-bot-staging/windows.json")).status, 503);
      assert.equal((await pedir(canal, "/download/meu-bot-staging/windows")).cabecalhos.location, "https://github.com/diegofornalha/meu-bot/releases");
    });
    // App que não existe: 404, sem perguntar nada ao GitHub.
    const antes = pedidos.length;
    for (const c of ["/download/meu-bot-inexistente/windows", "/download/meu-bot-inexistente/windows.json"]) assert.equal((await pedir(canal, c)).status, 404, c);
    assert.equal(pedidos.length, antes);
  }
});

test("site: sem o modelo da página do app (assets fora), /<app> responde 503 em vez de 200 com HTML quebrado", async () => {
  const { pedir } = await siteDosDoisCanais();
  const r = await pedir("producao", "/meu-bot-staging", { ASSETS: { fetch: async () => new Response("erro", { status: 500 }) } });
  assert.equal(r.status, 503);
  assert.ok(!r.corpo.includes("<html"));
});

test("site: /download/windows entrega o instalador do canal do site (estável na produção, de teste no staging)", async () => {
  const { pedir } = await siteDosDoisCanais();
  const real = globalThis.fetch;
  const asset = (name) => ({ name, browser_download_url: `https://x/${name}`, size: 1 });
  globalThis.fetch = async (u) => {
    const s = String(u);
    if (s.endsWith("/releases/latest")) return new Response(JSON.stringify({ published_at: "2026-12-10T00:00:00Z", assets: [asset("meu-bot-1.5.0-x64-setup.exe")] }), { status: 200 });
    return new Response(JSON.stringify([{ published_at: "2026-12-11T00:00:00Z", assets: [asset("meu-bot-staging-1.5.0-staging.2-x64-setup.exe")] }]), { status: 200 });
  };
  try {
    assert.equal(JSON.parse((await pedir("producao", "/download/windows.json")).corpo).nome, "meu-bot-1.5.0-x64-setup.exe");
    assert.equal((await pedir("producao", "/download/windows")).cabecalhos.location, "https://x/meu-bot-1.5.0-x64-setup.exe");
    assert.equal(JSON.parse((await pedir("staging", "/download/windows.json")).corpo).nome, "meu-bot-staging-1.5.0-staging.2-x64-setup.exe");
  } finally { globalThis.fetch = real; }
});
