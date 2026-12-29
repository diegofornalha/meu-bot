/**
 * "Abrir em", a parte pura do main: quais apps cada sistema conhece, quais existem neste computador e como cada um
 * abre uma pasta. O pedido da janela traz só o id do app; a pasta é a do Este computador, lida no main (ponte.ts),
 * e o comando nunca passa por shell: o caminho vai como argumento ou como diretório de trabalho.
 * Testado em scripts/tests/abrir-em.test.mjs.
 */
import type { AbrirEmEstado, AppDeAbrirView, TipoDeAppDeAbrir } from "../../shared/abrir-em";

export interface AppDeAbrir {
  id: string;
  rotulo: string;
  tipo: TipoDeAppDeAbrir;
  /** macOS: o nome do .app procurado nas pastas de aplicativos; null = vem com o sistema, existe sempre. */
  bundle: string | null;
}

const DARWIN: readonly AppDeAbrir[] = [
  { id: "finder", rotulo: "Finder", tipo: "arquivos", bundle: null },
  { id: "terminal", rotulo: "Terminal", tipo: "terminal", bundle: null },
  { id: "cursor", rotulo: "Cursor", tipo: "editor", bundle: "Cursor.app" },
  { id: "vscode", rotulo: "VS Code", tipo: "editor", bundle: "Visual Studio Code.app" },
  { id: "zed", rotulo: "Zed", tipo: "editor", bundle: "Zed.app" },
];
const WIN32: readonly AppDeAbrir[] = [
  { id: "explorer", rotulo: "Explorador de Arquivos", tipo: "arquivos", bundle: null },
  { id: "terminal", rotulo: "Terminal", tipo: "terminal", bundle: null },
];

/** Os apps que o sistema conhece, na ordem da lista; sistema sem "abrir em" (Linux) = nenhum. */
export const appsConhecidos = (plataforma: string): readonly AppDeAbrir[] => (plataforma === "darwin" ? DARWIN : plataforma === "win32" ? WIN32 : []);

/** Onde o macOS guarda aplicativos: os do computador e os da pessoa. */
export const pastasDeApps = (home: string): string[] => ["/Applications", `${home}/Applications`];

export interface AppAchado { app: AppDeAbrir; /** macOS: o caminho do .app achado; null = app do sistema. */ caminho: string | null }
/** Dos conhecidos, os que existem aqui. `existe` diz se um caminho existe (o main pergunta ao disco). */
export function appsInstalados(plataforma: string, home: string, existe: (caminho: string) => boolean): AppAchado[] {
  const achados: AppAchado[] = [];
  for (const app of appsConhecidos(plataforma)) {
    if (app.bundle === null) { achados.push({ app, caminho: null }); continue; }
    const caminho = pastasDeApps(home).map((p) => `${p}/${app.bundle}`).find(existe);
    if (caminho !== undefined) achados.push({ app, caminho });
  }
  return achados;
}

/** Id de app como os da tabela; o que vem da janela fora disso nem é procurado. */
export const ehIdDeApp = (id: unknown): id is string => typeof id === "string" && /^[a-z]{2,20}$/.test(id);

/** A pasta tem de ser um caminho absoluto do sistema, sem caractere de controle (ela vira argumento de comando). */
export function pastaAbrivel(pasta: unknown, plataforma: string): pasta is string {
  if (typeof pasta !== "string" || pasta.length === 0 || pasta.length > 1024 || /[\u0000-\u001f]/.test(pasta)) return false;
  return plataforma === "win32" ? /^[A-Za-z]:[\\/]/.test(pasta) : pasta.startsWith("/");
}

/**
 * Como abrir: "pasta" = o próprio sistema abre a pasta (Finder, Explorador); "comando" = um executável com os
 * argumentos já separados, para `execFile` (sem shell). `reserva` é o plano B do Terminal no Windows sem o Windows
 * Terminal: um `cmd` novo com a pasta como diretório de trabalho (o caminho não entra na linha de comando).
 */
export type ComoAbrir = { como: "pasta" } | { como: "comando"; cmd: string; args: string[]; reserva?: { cmd: string; args: string[]; cwd: string } };
export function comoAbrir(achado: AppAchado, pasta: string, plataforma: string): ComoAbrir | null {
  const { app, caminho } = achado;
  if (app.tipo === "arquivos") return { como: "pasta" };
  if (plataforma === "darwin") return { como: "comando", cmd: "/usr/bin/open", args: ["-a", caminho ?? app.rotulo, pasta] };
  if (plataforma === "win32" && app.id === "terminal") return { como: "comando", cmd: "wt.exe", args: ["-d", pasta], reserva: { cmd: "cmd.exe", args: ["/c", "start", "cmd.exe"], cwd: pasta } };
  return null;
}

/** "~/Projetos/site" no lugar de "/Users/ana/Projetos/site": o que cabe na linha do cartão. */
export function caminhoCurto(pasta: string, home: string): string {
  if (home !== "" && (pasta === home || pasta.startsWith(`${home}/`) || pasta.startsWith(`${home}\\`))) return `~${pasta.slice(home.length)}`;
  return pasta;
}

/**
 * O que a linha mostra: caminho de até duas partes inteiro ("~/Projetos"); mais fundo, só o fim ("…/site"), que é o
 * que distingue uma pasta da outra (o começo é sempre a casa da pessoa). O caminho inteiro fica na dica.
 */
export function rotuloDaPasta(curto: string): string {
  const partes = curto.split(/[\\/]/).filter((p) => p !== "");
  return partes.length <= 2 ? curto : `…/${partes[partes.length - 1] ?? ""}`;
}

export const paraAJanela = (a: AppAchado): AppDeAbrirView => ({ id: a.app.id, rotulo: a.app.rotulo, tipo: a.app.tipo });
/** O estado que o cartão recebe; null = sem pasta escolhida, pasta que sumiu ou sistema sem "abrir em". */
export function estadoDeAbrir(pasta: string | null, plataforma: string, home: string, existe: (caminho: string) => boolean, ehPasta: (caminho: string) => boolean): AbrirEmEstado | null {
  if (!pastaAbrivel(pasta, plataforma) || !ehPasta(pasta)) return null;
  const apps = appsInstalados(plataforma, home, existe).map(paraAJanela);
  return apps.length === 0 ? null : { pasta, curto: rotuloDaPasta(caminhoCurto(pasta, home)), apps };
}
