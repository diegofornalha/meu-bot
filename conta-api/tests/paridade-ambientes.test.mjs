// Paridade de configuração: o staging só prova a produção se os dois ambientes do wrangler.toml forem iguais em tudo
// o que não é, por natureza, de cada um. O que pode diferir está escrito aqui, com o motivo; o resto tem de ser igual.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { varsDoWrangler } from "../../scripts/release-core.mjs";

/** Chaves que diferem por natureza entre os ambientes, e por quê. Qualquer outra tem de ter o mesmo valor nos dois. */
const DIFERENTES = {
  CANAL: "é o nome do ambiente (producao | staging)",
  API_ORIGIN: "endereço da API de cada ambiente (conta. | conta-staging.)",
  AUTH_ORIGIN: "endereço da página de login de cada ambiente (auth. | auth-staging.)",
  CONSOLE_ORIGIN: "endereço do console de cada ambiente (console. | console-staging.)",
  SITE_ORIGIN: "endereço do site de cada ambiente (agentesgrok.com | site-staging.)",
  FIREBASE_AUTH_DOMAIN: "o handler do Firebase é servido no host de login de cada ambiente",
  GA_ID: "medição: uma propriedade do Google Analytics por ambiente, para o staging não sujar os números da produção",
  ABACATEPAY_PRODUTO: "produto do Pro: a loja de produção e o Modo Teste da AbacatePay têm ids próprios",
  ABACATEPAY_PRODUTO_PRIMEIRO_MES: "produto avulso do primeiro mês por Pix: ids próprios em produção e no Modo Teste",
};
/**
 * ABACATEPAY_ADDONS e ABACATEPAY_EXTRAS são catálogos em JSON (vazio = nada à venda): os nomes dos itens e estes campos
 * têm de ser iguais; só `produto` (id da AbacatePay) difere.
 */
const ADDONS = "ABACATEPAY_ADDONS", EXTRAS = "ABACATEPAY_EXTRAS";
const CATALOGOS = { [ADDONS]: "add-on", [EXTRAS]: "extra" };
const CAMPOS_IGUAIS_DO_ADDON = ["centavos", "rotulo"];
/**
 * Ofertas de um item só, em JSON (vazio = desligada): a oferta é a mesma nos dois ambientes, e só `produto` (id da
 * AbacatePay, próprio da loja e do Modo Teste) difere. Ligada num ambiente só reprova, como qualquer outra chave.
 */
const OFERTAS = { ABACATEPAY_CORTESIA_PAGA: "cortesia paga", ABACATEPAY_CORTESIA_PAGA_VIDEO: "cortesia paga do Vídeos" };

/**
 * Diferenças aceitas por um tempo, com validade: até `ate` (AAAA-MM-DD, inclusive) o teste aceita; depois FALHA e a
 * mensagem diz o que decidir. `addon` = item que existe só no ambiente `so` (do catálogo `catalogo`; sem ele, o dos
 * add-ons); `chave` = var preenchida só no ambiente `so` (no outro, vazia). Cada uma só vale na forma descrita: outra diferença na mesma chave reprova.
 */
