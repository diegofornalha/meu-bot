/**
 * Recados do meu-bot (regras puras em recados-core.ts):
 * - `GET /conta/recados`: os recados que a conta ainda não dispensou (não cancelados, não vencidos); marca a entrega.
 *   Antes de ler, cria os avisos do fim da cortesia paga desta conta, se for a hora (cortesia-paga-aviso-core.ts).
 * - `POST /conta/recados/:id/(dispensado|clicado)`: a pessoa fechou o cartão, ou tocou no botão dele.
 * - `POST /admin/recados` {texto, botao?, alvo, dias?}: para uma conta (admin) ou para um segmento (só super). O
 *   segmento é resolvido agora: cada conta que entra ganha a sua linha em recados_entrega.
 * - `GET /admin/recados`: os enviados, com quantas contas receberam, viram, dispensaram e clicaram.
 * - `GET /admin/recados/previa?segmento=&versao=`: quantas contas um segmento pegaria agora (só super).
 * - `POST /admin/recados/:id/cancelar`: some do app de quem ainda não dispensou.
 */
import type { Env } from "../tipos.js";
import { auditar, contarLimite } from "../db.js";
import { agoraIso, janelaMinuto, uuid } from "../sessao-core.js";
import { json, lerJson, type Autenticado } from "../http.js";
import { avisarFimDaCortesiaPaga } from "../cortesia-paga-db.js";
import { addonsAVenda } from "./pagamentos.js";
import { RECADO_ID_RE, ROTULOS_DOS_SEGMENTOS, SEGMENTOS, SEM_BACKEND_DIAS, SEM_BACKEND_PADROES, UUID_RE, alvoGravado, contasDoSegmento, lerSegmento, recadoApi, validaPedidoRecado, type Alvo, type ContaParaSegmento, type RecadoLinha } from "../recados-core.js";

const SO_SUPER = "só o super admin manda recado para um segmento";
/** Leituras e marcas por conta por minuto (o app busca a cada 30 min e ao focar). */
const LEITURAS_POR_MIN = 20;
/** Envios por admin por minuto. */
const ENVIOS_POR_MIN = 10;
/** A instrução do D1 aceita até 100 parâmetros; as entregas vão em lotes. */
const LOTE = 50;

