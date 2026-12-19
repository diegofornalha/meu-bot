/**
 * Variante: admin. "Quem entra": as chaves SSH de cada conta da máquina (root incluído) e a autorização de admins por
 * box. Puro e testado; IO em acessos-admin.ts.
 *
 * Regra (decisão do dono em 18 dez 2026): o admin só entra no que o super admin autorizar. A autorização é imposta na
 * máquina, não na tela: uma linha por admin em `/etc/ssh/meu-bot-admin/<box>`, arquivo do root que a box lê mas não
 * muda, e que o sshd passa a consultar (`AuthorizedKeysFile … /etc/ssh/meu-bot-admin/%u`). Revogar é tirar a linha. O
 * arquivo fica em /etc/ssh, não em /etc/meu-bot: o sshd o lê como o usuário da conta, e /etc/meu-bot guarda segredos.
 *
 * A classe de uma chave vem do corpo dela (este Mac, admin inscrito) e, para cliente e entrega, do comentário, que o
 * dono da conta pode escrever como quiser: "cliente" aqui é o que a linha diz ser, não uma prova.
 */
import { createHash } from "node:crypto";
import type { ChaveDeAcesso, ClasseChave } from "../../shared/ipc";
import { ADMIN_KEY_OPTIONS, adminKeyComment, publicKeyBody } from "../suporte/support-code";
import { NOME_USUARIO_RE, PROTEGIDOS, RESERVADOS } from "./usuarios-core";

export const ADMIN_CHAVES_DIR = "/etc/ssh/meu-bot-admin";
export const ACESSOS_DROPIN = "/etc/ssh/sshd_config.d/01-meu-bot-admin-chaves.conf";
export const SENHA_DROPIN = "/etc/ssh/sshd_config.d/01-meu-bot.conf";
const SO_ROOT = `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }`;
/** O sshd lê os drop-ins? (Debian e Ubuntu trazem o Include no topo; sem ele o arquivo novo não valeria nada.) */
const TEM_INCLUDE = `[ -d /etc/ssh/sshd_config.d ] && grep -qiE '^[[:space:]]*Include[[:space:]]+/etc/ssh/sshd_config\\.d/' /etc/ssh/sshd_config`;
const RECARREGAR = `systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null`;
/** O sshd já consulta o arquivo do root de cada conta? */
const LIGADO_SH = `A=$(sshd -T 2>/dev/null | sed -n 's/^authorizedkeysfile //p'); case " $A " in *" ${ADMIN_CHAVES_DIR}/%u "*) LIGADO=1 ;; *) LIGADO=0 ;; esac`;

