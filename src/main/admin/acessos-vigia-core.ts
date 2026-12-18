/**
 * Variante: admin. Vigia de acessos (root): o registro de quem entrou por SSH que o admin não forja. O nome que o app
 * de um admin declara na auditoria é o que ele quiser; aqui quem escreve é a máquina, como root, a partir do journal do
 * sshd (a impressão digital da chave que entrou) e dos arquivos do root (de quem é cada chave). Um timer do systemd
 * roda o programa a cada 5 minutos e ele grava, no registro de auditoria do root:
 *   - `acesso.entrou`: uma chave do root entrou como root, um admin entrou numa box em que o root o autorizou, ou
 *     entrou numa box uma chave que não é do cliente nem de entrega (uma linha por chave, conta e IP a cada sessão:
 *     entradas com menos de 1 h entre si são a mesma);
 *   - `acesso.chave-desconhecida`: uma chave no authorized_keys de uma conta que não é do cliente, de entrega nem do
 *     root (só avisa, uma vez por chave: o dono da conta pode ter posto);
 *   - `acesso.chave-plantada`: a chave de um admin autorizado numa conta apareceu também no authorized_keys dela (a
 *     cópia que sobreviveria à revogação): o vigia tira a cópia, com o arquivo de antes guardado ao lado.
 * O programa é Python (a máquina já o tem, e o auditoria.py que grava a linha é Python); vai embutido aqui, como os
 * scripts de shell dos outros cores, para não virar componente do backend. Puro: só texto e leitura de saída.
 */

/** Sobe quando o programa muda: a máquina com versão menor aparece como "falta" no Preparar máquina. */
export const VIGIA_VERSAO = 1;
export const VIGIA_DIR = "/opt/meu-bot-acessos-vigia";
export const VIGIA_VAR = "/var/lib/meu-bot-acessos-vigia";
export const VIGIA_UNIDADE = "meu-bot-acessos-vigia";

