/**
 * As páginas de download por app: agentesgrok.com/<nome do app>, uma por app de APPS_DO_SITE (release-github.ts), todas
 * montadas do mesmo modelo (public/site/app.html) com o texto daqui. O meu-bot (estável) é a exceção: a página dele é
 * public/site/baixar.html, servida em /meu-bot. A página é a mesma nos dois sites; o que muda de um app para outro é o
 * endereço, nunca o canal do site.
 *
 * Mac ou Windows: o botão do Mac sempre existe; o do Windows aparece quando há instalador a oferecer (appDoWindows, em
 * release-github.ts) e baixa de /download/<app>/windows. No Windows do visitante, o site.js põe o botão dele na frente.
 *
 * Os textos são constantes deste arquivo e entram como HTML; só o que vai em atributo passa por `esc`. Nada de preço:
 * o que se vende e por quanto vem do Marketplace de cada ambiente.
 */
import { appDoWindows, type AppDoSite } from "./release-github.js";

export interface TextoDoApp {
  /** <title> e og:title. */ titulo: string;
  /** meta description. */ descricao: string;
  h1: string;
  /** Parágrafos de abertura (HTML). */ intro: readonly string[];
  /** Aviso em destaque antes do botão (HTML), quando o app ainda tem limite que a pessoa precisa saber antes de baixar. */ aviso?: string;
  /** O app ainda não é para o público: a página existe, mas fica fora do Google (noindex) mesmo sendo a do estável. */ foraDoGoogle?: true;
  /** "Do que você precisa" (HTML por item). */ precisa: readonly string[];
  /** "Como instalar" (HTML por passo). */ instalar: readonly string[];
}

const MAC = "Um Mac com chip Apple (M1 ou mais novo). Mac Intel ainda não.";
const ABRIR = (nome: string): string => `<strong>Abra o ${nome}.</strong> O app é assinado com Developer ID e notarizado pela Apple: o macOS confere e abre.`;

// O Claude Code Compartilhado (CCC): o que o app é vale igual na página do estável e na do de teste. Sem preço aqui (o
// preço é o do Marketplace, que tem um dono só: o catálogo do ambiente). À venda em produção desde 10 dez 2026.
const CCC_RESUMO = "o Claude Code Compartilhado (CCC), o meu-bot que abre direto numa máquina compartilhada na nuvem, com o Claude Code já respondendo.";
const CCC_INTRO: readonly string[] = [
  "O meu-bot-compartilhado é o <strong>Claude Code Compartilhado (CCC)</strong>: o meu-bot, com a lateral, os tutoriais e a conversa, que abre direto numa <strong>máquina compartilhada na nuvem</strong>. Você não configura servidor nem escolhe máquina.",
  "Nessa máquina o Claude Code responde por um <strong>rodízio de contas do Claude que é de todos os participantes</strong>: as do administrador e a que cada um entra. Você entra com uma conta do Claude sua, com plano pago (Pro, Max ou Team), e ela passa a atender você e os outros: o tutorial \"Mais contas do Claude\", dentro do app, mostra como.",
  "O app é pago: uma assinatura mensal, sem teste grátis. Ela é feita dentro do app e libera sozinha depois do pagamento.",
];
const CCC_AVISO = "Ela ainda não está aberta ao público. Sem a assinatura, o app para na tela de assinar e a conversa fica fechada.";
const CCC_PRECISA: readonly string[] = [MAC, "Uma conta Google, para entrar.", "A assinatura mensal do Claude Code Compartilhado, feita dentro do app.", "Uma conta do Claude sua, com plano pago (Pro, Max ou Team): ela entra no rodízio que atende todos os participantes."];
const CCC_ENTRAR: readonly string[] = [
  "<strong>Entre com a sua conta Google.</strong> O app abre o navegador para o login.",
  "<strong>Assine dentro do app.</strong> O pagamento é no navegador. Depois dele o app libera sozinho e abre na máquina compartilhada.",
  "<strong>Entre com a sua conta do Claude.</strong> Na lateral, em Tutoriais › Mais contas do Claude, clique em Adicionar a minha conta ao rodízio. Só o administrador tira uma conta de lá.",
];

