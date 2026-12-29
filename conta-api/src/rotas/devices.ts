/**
 * Os devices da conta (Macs com o app), pedidos pela própria pessoa no console:
 * - `DELETE /conta/devices/:id`: tira um Mac da conta. A linha sai e as sessões dele são revogadas na mesma transação
 *   (`removerDevice`): o app daquele Mac precisa entrar de novo. A vaga abre na hora, e o Mac pendente que pediu
 *   primeiro entra sozinho se couber no limite em vigor. É o mesmo efeito do "Remover" do admin, sem depender dele.
 * - `POST /conta/devices/:id/diagnostico`: o app daquele computador conta como está (versão, sistema, o preparo do
 *   "Este Windows", últimos erros). Guarda só o último de cada app e marca o device como visto agora. É o que o admin
 *   lê quando não alcança o computador por SSH. Conta com os dados de uso desligados: 204, nada é gravado.
 * - `POST /conta/devices/:id/suporte-remoto`: a pessoa ligou "Permitir suporte" no app daquele computador; o app conta
 *   por onde o suporte chega ao controle dele (máquina, porta e um token só desta sessão, 2 h no máximo). Vale com os
 *   dados de uso desligados: é um pedido explícito da pessoa. `DELETE` (com `?app=`) desliga.
 */
import { encerrarSala } from "../remoto/acesso.js";
import type { Env } from "../tipos.js";
import { apagarSuporteRemoto, auditar, contarLimite, devicePor, gravarDiagnostico, gravarSuporteRemoto, limiteDeDevicesComExtras, papelAdmin, promoverDevicesPendentes, removerDevice } from "../db.js";
import { validaDiagnostico } from "../diagnostico-core.js";
import { validaSuporte } from "../suporte-remoto-core.js";
import { DEVICE_ID_RE, janelaMinuto } from "../sessao-core.js";
import { limiteDoPapel } from "../pagamento-core.js";
import { json, lerJson, type Autenticado } from "../http.js";

const LIMITE_POR_MIN = 10;

export async function deleteDeviceDaConta(auth: Autenticado, env: Env, deviceId: string): Promise<Response> {
  if (!DEVICE_ID_RE.test(deviceId)) return json({ erro: "id do device fora do formato" }, 400);
  if (await contarLimite(env.DB, `device:${auth.conta.id}`, janelaMinuto()) > LIMITE_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  if (!(await removerDevice(env.DB, auth.conta.id, deviceId))) return json({ erro: "este Mac não está na sua conta" }, 404);
  await encerrarSala(env, auth.conta.id, deviceId);
  await auditar(env.DB, auth.conta.email, "device.removido", auth.conta.id, `${deviceId} · pela própria pessoa`);
  // A vaga abriu: quem estava na fila entra, do pedido mais antigo para o mais novo.
  const papel = await papelAdmin(env.DB, auth.conta.email, env.ADMIN_BOOTSTRAP_EMAIL);
  const limite = limiteDoPapel((await limiteDeDevicesComExtras(env.DB, auth.conta)).limite, papel);
  const promovidos = Number.isFinite(limite) ? await promoverDevicesPendentes(env.DB, auth.conta.id, limite) : [];
  for (const id of promovidos) await auditar(env.DB, "system", "device.liberado", auth.conta.id, `${id} · vaga aberta pela remoção de ${deviceId}`);
  return json({ ok: true, promovidos: promovidos.length });
}

/** Diagnósticos por conta por minuto: o app manda um ao abrir, um a cada 6 h e um ao fim de cada preparo do "Este Windows". */
const DIAGNOSTICOS_POR_MIN = 6;
export async function postDiagnostico(auth: Autenticado, env: Env, deviceId: string, req: Request): Promise<Response> {
  if (!DEVICE_ID_RE.test(deviceId)) return json({ erro: "id do device fora do formato" }, 400);
  if (await contarLimite(env.DB, `diagnostico:${auth.conta.id}`, janelaMinuto()) > DIAGNOSTICOS_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const d = validaDiagnostico(await lerJson(req));
  if ("erro" in d) return json({ erro: d.erro }, 400);
  // Dados de uso desligados: a conta não guarda nada do computador, nem o diagnóstico.
  if (auth.conta.dados_uso === 0) return new Response(null, { status: 204 });
  const device = await devicePor(env.DB, auth.conta.id, deviceId, null);
  if (device === null) return json({ erro: "este computador não está na sua conta" }, 404);
  if (device.status === "pending") return json({ erro: "este computador ainda não foi liberado" }, 403);
  await gravarDiagnostico(env.DB, device, d);
  return json({ ok: true });
}

/** Ligar e desligar o suporte, por conta por minuto. */
const SUPORTE_POR_MIN = 10;
export async function postSuporteRemoto(auth: Autenticado, env: Env, deviceId: string, req: Request): Promise<Response> {
  if (!DEVICE_ID_RE.test(deviceId)) return json({ erro: "id do device fora do formato" }, 400);
  if (await contarLimite(env.DB, `suporte-remoto:${auth.conta.id}`, janelaMinuto()) > SUPORTE_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const p = validaSuporte(await lerJson(req));
  if ("erro" in p) return json({ erro: p.erro }, 400);
  const device = await devicePor(env.DB, auth.conta.id, deviceId, null);
  if (device === null) return json({ erro: "este computador não está na sua conta" }, 404);
  if (device.status === "pending") return json({ erro: "este computador ainda não foi liberado" }, 403);
  await gravarSuporteRemoto(env.DB, auth.conta.id, deviceId, p);
  await auditar(env.DB, auth.conta.email, "suporte-remoto.ligado", auth.conta.id, `${deviceId} · ${p.app} · até ${p.expiraEm}`);
  return json({ ok: true });
}
export async function deleteSuporteRemoto(auth: Autenticado, env: Env, deviceId: string, url: URL): Promise<Response> {
  if (!DEVICE_ID_RE.test(deviceId)) return json({ erro: "id do device fora do formato" }, 400);
  if (await contarLimite(env.DB, `suporte-remoto:${auth.conta.id}`, janelaMinuto()) > SUPORTE_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const app = url.searchParams.get("app");
  if (app !== null && !/^[a-z0-9][a-z0-9-]{0,39}$/.test(app)) return json({ erro: "app fora do formato" }, 400);
  const n = await apagarSuporteRemoto(env.DB, auth.conta.id, deviceId, app);
  if (n > 0) await auditar(env.DB, auth.conta.email, "suporte-remoto.desligado", auth.conta.id, `${deviceId}${app === null ? "" : ` · ${app}`}`);
  return json({ ok: true, desligados: n });
}
