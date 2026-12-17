/**
 * O modelo do Claude que a pessoa escolhe no botão embaixo do balão (Fable, Opus, Sonnet, Haiku). A escolha é por
 * máquina, vai em cada turno no cabeçalho `X-Meu-Bot-Claude-Model`, e o backend dela (backend-colima/modelo-claude.js)
 * é quem resolve o nome do modelo e desce um degrau quando o escolhido bate o limite de uso. Aqui fica o que o app
 * precisa: ler o que o /status conta e montar o botão e o menu. Puro (main e renderer usam), com teste.
 */

export type ModeloClaude = "fable" | "opus" | "sonnet" | "haiku";
/** Do mais capaz para o mais leve: é a ordem do menu e a da descida no limite. */
export const ESCADA_CLAUDE: readonly ModeloClaude[] = ["fable", "opus", "sonnet", "haiku"];
export const ehModeloClaude = (v: unknown): v is ModeloClaude => typeof v === "string" && (ESCADA_CLAUDE as readonly string[]).includes(v);
/** O cabeçalho do turno e do /status que leva a escolha à máquina. */
export const CABECALHO_MODELO_CLAUDE = "X-Meu-Bot-Claude-Model";

const NOME: Readonly<Record<ModeloClaude, string>> = { fable: "Fable", opus: "Opus", sonnet: "Sonnet", haiku: "Haiku" };

/** O que o /status da máquina conta sobre os modelos do Claude (campo `modelos`; backend antigo não manda). */
export interface ModelosClaudeDaMaquina {
  /** Um item por degrau, com o nome do modelo que ele usa nesta máquina ("Fable 5.2"). */
  lista: { chave: ModeloClaude; rotulo: string }[];
  /** O degrau do modelo fixado na conta da máquina; null = ela não fixa, ou é um modelo fora da escada. */
  padrao: ModeloClaude | null;
  /** O degrau que responderia agora ("padrao" = o da conta, fora da escada); difere da escolha quando há limite. */
  emUso: ModeloClaude | "padrao";
  /** Degraus desta conta que estão no limite de uso agora. */
  limitados: ModeloClaude[];
}

/** Lê o campo `modelos` do /status; null = o backend não tem o seletor (o botão não aparece). */
export function lerModelosClaude(raw: unknown): ModelosClaudeDaMaquina | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r["lista"])) return null;
  const lista: ModelosClaudeDaMaquina["lista"] = [];
  for (const item of r["lista"] as unknown[]) {
    const i = (item !== null && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const chave = i["chave"];
    if (!ehModeloClaude(chave) || lista.some((x) => x.chave === chave)) continue;
    const rotulo = typeof i["rotulo"] === "string" ? i["rotulo"].trim().slice(0, 40) : "";
    lista.push({ chave, rotulo: rotulo !== "" ? rotulo : NOME[chave] });
  }
  if (lista.length === 0) return null;
  const emUso = r["emUso"];
  return {
    lista,
    padrao: ehModeloClaude(r["padrao"]) ? r["padrao"] : null,
    emUso: ehModeloClaude(emUso) ? emUso : "padrao",
    limitados: Array.isArray(r["limitados"]) ? (r["limitados"] as unknown[]).filter(ehModeloClaude) : [],
  };
}

/** Uma linha sobre cada degrau, para quem não conhece os nomes. */
const PARA_QUE: Readonly<Record<ModeloClaude, string>> = {
  fable: "o mais capaz; gasta o limite mais depressa",
  opus: "muito capaz, para trabalho difícil",
  sonnet: "equilíbrio entre rapidez e capacidade",
  haiku: "o mais rápido e o que menos gasta o limite",
};

/** Um item do menu. `chave` null = "Padrão da conta" (só aparece quando a conta da máquina não fixa um degrau). */
export interface ItemDoMenuClaude { chave: ModeloClaude | null; rotulo: string; desc: string; atual: boolean; limitado: boolean }

/** O degrau que vale sem limite nenhum: a escolha da pessoa, ou o da conta. null = o padrão da conta, fora da escada. */
export const degrauPedido = (m: ModelosClaudeDaMaquina, escolha: ModeloClaude | null): ModeloClaude | null => escolha ?? m.padrao;

/** O menu do botão: os degraus na ordem da escada, com o da conta marcado e os que estão no limite. */
export function menuDeModelosClaude(m: ModelosClaudeDaMaquina, escolha: ModeloClaude | null): ItemDoMenuClaude[] {
  const pedido = degrauPedido(m, escolha);
  const itens: ItemDoMenuClaude[] = m.lista.map((d) => {
    const limitado = m.limitados.includes(d.chave);
    const notas = [PARA_QUE[d.chave], ...(d.chave === m.padrao ? ["padrão desta máquina"] : []), ...(limitado ? ["no limite de uso agora"] : [])];
    return { chave: d.chave, rotulo: d.rotulo, desc: notas.join(" · "), atual: d.chave === pedido, limitado };
  });
  // Conta sem degrau fixo: precisa haver um jeito de voltar a "não escolher".
  if (m.padrao === null) itens.unshift({ chave: null, rotulo: "Padrão da conta", desc: "o modelo que o Claude Code desta máquina já usa", atual: pedido === null, limitado: false });
  return itens;
}

/**
 * O que gravar quando a pessoa clica num item: o degrau, ou null ("sem escolha") quando ele é o da própria conta.
 * Sem escolha, o turno vai sem `--model` e vale o modelo da conta como ela o configurou.
 */
export const escolhaAoClicar = (m: ModelosClaudeDaMaquina, chave: ModeloClaude | null): ModeloClaude | null => (chave === null || chave === m.padrao ? null : chave);

/** O botão: a inicial do modelo que responde agora, o texto do title e se o limite tirou o turno do degrau pedido. */
export interface BotaoDoModeloClaude { letra: string; titulo: string; noLimite: boolean }
export function botaoDoModeloClaude(m: ModelosClaudeDaMaquina, escolha: ModeloClaude | null): BotaoDoModeloClaude {
  const nomeDe = (chave: ModeloClaude | "padrao" | null): string => (chave === null || chave === "padrao" ? "o padrão da conta" : m.lista.find((d) => d.chave === chave)?.rotulo ?? NOME[chave]);
  const pedido = degrauPedido(m, escolha);
  const emUso = m.emUso;
  const noLimite = emUso !== (pedido ?? "padrao");
  const letra = emUso === "padrao" ? "C" : NOME[emUso].charAt(0);
  const titulo = noLimite
    ? `Modelo do Claude: ${nomeDe(pedido)} no limite de uso; respondendo com ${nomeDe(emUso)}`
    : `Modelo do Claude nesta máquina: ${nomeDe(emUso)}`;
  return { letra, titulo, noLimite };
}
