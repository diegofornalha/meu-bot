/**
 * Variante: admin. Medidor de recursos (root): o histórico de memória e processador de cada usuário da máquina, de
 * minuto em minuto. A aba Usuários só mostra o instante da leitura; para dizer onde está o gargalo quando chegam mais
 * usuários é preciso o que aconteceu entre uma leitura e outra (o pico de ontem à noite, quantas conversas rodavam).
 * Um timer do systemd roda o programa a cada minuto e ele acrescenta uma linha por usuário e uma da máquina num CSV por
 * dia em /var/lib/meu-bot-medidor (só do root, 30 dias). Com `--resumo` o mesmo programa devolve o agregado dos
 * últimos dias, já pronto para a tela: o painel nunca baixa o CSV.
 * Desde a versão 2 ele também cuida do teto elástico: só nas boxes que o super admin marcou, e só com o modo "ligado".
 * O padrão é simulação (registra o que faria e não mexe em nada); box sem a marca nunca tem o teto mudado por ele.
 * O programa é Python (a máquina já o tem) e vai embutido aqui, no molde do acessos-vigia-core.ts. O desenho inteiro
 * (freio de conversas, teto elástico só do super admin) está em docs/planos/memoria-elastica.md. Puro: texto e leitura.
 */
import type { ElasticaDaBox, ElasticaModo, ElasticaVisao, GargaloVisao, MedidorDaBox, MedidorResumo } from "../../shared/ipc";

/** Sobe quando o programa muda: a máquina com versão menor aparece como "falta" no Preparar máquina. */
export const MEDIDOR_VERSAO = 2;
export const MEDIDOR_DIR = "/opt/meu-bot-medidor";
export const MEDIDOR_VAR = "/var/lib/meu-bot-medidor";
export const MEDIDOR_UNIDADE = "meu-bot-medidor";
/** Quantos dias o resumo da tela cobre. */
export const RESUMO_DIAS = 7;
/** Onde fica a marca de memória elástica (só do root): o modo e a faixa de cada box marcada. */
export const ELASTICA_CONF = "/etc/meu-bot/memoria-elastica.json";
/** A faixa que o painel propõe ao marcar uma box (MB), os limites aceitos e o degrau do teto. */
export const ELASTICA_PADRAO = { baseMb: 3072, maxMb: 10240 } as const;
export const ELASTICA_FAIXA = { minMb: 512, maxMb: 1_048_576, degrauMb: 1024 } as const;
export const ELASTICA_MODOS: readonly ElasticaModo[] = ["desligado", "simulacao", "ligado"];

