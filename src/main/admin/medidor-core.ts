/**
 * Variante: admin. Medidor de recursos (root): o histórico de memória e processador de cada usuário da máquina, de
 * minuto em minuto. A aba Usuários só mostra o instante da leitura; para dizer onde está o gargalo quando chegam mais
 * usuários é preciso o que aconteceu entre uma leitura e outra (o pico de ontem à noite, quantas conversas rodavam).
 * Um timer do systemd roda o programa a cada minuto e ele acrescenta uma linha por usuário e uma da máquina num CSV por
 * dia em /var/lib/meu-bot-medidor (só do root, 30 dias). Com `--resumo` o mesmo programa devolve o agregado dos
 * últimos dias, já pronto para a tela: o painel nunca baixa o CSV. Nesta versão ele só mede: não muda teto de ninguém.
 * O programa é Python (a máquina já o tem) e vai embutido aqui, no molde do acessos-vigia-core.ts. O desenho inteiro
 * (freio de conversas, teto elástico só do super admin) está em docs/planos/memoria-elastica.md. Puro: texto e leitura.
 */
import type { GargaloVisao, MedidorDaBox, MedidorResumo } from "../../shared/ipc";

/** Sobe quando o programa muda: a máquina com versão menor aparece como "falta" no Preparar máquina. */
export const MEDIDOR_VERSAO = 1;
export const MEDIDOR_DIR = "/opt/meu-bot-medidor";
export const MEDIDOR_VAR = "/var/lib/meu-bot-medidor";
export const MEDIDOR_UNIDADE = "meu-bot-medidor";
/** Quantos dias o resumo da tela cobre. */
export const RESUMO_DIAS = 7;

