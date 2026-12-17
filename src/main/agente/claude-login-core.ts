/**
 * Os comandos do `claude auth login` numa máquina remota (parte pura de claudeLogin.ts).
 *
 * O login roda por SSH sem terminal e fica esperando o código que a pessoa cola. Se ela desiste, fecha o app ou o
 * computador dorme, o SSH daqui morre, mas o `claude auth login` de lá não: ele não sai com o fim da entrada. Em
 * 16 dez 2026 a máquina compartilhada tinha 16 deles rodando, alguns havia dias (um usuário tentou nove vezes). O
 * "Cancelar" do app só mandava SIGTERM ao ssh local.
 *
 * Três amarras, todas na máquina:
 * - cada tentativa grava o próprio pid num arquivo (conta + marca da tentativa), e o cancelamento encerra esse pid;
 * - um login novo da mesma conta encerra antes a sobra do anterior;
 * - onde existe `timeout`, o login tem teto: sai sozinho mesmo que ninguém o cancele.
 * Antes de encerrar, o pid é conferido (`ps`): só morre se ainda for um `auth login`; pid reusado fica em paz.
 */
import { createHash } from "node:crypto";

/** Pasta de uma conta isolada (CLAUDE_CONFIG_DIR): absoluta e só com caracteres seguros para ir num comando por SSH. */
export const CONFIG_DIR_RE = /^\/[A-Za-z0-9._\/-]{1,300}$/;
/** O app desiste do login em 10 min (claudeLogin.ts); a máquina, um minuto depois, para o app sempre falar primeiro. */
export const LOGIN_TETO_S = 660;

/** A marca de uma tentativa de login, criada pelo app: o cancelamento encerra aquela tentativa, não a seguinte. */
export const MARCA_RE = /^[a-f0-9]{16}$/;

/** A parte do nome do arquivo de pid que diz a conta: a padrão, ou a pasta da conta isolada (sem levá-la ao comando). */
export function idDoLogin(configDir?: string): string {
  if (configDir === undefined) return "padrao";
  if (!CONFIG_DIR_RE.test(configDir)) throw new Error("pasta da conta inválida");
  return createHash("sha256").update(configDir).digest("hex").slice(0, 16);
}
const marcaValida = (marca: string): string => { if (!MARCA_RE.test(marca)) throw new Error("marca do login inválida"); return marca; };
const PASTA = `D="$HOME/.local/share/meu-bot"`;
/** Encerra o login anotado em `$P`, se o pid ainda for de um `auth login`, e apaga a anotação. POSIX: sh, bash ou zsh. */
const ENCERRAR_ANOTADO = `p=$(cat "$P" 2>/dev/null); case "$p" in ''|*[!0-9]*) ;; *) if ps -o command= -p "$p" 2>/dev/null | grep -q 'auth login'; then kill "$p" 2>/dev/null; fi ;; esac; rm -f "$P"`;

/**
 * O que roda na máquina para o login (depois do PATH e do CLAUDE_CONFIG_DIR): encerra as sobras desta conta, anota o
 * pid desta tentativa e troca o shell pelo `claude auth login` (com teto, onde há `timeout`). O `exec` mantém o pid
 * anotado. As sobras são listadas com `ls | grep`, não com um padrão do shell: no zsh um padrão sem arquivo é erro.
 */
export function comandoLogin(marca: string, configDir?: string): string {
  const id = idDoLogin(configDir);
  return [
    PASTA,
    `mkdir -p "$D"`,
    `for f in $(ls "$D" 2>/dev/null | grep '^claude-login-${id}-[a-f0-9]*\.pid$'); do P="$D/$f"; ${ENCERRAR_ANOTADO}; done`,
    `echo $$ > "$D/claude-login-${id}-${marcaValida(marca)}.pid"`,
    `if command -v timeout >/dev/null 2>&1; then exec timeout -k 5 ${LOGIN_TETO_S} claude auth login 2>&1; else exec claude auth login 2>&1; fi`,
  ].join("; ");
}
/**
 * O que roda na máquina quando a pessoa cancela (ou o prazo do app acaba): encerra só a tentativa `marca`. Quem
 * cancela e abre outro login em seguida não derruba o novo, mesmo que este comando chegue depois dele.
 */
export function comandoEncerrarLogin(marca: string, configDir?: string): string {
  return [PASTA, `P="$D/claude-login-${idDoLogin(configDir)}-${marcaValida(marca)}.pid"`, ENCERRAR_ANOTADO, "true"].join("; ");
}