export const MEDIDOR_PY = String.raw`#!/usr/bin/env python3
"""
meu-bot-medidor (root): mede a memória e o processador de cada usuário de login e da máquina, de minuto em minuto,
pelo cgroup da fatia de cada um (user-<uid>.slice). Não mata processo nem fala com a rede.
Grava em /var/lib/meu-bot-medidor/AAAA-MM-DD.csv (UTC), uma linha por usuário e uma da máquina, e apaga os dias com
mais de 30. Roda pelo timer meu-bot-medidor. Com --resumo [dias] imprime o agregado para o painel do admin.

Teto elástico: só nas boxes marcadas em /etc/meu-bot/memoria-elastica.json (quem marca é o super admin, pelo painel),
o teto de memória acompanha o uso dentro da faixa da box (base e máximo), um degrau de 1024 MB por vez. Box sem a marca
nunca tem o teto mexido por aqui. Em modo de simulação (o padrão) nada muda na máquina: o que ele faria fica em
elastico.csv. --elastico imprime o estado; --marcar, --desmarcar e --modo mudam a marca.

Linha de usuário: quando,U,nome,uid,propria_mb,uso_mb,aperto_mb,teto_mb,espera_mem,espera_cpu,cpu_usec,
  estrangulado_usec,bateu_teto,mortes,conversas,cpu_cota_pct,swap_mb
Linha da máquina: quando,M,total_mb,disponivel_mb,usuarios_propria_mb,usuarios_teto_mb,espera_mem,espera_cpu,carga,
  nucleos,swap_total_mb,swap_livre_mb
"quando" é a hora em segundos (UTC). Campo vazio = sem dado (sem teto, arquivo que a máquina não tem). "propria" é a
memória anônima, a que o kernel não solta; "uso" inclui o cache de arquivos, que ele solta quando falta. bateu_teto,
mortes, cpu_usec e estrangulado_usec são os contadores acumulados do kernel: quem resume tira a diferença.
"""
import fcntl, json, os, re, subprocess, sys, time

VERSAO = 2
CG = os.environ.get("MEUBOT_MEDIDOR_CG", "/sys/fs/cgroup")
PROC = os.environ.get("MEUBOT_MEDIDOR_PROC", "/proc")
VAR = os.environ.get("MEUBOT_MEDIDOR_VAR", "/var/lib/meu-bot-medidor")
PASSWD = os.environ.get("MEUBOT_MEDIDOR_PASSWD", "/etc/passwd")
AGORA = int(os.environ.get("MEUBOT_MEDIDOR_AGORA") or time.time())
GUARDA_DIAS = 30
MB = 1048576
CONF = os.environ.get("MEUBOT_MEDIDOR_CONF", "/etc/meu-bot/memoria-elastica.json")
SYSTEMCTL = os.environ.get("MEUBOT_MEDIDOR_SYSTEMCTL", "systemctl")
NOME = r"[a-z_][a-z0-9_-]{0,31}"
MODOS = ("desligado", "simulacao", "ligado")
# Teto elástico. O gatilho de subida (70% do aperto) fica abaixo do freio de conversas do backend (80%): o teto sobe
# antes de a conversa nova ter de esperar. A descida pede o uso de 30 min abaixo da metade do degrau de baixo.
DEGRAU = 1024
FAIXA_MIN, FAIXA_MAX = 512, 1048576
JANELA = 1800
SOBE_PCT, ESPERA_PCT = 70, 10
DESCE_PCT, DESCE_LEITURAS = 50, 20
MAQ_DISP_MIN_PCT, MAQ_USO_MAX_PCT = 10, 90
SOBE_DISP_MIN_PCT, SOBE_USO_MAX_PCT = 15, 85
NEGADO_CADA = 600
REGISTRO_MAX = 4000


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
        if 1000 <= int(p[2]) < 60000 and not p[6].endswith(("nologin", "false")) and re.fullmatch(NOME, p[0]):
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
    try:
        mudou = elastico()
    except Exception as e:  # a medida não falha por causa do teto elástico
        mudou = "erro:" + type(e).__name__
    print("MEDIDOR=ok usuarios=%d%s" % (n, " elastico=%s" % mudou if mudou else ""))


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


def faixa_ok(base, maximo):
    return all(isinstance(v, int) and not isinstance(v, bool) for v in (base, maximo)) and FAIXA_MIN <= base <= maximo <= FAIXA_MAX


def ler_json(caminho):
    try:
        d = json.loads(ler(caminho) or "{}")
    except ValueError:
        d = {}
    return d if isinstance(d, dict) else {}


def gravar_json(caminho, d):
    os.makedirs(os.path.dirname(caminho), mode=0o755, exist_ok=True)
    novo = caminho + ".novo"
    with open(os.open(novo, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        json.dump(d, f, sort_keys=True)
    os.replace(novo, caminho)


def ler_conf():
    """A marca de memória elástica: {"modo", "boxes": {nome: {"base", "max"}}} (MB). Sem arquivo: simulação, nenhuma box."""
    d = ler_json(CONF)
    boxes = {}
    for nome, b in (d.get("boxes") if isinstance(d.get("boxes"), dict) else {}).items():
        if isinstance(b, dict) and re.fullmatch(NOME, nome) and faixa_ok(b.get("base"), b.get("max")):
            boxes[nome] = {"base": b["base"], "max": b["max"]}
    return {"modo": d.get("modo") if d.get("modo") in MODOS else "simulacao", "boxes": boxes}


def apertada(leitura, teto):
    """Uma leitura (propria_mb, espera_mem) pede mais teto: memória própria a SOBE_PCT do aperto (90% do teto) ou espera por memória."""
    propria, esp = leitura
    return (esp is not None and esp >= ESPERA_PCT) or (propria is not None and propria >= teto * 0.9 * SOBE_PCT / 100)


def decidir(boxes, maq):
    """
    As regras do teto elástico, puras. boxes: [{nome, base, max, teto, leituras: [(propria_mb, espera_mem)] dos últimos
    30 min, da mais antiga para a mais nova}], só as marcadas. maq: {total, disponivel, propria, limite} em MB (propria e
    limite são de todos os usuários juntos; limite None = sem reserva, vale o total).
    Devolve [(nome, de, para, tipo, motivo)], tipo em sobe / desce / cede / negado. No máximo um degrau por box por vez.
    - Máquina apertada: ninguém sobe, e quem está mais acima do base cede um degrau (o extra é sempre sobra da máquina).
    - Sobe: as 2 últimas leituras apertadas, teto abaixo do máximo e a máquina com folga para o degrau.
    - Desce: teto acima do base e o uso de 30 min (percentil 95) cabendo com folga no degrau de baixo.
    """
    out = []
    total, disp = maq.get("total"), maq.get("disponivel")
    if not total or disp is None:
        return out
    limite, usada = maq.get("limite") or total, maq.get("propria") or 0
    if disp < total * MAQ_DISP_MIN_PCT / 100 or usada > limite * MAQ_USO_MAX_PCT / 100:
        acima = sorted((b for b in boxes if b["teto"] > b["base"]), key=lambda b: (b["base"] - b["teto"], b["nome"]))
        if acima:
            b = acima[0]
            out.append((b["nome"], b["teto"], max(b["base"], b["teto"] - DEGRAU), "cede", "a máquina está apertada: %d MB disponíveis de %d" % (disp, total)))
        return out
    prometido = 0
    for b in sorted(boxes, key=lambda b: b["nome"]):
        ult = b["leituras"][-2:]
        if b["teto"] < b["max"] and len(ult) == 2 and all(apertada(l, b["teto"]) for l in ult):
            novo = min(b["max"], b["teto"] + DEGRAU)
            d = novo - b["teto"]
            if usada + prometido + d <= limite * SOBE_USO_MAX_PCT / 100 and disp - prometido - d >= total * SOBE_DISP_MIN_PCT / 100:
                prometido += d
                esp, propria = ult[-1][1], ult[-1][0]
                out.append((b["nome"], b["teto"], novo, "sobe", ("%d%% do último minuto esperando memória" % esp) if esp is not None and esp >= ESPERA_PCT else "memória própria em %d MB" % (propria or 0)))
            else:
                out.append((b["nome"], b["teto"], b["teto"], "negado", "a máquina não tem folga para mais %d MB" % d))
            continue
        if b["teto"] > b["base"] and len(b["leituras"]) >= DESCE_LEITURAS and not any(l[1] is not None and l[1] >= ESPERA_PCT for l in b["leituras"]):
            abaixo = max(b["base"], b["teto"] - DEGRAU)
            p95 = percentil([l[0] for l in b["leituras"] if l[0] is not None], 95)
            if p95 is not None and p95 < abaixo * DESCE_PCT / 100:
                out.append((b["nome"], b["teto"], abaixo, "desce", "o uso dos últimos 30 min (%d MB) cabe com folga em %d MB" % (p95, abaixo)))
    return out


def recentes(nomes, desde):
    """Do CSV: as leituras desde "desde" das boxes pedidas ({nome: [(quando, propria, espera_mem, teto, uid)]}) e a última linha da máquina."""
    hist, maq = {}, None
    for dia in sorted({arquivo_do_dia(desde), arquivo_do_dia(AGORA)}):
        for l in ler(dia).split("\n"):
            c = l.split(",")
            if len(c) < 12 or not c[0].isdigit() or not (desde <= int(c[0]) <= AGORA):
                continue
            if c[1] == "U" and len(c) >= 17 and c[2] in nomes and c[3].isdigit():
                hist.setdefault(c[2], []).append((int(c[0]), num(c[4]), num(c[8]), num(c[7]), int(c[3])))
            elif c[1] == "M":
                maq = (int(c[0]), {"total": num(c[2]), "disponivel": num(c[3]), "propria": num(c[4]), "limite": num(c[5])})
    for h in hist.values():
        h.sort()
    return hist, maq


def aplicar(uid, teto):
    """O mesmo comando do painel (aperto a 90% do teto), só a memória. True = o systemd aceitou."""
    try:
        r = subprocess.run([SYSTEMCTL, "set-property", "user-%d.slice" % uid, "MemoryHigh=%dM" % int(teto * 0.9), "MemoryMax=%dM" % teto],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
        return r.returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def registrar(linhas):
    """elastico.csv: quando,nome,de,para,tipo,modo,motivo (uma mudança, um pedido negado ou um erro por linha); guarda as últimas."""
    arq = os.path.join(VAR, "elastico.csv")
    antes = [l for l in ler(arq).split("\n") if l]
    todas = antes + [",".join(str("" if c is None else c).replace(",", ";").replace("\n", " ") for c in l) for l in linhas]
    if len(todas) > REGISTRO_MAX:
        todas = todas[-REGISTRO_MAX // 2:]
        with open(os.open(arq + ".novo", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            f.write("\n".join(todas) + "\n")
        os.replace(arq + ".novo", arq)
    else:
        with open(os.open(arq, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600), "a", encoding="utf-8") as f:
            f.write("\n".join(todas[len(antes):]) + "\n")


def elastico():
    """
    Roda depois de cada medida. Só olha as boxes marcadas em CONF; as outras nunca têm o teto mexido por aqui.
    Em simulação nada muda na máquina: o teto que cada box teria fica em elastico-estado.json e o que ele faria vai
    para o registro. Ligado, aplica pelo systemd, e o teto de verdade é a referência (mudado à mão, segue dali).
    """
    conf = ler_conf()
    if conf["modo"] == "desligado" or not conf["boxes"]:
        return 0
    arq_estado = os.path.join(VAR, "elastico-estado.json")
    estado = ler_json(arq_estado)
    so = lambda chave: {k: v for k, v in estado[chave].items() if k in conf["boxes"] and isinstance(v, int)} if isinstance(estado.get(chave), dict) else {}
    virtual, negado, falhou = so("virtual"), so("negado"), so("erro")
    hist, maq = recentes(set(conf["boxes"]), AGORA - JANELA)
    if maq is None or maq[0] != AGORA:
        return 0
    ligado = conf["modo"] == "ligado"
    boxes = []
    for nome in sorted(conf["boxes"]):
        c, h = conf["boxes"][nome], hist.get(nome)
        if not h or h[-1][0] != AGORA:
            continue  # sem fatia agora (a pessoa saiu e não tem serviço rodando): nada a medir nem a mudar
        real = None if h[-1][3] is None else int(h[-1][3])
        partida = real if ligado else virtual.get(nome, real)
        teto = min(c["max"], max(c["base"], c["max"] if partida is None else partida))
        boxes.append({"nome": nome, "uid": h[-1][4], "base": c["base"], "max": c["max"], "teto": teto, "real": real, "leituras": [(x[1], x[2]) for x in h]})
    decisoes = {d[0]: d for d in decidir(boxes, maq[1])}
    linhas = []
    for b in boxes:
        d = decisoes.get(b["nome"])
        para, tipo, motivo = (d[2], d[3], d[4]) if d else (b["teto"], None, "")
        if tipo == "negado":
            if AGORA - negado.get(b["nome"], 0) >= NEGADO_CADA:
                negado[b["nome"]] = AGORA
                linhas.append((AGORA, b["nome"], b["teto"], b["teto"], "negado", conf["modo"], motivo))
            para, tipo = b["teto"], None
        if not ligado:
            virtual[b["nome"]] = para
            if tipo is not None:
                linhas.append((AGORA, b["nome"], b["teto"], para, tipo, "simulacao", motivo))
            continue
        if para == b["real"]:
            continue
        if tipo is None:
            tipo, motivo = "ajuste", "o teto estava fora da faixa da box (de %d a %d MB)" % (b["base"], b["max"])
        if aplicar(b["uid"], para):
            linhas.append((AGORA, b["nome"], b["real"], para, tipo, "ligado", motivo))
        elif AGORA - falhou.get(b["nome"], 0) >= NEGADO_CADA:
            falhou[b["nome"]] = AGORA
            linhas.append((AGORA, b["nome"], b["real"], para, "erro", "ligado", "o systemd recusou o teto de %d MB (%s)" % (para, tipo)))
    if linhas:
        registrar(linhas)
    novo = {"virtual": {} if ligado else virtual, "negado": negado, "erro": falhou}
    if novo != estado:
        gravar_json(arq_estado, novo)
    return len(linhas)


def elastico_estado():
    """Para o painel: o modo e, por box marcada, a faixa, o teto simulado, os pedidos negados em 24 h e a última linha do registro."""
    conf = ler_conf()
    estado = ler_json(os.path.join(VAR, "elastico-estado.json"))
    virtual = estado.get("virtual") if isinstance(estado.get("virtual"), dict) else {}
    ultima, negados = {}, {}
    for l in ler(os.path.join(VAR, "elastico.csv")).split("\n"):
        c = l.split(",", 6)
        if len(c) < 7 or not c[0].isdigit():
            continue
        if c[4] == "negado":
            if int(c[0]) >= AGORA - 86400:
                negados[c[1]] = negados.get(c[1], 0) + 1
        else:
            ultima[c[1]] = c
    print("ELASTICO=ok v%d %s" % (VERSAO, conf["modo"]))
    for nome in sorted(conf["boxes"]):
        b, u = conf["boxes"][nome], ultima.get(nome)
        v = virtual.get(nome) if conf["modo"] == "simulacao" else None
        print("\t".join(["B", nome, str(b["base"]), str(b["max"]), "" if not isinstance(v, int) else str(v), str(negados.get(nome, 0))] + (["", "", "", "", "", ""] if u is None else [u[0], u[2], u[3], u[4], u[5], u[6]])))


def com_trava_da_conf(f):
    os.makedirs(VAR, mode=0o700, exist_ok=True)
    with open(os.path.join(VAR, "trava-conf"), "w") as t:
        fcntl.flock(t, fcntl.LOCK_EX)
        d = ler_json(CONF)
        if not isinstance(d.get("boxes"), dict):
            d["boxes"] = {}
        if d.get("modo") not in MODOS:
            d["modo"] = "simulacao"
        erro = f(d)
        if erro:
            print("ERRO=" + erro)
            return
        gravar_json(CONF, d)
        print("ELASTICO=ok")


def marcar(args):
    """--marcar nome base max: a box passa a ser elástica nessa faixa (MB). Não muda o teto de agora: a regra segue dele."""
    def f(d):
        if len(args) != 3 or not re.fullmatch(NOME, args[0]) or not args[1].isdigit() or not args[2].isdigit():
            return "uso: --marcar nome base max"
        if args[0] not in [n for n, _ in logins()]:
            return "não existe o usuário " + args[0]
        if not faixa_ok(int(args[1]), int(args[2])):
            return "a faixa vai de %d a %d MB, com o base até o máximo" % (FAIXA_MIN, FAIXA_MAX)
        d["boxes"][args[0]] = {"base": int(args[1]), "max": int(args[2])}
    com_trava_da_conf(f)


def desmarcar(args):
    """--desmarcar nome: a box volta a ter teto fixo, no valor em que está (quem quiser outro muda no painel)."""
    def f(d):
        if len(args) != 1 or not re.fullmatch(NOME, args[0]):
            return "uso: --desmarcar nome"
        d["boxes"].pop(args[0], None)
    com_trava_da_conf(f)


def mudar_modo(args):
    def f(d):
        if len(args) != 1 or args[0] not in MODOS:
            return "o modo é desligado, simulacao ou ligado"
        d["modo"] = args[0]
    com_trava_da_conf(f)


if __name__ == "__main__":
    a = sys.argv[1:]
    if "--resumo" in a:
        i = a.index("--resumo")
        resumo(int(a[i + 1]) if len(a) > i + 1 and a[i + 1].isdigit() and 1 <= int(a[i + 1]) <= 30 else 7)
    elif a[:1] == ["--elastico"]:
        elastico_estado()
    elif a[:1] == ["--marcar"]:
        marcar(a[1:])
    elif a[:1] == ["--desmarcar"]:
        desmarcar(a[1:])
    elif a[:1] == ["--modo"]:
        mudar_modo(a[1:])
    elif a:
        print("ERRO=argumento desconhecido")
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
python3 ${MEDIDOR_DIR}/medidor.py --resumo ${dias} 2>/dev/null || echo "ERRO=o medidor não conseguiu resumir"
${VERSAO_SH}; [ "\${V:-0}" -ge 2 ] && python3 ${MEDIDOR_DIR}/medidor.py --elastico 2>/dev/null; true`;
}