export const TEXTOS_DOS_APPS: Readonly<Record<string, TextoDoApp>> = {
  "meu-bot-staging": {
    titulo: "Baixar o meu-bot-staging para Mac ou Windows (versão de teste do meu-bot)",
    descricao: "meu-bot-staging para Mac com chip Apple e para Windows de 64 bits: o canal de teste do meu-bot, que recebe cada mudança antes da versão estável e fica instalado ao lado dela.",
    h1: "Baixar o meu-bot-staging",
    intro: [
      "O meu-bot-staging é o <strong>canal de teste</strong> do meu-bot: recebe cada mudança antes da versão estável. É outro app, com ícone e dados próprios, e fica instalado ao lado do meu-bot sem mexer nele.",
      "A conta e a licença são as mesmas do meu-bot. Para o dia a dia, use a <a href=\"/meu-bot\">versão estável</a>.",
    ],
    precisa: [MAC, "A sua conta do meu-bot. Sem conta, ela nasce no primeiro login."],
    instalar: [
      "<strong>Abra o arquivo baixado.</strong> Abre a janela do instalador: arraste o meu-bot-staging para a pasta Aplicativos.",
      ABRIR("meu-bot-staging"),
      "<strong>Entre com a sua conta.</strong> O app abre o navegador; entre com Google ou link por e-mail.",
    ],
  },
  "meu-bot-video": {
    titulo: "Baixar o meu-bot-video para Mac ou Windows",
    descricao: "meu-bot-video para Mac com chip Apple e para Windows de 64 bits: o app que cria vídeos cartoon de divulgação a partir de uma frase sua.",
    h1: "Baixar o meu-bot-video",
    intro: [
      "O meu-bot-video cria <strong>vídeos cartoon de divulgação</strong>: você conta a ideia numa frase, o agente escreve a história, monta o vídeo e espera o seu OK em cada etapa.",
      "Esta é a <strong>versão estável</strong>, que sai junto com cada versão estável do meu-bot. A assinatura do Vídeos é feita no <a href=\"/marketplace/videos\">Marketplace</a>.",
    ],
    foraDoGoogle: true,
    precisa: [MAC, "A sua conta do meu-bot, com o módulo Vídeos."],
    instalar: [
      "<strong>Abra o arquivo baixado</strong> e leve o meu-bot-video para a pasta Aplicativos.",
      ABRIR("meu-bot-video"),
      "<strong>Ligue o módulo Vídeos.</strong> O app abre na página Módulos; ligue o Vídeos e abra o Estúdio.",
    ],
  },
  "meu-bot-video-staging": {
    titulo: "Baixar o meu-bot-video-staging para Mac ou Windows (versão de teste do meu-bot-video)",
    descricao: "meu-bot-video-staging para Mac com chip Apple e para Windows de 64 bits: a versão de teste do app que cria vídeos cartoon de divulgação a partir de uma frase sua.",
    h1: "Baixar o meu-bot-video-staging",
    intro: [
      "O meu-bot-video cria <strong>vídeos cartoon de divulgação</strong>: você conta a ideia numa frase, o agente escreve a história, monta o vídeo e espera o seu OK em cada etapa.",
      "O meu-bot-video-staging é a versão de teste desse app: recebe cada mudança primeiro e fica instalado ao lado da <a href=\"/meu-bot-video\">versão estável</a>.",
    ],
    aviso: "<strong>Versão de teste, ainda de uso interno.</strong> A montagem do vídeo depende de ferramentas que este instalador ainda não traz: em outro Mac o app abre, mas o vídeo não é gerado.",
    precisa: [MAC, "A sua conta do meu-bot."],
    instalar: [
      "<strong>Abra o arquivo baixado</strong> e leve o meu-bot-video-staging para a pasta Aplicativos.",
      ABRIR("meu-bot-video-staging"),
      "<strong>Ligue o módulo Vídeos.</strong> O app abre na página Módulos; ligue o Vídeos e abra o Estúdio.",
    ],
  },
  "meu-bot-compartilhado": {
    titulo: "Baixar o meu-bot-compartilhado para Mac ou Windows",
    descricao: `meu-bot-compartilhado para Mac com chip Apple e para Windows de 64 bits: ${CCC_RESUMO}`,
    h1: "Baixar o meu-bot-compartilhado",
    intro: [
      ...CCC_INTRO,
      "Esta é a página da <strong>versão estável</strong>, que sai junto com cada versão estável do meu-bot. A assinatura também pode ser feita no <a href=\"/marketplace/claude-code-compartilhado\">Marketplace</a>.",
    ],
    foraDoGoogle: true,
    precisa: CCC_PRECISA,
    instalar: [
      "<strong>Abra o arquivo baixado</strong> e leve o meu-bot-compartilhado para a pasta Aplicativos.",
      ABRIR("meu-bot-compartilhado"),
      ...CCC_ENTRAR,
    ],
  },
  "meu-bot-compartilhado-staging": {
    titulo: "Baixar o meu-bot-compartilhado-staging para Mac ou Windows (versão de teste do meu-bot-compartilhado)",
    descricao: `meu-bot-compartilhado-staging para Mac com chip Apple e para Windows de 64 bits: a versão de teste do ${CCC_RESUMO.replace(/^o /, "")}`,
    h1: "Baixar o meu-bot-compartilhado-staging",
    intro: [
      ...CCC_INTRO,
      "O meu-bot-compartilhado-staging é a versão de teste desse app: recebe cada mudança primeiro e fica instalado ao lado da <a href=\"/meu-bot-compartilhado\">versão estável</a>.",
    ],
    aviso: `<strong>Versão de teste, com a assinatura ainda em fase de teste.</strong> ${CCC_AVISO}`,
    precisa: CCC_PRECISA,
    instalar: [
      "<strong>Abra o arquivo baixado</strong> e leve o meu-bot-compartilhado-staging para a pasta Aplicativos.",
      ABRIR("meu-bot-compartilhado-staging"),
      ...CCC_ENTRAR,
    ],
  },
};

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lista = (tag: "ul" | "ol", itens: readonly string[]): string => `<${tag}>\n${itens.map((i) => `      <li>${i}</li>`).join("\n")}\n    </${tag}>`;