const TEMPORARIAS_DO_REPO = [
  { addon: "meu-bot-anexos", so: "staging", ate: "2027-01-31", motivo: "Anexos na conversa à venda só no staging até a compra de teste (docs/STAGING.md)", decidir: "com a compra de teste feita, crie o produto de produção, ponha-o em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-navegador", so: "staging", ate: "2027-01-31", motivo: "Navegador do agente à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita e as máquinas no backend 1.18.27, ponha prod_XaWHjLg6GBs2GcJdggHQBGLZ em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-fila", so: "staging", ate: "2027-01-31", motivo: "Fila de mensagens à venda só no staging até a compra de teste (docs/STAGING.md)", decidir: "com a compra de teste feita, ponha o produto de produção (prod_jGhAXqUM2sfPRpzSGTKtg40p) em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-computador", so: "staging", ate: "2027-01-31", motivo: "Computador à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita, ponha prod_yFUJfDhztbthPfMEdXuZMUMR em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-google", so: "staging", ate: "2027-01-31", motivo: "Google e E-mail à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita e as máquinas no backend 1.18.30, ponha prod_bk2Ez1atdZrCakkH6ReE6u6P em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-crm-avulso", so: "staging", ate: "2027-01-31", motivo: "CRM à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita e as máquinas no backend 1.18.31, ponha prod_NwC6h2DkL03bHw3FaMMhZzHY em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-acervo", so: "staging", ate: "2027-01-31", motivo: "Acervo à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita, ponha prod_ypTC34cTG3ZNaqmjHCTSfhCG em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-statusline", so: "staging", ate: "2027-01-31", motivo: "Status line à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita, ponha prod_UXzKypttKhPsQq4kjHdq0d2z em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-controle-externo", so: "staging", ate: "2027-01-31", motivo: "Controle externo (MCP) à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita, ponha prod_XrWaU3NQ50xBd3FZeX6WMfYM em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-contas-claude", so: "staging", ate: "2027-01-31", motivo: "Mais contas do Claude à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita e a versão estável com a trava no ar, ponha prod_0rYpWEKNtTp4nj6D4100C0P0 em [vars] e tire esta linha, ou renove a validade com o motivo" },
  { addon: "meu-bot-sugestoes", so: "staging", ate: "2027-01-31", motivo: "Sugestões à venda só no staging até a compra de teste (docs/MARKETPLACE.md)", decidir: "com a compra de teste feita e a versão estável com o cartão de perguntas no ar, crie o produto de produção, ponha-o em [vars] e tire esta linha, ou renove a validade com o motivo" },
];

const OUTRO = { staging: "producao", producao: "staging" };
const vencida = (t, hoje) => hoje > t.ate;
const textoDaVencida = (t, oQue) => `${oQue}: a exceção temporária venceu em ${t.ate} (${t.motivo}). Decida: ${t.decidir}`;
const lerCatalogo = (chave, bruto, ambiente, erros) => {
  if (bruto === undefined || bruto === "") return {};
  try { const o = JSON.parse(bruto); if (o !== null && typeof o === "object" && !Array.isArray(o)) return o; } catch { /* cai no erro */ }
  erros.push(`${chave} de ${ambiente} não é um objeto JSON`);
  return {};
};

/** As diferenças entre os ambientes que ninguém justificou (lista vazia = paridade). `hoje` = "AAAA-MM-DD". */
function divergencias(vars, hoje, TEMPORARIAS = TEMPORARIAS_DO_REPO) {
  const erros = [];
  const { producao, staging } = vars;
  const tempDaChave = (k) => TEMPORARIAS.find((t) => t.chave === k) ?? null;
  for (const k of new Set([...Object.keys(producao), ...Object.keys(staging)])) {
    const p = producao[k], s = staging[k];
    if (p === undefined || s === undefined) { erros.push(`${k} só existe em ${p === undefined ? "staging" : "produção"}: os dois ambientes declaram as mesmas chaves`); continue; }
    if (k in CATALOGOS || k in DIFERENTES || p === s) continue;
    if (k in OFERTAS && p !== "" && s !== "") {
      const op = lerCatalogo(k, p, "produção", erros), os = lerCatalogo(k, s, "staging", erros);
      for (const campo of new Set([...Object.keys(op), ...Object.keys(os)])) if (campo !== "produto" && JSON.stringify(op[campo]) !== JSON.stringify(os[campo])) erros.push(`${OFERTAS[k]}: ${campo} difere (produção ${JSON.stringify(op[campo])}, staging ${JSON.stringify(os[campo])}); só o produto pode diferir`);
      continue;
    }
    const t = tempDaChave(k);
    const naForma = t !== null && vars[t.so][k] !== "" && vars[OUTRO[t.so]][k] === "";
    if (naForma && !vencida(t, hoje)) continue;
    erros.push(naForma ? textoDaVencida(t, `${k} preenchida só em ${t.so}`) : `${k} difere: produção "${p}", staging "${s}". Iguale, ou diga o motivo em DIFERENTES (ou em TEMPORARIAS, com validade)`);
  }
  for (const [chave, item] of Object.entries(CATALOGOS)) {
    const ap = lerCatalogo(chave, producao[chave], "produção", erros), as = lerCatalogo(chave, staging[chave], "staging", erros);
    for (const nome of new Set([...Object.keys(ap), ...Object.keys(as)])) {
      const so = ap[nome] === undefined ? "staging" : as[nome] === undefined ? "producao" : null;
      if (so !== null) {
        const t = TEMPORARIAS.find((x) => (x.catalogo ?? ADDONS) === chave && x.addon === nome && x.so === so) ?? null;
        if (t === null) erros.push(`${item} ${nome} só existe em ${so}: os dois ambientes vendem os mesmos itens`);
        else if (vencida(t, hoje)) erros.push(textoDaVencida(t, `${item} ${nome} só em ${so}`));
        continue;
      }
      for (const campo of CAMPOS_IGUAIS_DO_ADDON) if (ap[nome][campo] !== as[nome][campo]) erros.push(`${item} ${nome}: ${campo} difere (produção ${JSON.stringify(ap[nome][campo])}, staging ${JSON.stringify(as[nome][campo])}); só o produto pode diferir`);
      for (const campo of new Set([...Object.keys(ap[nome]), ...Object.keys(as[nome])])) if (campo !== "produto" && !CAMPOS_IGUAIS_DO_ADDON.includes(campo) && JSON.stringify(ap[nome][campo]) !== JSON.stringify(as[nome][campo])) erros.push(`${item} ${nome}: ${campo} difere entre os ambientes; só o produto pode diferir`);
    }
  }
  return erros;
}

