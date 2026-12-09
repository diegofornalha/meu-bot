/**
 * Onde fica o backend do meu-bot numa máquina, sem depender do agente que roda o WhatsApp lá (Hermes, OpenClaw,
 * PicoClaw). Instalações novas vão para a pasta própria (`~/.local/share/meu-bot/backend`, ao lado da licença e
 * do CRM). A pasta herdada (`~/.hermes/agente-rene/backend-sdk-claude`) continua valendo onde o backend do
 * meu-bot já foi instalado nela, mas só quando o `server.js` de lá é o nosso: na grokbot-1 essa pasta é o backend
 * original do Hermes (app.js, services/), que o app não deve nem contar como instalado nem tocar. Puro: o trecho
 * de shell é testado com bash num HOME de mentira.
 */
export const BACKEND_DIR_CANONICAL = "$HOME/.local/share/meu-bot/backend";
export const BACKEND_DIR_LEGACY = "$HOME/.hermes/agente-rene/backend-sdk-claude";
/** Rota que só o server.js do meu-bot tem (backend-colima); o do Hermes não. */
export const BACKEND_MARK = "meu-bot/hello";

/**
 * Trecho de shell (POSIX, `;` entre comandos) que deixa em `$BD` a pasta do backend do meu-bot e em `$FOREIGN` 1 quando
 * a pasta herdada tem o server.js de outro backend. Sem backend nenhum, `$BD` é a pasta própria (onde instalar).
 */
export const BACKEND_DIR_SH = [
  `BD=""; FOREIGN=0`,
  `if [ -f "${BACKEND_DIR_CANONICAL}/server.js" ]; then BD="${BACKEND_DIR_CANONICAL}"`,
  `elif [ -f "${BACKEND_DIR_LEGACY}/server.js" ]; then if grep -q "${BACKEND_MARK}" "${BACKEND_DIR_LEGACY}/server.js" 2>/dev/null; then BD="${BACKEND_DIR_LEGACY}"; else FOREIGN=1; fi; fi`,
  `[ -n "$BD" ] || BD="${BACKEND_DIR_CANONICAL}"`,
].join("; ");

/** Trecho de shell que imprime, do `.env` do backend, as linhas da chave (`nomeDaChave=`) e da porta (`PORT=`). */
export const backendEnvSh = (nomeDaChave: string): string => `${BACKEND_DIR_SH}; grep -E '^(${nomeDaChave}|PORT)=' "$BD/.env" 2>/dev/null`;

/**
 * Lê a saída do `backendEnvSh`: a chave do backend e a porta em que ele escuta. A primeira linha de cada nome vale,
 * como no `server.js` de lá. `porta` é null quando o `.env` não tem `PORT=` (ou tem lixo): quem chama fica com a
 * porta configurada no app. Numa máquina com várias contas cada backend tem a sua porta (8081, 8082…), e mandar a
 * chave de uma conta para a porta padrão cai no backend de outra, que responde "chave inválida".
 */
export function lerChaveEPorta(stdout: string, nomeDaChave: string): { chave: string; porta: number | null } {
  const valor = (nome: string): string => {
    const linha = stdout.split("\n").find((l) => l.startsWith(`${nome}=`)) ?? "";
    return linha.slice(nome.length + 1).trim().replace(/^["']|["']$/g, "").trim();
  };
  const p = valor("PORT");
  const n = /^\d{1,5}$/.test(p) ? Number(p) : 0;
  return { chave: valor(nomeDaChave), porta: n >= 1 && n <= 65535 ? n : null };
}