/** A versão do programa instalado, em $V (vazio = não tem). */
const VERSAO_SH = `V=$(sed -n 's/^VERSAO = \\([0-9][0-9]*\\)$/\\1/p' ${MEDIDOR_DIR}/medidor.py 2>/dev/null | head -1)`;
/** Os comandos da memória elástica só existem no medidor a partir da versão 2 (o antigo ignoraria o argumento e mediria). */
const SO_COM_ELASTICA = `${SO_ROOT}
${VERSAO_SH}; [ "\${V:-0}" -ge 2 ] || { echo "ERRO=o medidor desta máquina ainda não tem a memória elástica: atualize em Preparar máquina"; exit 0; }`;
const NOME_DE_BOX = /^[a-z_][a-z0-9_-]{0,31}$/;
const nomeDeBox = (nome: string): string => { if (!NOME_DE_BOX.test(nome)) throw new Error("nome de usuário inválido"); return nome; };

/**
 * Marca uma box como elástica na faixa dada (MB): o teto de memória dela passa a acompanhar o uso entre o base e o
 * máximo. Não muda o teto de agora (a regra parte dele). Saída `ELASTICO=ok` ou `ERRO=`.
 */
export function elasticaMarcarSh(nome: string, baseMb: number, maxMb: number): string {
  const f = ELASTICA_FAIXA;
  if (!Number.isInteger(baseMb) || !Number.isInteger(maxMb) || baseMb < f.minMb || maxMb > f.maxMb || baseMb > maxMb) throw new Error(`memória elástica: base e máximo em MB inteiros, de ${f.minMb} a ${f.maxMb}, com o base até o máximo`);
  return `${SO_COM_ELASTICA}
python3 ${MEDIDOR_DIR}/medidor.py --marcar '${nomeDeBox(nome)}' ${baseMb} ${maxMb} 2>/dev/null || echo "ERRO=o medidor não conseguiu gravar a marca"`;
}