/** Os apps de APPS_DO_SITE cuja página é montada aqui (o meu-bot estável tem página própria). */
export const temPaginaDoApp = (slug: string): boolean => Object.hasOwn(TEXTOS_DOS_APPS, slug);

/**
 * A página de um app, do modelo public/site/app.html. O app de teste fica fora do Google (noindex na própria página, em
 * qualquer site), e também o estável marcado `foraDoGoogle`; o estável é indexável e leva o canonical de agentesgrok.com. null = app sem texto (não é página daqui).
 */
export function paginaDoApp(modelo: string, app: AppDoSite, origemCanonica = "https://agentesgrok.com"): string | null {
  const t = TEXTOS_DOS_APPS[app.slug];
  if (t === undefined) return null;
  const cabeca = app.canal === "staging" || t.foraDoGoogle === true ? '<meta name="robots" content="noindex, nofollow">' : `<link rel="canonical" href="${origemCanonica}/${app.slug}">`;
  const win = appDoWindows(app);
  const corpo = `<p class="meta"><a href="/">Início</a> › ${esc(t.h1)}</p>
    <h1>${esc(t.h1)}</h1>
    ${t.intro.map((p) => `<p>${p}</p>`).join("\n    ")}${t.aviso === undefined ? "" : `\n    <p><em>${t.aviso}</em></p>`}

    <p class="acao" id="acao" data-plataformas><a class="btn btn-primary" href="/download/${app.slug}" data-ev="baixar_app" data-app="${app.slug}" data-plataforma="mac" data-origem="pagina-do-app">Baixar para Mac</a>${win === null ? "" : ` <a class="btn btn-ghost" href="/download/${app.slug}/windows" data-ev="baixar_app" data-app="${win.slug}" data-plataforma="windows" data-origem="pagina-do-app">Baixar para Windows</a>`}</p>
    <p class="meta">${win === null ? "" : "Mac: "}<span data-download="/download/${app.slug}.json" data-vazio="${app.semTeste ? "A versão estável ainda não saiu." : app.canal === "estavel" ? "A versão estável ainda não saiu: por enquanto, baixe a versão de teste." : "Este app ainda não tem versão publicada."}"${app.semTeste ? ' data-sem-versao-esconde="acao"' : ""}></span></p>${win === null ? "" : `
    <p class="meta">Windows: <span data-download="/download/${app.slug}/windows.json" data-vazio="O instalador do Windows ainda não saiu em nenhuma versão."></span></p>
    <p><strong>No Windows</strong> (10 ou 11, 64 bits) ${win.slug === app.slug ? "o app" : `o que existe hoje é a <strong>versão de teste</strong>, o ${esc(win.slug)}. Ela`} é o cliente de uma máquina remota, por SSH, e o instalador ainda não tem assinatura da Microsoft. O que ele faz, o que ainda não faz e como instalar estão em <a href="/baixar-windows">meu-bot para Windows</a>.</p>`}

    <h2>Do que você precisa</h2>
    ${lista("ul", t.precisa)}

    <h2>Como instalar</h2>
    ${lista("ol", t.instalar)}

    <h2>Atualizações</h2>
    <p>O app baixa a versão nova sozinho, confere a assinatura e só pede para reiniciar. Todas as versões ficam no <a href="https://github.com/${app.repo}/releases" rel="noopener">GitHub</a>.</p>`;
  // O comentário do topo do modelo ("NÃO É SERVIDA") vale para o arquivo, não para a página montada.
  return modelo.replace(/<!-- MODELO[\s\S]*?-->\n/, "").replace("<!--APP_TITULO-->", esc(t.titulo)).replace("<!--APP_DESCRICAO-->", esc(t.descricao)).replace("<!--APP_CABECA-->", cabeca).replace("<!--APP_CORPO-->", corpo);
}
