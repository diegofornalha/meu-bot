/**
 * Marketplace (parte pura): a ficha de cada item que se contrata no meu-bot e a lista do que está à venda num
 * ambiente. A ficha é o texto (um dono só: o console e as páginas públicas leem daqui); preço e disponibilidade vêm
 * do catálogo do ambiente (`ABACATEPAY_PRODUTO`, `ABACATEPAY_ADDONS`, `ABACATEPAY_EXTRAS`). Item sem produto no
 * catálogo do ambiente não entra na lista: o Marketplace só mostra o que se vende ali.
 */
import { ADICIONAIS, type OfertaAddon, type OfertaExtra } from "./pagamento-core.js";
import { ROTULO_GRUPO, idDaFerramenta, type Ferramenta, type GrupoFerramenta, type OfertaFerramenta } from "./ferramentas-core.js";

/**
 * `plano`: a assinatura base; `app`: função completa que roda em cima do plano (add-on); `unidade`: mais uma vaga (cada
 * assinatura soma 1); `ferramenta`: a conexão do agente com um app, vendida uma a uma (ferramentas-core.ts).
 */
export type TipoItem = "plano" | "app" | "unidade" | "ferramenta";
export interface Ficha {
  /** O caminho público do item: /marketplace/<slug>. */
  slug: string;
  tipo: TipoItem;
  /** O nome pelo uso, como aparece no cartão e no título da página. */
  nome: string;
  /** Uma linha: o que é. */
  resumo: string;
  /** Um parágrafo: para que serve e como funciona. */
  descricao: string;
  /** O que a pessoa passa a ter. */
  inclui: readonly string[];
  /** O que é preciso ter antes; null quando não exige nada. */
  exige: string | null;
  /** Só nas ferramentas: a categoria (para a busca e o filtro), um pedido de exemplo e se pede conexão. */
  categoria?: string;
  exemplo?: string;
  grupo?: GrupoFerramenta;
  /**
   * Só nos apps que valem como um plano à parte (assinatura própria, usada sem o Pro): o selo curto que aparece ao
   * lado de Free ou Pro no console (Plano e Visão geral) e que dá nome à contagem de contas do admin.
   */
  selo?: string;
}
/** O nome técnico do Pro na lista (os add-ons e extras usam o nome do catálogo: "meu-bot-finance", "extra-maquina"). */
export const ITEM_PRO = "pro";
/** O preço de tabela do Pro, em centavos (o "De R$ 997" da oferta; o preço cobrado é ABACATEPAY_PRECO_CENTAVOS). */
export const PRO_DE_CENTAVOS = 99700;
const COM_O_PRO = "Vale junto com o Pro: precisa do plano ativo na mesma conta.";

