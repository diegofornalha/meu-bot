/**
 * Sono que o sistema não avisa. O `powerMonitor` do Electron diz `suspend` e `resume` quando o computador dorme de
 * verdade, mas não nos despertares curtos do macOS (o Mac acorda sozinho por instantes, de tampa fechada) nem quando
 * o processo é suspenso. Nos dois casos o app volta com os túneis mortos e o estado "ready": a primeira chamada
 * confiava neles e acusava o backend. A pista que sobra é o relógio: um tique que deveria vir a cada `TIQUE_MS` chega
 * muito depois. Puro: só a conta.
 */
export const TIQUE_MS = 30_000;
/** Atraso que já é sono: três tiques. Um laço de eventos ocupado não atrasa tanto. */
export const SALTO_MS = 90_000;
/** Quanto o relógio andou a mais do que devia entre dois tiques, em ms; 0 se não saltou (ou se andou para trás). */
/**
 * O sistema avisou este sono? Sim quando o `suspend` do powerMonitor chegou depois do tique anterior: o salto é do
 * sono normal, os túneis já foram marcados ali e o `resume` cuida da revalidação. Sem isso o log diria "dormiu sem
 * avisar" a cada vez que o computador acorda.
 */
export const sonoFoiAvisado = (tiqueAnteriorMs: number, suspensoEmMs: number | null): boolean => suspensoEmMs !== null && suspensoEmMs >= tiqueAnteriorMs;
export function saltoDoRelogio(anteriorMs: number, agoraMs: number, limiteMs: number = SALTO_MS): number {
  const passou = agoraMs - anteriorMs;
  return Number.isFinite(passou) && passou > limiteMs ? passou : 0;
}
