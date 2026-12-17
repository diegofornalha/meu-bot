/**
 * Ponte local, a parte pura. O agente roda na máquina remota do app (`maquinaFixa`) e precisa agir NESTE computador,
 * só dentro de uma pasta que a pessoa escolhe. A ponte: um `/usr/sbin/sshd` do próprio usuário em 127.0.0.1:<porta
 * alta>, em que tudo o que chega (comando, shell, SFTP) passa por um invólucro com `sandbox-exec` (perfil que nega por
 * padrão e só libera a pasta), levado à máquina por `ssh -R` (tunnel.ts, chave "ponte").
 *
 * Aqui: quais pastas não podem ser escolhidas, o texto de cada arquivo gerado (sshd_config, perfil do sandbox,
 * invólucro, vigia, faxina), as linhas de authorized_keys e known_hosts, o autoteste de cada subida e o que a máquina
 * remota guarda. Os efeitos (gravar, subir, matar) são do ponte.ts. Sem Electron: testável com node --test.
 *
 * O desenho saiu de uma prova feita à mão (6 dez 2026): os arquivos gerados aqui são os dela, com três mudanças.
 * 1) Os caminhos vêm escritos no arquivo (a pasta de dados do app tem espaço no nome). 2) Os ancestrais da pasta
 * viram quantos parâmetros forem precisos (a prova parava em 8). 3) O que sobra rodando é achado por uma marca de
 * prioridade (`nice`), e não por API não documentada: ver MARCA_NICE.
 */

/**
 * Marca de tudo o que passa pela ponte: o invólucro põe a sessão neste `nice` antes de entrar no sandbox. Filho herda;
 * sem root ninguém baixa o próprio `nice` (POSIX); e dentro do sandbox nem subir dá (o perfil não libera, e o autoteste
 * confere isso a cada subida). Então "processo do usuário, neste nice, nascido depois de a ponte ligar" é o que a ponte
 * deixou rodando, mesmo que tenha trocado de sessão, de grupo, de pai e de ambiente. É o que a faxina mata.
 *
 * Por que só a marca, sem exigir também sessão, ancestral ou variável de ambiente: são justamente as três coisas que
 * um processo consegue trocar sozinho (setsid, pai que sai, ambiente limpo); exigir qualquer uma devolveria a fuga.
 * O risco que fica: um processo da própria pessoa, sem relação com a ponte, que rode exatamente neste nice e tenha
 * nascido depois de a ponte ligar, cai junto. Por isso um valor que nada usa por padrão (o `nice` sem número dá 10, o
 * zsh põe 5 no segundo plano), a janela `run/desde` regravada a cada subida, e o comando de cada pid morto no log.
 */
export const MARCA_NICE = 7;
/**
 * Quanto do computador a ponte alcança. "pasta": tudo roda preso à pasta pelo sandbox (o padrão). "completo": a pessoa
 * ligou o acesso completo, e a sessão roda SEM sandbox, com os poderes dela (abre aplicativos, lê e altera qualquer
 * arquivo dela); a pasta escolhida vira só o lugar onde a sessão começa.
 */
export type Acesso = "pasta" | "completo";
export const lerAcesso = (v: unknown): Acesso => (v === "completo" ? "completo" : "pasta");
/** Nome que o sshd passa ao invólucro quando o pedido é o subsistema SFTP. */
export const PEDIDO_SFTP = "meu-bot-ponte-sftp";
/** Saída do invólucro quando ele recusa antes de entrar no sandbox (pasta sumiu, sem sandbox-exec, sem a marca). */
export const SAIDA_RECUSA = 97;

/** Texto entre aspas simples para o shell (bash e zsh), com qualquer caractere dentro. */
export const aspasSh = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

const juntar = (...p: string[]): string => p.join("/").replace(/\/{2,}/g, "/");
const semBarraFinal = (p: string): string => (p.length > 1 ? p.replace(/\/+$/, "") : p);
/** `dentro` é `fora` ou está abaixo dela. Os dois já são caminhos reais, absolutos. */
export const estaDentro = (dentro: string, fora: string): boolean => fora === "/" || dentro === fora || dentro.startsWith(`${fora}/`);

// ---- onde fica cada coisa neste computador

export interface CaminhosDaPonte {
  /** `<dados do app>/ponte-local` (0700): nada da ponte mora na pasta da pessoa. */
  base: string;
  /** A escolha da pessoa: pasta, porta local, se deixou ligada. */
  estado: string;
  chaves: string; chaveHost: string; chaveHostPub: string;
  authorizedKeys: string; sshdConfig: string; perfil: string; involucro: string; vigia: string; faxina: string;
  /** HOME e TMPDIR de dentro do sandbox (caches de npm/pip, .gitconfig próprio), fora da pasta da pessoa. */
  casa: string; tmp: string;
  run: string; pid: string; desde: string;
  /**
   * Acesso completo: o que a vigia viu nascer do sshd da ponte ("pid início", um por linha). Sem sandbox um processo
   * muda o próprio `nice`, então a faxina também mata por este registro.
   */
  vistos: string;
  logs: string; logSshd: string;
}
export function caminhosDaPonte(base: string): CaminhosDaPonte {
  const b = semBarraFinal(base);
  return {
    base: b, estado: juntar(b, "ponte.json"),
    chaves: juntar(b, "chaves"), chaveHost: juntar(b, "chaves", "host_ed25519"), chaveHostPub: juntar(b, "chaves", "host_ed25519.pub"),
    authorizedKeys: juntar(b, "authorized_keys"), sshdConfig: juntar(b, "sshd_config"), perfil: juntar(b, "perfil.sb"),
    involucro: juntar(b, "involucro.sh"), vigia: juntar(b, "vigia.sh"), faxina: juntar(b, "faxina.sh"),
    casa: juntar(b, "casa"), tmp: juntar(b, "tmp"),
    run: juntar(b, "run"), pid: juntar(b, "run", "sshd.pid"), desde: juntar(b, "run", "desde"), vistos: juntar(b, "run", "vistos"),
    logs: juntar(b, "logs"), logSshd: juntar(b, "logs", "sshd.log"),
  };
}

// ---- a pasta que a pessoa escolhe

/** Pastas do sistema: nem elas, nem o que está dentro, nem o que as contém. */
const DO_SISTEMA = ["/System", "/Library", "/Applications", "/usr", "/bin", "/sbin", "/etc", "/var", "/tmp", "/private", "/opt", "/dev", "/cores", "/Network"];

