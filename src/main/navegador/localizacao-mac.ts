/**
 * A autorização de localização do macOS. O Chromium lê a posição pelo CoreLocation, mas o Electron nunca pede a
 * autorização: sem isto o macOS não pergunta e o site espera até o tempo esgotar. Quem pede é o módulo nativo
 * Resources/localizacao.node (scripts/nativo/localizacao.m), que só vê e pede a autorização; nunca lê a posição.
 * A regra (quando pedir, quanto esperar) está em localizacao-mac-core.ts.
 */
import path from "node:path";
import { log } from "../maquina/tunnel";
import { autorizacaoDoMac, umaPorVez, type Autorizacao, type Nativo } from "./localizacao-mac-core";

let nativo: Nativo | null | undefined;
function carregar(): Nativo | null {
  if (nativo === undefined) {
    try { nativo = require(path.join(process.resourcesPath, "localizacao.node")) as Nativo; }
    catch (e) { nativo = null; log(`[navegador] localização do macOS indisponível: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return nativo;
}

/** O macOS deixa o app usar a localização? Pergunta na primeira vez (espera até 2 min) e diz por que não, quando não. */
export const autorizacaoDeLocalizacao: () => Promise<Autorizacao> = umaPorVez(() => autorizacaoDoMac(carregar(), () => new Promise((r) => setTimeout(r, 250))));
