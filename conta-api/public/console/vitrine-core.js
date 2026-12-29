// Vitrine do Marketplace no console (parte pura, testada em conta-api/tests/console-vitrine.test.mjs): a categoria e a
// situação de cada item, os módulos previstos, os filtros (com o endereço que dá para mandar) e as seções da página.
// Só apresentação: o que está à venda e o preço continuam vindo do catálogo do ambiente (config.js, marketplace-core.ts).
import { filtrarItens } from "./busca-core.js";

/**
 * Os módulos: recursos avulsos que ligam uma função no app, um de cada vez (direção do dono, 19 dez 2026: o meu-bot
 * fica enxuto e vende módulos avulsos). O nome técnico decide, porque o catálogo só sabe "app": o Navegador do agente,
 * por exemplo, é no catálogo um adicional do Claude Code Compartilhado, e na vitrine é um módulo.
 */
export const IDS_DE_MODULO = ["meu-bot-navegador", "meu-bot-anexos", "meu-bot-fila", "meu-bot-computador", "meu-bot-google", "meu-bot-crm-avulso", "meu-bot-acervo", "meu-bot-statusline", "meu-bot-controle-externo", "meu-bot-contas-claude", "meu-bot-acesso-web", "meu-bot-esforco", "meu-bot-tema", "meu-bot-sugestoes"];

/**
 * Os módulos que ainda não estão à venda no ambiente: aparecem em "Módulos" como "Em breve", sem contratar e sem
 * página. Cada um sai daqui sozinho quando o catálogo do ambiente passa a vender o mesmo nome técnico
 * (comPrevistos). `centavos` é o preço de vitrine; `exige`, o nome técnico de outro módulo que ele pede.
 */
export const MODULOS_PREVISTOS = [
  { id: "meu-bot-navegador", nome: "Navegador do agente", resumo: "O agente navega na web sozinho para pesquisar, preencher e conferir páginas.", centavos: 9700 },
  { id: "meu-bot-anexos", nome: "Anexos na conversa", resumo: "Imagens, PDFs e qualquer arquivo na conversa, pelo clipe ou arrastando.", centavos: 9700 },
  { id: "meu-bot-computador", nome: "Computador", resumo: "A tela da máquina do bot ao vivo, para ver e controlar o que o agente faz.", centavos: 9700 },
  { id: "meu-bot-google", nome: "Google e E-mail", resumo: "A Conta Google no app: e-mails, Agenda e planilhas, com o agente fazendo por você.", centavos: 9700 },
  { id: "meu-bot-crm-avulso", nome: "CRM", resumo: "O agente anota no CRM o que acontece nas conversas do WhatsApp e no Gmail.", centavos: 9700 },
  { id: "meu-bot-acervo", nome: "Acervo", resumo: "A página com tudo o que o seu agente sabe fazer, e a biblioteca para pedir habilidades novas.", centavos: 9700 },
  { id: "meu-bot-statusline", nome: "Status line", resumo: "A linha de uso embaixo da conversa: modelo, contexto, sessão, semana e espaço, sempre à vista.", centavos: 9700 },
  { id: "meu-bot-controle-externo", nome: "Controle externo (MCP)", resumo: "O Claude Code ou o Cursor do seu computador usando o app por você, e você escolhe o que ele vê e faz.", centavos: 9700 },
  { id: "meu-bot-contas-claude", nome: "Mais contas do Claude", resumo: "Entre com mais de uma conta do Claude e o agente alterna entre elas sozinho quando uma chega ao limite.", centavos: 9700 },
  { id: "meu-bot-acesso-web", nome: "Acesso pela web", resumo: "Use o seu meu-bot pelo celular, numa página da web, sem instalar app.", centavos: 9700 },
  { id: "meu-bot-esforco", nome: "Esforço do Claude", resumo: "Escolha quanto o Claude pensa antes de responder, do Baixo ao Máximo, em cada máquina.", centavos: 9700 },
  { id: "meu-bot-tema", nome: "Tema pelo chat", resumo: "Mude as cores do app pedindo ao agente na conversa: \"deixe o app rosa\".", centavos: 9700 },
  { id: "meu-bot-sugestoes", nome: "Sugestões", resumo: "Quando falta uma decisão sua, o agente mostra opções para clicar em vez de perguntar em texto.", centavos: 9700 },
];

/** Os itens da vitrine: os do catálogo, mais os módulos previstos que o catálogo ainda não vende (`previsto: true`). */
export function comPrevistos(itens, previstos = MODULOS_PREVISTOS) {
  const ids = new Set(itens.map((i) => i.id));
  const nomes = Object.fromEntries([...previstos, ...itens].map((i) => [i.id, i.nome]));
  const extras = previstos.filter((p) => !ids.has(p.id)).map((p) => ({
    id: p.id, nome: p.nome, resumo: p.resumo, centavos: p.centavos, deCentavos: null, tipo: "app", slug: null, inclui: [], exige: null, previsto: true,
    ...(p.exige ? { exigeNome: nomes[p.exige] ?? p.exige } : {}),
  }));
  return [...itens, ...extras];
}