export const MEDIDOR_PY = String.raw`#!/usr/bin/env python3
"""
meu-bot-medidor (root): mede a memória e o processador de cada usuário de login e da máquina, de minuto em minuto,
pelo cgroup da fatia de cada um (user-<uid>.slice). Só lê: não muda teto, não mata processo, não fala com a rede.
Grava em /var/lib/meu-bot-medidor/AAAA-MM-DD.csv (UTC), uma linha por usuário e uma da máquina, e apaga os dias com
mais de 30. Roda pelo timer meu-bot-medidor. Com --resumo [dias] imprime o agregado para o painel do admin.

Linha de usuário: quando,U,nome,uid,propria_mb,uso_mb,aperto_mb,teto_mb,espera_mem,espera_cpu,cpu_usec,
  estrangulado_usec,bateu_teto,mortes,conversas,cpu_cota_pct,swap_mb
Linha da máquina: quando,M,total_mb,disponivel_mb,usuarios_propria_mb,usuarios_teto_mb,espera_mem,espera_cpu,carga,
  nucleos,swap_total_mb,swap_livre_mb
"quando" é a hora em segundos (UTC). Campo vazio = sem dado (sem teto, arquivo que a máquina não tem). "propria" é a
memória anônima, a que o kernel não solta; "uso" inclui o cache de arquivos, que ele solta quando falta. bateu_teto,
mortes, cpu_usec e estrangulado_usec são os contadores acumulados do kernel: quem resume tira a diferença.
"""
import fcntl, os, re, sys, time

VERSAO = 1
CG = os.environ.get("MEUBOT_MEDIDOR_CG", "/sys/fs/cgroup")
PROC = os.environ.get("MEUBOT_MEDIDOR_PROC", "/proc")
VAR = os.environ.get("MEUBOT_MEDIDOR_VAR", "/var/lib/meu-bot-medidor")
PASSWD = os.environ.get("MEUBOT_MEDIDOR_PASSWD", "/etc/passwd")
AGORA = int(os.environ.get("MEUBOT_MEDIDOR_AGORA") or time.time())
GUARDA_DIAS = 30
MB = 1048576


def ler(*caminho):
    try:
        with open(os.path.join(*caminho), encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def inteiro(s):
    s = (s or "").strip()
    return int(s) if s.isdigit() else None


def mb(b):
    return None if b is None else int(round(b / MB))


def pares(texto):
    """Linhas "chave valor" (memory.stat, memory.events, cpu.stat) -> {chave: inteiro}."""
    out = {}
    for l in texto.split("\n"):
        p = l.split()
        if len(p) == 2 and p[1].isdigit():
            out[p[0]] = int(p[1])
    return out


def espera(texto):
    """PSI: a parte "some avg60" (por cento do último minuto com algum processo parado esperando)."""
    m = re.search(r"^some .*avg60=([0-9.]+)", texto, re.M)
    return float(m.group(1)) if m else None


def logins():
    """As contas de login (uid de 1000 a 59999, com shell): nome e uid."""
    out = []
    for l in ler(PASSWD).split("\n"):
        p = l.split(":")
        if len(p) < 7 or not p[2].isdigit():
            continue
        if 1000 <= int(p[2]) < 60000 and not p[6].endswith(("nologin", "false")) and re.fullmatch(r"[a-z_][a-z0-9_-]{0,31}", p[0]):
            out.append((p[0], int(p[2])))
    return out


def conversas():
    """Quantas respostas do agente rodam por uid: processos "claude -p" (uma resposta do chat = um processo)."""
    out = {}
    try:
        pids = [d for d in os.listdir(PROC) if d.isdigit()]
    except OSError:
        return out
    for pid in pids:
        try:
            with open(os.path.join(PROC, pid, "cmdline"), "rb") as f:
                args = f.read(4096).split(b"\0")
        except OSError:
            continue
        nomes = [os.path.basename(a.decode("utf-8", "replace")) for a in args[:2]]
        if len(args) < 2 or "claude" not in nomes or not (b"-p" in args[1:4] or b"--print" in args[1:4]):
            continue
        # O dono vem do status (o uid real do processo), não do dono da pasta em /proc.
        m = re.search(r"^Uid:\s+(\d+)", ler(PROC, pid, "status"), re.M)
        if m and int(m.group(1)) >= 1000:
            out[int(m.group(1))] = out.get(int(m.group(1)), 0) + 1
    return out


def cota_cpu(texto):
    """cpu.max ("400000 100000" ou "max 100000") -> por cento de um núcleo; None = sem teto."""
    p = texto.split()
    return int(round(int(p[0]) * 100 / int(p[1]))) if len(p) == 2 and p[0].isdigit() and p[1].isdigit() and int(p[1]) > 0 else None


def linha(campos):
    return ",".join("" if c is None else (("%.2f" % c) if isinstance(c, float) else str(c)) for c in campos)


def medir():
    us = os.path.join(CG, "user.slice")
    rodando = conversas()
    linhas, n = [], 0
    for nome, uid in logins():
        d = os.path.join(us, "user-%d.slice" % uid)
        atual = inteiro(ler(d, "memory.current"))
        st = pares(ler(d, "memory.stat"))
        if atual is None or "anon" not in st:
            continue
        ev, cs = pares(ler(d, "memory.events")), pares(ler(d, "cpu.stat"))
        linhas.append(linha([AGORA, "U", nome, uid, mb(st["anon"]), mb(atual), mb(inteiro(ler(d, "memory.high"))), mb(inteiro(ler(d, "memory.max"))),
                             espera(ler(d, "memory.pressure")), espera(ler(d, "cpu.pressure")), cs.get("usage_usec"), cs.get("throttled_usec"),
                             ev.get("max", 0), ev.get("oom_kill", 0), rodando.get(uid, 0), cota_cpu(ler(d, "cpu.max")), mb(inteiro(ler(d, "memory.swap.current")))]))
        n += 1
    info = {}
    for l in ler(PROC, "meminfo").split("\n"):
        m = re.match(r"^(\w+):\s+(\d+)\s*kB", l)
        if m:
            info[m.group(1)] = int(m.group(2))
    kb = lambda k: None if k not in info else int(round(info[k] / 1024))
    carga = ler(PROC, "loadavg").split()
    try:
        nucleos = len(os.sched_getaffinity(0))
    except (AttributeError, OSError):
        nucleos = os.cpu_count()
    linhas.append(linha([AGORA, "M", kb("MemTotal"), kb("MemAvailable"), mb(pares(ler(us, "memory.stat")).get("anon")), mb(inteiro(ler(us, "memory.max"))),
                         espera(ler(PROC, "pressure", "memory")), espera(ler(PROC, "pressure", "cpu")), float(carga[0]) if carga and re.fullmatch(r"[0-9.]+", carga[0]) else None,
                         inteiro(os.environ.get("MEUBOT_MEDIDOR_NUCLEOS")) or nucleos, kb("SwapTotal"), kb("SwapFree")]))
    return linhas, n


def arquivo_do_dia(quando):
    return os.path.join(VAR, time.strftime("%Y-%m-%d", time.gmtime(quando)) + ".csv")


def gravar():
    os.makedirs(VAR, mode=0o700, exist_ok=True)
    trava = open(os.path.join(VAR, "trava"), "w")
    try:
        fcntl.flock(trava, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("MEDIDOR=ocupado")
        return
    linhas, n = medir()
    arq = arquivo_do_dia(AGORA)
    with open(os.open(arq, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600), "a", encoding="utf-8") as f:
        f.write("\n".join(linhas) + "\n")
    limite = time.strftime("%Y-%m-%d", time.gmtime(AGORA - GUARDA_DIAS * 86400))
    for nome in os.listdir(VAR):
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}\.csv", nome) and nome[:10] < limite:
            try:
                os.unlink(os.path.join(VAR, nome))
            except OSError:
                pass
    print("MEDIDOR=ok usuarios=%d" % n)


def num(s):
    try:
        return float(s) if s != "" else None
    except ValueError:
        return None


def percentil(valores, p):
    v = sorted(valores)
    if not v:
        return None
    return v[min(len(v) - 1, max(0, int(-(-len(v) * p // 100)) - 1))]


def subidas(valores):
    """Soma do que um contador acumulado subiu; quando ele volta (a fatia foi recriada), recomeça a contar dali."""
    total, antes = 0, None
    for v in valores:
        if v is None:
            continue
        if antes is not None and v > antes:
            total += v - antes
        antes = v
    return total


def inclinacao(xs, ys):
    """MB a mais por conversa a mais (mínimos quadrados); None com poucas leituras, sem variação ou sem subida."""
    n = len(xs)
    if n < 10:
        return None
    mx, my = sum(xs) / n, sum(ys) / n
    den = sum((x - mx) ** 2 for x in xs)
    if den <= 0:
        return None
    a = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den
    return a if a > 0 else None


def serie(pontos, fim, passo, n):
    """n baldes de "passo" segundos terminando em "fim": o maior valor de cada um (vazio onde não houve leitura)."""
    baldes = [None] * n
    for quando, v in pontos:
        i = n - 1 - int((fim - quando) // passo)
        if v is not None and 0 <= i < n and (baldes[i] is None or v > baldes[i]):
            baldes[i] = v
    return ",".join("" if b is None else str(int(round(b))) for b in baldes)


def f(v, casas=0):
    return "" if v is None else (("%." + str(casas) + "f") % v)


def resumo(dias):
    desde = AGORA - dias * 86400
    maq, boxes = [], {}
    for d in range(dias + 1):
        for l in ler(arquivo_do_dia(desde + d * 86400)).split("\n"):
            c = l.split(",")
            if len(c) < 12 or not c[0].isdigit() or not (desde <= int(c[0]) <= AGORA):
                continue
            if c[1] == "M":
                maq.append([int(c[0])] + [num(x) for x in c[2:12]])
            elif c[1] == "U" and len(c) >= 17:
                boxes.setdefault(c[2], []).append([int(c[0])] + [num(x) for x in c[4:17]])
    if not maq:
        print("RESUMO=vazio v%d" % VERSAO)
        return
    maq.sort()
    fim, col = maq[-1][0], lambda linhas, i: [x[i] for x in linhas if x[i] is not None]
    print("RESUMO=ok v%d %d %d %d" % (VERSAO, maq[0][0], fim, len(maq)))
    # Máquina: total, teto dos usuários juntos (o de agora), memória própria deles (p50, p95, máximo), o mínimo de
    # memória disponível, a maior espera por memória, e do processador a espera e a carga no percentil 95, e os núcleos.
    u = maq[-1]
    print("\t".join(["M", f(u[1]), f(u[4]), f(percentil(col(maq, 3), 50)), f(percentil(col(maq, 3), 95)), f(max(col(maq, 3) or [0])), f(min(col(maq, 2) or [0])),
                     f(max(col(maq, 5) or [0]), 1), f(percentil(col(maq, 6), 95), 1), f(percentil(col(maq, 7), 95), 1), f(u[8])]))
    for nome in sorted(boxes):
        b = sorted(boxes[nome])
        ult = b[-1]
        # colunas: 1 propria, 2 uso, 3 aperto, 4 teto, 5 espera_mem, 6 espera_cpu, 7 cpu_usec, 8 estrangulado_usec, 9 bateu_teto, 10 mortes, 11 conversas
        apertada = sum(1 for x in b if (x[5] is not None and x[5] >= 10) or (x[3] and x[1] is not None and x[1] >= x[3] * 0.85))
        decorrido = max(1, b[-1][0] - b[0][0])
        com_conv = [x for x in b if x[1] is not None and x[11] is not None]
        print("\t".join(["U", nome, str(len(b)), f(percentil(col(b, 1), 50)), f(percentil(col(b, 1), 95)), f(max(col(b, 1) or [0])), f(ult[4]), f(ult[3]),
                         f(max(col(b, 5) or [0]), 1), f(max(col(b, 6) or [0]), 1), str(apertada), f(subidas([x[8] for x in b]) * 100 / (decorrido * 1e6), 1),
                         str(int(subidas([x[9] for x in b]))), str(int(subidas([x[10] for x in b]))), f(max(col(b, 11) or [0])),
                         f(inclinacao([x[11] for x in com_conv], [x[1] for x in com_conv])),
                         serie([(x[0], x[1]) for x in b], fim, 3600, 24), serie([(x[0], x[1]) for x in b], fim, 6 * 3600, 28)]))


if __name__ == "__main__":
    if "--resumo" in sys.argv[1:]:
        i = sys.argv.index("--resumo")
        resumo(int(sys.argv[i + 1]) if len(sys.argv) > i + 1 and sys.argv[i + 1].isdigit() and 1 <= int(sys.argv[i + 1]) <= 30 else 7)
    else:
        gravar()
`;

