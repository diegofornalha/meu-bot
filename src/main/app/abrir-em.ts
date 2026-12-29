/**
 * "Abrir em": pergunta ao disco quais apps existem e abre a pasta do Este computador num deles. A regra (tabela,
 * validação e comando) é de abrir-em-core.ts; aqui só o que toca o sistema.
 */
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { shell } from "electron";
import type { AbrirEmEstado } from "../../shared/abrir-em";
import { appsInstalados, comoAbrir, ehIdDeApp, estadoDeAbrir, pastaAbrivel } from "./abrir-em-core";

const existe = (caminho: string): boolean => { try { return fs.existsSync(caminho); } catch { return false; } };
const ehPasta = (caminho: string): boolean => { try { return fs.statSync(caminho).isDirectory(); } catch { return false; } };

export const abrirEmEstado = (pasta: string | null): AbrirEmEstado | null => estadoDeAbrir(pasta, process.platform, os.homedir(), existe, ehPasta);

const rodar = (cmd: string, args: string[]): Promise<void> => new Promise((ok, erro) => { execFile(cmd, args, { timeout: 15_000, windowsHide: true }, (e) => { if (e === null) ok(); else erro(e); }); });

/** Abre `pasta` no app `id`. Recusa id fora da tabela, app que não existe aqui e pasta que sumiu. */
export async function abrirEm(id: unknown, pasta: string | null): Promise<void> {
  if (!pastaAbrivel(pasta, process.platform) || !ehPasta(pasta)) throw new Error("a pasta do Este computador não existe mais: escolha outra");
  const achado = ehIdDeApp(id) ? appsInstalados(process.platform, os.homedir(), existe).find((a) => a.app.id === id) : undefined;
  if (achado === undefined) throw new Error("esse aplicativo não está instalado neste computador");
  const como = comoAbrir(achado, pasta, process.platform);
  if (como === null) throw new Error(`não sei abrir pastas no ${achado.app.rotulo} neste sistema`);
  if (como.como === "pasta") { const falha = await shell.openPath(pasta); if (falha !== "") throw new Error(falha); return; }
  try { await rodar(como.cmd, como.args); }
  catch (e) {
    const reserva = como.reserva;
    if (reserva === undefined) throw new Error(`o ${achado.app.rotulo} não abriu: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
    // A reserva também pode não existir: sem ouvinte, o "error" do spawn viraria exceção solta no processo principal.
    await new Promise<void>((ok, erro) => {
      const filho = spawn(reserva.cmd, reserva.args, { cwd: reserva.cwd, detached: true, stdio: "ignore" });
      filho.once("error", (x) => erro(new Error(`o ${achado.app.rotulo} não abriu: ${x.message.split("\n")[0]}`)));
      filho.once("spawn", () => { filho.unref(); ok(); });
    });
  }
}