const TOML = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
const hojeEmSaoPaulo = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
/** O toml de verdade com uma var de um ambiente trocada (ou acrescentada): para provar que o teste pega a divergência. */
const com = (ambiente, chave, valor) => { const v = varsDoWrangler(TOML); return { ...v, [ambiente]: { ...v[ambiente], [chave]: valor } }; };
const sem = (ambiente, chave) => { const v = varsDoWrangler(TOML); const { [chave]: _, ...resto } = v[ambiente]; return { ...v, [ambiente]: resto }; };

test("paridade: produção e staging do wrangler.toml só diferem no que está justificado", () => {
  const vars = varsDoWrangler(TOML);
  assert.ok(Object.keys(vars.producao).length >= 10 && Object.keys(vars.staging).length >= 10, "li as vars dos dois ambientes");
  assert.deepEqual(divergencias(vars, hojeEmSaoPaulo()), []);
});

test("paridade: as chaves de DIFERENTES diferem mesmo (uma que ficou igual não precisa mais estar na lista)", () => {
  const vars = varsDoWrangler(TOML);
  for (const k of Object.keys(DIFERENTES)) assert.notEqual(vars.producao[k], vars.staging[k], `${k} está igual nos dois ambientes: tire-a de DIFERENTES`);
});

test("paridade: valor diferente, chave num ambiente só e add-on desigual reprovam", () => {
  const dia = "2026-11-18";
  assert.match(divergencias(com("staging", "TRIAL_DIAS", "14"), dia).join("\n"), /TRIAL_DIAS difere: produção "3", staging "14"/);
  assert.match(divergencias(com("producao", "ABACATEPAY_PRECO_CENTAVOS", "100"), dia).join("\n"), /ABACATEPAY_PRECO_CENTAVOS difere/);
  assert.match(divergencias(com("staging", "NOVA", "x"), dia).join("\n"), /NOVA só existe em staging/);
  assert.match(divergencias(sem("staging", "ABACATEPAY_METODOS"), dia).join("\n"), /ABACATEPAY_METODOS só existe em produção/);
  assert.deepEqual(divergencias(com("staging", "GA_ID", "G-OUTRA00000"), dia), [], "medição pode diferir");
  // O staging do caso: o que a produção vende, com o que o caso muda por cima (só o Finanças é mexido).
  const { "meu-bot-finance": _f, ...outros } = JSON.parse(varsDoWrangler(TOML).producao[ADDONS]);
  const addons = (o) => com("staging", ADDONS, JSON.stringify({ ...outros, ...o }));
  const finance = JSON.parse(varsDoWrangler(TOML).staging[ADDONS])["meu-bot-finance"];
  assert.match(divergencias(addons({ "meu-bot-finance": { ...finance, centavos: 100 } }), dia).join("\n"), /meu-bot-finance: centavos difere/);
  assert.match(divergencias(addons({ "meu-bot-finance": { ...finance, rotulo: "Outro" } }), dia).join("\n"), /meu-bot-finance: rotulo difere/);
  assert.deepEqual(divergencias(addons({ "meu-bot-finance": { ...finance, produto: "prod_qualquer" } }), dia), [], "o id do produto pode diferir");
  assert.match(divergencias(addons({ "meu-bot-finance": finance, "meu-bot-novo": finance }), dia).join("\n"), /add-on meu-bot-novo só existe em staging/);
  assert.match(divergencias(addons({}), dia).join("\n"), /add-on meu-bot-finance só existe em producao/);
  assert.match(divergencias(com("staging", ADDONS, "lixo"), dia).join("\n"), /não é um objeto JSON/);
  // O catálogo de extras segue a mesma régua: preço e rótulo iguais, só o produto difere, vazio = nada à venda.
  const maq = { produto: "prod_aaaaaaaa", centavos: 9700, rotulo: "Máquina extra" };
  const extras = (p, s) => { const v = com("staging", EXTRAS, s); return { ...v, producao: { ...v.producao, [EXTRAS]: p } }; };
  const sobreExtras = (v, d = dia) => divergencias(v, d).filter((e) => e.includes("extra") || e.includes(EXTRAS));
  assert.deepEqual(sobreExtras(extras("", "")), [], "nada à venda nos dois");
  assert.deepEqual(sobreExtras(extras(JSON.stringify({ maquina: maq }), JSON.stringify({ maquina: { ...maq, produto: "prod_bbbbbbbb" } }))), [], "o id do produto pode diferir");
  assert.match(sobreExtras(extras(JSON.stringify({ maquina: maq }), JSON.stringify({ maquina: { ...maq, centavos: 4700 } }))).join("\n"), /extra maquina: centavos difere/);
  assert.match(sobreExtras(extras(JSON.stringify({ maquina: maq }), "")).join("\n"), /extra maquina só existe em producao/);
  assert.match(sobreExtras(extras("", JSON.stringify({ outro: maq }))).join("\n"), /extra outro só existe em staging/);
  assert.match(sobreExtras(extras("", JSON.stringify({ maquina: maq }))).join("\n"), /extra maquina só existe em staging/, "sem exceção: o que se vende no staging se vende em produção");
  assert.match(sobreExtras(extras("lixo", "")).join("\n"), /ABACATEPAY_EXTRAS de produção não é um objeto JSON/);
});

