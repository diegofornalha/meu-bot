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
}

export const PONTE_INDISPONIVEL: PonteEstado = { disponivel: false, soNoMac: false, pasta: null, fase: "desligada", detalhe: "", erro: null, linksDuros: null };

/** O último pedaço do caminho, para a linha da lateral (a dica mostra o caminho inteiro). */
export const nomeDaPasta = (pasta: string): string => pasta.replace(/\/+$/, "").split("/").pop() || pasta;

export interface LinhaDaPonte {
  visivel: boolean;
  texto: string;
  dica: string;
  /** Classe da linha, como as outras do grupo Agente: "on" = pronta. */
  tom: "on" | "off" | "warn";
  /** O botão da direita; null = sem botão. */
  botao: { rotulo: string; acao: "escolher" | "ligar" | "desligar"; desligado: boolean } | null;
  /** Mostrar também o botão "pasta…" (trocar a pasta). */
  trocarPasta: boolean;
}

/** O que a pessoa precisa saber antes de escolher a pasta (janela de escolha e de confirmação). */
export const AVISO_DA_PONTE = [
  "O Claude roda na máquina compartilhada e, com a ponte ligada, lê, cria, altera e apaga arquivos e roda comandos só dentro desta pasta. O resto do seu computador fica fora do alcance dele.",
  "Quem administra a máquina compartilhada alcança o que estiver nesta pasta enquanto a ponte estiver ligada. Não ponha nela senhas, chaves nem documentos pessoais.",
  "O que o Claude gravar na pasta (um programa, um script) só fica preso enquanto é ele que roda: se você abrir ou executar, roda como qualquer programa seu.",
  "Um arquivo com link duro dentro da pasta (o mesmo arquivo com outro nome fora dela) fica ao alcance do Claude. Atalhos comuns (links simbólicos) para fora não.",
  "Desligar a ponte, ou fechar o app, corta o acesso na hora e encerra o que estiver rodando.",
].join("\n\n");

export function linhaDaPonte(e: PonteEstado): LinhaDaPonte {
  const base = "Este computador";
  if (e.soNoMac) return { visivel: true, texto: `${base} · ainda só no Mac`, dica: "A ponte que deixa o Claude trabalhar numa pasta deste computador ainda só existe no app para Mac. Aqui o Claude trabalha só na máquina compartilhada.", tom: "off", botao: null, trocarPasta: false };
  if (!e.disponivel) return { visivel: false, texto: "", dica: "", tom: "off", botao: null, trocarPasta: false };
  if (e.pasta === null) return { visivel: true, texto: `${base} · escolha uma pasta`, dica: "Escolha a pasta deste computador em que o Claude vai trabalhar. Ele só alcança essa pasta.", tom: "off", botao: { rotulo: "escolher…", acao: "escolher", desligado: false }, trocarPasta: false };
  const nome = nomeDaPasta(e.pasta);
  const links = e.linksDuros !== null && e.linksDuros > 0 ? `\n\nAtenção: ${e.linksDuros === 1 ? "1 arquivo desta pasta tem" : `${e.linksDuros} arquivos desta pasta têm`} link duro (outro nome fora dela); o Claude alcança ${e.linksDuros === 1 ? "esse arquivo" : "esses arquivos"}.` : "";
  const onde = `Pasta: ${e.pasta}`;
  if (e.fase === "ligada") return { visivel: true, texto: `${base} · ${nome} · ligado`, dica: `O Claude está trabalhando nesta pasta, e só nela. Quem administra a máquina compartilhada também alcança o que estiver nela. Desligar corta o acesso na hora.\n\n${onde}${links}`, tom: "on", botao: { rotulo: "desligar", acao: "desligar", desligado: false }, trocarPasta: true };
  if (e.fase === "subindo") return { visivel: true, texto: `${base} · ${nome} · ligando…`, dica: `${e.detalhe === "" ? "Ligando a ponte" : e.detalhe}\n\n${onde}`, tom: "warn", botao: { rotulo: "desligar", acao: "desligar", desligado: false }, trocarPasta: false };
  if (e.fase === "erro" && e.erro !== null) return { visivel: true, texto: `${base} · ${nome} · não ligou`, dica: `${e.erro.motivo}\n\n${e.erro.oQueFazer}\n\n${onde}`, tom: "warn", botao: { rotulo: "ligar", acao: "ligar", desligado: false }, trocarPasta: true };
  return { visivel: true, texto: `${base} · ${nome} · desligado`, dica: `Com a ponte desligada o Claude não alcança este computador. Ao ligar, ele trabalha só nesta pasta.\n\n${onde}${links}`, tom: "off", botao: { rotulo: "ligar", acao: "ligar", desligado: false }, trocarPasta: true };
}