export const FICHAS: Readonly<Record<string, Ficha>> = {
  [ITEM_PRO]: {
    slug: "pro", tipo: "plano", nome: "Pro",
    resumo: "O plano base: o agente de IA atendendo no WhatsApp, com Navegador, Gmail e CRM.",
    descricao: "O agente atende os seus clientes no WhatsApp com as regras que você define, pelo app para Mac. O plano traz um número dedicado da Coflow para o agente, e libera o Navegador, o Gmail e o CRM do agente.",
    inclui: ["Agente de IA no WhatsApp, com um número dedicado", "Navegador, Gmail e CRM do agente", "2 Macs com o app na mesma conta", "1 máquina para o agente rodar"],
    exige: null,
  },
  "meu-bot-finance": {
    slug: "financas", tipo: "app", nome: "Finanças",
    resumo: "O agente vira o financeiro da empresa no WhatsApp e no chat.",
    descricao: "O agente cuida do financeiro da empresa pelo WhatsApp e pelo chat, e o app ganha a página Finanças e a Curva ABC. É uma assinatura à parte do plano do agente.",
    inclui: ["Financeiro pelo WhatsApp e pelo chat", "Página Finanças no app para Mac", "Curva ABC"],
    exige: "Depois do pagamento, o suporte libera o app na sua máquina.",
  },
  "meu-bot-diego": {
    slug: "modulos-do-diego", tipo: "app", nome: "Módulos do Diego",
    resumo: "Módulos extras para o agente, ligados um a um na página Módulos do app.",
    descricao: "Um conjunto de módulos para o agente, no WhatsApp, no chat e no app para Mac. Cada módulo é ligado separadamente na página Módulos, com o seu próprio tutorial.",
    inclui: ["Módulos ligados um a um, cada um com tutorial", "Uso pelo WhatsApp, pelo chat e pelo app"],
    exige: "Depois do pagamento, o suporte libera os módulos na sua máquina.",
  },
  "meu-bot-video": {
    slug: "videos", tipo: "app", nome: "Vídeos",
    resumo: "Vídeos cartoon de divulgação feitos pelo agente, a partir de uma frase sua.",
    descricao: "Você conta a ideia numa frase e escolhe o estilo; o agente escreve a história, monta o vídeo cartoon e pede o seu OK em cada etapa, no app meu-bot-video para Mac. É uma assinatura à parte do plano do agente.",
    inclui: ["App meu-bot-video para Mac", "Estilos à escolha, com história e roteiro", "Vídeo pronto com o seu OK em cada etapa"],
    exige: "Depois do pagamento, o módulo Vídeos libera no app.",
  },
  "meu-bot-compartilhado": {
    slug: "claude-code-compartilhado", tipo: "app", nome: "Claude Code Compartilhado", selo: "Compartilhado",
    resumo: "O Claude Code numa máquina compartilhada, com um rodízio de contas do Claude que é de todos os participantes.",
    descricao: "Você usa o Claude Code numa máquina compartilhada, pelo app meu-bot-compartilhado. As contas do Claude são de todos: as do administrador e a que cada participante entra, num rodízio só, e responde sempre a que tem mais folga de limite. Para participar você assina e entra com uma conta do Claude sua, com plano pago (Pro, Max ou Team). É uma assinatura mensal, à parte do plano do agente.",
    inclui: ["App meu-bot-compartilhado para Mac e Windows", "Claude Code na máquina compartilhada, com o rodízio de contas de todos os participantes", "Quando uma conta chega ao limite, a próxima assume e a conversa continua"],
    exige: "Depois do pagamento, o módulo Claude Code libera no app. Para conversar, entre também com uma conta do Claude sua (Pro, Max ou Team): ela vai para o rodízio que atende todos.",
  },
  "meu-bot-modelo-avancado": {
    slug: "modelo-avancado", tipo: "app", nome: "Modelo mais avançado",
    resumo: "O modelo mais avançado do Claude (hoje, o Fable) nas suas conversas do Claude Code Compartilhado.",
    descricao: "No Claude Code Compartilhado, as conversas respondem do Opus para baixo. Com este adicional você escolhe também o modelo mais avançado do Claude, hoje o Fable, no botão de modelo do app e no terminal da máquina. Quando sair um modelo acima, o adicional passa a valer para ele. É uma assinatura mensal, somada à do Claude Code Compartilhado.",
    inclui: ["O modelo mais avançado do Claude (hoje, o Fable) no botão de modelo do app", "O mesmo modelo no terminal da máquina compartilhada", "No limite de uso, a conversa desce para o modelo de baixo e continua"],
    exige: "É preciso ter o Claude Code Compartilhado ativo na mesma conta. O modelo libera em até 5 minutos depois do pagamento, sem nada para instalar.",
  },
  "meu-bot-navegador": {
    slug: "navegador-do-agente", tipo: "app", nome: "Navegador do agente",
    resumo: "O agente navega na web sozinho para pesquisar, preencher e conferir páginas.",
    descricao: "Um navegador dentro do app, com abas e os seus logins, e o agente abrindo sites, lendo, clicando e preenchendo por você ali, sempre pedindo a sua confirmação antes de comprar, pagar, enviar ou publicar. Vale pelo chat em qualquer app com conversa e, no meu-bot, também pelo WhatsApp. É uma assinatura mensal, para quem quer só o Navegador.",
    inclui: ["O Navegador na lateral do app, com abas e os seus logins", "O agente navegando por você, com o botão 🤖 do Navegador", "Confirmação sua antes de comprar, pagar, enviar ou publicar"],
    exige: "Depois do pagamento, feche e abra o app: o Navegador aparece na lateral e abre liberado.",
  },
  "meu-bot-anexos": {
    slug: "anexos", tipo: "app", nome: "Anexos na conversa",
    resumo: "Imagens, PDFs e qualquer arquivo na conversa com o agente, pelo clipe ou arrastando para a caixa.",
    descricao: "Anexe imagens, PDFs, textos e qualquer outro arquivo à conversa, pelo clipe ao lado do Novo ou arrastando para a caixa de escrever. O agente lê cada arquivo antes de responder, no computador onde ele roda: se for outra máquina, o app leva o arquivo até lá. Vale em todos os apps com conversa, inclusive o Claude Code Compartilhado. É uma assinatura mensal, à parte do plano do agente.",
    inclui: ["Liga e desliga na página Módulos do app", "O clipe ao lado do Novo e o arrastar para a caixa", "Até 10 arquivos de até 30 MB por mensagem", "Imagens, PDFs e textos lidos direto; outros formatos, o agente abre com as ferramentas dele"],
    exige: "Depois do pagamento, instale em Módulos › Anexos na conversa: o módulo já sai ligado. Instale uma vez em cada máquina em que for anexar arquivos.",
  },
  "meu-bot-acervo": {
    slug: "acervo", tipo: "app", nome: "Acervo",
    resumo: "A página com tudo o que o seu agente sabe fazer, e a biblioteca para pedir habilidades novas.",
    descricao: "O Acervo é a página do meu-bot que mostra as habilidades (skills) do seu agente: as que já vêm com ele, as que você criou e uma biblioteca para pedir novas. Sem ele o agente continua sabendo o que sabe; o que entra é a página para ver, organizar e pedir. É uma assinatura mensal, para quem quer só o Acervo; o plano Pro também o libera.",
    inclui: ["A página Acervo na lateral do meu-bot", "As habilidades do agente, as suas e a biblioteca para pedir novas", "Instalar uma habilidade é pedir ao agente, na conversa"],
    exige: "Depois do pagamento, feche e abra o app: o Acervo aparece na lateral.",
  },
  "meu-bot-computador": {
    slug: "computador", tipo: "app", nome: "Computador",
    resumo: "A tela da máquina do bot ao vivo, para ver e controlar o que o agente faz.",
    descricao: "A página Computador mostra, dentro do app, a tela da máquina onde o seu agente roda, ao vivo: você vê o que ele está fazendo e pode mexer você mesmo, com o mouse e o teclado. A tela roda só dentro da máquina e chega ao app pelo túnel seguro, sem abrir portas. É uma assinatura mensal, para quem quer só o Computador.",
    inclui: ["A página Computador na lateral do app", "A tela da máquina do bot ao vivo, com mouse e teclado", "Instalar e acordar a tela com um clique, sem abrir portas"],
    exige: "Depois do pagamento, feche e abra o app: o Computador aparece na lateral e abre liberado.",
  },
  "meu-bot-fila": {
    slug: "fila", tipo: "app", nome: "Fila de mensagens",
    resumo: "Escreva as próximas mensagens enquanto o agente ainda responde; elas entram na fila e seguem sozinhas, uma de cada vez.",
    descricao: "Sem a fila, a caixa de escrever espera o agente terminar de responder. Com ela, você continua escrevendo: cada mensagem entra numa fila acima da caixa e segue sozinha, na ordem, quando a resposta termina. Dá para editar ou tirar uma mensagem da fila antes de ela sair, e parar a resposta pausa a fila em vez de mandar a próxima. Vale em todos os apps com conversa, inclusive o Claude Code Compartilhado. É uma assinatura mensal, à parte do plano do agente.",
    inclui: ["Liga e desliga na página Módulos do app", "Escrever a próxima mensagem sem esperar a resposta acabar", "As mensagens saem sozinhas, uma de cada vez, na ordem", "Editar, tirar ou limpar o que está na fila; parar a resposta pausa a fila"],
    exige: "Depois do pagamento, instale em Módulos › Fila de mensagens: o módulo já sai ligado. Instale uma vez em cada máquina em que quiser a fila.",
  },
  "meu-bot-statusline": {
    slug: "statusline", tipo: "app", nome: "Status line",
    resumo: "A linha de uso embaixo da conversa: modelo, contexto, sessão, semana e espaço, sempre à vista.",
    descricao: "Embaixo de cada conversa, uma linha mostra o modelo que está respondendo, quanto do contexto já foi usado, a conta do Claude, quanto da sessão de 5 horas e da semana você já gastou e o espaço da máquina. Você escolhe o que aparece, e a mesma linha vale no Claude Code do terminal da máquina. Os avisos de limite continuam para todo mundo; o adicional é a linha sempre à vista. É uma assinatura mensal, para quem quer só a Status line; o plano Pro também a libera.",
    inclui: ["A linha de uso embaixo de cada conversa", "Modelo, contexto, conta, sessão (5 h), semana (7 dias) e espaço", "Escolher o que aparece, no app e no terminal da máquina"],
    exige: "Depois do pagamento, instale em Módulos › Status line: o módulo já sai ligado e a linha aparece embaixo da conversa. Instale uma vez em cada máquina em que quiser a linha.",
  },
  "meu-bot-controle-externo": {
    slug: "controle-externo", tipo: "app", nome: "Controle externo (MCP)",
    resumo: "O Claude Code ou o Cursor do seu computador usando o app por você, e você escolhe o que ele vê e faz.",
    descricao: "Ligue o Claude Code ou o Cursor do seu computador ao app: ele passa a ler as conversas, abrir páginas, usar o Navegador e os terminais e acompanhar o estado da máquina, com cada ação aparecendo na tela com o nome dele. O controle é seu: em Configurações › Controle externo (MCP) você liga e desliga cada grupo (Conversas, Interface do app, Navegador, Terminais e tela dividida, Estado e diagnóstico) e decide se ele pode executar comandos e código. Só aceita conexões do próprio computador, com uma chave sua. É uma assinatura mensal, para quem quer só o Controle externo; o plano Pro também o libera.",
    inclui: ["Instalar no Claude Code ou no Cursor com um clique", "Escolher o que o cliente vê, por grupo de ferramentas", "Liberar ou não comandos e código", "Cada ação aparece no app com o nome de quem fez"],
    exige: "Depois do pagamento, é só ligar em Configurações › Controle externo (MCP), sem nada para instalar na máquina.",
  },
  "meu-bot-contas-claude": {
    slug: "mais-contas-do-claude", tipo: "app", nome: "Mais contas do Claude",
    resumo: "Entre com mais de uma conta do Claude e o agente alterna entre elas sozinho quando uma chega ao limite.",
    descricao: "No plano gratuito, o agente responde pela sua conta do Claude. Com este adicional você entra com quantas contas suas quiser, e ele usa sempre a que tem mais folga: quando uma chega ao limite, a próxima assume sozinha e a conversa continua do ponto em que parou, no app, no WhatsApp e no Terminal. É uma assinatura mensal, para quem quer só mais contas; o plano Pro também a libera. Se você cancelar, a sua conta continua respondendo e as outras ficam pausadas, com o login guardado.",
    inclui: ["Mais de uma conta do Claude na mesma máquina", "Troca automática quando uma chega ao limite", "Vale no app, no WhatsApp e no Terminal", "O uso de cada conta à vista: sessão e semana"],
    exige: "Depois do pagamento, adicione as contas em Módulos › Mais contas do Claude, sem nada para instalar. Cada conta é uma assinatura sua do Claude, à parte.",
  },
  "meu-bot-esforco": {
    slug: "esforco-do-claude", tipo: "app", nome: "Esforço do Claude",
    resumo: "Escolha quanto o Claude pensa antes de responder, do Baixo ao Máximo, em cada máquina.",
    descricao: "Sem este adicional, o agente responde no esforço Baixo: é o mais rápido e o que menos gasta o limite de uso da sua conta do Claude. Com ele, aparece ao lado do modelo, na conversa, o medidor de esforço: você vê o nível em uso e escolhe entre Baixo, Médio, Alto, Muito alto e Máximo, por máquina. Quanto mais alto, mais o Claude pensa antes de responder, e mais rápido o limite de uso é gasto. É uma assinatura mensal à parte: o plano Pro não inclui. Se você cancelar, as conversas voltam ao esforço Baixo e a sua escolha fica guardada para quando voltar.",
    inclui: ["O medidor de esforço ao lado do modelo, na conversa", "Cinco níveis: Baixo, Médio, Alto, Muito alto e Máximo", "A escolha é por máquina e vale para as próximas mensagens", "Vale também para as perguntas ao lado da conversa"],
    exige: "Depois do pagamento, instale em Módulos › Esforço do Claude: o módulo já sai ligado e o medidor aparece na conversa. Instale uma vez em cada máquina em que quiser o medidor: sem o módulo ligado, a máquina responde no esforço Baixo. O medidor depende do Claude Code da máquina: numa versão antiga dele (antes da 2.1.111), ele não aparece.",
  },
  "meu-bot-tema": {
    slug: "tema-pelo-chat", tipo: "app", nome: "Tema pelo chat",
    resumo: "Mude as cores do app pedindo ao agente na conversa: \"deixe o app rosa\".",
    descricao: "Escreva na conversa como quer o app (\"deixe rosa\", \"um tema claro com verde\", \"mais contraste\") e o agente monta as cores, que valem na hora, em todas as janelas. O mesmo tema aparece em Configurações › Aparência, para ajustar à mão: destaque, fundo, texto, barra lateral, contraste e fonte. Se uma combinação deixar o texto difícil de ler, o app a corrige sozinho. É uma assinatura mensal à parte: o plano Pro não inclui. Se você cancelar, o app volta ao tema de sempre e o seu fica guardado para quando voltar.",
    inclui: ["Mudar o tema escrevendo na conversa, com Desfazer na resposta", "O tema em Configurações › Aparência, para ajustar à mão", "Destaque, fundo, texto, barra lateral, contraste e fonte", "Copiar o seu tema e colar em outro computador"],
    exige: "Depois do pagamento, instale em Módulos › Tema pelo chat: o módulo já sai ligado. O tema vale no app meu-bot do computador; o Claude Code Compartilhado não o usa.",
  },
  "meu-bot-sugestoes": {
    slug: "sugestoes", tipo: "app", nome: "Sugestões",
    resumo: "Quando falta uma decisão sua, o agente mostra opções para clicar em vez de perguntar em texto.",
    descricao: "Quando o agente precisa de uma decisão sua para continuar, ele mostra um cartão em cima da caixa de escrever, com as opções prontas: você clica numa, marca mais de uma quando a pergunta deixa, ou escreve a sua em \"Outro\". As teclas 1 a 9 escolhem e Enter envia. Se você fechar o cartão, o agente segue pelo caminho mais seguro e diz o que assumiu. Vale nos modos Agente e Planejar do Claude. É uma assinatura mensal à parte: o plano Pro não inclui. Se você cancelar, o agente volta a perguntar em texto, como antes.",
    inclui: ["Cartão com opções para clicar, em cima da caixa de escrever", "Escolha única, múltipla escolha e \"Outro\" para escrever a sua", "Várias perguntas de uma vez, uma por tela", "Teclas 1 a 9 para escolher e Enter para enviar"],
    exige: "Depois do pagamento, instale em Módulos › Sugestões: o módulo já sai ligado. A máquina do agente precisa do Claude Code 2.1.358 ou mais novo. Vale no app meu-bot do computador: pelo celular e no WhatsApp o agente continua perguntando em texto, e o Claude Code Compartilhado não o usa.",
  },
  "meu-bot-acesso-web": {
    slug: "acesso-pela-web", tipo: "app", nome: "Acesso pela web",
    resumo: "Use o seu meu-bot pelo celular, numa página da web, sem instalar app.",
    descricao: "Abra a página no celular, entre com a sua conta e continue de onde parou: leia as conversas, mande mensagem, comece uma nova e pare o agente, com a resposta chegando ao vivo. Quem trabalha é o seu computador, que precisa estar ligado, com o meu-bot aberto e o acesso ligado. Na primeira vez, ele pergunta se pode, com o mesmo código nas duas telas. O servidor no meio só repassa a conversa cifrada, sem conseguir lê-la. É uma assinatura mensal, à parte do plano: o Pro não a inclui.",
    inclui: ["Ler, responder e parar o agente pelo celular", "Sem app para instalar: abre no navegador, com login do Google ou e-mail", "Conversa cifrada entre o celular e o computador", "Cada navegador aprovado por você, e removido quando quiser"],
    exige: "Depois do pagamento, ligue em Módulos › Acesso pela web, no computador, e abra o endereço no celular.",
  },
  "meu-bot-google": {
    slug: "google-e-email", tipo: "app", nome: "Google e E-mail",
    resumo: "A Conta Google no app: e-mails, Agenda e planilhas, com o agente fazendo por você.",
    descricao: "Conecte a sua Conta Google à máquina do agente: a página E-mail mostra os seus e-mails dentro do app, para ler, buscar e mandar para a lixeira, e o agente lê o Gmail, a Agenda e as planilhas por você, pedindo a sua confirmação antes de enviar ou apagar. É uma assinatura mensal, para quem quer só o Google e E-mail.",
    inclui: ["As páginas Conta Google e E-mail na lateral do app", "O agente lendo e respondendo o Gmail pela conversa", "Agenda e planilhas do Google pelo agente"],
    exige: "Depois do pagamento, feche e abra o app: a Conta Google e o E-mail aparecem na lateral. Conecte a sua conta Google em Conta Google.",
  },
  "meu-bot-crm-avulso": {
    slug: "crm", tipo: "app", nome: "CRM",
    resumo: "O agente anota no CRM o que acontece nas conversas do WhatsApp e no Gmail.",
    descricao: "Um CRM próprio, guardado na máquina do agente: pipelines, etapas, contatos e anotações. O agente anota sozinho o que acontece nas conversas do WhatsApp e pede a sua confirmação antes de mudar alguém de etapa. Com o Navegador (o Navegador do agente ou o Pro), o CRM aparece também ao lado dos e-mails, no Gmail. É uma assinatura mensal, para quem quer só o CRM.",
    inclui: ["O CRM próprio da máquina, sem conta em outro serviço", "O agente anotando as conversas do WhatsApp", "No Gmail, pela extensão do Navegador (com o Navegador do agente ou o Pro)"],
    exige: "Depois do pagamento, feche e abra o app e siga Tutoriais › CRM no Gmail e no WhatsApp para instalar o CRM na máquina.",
  },

  "extra-maquina": {
    slug: "maquina-extra", tipo: "unidade", nome: "Mais uma máquina para o agente",
    resumo: "Mais um computador remoto para o agente rodar; não é um Mac a mais com o app.",
    descricao: "O agente passa a rodar em mais um computador remoto com a mesma conta. Cada assinatura soma uma máquina ao plano, e a vaga abre assim que o pagamento é confirmado.",
    inclui: ["Mais 1 máquina com a licença da conta", "Vaga aberta na confirmação do pagamento"],
    exige: COM_O_PRO,
  },
  "extra-device": {
    slug: "mac-extra", tipo: "unidade", nome: "Mais um Mac com o app",
    resumo: "Um Mac a mais para você entrar com a conta no app; não é a máquina onde o agente roda.",
    descricao: "O plano inclui 2 Macs com o app. Cada assinatura soma mais um, e o Mac que estava esperando vaga entra sozinho quando o pagamento é confirmado.",
    inclui: ["Mais 1 Mac com o app na mesma conta", "O Mac pendente entra sozinho"],
    exige: COM_O_PRO,
  },
  "extra-assento": {
    slug: "usuario-da-organizacao", tipo: "unidade", nome: "Mais um usuário na organização",
    resumo: "Mais uma pessoa na sua organização, com o Pro incluído enquanto fizer parte dela.",
    descricao: "A organização inclui você, que é a dona. Cada assinatura soma um usuário: a pessoa convidada entra com a própria conta e usa o Pro pela organização, sem assinar o dela. A vaga abre assim que o pagamento é confirmado.",
    inclui: ["Mais 1 usuário na organização", "O Pro para essa pessoa, enquanto fizer parte da organização"],
    exige: "É preciso ter uma organização, e quem é a dona precisa do Pro ativo.",
  },
};