test("paridade: a cortesia paga é a mesma oferta nos dois ambientes, só o produto difere", () => {
  const CHAVE = "ABACATEPAY_CORTESIA_PAGA", dia = "2026-12-23";
  const oferta = { produto: "prod_aaaaaaaa", addon: "meu-bot-compartilhado", dias: 3, centavos: 297 };
  const par = (p, s) => { const v = com("staging", CHAVE, s); return { ...v, producao: { ...v.producao, [CHAVE]: p } }; };
  const erros = (p, s) => divergencias(par(p, s), dia).filter((e) => e.includes("cortesia paga") || e.includes(CHAVE));
  const j = JSON.stringify;
  assert.deepEqual(erros(j(oferta), j({ ...oferta, produto: "prod_bbbbbbbb" })), [], "o id do produto pode diferir");
  assert.deepEqual(erros("", ""), [], "desligada nos dois");
  assert.match(erros(j(oferta), j({ ...oferta, produto: "prod_bbbbbbbb", dias: 7 })).join("\n"), /cortesia paga: dias difere \(produção 3, staging 7\)/);
  assert.match(erros(j(oferta), j({ ...oferta, centavos: 100 })).join("\n"), /cortesia paga: centavos difere/);
  assert.match(erros(j(oferta), j({ ...oferta, addon: "meu-bot-outro" })).join("\n"), /cortesia paga: addon difere/);
  assert.match(erros(j(oferta), "").join("\n"), /ABACATEPAY_CORTESIA_PAGA difere/, "ligada num ambiente só reprova");
  assert.match(erros("", j(oferta)).join("\n"), /ABACATEPAY_CORTESIA_PAGA difere/);
  assert.match(erros(j(oferta), "lixo").join("\n"), /ABACATEPAY_CORTESIA_PAGA de staging não é um objeto JSON/);
  // A do toml de verdade: ligada nos dois, com o id de cada loja.
  const v = varsDoWrangler(TOML), p = JSON.parse(v.producao[CHAVE]), s = JSON.parse(v.staging[CHAVE]);
  assert.match(p.produto, /^prod_/); assert.match(s.produto, /^prod_/);
  assert.notEqual(p.produto, s.produto, "a loja e o Modo Teste têm produtos próprios");
});

