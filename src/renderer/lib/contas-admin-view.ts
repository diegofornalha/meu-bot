/**
 * Variante: admin. Janela Contas do meu-bot-admin-gestao, a parte pura (sem DOM, testada): as abas por sistema, a
 * busca e os textos de uma linha. As regras de sistema são um porte de conta-api/public/console/admin-core.js
 * (`sistemaDoDevice`): os dois lados não se importam, e o teste confere a paridade.
 */
import type { ContaAdminDevice, ContaAdminResumo } from "../../shared/ipc";

export type Sistema = "mac" | "windows" | "linux" | "outro";
export type AbaContas = "todos" | "mac" | "windows" | "linux" | "sem-maquina";
/** As abas da janela, na ordem da tela. "Sem máquina": tem conta e nenhuma máquina do agente (só o app num computador). */
export const ABAS_CONTAS: readonly (readonly [AbaContas, string])[] = [["todos", "Todos"], ["mac", "Mac"], ["windows", "Windows"], ["linux", "Linux"], ["sem-maquina", "Sem máquina"]];

/** O sistema de um device pelo `process.platform` que o app manda. "linux" aqui é o Linux de mesa, nunca a VPS do agente. */
export function sistemaDoDevice(platform: string | null | undefined): Sistema {
  const p = String(platform ?? "").toLowerCase();
  return p === "darwin" ? "mac" : p === "win32" ? "windows" : p === "linux" ? "linux" : "outro";
}
export const rotuloSistema = (platform: string): string => ({ mac: "Mac", windows: "Windows", linux: "Linux", outro: platform })[sistemaDoDevice(platform)];

/**
 * Sem máquina do agente: nenhuma usando a licença da conta (`maquinas`) e nenhuma vista ou atribuída a ela
 * (`maquinasIds`). Quem usa uma box que o admin atribuiu tem máquina, mesmo com `maquinas` 0.
 */
export const semMaquina = (c: ContaAdminResumo): boolean => c.maquinas === 0 && c.maquinasIds.length === 0;
/** Quantas máquinas mostrar: as que a API listou, ou a contagem quando ela ainda não lista (API de antes dos uuids). */
export const quantasMaquinas = (c: ContaAdminResumo): number => Math.max(c.maquinas, c.maquinasIds.length);
/** A conta entra na aba? Por sistema: tem ao menos um device daquele sistema (uma conta pode estar em mais de uma). */
export function contaNaAba(c: ContaAdminResumo, aba: AbaContas): boolean {
  if (aba === "todos") return true;
  if (aba === "sem-maquina") return semMaquina(c);
  return c.devices.some((d) => sistemaDoDevice(d.platform) === aba);
}
/** Quantas contas cada aba mostra. */
export function contarContas(contas: readonly ContaAdminResumo[]): Record<AbaContas, number> {
  const n: Record<AbaContas, number> = { todos: contas.length, mac: 0, windows: 0, linux: 0, "sem-maquina": 0 };
  for (const c of contas) for (const [aba] of ABAS_CONTAS) if (aba !== "todos" && contaNaAba(c, aba)) n[aba] += 1;
  return n;
}
const semAcento = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** A busca procura no e-mail, no nome e no nome e usuário de cada device; todas as palavras, em qualquer ordem. */
export function contaCombina(c: ContaAdminResumo, termo: string): boolean {
  const alvo = semAcento([c.email, c.nome ?? "", ...c.devices.flatMap((d) => [d.name, d.user])].join(" "));
  return semAcento(termo).split(/\s+/).filter((p) => p !== "").every((p) => alvo.includes(p));
}
export const filtrarContas = (contas: readonly ContaAdminResumo[], aba: AbaContas, termo: string): ContaAdminResumo[] => contas.filter((c) => contaNaAba(c, aba) && contaCombina(c, termo));

/** Um device numa linha: "DESKTOP-F4H90AI · Windows · Silver · meu-bot-staging 1.3.0-staging.8". */
export function deviceTexto(d: ContaAdminDevice): string {
  return [d.name !== "" ? d.name : d.id.slice(0, 8), d.platform !== "" ? rotuloSistema(d.platform) : "", d.user, d.apps].filter((x) => x !== "").join(" · ");
}
/** Devices ativos sobre o limite do plano: "1/2"; sem limite conhecido (super admin), só os ativos. */
export function usoDeDevices(c: ContaAdminResumo): string {
  const ativos = c.devices.filter((d) => d.status !== "pending").length;
  return c.deviceLimit === null ? String(ativos) : `${ativos}/${c.deviceLimit}`;
}
