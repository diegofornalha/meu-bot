/**
 * Ponte local (ficha `ponteLocal`): o estado que a janela recebe e o texto da linha "Este computador" do grupo Agente.
 * Puro, usado pelo main (src/main/ponte-local) e pelo renderer: testável com node --test.
 */

/** O que impediu a ponte de ligar, em palavras de quem usa, e o que a pessoa faz. */
export interface PonteErro { motivo: string; oQueFazer: string; /** A saída é liberar o app em Privacidade e Segurança (há botão que abre os Ajustes). */ tcc: boolean }

export interface PonteEstado {
  /** A ficha pede a ponte e este computador é um Mac: dá para ligar aqui. */
  disponivel: boolean;
  /** A ficha pede, mas este computador não é um Mac: a linha só avisa. */
  soNoMac: boolean;
  /** A pasta escolhida (caminho real); null = ainda não escolheu. */
  pasta: string | null;
  /**
   * "desligada": nada rodando. "subindo": testando o isolamento, subindo o serviço ou esperando a conexão com a
   * máquina. "ligada": o agente alcança a pasta. "erro": não ligou (ou caiu); `erro` diz por quê.
   */
  fase: "desligada" | "subindo" | "ligada" | "erro";
  /** O passo em andamento, com a ponte subindo. */
  detalhe: string;
  erro: PonteErro | null;
  /** Arquivos da pasta com link duro (outro nome fora dela): o agente alcança o arquivo de fora por eles. null = não contado. */
  linksDuros: number | null;
  /**
   * O nível que a pessoa escolheu: "pasta" (o Claude só alcança a pasta; o padrão) ou "completo" (ele roda qualquer
   * comando neste computador, com os poderes dela).
   */
  acesso: "pasta" | "completo";
}

export const PONTE_INDISPONIVEL: PonteEstado = { disponivel: false, soNoMac: false, pasta: null, fase: "desligada", detalhe: "", erro: null, linksDuros: null, acesso: "pasta" };

/** O último pedaço do caminho, para a linha da lateral (a dica mostra o caminho inteiro). */
export const nomeDaPasta = (pasta: string): string => pasta.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || pasta;

export interface LinhaDaPonte {
  visivel: boolean;
  texto: string;
  dica: string;
  /** Classe da linha, como as outras do grupo Agente: "on" = pronta; "alerta" = pronta com acesso completo (o nome em negrito). */
  tom: "on" | "off" | "warn" | "alerta";
  /**
   * O controle da direita; null = sem controle. "escolher" é um botão ("Escolher pasta"); "ligar" e "desligar" são as
   * duas posições do interruptor da linha (`chaveDaPonte`), e o `rotulo` é o nome dele para leitor de tela.
   */
  botao: { rotulo: string; acao: "escolher" | "ligar" | "desligar"; desligado: boolean } | null;
  /** Mostrar também o botão "Escolher pasta" (trocar a pasta), que fica ao lado do nome da pasta, abaixo do seletor de acesso. */
  trocarPasta: boolean;
  /**
   * O nível de acesso, abaixo da linha: o seletor de dois segmentos (`SEGMENTOS_DE_ACESSO`) com o `nivel` que vale
   * agora e, em "só a pasta", o nome da `pasta` logo abaixo (`mostrarPasta`; no acesso completo a pasta é só onde ele
   * começa, e fica na `dica`). null = não aparece (sem pasta).
   */
  acesso: { nivel: "pasta" | "completo"; pasta: string; dica: string; mostrarPasta: boolean } | null;
}

/** A posição do interruptor da linha: ligado quando o clique desliga (inclusive enquanto a ponte sobe). null = a linha não tem interruptor. */
export const chaveDaPonte = (l: LinhaDaPonte): { ligada: boolean; rotulo: string } | null =>
  l.botao === null || l.botao.acao === "escolher" ? null : { ligada: l.botao.acao === "desligar", rotulo: l.botao.acao === "desligar" ? "Desligar Este computador" : "Ligar Este computador" };