test("paridade: exceção temporária vale até a data e falha depois, dizendo o que decidir", () => {
  // O caso usa uma exceção de exemplo, com o staging vendendo um add-on a mais, ao lado das que o repositório tiver
  // (que seguem valendo nas datas do exemplo, ou o primeiro teste deste arquivo já teria reprovado).
  const base = varsDoWrangler(TOML), extra = { produto: "prod_teste", centavos: 100, rotulo: "Teste" };
  const vars = { ...base, staging: { ...base.staging, [ADDONS]: JSON.stringify({ ...JSON.parse(base.staging[ADDONS]), "meu-bot-teste": extra }) } };
  const temp = [...TEMPORARIAS_DO_REPO.map((t) => ({ ...t, ate: "9999-12-31" })), { addon: "meu-bot-teste", so: "staging", ate: "2026-12-31", motivo: "exemplo", decidir: "crie o produto de produção e ponha o add-on em [vars], tire-o do staging, ou renove a validade aqui com o motivo" }];
  assert.deepEqual(divergencias(vars, "2026-12-31", temp), [], "o último dia ainda vale");
  const depois = divergencias(vars, "2027-01-01", temp).join("\n");
  assert.match(depois, /add-on meu-bot-teste só em staging: a exceção temporária venceu em 2026-12-31/);
  assert.match(depois, /Decida: crie o produto de produção/);
  assert.match(divergencias(vars, "2026-12-01").join("\n"), /add-on meu-bot-teste só existe em staging/, "sem a exceção, reprova");
});

test("paridade: PROMO_CUPOM tem de ser igual nos dois ambientes (a promoção liga e desliga nos dois juntos)", () => {
  // Montado à parte do valor de hoje no toml. Enquanto era testada, a promoção ficou ligada só no staging, com uma
  // exceção temporária; a #374 (18 nov 2026) ligou em produção e a exceção saiu.
  const promo = (p, s) => { const v = varsDoWrangler(TOML); const por = (amb, x) => { const { PROMO_CUPOM: _, ...resto } = v[amb]; return x === undefined ? resto : { ...resto, PROMO_CUPOM: x }; }; return { producao: por("producao", p), staging: por("staging", s) }; };
  const erros = (v) => divergencias(v, "2026-11-19").filter((e) => e.includes("PROMO_CUPOM"));
  assert.deepEqual(erros(promo("PRIMEIROMES1", "PRIMEIROMES1")), [], "ligada nos dois");
  assert.deepEqual(erros(promo("", "")), [], "desligada nos dois");
  assert.match(erros(promo("", "PRIMEIROMES1"))[0], /PROMO_CUPOM difere/, "ligada só no staging não vale mais");
  assert.match(erros(promo("PRIMEIROMES1", ""))[0], /PROMO_CUPOM difere/);
  assert.match(erros(promo("OUTRO", "PRIMEIROMES1"))[0], /PROMO_CUPOM difere/);
  assert.match(erros(promo(undefined, "PRIMEIROMES1"))[0], /PROMO_CUPOM só existe em staging/, "a chave tem de estar declarada nos dois");
});