const SO_ROOT = `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }`;

/** Estado numa linha, só leitura: `MEDIDOR=<versão instalada, 0 = não tem> <timer ativo 0|1>`. */
export const MEDIDOR_ESTADO_SH = `echo "MEDIDOR=$(sed -n 's/^VERSAO = \\([0-9][0-9]*\\)$/\\1/p' ${MEDIDOR_DIR}/medidor.py 2>/dev/null | head -1 | grep . || echo 0) $(systemctl is-active --quiet ${MEDIDOR_UNIDADE}.timer 2>/dev/null && echo 1 || echo 0)"`;

/** O que o estado diz: instalado nesta versão (ou mais nova) e com o timer rodando. */
export function lerMedidor(out: string): { versao: number; ativo: boolean; ok: boolean } | null {
  const m = /^MEDIDOR=(\d+) ([01])$/m.exec(out);
  if (m === null) return null;
  const versao = Number(m[1]), ativo = m[2] === "1";
  return { versao, ativo, ok: versao >= MEDIDOR_VERSAO && ativo };
}

/**
 * Instala ou atualiza o medidor: o programa em /opt (só do root), serviço e timer do systemd (1 min depois do boot e a
 * cada minuto) e uma primeira medida para conferir. Precisa de cgroup v2 (é de onde vêm os números por usuário).
 * Saída: `MEDIDOR=ok v<versão>` ou `ERRO=<motivo>`.
 */