/** Tira a marca: a box volta a ter teto fixo, no valor em que está agora. */
export function elasticaDesmarcarSh(nome: string): string {
  return `${SO_COM_ELASTICA}
python3 ${MEDIDOR_DIR}/medidor.py --desmarcar '${nomeDeBox(nome)}' 2>/dev/null || echo "ERRO=o medidor não conseguiu tirar a marca"`;
}

/** Troca o modo da máquina: simulação (só registra), ligado (aplica) ou desligado. */
export function elasticaModoSh(modo: ElasticaModo): string {
  if (!ELASTICA_MODOS.includes(modo)) throw new Error("memória elástica: o modo é desligado, simulacao ou ligado");
  return `${SO_COM_ELASTICA}
python3 ${MEDIDOR_DIR}/medidor.py --modo ${modo} 2>/dev/null || echo "ERRO=o medidor não conseguiu trocar o modo"`;
}

/** A saída do `--elastico`: o modo e as boxes marcadas. null = o medidor desta máquina ainda não tem a memória elástica. */
export function lerElastica(out: string): ElasticaVisao | null {
  const c = /^ELASTICO=ok v\d+ (desligado|simulacao|ligado)$/m.exec(out);
  if (c === null) return null;
  const boxes: ElasticaDaBox[] = [];
  const TIPOS = ["sobe", "desce", "cede", "ajuste", "erro"] as const;
  for (const l of out.split("\n")) {
    const p = l.split("\t");
    // Os campos vazios do fim (box sem nenhuma mudança ainda) podem chegar cortados: o que falta vale como vazio.
    if (p[0] !== "B" || p.length < 4 || !NOME_DE_BOX.test(p[1] ?? "")) continue;
    const base = n(p[2]), max = n(p[3]);
    if (base === null || max === null) continue;
    const quando = n(p[6]), para = n(p[8]), tipo = TIPOS.find((t) => t === p[9]), modo = ELASTICA_MODOS.find((m) => m === p[10]);
    boxes.push({
      nome: p[1]!, baseMb: base, maxMb: max, simuladoMb: n(p[4]), negados24h: n(p[5]) ?? 0,
      ultima: quando === null || para === null || tipo === undefined || modo === undefined ? null : { quando: quando * 1000, deMb: n(p[7]), paraMb: para, tipo, modo, motivo: p.slice(11).join(" ").trim() },
    });
  }
  return { modo: c[1] as ElasticaModo, boxes };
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