/** As categorias, na ordem da página. */
export const CATEGORIAS = [
  { chave: "plano", rotulo: "Plano", texto: "A base do agente." },
  { chave: "modulos", rotulo: "Módulos", texto: "Recursos avulsos que você liga no app, um de cada vez." },
  { chave: "apps", rotulo: "Apps", texto: "Funções completas, com assinatura própria." },
  { chave: "adicionais", rotulo: "Adicionais", texto: "Somam a um app que você já tem." },
  { chave: "extras", rotulo: "Extras", texto: "Mais máquinas, Macs e pessoas na conta." },
  { chave: "ferramentas", rotulo: "Ferramentas", texto: "Conexões do agente com outros apps." },
];
const CHAVES_CATEGORIA = new Set(CATEGORIAS.map((c) => c.chave));

/** A categoria de um item: módulo pelo nome técnico; depois o tipo da ficha (o app com app base é um adicional). */
export function categoriaDoItem(i) {
  if (IDS_DE_MODULO.includes(i?.id)) return "modulos";
  if (i?.tipo === "plano") return "plano";
  if (i?.tipo === "unidade") return "extras";
  if (i?.tipo === "ferramenta") return "ferramentas";
  return i?.adicionalDe ? "adicionais" : "apps";
}

/** As situações do segundo filtro, na ordem dos botões. */
export const SITUACOES = [
  { chave: "todos", rotulo: "Todos" },
  { chave: "tem", rotulo: "Você tem" },
  { chave: "disponivel", rotulo: "Disponível" },
  { chave: "em-breve", rotulo: "Em breve" },
];
const CHAVES_SITUACAO = new Set(SITUACOES.map((s) => s.chave));
/** A situação de um item a partir do selo da conta (estadoDoItem, plano-core.js): o que já tem, o que dá, o que vem. */
export function situacaoDoItem(item, chaveDoEstado) {
  if (item?.previsto) return "em-breve";
  return ["tem", "teste", "cortesia", "falta-liberar"].includes(chaveDoEstado) ? "tem" : "disponivel";
}

/** O filtro do endereço (?categoria=&situacao=); o que não se conhece volta a "todos". */
export function filtroDaUrl(search) {
  const q = new URLSearchParams(search ?? "");
  const categoria = q.get("categoria"), situacao = q.get("situacao");
  return { categoria: CHAVES_CATEGORIA.has(categoria) ? categoria : "todos", situacao: CHAVES_SITUACAO.has(situacao) ? situacao : "todos" };
}
/** O `search` do endereço com o filtro: "todos" sai do endereço; os outros parâmetros ficam. */
export function buscaComFiltro(search, filtro) {
  const q = new URLSearchParams(search ?? "");
  for (const k of ["categoria", "situacao"]) { if (filtro[k] && filtro[k] !== "todos") q.set(k, filtro[k]); else q.delete(k); }
  const s = q.toString();
  return s === "" ? "" : `?${s}`;
}

/**
 * A vitrine filtrada: a busca, a categoria e a situação combinam. `situacaoDe(item)` dá a situação de cada item.
 * Devolve as seções com itens (na ordem de CATEGORIAS), a contagem de cada categoria (com a busca e a situação, para o
 * chip dizer o que se vai ver ao tocá-lo) e o total.
 */
export function montarVitrine(itens, { busca = "", categoria = "todos", situacao = "todos" } = {}, situacaoDe = () => "disponivel") {
  const naBuscaESituacao = filtrarItens(itens, busca).filter((i) => situacao === "todos" || situacaoDe(i) === situacao);
  const contagens = Object.fromEntries(CATEGORIAS.map((c) => [c.chave, 0]));
  for (const i of naBuscaESituacao) contagens[categoriaDoItem(i)]++;
  const secoes = CATEGORIAS.filter((c) => categoria === "todos" || c.chave === categoria)
    .map((c) => ({ ...c, itens: naBuscaESituacao.filter((i) => categoriaDoItem(i) === c.chave) }))
    .filter((s) => s.itens.length > 0);
  return { secoes, contagens, total: secoes.reduce((n, s) => n + s.itens.length, 0), todas: naBuscaESituacao.length };
}
/** As categorias que existem na vitrine inteira (sem filtro): os chips; uma categoria sem item nenhum não ganha chip. */
export const categoriasPresentes = (itens) => CATEGORIAS.filter((c) => itens.some((i) => categoriaDoItem(i) === c.chave));

/**
 * A linha curta da dependência no cartão: "Exige o Claude Code Compartilhado". Do app base (`adicionalDe`), do módulo
 * previsto (`exigeNome`) ou do começo do texto `exige` da ficha ("Vale junto com o Pro…", "É preciso ter o X ativo…").
 * Texto que não diz uma dependência (ex.: "Depois do pagamento…") não vira linha.
 */
export function linhaDaDependencia(i) {
  if (i?.adicionalDe?.nome) return `Exige o ${i.adicionalDe.nome}`;
  if (typeof i?.exigeNome === "string") return `Exige o ${i.exigeNome}`;
  const exige = typeof i?.exige === "string" ? i.exige : "";
  if (/^Vale junto com o Pro\b/.test(exige)) return "Exige o Pro";
  const m = /^É preciso ter (.+?)(?: ativo| ativa)?(?:,|\.| na mesma conta)/.exec(exige);
  return m ? `Exige ${m[1]}` : null;
}

