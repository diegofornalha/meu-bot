/**
 * Variante: admin (só o super admin). Histórico de recursos da máquina: o resumo que o medidor de root calcula
 * (medidor-core.ts) e o gargalo que sai dele. Só leitura: uma viagem SSH, nada muda na máquina.
 */
import type { MedidorVisao } from "../../shared/ipc";
import { runSsh } from "../whatsapp/whatsapp";
import { gargaloDe, lerResumo, medidorResumoSh } from "./medidor-core";
import { isSuperAdmin } from "./support-admin";
import { motivoSsh } from "./usuarios-core";

const PRAZO_MS = 60_000;

/**
 * O histórico dos últimos dias e o gargalo. null para quem não é o super admin: a trava é aqui, no processo principal,
 * e a tela só esconde o que já não recebe. O comando nem chega a rodar na máquina.
 */
export async function medidorDaMaquina(host: string): Promise<MedidorVisao | null> {
  if (!isSuperAdmin()) return null;
  const r = await runSsh(host, `${medidorResumoSh()}\n`, PRAZO_MS);
  if (r.code !== 0) throw new Error(`não consegui ler o histórico de recursos: ${motivoSsh(r, PRAZO_MS)}`);
  if (/^NAOROOT$/m.test(r.stdout)) throw new Error("o admin não entra como root nesta máquina: só o root lê o histórico de recursos");
  const resumo = lerResumo(r.stdout);
  if (resumo === null) throw new Error(/^ERRO=(.+)$/m.exec(r.stdout)?.[1] ?? "a máquina devolveu um histórico que não entendi");
  return { resumo, gargalo: gargaloDe(resumo) };
}
