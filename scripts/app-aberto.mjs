// "Esse app está rodando?" pelo pgrep, para quem vai fechar (app-fechar.mjs) ou instalar por cima (fuses.mjs, dist.mjs).
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import { padraoDoBundle, recusaInstalar } from "./app-fechar-core.mjs";

/** Há processo cuja linha de comando casa com o padrão? Sem pgrep (ou com erro dele), "não". */
export const processoAberto = (padrao) => spawnSync("pgrep", ["-f", padrao], { stdio: "ignore" }).status === 0;
/** Os dois lugares onde o fuses.mjs instala: ~/Applications e o "botão" da Área de Trabalho. */
export const destinosDe = (app, home = homedir()) => [path.join(home, "Applications", `${app}.app`), path.join(home, "Desktop", `${app}.app`)];
/** Sai com código 2 e a explicação se algum destino da instalação está aberto. */
export function exigirFechado(app) {
  const recusa = recusaInstalar({ app, bundles: destinosDe(app), aberto: (b) => processoAberto(padraoDoBundle(b)) });
  if (recusa !== null) { console.error(recusa); process.exit(2); }
}