export const VIGIA_PY = String.raw`#!/usr/bin/env python3
"""
meu-bot-acessos-vigia (root): quem entrou por SSH e que chaves abrem cada conta, gravado no registro de auditoria do
root. O nome de cada chave vem dos arquivos do root (/root/.ssh/authorized_keys e /etc/ssh/meu-bot-admin/<conta>),
nunca do que um app declara. Roda pelo timer meu-bot-acessos-vigia; o estado fica em /var/lib/meu-bot-acessos-vigia.
Com --simular só imprime o que gravaria: não escreve no registro, não mexe em chave e não guarda estado.
"""
import base64, fcntl, hashlib, json, os, re, stat, subprocess, sys, time

VERSAO = 1
ADM = os.environ.get("MEUBOT_VIGIA_ADM", "/etc/ssh/meu-bot-admin")
VAR = os.environ.get("MEUBOT_VIGIA_VAR", "/var/lib/meu-bot-acessos-vigia")
PASSWD = os.environ.get("MEUBOT_VIGIA_PASSWD", "/etc/passwd")
AQUI = os.path.dirname(os.path.abspath(__file__))
SESSAO = 3600
SIMULAR = "--simular" in sys.argv[1:]
TIPOS = ("ssh-", "ecdsa-", "sk-")
ACEITO = re.compile(r"^Accepted publickey for (\S+) from (\S+) port \d+ ssh2: \S+ (SHA256:\S+)")
NOSSAS = re.compile(r"^meu-bot-(cliente:.*|entrega|ponte-local|auditoria:[\w.-]+)$")
ADMIN = re.compile(r"^meu-bot-admin:(.+)$")


def chaves(arq):
    """As chaves de um authorized_keys: corpo (tipo + base64), impressão digital (a do ssh-keygen -l) e comentário."""
    out = []
    try:
        linhas = open(arq, encoding="utf-8", errors="replace").read().split("\n")
    except OSError:
        return out
    for l in linhas:
        p = l.strip().split()
        if not p or p[0].startswith("#"):
            continue
        i = next((k for k, x in enumerate(p) if x.startswith(TIPOS) and k + 1 < len(p) and p[k + 1].startswith("AAAA")), None)
        if i is None:
            continue
        try:
            fp = "SHA256:" + base64.b64encode(hashlib.sha256(base64.b64decode(p[i + 1], validate=True)).digest()).decode().rstrip("=")
        except ValueError:
            continue
        out.append({"corpo": p[i] + " " + p[i + 1], "fp": fp, "comentario": " ".join(p[i + 2:])})
    return out


def contas():
    """A pasta do root e as contas de login (uid >= 1000 com shell): nome, pasta, uid e gid."""
    root, out = "/root", []
    for l in open(PASSWD, encoding="utf-8", errors="replace"):
        p = l.rstrip("\n").split(":")
        if len(p) < 7 or not p[2].isdigit():
            continue
        if p[0] == "root":
            root = p[5]
        elif int(p[2]) >= 1000 and p[0] != "nobody" and not p[6].endswith(("nologin", "false")) and re.fullmatch(r"[a-z_][a-z0-9_-]{0,31}", p[0]):
            out.append((p[0], p[5], int(p[2]), int(p[3]) if p[3].isdigit() else int(p[2])))
    return root, out


def nome_da(k):
    m = ADMIN.match(k["comentario"])
    return m.group(1).strip()[:40] if m else (k["comentario"][:40] or "chave sem nome")


def journal(cursor):
    """Entradas por chave que o sshd aceitou desde o cursor (primeira vez: a última hora): (quando, conta, ip, fp)."""
    cmd = ["journalctl", "-u", "ssh", "-u", "sshd", "-o", "json", "--no-pager"] + (["--after-cursor", cursor] if cursor else ["--since", "-1h"])
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=120)
    if r.returncode != 0 and cursor:
        # Cursor que o journal já rodou para fora: recomeça da última hora em vez de parar de registrar.
        r = subprocess.run(cmd[:7] + ["--since", "-1h"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=120)
    entradas, ultimo = [], cursor
    for l in r.stdout.decode("utf-8", "replace").split("\n"):
        if not l.startswith("{"):
            continue
        try:
            o = json.loads(l)
        except ValueError:
            continue
        ultimo = o.get("__CURSOR") or ultimo
        m = ACEITO.match(o.get("MESSAGE")) if isinstance(o.get("MESSAGE"), str) else None
        if m:
            try:
                quando = int(o.get("__REALTIME_TIMESTAMP", 0)) // 1000000
            except (TypeError, ValueError):
                quando = int(time.time())
            entradas.append((quando, m.group(1), m.group(2), m.group(3)))
    return entradas, ultimo


def porta_do_sshd():
    try:
        r = subprocess.run(["sshd", "-T"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=30)
        return next((l.split()[1] for l in r.stdout.decode("utf-8", "replace").split("\n") if l.startswith("port ") and l.split()[1].isdigit()), "22")
    except (OSError, subprocess.SubprocessError):
        return "22"


PENDENTES = []


def escrever(acao, alvo, detalhe):
    """Uma linha no registro do root; False se o auditoria.py não gravou. O auditoria.py tira o id da máquina do
    usuário e da porta do SSH: sem sessão SSH (aqui é o systemd), vão os mesmos que o app do admin vê como root."""
    e = {"quem": {"tipo": "sistema", "nome": "vigia de acessos"}, "app": "backend", "acao": acao, "alvo": alvo, "detalhe": detalhe}
    b64 = base64.urlsafe_b64encode(json.dumps(e, ensure_ascii=False).encode("utf-8")).decode().rstrip("=")
    amb = dict(os.environ, USER="root", LOGNAME="root", SSH_CONNECTION="0.0.0.0 0 0.0.0.0 " + PORTA[0])
    try:
        subprocess.run([sys.executable, os.path.join(AQUI, "auditoria.py"), "gravar", b64], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=amb, check=True, timeout=60)
        return True
    except (OSError, subprocess.SubprocessError):
        return False


def gravar(acao, alvo, detalhe):
    """Grava a linha; a que não gravou (disco cheio, registro travado) fica na fila do estado, com a hora em que
    aconteceu, e é tentada de novo no começo da próxima rodada: nada se perde calado."""
    if SIMULAR:
        print("GRAVARIA " + acao + " | " + alvo + " | " + detalhe)
    elif not escrever(acao, alvo, detalhe):
        PENDENTES.append([acao, alvo, (detalhe + " · aconteceu em " + time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime()))[:300]])


PORTA = ["22"]


def regravar_sem(arq, corpo):
    """Tira do arquivo as linhas com a chave, guardando o de antes ao lado. Só arquivo regular, sem seguir link, e a
    troca é atômica (um arquivo novo que toma o lugar do antigo): se o processo morrer no meio, a conta não fica
    com o authorized_keys vazio."""
    st = os.lstat(arq)
    if not stat.S_ISREG(st.st_mode):
        raise OSError("o authorized_keys não é um arquivo regular")
    with open(os.open(arq, os.O_RDONLY | os.O_NOFOLLOW), encoding="utf-8", errors="replace") as f:
        texto = f.read()
    copia = arq + ".antes-" + time.strftime("%Y%m%d-%H%M%S")
    with open(os.open(copia, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600), "w", encoding="utf-8") as c:
        c.write(texto)
    fica = [l for l in texto.split("\n") if corpo not in " ".join(l.split())]
    novo = arq + ".meu-bot-novo"
    with open(os.open(novo, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, st.st_mode & 0o777), "w", encoding="utf-8") as f:
        f.write("\n".join(fica))
    os.replace(novo, arq)


def tirar(arq, corpo, uid, gid):
    """Roda o regravar_sem COMO A CONTA (processo filho que larga o root): a pasta ~/.ssh é da conta, e o que ela
    apontar por link para fora dali o filho não alcança, porque o kernel só o deixa mexer no que é da conta. True se
    tirou."""
    if SIMULAR:
        return True
    filho = os.fork()
    if filho == 0:
        try:
            if os.geteuid() == 0:
                os.setgroups([])
                os.setgid(gid)
                os.setuid(uid)
            regravar_sem(arq, corpo)
            os._exit(0)
        except BaseException:
            os._exit(1)
    return os.waitpid(filho, 0)[1] == 0


def main():
    if not SIMULAR:
        os.makedirs(VAR, mode=0o700, exist_ok=True)
        trava = open(os.path.join(VAR, "trava"), "w")
        try:
            fcntl.flock(trava, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            print("VIGIA=ocupado")
            return
    arq_estado = os.path.join(VAR, "estado.json")
    try:
        estado = json.load(open(arq_estado, encoding="utf-8"))
    except (OSError, ValueError):
        estado = {}
    visto = estado.get("visto") if isinstance(estado.get("visto"), dict) else {}
    avisadas = set(estado.get("avisadas") if isinstance(estado.get("avisadas"), list) else [])

    PORTA[0] = porta_do_sshd()
    # O que não gravou na rodada passada vai primeiro (se falhar de novo, volta para a fila).
    for p in (estado.get("pendentes") if isinstance(estado.get("pendentes"), list) else [])[:500]:
        if isinstance(p, list) and len(p) == 3 and all(isinstance(x, str) for x in p) and not SIMULAR and not escrever(p[0], p[1], p[2]):
            PENDENTES.append(p)
    casa_root, logins = contas()
    do_root = chaves(os.path.join(casa_root, ".ssh", "authorized_keys")) + chaves(os.path.join(casa_root, ".ssh", "authorized_keys2"))
    fp_root = {k["fp"]: nome_da(k) for k in do_root}
    autorizadas = {c: chaves(os.path.join(ADM, c)) for c, _, _, _ in logins}
    admin_de = {k["corpo"]: nome_da(k) for ks in autorizadas.values() for k in ks}
    proprias = {c: {k["fp"]: k for a in ("authorized_keys", "authorized_keys2") for k in chaves(os.path.join(casa, ".ssh", a))} for c, casa, _, _ in logins}

    # 1. Quem entrou: toda entrada como root; a de um admin na box em que o root o autorizou; e a de uma chave da própria
    # conta que não é do cliente nem de entrega (ninguém a autorizou pelo meu-bot). Chave do root que entra numa box não
    # conta (quem tem o root já tem tudo), nem a do cliente na conta dele.
    entradas, cursor = journal(estado.get("cursor") if isinstance(estado.get("cursor"), str) else "")
    n_entradas = 0
    for quando, conta, ip, fp in sorted(entradas):
        if conta == "root":
            nome = fp_root.get(fp, "chave que não está mais no root")
        else:
            nome = next((nome_da(k) for k in autorizadas.get(conta, []) if k["fp"] == fp), None)
            if fp in fp_root:
                continue
            if nome is None:
                k = proprias.get(conta, {}).get(fp)
                if k is None or NOSSAS.match(k["comentario"]):
                    continue
                nome = ("admin " + admin_de[k["corpo"]] + " (sem autorização do root)") if k["corpo"] in admin_de else ("chave não autorizada (" + (k["comentario"][:40] or "sem comentário") + ")")
        chave = conta + "|" + fp + "|" + ip
        if quando - int(visto.get(chave, 0)) > SESSAO:
            gravar("acesso.entrou", (nome + " → " + conta + " · IP " + ip)[:120], fp)
            n_entradas += 1
        visto[chave] = max(quando, int(visto.get(chave, 0)))
    limite = int(time.time()) - 7 * 86400
    visto = {k: v for k, v in visto.items() if int(v) >= limite}

    # 2 e 3. As chaves no authorized_keys de cada conta.
    n_desconhecidas, n_plantadas, presentes = 0, 0, set()
    for conta, casa, uid, gid in logins:
        suas = {k["corpo"] for k in autorizadas.get(conta, [])}
        for nome_arq in ("authorized_keys", "authorized_keys2"):
            arq = os.path.join(casa, ".ssh", nome_arq)
            for k in chaves(arq):
                ficou = False
                if k["corpo"] in suas:
                    # A autorização deste admin nesta conta vale pelo arquivo do root: a cópia aqui sobreviveria à revogação.
                    if tirar(arq, k["corpo"], uid, gid):
                        gravar("acesso.chave-plantada", conta, (admin_de[k["corpo"]] + " · " + k["fp"])[:300])
                        n_plantadas += 1
                        continue
                    ficou = True
                elif k["fp"] in fp_root or NOSSAS.match(k["comentario"]):
                    continue
                marca = conta + "|" + k["fp"]
                presentes.add(marca)
                if marca in avisadas:
                    continue
                de_quem = ("cópia da chave do admin " + admin_de[k["corpo"]] + " que o vigia não conseguiu tirar (o arquivo não é regular ou a conta não pode regravá-lo)") if ficou else ("do admin " + admin_de[k["corpo"]] + ", que o root não autorizou nesta conta") if k["corpo"] in admin_de else (k["comentario"][:80] or "sem comentário")
                gravar("acesso.chave-desconhecida", conta, (de_quem + " · " + k["fp"])[:300])
                n_desconhecidas += 1

    if not SIMULAR:
        novo = {"v": VERSAO, "cursor": cursor, "visto": visto, "avisadas": sorted(presentes), "pendentes": PENDENTES[-500:]}
        tmp = arq_estado + ".tmp"
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            json.dump(novo, f)
        os.replace(tmp, arq_estado)
    print("VIGIA=ok entradas=%d desconhecidas=%d plantadas=%d falhas=%d" % (n_entradas, n_desconhecidas, n_plantadas, len(PENDENTES)))


if __name__ == "__main__":
    main()
`;