/** A ficha de uma ferramenta, escrita a partir do catálogo: o mesmo texto para as cento e tantas, mudando o app. */
export function fichaDaFerramenta(f: Ferramenta): Ficha {
  const pronta = f.grupo === "pronta";
  return {
    slug: idDaFerramenta(f.slug), tipo: "ferramenta", nome: f.nome, resumo: f.resumo,
    descricao: pronta
      ? `O agente passa a usar o ${f.nome} nas conversas do chat e do WhatsApp. Não pede login nem configuração: depois de contratar, ele já responde pedidos como o do exemplo.`
      : `O agente passa a usar o ${f.nome} pela sua conta, nas conversas do chat e do WhatsApp. Depois de contratar, abra a página Ferramentas do app, clique em Conectar e autorize o acesso. Não há chave para criar nem servidor para configurar.`,
    inclui: [`O ${f.nome} ligado ao seu agente`, pronta ? "Pronta para uso: funciona assim que contratada" : "Conexão com um clique, pela página Ferramentas do app", "Você desconecta quando quiser"],
    exige: COM_O_PRO,
    categoria: f.categoria, exemplo: f.exemplo, grupo: f.grupo,
  };
}
/** "Pronta para uso" ou "Conectar com um clique", para o cartão e a página de uma ferramenta; null nos outros itens. */
export const rotuloDoGrupo = (i: { grupo?: GrupoFerramenta | undefined }): string | null => (i.grupo === undefined ? null : ROTULO_GRUPO[i.grupo]);

