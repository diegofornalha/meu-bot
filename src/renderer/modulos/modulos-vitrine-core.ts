/**
 * A vitrine da página Módulos (desenho do dono, 19 dez 2026), a parte pura: a frase do topo por app, a faixa "Para quem
 * cria" com os três passos, os vistos de "Meus módulos", a linha de origem partida em pedaços e o guia "Como criar um
 * módulo". Quem desenha é o modulos-vitrine.ts; testada em scripts/tests/modulos-vitrine.test.mjs.
 *
 * A faixa só promete o que o app já faz (decisão do dono no mesmo dia): criar o módulo e importar pelo link. Publicar
 * no Marketplace e vender suporte é a fase 3 de docs/planos/marketplace-skills.md: até lá o passo abre uma conversa no
 * WhatsApp com quem cuida do meu-bot (pedido do dono, 29 dez 2026), no lugar do "em breve" que não levava a nada.
 */

/** A frase do cabeçalho: sem produto de módulos, a página é só o que já vem no meu-bot e "Meus módulos". */
export function fraseDoTopo(temProdutos: boolean, maquinaCompartilhada: boolean): string {
  if (!temProdutos) return "O que já vem com o meu-bot nesta máquina.";
  return maquinaCompartilhada ? "Cada módulo deixa seu compartilhado ainda mais poderoso." : "Cada módulo deixa o seu meu-bot ainda mais poderoso.";
}

/** A pessoa fechou a faixa neste app (localStorage): ela não volta sozinha, e o guia segue alcançável por "Meus módulos". */
export const CHAVE_FAIXA_FECHADA = "modulos:faixa-criar:fechada";
export const EM_BREVE = "em breve";
export const ROTULO_DO_GUIA = "Como criar um módulo";

export const FAIXA = {
  selo: "Para quem cria",
  /** O título em dois pedaços: o segundo sai na cor de destaque. */
  titulo: ["Crie o seu módulo e ", "compartilhe pelo link"],
  texto: "Transforme o que você já sabe fazer em um módulo: qualquer pessoa instala pelo link do repositório, de graça.",
} as const;

/** O que o clique num passo da faixa faz: abrir o guia, levar ao campo de importar, abrir o WhatsApp, ou nada. */
export type AcaoDoPasso = "guia" | "importar" | "whatsapp" | null;
/** Para onde vai "Publique e venda o seu suporte": o WhatsApp do meu-bot, com a primeira mensagem já escrita. */
export const WHATSAPP_PUBLICAR = `https://wa.me/5521938182339?text=${encodeURIComponent("Olá! Quero publicar o meu módulo e vender o meu suporte no meu-bot.")}`;
export const ROTULO_WHATSAPP = "Falar no WhatsApp";
export interface PassoDaFaixa { rotulo: string; acao: AcaoDoPasso; selo: string | null }
export const PASSOS_DA_FAIXA: readonly PassoDaFaixa[] = [
  { rotulo: "Crie o módulo", acao: "guia", selo: null },
  { rotulo: "Importe pelo link", acao: "importar", selo: null },
  { rotulo: "Publique e venda o seu suporte", acao: "whatsapp", selo: null },
];

/** Os três vistos acima do campo do link, em "Meus módulos". */
export const VISTOS_DE_IMPORTAR: readonly string[] = ["Você vê o que vem antes de instalar", "O commit visto fica fixado", "Não custa nada"];

/**
 * A linha de origem que o main monta ("Módulos de dono/nome · commit abc1234 · atualizado há 5 min", `linhaOrigem` em
 * modulos-fonte-core.ts) em pedaços, para a página pôr o repositório num selo e o commit em letra de código. Juntos, os
 * pedaços dão a linha inteira: o que não for reconhecido continua como texto.
 */
export interface PedacoDaOrigem { tipo: "texto" | "repositorio" | "commit"; texto: string }
export function pedacosDaOrigem(linha: string, repositorio: string): PedacoDaOrigem[] {
  const out: PedacoDaOrigem[] = [];
  const texto = (t: string): void => {
    const m = /^(.*?\bcommit )([0-9a-f]{7,40})(?![0-9a-z])(.*)$/s.exec(t);
    const pedacos: PedacoDaOrigem[] = m === null ? [{ tipo: "texto", texto: t }] : [{ tipo: "texto", texto: m[1] ?? "" }, { tipo: "commit", texto: m[2] ?? "" }, { tipo: "texto", texto: m[3] ?? "" }];
    out.push(...pedacos.filter((p) => p.texto !== ""));
  };
  const i = repositorio === "" ? -1 : linha.indexOf(repositorio);
  if (i < 0) { texto(linha); return out; }
  if (i > 0) out.push({ tipo: "texto", texto: linha.slice(0, i) });
  out.push({ tipo: "repositorio", texto: repositorio });
  texto(linha.slice(i + repositorio.length));
  return out;
}

