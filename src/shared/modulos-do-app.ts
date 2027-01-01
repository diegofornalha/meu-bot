/**
 * Módulos do app que se instalam (decisão do dono em 29 dez 2026: "ao invés de ligar deveria ser instalar", "eles devem
 * aparecer em Meus módulos para atualizar ou remover"). O código de cada um continua no app, como no Tema pelo chat
 * (shared/tema.ts): o que a pessoa instala é um módulo de repositório sem página nem serviço, que só diz em que máquina
 * o recurso vale. O cartão da página Módulos começa em "Instalar" (a prévia de Meus módulos); instalado, o módulo
 * aparece em Meus módulos, com Atualizar e Remover, e só então o cartão mostra o botão do recurso. Sem o módulo ligado
 * na máquina da janela, o recurso não existe nela.
 *
 * Puro (main e janela usam), sem DOM nem Electron, com teste (scripts/tests/modulos-do-app.test.mjs).
 */

import { type ListaDaMaquina, moduloLigadoNaListagem } from "./modulos-listagem.js";

/** O jogo da tela sem abas (renderer/modulos/modulos-cobrinha.ts). Grátis: o cartão fica em "Módulos gratuitos". */
export const MODULO_COBRINHA = "cobrinha";
export const REPO_COBRINHA = "https://github.com/meu-bot-modulos/meu-bot-cobrinha";
/**
 * A página Inspector (shared/inspector-modulo.ts). Não tem cartão: entra só pelo link, em Meus módulos, e só vale para
 * quem tem o Controle externo (MCP).
 */
export const MODULO_INSPECTOR = "inspector";
export const REPO_INSPECTOR = "https://github.com/meu-bot-modulos/meu-bot-inspector";
/** O adicional Acesso pela web (shared/acesso-web.ts): o cartão dele, no bloco Adicionais, instala este módulo. */
export const MODULO_ACESSO_WEB = "acesso-web";
export const REPO_ACESSO_WEB = "https://github.com/meu-bot-modulos/meu-bot-acesso-web";
/**
 * O adicional Controle externo (MCP) (shared/controle-externo.ts): o cartão dele, no bloco Adicionais, instala este
 * módulo. O servidor é do app inteiro: com o módulo ligado em alguma máquina deste app dá para ligar o controle, e
 * quando ele sai da última o controle desliga.
 */
export const MODULO_CONTROLE_EXTERNO = "controle-externo";
export const REPO_CONTROLE_EXTERNO = "https://github.com/meu-bot-modulos/meu-bot-controle-externo";
/**
 * O adicional Mais contas do Claude (shared/contas-claude-adicional.ts): o cartão dele, no bloco Adicionais, instala
 * este módulo. Vale por máquina: as contas a mais só entram no rodízio da máquina em que ele está ligado.
 */
export const MODULO_CONTAS_CLAUDE = "contas-claude";
export const REPO_CONTAS_CLAUDE = "https://github.com/meu-bot-modulos/meu-bot-contas-claude";

export interface ModuloDoApp {
  /** O `id` do módulo no `modulos.json` do repositório dele (a pasta em ~/.local/share/meu-bot/modulos/). */
  modulo: string;
  /** O repositório que o "Instalar" do cartão importa (o Inspector não tem cartão: é o link que a pessoa cola). */
  repo: string;
}
export const MODULOS_DO_APP: readonly ModuloDoApp[] = [
  { modulo: MODULO_COBRINHA, repo: REPO_COBRINHA },
  { modulo: MODULO_INSPECTOR, repo: REPO_INSPECTOR },
  { modulo: MODULO_ACESSO_WEB, repo: REPO_ACESSO_WEB },
  { modulo: MODULO_CONTROLE_EXTERNO, repo: REPO_CONTROLE_EXTERNO },
  { modulo: MODULO_CONTAS_CLAUDE, repo: REPO_CONTAS_CLAUDE },
];
export const ehModuloDoApp = (id: unknown): id is string => typeof id === "string" && MODULOS_DO_APP.some((m) => m.modulo === id);

/**
 * Quais módulos do app estão ligados na máquina, pelo que a listagem dela devolveu (um por id da tabela; o importado
 * que este computador não conseguiu mostrar conta pelo que a máquina disse dele, shared/modulos-listagem.ts).
 * null = a máquina não respondeu: fica o que se sabia.
 */
export function modulosDoAppNasListas(listas: readonly ListaDaMaquina[]): Record<string, boolean> | null {
  if (listas.some((l) => l.erroMaquina !== null)) return null;
  const out: Record<string, boolean> = {};
  for (const { modulo } of MODULOS_DO_APP) out[modulo] = moduloLigadoNaListagem(listas, modulo) === true;
  return out;
}

/** As máquinas em que cada módulo do app está ligado, como o app guarda (settings › modulosDoAppHosts). */
export type MaquinasDosModulos = Readonly<Record<string, readonly string[]>>;
/** O módulo está ligado nesta máquina, pela última vez que o app leu os módulos dela? */
export const moduloDoAppNaMaquina = (mapa: MaquinasDosModulos | null | undefined, modulo: string, host: string): boolean => mapa?.[modulo]?.includes(host) === true;
/** O módulo está ligado em alguma máquina que este app conhece? É o que vale onde não há janela (o processo principal). */
export const moduloDoAppEmAlguma = (mapa: MaquinasDosModulos | null | undefined, modulo: string): boolean => (mapa?.[modulo]?.length ?? 0) > 0;

/** O mapa com a máquina posta ou tirada da lista do módulo; o mesmo objeto quando nada muda (quem anota só avisa se mudou). */
export function comMaquina(mapa: MaquinasDosModulos, modulo: string, host: string, ligado: boolean): MaquinasDosModulos {
  const antes = mapa[modulo] ?? [];
  if (!ehModuloDoApp(modulo) || antes.includes(host) === ligado) return mapa;
  const depois = ligado ? [...antes, host] : antes.filter((h) => h !== host);
  const novo: Record<string, readonly string[]> = {};
  for (const [k, v] of Object.entries(mapa)) if (k !== modulo) novo[k] = v;
  if (depois.length > 0) novo[modulo] = depois;
  return novo;
}

/** Só os módulos da tabela, cada um com as máquinas válidas, sem repetir; o que sobra vazio sai. */
export function normalizarMaquinasDosModulos(v: unknown, hostValido: (h: string) => boolean): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (typeof v !== "object" || v === null || Array.isArray(v)) return out;
  for (const { modulo } of MODULOS_DO_APP) {
    const lista = (v as Record<string, unknown>)[modulo];
    const hosts = Array.isArray(lista) ? [...new Set(lista.filter((h): h is string => typeof h === "string" && hostValido(h)))] : [];
    if (hosts.length > 0) out[modulo] = hosts;
  }
  return out;
}
