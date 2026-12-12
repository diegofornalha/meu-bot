/**
 * Acesso de uma conta à máquina que um app abre direto (o Claude Code Compartilhado). As regras estão em acesso-core.ts.
 *
 * A pessoa, pelo app (token da conta, com device):
 * - `POST /conta/acesso` `{maquina, chave, app}`: guarda a chave pública deste computador e devolve o estado.
 * - `GET /conta/acesso?maquina=`: o estado; quando `pronto`, com endereço, porta, usuário, chave do host e porta do backend.
 *
 * O provisionador da máquina (serviço root; prova quem é pelo PROVISIONADOR_TOKEN, sem login de conta e sem CORS):
 * - `GET /provisionador/pendentes?maquina=`: o que fazer agora (criar usuário, gravar chaves, suspender, reativar).
 * - `POST /provisionador/acessos/:id`: o que fez.
 * - `POST /provisionador/uso`: quanto cada usuário da máquina gastou das contas do Claude (rotas/uso.ts).
 *
 * O admin: `GET /admin/acessos`, quem pediu, quem tem direito e em que pé está.
 */
import type { ContaLinha, Env } from "../tipos.js";
import { auditar, contarLimite, devicePor, licencaDaConta, papelAdmin } from "../db.js";
import { json, lerJson, type Autenticado } from "../http.js";
import { segredoConfere } from "../lead-core.js";
import { APP_RE, UUID_RE, agoraIso, janelaMinuto, uuid } from "../sessao-core.js";
import { catalogoAddons } from "./pagamentos.js";
import { postUsoDoProvisionador } from "./uso.js";
import { CHAVES_POR_ACESSO, aplicarResultado, chavePublica, estadoGravado, estadoParaOApp, maquinaDeAcesso, tarefaDoAcesso, temDireito, validaResultado, type AcessoBase } from "../acesso-core.js";

const PEDIDOS_POR_MIN = 10, LEITURAS_POR_MIN = 30, PROVISIONADOR_POR_MIN = 120;
/**
 * Quantos acessos o provisionador confere por leitura. Cada um custa umas oito consultas ao D1 (o papel e a licença da
 * conta); com um número fixo, a leitura nunca passa do limite de subrequests do Worker, por maior que seja a máquina.
 * O rodízio começa pelo conferido há mais tempo (pedido novo, nunca conferido, vem antes), e a leitura seguinte, um
 * minuto depois, pega os próximos.
 */
const ACESSOS_POR_LEITURA = 5;

interface AcessoLinha { id: string; conta_id: string; maquina: string; estado: string; usuario: string | null; endereco: string | null; porta: number | null; porta_backend: number | null; chave_host: string | null; sem_direito_desde: string | null; direito: number | null; conferido_em: string | null; motivo: string | null; criado_em: string; atualizado_em: string; pronto_em: string | null; suspenso_em: string | null }
interface ChaveLinha { acesso_id: string; conta_id: string; device_id: string; app: string | null; chave: string; criada_em: string; aplicada_em: string | null }
const base = (a: AcessoLinha): AcessoBase => ({ estado: estadoGravado(a.estado), usuario: a.usuario, endereco: a.endereco, porta: a.porta, portaBackend: a.porta_backend, chaveHost: a.chave_host, semDireitoDesde: a.sem_direito_desde });
const acessoDe = async (env: Env, contaId: string, maquina: string): Promise<AcessoLinha | null> => (await env.DB.prepare("SELECT * FROM acessos WHERE conta_id = ?1 AND maquina = ?2").bind(contaId, maquina).first<AcessoLinha>()) ?? null;
const chavesDe = async (env: Env, acessoId: string): Promise<ChaveLinha[]> => (await env.DB.prepare("SELECT * FROM acessos_chaves WHERE acesso_id = ?1 ORDER BY criada_em").bind(acessoId).all<ChaveLinha>()).results;

/** A conta tem direito ao acesso àquela máquina? (super admin, ou o add-on na licença em vigor; igual nos dois ambientes.) */
async function direitoDe(env: Env, conta: ContaLinha, maquina: string): Promise<boolean> {
  const papel = await papelAdmin(env.DB, conta.email, env.ADMIN_BOOTSTRAP_EMAIL);
  const licenca = await licencaDaConta(env.DB, conta, papel, catalogoAddons(env));
  return temDireito({ canal: env.CANAL, papel, produtos: licenca.produtos, maquina });
}
async function estadoDe(env: Env, auth: Autenticado, maquina: string, device: string): Promise<Response> {
  const [direito, acesso] = await Promise.all([direitoDe(env, auth.conta, maquina), acessoDe(env, auth.conta.id, maquina)]);
  const chave = acesso === null ? null : (await chavesDe(env, acesso.id)).find((c) => c.device_id === device) ?? null;
  return json(estadoParaOApp({ canal: env.CANAL, direito, acesso: acesso === null ? null : base(acesso), chaveDesteDevice: chave === null ? null : { aplicada: chave.aplicada_em !== null } }));
}

