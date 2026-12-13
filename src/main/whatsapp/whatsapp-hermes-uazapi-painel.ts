/**
 * Tutorial 21 · "WhatsApp pela UAZAPI": o que o app lê e muda na UAZAPI de uma máquina cujo Hermes a usa
 * (whatsapp-hermes-uazapi.ts diz como essa máquina é reconhecida).
 *
 * Tudo roda NA MÁQUINA, num programa Python só com a biblioteca padrão: é ele que lê ~/.hermes/uazapi.env e fala com a
 * API da UAZAPI (header `token`). O token da instância nunca vem para o app: a tela recebe os 4 últimos caracteres. O
 * que a pessoa digita vai uma vez, em base64 numa variável de ambiente do script (não aparece em `ps` nem no log).
 *
 * Ações:
 *   - `info`: o uazapi.env, o estado da instância (GET /instance/status) e os webhooks (GET /webhook);
 *   - `salvar`: confere o endereço e o token novos na UAZAPI ANTES de gravar; grava o uazapi.env (600, com cópia em
 *     uazapi.env.bak) e reinicia o gateway do Hermes, porque a ponte lê o arquivo só na subida;
 *   - `conectar`: POST /instance/connect (QR, ou código de pareamento quando vai o telefone);
 *   - `desconectar`: POST /instance/disconnect (a UAZAPI encerra a sessão; reconectar pede QR novo);
 *   - `webhook`: POST /webhook no modo simples. Sem endereço, regrava o webhook que já existe (a UAZAPI zera as falhas
 *     e religa um webhook que ela desativou). Com endereço público, monta `<endereço>/uazapi/<segredo>`, que é onde a
 *     ponte escuta, com o segredo do uazapi.env: ele também não sai da máquina.
 */
import type { UazapiAcao, UazapiEntrada, UazapiEstado, UazapiInfo, UazapiWebhook } from "../../shared/ipc";
import type { Exec } from "./whatsapp-motor";
import { HERMES_RESTART_SH } from "./whatsapp-hermes-core";
import { HERMES_PROVEDOR_SH } from "./whatsapp-hermes-uazapi";
import { kvOf, jsonOr } from "./whatsapp-kv";


export const UAZAPI_SO_NESTA = "esta máquina não usa a UAZAPI no WhatsApp do Hermes";

/**
 * O programa. Sai com 0 (feito), 1 (não fez: a linha `falha=` diz por quê) ou 3 (`salvar` gravou e a ponte precisa
 * reiniciar). `info` imprime `uazapi=<json>`; `conectar` imprime `par=<json>` com o QR e o código que a UAZAPI devolveu.
 */
