/**
 * O que "este Mac" precisa para abrir e o app instala sozinho quando falta (parte pura): o Node, do tarball oficial
 * em ~/.local/node, e o Claude Code, do instalador oficial em ~/.local/bin. Os dois sem senha de administrador, nas
 * pastas onde o findNode e o findClaude (localBackend.ts) já procuram.
 */
import { MOTOR_NODE } from "./motor-versoes";

export type ArchMac = "arm64" | "x64";
export type Prerequisito = "node" | "claude";

/**
 * Tarball do Node para macOS, da mesma versão do backend das máquinas (MOTOR_NODE). sha256 e tamanho de
 * https://nodejs.org/dist/<versão>/SHASUMS256.txt: mudou o MOTOR_NODE, troque os dois aqui (o teste recusa sem).
 */
export const NODE_MAC: { versao: string; pacotes: Record<ArchMac, { sha256: string; bytes: number }> } = {
  versao: "v20.20.2",
  pacotes: {
    arm64: { sha256: "466e05f3477c20dfb723054dfebffe55bc74660ee77f612166fca121dacb65b6", bytes: 41_511_345 },
    x64: { sha256: "8be6f5e4bb128c82774f8a0b8d7a1cc1365a7977d9657cece0ca647b3fe04e61", bytes: 42_784_764 },
  },
};
/** A versão fixada aqui é a do backend: quem sobe o MOTOR_NODE sem trocar os sha256 quebra o teste, não o download. */
export const nodeMacEmDia = (): boolean => NODE_MAC.versao === MOTOR_NODE;

export const archMac = (arch: string): ArchMac | null => (arch === "arm64" || arch === "x64" ? arch : null);
export const urlNodeMac = (arch: ArchMac): string => `https://nodejs.org/dist/${NODE_MAC.versao}/node-${NODE_MAC.versao}-darwin-${arch}.tar.gz`;

/** O que instalar, na ordem: o Node primeiro (é o que impede o backend local de subir). */
export function oQueFalta(achado: { node: string | null; claude: string | null }): Prerequisito[] {
  return [...(achado.node === null ? ["node" as const] : []), ...(achado.claude === null ? ["claude" as const] : [])];
}

/**
 * Instala o Claude Code na conta em que roda (este Mac, ou a do alias por SSH): o instalador oficial
 * (claude.ai/install.sh) põe o binário em ~/.local/bin sem precisar de Node nem de root; idempotente (se já existe,
 * só confere a versão).
 */
export const CLAUDE_INSTALAR_SH = [
  `export PATH="$HOME/.local/bin:$PATH"`,
  `if command -v claude >/dev/null 2>&1; then echo "Claude Code já instalado: $(claude --version 2>/dev/null | head -1)"; exit 0; fi`,
  `command -v curl >/dev/null 2>&1 || { echo "esta máquina não tem curl; instale com: sudo apt install curl"; exit 2; }`,
  `echo "baixando o instalador oficial do Claude Code…"`,
  // pipefail: sem ele, um curl que falha (sem rede, HTTP 4xx/5xx) deixava o bash sair com 0 e o erro real se perdia.
  `set -o pipefail`,
  `curl -fsSL https://claude.ai/install.sh | bash 2>&1 || { echo "não deu para baixar ou rodar o instalador do Claude Code; confira a internet e tente de novo"; exit 4; }`,
  `command -v claude >/dev/null 2>&1 || [ -x "$HOME/.local/bin/claude" ] || { echo "o instalador terminou, mas não achei o claude em ~/.local/bin"; exit 3; }`,
  `echo "pronto: Claude Code instalado em ~/.local/bin; agora é Entrar no Claude Code"`,
].join("; ");
