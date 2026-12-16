/**
 * Uso das contas do Claude que os usuários da máquina compartilhada dividem. As regras estão em uso-core.ts.
 *
 * - `POST /provisionador/uso` (o provisionador da máquina, com o PROVISIONADOR_TOKEN; a porta é a de rotas/acessos.ts):
 *   os totais de cada dia que mudou. O dia mandado substitui o que havia dele, então repetir não duplica.
 * - `GET /admin/uso-compartilhado?dias=1|7|30[&maquina=]` (só o super admin): quem pesa mais no período. Cliente é o
 *   usuário que tem acesso àquela máquina (`acessos`), com o nome e o e-mail da conta; os outros usuários da máquina
 *   vêm somados, sem nome.
 */
import type { Env } from "../tipos.js";
import { json, type Autenticado } from "../http.js";
import { agoraIso } from "../sessao-core.js";
import { maquinaDeAcesso } from "../acesso-core.js";
import { USO_CORPO_MAX, USO_GUARDA_DIAS, diaDe, diaMais, montarRanking, periodoDoUso, validaEnvioDeUso, type ClienteDoAcesso, type DiaDoUsuario, type LinhaDeUso } from "../uso-core.js";

const MAQUINA_PADRAO = "meu-box-compartilhado";

async function lerCorpo(req: Request): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? "0") > USO_CORPO_MAX) return null;
  try { const t = await req.text(); return t.length > USO_CORPO_MAX ? null : JSON.parse(t); } catch { return null; }
}

/** Grava o envio numa transação só. As linhas vão como um JSON por tabela (json_each): o número de consultas não cresce com o envio. */
export async function postUsoDoProvisionador(env: Env, req: Request): Promise<Response> {
  const agoraMs = Date.now(), hoje = diaDe(agoraMs), agora = agoraIso(agoraMs);
  const e = validaEnvioDeUso(await lerCorpo(req), hoje);
  if ("erro" in e) return json({ erro: e.erro }, 400);
  const dias = JSON.stringify(e.dias);
  const sts = [
    env.DB.prepare("DELETE FROM uso_compartilhado WHERE maquina = ?1 AND dia IN (SELECT value FROM json_each(?2))").bind(e.maquina, dias),
    env.DB.prepare("DELETE FROM uso_compartilhado_dia WHERE maquina = ?1 AND dia IN (SELECT value FROM json_each(?2))").bind(e.maquina, dias),
    env.DB.prepare("INSERT INTO uso_compartilhado (maquina, dia, usuario, conta_claude, modelo, pedidos, entrada, cache_escrita, cache_leitura, saida, peso) SELECT ?1, value ->> 'dia', value ->> 'usuario', value ->> 'contaClaude', value ->> 'modelo', value ->> 'pedidos', value ->> 'entrada', value ->> 'cacheEscrita', value ->> 'cacheLeitura', value ->> 'saida', value ->> 'peso' FROM json_each(?2)").bind(e.maquina, JSON.stringify(e.linhas)),
    env.DB.prepare("INSERT INTO uso_compartilhado_dia (maquina, dia, usuario, limites, sem_leitura, ultima_em, recebido_em) SELECT ?1, value ->> 'dia', value ->> 'usuario', value ->> 'limites', value ->> 'semLeitura', value ->> 'ultimaEm', ?3 FROM json_each(?2)").bind(e.maquina, JSON.stringify(e.usuarios), agora),
    // O que passou do prazo de guarda sai na mesma viagem.
    env.DB.prepare("DELETE FROM uso_compartilhado WHERE maquina = ?1 AND dia < ?2").bind(e.maquina, diaMais(hoje, -USO_GUARDA_DIAS)),
    env.DB.prepare("DELETE FROM uso_compartilhado_dia WHERE maquina = ?1 AND dia < ?2").bind(e.maquina, diaMais(hoje, -USO_GUARDA_DIAS)),
  ];
  if (e.contas !== null) {
    sts.push(env.DB.prepare("DELETE FROM uso_compartilhado_contas WHERE maquina = ?1").bind(e.maquina));
    sts.push(env.DB.prepare("INSERT INTO uso_compartilhado_contas (maquina, conta_claude, rotulo, sessao_pct, semanal_pct, estado, visto_em, numero, email, ativa) SELECT ?1, value ->> 'id', value ->> 'rotulo', value ->> 'sessaoPct', value ->> 'semanalPct', value ->> 'estado', ?3, value ->> 'numero', value ->> 'email', value ->> 'ativa' FROM json_each(?2)").bind(e.maquina, JSON.stringify(e.contas), agora));
  }
  await env.DB.batch(sts);
  return json({ ok: true, dias: e.dias.length, linhas: e.linhas.length });
}