const PAINEL_PY = `import base64, json, os, re, sys, tempfile, urllib.error, urllib.request
acao = sys.argv[1] if len(sys.argv) > 1 else "info"
ENV = os.path.expanduser("~/.hermes/uazapi.env")
CACHE = os.path.expanduser("~/.cache/meu-bot/uazapi-me")
try:
    entrada = json.loads(base64.b64decode(os.environ.get("MB_UAZAPI_IN") or "e30=").decode("utf-8"))
    if not isinstance(entrada, dict): entrada = {}
except Exception:
    entrada = {}

def falha(msg):
    print("falha=" + " ".join(str(msg).split()))
    sys.exit(1)

def ler_env():
    v = {}
    try:
        for l in open(ENV, encoding="utf-8"):
            m = re.match(r"\\s*([A-Z0-9_]+)\\s*=\\s*(.*?)\\s*$", l)
            if m: v[m.group(1)] = m.group(2).strip('"').strip("'")
    except Exception:
        pass
    return v

def url_ok(u):
    # https sempre; http só para a própria máquina (um servidor de teste local). O token vai no cabeçalho.
    return re.match(r"https://[A-Za-z0-9.-]+(:\\d+)?(/[A-Za-z0-9._~/-]*)?$", u) is not None or re.match(r"http://(127\\.0\\.0\\.1|localhost)(:\\d+)?(/[A-Za-z0-9._~/-]*)?$", u) is not None

def sem_enderecos(s):
    # Mensagem de erro da UAZAPI pode citar o endereço do webhook, que leva o segredo da ponte no caminho.
    return re.sub(r"(https?://[^/\\s\\"]+)[^\\s\\"]*", r"\\1/…", str(s))[:300]

def api(u, t, metodo, caminho, corpo=None):
    dados = None if corpo is None else json.dumps(corpo).encode("utf-8")
    h = {"token": t, "Accept": "application/json", "User-Agent": "meu-bot"}
    if dados is not None: h["Content-Type"] = "application/json"
    r = urllib.request.Request(u.rstrip("/") + caminho, data=dados, headers=h, method=metodo)
    try:
        with urllib.request.urlopen(r, timeout=20) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8", "replace") or "null")
    except urllib.error.HTTPError as e:
        try: d = json.loads(e.read().decode("utf-8", "replace") or "null")
        except Exception: d = None
        return e.code, d

def erro_de(c, d):
    if c == 401: return "a UAZAPI recusou o token da instância"
    if c == 404: return "a UAZAPI não achou a instância deste token"
    det = ""
    if isinstance(d, dict):
        det = d.get("error") or d.get("message") or d.get("info") or ""
    return "a UAZAPI respondeu %s%s" % (c, (": " + sem_enderecos(det)) if isinstance(det, str) and det else "")

def sem_resposta(e):
    r = getattr(e, "reason", None)
    return "a UAZAPI não respondeu (%s)" % sem_enderecos(r if r is not None else type(e).__name__)

def instancia_de(d):
    i = d.get("instance") if isinstance(d, dict) and isinstance(d.get("instance"), dict) else {}
    s = d.get("status") if isinstance(d, dict) and isinstance(d.get("status"), dict) else {}
    estado = i.get("status")
    if estado not in ("disconnected", "connecting", "connected", "hibernated"):
        estado = "connected" if s.get("connected") and s.get("loggedIn") else "disconnected"
    j = s.get("jid")
    if isinstance(j, dict): j = "%s@%s" % (j.get("user") or "", j.get("server") or "s.whatsapp.net")
    num = ""
    if isinstance(j, str):
        m = re.match(r"(\\d{8,15})[:@]", j)
        num = m.group(1) if m else ""
    if not num:
        o = re.sub(r"\\D", "", str(i.get("owner") or ""))
        num = o if re.match(r"\\d{8,15}$", o) else ""
    def txt(k, n=200):
        x = i.get(k)
        return " ".join(x.split())[:n] if isinstance(x, str) and x.strip() else None
    qr = i.get("qrcode")
    if not (isinstance(qr, str) and re.match(r"data:image/png;base64,[A-Za-z0-9+/=]+$", qr) and len(qr) < 400000): qr = None
    par = estado == "connecting"
    return {"estado": estado, "nome": txt("name"), "perfil": txt("profileName"), "numero": (num or None) if estado == "connected" else None,
            "qr": qr if par else None, "codigo": txt("paircode", 20) if par else None, "ultimaQueda": txt("lastDisconnect"), "motivoDaQueda": txt("lastDisconnectReason")}

def webhook_de(w):
    h = w.get("health") if isinstance(w.get("health"), dict) else {}
    m = re.match(r"(https?://[^/\\s?#]+)", str(w.get("url") or ""))
    def txt(x, n):
        return " ".join(x.split())[:n] if isinstance(x, str) and x.strip() else None
    return {"ativo": w.get("enabled") is True, "endereco": m.group(1) if m else "",
            "eventos": [e for e in (w.get("events") or []) if isinstance(e, str)][:30] if isinstance(w.get("events"), list) else [],
            "saude": txt(h.get("status"), 30), "ultimoErro": sem_enderecos(txt(h.get("lastError"), 300)) if txt(h.get("lastError"), 300) else None,
            "falhas": h.get("failCount") if isinstance(h.get("failCount"), int) else 0, "ultimaEntrega": txt(h.get("lastSuccessAt"), 40)}

def esquecer_numero():
    try: os.remove(CACHE)
    except Exception: pass

def credenciais():
    v = ler_env()
    u = v.get("UAZAPI_URL", "").rstrip("/"); t = v.get("UAZAPI_INSTANCE_TOKEN", "")
    if not u or not t: falha("faltam o endereço do servidor e o token da instância (passo 1)")
    if not url_ok(u): falha("o endereço do servidor gravado nesta máquina não é um https:// válido (passo 1)")
    return v, u, t

if acao == "info":
    v = ler_env()
    u = v.get("UAZAPI_URL", "").rstrip("/"); t = v.get("UAZAPI_INSTANCE_TOKEN", "")
    out = {"url": u, "temToken": bool(t), "tokenFim": t[-4:] if len(t) >= 12 else "", "instancia": None, "erro": None, "webhooks": None, "temSegredo": bool(v.get("UAZAPI_WEBHOOK_SECRET"))}
    if not u or not t:
        out["erro"] = "faltam o endereço do servidor e o token da instância"
    elif not url_ok(u):
        out["erro"] = "o endereço do servidor gravado nesta máquina não é um https:// válido"
    else:
        try:
            c, d = api(u, t, "GET", "/instance/status")
            if c != 200:
                out["erro"] = erro_de(c, d)
            else:
                out["instancia"] = instancia_de(d)
                try:
                    c2, w = api(u, t, "GET", "/webhook")
                    if c2 == 200 and isinstance(w, list): out["webhooks"] = [webhook_de(x) for x in w if isinstance(x, dict)][:10]
                except Exception:
                    pass
        except Exception as e:
            out["erro"] = sem_resposta(e)
    print("uazapi=" + json.dumps(out, ensure_ascii=True))
elif acao == "salvar":
    v = ler_env()
    u = str(entrada.get("url") or "").strip().rstrip("/")
    t = str(entrada.get("token") or "").strip() or v.get("UAZAPI_INSTANCE_TOKEN", "")
    if not url_ok(u): falha("o endereço do servidor precisa ser https://, como https://suaempresa.uazapi.com")
    if not t: falha("falta o token da instância")
    if not re.match(r"[A-Za-z0-9._:~+/=-]{8,300}$", t): falha("o token tem espaço ou caractere que o app não aceita; copie de novo do painel da UAZAPI")
    try:
        c, d = api(u, t, "GET", "/instance/status")
    except Exception as e:
        falha(sem_resposta(e) + "; nada foi gravado")
    if c != 200: falha(erro_de(c, d) + "; nada foi gravado")
    if u == v.get("UAZAPI_URL", "").rstrip("/") and t == v.get("UAZAPI_INSTANCE_TOKEN", ""):
        sys.exit(0)
    novo = {"UAZAPI_URL": u, "UAZAPI_INSTANCE_TOKEN": t}
    linhas = []
    try: linhas = open(ENV, encoding="utf-8").read().splitlines()
    except Exception: pass
    saida = []; postos = set()
    for l in linhas:
        m = re.match(r"\\s*([A-Z0-9_]+)\\s*=", l)
        if m and m.group(1) in novo:
            if m.group(1) not in postos: saida.append("%s=%s" % (m.group(1), novo[m.group(1)])); postos.add(m.group(1))
        else:
            saida.append(l)
    for k in novo:
        if k not in postos: saida.append("%s=%s" % (k, novo[k]))
    try:
        os.makedirs(os.path.dirname(ENV), exist_ok=True)
        if linhas:
            fb = os.open(ENV + ".bak", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fb, "w", encoding="utf-8") as f: f.write("\\n".join(linhas) + "\\n")
            os.chmod(ENV + ".bak", 0o600)
        fd, tmp = tempfile.mkstemp(dir=os.path.dirname(ENV), prefix=".uazapi.env.")
        with os.fdopen(fd, "w", encoding="utf-8") as f: f.write("\\n".join(saida) + "\\n")
        os.chmod(tmp, 0o600)
        os.replace(tmp, ENV)
    except Exception as e:
        falha("não consegui gravar ~/.hermes/uazapi.env: %s" % type(e).__name__)
    esquecer_numero()
    sys.exit(3)
elif acao == "conectar":
    v, u, t = credenciais()
    tel = re.sub(r"\\D", "", str(entrada.get("telefone") or ""))
    if tel and not re.match(r"\\d{10,15}$", tel): falha("o telefone vai com DDI e DDD, só números (ex.: 5511999999999)")
    try:
        c, d = api(u, t, "GET", "/instance/status")
        agora = instancia_de(d)["estado"] if c == 200 else ""
        if agora == "connected": falha("este número já está conectado; desconecte antes de conectar outro")
        # A UAZAPI pede para não repetir o pedido com um pareamento em andamento: o QR dele já está no status.
        if agora == "connecting" and not tel: sys.exit(0)
        c, d = api(u, t, "POST", "/instance/connect", {"phone": tel} if tel else {})
    except Exception as e:
        falha(sem_resposta(e))
    if c not in (200, 201): falha(erro_de(c, d))
    esquecer_numero()
    i = instancia_de(d)
    print("par=" + json.dumps({"qr": i["qr"], "codigo": i["codigo"]}, ensure_ascii=True))
elif acao == "desconectar":
    v, u, t = credenciais()
    try:
        c, d = api(u, t, "POST", "/instance/disconnect")
    except Exception as e:
        falha(sem_resposta(e))
    if c not in (200, 201): falha(erro_de(c, d))
    esquecer_numero()
elif acao == "webhook":
    v, u, t = credenciais()
    try:
        c, w = api(u, t, "GET", "/webhook")
    except Exception as e:
        falha(sem_resposta(e))
    if c != 200 or not isinstance(w, list): falha(erro_de(c, w))
    w = [x for x in w if isinstance(x, dict)]
    if len(w) > 1: falha("esta instância tem mais de um webhook; ajuste no painel da UAZAPI para o app não mexer no errado")
    atual = w[0] if w else {}
    end = str(entrada.get("endereco") or "").strip().rstrip("/")
    if end:
        if not re.match(r"https://[A-Za-z0-9.-]+(:\\d+)?$", end): falha("o endereço público é só https:// e o domínio, sem caminho (ex.: https://bot.suaempresa.com)")
        seg = v.get("UAZAPI_WEBHOOK_SECRET", "")
        if not re.match(r"[A-Za-z0-9._~-]{8,200}$", seg): falha("a ponte desta máquina não tem o segredo do webhook (UAZAPI_WEBHOOK_SECRET em ~/.hermes/uazapi.env)")
        url = end + "/uazapi/" + seg
    else:
        url = atual.get("url") if isinstance(atual.get("url"), str) else ""
        if not re.match(r"https://", url): falha("esta instância ainda não tem webhook; informe o endereço público desta máquina")
    corpo = {"url": url, "enabled": True,
             "events": atual.get("events") if isinstance(atual.get("events"), list) and atual.get("events") else ["messages"],
             "excludeMessages": atual.get("excludeMessages") if isinstance(atual.get("excludeMessages"), list) else ["wasSentByApi"]}
    for k in ("addUrlEvents", "addUrlTypesMessages"):
        if isinstance(atual.get(k), bool): corpo[k] = atual[k]
    try:
        c, d = api(u, t, "POST", "/webhook", corpo)
    except Exception as e:
        falha(sem_resposta(e))
    if c not in (200, 201): falha(erro_de(c, d))
else:
    falha("ação desconhecida")
`;

