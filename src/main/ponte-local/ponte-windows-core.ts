/**
 * Ponte local no Windows, a parte pura. No Mac o isolamento é o sandbox-exec (ponte-core.ts); no Windows é uma distro
 * WSL só da ponte (`<app>-ponte`), separada da do "Este Windows":
 * - "pasta": sem automontagem dos discos e sem interop com o Windows (wsl.conf), e só a pasta escolhida montada em
 *   /pasta (drvfs). O usuário `ponte`, que é quem entra pelo SSH, não é root nem tem sudo: não monta mais nada.
 * - "completo": automontagem e interop ligados. Os discos aparecem em /mnt/<letra> e os programas do Windows rodam como
 *   a pessoa; a sessão começa na pasta escolhida.
 * O sshd da distro escuta em 127.0.0.1:<porta> (o Windows alcança pelo localhost do WSL) e o túnel leva à máquina pelo
 * `ssh -R` de sempre. O que segura tudo de pé é um wsl.exe filho do app lendo a entrada padrão: quando o app some, a
 * entrada fecha e o script derruba o sshd; desligar é `wsl --terminate`.
 *
 * Provado à mão no runner do GitHub (11 dez 2026, WSL 3.0.5, WSL2): subpasta com espaço montada por drvfs, escrita do
 * Linux aparecendo no Windows, /mnt/c vazio, sem interop, mount negado e sem sudo para o usuário comum.
 *
 * Os caminhos aqui são do Windows (C:\…). Sem Electron: testável com node --test.
 */
import type { Acesso } from "./ponte-core";
import { aspasSh } from "./ponte-core";

/** O usuário Linux da distro da ponte: é o `username` do ssh_connect do agente. */
export const USUARIO_PONTE = "ponte";
/** Onde a pasta escolhida aparece na distro no nível "pasta". */
export const PASTA_NA_PONTE = "/pasta";
/** Versão do preparo da distro (sobe quando o script muda: a abertura seguinte prepara de novo). */
export const VERSAO_PREPARO_PONTE = 1;
export const MARCA_PREPARO_PONTE = "/etc/meu-bot/ponte-preparo";
/** Pasta da configuração da ponte dentro da distro (só root grava). */
export const DIR_PONTE = "/etc/ssh/meu-bot-ponte";
/** Arquivo, na distro, com o caminho em que a sessão começa (o invólucro lê). */
export const ARQ_PASTA = "/etc/meu-bot/ponte-pasta";
/** O script que o wsl.exe guardião roda (gravado antes de cada subida). */
export const ARQ_LIGAR = "/etc/meu-bot/ponte-ligar.sh";
/** Nome que o sshd passa ao invólucro quando o pedido é SFTP. */
export const PEDIDO_SFTP_WIN = "meu-bot-ponte-sftp";

/** O nome da distro da ponte deste app. */
export const distroDaPonte = (nomeDoApp: string): string => `${nomeDoApp}-ponte`;

// ---- a pasta que a pessoa escolhe