interface LinhaDb { dia: string; usuario: string; conta_claude: string; modelo: string; pedidos: number; entrada: number; cache_escrita: number; cache_leitura: number; saida: number; peso: number }
interface DiaDb { dia: string; usuario: string; limites: number; sem_leitura: number; ultima_em: string | null }
interface ContaDb { conta_claude: string; rotulo: string | null; sessao_pct: number | null; semanal_pct: number | null; estado: string | null; visto_em: string; numero: number | null; email: string | null; ativa: number | null }
interface ClienteDb { usuario: string; estado: string; conta_id: string; nome: string | null; email: string }

export async function getAdminUsoCompartilhado(auth: Autenticado, env: Env, url: URL): Promise<Response> {
  if (auth.claims.adm !== "super") return json({ erro: "só o super admin vê o uso do compartilhado" }, 403);
  const maquina = maquinaDeAcesso(url.searchParams.get("maquina") ?? MAQUINA_PADRAO);
  if (maquina === null) return json({ erro: "máquina desconhecida" }, 400);
  const dias = periodoDoUso(url.searchParams.get("dias"));
  const ate = diaDe(Date.now()), desde = diaMais(ate, -(dias - 1));
  const [linhas, porDia, contas, clientes, recebido] = await Promise.all([
    env.DB.prepare("SELECT dia, usuario, conta_claude, modelo, pedidos, entrada, cache_escrita, cache_leitura, saida, peso FROM uso_compartilhado WHERE maquina = ?1 AND dia >= ?2 AND dia <= ?3 LIMIT 20000").bind(maquina, desde, ate).all<LinhaDb>(),
    env.DB.prepare("SELECT dia, usuario, limites, sem_leitura, ultima_em FROM uso_compartilhado_dia WHERE maquina = ?1 AND dia >= ?2 AND dia <= ?3 LIMIT 20000").bind(maquina, desde, ate).all<DiaDb>(),
    env.DB.prepare("SELECT conta_claude, rotulo, sessao_pct, semanal_pct, estado, visto_em, numero, email, ativa FROM uso_compartilhado_contas WHERE maquina = ?1 ORDER BY numero IS NULL, numero, conta_claude = 'padrao' DESC, conta_claude").bind(maquina).all<ContaDb>(),
    env.DB.prepare("SELECT a.usuario, a.estado, a.conta_id, c.nome, c.email FROM acessos a JOIN contas c ON c.id = a.conta_id WHERE a.maquina = ?1 AND a.usuario IS NOT NULL ORDER BY a.criado_em").bind(maquina).all<ClienteDb>(),
    env.DB.prepare("SELECT MAX(recebido_em) AS em FROM uso_compartilhado_dia WHERE maquina = ?1").bind(maquina).first<{ em: string | null }>(),
  ]);
  const ranking = montarRanking({
    desde, ate,
    linhas: linhas.results.map((l): LinhaDeUso => ({ dia: l.dia, usuario: l.usuario, contaClaude: l.conta_claude, modelo: l.modelo, pedidos: l.pedidos, entrada: l.entrada, cacheEscrita: l.cache_escrita, cacheLeitura: l.cache_leitura, saida: l.saida, peso: l.peso })),
    usuarios: porDia.results.map((u): DiaDoUsuario => ({ dia: u.dia, usuario: u.usuario, limites: u.limites, semLeitura: u.sem_leitura, ultimaEm: u.ultima_em })),
    clientes: clientes.results.map((c): ClienteDoAcesso => ({ usuario: c.usuario, estado: c.estado, conta: { id: c.conta_id, nome: c.nome, email: c.email } })),
  });
  return json({
    maquina, dias,
    /** Quando a máquina mandou uso pela última vez; null = ainda não mandou nada (a medição não chegou lá). */
    recebidoEm: recebido?.em ?? null,
    // `numero`, `email` e `ativa` são null enquanto a máquina não os manda (provisionador de antes).
    contas: contas.results.map((c) => ({ id: c.conta_claude, rotulo: c.rotulo, sessaoPct: c.sessao_pct, semanalPct: c.semanal_pct, estado: c.estado, vistoEm: c.visto_em, numero: c.numero, email: c.email, ativa: c.ativa === null ? null : c.ativa === 1 })),
    ...ranking,
  });
}
