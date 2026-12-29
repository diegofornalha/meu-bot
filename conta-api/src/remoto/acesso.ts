/** Quem pode usar o "Acesso pela web" agora, lido no banco: a rota do passe e a sala conferem pela mesma função. */
import type { Env } from "../tipos.js";
import { contaPorId, devicePor, devicesDaConta, licencaDaConta, papelAdmin } from "../db.js";
import { agoraIso } from "../sessao-core.js";
import { catalogoAddons } from "../rotas/pagamentos.js";
import { podeUsar } from "./remoto-core.js";

/** A conta existe, o computador é dela e está liberado, e o adicional está em dia (ou é super admin). */
export async function acessoLiberado(env: Env, contaId: string, deviceId: string, agoraMs = Date.now()): Promise<boolean> {
  const conta = await contaPorId(env.DB, contaId);
  if (conta === null || conta.apagada_em !== null) return false;
  const [device, papel] = await Promise.all([devicePor(env.DB, contaId, deviceId, null), papelAdmin(env.DB, conta.email, env.ADMIN_BOOTSTRAP_EMAIL)]);
  if (device === null || device.status === "pending") return false;
  return papel === "super" || podeUsar(await licencaDaConta(env.DB, conta, papel, catalogoAddons(env), agoraIso(agoraMs)), false, agoraMs);
}

export const salaDe = (env: Env, contaId: string, deviceId: string): DurableObjectStub | null =>
  env.REMOTO === undefined ? null : env.REMOTO.get(env.REMOTO.idFromName(`${contaId}:${deviceId}`));

/** Derruba na hora as conexões de um computador que saiu da conta. Falhar aqui não desfaz a remoção: a sala confere sozinha. */
export async function encerrarSala(env: Env, contaId: string, deviceId: string): Promise<void> {
  try { await salaDe(env, contaId, deviceId)?.fetch("https://sala/encerrar"); } catch (e) { console.log(`[remoto] encerrar: ${e instanceof Error ? e.message : String(e)}`); }
}
/** Todos os computadores da conta (chamar antes de apagá-la). */
export async function encerrarSalasDaConta(env: Env, contaId: string): Promise<void> {
  if (env.REMOTO === undefined) return;
  await Promise.all((await devicesDaConta(env.DB, contaId)).map((d) => encerrarSala(env, contaId, d.id)));
}