/** "tipo base64" de uma chave pública, como aparece numa linha do authorized_keys (opções antes, comentário depois). */
const CHAVE_NA_LINHA = /(?:^|\s)((?:ssh-ed25519|ssh-rsa|ssh-dss|ecdsa-sha2-nistp(?:256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com) [A-Za-z0-9+/]{20,}={0,3})(?:[ \t]+(.*))?$/;
/** O corpo que vai dentro de aspas simples num script: só o alfabeto do base64 e o tipo. */
const CORPO_RE = /^[a-z0-9@.-]+ [A-Za-z0-9+/]{20,}={0,3}$/;

/** Uma linha do authorized_keys: as opções, o corpo ("tipo base64") e o comentário; null = não é chave. */
export function lerLinhaDeChave(linha: string): { opcoes: string; corpo: string; comentario: string } | null {
  const m = CHAVE_NA_LINHA.exec(linha.trim());
  if (m === null) return null;
  return { opcoes: linha.trim().slice(0, m.index).trim(), corpo: m[1]!, comentario: (m[2] ?? "").trim().slice(0, 120) };
}

/** A impressão digital que o `ssh-keygen -l` e o journal do sshd mostram: `SHA256:<base64 sem =>`. */
export function impressaoDe(corpo: string): string {
  return `SHA256:${createHash("sha256").update(Buffer.from(corpo.split(" ")[1] ?? "", "base64")).digest("base64").replace(/=+$/, "")}`;
}

/**
 * Todas as chaves de todas as contas de login (root primeiro), numa viagem SSH, só leitura: `LIGADO=0|1` (o sshd
 * consulta o arquivo do root), `SENHA=yes|no`, `CONTA\t<nome>` e `CHAVE\t<conta>\t<conta|root>\t<base64 da linha>`.
 * A linha vai em base64 porque as opções têm aspas e espaços; a impressão digital é calculada aqui, sem ssh-keygen.
 */
export const ACESSOS_SH = `${SO_ROOT}
echo ROOT
${LIGADO_SH}; echo "LIGADO=$LIGADO"
echo "SENHA=$(sshd -T 2>/dev/null | sed -n 's/^passwordauthentication //p')"
{ printf 'root\\t/root\\n'; awk -F: '$3>=1000 && $3<60000 && $7 !~ /(nologin|false)$/ {print $1"\\t"$6}' /etc/passwd; } | while IFS="$(printf '\\t')" read -r n h; do
  printf 'CONTA\\t%s\\n' "$n"
  for f in "$h/.ssh/authorized_keys" "$h/.ssh/authorized_keys2" "${ADMIN_CHAVES_DIR}/$n"; do
    [ -f "$f" ] || continue
    case "$f" in "${ADMIN_CHAVES_DIR}/"*) o=root ;; *) o=conta ;; esac
    grep -vE '^[[:space:]]*(#|$)' "$f" | while IFS= read -r l; do printf 'CHAVE\\t%s\\t%s\\t%s\\n' "$n" "$o" "$(printf '%s' "$l" | base64 | tr -d '\\n')"; done
  done
done`;

export interface ChaveLida { origem: "root" | "conta"; opcoes: string; corpo: string; comentario: string; impressao: string }
export interface AcessosLidos { root: boolean; ligado: boolean; /** null = o sshd não disse. */ senha: boolean | null; contas: { conta: string; chaves: ChaveLida[] }[] }

/** Lê a saída do ACESSOS_SH. A mesma chave repetida no mesmo arquivo conta uma vez; linha que não é chave é ignorada. */
export function lerAcessos(out: string): AcessosLidos {
  if (!/^ROOT$/m.test(out)) return { root: false, ligado: false, senha: null, contas: [] };
  const contas = new Map<string, ChaveLida[]>();
  const contaOk = (n: string): boolean => n === "root" || NOME_USUARIO_RE.test(n);
  for (const l of out.split("\n")) {
    const c = l.split("\t");
    if (c[0] === "CONTA" && c[1] !== undefined && contaOk(c[1]) && !contas.has(c[1])) contas.set(c[1], []);
    if (c[0] !== "CHAVE" || c[1] === undefined || !contaOk(c[1]) || (c[2] !== "root" && c[2] !== "conta") || c[3] === undefined) continue;
    const lida = lerLinhaDeChave(Buffer.from(c[3], "base64").toString("utf8"));
    if (lida === null) continue;
    const lista = contas.get(c[1]) ?? [];
    const impressao = impressaoDe(lida.corpo);
    if (!lista.some((k) => k.impressao === impressao && k.origem === c[2])) lista.push({ origem: c[2], ...lida, impressao });
    contas.set(c[1], lista);
  }
  const senha = /^SENHA=(yes|no)$/m.exec(out)?.[1] ?? null;
  return { root: true, ligado: /^LIGADO=1$/m.test(out), senha: senha === null ? null : senha === "yes", contas: [...contas].map(([conta, chaves]) => ({ conta, chaves })) };
}

/** As chaves que o app reconhece sem olhar o comentário: as deste Mac e as dos admins inscritos (nome + pública). */
export interface Conhecidas { esteMac: readonly string[]; admins: readonly { nome: string; chave: string }[]; /** Das deste Mac, a que o app admin usa (~/.ssh/meu-bot-admin); as outras são as pessoais. Só muda o rótulo do selo. */ esteMacApp?: string | null }

/** De quem é a chave. Este Mac vence admin inscrito (o super admin está na lista de admins com a chave deste Mac). */
export function classificar(k: Pick<ChaveLida, "corpo" | "comentario">, c: Conhecidas): { classe: ClasseChave; admin: string | null } {
  if (c.esteMac.some((p) => publicKeyBody(p) === k.corpo)) return { classe: "voce", admin: null };
  const a = c.admins.find((x) => publicKeyBody(x.chave) === k.corpo);
  if (a !== undefined) return { classe: "admin", admin: a.nome };
  if (/^meu-bot-cliente:/.test(k.comentario)) return { classe: "cliente", admin: null };
  if (/^meu-bot-(entrega|ponte-local|auditoria:[\w.-]+)$/.test(k.comentario)) return { classe: "entrega", admin: null };
  return { classe: "desconhecida", admin: null };
}

/** A visão de uma conta para a tela: cada chave com a classe; a mesma chave nos dois arquivos aparece como a do root. */
export function chavesDaConta(chaves: readonly ChaveLida[], c: Conhecidas): ChaveDeAcesso[] {
  const out: ChaveDeAcesso[] = [];
  for (const k of [...chaves].sort((a, b) => (a.origem === b.origem ? 0 : a.origem === "root" ? -1 : 1))) {
    if (out.some((x) => x.impressao === k.impressao)) continue;
    const de = classificar(k, c);
    const doApp = c.esteMacApp != null && publicKeyBody(c.esteMacApp) === k.corpo;
    out.push({ impressao: k.impressao, comentario: k.comentario, origem: k.origem, ...de, desteMac: de.classe !== "voce" ? null : doApp ? "app" : "pessoal" });
  }
  const ordem: Record<ClasseChave, number> = { voce: 0, admin: 1, cliente: 2, entrega: 3, desconhecida: 4 };
  return out.sort((a, b) => ordem[a.classe] - ordem[b.classe]);
}

/** Box em que um admin pode ser autorizado: conta comum com nome de usuário válido (nunca root, sistema ou protegida). */
export function contaAutorizavel(conta: string): boolean {
  return NOME_USUARIO_RE.test(conta) && !RESERVADOS.has(conta) && !PROTEGIDOS.has(conta);
}
const corpoSeguro = (chave: string): string => {
  const corpo = publicKeyBody(chave);
  if (corpo === null || !CORPO_RE.test(corpo)) throw new Error("chave pública inválida");
  return corpo;
};
const contaSegura = (conta: string): string => { if (conta !== "root" && !NOME_USUARIO_RE.test(conta)) throw new Error("conta inválida"); return conta; };

/**
 * Liga a autorização por box: cria a pasta do root e acrescenta o arquivo dela ao `AuthorizedKeysFile` que o sshd já
 * usa (o valor atual fica; o drop-in `01-` vem antes dos outros, e no sshd vale a primeira ocorrência). Confere com
 * `sshd -t` antes do reload (que não derruba sessão) e com `sshd -T` depois; se não pegou, desfaz. Refazível.
 * Saída: `ACESSOS=ok ja|novo` ou `ERRO=<motivo>`.
 */
export function acessosLigarSh(): string {
  return `${SO_ROOT}
command -v sshd >/dev/null 2>&1 || { echo "ERRO=esta máquina não tem o sshd no PATH do root"; exit 0; }
install -d -m 755 -o root -g root ${ADMIN_CHAVES_DIR}
${LIGADO_SH}
if [ "$LIGADO" = 1 ]; then echo "ACESSOS=ok ja"; exit 0; fi
${TEM_INCLUDE} || { echo "ERRO=o sshd desta máquina não lê /etc/ssh/sshd_config.d (falta o Include no sshd_config)"; exit 0; }
[ -n "$A" ] || A=".ssh/authorized_keys .ssh/authorized_keys2"
F=${ACESSOS_DROPIN}
printf '%s\\n' "# meu-bot: cada admin entra só nas contas em que o super admin o autorizou (uma linha por admin em ${ADMIN_CHAVES_DIR}/<conta>, arquivo do root)." "AuthorizedKeysFile $A ${ADMIN_CHAVES_DIR}/%u" > "$F"
chmod 644 "$F"; chown root:root "$F"
if ! sshd -t 2>/dev/null; then rm -f "$F"; echo "ERRO=o sshd recusou a configuração nova; nada mudou"; exit 0; fi
${RECARREGAR} || { rm -f "$F"; echo "ERRO=não consegui recarregar o sshd; nada mudou"; exit 0; }
sleep 1
${LIGADO_SH}
if [ "$LIGADO" = 1 ]; then echo "ACESSOS=ok novo"; else rm -f "$F"; ${RECARREGAR}; echo "ERRO=o sshd não passou a ler ${ADMIN_CHAVES_DIR}; desfiz"; fi`;
}

/**
 * SSH só por chave: desliga a senha e o teclado interativo e deixa o root entrar só por chave. Só roda se uma das
 * chaves deste Mac (`chavesDesteMac`, os corpos das públicas) está no authorized_keys do root: outra chave lá (a de
 * entrega, a de outro admin) não serve, porque sem a senha este Mac ficaria de fora. `sshd -t` antes do reload;
 * desfaz se não pegou. Saída: `SSHCHAVE=ok ja|novo` ou `ERRO=<motivo>`.
 */
export function senhaDesligarSh(chavesDesteMac: readonly string[]): string {
  const meus = chavesDesteMac.map(corpoSeguro);
  return `${SO_ROOT}
command -v sshd >/dev/null 2>&1 || { echo "ERRO=esta máquina não tem o sshd no PATH do root"; exit 0; }
if [ "$(sshd -T 2>/dev/null | sed -n 's/^passwordauthentication //p')" = no ]; then echo "SSHCHAVE=ok ja"; exit 0; fi
MEU=0; for K in ${meus.map((k) => `'${k}'`).join(" ")}; do for A in /root/.ssh/authorized_keys /root/.ssh/authorized_keys2; do grep -v '^[[:space:]]*#' "$A" 2>/dev/null | grep -qF -- "$K" && MEU=1; done; done
[ "$MEU" = 1 ] || { echo "ERRO=a chave deste Mac não está no root: sem a senha você não entraria mais"; exit 0; }
${TEM_INCLUDE} || { echo "ERRO=o sshd desta máquina não lê /etc/ssh/sshd_config.d (falta o Include no sshd_config)"; exit 0; }
F=${SENHA_DROPIN}
printf '%s\\n' "# meu-bot: SSH só por chave. Vem antes do 50-cloud-init.conf, que ligava a senha. Para voltar, apague este arquivo e recarregue o sshd." "PasswordAuthentication no" "KbdInteractiveAuthentication no" "PermitRootLogin prohibit-password" > "$F"
chmod 600 "$F"; chown root:root "$F"
if ! sshd -t 2>/dev/null; then rm -f "$F"; echo "ERRO=o sshd recusou a configuração nova; nada mudou"; exit 0; fi
${RECARREGAR} || { rm -f "$F"; echo "ERRO=não consegui recarregar o sshd; nada mudou"; exit 0; }
sleep 1
if [ "$(sshd -T 2>/dev/null | sed -n 's/^passwordauthentication //p')" = no ]; then echo "SSHCHAVE=ok novo"; else rm -f "$F"; ${RECARREGAR}; echo "ERRO=o sshd continua aceitando senha (outra regra vence a nossa); desfiz"; fi`;
}

/** Função de shell `tirar <arquivo>`: tira de um authorized_keys as linhas com o corpo `$K`, com cópia antes; soma em `$T`. */
const TIRAR_FN = (copia: boolean): string => `tirar() { [ -f "$1" ] || return 0; grep -qF -- "$K" "$1" || return 0; ${copia ? `cp -p "$1" "$1.antes-$TS"; ` : ""}grep -vF -- "$K" "$1" > "$1.meu-bot.tmp" || true; cat "$1.meu-bot.tmp" > "$1"; rm -f "$1.meu-bot.tmp"; T=$((T+1)); }`;

/**
 * Autoriza um admin numa box: a linha dele entra no arquivo do root da conta (uma por admin, sem repetir) e a mesma
 * chave sai do authorized_keys da própria conta, para a autorização viver num lugar só. Recusa se o sshd ainda não
 * consulta o arquivo do root (o admin perderia a entrada que tinha). Saída: `AUTORIZADO=<conta>` ou `ERRO=<motivo>`.
 */
export function autorizarSh(conta: string, admin: { nome: string; chave: string }): string {
  if (!contaAutorizavel(conta)) throw new Error("só uma conta comum recebe um admin");
  const corpo = corpoSeguro(admin.chave);
  return `${SO_ROOT}
N='${conta}'; K='${corpo}'; T=0; TS=$(date +%Y%m%d-%H%M%S)
id "$N" >/dev/null 2>&1 || { echo "ERRO=não existe o usuário $N"; exit 0; }
if [ "$(id -u "$N")" -lt 1000 ] || id -nG "$N" | tr ' ' '\\n' | grep -qxE 'sudo|wheel|admin'; then echo "ERRO=o usuário $N é do sistema ou tem sudo"; exit 0; fi
${LIGADO_SH}
[ "$LIGADO" = 1 ] || { echo "ERRO=a autorização por box ainda não está ligada nesta máquina"; exit 0; }
install -d -m 755 -o root -g root ${ADMIN_CHAVES_DIR}
F=${ADMIN_CHAVES_DIR}/$N
touch "$F"; chown root:root "$F"; chmod 644 "$F"
grep -qF -- "$K" "$F" || printf '%s\\n' '${ADMIN_KEY_OPTIONS} ${corpo} ${adminKeyComment(admin.nome)}' >> "$F"
H=$(getent passwd "$N" | cut -d: -f6)
${TIRAR_FN(true)}
tirar "$H/.ssh/authorized_keys"; tirar "$H/.ssh/authorized_keys2"
echo "AUTORIZADO=$N"`;
}

/**
 * Tira uma chave (pelo corpo) das contas dadas: do arquivo do root de cada uma e do authorized_keys da própria conta
 * (com cópia `…antes-<data>` ao lado; o arquivo do root não ganha cópia e some quando fica vazio: a pasta dele só
 * tem contas com alguém autorizado). Com `root` na
 * lista, recusa se o root ficaria sem nenhuma chave. Saída: `REMOVIDAS=<quantos arquivos mudaram>` ou `ERRO=<motivo>`.
 */
export function tirarChaveSh(contas: readonly string[], chave: string): string {
  if (contas.length === 0) throw new Error("nenhuma conta");
  const corpo = corpoSeguro(chave);
  const lista = contas.map(contaSegura);
  return `${SO_ROOT}
K='${corpo}'; T=0; TS=$(date +%Y%m%d-%H%M%S)
${TIRAR_FN(true)}
tirar_root() { [ -f "$1" ] || return 0; grep -qF -- "$K" "$1" || return 0; grep -vF -- "$K" "$1" > "$1.meu-bot.tmp" || true; cat "$1.meu-bot.tmp" > "$1"; rm -f "$1.meu-bot.tmp"; [ -s "$1" ] || rm -f "$1"; T=$((T+1)); }
for N in ${lista.map((c) => `'${c}'`).join(" ")}; do
  H=$(getent passwd "$N" | cut -d: -f6); [ -n "$H" ] || continue
  if [ "$N" = root ] && ! grep -vF -- "$K" "$H/.ssh/authorized_keys" 2>/dev/null | grep -qE '^[^#]*(ssh-|ecdsa-|sk-)'; then echo "ERRO=o root ficaria sem nenhuma chave SSH"; exit 0; fi
  tirar "$H/.ssh/authorized_keys"; tirar "$H/.ssh/authorized_keys2"; tirar_root "${ADMIN_CHAVES_DIR}/$N"
done
echo "REMOVIDAS=$T"`;
}