/** Os destaques ("Mais procurados"): estes módulos, quando o catálogo do ambiente já os vende; sem nenhum, a faixa some. */
export const IDS_EM_DESTAQUE = ["meu-bot-navegador", "meu-bot-anexos"];
export const destaquesDa = (itens) => IDS_EM_DESTAQUE.map((id) => itens.find((i) => i.id === id && !i.previsto)).filter(Boolean);

/** Até `n` benefícios do cartão, tirados do `inclui` da ficha (sem texto novo). */
export const beneficiosDo = (i, n = 3) => (Array.isArray(i?.inclui) ? i.inclui.filter((x) => typeof x === "string" && x !== "").slice(0, n) : []);

/**
 * O ícone e a cor de cada item (SVG 24×24 de traço; a cor tinge o fundo do ícone). Item sem ícone cai no da categoria.
 * Só desenho: nada aqui muda o que se vende.
 */
const P = {
  estrela: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z",
  terminal: "M4 5h16v14H4zM8 10l3 2-3 2M13 15h3",
  blocos: "M4 4h7v7H4zM13 13h7v7h-7zM13 4h7v7h-7z",
  grafico: "M4 20h16M7 16v-4M12 16V8M17 16v-7",
  play: "M8 5l11 7-11 7z",
  brilho: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18",
  globo: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z",
  clipe: "M20 11.5l-8 8a5 5 0 01-7-7l8.5-8.5a3.3 3.3 0 014.7 4.7L9.7 17.2a1.7 1.7 0 01-2.4-2.4L15 7",
  monitor: "M3 4h18v12H3zM8 20h8M12 16v4",
  email: "M3 6h18v12H3zM3 7l9 6 9-6",
  pessoas: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.7-3.4 3.3-5.5 6.5-5.5s5.8 2.1 6.5 5.5M16 4.5a3.5 3.5 0 010 6.5M18 14.8c1.9.7 3.1 2.6 3.5 5.2",
  servidor: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
  medidor: "M4 18a8 8 0 1116 0M12 18l4-5M4 18h16",
  notebook: "M5 5h14v10H5zM2 19h20",
  maisPessoa: "M10 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3.5 20c.7-3.4 3.3-5.5 6.5-5.5 1.6 0 3 .5 4.2 1.4M19 14v6M16 17h6",
  tomada: "M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4",
  celular: "M7 3h10v18H7zM11 18h2",
  livro: "M4 5h6a2 2 0 012 2v12a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v12a2 2 0 012-2h6z",
  paleta: "M12 3a9 9 0 000 18c1 0 1.7-.8 1.7-1.7 0-1-.8-1.4-.8-2.3 0-.9.7-1.6 1.6-1.6H17a4 4 0 004-4C21 6.6 17 3 12 3zM8 9.5h.01M12 7h.01M16 9.5h.01M7 13.5h.01",
  balao: "M7.9 20A9 9 0 1 0 4 16.1L2 22ZM9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01",
};
const ICONES = {
  pro: [P.estrela, "azul"], "meu-bot-compartilhado": [P.terminal, "grafite"], "meu-bot-diego": [P.blocos, "roxo"], "meu-bot-finance": [P.grafico, "verde"],
  "meu-bot-video": [P.play, "rosa"], "meu-bot-modelo-avancado": [P.brilho, "laranja"], "meu-bot-navegador": [P.globo, "azul"], "meu-bot-anexos": [P.clipe, "verde-agua"],
  "meu-bot-computador": [P.monitor, "grafite"], "meu-bot-google": [P.email, "vermelho"], "meu-bot-crm-avulso": [P.pessoas, "roxo"], "meu-bot-acervo": [P.livro, "laranja"], "meu-bot-statusline": [P.medidor, "verde-agua"], "meu-bot-controle-externo": [P.tomada, "azul"], "meu-bot-contas-claude": [P.maisPessoa, "laranja"], "meu-bot-acesso-web": [P.celular, "verde"], "meu-bot-esforco": [P.brilho, "roxo"], "meu-bot-tema": [P.paleta, "rosa"], "meu-bot-sugestoes": [P.balao, "verde"],
  "extra-maquina": [P.servidor, "grafite"], "extra-device": [P.notebook, "azul"], "extra-assento": [P.maisPessoa, "verde"],
};
const POR_CATEGORIA = { plano: [P.estrela, "azul"], modulos: [P.blocos, "verde-agua"], apps: [P.blocos, "roxo"], adicionais: [P.brilho, "laranja"], extras: [P.servidor, "grafite"], ferramentas: [P.tomada, "verde-agua"] };
/** { caminho do SVG, cor } de um item. */
export function iconeDo(i) {
  const [caminho, cor] = ICONES[i?.id] ?? POR_CATEGORIA[categoriaDoItem(i)];
  return { caminho, cor };
}