/**
 * Um item à venda no ambiente: a ficha mais o preço. `id` é o nome técnico (o `produto` do checkout; "pro" para o plano).
 * `adicionalDe`: só no app que é um adicional de outro (`ADICIONAIS`, pagamento-core.ts), o app base, com o nome da
 * ficha dele: o console só oferece o adicional a quem tem o base e não fala em "liberar na máquina".
 */
export interface ItemMarketplace extends Ficha { id: string; centavos: number; deCentavos: number | null; adicionalDe?: { id: string; nome: string }; /** A promoção mensal aberta agora (oferta-core.ts): quanto sai o primeiro mês e até quando. */ oferta?: { centavos: number; ate: string } }
const adicionalDe = (id: string): { adicionalDe?: { id: string; nome: string } } => {
  const base = Object.hasOwn(ADICIONAIS, id) ? ADICIONAIS[id]!.base : null;
  return base === null ? {} : { adicionalDe: { id: base, nome: FICHAS[base]?.nome ?? base } };
};

/** Ficha de reserva para um item do catálogo que ainda não tem texto: aparece pelo rótulo, em vez de sumir da venda. */
const fichaDeReserva = (id: string, rotulo: string, tipo: TipoItem): Ficha => ({ slug: id.replace(/^meu-bot-/, "").replace(/[^a-z0-9-]/g, "-"), tipo, nome: rotulo, resumo: `${rotulo}, em assinatura mensal.`, descricao: `${rotulo}, em assinatura mensal à parte do plano.`, inclui: [], exige: tipo === "unidade" ? COM_O_PRO : null });