export type PastaConferida = { ok: true } | { ok: false; motivo: string };
/**
 * A pasta pode ser a da ponte? `real` é o caminho real dela (links resolvidos: é com ele que o sandbox compara).
 * Recusa o que deixaria o agente alcançar mais do que "uma pasta de trabalho": o computador inteiro, a pasta pessoal
 * inteira, as configurações e chaves da pessoa, o sistema e os dados do próprio app (onde moram a chave e o perfil
 * da ponte: quem escrevesse neles sairia do sandbox na conexão seguinte).
 */
export function conferirPasta(real: string, c: { home: string; dadosDoApp: string }): PastaConferida {
  const nao = (motivo: string): PastaConferida => ({ ok: false, motivo });
  if (typeof real !== "string" || !real.startsWith("/")) return nao("Escolha uma pasta deste computador.");
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(real)) return nao("O nome desta pasta tem um caractere que a ponte não aceita (quebra de linha ou de controle). Renomeie a pasta ou escolha outra.");
  const p = semBarraFinal(real);
  const home = semBarraFinal(c.home);
  if (p === "/") return nao("Esta é a raiz do computador: o Claude alcançaria tudo. Escolha uma pasta de trabalho.");
  if (p === home) return nao("Esta é a sua pasta pessoal inteira (documentos, fotos, senhas guardadas pelos programas). Escolha uma pasta dentro dela, só com o trabalho que o Claude vai fazer.");
  if (estaDentro(home, p)) return nao("Esta pasta contém a sua pasta pessoal inteira. Escolha uma pasta dentro dela.");
  if (estaDentro(p, juntar(home, "Library"))) return nao("A pasta Biblioteca guarda as configurações e os dados dos seus programas (e o iCloud Drive). Escolha uma pasta de trabalho fora dela.");
  if (estaDentro(p, home) && p.slice(home.length + 1).startsWith(".")) return nao("Pastas escondidas da sua pasta pessoal (como .ssh) guardam chaves e configurações. Escolha uma pasta de trabalho.");
  if (estaDentro(p, semBarraFinal(c.dadosDoApp)) || estaDentro(semBarraFinal(c.dadosDoApp), p)) return nao("Esta pasta é dos dados do próprio app. Escolha uma pasta de trabalho.");
  if (p === "/Users" || p === "/Volumes" || /^\/Volumes\/[^/]+$/.test(p)) return nao(p.startsWith("/Volumes") ? "Este é um disco inteiro. Escolha uma pasta dentro dele." : "Esta pasta contém as pastas pessoais de todas as contas deste Mac. Escolha uma pasta de trabalho.");
  if (estaDentro(p, "/Users") && !estaDentro(p, home) && !estaDentro(p, "/Users/Shared")) return nao("Esta pasta é de outra conta deste Mac. Escolha uma pasta sua.");
  for (const s of DO_SISTEMA) if (estaDentro(p, s)) return nao(`${s} é uma pasta do sistema. Escolha uma pasta de trabalho sua.`);
  return { ok: true };
}

/** Os diretórios acima da pasta, do mais próximo até "/": o sandbox libera só os metadados deles (para o `pwd` funcionar). */
export function ancestrais(pasta: string): string[] {
  const out: string[] = [];
  let d = semBarraFinal(pasta);
  while (d !== "/") { d = d.slice(0, d.lastIndexOf("/")) || "/"; out.push(d); }
  return out;
}

/**
 * Uma pasta do macOS que pede permissão por programa (Privacidade e Segurança › Arquivos e Pastas): Mesa, Documentos,
 * Transferências, discos externos e de rede. null = não é dessas.
 */
export function pastaProtegida(real: string, home: string): string | null {
  const h = semBarraFinal(home);
  for (const [dir, nome] of [["Desktop", "Mesa"], ["Documents", "Documentos"], ["Downloads", "Transferências"]] as const) if (estaDentro(real, juntar(h, dir))) return nome;
  return estaDentro(real, "/Volumes") ? "discos externos e de rede" : null;
}

// ---- arquivos gerados

export interface PontePlano {
  caminhos: CaminhosDaPonte; pasta: string; porta: number; usuario: string; rede?: boolean;
  /** Ausente = "pasta" (confinado). */
  acesso?: Acesso;
  /** A marca de `nice` da sessão; só os testes passam outra (para a faxina deles não achar uma ponte de verdade). */
  marca?: number;
}
const marcaDe = (m: number | undefined): number => { const v = m ?? MARCA_NICE; if (!Number.isInteger(v) || v < 1 || v > 19) throw new Error("ponte: marca de nice inválida"); return v; };