/** Limites do que a tela manda (a máquina confere o formato; aqui é só para nada absurdo virar script). */
function entradaLimpa(e: UazapiEntrada): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ["url", "token", "telefone", "endereco"] as const) {
    const v = e[k];
    if (v === undefined) continue;
    if (typeof v !== "string" || v.length > 400 || [...v].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) throw new Error("pedido inválido");
    out[k] = v;
  }
  return out;
}

/**
 * O script da ação, para `bash -s`. Recusa cedo numa máquina que não usa a UAZAPI. Depois de qualquer mudança relê
 * tudo (`uazapi=`), para a tela mostrar o que ficou e não o que foi pedido.
 */
export function uazapiPainelSh(acao: UazapiAcao, entrada: UazapiEntrada = {}): string {
  const b64 = Buffer.from(JSON.stringify(entradaLimpa(entrada)), "utf8").toString("base64");
  const depois = acao === "info" ? "mb_uazapi info"
    : acao === "salvar" ? `mb_uazapi salvar; RC=$?
if [ "$RC" = 3 ]; then
${HERMES_RESTART_SH}
fi
if [ "$RC" = 0 ] || [ "$RC" = 3 ]; then MB_UAZAPI_IN= mb_uazapi info; fi`
      : `mb_uazapi ${acao} && MB_UAZAPI_IN= mb_uazapi info`;
  return `${HERMES_PROVEDOR_SH}
if [ "$HPROV" != uazapi ]; then echo "falha=${UAZAPI_SO_NESTA}"; exit 0; fi
mb_uazapi() { PYTHONIOENCODING=utf-8 python3 - "$@" <<'MBUAZAPIPY'
${PAINEL_PY}MBUAZAPIPY
}
export MB_UAZAPI_IN='${b64}'
${depois}
`;
}

