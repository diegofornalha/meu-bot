/**
 * "Acesso pela web": como as duas pontas chegam à sala do computador (remoto/sala.ts).
 * - `POST /conta/remoto/passe` (Bearer): um passe de uso único, de 60 s, para um computador da própria conta. O papel
 *   "computador" só sai para a sessão daquele próprio computador.
 * - `GET /conta/remoto/computadores` (Bearer): a lista da página do celular.
 * - `POST /conta/remoto/registro` (Bearer do computador): o que vai para a auditoria.
 * - `GET /remoto/ws`: abre o WebSocket com o passe no subprotocolo (o navegador não manda cabeçalho no WebSocket).
 */
import type { Env } from "../tipos.js";
import { auditar, contarLimite, devicesDaConta } from "../db.js";
import { json, lerJson, type Autenticado } from "../http.js";
import { assinarJwt, janelaMinuto, uuid, verificarJwt } from "../sessao-core.js";
import { acessoLiberado, appsNaSala, contaPodeUsar, salaDe } from "../remoto/acesso.js";
import { claimsDoPasse, lerPasse, passeDoCabecalho, validaAcontecido, validaPedidoPasse } from "../remoto/remoto-core.js";
import { CABECALHO_PASSE } from "../remoto/sala.js";

const PASSES_POR_MIN = 30;

export async function postPasse(auth: Autenticado, env: Env, req: Request): Promise<Response> {
  if (env.REMOTO === undefined) return json({ erro: "o acesso pela web está desligado neste ambiente" }, 503);
  if (await contarLimite(env.DB, `remoto:${auth.conta.id}`, janelaMinuto()) > PASSES_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const p = validaPedidoPasse(await lerJson(req));
  if ("erro" in p) return json({ erro: p.erro }, 400);
  if (p.papel === "computador" && auth.claims.dev !== p.device) return json({ erro: "esta sessão não é deste computador" }, 403);
  // Uma resposta só para "não existe", "de outra conta" e "sem o adicional": quem pergunta não descobre qual.
  if (!(await acessoLiberado(env, auth.conta.id, p.device))) return json({ erro: "o acesso pela web não está liberado para este computador" }, 403);
  const passe = await assinarJwt(claimsDoPasse({ ...p, conta: auth.conta.id, jti: uuid() }, Math.floor(Date.now() / 1000)), env.SESSAO_HMAC_KEY);
  return json({ passe });
}

/**
 * `GET /conta/remoto/computadores`: os computadores da conta em que o acesso já foi ligado, com o estado de cada app.
 * Sem o adicional, `liberado: false` e nenhum nome.
 */
export async function getComputadores(auth: Autenticado, env: Env): Promise<Response> {
  if (env.REMOTO === undefined) return json({ erro: "o acesso pela web está desligado neste ambiente" }, 503);
  if (await contarLimite(env.DB, `remoto-lista:${auth.conta.id}`, janelaMinuto()) > PASSES_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  if (!(await contaPodeUsar(env, auth.conta))) return json({ liberado: false, computadores: [] });
  const devices = (await devicesDaConta(env.DB, auth.conta.id)).filter((d) => d.status !== "pending");
  const lista = await Promise.all(devices.map(async (d) => ({ device: d.id, nome: d.name, apps: await appsNaSala(env, auth.conta.id, d.id) })));
  return json({ liberado: true, computadores: lista.filter((c) => c.apps.length > 0) });
}

/** `POST /conta/remoto/registro`: o computador conta que ligou, desligou, aprovou ou removeu um navegador (auditoria). */
export async function postRegistro(auth: Autenticado, env: Env, req: Request): Promise<Response> {
  const p = validaAcontecido(await lerJson(req));
  if ("erro" in p) return json({ erro: p.erro }, 400);
  if (auth.claims.dev !== p.device) return json({ erro: "esta sessão não é deste computador" }, 403);
  if (await contarLimite(env.DB, `remoto-registro:${auth.conta.id}`, janelaMinuto()) > PASSES_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  await auditar(env.DB, auth.conta.email, `acesso-web.${p.acao}`, auth.conta.id, `${p.device} · ${p.app}${p.navegador === null ? "" : ` · ${p.navegador}`}`);
  return json({ ok: true });
}

export async function getRemotoWs(req: Request, env: Env): Promise<Response> {
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") return json({ erro: "use WebSocket" }, 426);
  const jwt = passeDoCabecalho(req.headers.get("sec-websocket-protocol"));
  const p = jwt === null ? null : lerPasse(await verificarJwt(jwt, env.SESSAO_HMAC_KEY));
  if (p === null) return json({ erro: "passe inválido ou vencido" }, 401);
  // O CORS não vale para WebSocket: a origem do navegador é conferida aqui. O app não manda origem de site.
  if (p.papel === "navegador" && req.headers.get("origin") !== env.CONSOLE_ORIGIN) return json({ erro: "origem não permitida" }, 403);
  const sala = salaDe(env, p.conta, p.device);
  if (sala === null) return json({ erro: "o acesso pela web está desligado neste ambiente" }, 503);
  return sala.fetch(new Request("https://sala/ws", { headers: { upgrade: "websocket", [CABECALHO_PASSE]: JSON.stringify(p) } }));
}