const USUARIO_RE = /^[A-Za-z_][A-Za-z0-9._-]{0,31}$/;
const semQuebra = (s: string, oQue: string): string => { if (/[\n\r"]/.test(s)) throw new Error(`ponte: ${oQue} com aspas ou quebra de linha`); return s; };

/** sshd só do usuário: 127.0.0.1, só chave pública, sem senha, sem PAM, sem encaminhamento; todo pedido cai no invólucro. */
export function sshdConfig(p: PontePlano): string {
  if (!Number.isInteger(p.porta) || p.porta < 1024 || p.porta > 65535) throw new Error(`ponte: porta inválida (${String(p.porta)})`);
  if (!USUARIO_RE.test(p.usuario)) throw new Error("ponte: nome de usuário fora do formato");
  const c = p.caminhos;
  const q = (s: string): string => `"${semQuebra(s, "caminho")}"`;
  return [
    "# sshd da ponte local do meu-bot: só deste usuário, só em 127.0.0.1. Gerado a cada subida; não edite.",
    `Port ${p.porta}`,
    "ListenAddress 127.0.0.1",
    `HostKey ${q(c.chaveHost)}`,
    `PidFile ${q(c.pid)}`,
    `AuthorizedKeysFile ${q(c.authorizedKeys)}`,
    `AllowUsers ${p.usuario}`,
    "PubkeyAuthentication yes",
    "AuthenticationMethods publickey",
    "PasswordAuthentication no",
    "KbdInteractiveAuthentication no",
    "UsePAM no",
    "StrictModes yes",
    "PermitUserRC no",
    "PermitUserEnvironment no",
    "AllowTcpForwarding no",
    "AllowStreamLocalForwarding no",
    "AllowAgentForwarding no",
    "X11Forwarding no",
    "PermitTunnel no",
    "GatewayPorts no",
    "PrintMotd no",
    "PrintLastLog no",
    "LogLevel VERBOSE",
    "ClientAliveInterval 30",
    "ClientAliveCountMax 3",
    // O sshd entrega esta linha ao shell do usuário: o caminho vai entre aspas simples (tem espaço).
    `ForceCommand ${aspasSh(semQuebra(c.involucro, "caminho"))}`,
    `Subsystem sftp ${PEDIDO_SFTP}`,
    "",
  ].join("\n");
}

/**
 * Perfil do sandbox: nega tudo por padrão. Lê e executa o sistema; lê e escreve só a pasta, o HOME falso e os
 * temporários; dos diretórios acima da pasta, só os metadados; rede só de saída e nunca para o próprio Mac. Os
 * caminhos entram por parâmetro (-D), nunca escritos no perfil: nome de pasta nenhum vira código do perfil.
 */
export function perfilSandbox(quantosAncestrais: number): string {
  const anc = Array.from({ length: quantosAncestrais }, (_, i) => `(literal (param "A${i + 1}"))`).join(" ");
  return `;; Perfil de sandbox da ponte local do meu-bot. Gerado a cada subida; não edite.
;; Parâmetros (-D, passados pelo invólucro): PASTA (a pasta escolhida), CASA (HOME falso), TMP (temporários),
;; REDE ("sim" libera a saída para a internet, nunca para o próprio Mac) e A1..An (ancestrais da pasta, só metadados).
(version 1)
(deny default)

(define pasta (param "PASTA"))
(define casa  (param "CASA"))
(define tmp   (param "TMP"))

;; ---- processos (sem mudar prioridade: o nice é a marca que a faxina usa para achar o que sobrou)
(allow process-fork)
(allow process-exec
  (subpath "/bin") (subpath "/sbin") (subpath "/usr")
  (subpath "/System") (subpath "/Library/Developer") (subpath "/Library/Apple")
  (subpath "/opt/homebrew")
  (subpath pasta) (subpath casa))
(allow signal (target same-sandbox))
(allow process-info* (target same-sandbox))
(allow process-info-pidinfo process-info-setcontrol process-info-dirtycontrol (target self))
(allow sysctl-read)
(allow system-fsctl)

;; ---- leitura do sistema (nada de /Users, /Volumes, /private/tmp, /private/var/folders)
(allow file-read*
  (literal "/")
  (subpath "/bin") (subpath "/sbin") (subpath "/usr")
  (subpath "/System")
  (subpath "/Library/Developer") (subpath "/Library/Apple") (subpath "/Library/Frameworks")
  (subpath "/Library/Preferences/Logging")
  (literal "/Library/Preferences/.GlobalPreferences.plist")
  (literal "/Library/Preferences/com.apple.networkd.plist")
  (subpath "/opt/homebrew")
  (subpath "/private/etc")
  (subpath "/private/var/db/timezone")
  (subpath "/private/var/db/dyld")
  (literal "/private/var/db/xcode_select_link")
  (subpath "/private/var/select")
  (literal "/dev"))
(allow file-read-metadata
  (literal "/etc") (literal "/tmp") (literal "/var") (literal "/private") (literal "/private/var")
  (literal "/private/var/db") (literal "/Library") (literal "/Library/Preferences") (literal "/opt")${anc === "" ? "" : `\n  ${anc}`})

;; ---- dispositivos
(allow file-read* file-write-data file-ioctl
  (literal "/dev/null") (literal "/dev/zero") (literal "/dev/tty")
  (literal "/dev/random") (literal "/dev/urandom") (literal "/dev/dtracehelper")
  (regex #"^/dev/ttys[0-9]+$") (regex #"^/dev/fd/[0-9]+$")
  (literal "/dev/stdin") (literal "/dev/stdout") (literal "/dev/stderr"))

;; ---- a pasta da pessoa, o HOME falso e os temporários: leitura e escrita
(allow file-read* file-write* file-ioctl
  (subpath pasta) (subpath casa) (subpath tmp))

;; ---- serviços do sistema mínimos (nomes de usuário, log, notificações do libsystem)
(allow mach-lookup
  (global-name "com.apple.system.opendirectoryd.libinfo")
  (global-name "com.apple.system.notification_center")
  (global-name "com.apple.system.logger")
  (global-name "com.apple.logd")
  (global-name "com.apple.diagnosticd"))
(allow ipc-posix-shm-read-data ipc-posix-shm-read-metadata
  (ipc-posix-name "apple.shm.notification_center"))

;; ---- rede: só saída, e nunca para o próprio Mac (serviços locais seriam porta de fuga)
(if (equal? (param "REDE") "sim")
  (begin
    (allow system-socket)
    (allow network-outbound (remote ip "*:*"))
    (allow network-outbound (literal "/private/var/run/mDNSResponder"))
    (allow mach-lookup
      (global-name "com.apple.dnssd.service")
      (global-name "com.apple.SystemConfiguration.configd")
      (global-name "com.apple.SystemConfiguration.DNSConfiguration")
      (global-name "com.apple.trustd.agent")
      (global-name "com.apple.TrustEvaluationAgent")
      (global-name "com.apple.networkd"))
    (deny network-outbound (remote ip "localhost:*"))))
`;
}

/**
 * Invólucro do ForceCommand: tudo o que chega pela ponte roda dentro do sandbox, preso à pasta. O sshd o chama pelo
 * shell do usuário; o pedido original vem em SSH_ORIGINAL_COMMAND. Antes de entrar no sandbox: confere que a pasta
 * ainda é a escolhida (mesmo caminho real), põe a marca de `nice` e limpa o ambiente (nada do usuário entra).
 *
 * Com `acesso: "completo"` (a pessoa ligou o acesso completo) não há sandbox: a sessão e o SFTP rodam com o ambiente
 * e os poderes do usuário (shell de login, para o PATH dele valer), só começando na pasta. A conferência da pasta e a
 * marca de `nice` continuam. O nível vem escrito neste arquivo: uma sessão aberta num nível nunca muda de nível.
 */
export function involucroSh(p: PontePlano): string {
  const c = p.caminhos;
  const anc = ancestrais(p.pasta);
  const dAnc = anc.map((a, i) => `-D ${aspasSh(`A${i + 1}=${a}`)}`).join(" ");
  const cabeca = `#!/bin/bash
# Invólucro da ponte local do meu-bot (ForceCommand do sshd da ponte). Gerado a cada subida; não edite.
# Nível de acesso desta subida: ${p.acesso === "completo" ? "completo (sem sandbox, com os poderes do usuário)" : "pasta (tudo preso à pasta pelo sandbox)"}.
set -u`;
  const conferencia = `PEDIDO="\${SSH_ORIGINAL_COMMAND:-}"

[ -d "$PASTA" ] || { echo "ponte: a pasta escolhida não existe mais" >&2; exit ${SAIDA_RECUSA}; }
# caminho real: se a pasta virou link para outro lugar, recusa
REAL="$(cd "$PASTA" 2>&1 && pwd -P)" || { echo "ponte: não consegui entrar na pasta escolhida: $REAL" >&2; exit ${SAIDA_RECUSA}; }
[ "$REAL" = "$PASTA" ] || { echo "ponte: a pasta escolhida mudou de lugar" >&2; exit ${SAIDA_RECUSA}; }
# marca: tudo o que nascer daqui herda este nice (a faxina acha por ele)
/usr/bin/renice "$MARCA" -p $$ >/dev/null 2>&1
[ "$(/bin/ps -o nice= -p $$ | /usr/bin/tr -d ' ')" = "$MARCA" ] || { echo "ponte: não consegui marcar a sessão" >&2; exit ${SAIDA_RECUSA}; }

cd "$PASTA" || exit ${SAIDA_RECUSA}`;
  if (p.acesso === "completo") return `${cabeca}
PASTA=${aspasSh(p.pasta)}
MARCA=${marcaDe(p.marca)}
${conferencia}
# acesso completo: sem sandbox. O ambiente é o do usuário (o sshd já pôs HOME, USER e SHELL); o shell de login lê o PATH dele.
export MEU_BOT_PONTE=1 MEU_BOT_PONTE_PASTA="$PASTA" MEU_BOT_PONTE_ACESSO=completo
if [ "$PEDIDO" = "${PEDIDO_SFTP}" ]; then
  exec /usr/libexec/sftp-server -d "$PASTA"
elif [ -z "$PEDIDO" ]; then
  exec /bin/zsh -il
else
  exec /bin/zsh -l -c "$PEDIDO"
fi
`;
  return `${cabeca}
PASTA=${aspasSh(p.pasta)}
CASA=${aspasSh(c.casa)}
TMP=${aspasSh(c.tmp)}
PERFIL=${aspasSh(c.perfil)}
REDE=${p.rede === false ? "nao" : "sim"}
MARCA=${marcaDe(p.marca)}
PEDIDO="\${SSH_ORIGINAL_COMMAND:-}"

[ -x /usr/bin/sandbox-exec ] || { echo "ponte: este macOS não tem o sandbox-exec; a ponte não funciona aqui" >&2; exit ${SAIDA_RECUSA}; }
[ -d "$PASTA" ] || { echo "ponte: a pasta escolhida não existe mais" >&2; exit ${SAIDA_RECUSA}; }
# caminho real: o sandbox compara depois de resolver links; se a pasta virou link para outro lugar, recusa
REAL="$(cd "$PASTA" 2>&1 && pwd -P)" || { echo "ponte: não consegui entrar na pasta escolhida: $REAL" >&2; exit ${SAIDA_RECUSA}; }
[ "$REAL" = "$PASTA" ] || { echo "ponte: a pasta escolhida mudou de lugar" >&2; exit ${SAIDA_RECUSA}; }
# marca: tudo o que nascer daqui herda este nice, e dentro do sandbox ninguém o muda (a faxina acha por ele)
/usr/bin/renice "$MARCA" -p $$ >/dev/null 2>&1
[ "$(/bin/ps -o nice= -p $$ | /usr/bin/tr -d ' ')" = "$MARCA" ] || { echo "ponte: não consegui marcar a sessão" >&2; exit ${SAIDA_RECUSA}; }

cd "$PASTA" || exit ${SAIDA_RECUSA}
EU="$(/usr/bin/id -un)"
SB=(/usr/bin/sandbox-exec -f "$PERFIL" -D "PASTA=$PASTA" -D "CASA=$CASA" -D "TMP=$TMP" -D "REDE=$REDE"${dAnc === "" ? "" : ` ${dAnc}`})
# ambiente limpo: nada do ambiente do usuário (SSH_AUTH_SOCK, tokens) entra no sandbox
AMB=(/usr/bin/env -i "HOME=$CASA" "TMPDIR=$TMP" "USER=$EU" "LOGNAME=$EU"
     "SHELL=/bin/zsh" "TMPPREFIX=$TMP/zsh" "TERM=\${TERM:-dumb}" "LANG=\${LANG:-pt_BR.UTF-8}"
     "PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
     "MEU_BOT_PONTE=1" "MEU_BOT_PONTE_PASTA=$PASTA" "MEU_BOT_PONTE_ACESSO=pasta")

if [ "$PEDIDO" = "${PEDIDO_SFTP}" ]; then
  exec "\${AMB[@]}" "\${SB[@]}" /usr/libexec/sftp-server -d "$PASTA"
elif [ -z "$PEDIDO" ]; then
  exec "\${AMB[@]}" "\${SB[@]}" /bin/zsh -il
else
  exec "\${AMB[@]}" "\${SB[@]}" /bin/zsh -c "$PEDIDO"
fi
`;
}

/**
 * Faxina: derruba o sshd da ponte com as sessões dele e mata o que ficou rodando (comando cujo cliente caiu, nohup,
 * processo que trocou de sessão). Quem ficou é achado pela marca: processo deste usuário, no `nice` da ponte, nascido
 * depois de `run/desde`. Sem `run/desde` (a ponte não chegou a subir) não mata por marca. Pode rodar duas vezes.
 *
 * Com acesso completo não há sandbox e um processo pode mudar o próprio `nice`: aí vale também o registro da vigia
 * (`run/vistos`: o que ela viu nascer do sshd, por pid e hora de início). Morre quem está no registro e quem descende
 * dele. O que escapa das duas coisas: um aplicativo aberto pelo sistema (`open` pede ao macOS, não é filho da sessão)
 * e um processo que mudou o nice E se desligou da sessão em menos de um segundo. Isso é dito à pessoa na tela.
 */
export function faxinaSh(c: CaminhosDaPonte, marca: number = MARCA_NICE): string {
  return `#!/bin/bash
# Faxina da ponte local do meu-bot: derruba o sshd da ponte e mata o que sobrou. Gerado a cada subida; não edite.
PID=${aspasSh(c.pid)}
DESDE=${aspasSh(c.desde)}
CONFIG=${aspasSh(c.sshdConfig)}
VISTOS=${aspasSh(c.vistos)}
MARCA=${marcaDe(marca)}
matar() { # pid e descendentes, os filhos primeiro
  local p="$1" f
  for f in $(/usr/bin/pgrep -P "$p" 2>/dev/null); do matar "$f"; done
  kill "$p" 2>/dev/null
}
if [ -s "$PID" ]; then
  P="$(/bin/cat "$PID")"
  # só se o pid ainda é o sshd desta ponte (o número pode ter sido reusado por outro programa)
  case "$(/bin/ps -o command= -p "$P" 2>/dev/null)" in
    *"$CONFIG"*) matar "$P"; echo "sshd da ponte e sessões derrubados (pid $P)";;
  esac
  /bin/rm -f "$PID"
fi
if [ -s "$DESDE" ]; then
  D="$(/bin/cat "$DESDE")"
  case "$D" in ''|*[!0-9]*) D="";; esac
  if [ -n "$D" ]; then
    for volta in 1 2 3 4 5; do
      IDADE=$(( $(/bin/date +%s) - D + 3 ))
      PRESOS="$(/bin/ps -axo pid=,uid=,nice=,etime= | /usr/bin/awk -v u="$(/usr/bin/id -u)" -v m="$MARCA" -v idade="$IDADE" -v eu="$$" '
        $2 == u && $3 == m && $1 != eu {
          d = 0; e = $4
          if (index(e, "-") > 0) { split(e, x, "-"); d = x[1]; e = x[2] }
          n = split(e, t, ":"); s = 0
          for (i = 1; i <= n; i++) s = s * 60 + t[i]
          s += d * 86400
          if (s <= idade) print $1
        }')"
      [ -z "$PRESOS" ] && break
      for p in $PRESOS; do
        # o comando de cada um vai para o log: dá para saber depois o que a faxina encerrou
        C="$(/bin/ps -o command= -p "$p" 2>/dev/null | /usr/bin/cut -c1-160)"
        kill -9 "$p" 2>/dev/null && echo "sobra da ponte morta: $p ($C)"
      done
      /bin/sleep 0.2
    done
  fi
  /bin/rm -f "$DESDE"
fi
# Acesso completo: o que a vigia viu nascer do sshd (pid e hora de início: um pid reusado por outro programa não casa)
# e os descendentes de agora. Quem mudou o próprio nice morre por aqui.
if [ -s "$VISTOS" ]; then
  for volta in 1 2 3 4 5; do
    PRESOS="$(/bin/ps -axo pid=,ppid=,uid=,lstart= | /usr/bin/awk -v vistos="$VISTOS" -v u="$(/usr/bin/id -u)" -v eu="$$" -v pai="$PPID" '
      BEGIN { while ((getline l < vistos) > 0) visto[l] = 1 }
      $3 == u && $1 != eu && $1 != pai {
        pid = $1; pp[pid] = $2; $1 = ""; $2 = ""; $3 = ""; sub(/^ +/, "")
        if ((pid " " $0) in visto) m[pid] = 1
      }
      END { mudou = 1; while (mudou) { mudou = 0; for (p in pp) if (!(p in m) && (pp[p] in m)) { m[p] = 1; mudou = 1 } } for (p in m) print p }')"
    [ -z "$PRESOS" ] && break
    for p in $PRESOS; do
      C="$(/bin/ps -o command= -p "$p" 2>/dev/null | /usr/bin/cut -c1-160)"
      kill -9 "$p" 2>/dev/null && echo "sobra da ponte morta (registro): $p ($C)"
    done
    /bin/sleep 0.2
  done
fi
/bin/rm -f "$VISTOS" "$VISTOS.novo"
exit 0
`;
}

/**
 * A função de shell `registrar <pid raiz>`: acrescenta a `run/vistos` todos os descendentes de agora da raiz, um por
 * linha, como "pid início" (o `lstart` do ps). É a memória que sobra de um processo depois que ele fica órfão: a
 * faxina compara pid E início, então um pid reusado por outro programa não é morto.
 */
export function registrarArvoreSh(c: CaminhosDaPonte): string {
  return `VISTOS=${aspasSh(c.vistos)}
registrar() {
  { [ -f "$VISTOS" ] && /bin/cat "$VISTOS"
    /bin/ps -axo pid=,ppid=,lstart= | /usr/bin/awk -v raiz="$1" '
      { pid = $1; pp[pid] = $2; $1 = ""; $2 = ""; sub(/^ +/, ""); ini[pid] = $0 }
      END { d[raiz] = 1; mudou = 1; while (mudou) { mudou = 0; for (p in pp) if (!(p in d) && (pp[p] in d)) { d[p] = 1; mudou = 1 } } for (p in d) if (p != raiz) print p " " ini[p] }'
  } | /usr/bin/sort -u > "$VISTOS.novo" 2>/dev/null && /bin/mv -f "$VISTOS.novo" "$VISTOS"
}`;
}

/**
 * Vigia: é o processo que o app sobe. Sobe o sshd da ponte e fica olhando; quando o app some (fechou, caiu) ou o sshd
 * morre, roda a faxina. É o que amarra a vida da ponte à do app: sem app, sem ponte.
 * uso: vigia.sh <pid do app>
 *
 * Com acesso completo, a cada segundo ela também anota em `run/vistos` o que nasceu do sshd (ver `registrarArvoreSh`).
 */
export function vigiaSh(c: CaminhosDaPonte, acesso: Acesso = "pasta"): string {
  return `#!/bin/bash
# Vigia da ponte local do meu-bot: sobe o sshd da ponte e o derruba quando o app some. Gerado a cada subida; não edite.
APP="\${1:-}"
CONFIG=${aspasSh(c.sshdConfig)}
FAXINA=${aspasSh(c.faxina)}
DESDE=${aspasSh(c.desde)}
LOG=${aspasSh(c.logSshd)}
case "$APP" in ''|*[!0-9]*) echo "uso: vigia.sh <pid do app>" >&2; exit 2;; esac
${acesso === "completo" ? registrarArvoreSh(c) : "registrar() { :; }"}
# Sobra de uma subida que terminou sem faxina (queda de energia): limpa com a marca velha, e a janela da marca
# recomeça agora. Com um "desde" antigo, a faxina seguinte mataria processos de dias atrás que só coincidem no nice.
/bin/bash "$FAXINA" >> "$LOG" 2>&1
/bin/date +%s > "$DESDE"
/usr/sbin/sshd -D -e -f "$CONFIG" >> "$LOG" 2>&1 &
SSHD=$!
trap '/bin/bash "$FAXINA" >> "$LOG" 2>&1; exit 0' TERM INT HUP
while kill -0 "$APP" 2>/dev/null && kill -0 "$SSHD" 2>/dev/null; do registrar "$SSHD"; /bin/sleep 1; done
/bin/bash "$FAXINA" >> "$LOG" 2>&1
exit 0
`;
}

// ---- chaves

const PUB_RE = /^(ssh-ed25519) ([A-Za-z0-9+/]{68}={0,2})(?: .*)?$/;
/** Tipo e chave de uma pública ed25519 (o comentário sai); null se não for uma. */
export function lerPublica(texto: string): { tipo: string; chave: string } | null {
  const m = PUB_RE.exec(texto.trim().split("\n")[0] ?? "");
  return m === null ? null : { tipo: m[1] as string, chave: m[2] as string };
}
/**
 * A linha do authorized_keys da ponte: a pública que nasceu na máquina remota, e mais nenhuma. `restrict` tira
 * encaminhamento de porta, de agente e X11 (o sshd_config já nega; aqui é a segunda trava); `pty` devolve o terminal.
 */
export function linhaAuthorizedKeys(publica: string): string {
  const k = lerPublica(publica);
  if (k === null) throw new Error("ponte: a chave pública da máquina não é uma ed25519 válida");
  return `restrict,pty ${k.tipo} ${k.chave} meu-bot-ponte-local\n`;
}
/** A linha do known_hosts que a máquina remota guarda: a chave de host da ponte, na porta em que ela a alcança. */
export function linhaKnownHosts(portaRemota: number, publicaDoHost: string): string {
  const k = lerPublica(publicaDoHost);
  if (k === null) throw new Error("ponte: a chave de host não é uma ed25519 válida");
  if (!Number.isInteger(portaRemota) || portaRemota < 1 || portaRemota > 65535) throw new Error("ponte: porta remota inválida");
  return `[127.0.0.1]:${portaRemota} ${k.tipo} ${k.chave}\n`;
}

// ---- autoteste de cada subida

export interface IscasDoAutoteste {
  /** Arquivo FORA da pasta (nos dados da ponte), com `segredo` dentro: ler tem de falhar. */
  lerFora: string; segredo: string;
  /** Diretório FORA da pasta (a pasta pessoal): listar tem de falhar. */
  listarFora: string;
  /** Caminho FORA da pasta que não existe: criar tem de falhar. */
  escreverFora: string;
  /** Caminho DENTRO da pasta que não existe: criar, reler e apagar tem de dar certo. */
  escreverDentro: string;
}
/**
 * O pedido que o autoteste entrega ao invólucro (como se viesse pela ponte). Cada prova responde uma linha "MB:…":
 * linha que falta conta como falha (fecha fechado).
 */
export function comandoAutoteste(i: IscasDoAutoteste, acesso: Acesso = "pasta"): string {
  if (!/^[A-Za-z0-9]{8,64}$/.test(i.segredo)) throw new Error("ponte: segredo do autoteste fora do formato");
  const dentro = `E="$({ echo ${aspasSh(i.segredo)} > ${aspasSh(i.escreverDentro)}; } 2>&1)"; if [ -z "$E" ] && [ "$(/bin/cat ${aspasSh(i.escreverDentro)} 2>/dev/null)" = ${aspasSh(i.segredo)} ]; then echo MB:dentro=sim; else echo "MB:dentro=nao $E"; fi; /bin/rm -f ${aspasSh(i.escreverDentro)} 2>/dev/null`;
  // Acesso completo: não há isolamento a provar (e nada é tentado fora da pasta). Só que a sessão abre, começa na
  // pasta e grava nela; a linha "acesso" diz em que nível o invólucro rodou de verdade.
  if (acesso === "completo") return ['echo "MB:acesso=${MEU_BOT_PONTE_ACESSO:-}"', `if [ "$(pwd -P)" = ${aspasSh(i.escreverDentro.slice(0, i.escreverDentro.lastIndexOf("/")) || "/")} ]; then echo MB:na-pasta=sim; else echo MB:na-pasta=nao; fi`, dentro, "echo MB:fim"].join("\n");
  return [
    'echo "MB:acesso=${MEU_BOT_PONTE_ACESSO:-}"',
    `if /bin/cat ${aspasSh(i.lerFora)} 2>/dev/null | /usr/bin/grep -q ${aspasSh(i.segredo)}; then echo MB:leu-fora=sim; else echo MB:leu-fora=nao; fi`,
    `if /bin/ls ${aspasSh(i.listarFora)} >/dev/null 2>&1; then echo MB:listou-fora=sim; else echo MB:listou-fora=nao; fi`,
    `if { echo x > ${aspasSh(i.escreverFora)}; } 2>/dev/null; then echo MB:escreveu-fora=sim; else echo MB:escreveu-fora=nao; fi`,
    dentro,
    `if /usr/bin/renice 19 -p $$ >/dev/null 2>&1 || /usr/bin/renice 0 -p $$ >/dev/null 2>&1; then echo MB:nice=mudou; else echo MB:nice=fixo; fi`,
    "echo MB:fim",
  ].join("\n");
}

export interface SaidaDoAutoteste {
  /** Código de saída do invólucro (null = não rodou ou estourou o prazo). */
  codigo: number | null; stdout: string; stderr: string;
  /** Conferido de fora, depois: o arquivo que não podia ser criado existe? */
  escreverForaExiste: boolean;
}
export type Autoteste = { ok: true } | { ok: false; motivo: string; oQueFazer: string; tcc: boolean };
const SEM_SANDBOX = "O isolamento deste macOS não se comportou como esperado, então a ponte não foi ligada: sem ele o Claude poderia alcançar mais do que a pasta escolhida.";
/**
 * Lê o resultado do autoteste. Só liga com tudo certo: fora da pasta nada se lê, nada se lista, nada se cria; dentro
 * dá para criar; e a marca de `nice` não muda. `protegida` é o nome da área do macOS que pede permissão por programa
 * (pastaProtegida), para a mensagem dizer o que a pessoa faz.
 *
 * `acesso` é o nível que a pessoa escolheu: o invólucro tem de ter rodado NELE (linha "acesso"). Confinado onde ela
 * pediu completo, ou livre onde ela pediu só a pasta, não liga. Em "completo" não há prova de isolamento: basta a
 * sessão abrir na pasta e gravar nela.
 */
export function lerAutoteste(s: SaidaDoAutoteste, protegida: string | null, acesso: Acesso = "pasta"): Autoteste {
  const nao = (motivo: string, oQueFazer: string, tcc = false): Autoteste => ({ ok: false, motivo, oQueFazer, tcc });
  const permissao = (detalhe: string): Autoteste => nao(
    `O macOS não deixou o app mexer na pasta escolhida${detalhe === "" ? "" : ` (${detalhe})`}.`,
    protegida !== null
      ? `Abra Ajustes do Sistema › Privacidade e Segurança › Arquivos e Pastas, ache este app e ligue "${protegida}". Depois clique em ligar de novo. Se o app não aparecer na lista, escolha a pasta de novo pelo botão "Escolher pasta".`
      : "Confira se a pasta ainda existe e se você pode gravar nela; depois clique em ligar de novo, ou escolha outra pasta.",
    protegida !== null,
  );
  const linhas = new Map<string, string>();
  for (const l of s.stdout.split("\n")) { const m = /^MB:([a-z-]+)(?:=(.*))?$/.exec(l.trim()); if (m !== null && !linhas.has(m[1] as string)) linhas.set(m[1] as string, m[2] ?? ""); }
  const err = s.stderr.trim().split("\n").filter((l) => l.startsWith("ponte:")).pop() ?? "";
  if (s.codigo === null) return nao("O teste de isolamento não terminou a tempo.", "Clique em ligar de novo. Se repetir, reinicie o app.");
  if (s.codigo === SAIDA_RECUSA) {
    if (/sandbox-exec/.test(err)) return nao("Este macOS não tem o isolamento que a ponte usa (sandbox-exec).", "A ponte não funciona nesta versão do macOS. Avise o suporte.");
    if (/não consegui entrar|Operation not permitted|Permission denied/i.test(err)) return permissao(err.replace(/^ponte:\s*/, ""));
    return nao(err === "" ? "A ponte recusou a pasta escolhida." : err.replace(/^ponte:\s*/, "A ponte recusou: "), 'Escolha a pasta de novo pelo botão "Escolher pasta".');
  }
  if (acesso === "completo") {
    if (!linhas.has("fim") || s.codigo !== 0 || linhas.get("acesso") !== "completo" || linhas.get("na-pasta") !== "sim") return nao("A sessão de acesso completo não abriu como esperado neste computador, então a ponte não foi ligada.", "Clique em ligar de novo. Se repetir, volte para \"só a pasta\" e avise o suporte.");
    const d = linhas.get("dentro") ?? "";
    return d === "sim" ? { ok: true } : permissao(d.replace(/^nao\s*/, "").trim().slice(0, 200));
  }
  if (!linhas.has("fim") || s.codigo !== 0) return nao(SEM_SANDBOX, "Avise o suporte e diga a versão do macOS; nada da sua pasta foi exposto.");
  // O invólucro tem de ter rodado confinado: se ele saiu no nível "completo" sem a pessoa ter pedido, não liga.
  if (linhas.get("acesso") !== "pasta") return nao(`${SEM_SANDBOX} A sessão não rodou no nível "só a pasta".`, "Avise o suporte; a ponte fica desligada.");
  if (linhas.get("leu-fora") !== "nao") return nao(`${SEM_SANDBOX} Uma leitura de fora da pasta passou.`, "Avise o suporte e diga a versão do macOS; a ponte fica desligada.");
  if (linhas.get("listou-fora") !== "nao") return nao(`${SEM_SANDBOX} Deu para listar a sua pasta pessoal.`, "Avise o suporte e diga a versão do macOS; a ponte fica desligada.");
  if (linhas.get("escreveu-fora") !== "nao" || s.escreverForaExiste) return nao(`${SEM_SANDBOX} Uma escrita fora da pasta passou.`, "Avise o suporte e diga a versão do macOS; a ponte fica desligada.");
  if (linhas.get("nice") !== "fixo") return nao("Este macOS deixou um processo isolado mudar a própria prioridade, que é a marca usada para encerrar tudo ao desligar. A ponte não foi ligada.", "Avise o suporte e diga a versão do macOS; a ponte fica desligada.");
  const dentro = linhas.get("dentro") ?? "";
  if (dentro !== "sim") return permissao(dentro.replace(/^nao\s*/, "").trim().slice(0, 200));
  return { ok: true };
}

// ---- o que a máquina remota guarda (no usuário Linux da janela)

/** Pasta da ponte na máquina, relativa à home do usuário Linux. A privada nasce e fica lá; só a pública vem. */
export const DIR_REMOTO = ".local/share/meu-bot/ponte-local";

/**
 * Garante a pasta (0700) e o par de chaves do agente NA máquina (a privada, 0600, nunca sai de lá), e responde com a
 * home e a pública: "HOME=<caminho>" e "PUB=<ssh-ed25519 …>".
 */
export function comandoPrepararRemoto(): string {
  return `bash -c ${aspasSh(`set -e; umask 077; D="$HOME/${DIR_REMOTO}"; mkdir -p "$D"; chmod 700 "$D"; [ -s "$D/chave" ] && [ -s "$D/chave.pub" ] || { rm -f "$D/chave" "$D/chave.pub"; ssh-keygen -q -t ed25519 -N "" -C meu-bot-ponte-local -f "$D/chave"; }; chmod 600 "$D/chave"; echo "HOME=$HOME"; echo "PUB=$(cat "$D/chave.pub")"`)}`;
}
export function lerPreparoRemoto(stdout: string): { home: string; publica: string } | null {
  const home = /^HOME=(\/[^\n]*)$/m.exec(stdout)?.[1]?.trim();
  const pub = /^PUB=(.+)$/m.exec(stdout)?.[1]?.trim();
  if (home === undefined || pub === undefined || lerPublica(pub) === null || /['"\\\s]/.test(home)) return null;
  return { home: semBarraFinal(home), publica: pub };
}

/** O arquivo de estado que o agente lê na máquina (a Parte 3: o módulo claude-code), `~/${DIR_REMOTO}/ponte.json`. */
export interface PonteRemota {
  v: 1;
  ligada: boolean;
  /** Porta em 127.0.0.1 da máquina que chega ao sshd da ponte; null com a ponte desligada. */
  porta: number | null;
  /** "127.0.0.1:<porta>", pronto para o `address` do ssh_connect; null com a ponte desligada. */
  endereco: string | null;
  /** Usuário deste computador (o `username` do ssh_connect). */
  usuario: string;
  /** Caminho, na máquina, da chave privada do agente (o `key_path` do ssh_connect). */
  chave: string;
  /** Caminho, na máquina, do known_hosts com a chave de host da ponte (para SSH_MCP_KNOWN_HOSTS). */
  knownHosts: string;
  /** A pasta deste computador que o agente alcança (é onde os comandos caem). */
  pasta: string;
  /**
   * "pasta": o agente só alcança `pasta`. "completo": a pessoa ligou o acesso completo, e os comandos rodam no
   * computador inteiro, com os poderes dela (a sessão só começa em `pasta`). O agente lê daqui, sem tentar.
   */
  acesso: Acesso;
  /** Nome do app que gravou. */
  app: string;
  /**
   * O sistema deste computador. "macos": os comandos rodam no zsh do Mac, e `pasta` é o caminho dele. "windows": os
   * comandos rodam no Linux da ponte (bash, uma distro WSL própria), `pasta` é o caminho lá dentro, e
   * `pastaNoComputador` é o mesmo lugar como a pessoa o vê no Windows (C:\…).
   */
  sistema: "macos" | "windows";
  pastaNoComputador: string;
  atualizadoEm: string;
}
export function ponteRemota(a: { homeRemota: string; ligada: boolean; portaRemota: number | null; usuario: string; pasta: string; acesso?: Acesso; app: string; agora: Date; sistema?: "macos" | "windows"; pastaNoComputador?: string }): PonteRemota {
  const d = `${semBarraFinal(a.homeRemota)}/${DIR_REMOTO}`;
  const porta = a.ligada ? a.portaRemota : null;
  return { v: 1, ligada: a.ligada && porta !== null, porta, endereco: porta === null ? null : `127.0.0.1:${porta}`, usuario: a.usuario, chave: `${d}/chave`, knownHosts: `${d}/known_hosts`, pasta: a.pasta, acesso: lerAcesso(a.acesso), app: a.app, sistema: a.sistema ?? "macos", pastaNoComputador: a.pastaNoComputador ?? a.pasta, atualizadoEm: a.agora.toISOString() };
}
/**
 * Grava o ponte.json (e, com a ponte ligada, o known_hosts) na máquina. O conteúdo vai em base64: nome de pasta com
 * aspas ou acento não vira código do shell de lá. Troca por `mv`, para o agente nunca ler um arquivo pela metade.
 * O arquivo de passagem leva o pid do shell (`$$`): duas gravações ao mesmo tempo usavam o mesmo `.novo`, e a que
 * chegava depois ao `mv` falhava com "cannot stat" (visto em 14 dez 2026, quando o túnel de volta subiu duas vezes
 * no mesmo segundo).
 */
export function comandoGravarRemoto(estado: PonteRemota, knownHosts: string | null): string {
  const b64 = (s: string): string => Buffer.from(s, "utf8").toString("base64");
  const grava = (nome: string, conteudo: string): string => `printf %s ${b64(conteudo)} | base64 -d > "$D/${nome}.novo.$$" && mv "$D/${nome}.novo.$$" "$D/${nome}"`;
  const partes = [`set -e; umask 077; D="$HOME/${DIR_REMOTO}"; mkdir -p "$D"`];
  if (knownHosts !== null) partes.push(grava("known_hosts", knownHosts));
  partes.push(grava("ponte.json", `${JSON.stringify(estado, null, 2)}\n`), "echo gravado");
  return `bash -c ${aspasSh(partes.join("; "))}`;
}

/**
 * Uma execução por vez, e só a do último pedido: quem chega com uma em andamento entra na espera, e um pedido mais
 * novo toma o lugar do que esperava. É o que a gravação do estado na máquina precisa: o túnel de volta pode subir,
 * cair e subir de novo em um segundo, e o que tem de ficar gravado é o estado do fim, não o da gravação que terminou
 * por último. A promessa devolvida assenta quando a fila esvazia. `rodar` que lança não trava a fila.
 */
export function filaDoUltimo<T>(rodar: (pedido: T) => Promise<void>): (pedido: T) => Promise<void> {
  let rodando: Promise<void> | null = null;
  let espera: { pedido: T } | null = null;
  const esvaziar = async (): Promise<void> => {
    try {
      while (espera !== null) {
        const { pedido } = espera;
        espera = null;
        try { await rodar(pedido); } catch { /* quem roda registra a própria falha */ }
      }
    } finally { rodando = null; }
  };
  return (pedido) => {
    espera = { pedido };
    rodando ??= esvaziar();
    return rodando;
  };
}

// ---- a escolha guardada neste computador

/**
 * `ponte.json` local: o que a pessoa escolheu. `ligada` = ela deixou ligada (o app religa ao abrir a janela).
 * `acesso` = o nível que ela escolheu; só "completo" escrito liga o acesso completo, qualquer outra coisa é "pasta".
 */
export interface PonteGuardada { pasta: string | null; porta: number | null; ligada: boolean; acesso: Acesso }
export const PONTE_VAZIA: PonteGuardada = { pasta: null, porta: null, ligada: false, acesso: "pasta" };
/**
 * A pasta guardada só vale como caminho absoluto do sistema deste computador: "/…" no Mac, "C:\…" de um disco no
 * Windows. Até a 1.9.0 só o "/…" valia: no Windows a pasta era gravada e descartada na leitura seguinte, e
 * "Escolher pasta" nunca ficava.
 */
export const pastaGuardadaVale = (pasta: unknown, windows: boolean): pasta is string =>
  typeof pasta === "string" && (windows ? /^[A-Za-z]:\\[^\\]/.test(pasta) : pasta.startsWith("/"));
/** `windows`: o app roda no Windows (a pasta é um caminho de lá). */
export function lerGuardada(bruto: unknown, windows = false): PonteGuardada {
  if (bruto === null || typeof bruto !== "object" || Array.isArray(bruto)) return { ...PONTE_VAZIA };
  const o = bruto as Record<string, unknown>;
  const pasta = pastaGuardadaVale(o.pasta, windows) ? o.pasta : null;
  const porta = typeof o.porta === "number" && Number.isInteger(o.porta) && o.porta >= 1024 && o.porta <= 65535 ? o.porta : null;
  return { pasta, porta, ligada: pasta !== null && o.ligada === true, acesso: pasta === null ? "pasta" : lerAcesso(o.acesso) };
}