export async function getAcesso(auth: Autenticado, env: Env, url: URL): Promise<Response> {
  const device = auth.claims.dev;
  if (device === null) return json({ erro: "o acesso à máquina é pedido pelo app, não pelo console" }, 400);
  const maquina = maquinaDeAcesso(url.searchParams.get("maquina"));
  if (maquina === null) return json({ erro: "máquina desconhecida" }, 400);
  if (await contarLimite(env.DB, `acesso-ler:${auth.conta.id}`, janelaMinuto()) > LEITURAS_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  return estadoDe(env, auth, maquina, device);
}

export async function postAcesso(auth: Autenticado, env: Env, req: Request): Promise<Response> {
  const device = auth.claims.dev;
  if (device === null) return json({ erro: "o acesso à máquina é pedido pelo app, não pelo console" }, 400);
  if (await contarLimite(env.DB, `acesso:${auth.conta.id}`, janelaMinuto()) > PEDIDOS_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const corpo = (await lerJson(req)) as Record<string, unknown> | null;
  const maquina = maquinaDeAcesso(corpo?.maquina), chave = chavePublica(corpo?.chave);
  if (maquina === null) return json({ erro: "máquina desconhecida" }, 400);
  if (chave === null) return json({ erro: "chave pública fora do formato (só ssh-ed25519)" }, 400);
  const app = typeof corpo?.app === "string" && APP_RE.test(corpo.app) ? corpo.app : null;
  const d = await devicePor(env.DB, auth.conta.id, device, null);
  if (d === null) return json({ erro: "este computador não está na sua conta" }, 404);
  if (d.status === "pending") return json({ erro: "este computador ainda não foi liberado" }, 403);
  const agora = agoraIso();
  // O pedido fica guardado mesmo sem direito: é por ele que o admin vê quem tentou entrar, e ele anda sozinho quando o
  // direito chega (a assinatura paga, na produção).
  await env.DB.prepare("INSERT INTO acessos (id, conta_id, maquina, estado, criado_em, atualizado_em) VALUES (?1, ?2, ?3, 'pedido', ?4, ?4) ON CONFLICT(conta_id, maquina) DO NOTHING").bind(uuid(), auth.conta.id, maquina, agora).run();
  const acesso = await acessoDe(env, auth.conta.id, maquina);
  if (acesso === null) return json({ erro: "não consegui guardar o pedido; tente de novo" }, 500);
  const chaves = await chavesDe(env, acesso.id), atual = chaves.find((c) => c.device_id === device) ?? null;
  if (atual === null && chaves.length >= CHAVES_POR_ACESSO) return json({ erro: `esta conta já usa a máquina em ${CHAVES_POR_ACESSO} computadores; tire um deles antes` }, 409);
  if (atual === null || atual.chave !== chave) {
    // Chave nova (ou trocada) deste computador: volta a esperar o provisionador gravar.
    await env.DB.prepare("INSERT INTO acessos_chaves (acesso_id, conta_id, device_id, app, chave, criada_em, aplicada_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL) ON CONFLICT(acesso_id, device_id) DO UPDATE SET app = ?4, chave = ?5, criada_em = ?6, aplicada_em = NULL").bind(acesso.id, auth.conta.id, device, app, chave, agora).run();
    await env.DB.prepare("UPDATE acessos SET atualizado_em = ?2 WHERE id = ?1").bind(acesso.id, agora).run();
    await auditar(env.DB, auth.conta.email, atual === null ? "acesso.pedido" : "acesso.chave-trocada", auth.conta.id, `${maquina} · ${app ?? "-"} · ${device}`, agora);
  }
  return estadoDe(env, auth, maquina, device);
}

/** `rota` = "GET /provisionador/pendentes", "POST /provisionador/acessos/<id>" ou "POST /provisionador/uso"; null quando o caminho não é destas rotas. */
export async function rotaProvisionador(rota: string, req: Request, env: Env, url: URL): Promise<Response | null> {
  const resultado = /^POST \/provisionador\/acessos\/([0-9a-f-]{36})$/.exec(rota);
  const uso = rota === "POST /provisionador/uso";
  if (rota !== "GET /provisionador/pendentes" && resultado === null && !uso) return null;
  if (!env.PROVISIONADOR_TOKEN) return json({ erro: "provisionador desligado neste ambiente (sem PROVISIONADOR_TOKEN)" }, 503);
  const ip = req.headers.get("cf-connecting-ip") ?? "sem-ip";
  if (await contarLimite(env.DB, `provisionador:${ip}`, janelaMinuto()) > PROVISIONADOR_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const b = /^Bearer\s+(\S+)$/.exec(req.headers.get("authorization") ?? "");
  if (b === null || !segredoConfere(b[1]!, env.PROVISIONADOR_TOKEN)) return json({ erro: "token inválido" }, 401);
  if (uso) return postUsoDoProvisionador(env, req);
  return resultado === null ? pendentes(env, url) : gravarResultado(env, resultado[1]!, req);
}

async function pendentes(env: Env, url: URL): Promise<Response> {
  const maquina = maquinaDeAcesso(url.searchParams.get("maquina"));
  if (maquina === null) return json({ erro: "máquina desconhecida" }, 400);
  const agoraMs = Date.now(), agora = agoraIso(agoraMs);
  // A conta vem junto (JOIN), e as chaves de todos numa consulta só: o custo por acesso fica no papel e na licença.
  const acessos = (await env.DB.prepare("SELECT a.*, c.email AS c_email, c.apagada_em AS c_apagada_em FROM acessos a LEFT JOIN contas c ON c.id = a.conta_id WHERE a.maquina = ?1 ORDER BY a.conferido_em IS NOT NULL, a.conferido_em, a.criado_em LIMIT ?2").bind(maquina, ACESSOS_POR_LEITURA).all<AcessoLinha & { c_email: string | null; c_apagada_em: string | null }>()).results;
  const ids = acessos.map((a) => a.id);
  const todasChaves = ids.length === 0 ? [] : (await env.DB.prepare(`SELECT * FROM acessos_chaves WHERE acesso_id IN (${ids.map((_, k) => `?${k + 1}`).join(", ")}) ORDER BY criada_em`).bind(...ids).all<ChaveLinha>()).results;
  const tarefas: Record<string, unknown>[] = [];
  for (const a of acessos) {
    // A conta apagada (a linha de `contas` fica, marcada) perde o direito na hora, sem carência.
    const viva = a.c_email !== null && a.c_apagada_em === null;
    const conta = viva ? (await env.DB.prepare("SELECT * FROM contas WHERE id = ?1").bind(a.conta_id).first<ContaLinha>()) ?? null : null;
    const direito = conta !== null && (await direitoDe(env, conta, maquina));
    const chaves = todasChaves.filter((c) => c.acesso_id === a.id);
    const t = tarefaDoAcesso({ direito, acesso: base(a), chaves: chaves.map((c) => ({ aplicada: c.aplicada_em !== null })), agoraMs, ...(conta !== null ? {} : { carenciaMs: 0 }) });
    const semDesde = t.marcarSemDireito ? (a.sem_direito_desde ?? agora) : t.limparSemDireito ? null : a.sem_direito_desde;
    await env.DB.prepare("UPDATE acessos SET direito = ?2, conferido_em = ?3, sem_direito_desde = ?4 WHERE id = ?1").bind(a.id, direito ? 1 : 0, agora, semDesde).run();
    if (t.acao === null) continue;
    // `conta`: o começo do id, só para a marca da linha no authorized_keys ("meu-bot-cliente:<conta>"). Sem e-mail.
    tarefas.push({ id: a.id, acao: t.acao, conta: a.conta_id.slice(0, 8), usuario: a.usuario, chaves: t.acao === "suspender" ? [] : chaves.map((c) => ({ device: c.device_id, chave: c.chave })) });
  }
  return json({ maquina, tarefas });
}

async function gravarResultado(env: Env, id: string, req: Request): Promise<Response> {
  if (!UUID_RE.test(id)) return json({ erro: "id fora do formato" }, 400);
  const r = validaResultado(await lerJson(req));
  if ("erro" in r) return json({ erro: r.erro }, 400);
  const a = (await env.DB.prepare("SELECT * FROM acessos WHERE id = ?1").bind(id).first<AcessoLinha>()) ?? null;
  if (a === null) return json({ erro: "acesso desconhecido" }, 404);
  const novo = aplicarResultado(base(a), r);
  if ("erro" in novo) return json({ erro: novo.erro }, 409);
  const agora = agoraIso();
  const marcar = async (chaves: readonly { device: string; chave: string }[]): Promise<void> => {
    for (const c of chaves) await env.DB.prepare("UPDATE acessos_chaves SET aplicada_em = ?4 WHERE acesso_id = ?1 AND device_id = ?2 AND chave = ?3 AND aplicada_em IS NULL").bind(a.id, c.device, c.chave, agora).run();
  };
  if (r.resultado === "pronto") {
    // Um usuário Linux é de uma conta só: o índice único recusa o de outra, e a recusa volta como 409 (nada muda).
    const dono = await env.DB.prepare("SELECT id FROM acessos WHERE maquina = ?1 AND usuario = ?2 AND id != ?3").bind(a.maquina, r.usuario, a.id).first<{ id: string }>();
    if (dono !== null && dono !== undefined) return json({ erro: `o usuário ${r.usuario} já é de outra conta` }, 409);
    await env.DB.prepare("UPDATE acessos SET estado = 'pronto', usuario = ?2, endereco = ?3, porta = ?4, porta_backend = ?5, chave_host = ?6, motivo = NULL, sem_direito_desde = NULL, suspenso_em = NULL, pronto_em = COALESCE(pronto_em, ?7), atualizado_em = ?7 WHERE id = ?1").bind(a.id, r.usuario, r.endereco, r.porta, r.portaBackend, r.chaveHost, agora).run();
    await marcar(r.chaves);
    if (a.estado !== "pronto") await auditar(env.DB, "provisionador", a.estado === "suspenso" ? "acesso.reativado" : "acesso.pronto", a.conta_id, `${a.maquina} · ${r.usuario}`, agora);
  } else if (r.resultado === "chaves") {
    await marcar(r.chaves);
    await env.DB.prepare("UPDATE acessos SET motivo = NULL, atualizado_em = ?2 WHERE id = ?1").bind(a.id, agora).run();
  } else if (r.resultado === "sem-vaga") {
    await env.DB.prepare("UPDATE acessos SET estado = 'sem-vaga', motivo = 'a máquina está cheia', atualizado_em = ?2 WHERE id = ?1").bind(a.id, agora).run();
    if (a.estado !== "sem-vaga") await auditar(env.DB, "provisionador", "acesso.sem-vaga", a.conta_id, a.maquina, agora);
  } else if (r.resultado === "suspenso") {
    // Suspenso, as chaves voltam a "não gravadas": na reativação o provisionador grava de novo e só então o app conecta.
    await env.DB.prepare("UPDATE acessos SET estado = 'suspenso', suspenso_em = COALESCE(suspenso_em, ?2), atualizado_em = ?2 WHERE id = ?1").bind(a.id, agora).run();
    await env.DB.prepare("UPDATE acessos_chaves SET aplicada_em = NULL WHERE acesso_id = ?1").bind(a.id).run();
    if (a.estado !== "suspenso") await auditar(env.DB, "provisionador", "acesso.suspenso", a.conta_id, `${a.maquina} · ${a.usuario ?? "-"}`, agora);
  } else {
    await env.DB.prepare("UPDATE acessos SET motivo = ?2, atualizado_em = ?3 WHERE id = ?1").bind(a.id, r.motivo, agora).run();
  }
  return json({ ok: true, estado: novo.estado });
}

/**
 * Admin: os acessos pedidos, do mais novo para o mais antigo. `direito` é o da última conferência do provisionador
 * (null = ainda não conferido): ler a licença de cada conta aqui custaria consultas demais numa lista de até 500.
 */
export async function getAdminAcessos(auth: Autenticado, env: Env): Promise<Response> {
  if (auth.claims.adm === null) return json({ erro: "só admin" }, 403);
  const linhas = (await env.DB.prepare("SELECT a.*, c.email, c.nome, c.apagada_em, (SELECT COUNT(*) FROM acessos_chaves k WHERE k.acesso_id = a.id) AS chaves, (SELECT COUNT(*) FROM acessos_chaves k WHERE k.acesso_id = a.id AND k.aplicada_em IS NULL) AS chaves_pendentes, (SELECT GROUP_CONCAT(DISTINCT k.app) FROM acessos_chaves k WHERE k.acesso_id = a.id) AS apps FROM acessos a JOIN contas c ON c.id = a.conta_id ORDER BY a.criado_em DESC LIMIT 500").all<AcessoLinha & { email: string; nome: string | null; apagada_em: string | null; chaves: number; chaves_pendentes: number; apps: string | null }>()).results;
  const acessos = [];
  for (const a of linhas) {
    acessos.push({ id: a.id, maquina: a.maquina, estado: estadoGravado(a.estado), usuario: a.usuario, motivo: a.motivo, criadoEm: a.criado_em, prontoEm: a.pronto_em, suspensoEm: a.suspenso_em, semDireitoDesde: a.sem_direito_desde, chaves: a.chaves, chavesPendentes: a.chaves_pendentes, apps: a.apps === null ? [] : a.apps.split(","), direito: a.apagada_em !== null ? false : a.direito === null ? null : a.direito === 1, conta: { id: a.conta_id, email: a.email, nome: a.nome } });
  }
  return json({ acessos });
}