export function medidorInstalarSh(): string {
  const fim = (s: string): string => s.replace(/\n?$/, "\n");
  return `${SO_ROOT}
command -v python3 >/dev/null 2>&1 || { echo "ERRO=esta máquina não tem python3"; exit 0; }
command -v systemctl >/dev/null 2>&1 || { echo "ERRO=esta máquina não tem systemd"; exit 0; }
[ -f /sys/fs/cgroup/user.slice/memory.stat ] || { echo "ERRO=esta máquina não tem cgroup v2 no user.slice: não há de onde medir cada usuário"; exit 0; }
umask 077
mkdir -p ${MEDIDOR_DIR} ${MEDIDOR_VAR} || { echo "ERRO=não consegui criar ${MEDIDOR_DIR}"; exit 0; }
cat > ${MEDIDOR_DIR}/medidor.py.novo <<'MEUBOT_MEDIDOR_PY'
${fim(MEDIDOR_PY)}MEUBOT_MEDIDOR_PY
python3 -m py_compile ${MEDIDOR_DIR}/medidor.py.novo 2>/dev/null || { rm -f ${MEDIDOR_DIR}/*.novo; echo "ERRO=o python3 desta máquina não aceitou o programa do medidor"; exit 0; }
rm -rf ${MEDIDOR_DIR}/__pycache__
mv -f ${MEDIDOR_DIR}/medidor.py.novo ${MEDIDOR_DIR}/medidor.py
chown -R root:root ${MEDIDOR_DIR} ${MEDIDOR_VAR}; chmod 700 ${MEDIDOR_DIR} ${MEDIDOR_VAR}; chmod 600 ${MEDIDOR_DIR}/*.py
cat > /etc/systemd/system/${MEDIDOR_UNIDADE}.service <<'MEUBOT_MEDIDOR_UNIT'
[Unit]
Description=meu-bot: medidor de recursos (memória e processador de cada usuário, para o histórico do admin)

[Service]
Type=oneshot
ExecStart=/usr/bin/env python3 ${MEDIDOR_DIR}/medidor.py
Nice=10
MEUBOT_MEDIDOR_UNIT
cat > /etc/systemd/system/${MEDIDOR_UNIDADE}.timer <<'MEUBOT_MEDIDOR_UNIT'
[Unit]
Description=meu-bot: medidor de recursos, a cada minuto

[Timer]
OnBootSec=1min
OnUnitActiveSec=1min
AccuracySec=5s

[Install]
WantedBy=timers.target
MEUBOT_MEDIDOR_UNIT
chmod 644 /etc/systemd/system/${MEDIDOR_UNIDADE}.service /etc/systemd/system/${MEDIDOR_UNIDADE}.timer
systemctl daemon-reload
systemctl enable --now ${MEDIDOR_UNIDADE}.timer >/dev/null 2>&1 || { echo "ERRO=não consegui ligar o timer do medidor"; exit 0; }
R=$(python3 ${MEDIDOR_DIR}/medidor.py 2>&1 | tail -1)
case "$R" in
  MEDIDOR=ok*|MEDIDOR=ocupado) echo "MEDIDOR=ok v${MEDIDOR_VERSAO}" ;;
  *) echo "ERRO=o medidor não rodou: $R" ;;
esac`;
}

