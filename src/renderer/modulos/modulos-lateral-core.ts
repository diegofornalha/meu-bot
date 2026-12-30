/**
 * "Mostrar na lateral" de cada módulo (parte pura, testável em Node). Na ficha do módulo, ao lado de "Testar conexão",
 * a pessoa escolhe se quer o módulo em Páginas, na lateral: a linha abre a página dele (o Estúdio, por exemplo) ou, se
 * ele não tem página ou não está ligado, a ficha. Módulo ligado entra marcado da primeira vez que o app o vê ligado;
 * quem desmarca fica desmarcado (a lista "decididos" lembra que a pessoa já escolheu).
 *
 * A escolha é por máquina, neste computador (localStorage da janela, chave por host): cada máquina tem os seus módulos.
 * Guarda o id e o nome, para a linha aparecer ao abrir a janela sem esperar a lista de módulos da máquina.
 */
import { regraDoModulo } from "../../shared/adicionais.js";
import { CATEGORIA_DE_AGENTE } from "../../shared/modelos.js";
import { ehModuloDoApp } from "../../shared/modulos-do-app.js";

export interface ModuloNaLateral { id: string; rotulo: string }

/**
 * O módulo ligado ganha linha sozinho em Páginas? Não o que só liga, nesta máquina, um recurso que aparece em outro
 * lugar do app: os módulos do app que se instalam (a cobrinha na tela sem abas, a linha Inspector, o cartão do Acesso
 * pela web) e o módulo de um adicional da tabela (a Fila de mensagens, acima da caixa de escrever). Não têm página, e
 * com a linha do módulo o Inspector ficaria duas vezes em Páginas. "Mostrar na lateral", na ficha, segue valendo para
 * quem quiser a linha (ela abre a ficha).
 */
export const ganhaLinhaSozinho = (id: string): boolean => !ehModuloDoApp(id) && regraDoModulo(id) === null;

/** O mesmo formato de id que o main aceita num manifesto (modulos-core.ts): vira pedaço de id de elemento. */
const ID_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
/** Teto folgado: a lateral não é lugar para dezenas de linhas. */
export const MAX_NA_LATERAL = 20;
const ROTULO_MAX = 60;

export const chaveDaLateral = (host: string): string => `modulos:lateral:${host}`;
/** Os módulos sobre os quais a pessoa (ou o padrão) já decidiu nesta máquina: o padrão não volta a marcar esses. */
export const chaveDosDecididos = (host: string): string => `modulos:lateral-decididos:${host}`;
/** O id da linha da lateral de um módulo; casa com a página dele (`modulo-<id>`) para o realce de "você está aqui". */
export const idDaLinha = (id: string): string => `modulo-${id}-line`;
/** Quantas abas a mais a página de um módulo pode ter abertas de uma vez (ação `aba`); a página não abre abas sem fim. */
export const ABAS_POR_MODULO = 6;
/**
 * O id da página de uma aba que a página do módulo abriu (ação `aba`): `modulo-<id>@<tela>`. O mesmo caminho dá o
 * mesmo id (pedir de novo traz a aba para a frente em vez de abrir outra); o `@` separa a tela do id do módulo, que
 * nunca tem `@` (lib/casca.ts usa isso para realçar a linha do módulo).
 */
export const idDaAba = (id: string, caminho: string): string => `modulo-${id}@${caminho.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "inicio"}`;
/** O nome da aba: o que a página pediu, e de qual página de módulo ela saiu (a página não escolhe o nome inteiro). */
export const tituloDaAba = (titulo: string, rotuloDaPagina: string): string => `${titulo} · ${rotuloDaPagina}`;

const limpo = (x: unknown): ModuloNaLateral | null => {
  if (typeof x !== "object" || x === null) return null;
  const { id, rotulo } = x as { id?: unknown; rotulo?: unknown };
  if (typeof id !== "string" || !ID_RE.test(id)) return null;
  const r = typeof rotulo === "string" ? rotulo.replace(/\s+/g, " ").trim().slice(0, ROTULO_MAX) : "";
  return { id, rotulo: r === "" ? id : r };
};

/** O que está guardado: lista de { id, rotulo }; o que não for isso (ou estiver estragado) fica de fora, sem repetir id. */
export function lerDaLateral(raw: string | null): ModuloNaLateral[] {
  let v: unknown;
  try { v = JSON.parse(raw ?? "[]"); } catch { return []; }
  if (!Array.isArray(v)) return [];
  const out: ModuloNaLateral[] = [];
  for (const x of v) { const m = limpo(x); if (m !== null && !out.some((o) => o.id === m.id)) out.push(m); if (out.length >= MAX_NA_LATERAL) break; }
  return out;
}

export const estaNaLateral = (lista: readonly ModuloNaLateral[], id: string): boolean => lista.some((m) => m.id === id);

/** Marca ou desmarca um módulo; marcado entra no fim (a ordem é a das escolhas). */
export function marcarNaLateral(lista: readonly ModuloNaLateral[], m: { id: string; rotulo: string }, mostrar: boolean): ModuloNaLateral[] {
  const sem = lista.filter((x) => x.id !== m.id);
  if (!mostrar) return sem;
  const novo = limpo(m);
  return novo === null || sem.length >= MAX_NA_LATERAL ? sem : [...sem, novo];
}

