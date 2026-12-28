/**
 * A autorização de localização do macOS. O Chromium lê a posição pelo CoreLocation, mas o Electron nunca pede a
 * autorização: sem isto o macOS não pergunta e o site espera até o tempo esgotar. Quem pede é o módulo nativo
 * Resources/localizacao.node (scripts/nativo/localizacao.m), que só vê e pede a autorização; nunca lê a posição.
 */
import path from "node:path";
import { log } from "../maquina/tunnel";

interface Nativo { estado(): number; pedir(): void }
let nativo: Nativo | null | undefined;
function carregar(): Nativo | null {
  if (nativo === undefined) {
    try { nativo = require(path.join(process.resourcesPath, "localizacao.node")) as Nativo; }
    catch (e) { nativo = null; log(`[navegador] localização do macOS indisponível: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return nativo;
}

let pedido: Promise<boolean> | null = null;
/** O macOS deixa o app usar a localização? Pergunta na primeira vez (espera até 2 min); false = negado ou sem resposta. */
export function localizacaoLiberadaNoMac(): Promise<boolean> {
  pedido ??= perguntar().finally(() => { pedido = null; });
  return pedido;
}
async function perguntar(): Promise<boolean> {
  const n = carregar();
  if (n === null) return false;
  if (n.estado() === 0) {
    n.pedir();
    for (let i = 0; i < 480 && n.estado() === 0; i++) await new Promise((r) => setTimeout(r, 250));
  }
  return n.estado() >= 3;
}
