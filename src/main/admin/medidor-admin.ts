/**
 * Variante: admin (só o super admin). Histórico de recursos da máquina: o resumo que o medidor de root calcula
 * (medidor-core.ts), o gargalo que sai dele e a memória elástica (quais boxes têm o teto de memória acompanhando o uso).
 * Ler é uma viagem SSH e nada muda na máquina; marcar uma box e trocar o modo são do super admin e vão para a auditoria.
 */
import type { ElasticaModo, MedidorVisao } from "../../shared/ipc";
import { registrar } from "../auditoria/auditoria";
import { log } from "../maquina/backend";
import { runSsh } from "../whatsapp/whatsapp";
import { ELASTICA_MODOS, elasticaDesmarcarSh, elasticaMarcarSh, elasticaModoSh, gargaloDe, lerElastica, lerResumo, medidorResumoSh } from "./medidor-core";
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
  return { resumo, gargalo: gargaloDe(resumo), elastica: lerElastica(r.stdout) };
}

/** Roda um comando da memória elástica e devolve a visão relida. Recusa quem não é o super admin antes de tocar na máquina. */
async function mudarElastica(host: string, sh: string, oQue: string): Promise<MedidorVisao> {
  if (!isSuperAdmin()) throw new Error("só o super admin muda a memória elástica");
  const r = await runSsh(host, `${sh}\n`, PRAZO_MS);
  if (r.code !== 0) throw new Error(`não consegui ${oQue}: ${motivoSsh(r, PRAZO_MS)}`);
  if (/^NAOROOT$/m.test(r.stdout)) throw new Error("o admin não entra como root nesta máquina: só o root muda a memória elástica");
  if (!/^ELASTICO=ok$/m.test(r.stdout)) throw new Error(/^ERRO=(.+)$/m.exec(r.stdout)?.[1] ?? `não consegui ${oQue}`);
  const v = await medidorDaMaquina(host);
  if (v === null) throw new Error("só o super admin lê a memória elástica");
  return v;
}

/**
 * Marca (com a faixa em MB) ou desmarca uma box como elástica. Desmarcada, ela fica com teto fixo no valor em que está.
 * Só o super admin: os outros usuários têm teto fixo.
 */
export async function elasticaMarcar(host: string, nome: unknown, ligada: unknown, baseMb: unknown, maxMb: unknown): Promise<MedidorVisao> {
  if (!isSuperAdmin()) throw new Error("só o super admin muda a memória elástica");
  if (typeof nome !== "string") throw new Error("nome de usuário inválido");
  if (ligada !== true) {
    const v = await mudarElastica(host, elasticaDesmarcarSh(nome), "tirar a marca de memória elástica");
    log(`[medidor] ${host}: ${nome} deixou de ter memória elástica`);
    void registrar(host, "usuarios.elastica", nome, "desligada: teto fixo no valor atual");
    return v;
  }
  const sh = elasticaMarcarSh(nome, typeof baseMb === "number" ? baseMb : Number.NaN, typeof maxMb === "number" ? maxMb : Number.NaN);
  const v = await mudarElastica(host, sh, "marcar a box como elástica");
  log(`[medidor] ${host}: ${nome} com memória elástica de ${String(baseMb)} a ${String(maxMb)} MB`);
  void registrar(host, "usuarios.elastica", nome, `ligada, de ${String(baseMb)} a ${String(maxMb)} MB`);
  return v;
}

/** Troca o modo do teto elástico da máquina: simulação (só registra), ligado (aplica) ou desligado. Só o super admin. */
export async function elasticaModo(host: string, modo: unknown): Promise<MedidorVisao> {
  if (!isSuperAdmin()) throw new Error("só o super admin muda a memória elástica");
  const m = ELASTICA_MODOS.find((x) => x === modo);
  if (m === undefined) throw new Error("memória elástica: o modo é desligado, simulacao ou ligado");
  const v = await mudarElastica(host, elasticaModoSh(m as ElasticaModo), "trocar o modo da memória elástica");
  log(`[medidor] ${host}: memória elástica em modo ${m}`);
  void registrar(host, "maquina.elastica-modo", m, "");
  return v;
}