/** O modulos.json mínimo que o guia mostra: o teste confere que o `parseManifesto` do app o aceita como um módulo só. */
export const MANIFESTO_DE_EXEMPLO = {
  produto: "meu-bot-meu-modulo",
  modulos: [{ id: "meu-modulo", rotulo: "Meu módulo", descricao: "O que ele faz, em uma frase.", versao: "0.1.0", testar: "testar.sh" }],
} as const;

export interface PassoDoGuia {
  titulo: string;
  selo: string | null;
  /** Parágrafos antes da lista. */
  texto: readonly string[];
  /** Itens: o nome em destaque (um arquivo, ou vazio) e a explicação. */
  itens: readonly { nome: string; texto: string }[];
  /** Um bloco de código depois da lista (o modulos.json de exemplo). */
  codigo: string | null;
  /** Uma nota apagada no fim do passo. */
  nota: string | null;
}
export const GUIA_DE_CRIAR: { titulo: string; resumo: string; passos: readonly PassoDoGuia[] } = {
  titulo: ROTULO_DO_GUIA,
  resumo: "Um módulo é um repositório do GitHub com uma ficha e os scripts que ligam e desligam o que ele faz na máquina. Ele entra no meu-bot pelo link, sem passar por ninguém.",
  passos: [
    {
      titulo: "Crie o módulo",
      selo: null,
      texto: ["Crie um repositório com a ficha na raiz e uma pasta com o nome do módulo. A pasta se basta: numa máquina remota o app copia só ela."],
      itens: [
        { nome: "modulos.json", texto: "a ficha: o nome, a versão, a descrição e o que a página mostra (o que dá para pedir, o guia, os primeiros passos). O repositório de um módulo traz um módulo só." },
        { nome: "instalar.sh", texto: "roda na máquina quando a pessoa liga o módulo, e de novo a cada versão nova. Precisa poder rodar mais de uma vez." },
        { nome: "desinstalar.sh", texto: "roda quando a pessoa desliga. Tira o que o instalador pôs, sem apagar os dados de quem usa." },
        { nome: "testar.sh", texto: "opcional: é o botão \"Testar conexão\". Termina dizendo teste=ok, ou teste=erro e o motivo." },
      ],
      codigo: JSON.stringify(MANIFESTO_DE_EXEMPLO, null, 2),
      nota: "Os scripts rodam em sh, no macOS e no Linux. Chave e senha nunca vão no repositório: declare em \"credenciais\" na ficha, a pessoa preenche no app e o valor fica só na máquina dela.",
    },
    {
      titulo: "Importe pelo link",
      selo: null,
      texto: ["Em \"Meus módulos\", cole o link do repositório. Vale o seu, o de outra pessoa ou um fork que você mudou."],
      itens: [
        { nome: "", texto: "O app baixa o repositório neste computador e mostra a prévia: nome, versão, requisitos, arquivos e commit." },
        { nome: "", texto: "Nada é instalado antes do seu clique em \"Instalar\"." },
        { nome: "", texto: "O commit que você viu fica fixado: o módulo só muda quando você pedir \"Atualizar\" e conferir a prévia de novo." },
        { nome: "", texto: "Um fork com o mesmo identificador substitui o original, depois da sua confirmação." },
      ],
      codigo: null,
      nota: "Importar pelo link não custa nada.",
    },
    {
      titulo: "Compartilhe",
      selo: null,
      texto: ["Mande o link do repositório para quem quiser usar: a pessoa cola em \"Meus módulos\" e vê a mesma prévia. Quem quiser mudar faz um fork e importa o fork."],
      itens: [],
      codigo: null,
      nota: null,
    },
    {
      titulo: "Publique e venda o seu suporte",
      selo: null,
      texto: ["O Marketplace ainda não recebe módulos sozinho: chame no WhatsApp e combine a publicação do seu. Enquanto isso, ele circula pelo link."],
      itens: [],
      codigo: null,
      nota: null,
    },
  ],
};