const SO_ROOT = `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }`;

/** Estado numa linha, só leitura: `VIGIA=<versão instalada, 0 = não tem> <timer ativo 0|1>`. */
export const VIGIA_ESTADO_SH = `echo "VIGIA=$(sed -n 's/^VERSAO = \\([0-9][0-9]*\\)$/\\1/p' ${VIGIA_DIR}/acessos-vigia.py 2>/dev/null | head -1 | grep . || echo 0) $(systemctl is-active --quiet ${VIGIA_UNIDADE}.timer 2>/dev/null && echo 1 || echo 0)"`;

/** O que o estado diz: instalado nesta versão (ou mais nova) e com o timer rodando. */
export function lerVigia(out: string): { versao: number; ativo: boolean; ok: boolean } | null {
  const m = /^VIGIA=(\d+) ([01])$/m.exec(out);
  if (m === null) return null;
  const versao = Number(m[1]), ativo = m[2] === "1";
  return { versao, ativo, ok: versao >= VIGIA_VERSAO && ativo };
}

/**
 * Instala ou atualiza o vigia: o programa e o auditoria.py (o mesmo do backend, `auditoriaPy`) em /opt, só do root;
 * serviço e timer do systemd (2 min depois do boot e a cada 5 min); roda uma vez para conferir.
 * Saída: `VIGIA=ok v<versão>` ou `ERRO=<motivo>`.
 */