/** O resumo dos últimos `dias` (1 a 30), calculado na máquina: `RESUMO=ok …`, uma linha `M` e uma `U` por usuário. */
export function medidorResumoSh(dias: number = RESUMO_DIAS): string {
  if (!Number.isInteger(dias) || dias < 1 || dias > 30) throw new Error("o resumo cobre de 1 a 30 dias");
  return `${SO_ROOT}
[ -f ${MEDIDOR_DIR}/medidor.py ] || { echo "RESUMO=sem-medidor"; exit 0; }
python3 ${MEDIDOR_DIR}/medidor.py --resumo ${dias} 2>/dev/null || echo "ERRO=o medidor não conseguiu resumir"`;
}

const n = (v: string | undefined): number | null => (v !== undefined && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null);
const serieDe = (v: string | undefined): (number | null)[] => (v === undefined || v === "" ? [] : v.split(",").map((x) => n(x)));

/**
 * A saída do `--resumo`. null = a máquina não respondeu como root ou o programa falhou; `{ estado: "sem-medidor" }` =
 * ainda não instalado; `"vazio"` = instalado, mas sem nenhuma leitura no período (acabou de ser ligado).
 */
export function lerResumo(out: string): MedidorResumo | null {
  if (/^RESUMO=sem-medidor$/m.test(out)) return { estado: "sem-medidor", desde: null, ate: null, leituras: 0, maquina: null, boxes: [] };
  if (/^RESUMO=vazio /m.test(out)) return { estado: "vazio", desde: null, ate: null, leituras: 0, maquina: null, boxes: [] };
  const c = /^RESUMO=ok v\d+ (\d+) (\d+) (\d+)$/m.exec(out);
  if (c === null) return null;
  let maquina: MedidorResumo["maquina"] = null;
  const boxes: MedidorDaBox[] = [];
  for (const l of out.split("\n")) {
    const p = l.split("\t");
    if (p[0] === "M" && p.length >= 11) {
      maquina = { totalMb: n(p[1]), tetoUsuariosMb: n(p[2]), propriaP50Mb: n(p[3]), propriaP95Mb: n(p[4]), propriaMaxMb: n(p[5]), disponivelMinMb: n(p[6]), esperaMemMax: n(p[7]), esperaCpuP95: n(p[8]), cargaP95: n(p[9]), nucleos: n(p[10]) };
    } else if (p[0] === "U" && p.length >= 18 && /^[a-z_][a-z0-9_-]{0,31}$/.test(p[1] ?? "")) {
      boxes.push({
        nome: p[1]!, leituras: n(p[2]) ?? 0, propriaP50Mb: n(p[3]), propriaP95Mb: n(p[4]), propriaMaxMb: n(p[5]), tetoMb: n(p[6]), apertoMb: n(p[7]),
        esperaMemMax: n(p[8]), esperaCpuMax: n(p[9]), minutosApertada: n(p[10]) ?? 0, estranguladoPct: n(p[11]), bateuNoTeto: n(p[12]) ?? 0, mortes: n(p[13]) ?? 0,
        conversasMax: n(p[14]), mbPorConversa: n(p[15]), serie24h: serieDe(p[16]), serie7d: serieDe(p[17]),
      });
    }
  }
  return { estado: "ok", desde: Number(c[1]) * 1000, ate: Number(c[2]) * 1000, leituras: Number(c[3]), maquina, boxes };
}