/** Normaliza um caminho do Windows: barras invertidas, sem barra no fim (menos na raiz "C:\"). */
export function normalizarWin(p: string): string {
  let s = p.replace(/\//g, "\\");
  if (/^[A-Za-z]:\\?$/.test(s)) return `${s.slice(0, 2)}\\`;
  s = s.replace(/\\+$/, "");
  return s;
}
const igual = (a: string, b: string): boolean => normalizarWin(a).toLowerCase() === normalizarWin(b).toLowerCase();
/** `dentro` é `fora` ou está abaixo dela (sem diferença de maiúsculas, como o Windows). */
export function estaDentroWin(dentro: string, fora: string): boolean {
  const d = normalizarWin(dentro).toLowerCase(), f = normalizarWin(fora).toLowerCase();
  return d === f || d.startsWith(f.endsWith("\\") ? f : `${f}\\`);
}

export type PastaConferidaWin = { ok: true } | { ok: false; motivo: string };
const DO_SISTEMA_WIN = ["Windows", "Program Files", "Program Files (x86)", "ProgramData", "$Recycle.Bin", "System Volume Information", "Recovery", "PerfLogs"];
/**
 * A pasta pode ser a da ponte? `real` é o caminho real (fs.realpathSync.native). Recusa o que daria ao agente mais do
 * que "uma pasta de trabalho": um disco inteiro, a pasta pessoal inteira (ou o que a contém), AppData e as pastas
 * escondidas dela, o sistema, os dados do próprio app, o perfil de outra conta e caminhos de rede.
 */
export function conferirPastaWindows(real: string, c: { home: string; dadosDoApp: string }): PastaConferidaWin {
  const nao = (motivo: string): PastaConferidaWin => ({ ok: false, motivo });
  if (typeof real !== "string" || real === "") return nao("Escolha uma pasta deste computador.");
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(real)) return nao("O nome desta pasta tem um caractere que a ponte não aceita. Renomeie a pasta ou escolha outra.");
  if (/^\\\\/.test(real.replace(/\//g, "\\"))) return nao("Esta pasta é de outro computador da rede. Escolha uma pasta deste computador.");
  const p = normalizarWin(real);
  if (!/^[A-Za-z]:\\/.test(p)) return nao("Escolha uma pasta de um disco deste computador.");
  if (/^[A-Za-z]:\\$/.test(p)) return nao("Este é um disco inteiro: o Claude alcançaria tudo. Escolha uma pasta de trabalho dentro dele.");
  const home = normalizarWin(c.home);
  if (igual(p, home)) return nao("Esta é a sua pasta pessoal inteira (documentos, fotos, senhas guardadas pelos programas). Escolha uma pasta dentro dela, só com o trabalho que o Claude vai fazer.");
  if (estaDentroWin(home, p)) return nao("Esta pasta contém a sua pasta pessoal inteira. Escolha uma pasta dentro dela.");
  if (estaDentroWin(p, `${home}\\AppData`)) return nao("A pasta AppData guarda as configurações e os dados dos seus programas. Escolha uma pasta de trabalho fora dela.");
  if (estaDentroWin(p, home) && p.slice(home.length + 1).startsWith(".")) return nao("Pastas escondidas da sua pasta pessoal (como .ssh) guardam chaves e configurações. Escolha uma pasta de trabalho.");
  if (estaDentroWin(p, c.dadosDoApp) || estaDentroWin(c.dadosDoApp, p)) return nao("Esta pasta é dos dados do próprio app. Escolha uma pasta de trabalho.");
  const disco = p.slice(0, 3);
  const usuarios = `${disco}Users`;
  if (igual(p, usuarios)) return nao("Esta pasta contém as pastas pessoais de todas as contas deste computador. Escolha uma pasta de trabalho.");
  if (estaDentroWin(p, usuarios) && !estaDentroWin(p, home) && !estaDentroWin(p, `${usuarios}\\Public`)) return nao("Esta pasta é de outra conta deste computador. Escolha uma pasta sua.");
  for (const s of DO_SISTEMA_WIN) if (estaDentroWin(p, `${disco}${s}`)) return nao(`${disco}${s} é uma pasta do sistema. Escolha uma pasta de trabalho sua.`);
  return { ok: true };
}

/**
 * Onde a sessão começa, dentro da distro: no nível "pasta", sempre /pasta (é só ela que existe); no "completo", o
 * mesmo lugar pela automontagem (C:\Users\ana\proj → /mnt/c/Users/ana/proj).
 */
export function pastaNaDistro(real: string, acesso: Acesso): string {
  if (acesso !== "completo") return PASTA_NA_PONTE;
  const p = normalizarWin(real);
  const m = /^([A-Za-z]):\\(.*)$/.exec(p);
  if (m === null) throw new Error("ponte: pasta fora de um disco");
  const resto = (m[2] as string).split("\\").filter((x) => x !== "").join("/");
  return `/mnt/${(m[1] as string).toLowerCase()}${resto === "" ? "" : `/${resto}`}`;
}

// ---- arquivos da distro

/** O /etc/wsl.conf da distro em cada nível. Vale na próxima partida da distro (o ligar faz `wsl --terminate` antes). */
export function wslConfDaPonte(acesso: Acesso): string {
  const livre = acesso === "completo";
  return [
    "# Gerado pelo meu-bot (ponte local). Não edite: o app regrava a cada ligar.",
    "[automount]",
    `enabled = ${livre ? "true" : "false"}`,
    "mountFsTab = false",
    "[interop]",
    `enabled = ${livre ? "true" : "false"}`,
    // No completo, cmd.exe e explorer.exe pelo nome (as regras do agente usam assim); no nível pasta, nada do Windows.
    `appendWindowsPath = ${livre ? "true" : "false"}`,
    "[boot]",
    "systemd = false",
    "[user]",
    `default = ${USUARIO_PONTE}`,
    "",
  ].join("\n");
}

const portaOk = (n: number): boolean => Number.isInteger(n) && n >= 1024 && n <= 65535;
/** sshd_config da ponte, na distro. Só 127.0.0.1, só a chave do agente, só o usuário `ponte`, tudo pelo invólucro. */
export function sshdConfigPonteWin(porta: number): string {
  if (!portaOk(porta)) throw new Error("ponte: porta local inválida");
  return [
    "# Gerado pelo meu-bot (ponte local do Windows). Não edite: o app regrava a cada ligar.",
    `Port ${porta}`,
    "ListenAddress 127.0.0.1",
    `HostKey ${DIR_PONTE}/host_ed25519`,
    "PidFile /run/meu-bot-ponte-sshd.pid",
    `AuthorizedKeysFile ${DIR_PONTE}/authorized_keys`,
    `AllowUsers ${USUARIO_PONTE}`,
    "PubkeyAuthentication yes",
    "PasswordAuthentication no",
    "KbdInteractiveAuthentication no",
    "PermitRootLogin no",
    "UsePAM no",
    "StrictModes yes",
    "PermitUserEnvironment no",
    "AllowTcpForwarding no",
    "AllowStreamLocalForwarding no",
    "AllowAgentForwarding no",
    "GatewayPorts no",
    "X11Forwarding no",
    "PermitTunnel no",
    "ClientAliveInterval 30",
    `ForceCommand ${DIR_PONTE}/involucro.sh`,
    `Subsystem sftp ${PEDIDO_SFTP_WIN}`,
    "",
  ].join("\n");
}

/** O invólucro: toda sessão entra na pasta e roda o pedido no bash; SFTP preso à pasta. */
export function involucroPonteWin(): string {
  return `#!/bin/bash
# Gerado pelo meu-bot (ponte local do Windows). Toda sessão que chega pela ponte passa por aqui.
P=$(cat ${ARQ_PASTA} 2>/dev/null)
[ -n "$P" ] && [ -d "$P" ] || { echo "ponte: a pasta da ponte não está montada" >&2; exit 97; }
cd "$P" || { echo "ponte: não consegui entrar na pasta" >&2; exit 97; }
export HOME=/home/${USUARIO_PONTE}
# Acesso completo (o C: montado): os programas do Windows pelo nome. O WSL só acrescenta esse PATH nas sessões do
# wsl.exe, não nas que chegam pelo sshd. No nível pasta não existe /mnt/c e nada muda.
W=/mnt/c/Windows
[ -d "$W/System32" ] && export PATH="$PATH:$W/System32:$W:$W/System32/WindowsPowerShell/v1.0"
if [ -n "\${SSH_ORIGINAL_COMMAND:-}" ]; then
  if [ "$SSH_ORIGINAL_COMMAND" = "${PEDIDO_SFTP_WIN}" ]; then exec /usr/lib/openssh/sftp-server -d "$P"; fi
  exec /bin/bash -c "$SSH_ORIGINAL_COMMAND"
fi
exec /bin/bash -il
`;
}

/**
 * Preparo da distro, como root (uma vez, e de novo quando VERSAO_PREPARO_PONTE sobe): pacotes, o usuário `ponte` sem
 * sudo, a chave de host (só root lê), o invólucro e a marca. Termina com "preparo-ok".
 */
export function scriptPreparoPonte(): string {
  return `set -e
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq --no-install-recommends openssh-server openssh-sftp-server git python3 curl ca-certificates >/dev/null
for u in ssh.socket ssh.service; do systemctl disable --now "$u" >/dev/null 2>&1 || true; done
id -u ${USUARIO_PONTE} >/dev/null 2>&1 || useradd -m -s /bin/bash ${USUARIO_PONTE}
# Sem senha, mas não travada: com UsePAM no o sshd recusa até a chave de uma conta travada ("!", o padrão do useradd).
usermod -p '*' ${USUARIO_PONTE}
for g in sudo admin wheel adm; do gpasswd -d ${USUARIO_PONTE} "$g" >/dev/null 2>&1 || true; done
rm -f /etc/sudoers.d/${USUARIO_PONTE}
install -d -m 755 -o root -g root ${DIR_PONTE} /etc/meu-bot ${PASTA_NA_PONTE}
[ -s ${DIR_PONTE}/host_ed25519 ] || { rm -f ${DIR_PONTE}/host_ed25519 ${DIR_PONTE}/host_ed25519.pub; ssh-keygen -q -t ed25519 -N "" -C meu-bot-ponte-local-host -f ${DIR_PONTE}/host_ed25519; }
chmod 600 ${DIR_PONTE}/host_ed25519
cat > ${DIR_PONTE}/involucro.sh <<'MEUBOTFIM'
${involucroPonteWin()}MEUBOTFIM
chmod 755 ${DIR_PONTE}/involucro.sh
echo ${VERSAO_PREPARO_PONTE} > ${MARCA_PREPARO_PONTE}
echo preparo-ok
`;
}

/** Grava o wsl.conf do nível (como root). A distro precisa partir de novo para valer. */
export function scriptGravarWslConf(acesso: Acesso): string {
  return `cat > /etc/wsl.conf <<'MEUBOTFIM'\n${wslConfDaPonte(acesso)}MEUBOTFIM\necho wslconf-ok\n`;
}

export interface PlanoWin { pastaWindows: string; acesso: Acesso; porta: number; publicaDaMaquina: string }
const PUB_RE = /^ssh-ed25519 [A-Za-z0-9+/]{68}={0,2}$/;
/**
 * O script da subida (gravado em ARQ_LIGAR e rodado pelo wsl.exe guardião, como root). Monta a pasta (nível
 * "pasta"), grava o caminho da sessão, o authorized_keys e o sshd_config, sobe o sshd e fica vigiando: a entrada
 * padrão fechada (o app saiu ou caiu) ou o sshd morto derrubam tudo. Diz "MB:sshd=ok" quando o sshd subiu, ou
 * "MB:erro=<motivo>".
 */
export function scriptLigarPonte(p: PlanoWin): string {
  if (!portaOk(p.porta)) throw new Error("ponte: porta local inválida");
  const pub = p.publicaDaMaquina.trim().split(" ").slice(0, 2).join(" ");
  if (!PUB_RE.test(pub)) throw new Error("ponte: a chave pública da máquina não é uma ed25519 válida");
  const pastaWin = normalizarWin(p.pastaWindows);
  const naDistro = pastaNaDistro(pastaWin, p.acesso);
  const montar = p.acesso === "completo"
    ? `[ -d ${aspasSh(naDistro)} ] || erro "a pasta escolhida não apareceu na distro (${naDistro})"`
    : `mountpoint -q ${PASTA_NA_PONTE} && umount -l ${PASTA_NA_PONTE}
mount -t drvfs ${aspasSh(pastaWin)} ${PASTA_NA_PONTE} -o "metadata,uid=$(id -u ${USUARIO_PONTE}),gid=$(id -g ${USUARIO_PONTE})" || erro "não consegui montar a pasta escolhida"
# O canal de interop (rodar programas do Windows) fica em /run/WSL, e o WSL o abre mesmo com o interop desligado no
# wsl.conf (provado no runner, 11 dez 2026: o binfmt WSLInterop "enabled" e o socket 1_interop com 777). Trancado só
# para o root, um .exe dentro da pasta não chega ao Windows.
chown root:root /run/WSL 2>/dev/null; chmod 700 /run/WSL || erro "não consegui trancar o canal de interop"`;
  return `set -u
erro() { echo "MB:erro=$1"; exit 1; }
derrubar() {
  [ -s /run/meu-bot-ponte-sshd.pid ] && kill "$(cat /run/meu-bot-ponte-sshd.pid)" 2>/dev/null
  pkill -KILL -u ${USUARIO_PONTE} 2>/dev/null
  ${p.acesso === "completo" ? "true" : `umount -l ${PASTA_NA_PONTE} 2>/dev/null`}
}
trap derrubar EXIT
trap 'exit 0' TERM INT HUP
[ -s ${DIR_PONTE}/host_ed25519 ] || erro "a distro da ponte não está preparada"
pkill -KILL -u ${USUARIO_PONTE} 2>/dev/null
${montar}
printf '%s\\n' ${aspasSh(naDistro)} > ${ARQ_PASTA}
printf '%s\\n' ${aspasSh(`restrict,pty ${pub} meu-bot-ponte-local`)} > ${DIR_PONTE}/authorized_keys
chmod 644 ${DIR_PONTE}/authorized_keys
cat > ${DIR_PONTE}/sshd_config <<'MEUBOTFIM'
${sshdConfigPonteWin(p.porta)}MEUBOTFIM
mkdir -p /run/sshd
/usr/sbin/sshd -t -f ${DIR_PONTE}/sshd_config 2>&1 | tail -2 | sed 's/^/MB:sshd-t=/'
/usr/sbin/sshd -t -f ${DIR_PONTE}/sshd_config >/dev/null 2>&1 || erro "o sshd da ponte não aceitou a configuração"
/usr/sbin/sshd -D -e -f ${DIR_PONTE}/sshd_config 2>/tmp/meu-bot-ponte-sshd.log &
S=$!
sleep 0.5
kill -0 "$S" 2>/dev/null || erro "o sshd da ponte não subiu: $(tail -1 /tmp/meu-bot-ponte-sshd.log 2>/dev/null)"
echo "MB:sshd=ok"
while kill -0 "$S" 2>/dev/null; do
  read -r -t 5 _; RC=$?
  [ "$RC" -eq 0 ] && continue
  [ "$RC" -gt 128 ] || break
done
`;
}

/**
 * O autoteste, rodado como o usuário `ponte` (quem entra pelo SSH), depois de a subida dizer "MB:sshd=ok". Cada
 * prova responde uma linha "MB:…"; a que falta conta como falha.
 */
export function scriptAutotestePonte(acesso: Acesso, segredo: string): string {
  if (!/^[A-Za-z0-9]{8,64}$/.test(segredo)) throw new Error("ponte: segredo do autoteste fora do formato");
  const comum = [
    `P=$(cat ${ARQ_PASTA} 2>/dev/null); cd "$P" 2>/dev/null && echo "MB:na-pasta=sim" || echo "MB:na-pasta=nao"`,
    `T=".meu-bot-ponte-teste-${segredo}"; E="$({ echo ${segredo} > "$T"; } 2>&1)"; if [ -z "$E" ] && [ "$(cat "$T" 2>/dev/null)" = ${segredo} ]; then echo "MB:dentro=sim"; else echo "MB:dentro=nao $E"; fi; rm -f "$T"`,
    `[ "$(id -u)" != 0 ] && echo "MB:root=nao" || echo "MB:root=sim"`,
  ];
  if (acesso === "completo") return [...comum, "echo MB:fim"].join("\n");
  return [
    ...comum,
    `sudo -n true >/dev/null 2>&1 && echo "MB:sudo=sim" || echo "MB:sudo=nao"`,
    // O que está montado do Windows (drvfs/9p), fora os drivers da GPU que o WSL põe só para leitura.
    `M=$(awk '$3 ~ /^(9p|drvfs)$/ && $2 != "/usr/lib/wsl/drivers" {print $2}' /proc/mounts | sort -u | tr '\\n' ' '); echo "MB:montagens=$M"`,
    `ls -A /mnt/c 2>/dev/null | head -1 | grep -q . && echo "MB:ve-c=sim" || echo "MB:ve-c=nao"`,
    // O canal de interop (/run/WSL) tem de estar fora do alcance: o WSL o abre mesmo com o interop desligado no wsl.conf.
    `ls -A /run/WSL >/dev/null 2>&1 && echo "MB:interop=sim" || echo "MB:interop=nao"`,
    `mkdir -p /tmp/mb-teste-$$ && mount -t tmpfs none /tmp/mb-teste-$$ >/dev/null 2>&1 && { umount /tmp/mb-teste-$$; echo "MB:monta=sim"; } || echo "MB:monta=nao"; rmdir /tmp/mb-teste-$$ 2>/dev/null`,
    "echo MB:fim",
  ].join("\n");
}

export type AutotesteWin = { ok: true } | { ok: false; motivo: string; oQueFazer: string };
const SEM_ISOLAMENTO_WIN = "O isolamento do Linux da ponte não se comportou como esperado, então a ponte não foi ligada: sem ele o Claude poderia alcançar mais do que a pasta escolhida.";
/** Lê o autoteste. No nível "pasta" só liga com tudo certo: dentro grava; fora, nada montado, sem interop, sem root, sem sudo, sem mount. */
export function lerAutotestePonte(stdout: string, acesso: Acesso): AutotesteWin {
  const nao = (motivo: string, oQueFazer = "Clique em ligar de novo. Se repetir, avise o suporte; nada fora da pasta foi exposto."): AutotesteWin => ({ ok: false, motivo, oQueFazer });
  const l = new Map<string, string>();
  for (const linha of stdout.split(/\r?\n/)) { const m = /^MB:([a-z-]+)(?:=(.*))?$/.exec(linha.trim()); if (m !== null && !l.has(m[1] as string)) l.set(m[1] as string, (m[2] ?? "").trim()); }
  if (!l.has("fim")) return nao("O teste da ponte não terminou.");
  if (l.get("root") !== "nao") return nao(`${SEM_ISOLAMENTO_WIN} A sessão rodou como administrador do Linux.`);
  if (l.get("na-pasta") !== "sim") return nao("A sessão da ponte não abriu na pasta escolhida.", "Confira se a pasta ainda existe e clique em ligar de novo.");
  const dentro = l.get("dentro") ?? "";
  if (dentro !== "sim") return nao(`A ponte não conseguiu gravar na pasta escolhida${dentro.replace(/^nao\s*/, "") === "" ? "" : ` (${dentro.replace(/^nao\s*/, "").slice(0, 160)})`}.`, "Confira se você pode gravar nessa pasta; depois clique em ligar de novo, ou escolha outra pasta.");
  if (acesso === "completo") return { ok: true };
  if (l.get("sudo") !== "nao") return nao(`${SEM_ISOLAMENTO_WIN} O usuário da ponte tem sudo.`);
  if ((l.get("montagens") ?? "").trim() !== PASTA_NA_PONTE) return nao(`${SEM_ISOLAMENTO_WIN} Há mais do Windows montado do que a pasta (${(l.get("montagens") ?? "").trim() || "nada"}).`);
  if (l.get("ve-c") !== "nao") return nao(`${SEM_ISOLAMENTO_WIN} O disco C: apareceu inteiro.`);
  if (l.get("interop") !== "nao") return nao(`${SEM_ISOLAMENTO_WIN} Os programas do Windows ficaram ao alcance.`);
  if (l.get("monta") !== "nao") return nao(`${SEM_ISOLAMENTO_WIN} O usuário da ponte conseguiu montar um disco.`);
  return { ok: true };
}

/**
 * Comando que grava `conteudo` em `caminho` dentro da distro (bash, como root), com permissão `modo`. A marca de fim do
 * here-document é escolhida para não aparecer no conteúdo: os scripts da ponte têm here-documents próprios dentro.
 */
export function comandoGravarArquivo(caminho: string, conteudo: string, modo: string): string {
  if (!/^\/[A-Za-z0-9._/-]+$/.test(caminho)) throw new Error("ponte: caminho inválido");
  if (!/^[0-7]{3,4}$/.test(modo)) throw new Error("ponte: modo inválido");
  const linhas = new Set(conteudo.split("\n"));
  let n = 0;
  while (linhas.has(`MEUBOTARQ${n}`)) n += 1;
  const fim = `MEUBOTARQ${n}`;
  const corpo = conteudo.endsWith("\n") ? conteudo : `${conteudo}\n`;
  return `cat > ${caminho} <<'${fim}'\n${corpo}${fim}\nchmod ${modo} ${caminho}\necho gravado-ok\n`;
}

/** "pronto" depois do preparo da distro? A marca tem de ter a versão atual. */
export const preparoEmDia = (marca: string): boolean => Number.parseInt(marca.trim(), 10) === VERSAO_PREPARO_PONTE;