/**
 * Acerta os nomes pelo que a máquina disse agora (o manifesto pode ter mudado o rótulo). Módulo que não veio na lista
 * continua na lateral, porque a máquina pode só não ter respondido por aquele produto: a linha abre a página Módulos, e
 * a pessoa a tira no ×. Quem é removido pelo app sai na hora (esquecerModulo).
 */
export function renomearNaLateral(lista: readonly ModuloNaLateral[], vistos: readonly { id: string; rotulo: string }[]): ModuloNaLateral[] {
  return lista.map((m) => { const v = vistos.find((x) => x.id === m.id); return v === undefined ? m : (limpo({ id: m.id, rotulo: v.rotulo }) ?? m); });
}

/**
 * O módulo foi removido da máquina: a linha sai e a escolha também, para o padrão valer de novo se ele for instalado
 * outra vez (ligado, volta para a lateral).
 */
export function esquecerModulo(lista: readonly ModuloNaLateral[], decididos: readonly string[], id: string): { lista: ModuloNaLateral[]; decididos: string[] } {
  return { lista: lista.filter((m) => m.id !== id), decididos: decididos.filter((d) => d !== id) };
}

/** O que a linha faz ao ser clicada: a página do módulo, quando ele tem uma e ela pode abrir; senão a ficha. */
export function destinoDaLinha(m: { pagina: unknown; ligado: boolean } | null, podeAbrir: boolean): "pagina" | "ficha" | "lista" {
  if (m === null) return "lista";
  return m.pagina !== null && m.ligado && podeAbrir ? "pagina" : "ficha";
}

/** Os módulos de agente ligados nesta máquina, como o app os viu por último: o menu de modos os mostra sem esperar a lista. */
export const chaveDosAgentes = (host: string): string => `modulos:agentes:${host}`;
/** O que a regra dos agentes lê de cada lista da página Módulos (ipc/modulos.ts › ModulosLista). */
export interface ListaComAgentes {
  erroMaquina: string | null;
  modulos: readonly { id: string; rotulo: string; categoria: string; estado: { ligado: boolean }; pagina: unknown }[];
  naoMostrados?: readonly { id: string; ligado: boolean }[];
}
/**
 * Os agentes a guardar depois de uma leitura da máquina (`listas`), a partir dos que se guardavam (`antes`): os que
 * ela mostrou ligados agora (com página própria, nas listas que responderam) e, dos que se guardavam e ela não
 * mostrou, os que não dá para dar por desligados. São dois casos: a máquina os tem ligados e este computador não
 * conseguiu mostrá-los (shared/modulos-listagem.ts), ou alguma lista veio sem resposta. A leitura sem resposta não diz
 * nada de módulo nenhum: sem a segunda regra, o agente sem ficha saía do menu de modos na primeira leitura em que a
 * máquina não respondia e não voltava, porque nenhuma leitura seguinte o mostra.
 */
export function agentesDepoisDaListagem(antes: readonly ModuloNaLateral[], listas: readonly ListaComAgentes[]): ModuloNaLateral[] {
  const mostrados = listas.filter((l) => l.erroMaquina === null).flatMap((l) => l.modulos);
  const ligados = mostrados.filter((m) => m.categoria === CATEGORIA_DE_AGENTE && m.estado.ligado && m.pagina !== null).map((m) => ({ id: m.id, rotulo: m.rotulo }));
  const semFicha = listas.flatMap((l) => l.naoMostrados ?? []).filter((m) => m.ligado).map((m) => m.id);
  const semResposta = listas.some((l) => l.erroMaquina !== null);
  return [...ligados, ...antes.filter((a) => !mostrados.some((m) => m.id === a.id) && (semResposta || semFicha.includes(a.id)))];
}

/** Os ids já decididos: lista de ids válidos, sem repetir. */
export function lerDecididos(raw: string | null): string[] {
  let v: unknown;
  try { v = JSON.parse(raw ?? "[]"); } catch { return []; }
  return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && ID_RE.test(x)))].slice(0, 500) : [];
}

/**
 * O padrão: todo módulo ligado que ainda não foi decidido entra na lateral e passa a decidido. O que a pessoa
 * desmarcou já está nos decididos e não volta. `mudou` diz se há o que gravar.
 */
export function incluirLigados(lista: readonly ModuloNaLateral[], decididos: readonly string[], modulos: readonly { id: string; rotulo: string; ligado: boolean }[]): { lista: ModuloNaLateral[]; decididos: string[]; mudou: boolean } {
  let l = [...lista]; const d = new Set(decididos); let mudou = false;
  for (const m of modulos) {
    if (!m.ligado || d.has(m.id) || !ID_RE.test(m.id)) continue;
    d.add(m.id); mudou = true;
    if (!estaNaLateral(l, m.id)) l = marcarNaLateral(l, m, true);
  }
  return { lista: l, decididos: [...d], mudou };
}