/** A partir de quanto um recurso deixa de ser "folga": aviso e erro, em % do que a máquina tem. */
export const GARGALO_NIVEIS = { aviso: 75, erro: 90 } as const;
/** Quanto do teto dos usuários se conta como usável ao estimar quantos usuários a mais cabem. */
const USAVEL_PCT = 85;

/**
 * Onde a máquina aperta primeiro, pelo que foi medido (não pela soma dos tetos: teto não é reserva).
 * - RAM: o pior momento da memória própria de todos os usuários juntos contra o teto deles (user.slice), ou contra a
 *   RAM total quando não há teto.
 * - Processador: a carga no percentil 95 contra os núcleos (carga acima dos núcleos = fila para rodar).
 * O gargalo é o recurso mais usado; abaixo do nível de aviso não há gargalo, só o mais perto. `cabemMais` é a estimativa
 * de quantos usuários como os de hoje ainda cabem na RAM: a folga até 85% do teto dividida pelo uso típico (p95) de um
 * usuário ativo. null sem medida suficiente.
 */
export function gargaloDe(r: MedidorResumo | null): GargaloVisao | null {
  if (r === null || r.estado !== "ok" || r.maquina === null) return null;
  const m = r.maquina;
  const tetoMb = m.tetoUsuariosMb ?? m.totalMb;
  const ramPct = tetoMb !== null && tetoMb > 0 && m.propriaMaxMb !== null ? Math.round((m.propriaMaxMb * 100) / tetoMb) : null;
  const cpuPct = m.nucleos !== null && m.nucleos > 0 && m.cargaP95 !== null ? Math.round((m.cargaP95 * 100) / m.nucleos) : null;
  const itens: GargaloVisao["itens"] = [];
  const gb = (mb: number): string => `${(mb / 1024).toFixed(1).replace(".", ",")} GB`;
  if (ramPct !== null) itens.push({ recurso: "ram", usoPct: ramPct, texto: `memória: ${gb(m.propriaMaxMb!)} de ${gb(tetoMb!)} no pior momento (${ramPct}%)` });
  if (cpuPct !== null) itens.push({ recurso: "cpu", usoPct: cpuPct, texto: `processador: carga ${String(m.cargaP95).replace(".", ",")} para ${m.nucleos} núcleo${m.nucleos === 1 ? "" : "s"} em 95% do tempo (${cpuPct}%)` });
  if (itens.length === 0) return null;
  const pior = [...itens].sort((a, b) => b.usoPct - a.usoPct)[0]!;
  const nivel = pior.usoPct >= GARGALO_NIVEIS.erro ? "erro" : pior.usoPct >= GARGALO_NIVEIS.aviso ? "aviso" : "ok";
  const ativos = r.boxes.map((b) => b.propriaP95Mb ?? 0).filter((v) => v >= 64);
  const tipicoMb = ativos.length === 0 ? null : Math.round(ativos.reduce((s, v) => s + v, 0) / ativos.length);
  const cabemMais = tipicoMb === null || tipicoMb <= 0 || tetoMb === null || m.propriaMaxMb === null ? null : Math.max(0, Math.floor(((tetoMb * USAVEL_PCT) / 100 - m.propriaMaxMb) / tipicoMb));
  const apertadas = r.boxes.filter((b) => b.minutosApertada > 0 || b.mortes > 0).map((b) => b.nome);
  return { recurso: pior.recurso, usoPct: pior.usoPct, nivel, itens, tipicoMb, cabemMais, apertadas, desde: r.desde, ate: r.ate, leituras: r.leituras };
}
