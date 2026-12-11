/**
 * O app conta à conta como este computador está (ver diagnostico-core.ts): 1 min depois de abrir, a cada 6 h, quando
 * um preparo do "Este Windows" termina e quando uma subida do "Este computador" (a ponte) liga ou não liga. Só com
 * sessão e com "Dados de uso do produto" ligado; o meu-bot-admin-gestao não envia. Nunca atrapalha o app: tudo aqui falha em silêncio, com uma linha no log.
 */
import { app } from "electron";
import os from "node:os";
import { lerLog } from "../app/erros-janela";
import { caps, compilacao, produto } from "../app/variant";
import { updateState } from "../atualizacao/updater";
import { log } from "../maquina/tunnel";
import { aliasWsl, aoFimDoPreparoWsl, estadoAtual, preparando, ultimoPreparo } from "../maquina/wsl";
import { textoDoEstadoWsl } from "../maquina/wsl-core";
import { aoFimDaSubidaDaPonte, ponteParaDiagnostico } from "../ponte-local/ponte";
import { enviarDiagnostico } from "./conta";
import { DIAG_ERROS_DESDE_MS, DIAG_ESPERA_MS, DIAG_INTERVALO_MS, desisteDoEnvio, montarDiagnostico, textoDaAtualizacao, type Diagnostico, type DiagnosticoWsl } from "./diagnostico-core";

async function wslAgora(): Promise<DiagnosticoWsl | null> {
  if (aliasWsl() === null) return null;
  const p = ultimoPreparo();
  const preparo = p === null ? null : { ok: p.ok, estado: p.estado, erro: p.erro, em: p.em, log: p.log };
  // Durante um preparo o wsl.exe está ocupado (o import segura a distro): vale o estado do último fim.
  if (preparando()) return { estado: p?.estado ?? "sem-sshd", texto: "preparando este Windows…", preparo };
  const estado = await estadoAtual();
  return { estado, texto: textoDoEstadoWsl(estado).texto, preparo };
}

/** O diagnóstico deste computador agora. */
export async function colherDiagnostico(): Promise<Diagnostico> {
  const c = compilacao();
  return montarDiagnostico({
    app: produto().nome, versao: app.getVersion(), commit: c.commit, origem: c.origem, plataforma: process.platform, arch: process.arch, so: os.release(), empacotado: app.isPackaged,
    home: os.homedir(), wsl: await wslAgora().catch(() => null), ponte: (() => { try { return ponteParaDiagnostico(); } catch { return null; } })(), atualizacao: textoDaAtualizacao(updateState()),
    log: lerLog({ linhas: 500, desde: Date.now() - DIAG_ERROS_DESDE_MS }).linhas,
  });
}

let enviando = false, desistiu = false;
async function enviar(motivo: string): Promise<void> {
  if (enviando || desistiu) return;
  enviando = true;
  try {
    const status = await enviarDiagnostico(await colherDiagnostico());
    if (status === null) return; // sem sessão ou com os dados de uso desligados: nada a dizer
    if (status === 200 || status === 204) { log(`[diagnostico] enviado (${motivo})`); return; }
    if (desisteDoEnvio(status)) { desistiu = true; log(`[diagnostico] a conta não aceitou (HTTP ${status}): não tento mais nesta abertura`); return; }
    log(`[diagnostico] não foi (HTTP ${status}): tento de novo no próximo ciclo`);
  } catch (e) { log(`[diagnostico] não montei: ${e instanceof Error ? e.message : String(e)}`); } finally { enviando = false; }
}

/** Chamado uma vez na subida do app. */
export function iniciarDiagnostico(): void {
  if (caps().supportAdmin) return;
  setTimeout(() => { void enviar("abertura"); }, DIAG_ESPERA_MS).unref();
  setInterval(() => { void enviar("ciclo"); }, DIAG_INTERVALO_MS).unref();
  aoFimDoPreparoWsl(() => { void enviar("fim do preparo do Este Windows"); });
  // O retrato sai quando a linha `[ponte]` do fim já está no log (o envio lê o log logo depois).
  aoFimDaSubidaDaPonte(() => { setTimeout(() => { void enviar("fim de uma subida do Este computador"); }, 2_000).unref(); });
}