/** A janela de confirmação ao ligar o acesso completo (o botão padrão é Cancelar). */
export const TITULO_ACESSO_COMPLETO = "Dar ao Claude acesso completo a este computador?";
export const AVISO_ACESSO_COMPLETO = [
  "O Claude da máquina compartilhada vai poder rodar qualquer comando neste computador, com os seus poderes: abrir aplicativos, ler e alterar qualquer arquivo seu. Quem administra a máquina compartilhada também alcança. Desligue quando não precisar.",
  "A pasta escolhida passa a ser só o lugar onde ele começa a trabalhar: o limite \"só a pasta\" deixa de valer.",
  "O macOS pode pedir permissão na primeira vez que ele mexer na Mesa, em Documentos ou em outro aplicativo: os pedidos aparecem em nome deste app.",
  "Ao desligar, o app encerra o que o Claude deixou rodando. Um aplicativo que ele abriu continua aberto, e um programa que ele tenha desligado da sessão de propósito pode continuar rodando.",
].join("\n\n");
/** A dica do bloco do nível de acesso, por nível (a explicação longa mora nos tutoriais 19 e 20). */
export const NOTA_ACESSO_COMPLETO = "Acesso completo: o Claude roda qualquer comando neste computador, com os seus poderes, e quem administra a máquina compartilhada também alcança.";
export const NOTA_SO_A_PASTA = "O Claude só alcança a pasta escolhida.";
/** O rótulo do botão que escolhe (ou troca) a pasta, na linha e abaixo do seletor de acesso. */
export const ESCOLHER_PASTA = "Escolher pasta";
/**
 * Os dois segmentos do seletor de acesso, na ordem em que aparecem. "Acesso completo" pede a confirmação do sistema
 * (no main, com Cancelar de padrão); "Só a pasta" vale no clique.
 */
export const SEGMENTOS_DE_ACESSO = [
  { nivel: "completo", rotulo: "Acesso completo", dica: "O Claude passa a rodar qualquer comando neste computador, com os seus poderes. Antes de trocar, o sistema pede a sua confirmação. A conexão cai e religa: o que estiver rodando é encerrado." },
  { nivel: "pasta", rotulo: "Só a pasta", dica: "O Claude volta a alcançar só a pasta escolhida. A conexão cai e religa: o que estiver rodando é encerrado." },
] as const;

/**
 * Os links que o Claude do chat oferece quando a pessoa pede para trocar o nível de acesso ("pode mudar para acesso
 * total?"): ele roda na máquina compartilhada e não liga nada sozinho, mas a resposta pode trazer o link, e o clique
 * nele, dentro do chat deste app, pede a troca (o acesso completo abre a mesma confirmação do sistema). São https
 * porque o texto do agente só vira link com http(s); num app sem a ponte o clique só abre a página do site.
 */
export const LINK_ACESSO_COMPLETO = "https://agentesgrok.com/app/este-computador?acesso=completo";
export const LINK_SO_A_PASTA = "https://agentesgrok.com/app/este-computador?acesso=pasta";
/** O nível que um link do chat pede; null = é um link comum. Só o endereço exato vale (sem outros parâmetros). */
export function acessoDoLink(url: string): "pasta" | "completo" | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || u.hostname !== "agentesgrok.com" || u.port !== "" || u.username !== "" || u.pathname.replace(/\/+$/, "") !== "/app/este-computador" || u.hash !== "") return null;
  const p = [...u.searchParams.entries()];
  if (p.length !== 1 || p[0]?.[0] !== "acesso") return null;
  return p[0][1] === "completo" ? "completo" : p[0][1] === "pasta" ? "pasta" : null;
}

/**
 * O que a conversa diz depois do clique no link: compara o nível pedido com o que ficou valendo. A troca pode não
 * acontecer (a pessoa cancelou a confirmação, o main recusou), e o aviso nunca afirma o contrário do que vale.
 */
export function avisoDaTrocaDeAcesso(pedido: "pasta" | "completo", atual: "pasta" | "completo"): { texto: string; tom: "info" | "warn" } {
  if (atual !== pedido) return { texto: `O acesso continua em ${atual === "completo" ? "acesso completo" : "só a pasta"}.`, tom: "warn" };
  return { texto: pedido === "completo" ? "Acesso completo escolhido: o Claude roda qualquer comando neste computador. \"Só a pasta\", na lateral, devolve o limite." : "Acesso de volta para só a pasta.", tom: "info" };
}

/** O que a pessoa precisa saber antes de escolher a pasta (janela de escolha e de confirmação). */
export const AVISO_DA_PONTE = [
  "O Claude roda na máquina compartilhada e, com a ponte ligada, lê, cria, altera e apaga arquivos e roda comandos só dentro desta pasta. O resto do seu computador fica fora do alcance dele.",
  "Quem administra a máquina compartilhada alcança o que estiver nesta pasta enquanto a ponte estiver ligada. Não ponha nela senhas, chaves nem documentos pessoais.",
  "O que o Claude gravar na pasta (um programa, um script) só fica preso enquanto é ele que roda: se você abrir ou executar, roda como qualquer programa seu.",
  "Um arquivo com link duro dentro da pasta (o mesmo arquivo com outro nome fora dela) fica ao alcance do Claude. Atalhos comuns (links simbólicos) para fora não.",
  "Desligar a ponte, ou fechar o app, corta o acesso na hora e encerra o que estiver rodando.",
].join("\n\n");

