/**
 * "Abrir em" (molde do Conductor): a pasta do Este computador aberta no Finder, no Terminal ou num editor instalado,
 * direto do cartão da conversa. Aqui fica o que o main e a janela combinam; a tabela de apps e os comandos são do
 * main (src/main/app/abrir-em-core.ts). Puro. Testado em scripts/tests/abrir-em.test.mjs.
 */

export type TipoDeAppDeAbrir = "arquivos" | "terminal" | "editor";
export interface AppDeAbrirView { id: string; rotulo: string; tipo: TipoDeAppDeAbrir }
/** O que o cartão recebe: a pasta (para "Copiar caminho" e a dica), o jeito curto de mostrá-la ("…/site") e os apps que existem aqui. */
export interface AbrirEmEstado { pasta: string; curto: string; apps: AppDeAbrirView[] }

/** Onde a janela lembra o último app usado (o clique no botão abre nele). */
export const CHAVE_ULTIMO_APP = "abrirEmUltimo";

/** O app do botão: o último que a pessoa usou, se ainda existe; senão o primeiro da lista (o gerenciador de arquivos). */
export function appPadrao(apps: readonly AppDeAbrirView[], ultimo: string | null): AppDeAbrirView | null {
  return apps.find((a) => a.id === ultimo) ?? apps[0] ?? null;
}

/** "Abrir no Finder", "Abrir no Terminal", "Abrir no VS Code". */
export const rotuloDeAbrir = (app: AppDeAbrirView): string => `Abrir no ${app.rotulo}`;

/** A tecla de 1 a 9 que escolhe um item da lista aberta; null = não é uma delas ou não há item nesse número. */
export function appDaTecla(apps: readonly AppDeAbrirView[], tecla: string): AppDeAbrirView | null {
  if (!/^[1-9]$/.test(tecla)) return null;
  return apps[Number(tecla) - 1] ?? null;
}