const ESTADOS: readonly UazapiEstado[] = ["disconnected", "connecting", "connected", "hibernated"];
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
/** O QR só entra na tela se for mesmo uma imagem PNG em data: (vai para o `src` de um <img>). */
const qrDe = (v: unknown): string | null => (typeof v === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);

function webhookDe(w: unknown): UazapiWebhook | null {
  if (!isObj(w)) return null;
  return {
    ativo: w.ativo === true, endereco: typeof w.endereco === "string" ? w.endereco : "",
    eventos: Array.isArray(w.eventos) ? w.eventos.filter((e): e is string => typeof e === "string") : [],
    saude: texto(w.saude), ultimoErro: texto(w.ultimoErro), falhas: typeof w.falhas === "number" && Number.isFinite(w.falhas) ? w.falhas : 0, ultimaEntrega: texto(w.ultimaEntrega),
  };
}

/** O que o script imprimiu → `UazapiInfo`. Lança o motivo quando a máquina recusou (`falha=`) ou não respondeu. */
export function parseUazapiPainel(stdout: string): UazapiInfo {
  const kv = kvOf(stdout);
  const falha = (kv.get("falha") ?? "").trim();
  if (falha !== "") throw new Error(falha);
  const d = jsonOr(kv.get("uazapi"));
  if (!isObj(d)) throw new Error("a máquina não devolveu o estado da UAZAPI");
  const i = isObj(d.instancia) ? d.instancia : null;
  const par = jsonOr(kv.get("par"));
  const estado = i !== null && ESTADOS.includes(i.estado as UazapiEstado) ? (i.estado as UazapiEstado) : null;
  const numero = i !== null && typeof i.numero === "string" && /^\d{8,15}$/.test(i.numero) ? i.numero : null;
  const esperando = estado === "connecting";
  const reinicio = (kv.get("restart") ?? "").trim();
  return {
    url: typeof d.url === "string" ? d.url : "",
    temToken: d.temToken === true,
    tokenFim: typeof d.tokenFim === "string" ? d.tokenFim.slice(-4) : "",
    instancia: i === null || estado === null ? null : {
      estado, nome: texto(i.nome), perfil: texto(i.perfil), numero,
      // O QR que o `conectar` acabou de receber vale quando o status ainda não o repetiu.
      qr: esperando ? qrDe(i.qr) ?? (isObj(par) ? qrDe(par.qr) : null) : null,
      codigo: esperando ? texto(i.codigo) ?? (isObj(par) ? texto(par.codigo) : null) : null,
      ultimaQueda: texto(i.ultimaQueda), motivoDaQueda: texto(i.motivoDaQueda),
    },
    erro: texto(d.erro),
    webhooks: Array.isArray(d.webhooks) ? d.webhooks.map(webhookDe).filter((w): w is UazapiWebhook => w !== null) : null,
    temSegredo: d.temSegredo === true,
    ...(reinicio === "" ? {} : { reinicio }),
  };
}

const ultimaLinha = (s: string): string => s.trim().split("\n").pop() ?? "";

/** Roda a ação na máquina e devolve o estado relido. `salvar` reinicia o gateway (até 2 min numa máquina lenta). */
export async function uazapiPainel(run: Exec, host: string, acao: UazapiAcao, entrada: UazapiEntrada = {}): Promise<UazapiInfo> {
  const r = await run(host, uazapiPainelSh(acao, entrada), acao === "salvar" ? 180_000 : 75_000);
  // Sem saída nenhuma o ssh não chegou a rodar o script (255: recusado, chave negada, host fora) ou estourou o tempo
  // (code null): o motivo está no stderr, e sem ele a pessoa leria só "a máquina não devolveu o estado".
  if (r.stdout.trim() === "") throw new Error(`a máquina não respondeu${r.code === null ? " a tempo" : ""}: ${ultimaLinha(r.stderr) || "ssh sem resposta"}`);
  return parseUazapiPainel(r.stdout);
}
