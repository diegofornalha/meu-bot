/**
 * "Acesso pela web": como as duas pontas chegam à sala do computador (remoto/sala.ts).
 * - `POST /conta/remoto/passe` (Bearer): um passe de uso único, de 60 s, para um computador da própria conta. O papel
 *   "computador" só sai para a sessão daquele próprio computador.
 * - `GET /remoto/ws`: abre o WebSocket com o passe no subprotocolo (o navegador não manda cabeçalho no WebSocket).
 */
import type { Env } from "../tipos.js";
import { contarLimite } from "../db.js";
import { json, lerJson, type Autenticado } from "../http.js";
import { assinarJwt, janelaMinuto, uuid, verificarJwt } from "../sessao-core.js";
import { acessoLiberado, salaDe } from "../remoto/acesso.js";
import { claimsDoPasse, lerPasse, passeDoCabecalho, validaPedidoPasse } from "../remoto/remoto-core.js";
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