export function vigiaInstalarSh(auditoriaPy: string): string {
  if (/^MEUBOT_VIGIA_(PY|AUD)$/m.test(auditoriaPy)) throw new Error("o auditoria.py não pode conter o marcador do instalador");
  const fim = (s: string): string => s.replace(/\n?$/, "\n");
  return `${SO_ROOT}
command -v python3 >/dev/null 2>&1 || { echo "ERRO=esta máquina não tem python3"; exit 0; }
command -v journalctl >/dev/null 2>&1 && command -v systemctl >/dev/null 2>&1 || { echo "ERRO=esta máquina não tem systemd (journalctl e systemctl)"; exit 0; }
umask 077
mkdir -p ${VIGIA_DIR} ${VIGIA_VAR} || { echo "ERRO=não consegui criar ${VIGIA_DIR}"; exit 0; }
cat > ${VIGIA_DIR}/acessos-vigia.py.novo <<'MEUBOT_VIGIA_PY'
${fim(VIGIA_PY)}MEUBOT_VIGIA_PY
cat > ${VIGIA_DIR}/auditoria.py.novo <<'MEUBOT_VIGIA_AUD'
${fim(auditoriaPy)}MEUBOT_VIGIA_AUD
python3 -m py_compile ${VIGIA_DIR}/acessos-vigia.py.novo ${VIGIA_DIR}/auditoria.py.novo 2>/dev/null || { rm -f ${VIGIA_DIR}/*.novo; echo "ERRO=o python3 desta máquina não aceitou o programa do vigia"; exit 0; }
rm -rf ${VIGIA_DIR}/__pycache__
mv -f ${VIGIA_DIR}/acessos-vigia.py.novo ${VIGIA_DIR}/acessos-vigia.py; mv -f ${VIGIA_DIR}/auditoria.py.novo ${VIGIA_DIR}/auditoria.py
chown -R root:root ${VIGIA_DIR} ${VIGIA_VAR}; chmod 700 ${VIGIA_DIR} ${VIGIA_VAR}; chmod 600 ${VIGIA_DIR}/*.py
cat > /etc/systemd/system/${VIGIA_UNIDADE}.service <<'MEUBOT_VIGIA_UNIT'
[Unit]
Description=meu-bot: vigia de acessos (quem entrou por SSH, chaves que ninguém autorizou)

[Service]
Type=oneshot
ExecStart=/usr/bin/env python3 ${VIGIA_DIR}/acessos-vigia.py
Nice=10
MEUBOT_VIGIA_UNIT
cat > /etc/systemd/system/${VIGIA_UNIDADE}.timer <<'MEUBOT_VIGIA_UNIT'
[Unit]
Description=meu-bot: vigia de acessos, a cada 5 minutos

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
AccuracySec=30s

[Install]
WantedBy=timers.target
MEUBOT_VIGIA_UNIT
chmod 644 /etc/systemd/system/${VIGIA_UNIDADE}.service /etc/systemd/system/${VIGIA_UNIDADE}.timer
systemctl daemon-reload
systemctl enable --now ${VIGIA_UNIDADE}.timer >/dev/null 2>&1 || { echo "ERRO=não consegui ligar o timer do vigia"; exit 0; }
R=$(python3 ${VIGIA_DIR}/acessos-vigia.py 2>&1 | tail -1)
case "$R" in
  VIGIA=ok*falhas=0|VIGIA=ocupado) echo "VIGIA=ok v${VIGIA_VERSAO}" ;;
  VIGIA=ok*) echo "ERRO=o vigia está instalado, mas não conseguiu gravar na auditoria do root (\${R##* }): veja o disco e /root/.local/share/meu-bot" ;;
  *) echo "ERRO=o vigia não rodou: $R" ;;
esac`;
}
