/**
 * "O Claude responde nesta máquina?": a regra, num lugar só.
 *
 * Responde quando há o login padrão (`~/.claude.json` com `oauthAccount`), o Claude Code Global do admin
 * (`claude-global.json` com a chave) **ou alguma conta adicionada pronta**: uma conta isolada do tutorial 2
 * (`contas-claude/<id>/home`), logada e ligada no registro (`contas-claude.json`). É o que o backend chama de conta
 * `ativa` e `logada` (contas-claude.js), e é ela que o rodízio escolhe.
 *
 * Antes disto as sondas só olhavam o login padrão e o Global. Quem saía do login padrão e ficava com dez contas no
 * rodízio (o "Sair" do cartão deixa as outras no lugar) via "Claude Code · deslogado" na lateral, o tutorial 1 de
 * volta a pendente, "backend no ar, mas o Claude Code está deslogado" no seletor e "deslogado" no suporte, com o
 * Claude respondendo normalmente.
 *
 * Duas formas da mesma regra: o trecho de shell (máquina por SSH: POSIX, roda em sh, bash e zsh, sem python) e
 * `contasProntasEm` (este Mac, direto no disco). Pasta sem registro não conta (sobra de uma conta removida), nem conta
 * desligada (`ativa: false`), nem a que ficou com o login pela metade.
 */
import fs from "node:fs";
import path from "node:path";
import type { ClaudeAuthInfo } from "../../shared/ipc";

const ID_DA_CONTA_RE = /^c-[a-f0-9]{8}$/;

/**
 * Conta as contas adicionadas prontas e deixa o número em `$MBC_N`. O registro é JSON com recuo, um campo por linha
 * (o backend grava assim, e o teste usa o backend de verdade): a conta começa na linha do `"id"` dela e vai até a
 * primeira linha que é só `}`; `"ativa": false` no meio = desligada. Ler por linha, e não por um padrão no texto
 * inteiro, deixa de fora o que a pessoa escreveu no rótulo. As pastas são listadas com `ls | grep`, não com um padrão
 * do shell: no zsh um padrão sem arquivo é erro. As variáveis levam o prefixo `MBC_` porque o trecho entra em scripts
 * maiores (a sondagem da máquina, o do WhatsApp), que têm as deles.
 */
export const CONTAS_PRONTAS_SH = String.raw`MBC_B="$HOME/.local/share/meu-bot"; MBC_N=0; for mbc_c in $(ls "$MBC_B/contas-claude" 2>/dev/null | grep -E '^c-[a-f0-9]{8}$'); do mbc_d="$MBC_B/contas-claude/$mbc_c/home"; { grep -q '"oauthAccount"' "$mbc_d/.claude.json" 2>/dev/null || [ -s "$mbc_d/.credentials.json" ]; } || continue; if [ "$(awk -v id="$mbc_c" '$0 ~ "^ *\"id\": \"" id "\",?$" { f = 1; next } f && /^ *"ativa": false,?$/ { print "off"; exit } f && /^ *[}],?$/ { print "on"; exit }' "$MBC_B/contas-claude.json" 2>/dev/null)" = on ]; then MBC_N=$((MBC_N+1)); fi; done`;

/** Imprime `contas=N` (a consulta do login, `claudeAuthInfo`). */
export const CONTAS_PRONTAS_ECHO_SH = `${CONTAS_PRONTAS_SH}; echo "contas=$MBC_N"`;

/**
 * Condição de shell: verdadeira quando o Claude responde nesta conta da máquina. `comCredencial`: aceita também o
 * `~/.claude/.credentials.json` do login padrão (o agente do WhatsApp pelo OpenClaw já aceitava).
 */
export const claudeRespondeSh = (comCredencial = false): string =>
  `{ ${CONTAS_PRONTAS_SH}; ${comCredencial ? `[ -s "$HOME/.claude/.credentials.json" ] || ` : ""}grep -q '"oauthAccount"' "$HOME/.claude.json" 2>/dev/null || grep -q '"chave"' "$HOME/.local/share/meu-bot/claude-global.json" 2>/dev/null || [ "$MBC_N" -gt 0 ]; }`;

/** A linha da sondagem da máquina (hostProbe.ts): `login=1` quando o Claude responde. */
export const CLAUDE_LOGIN_SH = `${claudeRespondeSh()} && echo login=1 || echo login=0`;

const lerTexto = (f: string): string | null => { try { return fs.readFileSync(f, "utf8"); } catch { return null; } };

/** As contas adicionadas prontas na pasta de um usuário (a mesma regra do shell acima), para este Mac. */
export function contasProntasEm(home: string): number {
  const base = path.join(home, ".local", "share", "meu-bot");
  let registro: unknown = null;
  try { registro = JSON.parse(lerTexto(path.join(base, "contas-claude.json")) ?? "null"); } catch { return 0; }
  const contas = registro !== null && typeof registro === "object" && Array.isArray((registro as { contas?: unknown }).contas) ? (registro as { contas: unknown[] }).contas : [];
  let pastas: string[] = [];
  try { pastas = fs.readdirSync(path.join(base, "contas-claude")); } catch { return 0; }
  let n = 0;
  for (const id of pastas) {
    if (!ID_DA_CONTA_RE.test(id)) continue;
    const conta = contas.find((c): c is { id: string; ativa?: unknown } => c !== null && typeof c === "object" && (c as { id?: unknown }).id === id);
    if (conta === undefined || conta.ativa === false) continue;
    const pasta = path.join(base, "contas-claude", id, "home");
    const logada = (lerTexto(path.join(pasta, ".claude.json")) ?? "").includes("\"oauthAccount\"") || (lerTexto(path.join(pasta, ".credentials.json")) ?? "") !== "";
    if (logada) n += 1;
  }
  return n;
}

/**
 * Lê a saída da consulta do login (`claudeAuthInfo`): o JSON do `claude auth status`, depois `__EMAIL__` e o e-mail,
 * `__GLOBAL__` e a marca do Global, `__CONTAS__` e `contas=N`. `contasLocais`: este Mac conta as dele no disco e não
 * manda o último trecho. Saída que não se entende (a máquina não respondeu) é "deslogado", como sempre foi.
 */
export function lerAuthInfo(out: string, contasLocais: number | null = null): ClaudeAuthInfo {
  const [statusPart, resto] = out.split("__EMAIL__");
  const [emailPart, depois] = (resto ?? "").split("__GLOBAL__");
  const [globalPart, contasPart] = (depois ?? "").split("__CONTAS__");
  let loggedIn = false;
  try { loggedIn = (JSON.parse(statusPart ?? "") as { loggedIn?: unknown }).loggedIn === true; } catch { /* sem o JSON do status: deslogado */ }
  const email = (emailPart ?? "").trim();
  // Global do admin: a máquina responde pela conta do root mesmo sem login próprio. Sem e-mail: a conta é do admin.
  if (/^GLOBAL=1\b/m.test(globalPart ?? "")) return { loggedIn: true, email: null, global: true };
  const lido = /^contas=(\d{1,3})\s*$/m.exec(contasPart ?? "");
  const contas = contasLocais ?? (lido === null ? 0 : Number(lido[1]));
  return { loggedIn, email: /^[^@\s]+@[^@\s]+$/.test(email) ? email : null, ...(contas > 0 ? { contas } : {}) };
}