export async function getRecados(auth: Autenticado, env: Env): Promise<Response> {
  if (await contarLimite(env.DB, `recados:${auth.conta.id}`, janelaMinuto()) > LEITURAS_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const agora = agoraIso();
  // Os avisos do fim da cortesia paga nascem aqui, na busca do app. Falhar nisso não tira os outros recados da pessoa.
  await avisarFimDaCortesiaPaga(env.DB, auth.conta, { addons: addonsAVenda(env), consoleOrigin: env.CONSOLE_ORIGIN, agora })
    .catch((e: unknown) => { console.log(`[recados] aviso do fim da cortesia paga de ${auth.conta.id} falhou: ${e instanceof Error ? e.message : String(e)}`); });
  const r = await env.DB.prepare(
    "SELECT r.id, r.texto, r.botao_rotulo, r.botao_url, r.criado_em, r.expira_em FROM recados_entrega e JOIN recados r ON r.id = e.recado_id " +
    "WHERE e.conta_id = ?1 AND e.dispensado_em IS NULL AND r.cancelado_em IS NULL AND r.expira_em > ?2 ORDER BY r.criado_em DESC LIMIT 10",
  ).bind(auth.conta.id, agora).all<RecadoLinha>();
  const recados = r.results.map(recadoApi);
  if (recados.length > 0) {
    await env.DB.prepare(`UPDATE recados_entrega SET entregue_em = ?2 WHERE conta_id = ?1 AND entregue_em IS NULL AND recado_id IN (${recados.map((_, i) => `?${i + 3}`).join(", ")})`)
      .bind(auth.conta.id, agora, ...recados.map((x) => x.id)).run();
  }
  return json({ recados });
}

export async function postMarcaRecado(auth: Autenticado, env: Env, id: string, marca: "dispensado" | "clicado"): Promise<Response> {
  if (!RECADO_ID_RE.test(id)) return json({ erro: "id do recado fora do formato" }, 400);
  if (await contarLimite(env.DB, `recados:${auth.conta.id}`, janelaMinuto()) > LEITURAS_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const coluna = marca === "dispensado" ? "dispensado_em" : "clicado_em";
  const agora = agoraIso();
  const r = await env.DB.prepare(`UPDATE recados_entrega SET ${coluna} = COALESCE(${coluna}, ?3), entregue_em = COALESCE(entregue_em, ?3) WHERE recado_id = ?1 AND conta_id = ?2`).bind(id, auth.conta.id, agora).run();
  if ((r.meta.changes ?? 0) === 0) return json({ erro: "este recado não é da sua conta" }, 404);
  return json({ ok: true });
}

/** Cada conta não apagada com o que os segmentos precisam (licença, recusa, último recado de segmento, diagnóstico, apps). */
/*
 * sem-backend: devices_diagnostico guarda só o último diagnóstico de cada app em cada computador (PK conta, device, app),
 * e o próximo envio substitui a linha. Então a linha que ainda tem o erro é a situação atual daquele app; um diagnóstico
 * limpo depois (backend instalado) apaga o erro e a conta sai do segmento. A tabela tem uma linha por device e app,
 * então o LIKE a percorre inteira sem pesar.
 */
async function contasParaSegmento(env: Env, agoraMs: number): Promise<ContaParaSegmento[]> {
  const desde = new Date(agoraMs - SEM_BACKEND_DIAS * 86_400_000).toISOString();
  const like = SEM_BACKEND_PADROES.map((_, i) => `d.corpo LIKE ?${i + 2}`).join(" OR ");
  const r = await env.DB.prepare(
    "SELECT c.id, c.recados_ofertas, l.plan, l.status, l.trial_end, l.expires_at, " +
    "(SELECT MAX(e.criado_em) FROM recados_entrega e JOIN recados r ON r.id = e.recado_id WHERE e.conta_id = c.id AND r.alvo_tipo = 'segmento') AS ultimo_segmento, " +
    `(SELECT MAX(d.recebido_em) FROM devices_diagnostico d WHERE d.conta_id = c.id AND d.recebido_em >= ?1 AND (${like})) AS sem_backend_em ` +
    "FROM contas c LEFT JOIN licencas l ON l.conta_id = c.id WHERE c.apagada_em IS NULL",
  ).bind(desde, ...SEM_BACKEND_PADROES.map((p) => `%${p}%`)).all<{ id: string; recados_ofertas: number; plan: string | null; status: string | null; trial_end: string | null; expires_at: string | null; ultimo_segmento: string | null; sem_backend_em: string | null }>();
  const apps = await env.DB.prepare("SELECT conta_id, apps FROM devices WHERE status = 'active'").all<{ conta_id: string; apps: string }>();
  const porConta = new Map<string, string[]>();
  for (const a of apps.results) { const l = porConta.get(a.conta_id) ?? []; l.push(a.apps); porConta.set(a.conta_id, l); }
  return r.results.map((c) => ({ id: c.id, plan: c.plan, status: c.status, trialEnd: c.trial_end, expiresAt: c.expires_at, recadosOfertas: c.recados_ofertas, ultimoSegmento: c.ultimo_segmento, semBackendEm: c.sem_backend_em, apps: porConta.get(c.id) ?? [] }));
}

export async function getPreviaSegmento(auth: Autenticado, env: Env, url: URL): Promise<Response> {
  if (auth.claims.adm !== "super") return json({ erro: SO_SUPER }, 403);
  const alvo = lerSegmento(url.searchParams.get("segmento"), url.searchParams.get("versao"));
  if ("erro" in alvo) return json({ erro: alvo.erro }, 400);
  if (alvo.tipo !== "segmento") return json({ erro: "segmento inválido" }, 400);
  const agoraMs = Date.now();
  const { ids, noSegmento, recusaram, travadas } = contasDoSegmento(await contasParaSegmento(env, agoraMs), alvo, agoraMs);
  return json({ segmento: alvo.segmento, rotulo: ROTULOS_DOS_SEGMENTOS[alvo.segmento], recebem: ids.length, noSegmento, recusaram, travadas });
}

export async function postRecado(auth: Autenticado, env: Env, req: Request): Promise<Response> {
  if (auth.claims.adm === null) return json({ erro: "só admin" }, 403);
  const p = validaPedidoRecado(await lerJson(req));
  if ("erro" in p) return json({ erro: p.erro }, 400);
  if (p.alvo.tipo === "segmento" && auth.claims.adm !== "super") return json({ erro: SO_SUPER }, 403);
  if (await contarLimite(env.DB, `recados-envio:${auth.conta.id}`, janelaMinuto()) > ENVIOS_POR_MIN) return json({ erro: "muitos envios; espere um minuto" }, 429);
  const agoraMs = Date.now(), agora = agoraIso(agoraMs);
  let ids: string[];
  if (p.alvo.tipo === "conta") {
    const c = await env.DB.prepare("SELECT id FROM contas WHERE id = ?1 AND apagada_em IS NULL").bind(p.alvo.conta).first<{ id: string }>();
    if (c === null) return json({ erro: "conta não encontrada" }, 404);
    ids = [c.id];
  } else {
    ids = contasDoSegmento(await contasParaSegmento(env, agoraMs), p.alvo, agoraMs).ids;
    if (ids.length === 0) return json({ erro: "nenhuma conta recebe este recado agora (veja a prévia)" }, 409);
  }
  const id = uuid();
  const expira = new Date(agoraMs + p.dias * 86_400_000).toISOString();
  const lotes = [env.DB.prepare("INSERT INTO recados (id, texto, botao_rotulo, botao_url, alvo_tipo, alvo, criado_por, criado_em, expira_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)")
    .bind(id, p.texto, p.botao?.rotulo ?? null, p.botao?.url ?? null, p.alvo.tipo, alvoGravado(p.alvo), auth.conta.email, agora, expira)];
  for (let i = 0; i < ids.length; i += LOTE) {
    const parte = ids.slice(i, i + LOTE);
    lotes.push(env.DB.prepare(`INSERT INTO recados_entrega (recado_id, conta_id, criado_em) VALUES ${parte.map((_, j) => `(?1, ?${j + 3}, ?2)`).join(", ")}`).bind(id, agora, ...parte));
  }
  await env.DB.batch(lotes);
  await auditar(env.DB, auth.conta.email, "recado.enviado", p.alvo.tipo === "conta" ? p.alvo.conta : null, `${alvoDescrito(p.alvo)} · ${ids.length} conta(s) · ${p.texto.slice(0, 60)}`);
  return json({ ok: true, id, contas: ids.length, expiraEm: expira });
}

const alvoDescrito = (a: Alvo): string => (a.tipo === "conta" ? "conta" : `segmento ${alvoGravado(a)}`);

interface RecadoResumoLinha { id: string; texto: string; botao_rotulo: string | null; botao_url: string | null; alvo_tipo: string; alvo: string; criado_por: string; criado_em: string; expira_em: string; cancelado_em: string | null; contas: number; entregues: number; dispensados: number; clicados: number; email: string | null }
export async function getAdminRecados(auth: Autenticado, env: Env, url: URL): Promise<Response> {
  if (auth.claims.adm === null) return json({ erro: "só admin" }, 403);
  const conta = url.searchParams.get("conta");
  if (conta !== null && !UUID_RE.test(conta)) return json({ erro: "conta fora do formato" }, 400);
  const r = await env.DB.prepare(
    "SELECT r.*, COUNT(e.conta_id) AS contas, COUNT(e.entregue_em) AS entregues, COUNT(e.dispensado_em) AS dispensados, COUNT(e.clicado_em) AS clicados, " +
    "(SELECT c.email FROM contas c WHERE r.alvo_tipo = 'conta' AND c.id = r.alvo) AS email " +
    "FROM recados r LEFT JOIN recados_entrega e ON e.recado_id = r.id " +
    (conta === null ? "" : "WHERE r.id IN (SELECT recado_id FROM recados_entrega WHERE conta_id = ?1) ") +
    "GROUP BY r.id ORDER BY r.criado_em DESC LIMIT 100",
  ).bind(...(conta === null ? [] : [conta])).all<RecadoResumoLinha>();
  return json({
    segmentos: SEGMENTOS.map((s) => ({ nome: s, rotulo: ROTULOS_DOS_SEGMENTOS[s] })),
    recados: r.results.map((x) => ({
      id: x.id, texto: x.texto, botao: x.botao_rotulo !== null && x.botao_url !== null ? { rotulo: x.botao_rotulo, url: x.botao_url } : null,
      alvo: x.alvo_tipo === "conta" ? { tipo: "conta", conta: x.alvo, email: x.email } : { tipo: "segmento", segmento: x.alvo },
      criadoPor: x.criado_por, criadoEm: x.criado_em, expiraEm: x.expira_em, canceladoEm: x.cancelado_em,
      contas: x.contas, entregues: x.entregues, dispensados: x.dispensados, clicados: x.clicados,
    })),
  });
}

export async function postCancelarRecado(auth: Autenticado, env: Env, id: string): Promise<Response> {
  if (auth.claims.adm === null) return json({ erro: "só admin" }, 403);
  if (!RECADO_ID_RE.test(id)) return json({ erro: "id do recado fora do formato" }, 400);
  const rec = await env.DB.prepare("SELECT alvo_tipo, cancelado_em FROM recados WHERE id = ?1").bind(id).first<{ alvo_tipo: string; cancelado_em: string | null }>();
  if (rec === null) return json({ erro: "recado não encontrado" }, 404);
  if (rec.alvo_tipo === "segmento" && auth.claims.adm !== "super") return json({ erro: "só o super admin cancela recado de segmento" }, 403);
  if (rec.cancelado_em === null) {
    await env.DB.prepare("UPDATE recados SET cancelado_em = ?2 WHERE id = ?1").bind(id, agoraIso()).run();
    await auditar(env.DB, auth.conta.email, "recado.cancelado", null, id);
  }
  return json({ ok: true });
}
