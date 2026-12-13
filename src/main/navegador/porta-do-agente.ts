/**
 * A porta dos serviços do agente no Windows, a parte com efeito: escutar em 127.0.0.1 e levar a senha da sessão à
 * máquina (e tirá-la de lá). A regra de quem entra está em porta-do-agente-core.ts.
 */
import type http from "node:http";
import type { AddressInfo } from "node:net";
import { log } from "../maquina/tunnel";
import { runSsh } from "../whatsapp/whatsapp-ssh";
import { apagarSenhaSh, gravarSenhaSh, type ServicoDoAgente } from "./porta-do-agente-core";

/** Este computador tem socket Unix para o `ssh -R`? No Windows não: o serviço escuta numa porta local, com senha. */
export const servicoPorPorta = (plataforma: NodeJS.Platform = process.platform): boolean => plataforma === "win32";

/** Sobe o servidor numa porta livre de 127.0.0.1 (nunca em outra interface) e devolve a porta. */
export async function escutarEmPortaLocal(server: http.Server): Promise<number> {
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", () => { server.off("error", reject); resolve(); }); });
  return (server.address() as AddressInfo).port;
}

/** Grava a senha na máquina, para a porta remota do túnel. O script vai pelo stdin do SSH: a senha não aparece em linha de comando. */
export async function entregarSenha(host: string, servico: ServicoDoAgente, porta: number, senha: string): Promise<boolean> {
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    const r = await runSsh(host, gravarSenhaSh(servico, porta, senha), 15_000);
    if (r.code === 0 && r.stdout.includes("gravada=1")) return true;
    log(`[${servico} ${host}] a senha da sessão não foi gravada na máquina (tentativa ${tentativa}, código ${r.code ?? "tempo esgotado"})`);
    await new Promise((ok) => setTimeout(ok, 1000 * tentativa));
  }
  return false;
}
export async function recolherSenha(host: string, servico: ServicoDoAgente, porta: number): Promise<void> {
  await runSsh(host, apagarSenhaSh(servico, porta), 15_000).catch(() => undefined);
}
