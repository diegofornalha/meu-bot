/**
 * Pedido de câmera, microfone ou localização de uma página do Navegador: consulta o que já foi decidido para a origem (permissoes.json
 * na pasta do Navegador da máquina), senão pergunta à janela (balão como o do Brave) e espera a resposta; com
 * "permitir", também pede ao macOS se ele ainda não liberou aquilo para o meu-bot.
 */
import { app, BrowserWindow, systemPreferences } from "electron";
import fs from "node:fs";
import path from "node:path";
import { autorizacaoDeLocalizacao } from "./localizacao-mac";
import { avisoDoMac, decisaoGuardada, esquecer, estadoDaConsulta, guardar, nomeTipos, parsePermissoes, type Decisao, type MotivoDoMac, type PermissoesGuardadas, type TipoMidia } from "./nav-permissoes-core";

const sanit = (s: string): string => s.replace(/[^A-Za-z0-9._-]/g, "_");
const arquivo = (host: string): string => path.join(app.getPath("userData"), "Navegador", sanit(host), "permissoes.json");
function ler(host: string): PermissoesGuardadas { try { return parsePermissoes(JSON.parse(fs.readFileSync(arquivo(host), "utf8"))); } catch { return {}; } }
function gravar(host: string, g: PermissoesGuardadas): void { const f = arquivo(host); fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = `${f}.tmp`; fs.writeFileSync(tmp, JSON.stringify(g, null, 1), { mode: 0o600 }); fs.renameSync(tmp, f); }

/** "Permitir desta vez": vale para aquela aba (webContents) e origem até ela fechar. */
const destaVez = new Set<string>();
const pendentes = new Map<string, (d: Decisao | null) => void>();
let seq = 0;

/**
 * O macOS deixa o meu-bot usar a câmera, o microfone ou a localização? Pergunta na primeira vez. "bloqueado" = desligado
 * nos Ajustes; "sem-localizacao" = este build não tem o módulo que pede a localização (não há o que ligar nos Ajustes).
 */
async function liberadoNoMac(tipos: readonly TipoMidia[]): Promise<MotivoDoMac | null> {
  if (process.platform !== "darwin") return null;
  for (const t of tipos) {
    if (t === "localizacao") { const a = await autorizacaoDeLocalizacao(); if (a !== "liberada") return a === "indisponivel" ? "sem-localizacao" : "bloqueado"; continue; }
    const m = t === "camera" ? "camera" : "microphone";
    const st = systemPreferences.getMediaAccessStatus(m);
    if (st === "granted") continue;
    if (st === "not-determined") { if (!(await systemPreferences.askForMediaAccess(m))) return "bloqueado"; continue; }
    return "bloqueado";
  }
  return null;
}

/** Já está liberado sem perguntar (para o check handler do Electron). */
export function permissaoJaDada(host: string, wcId: number, origem: string, tipos: readonly TipoMidia[]): boolean {
  return decisaoGuardada(ler(host), origem, tipos) === "permitir" || tipos.every((t) => destaVez.has(`${wcId}|${origem}|${t}`));
}

/** O que responder a `navigator.permissions.query` da página: a escolha guardada, a "desta vez", ou "perguntar". */
export function estadoDaPermissao(host: string, wcId: number, url: string, nome: unknown): "permitir" | "negar" | "perguntar" {
  return estadoDaConsulta(ler(host), url, nome, (origem, tipo) => destaVez.has(`${wcId}|${origem}|${tipo}`));
}

export async function pedirPermissao(host: string, win: BrowserWindow | null, wcId: number, origem: string, tipos: TipoMidia[]): Promise<boolean> {
  const guardada = decisaoGuardada(ler(host), origem, tipos);
  if (guardada === "negar") return false;
  if (guardada === "permitir" || tipos.every((t) => destaVez.has(`${wcId}|${origem}|${t}`))) return liberar(win, origem, tipos);
  if (win === null || win.isDestroyed()) return false;
  const id = `p${++seq}`;
  const resposta = await new Promise<Decisao | null>((resolve) => {
    pendentes.set(id, resolve);
    win.webContents.send("browser:permissao", { id, origem, tipos, texto: `${new URL(origem).host} quer usar ${nomeTipos(tipos)}` });
    setTimeout(() => { if (pendentes.delete(id)) { resolve(null); if (!win.isDestroyed()) win.webContents.send("browser:permissao", { id, origem, tipos, texto: "", fechar: true }); } }, 120_000).unref();
  });
  if (resposta === null || resposta === "nunca") { if (resposta === "nunca") gravar(host, guardar(ler(host), origem, tipos, "nunca")); return false; }
  if (resposta === "sempre") gravar(host, guardar(ler(host), origem, tipos, "sempre"));
  else for (const t of tipos) destaVez.add(`${wcId}|${origem}|${t}`);
  return liberar(win, origem, tipos);
}
async function liberar(win: BrowserWindow | null, origem: string, tipos: TipoMidia[]): Promise<boolean> {
  const motivo = await liberadoNoMac(tipos);
  if (motivo === null) return true;
  if (win !== null && !win.isDestroyed()) win.webContents.send("browser:permissao", { id: `m${++seq}`, origem, tipos, texto: avisoDoMac(tipos, app.getName(), motivo), aviso: true });
  return false;
}
/** A janela respondeu ao balão. */
export function responderPermissao(id: string, d: Decisao): void { const r = pendentes.get(id); if (r !== undefined) { pendentes.delete(id); r(d); } }
/** Esquece o que foi decidido para uma origem (ou todas) nesta máquina. */
export function esquecerPermissoes(host: string, origem?: string): void { gravar(host, origem === undefined ? {} : esquecer(ler(host), origem)); for (const k of [...destaVez]) if (origem === undefined || k.includes(`|${origem}|`)) destaVez.delete(k); }
export function esquecerAba(wcId: number): void { for (const k of [...destaVez]) if (k.startsWith(`${wcId}|`)) destaVez.delete(k); }