/** O porquê, onde a ponte ainda não existe (no Windows): dica da linha e, no clique, o texto abaixo dela. */
export const PONTE_SO_NO_MAC = "Por enquanto, a pasta no seu computador só funciona no app do Mac e do Windows. Aqui, o Claude trabalha na sua máquina compartilhada: peça no chat e ele cria e altera os arquivos lá.";

export function linhaDaPonte(e: PonteEstado): LinhaDaPonte {
  const base = "Este computador";
  if (e.soNoMac) return { visivel: true, texto: `${base} · ainda não neste sistema`, dica: PONTE_SO_NO_MAC, tom: "off", botao: null, trocarPasta: false, acesso: null };
  if (!e.disponivel) return { visivel: false, texto: "", dica: "", tom: "off", botao: null, trocarPasta: false, acesso: null };
  if (e.pasta === null) return { visivel: true, texto: base, dica: "Escolha a pasta deste computador em que o Claude vai trabalhar. Ele só alcança essa pasta.", tom: "off", botao: { rotulo: ESCOLHER_PASTA, acao: "escolher", desligado: false }, trocarPasta: false, acesso: null };
  const nome = nomeDaPasta(e.pasta);
  const links = e.linksDuros !== null && e.linksDuros > 0 ? `\n\nAtenção: ${e.linksDuros === 1 ? "1 arquivo desta pasta tem" : `${e.linksDuros} arquivos desta pasta têm`} link duro (outro nome fora dela); o Claude alcança ${e.linksDuros === 1 ? "esse arquivo" : "esses arquivos"}.` : "";
  const completo = e.acesso === "completo";
  // A lateral tem 260 px: a linha leva só o nome (a bolinha e o interruptor dizem se está ligado) e o que foge do
  // normal ("ligando…", "não ligou"); o nível de acesso e a pasta ficam abaixo dela (`acesso`).
  const onde = completo ? `Começa na pasta: ${e.pasta}` : `Pasta: ${e.pasta}`;
  const acesso = { nivel: completo ? "completo" as const : "pasta" as const, pasta: nome, dica: `${completo ? NOTA_ACESSO_COMPLETO : NOTA_SO_A_PASTA}\n\n${onde}`, mostrarPasta: !completo };
  if (e.fase === "ligada" && completo) return { visivel: true, texto: base, dica: `O Claude pode rodar qualquer comando neste computador, com os seus poderes. Quem administra a máquina compartilhada também alcança. Desligar corta o acesso na hora; "Só a pasta" devolve o limite.\n\n${onde}`, tom: "alerta", botao: { rotulo: "desligar", acao: "desligar", desligado: false }, trocarPasta: false, acesso };
  if (e.fase === "ligada") return { visivel: true, texto: base, dica: `O Claude está trabalhando nesta pasta, e só nela. Quem administra a máquina compartilhada também alcança o que estiver nela. Desligar corta o acesso na hora.\n\n${onde}${links}`, tom: "on", botao: { rotulo: "desligar", acao: "desligar", desligado: false }, trocarPasta: true, acesso };
  if (e.fase === "subindo") return { visivel: true, texto: `${base} · ligando…`, dica: `${e.detalhe === "" ? "Ligando a ponte" : e.detalhe}\n\n${onde}`, tom: "warn", botao: { rotulo: "desligar", acao: "desligar", desligado: false }, trocarPasta: false, acesso };
  if (e.fase === "erro" && e.erro !== null) return { visivel: true, texto: `${base} · não ligou`, dica: `${e.erro.motivo}\n\n${e.erro.oQueFazer}\n\n${onde}`, tom: "warn", botao: { rotulo: "ligar", acao: "ligar", desligado: false }, trocarPasta: true, acesso };
  if (completo) return { visivel: true, texto: base, dica: `Com a ponte desligada o Claude não alcança este computador. Ao ligar, ele vai poder rodar qualquer comando aqui, com os seus poderes (acesso completo).\n\n${onde}`, tom: "off", botao: { rotulo: "ligar", acao: "ligar", desligado: false }, trocarPasta: false, acesso };
  return { visivel: true, texto: base, dica: `Com a ponte desligada o Claude não alcança este computador. Ao ligar, ele trabalha só nesta pasta.\n\n${onde}${links}`, tom: "off", botao: { rotulo: "ligar", acao: "ligar", desligado: false }, trocarPasta: true, acesso };
}