/**
 * O que está à venda: o Pro primeiro (a base), depois os apps e as unidades, na ordem do catálogo. `precoPro` null =
 * pagamentos desligados no ambiente: lista vazia. `addons` e `extras` são os que estão à venda (`addonsAVenda`,
 * `extrasAVenda`). As ferramentas vêm por último, na ordem do catálogo: são muitas, e a busca é o caminho até elas.
 */
export function itensDoMarketplace(p: { precoPro: number | null; addons: readonly OfertaAddon[]; extras: readonly OfertaExtra[]; ferramentas?: readonly OfertaFerramenta[] }): ItemMarketplace[] {
  if (p.precoPro === null) return [];
  const de = (cobrado: number, tabela: number | null | undefined): number | null => (typeof tabela === "number" && tabela > cobrado ? tabela : null);
  const out: ItemMarketplace[] = [{ ...FICHAS[ITEM_PRO]!, id: ITEM_PRO, centavos: p.precoPro, deCentavos: de(p.precoPro, PRO_DE_CENTAVOS) }];
  for (const a of p.addons) out.push({ ...(FICHAS[a.nome] ?? fichaDeReserva(a.nome, a.rotulo, "app")), id: a.nome, centavos: a.centavos, deCentavos: null, ...adicionalDe(a.nome) });
  for (const x of p.extras) out.push({ ...(FICHAS[x.nome] ?? fichaDeReserva(x.nome, x.rotulo, "unidade")), id: x.nome, centavos: x.centavos, deCentavos: de(x.centavos, x.deCentavos) });
  for (const f of p.ferramentas ?? []) out.push({ ...fichaDaFerramenta(f.ferramenta), id: idDaFerramenta(f.ferramenta.slug), centavos: f.centavos, deCentavos: null });
  return out;
}
/** O item de um slug público, ou null (slug desconhecido ou item fora do catálogo do ambiente). */
export const itemPorSlug = (itens: readonly ItemMarketplace[], slug: string): ItemMarketplace | null => itens.find((i) => i.slug === slug) ?? null;

/**
 * O nome de cada add-on do catálogo de fichas, à venda ou não neste ambiente: o console mostra por ele o add-on que a
 * conta tem por cortesia ou concessão do admin (sem isto aparecia o nome técnico, "meu-bot-compartilhado").
 */
export function nomesDosApps(): Record<string, string> {
  return Object.fromEntries(Object.entries(FICHAS).filter(([, f]) => f.tipo === "app").map(([id, f]) => [id, f.nome]));
}
/** Os apps com selo de plano (`Ficha.selo`), pelo nome técnico: { "meu-bot-compartilhado": "Compartilhado" }. */
export function selosDePlano(): Record<string, string> {
  return Object.fromEntries(Object.entries(FICHAS).filter(([, f]) => f.tipo === "app" && typeof f.selo === "string").map(([id, f]) => [id, f.selo as string]));
}
