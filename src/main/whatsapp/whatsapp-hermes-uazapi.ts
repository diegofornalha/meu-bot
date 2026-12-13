/**
 * Hermes com o WhatsApp entregue pela UAZAPI (uazapi.dev), no lugar do bridge nativo (Baileys).
 *
 * Numa máquina assim o gateway do Hermes sobe outra ponte (`platforms.whatsapp.extra.bridge_script` do config.yaml), que
 * fala o mesmo protocolo local do bridge nativo (/health, /messages, /send…) e conversa com a API da UAZAPI. O número
 * não é pareado na máquina: ele vive na instância da UAZAPI. Por isso não há `~/.hermes/whatsapp/session/creds.json`, e
 * tudo o que o app lia de lá (o número, "quem sou eu") vinha vazio: a tela dizia "conectado · sem número".
 *
 * O que muda por causa disso, e só isso, mora aqui:
 *   - o provedor é reconhecido pelo `/health` da ponte (`"provider":"uazapi"`) e, com ela fora do ar, pelo config.yaml;
 *   - o número vem de `GET /instance/status` da UAZAPI, pedido NA MÁQUINA (o token da instância não sai dela nem
 *     aparece em `ps`: quem pede é o Python, com o token lido de ~/.hermes/uazapi.env), e fica 10 min em cache;
 *   - parear por QR, "Desconectar" e "Atualizar lista" de grupos são do bridge nativo (param o gateway e mexem na pasta
 *     da sessão dele) e não se aplicam: os scripts recusam cedo, antes de tocar em qualquer coisa. Servidor, token,
 *     número e webhook da instância se configuram no tutorial 21 (whatsapp-hermes-uazapi-painel.ts).
 */
import type { WhatsappProvedor } from "../../shared/ipc";
import { HERMES_PY_SH, HERMES_UAZAPI_ME_FILE } from "./whatsapp-hermes-core";

/** Credenciais da UAZAPI na máquina (UAZAPI_URL, UAZAPI_INSTANCE_TOKEN…), permissão 600. Quem lê é a ponte e o status. */
export const HERMES_UAZAPI_ENV_FILE = "$HOME/.hermes/uazapi.env";

/**
 * O bridge que o config.yaml manda o gateway subir é a ponte da UAZAPI? Imprime `uazapi` ou nada. Exige `$PY`
 * (HERMES_PY_SH). Sem ruamel nem PyYAML no Python da vez, lê a linha `bridge_script:` direto do arquivo.
 */
const PROVEDOR_PY = `"$PY" -c '
import os, re
p = os.path.expanduser("~/.hermes/config.yaml")
b = ""
try:
    try:
        from ruamel.yaml import YAML
        c = YAML(typ="safe").load(open(p)) or {}
    except ImportError:
        import yaml
        c = yaml.safe_load(open(p)) or {}
    w = (c.get("platforms") or {}).get("whatsapp") or {}
    x = w.get("extra") if isinstance(w.get("extra"), dict) else {}
    b = str(w.get("bridge_script") or x.get("bridge_script") or "")
except ImportError:
    try:
        m = re.search(r"^[ \\t]+bridge_script:[ \\t]*(\\S.*)$", open(p).read(), re.M)
        b = m.group(1) if m else ""
    except Exception:
        b = ""
except Exception:
    b = ""
print("uazapi" if "uazapi" in b.lower() else "")
' 2>/dev/null | tr -dc a-z`;

/** Quem entrega o WhatsApp ao Hermes desta máquina, em `$HPROV`: `uazapi`, ou vazio para o bridge nativo. */
export const HERMES_PROVEDOR_SH = `${HERMES_PY_SH}; HPROV=$(${PROVEDOR_PY})`;
/** O mesmo, para quem já rodou HERMES_PY_SH (ou HERMES_BRIDGE_PORT_SH) e tem o `$PY`. */
export const HERMES_PROVEDOR_COM_PY_SH = `HPROV=$(${PROVEDOR_PY})`;

/**
 * Define `hermes_uazapi_me`, que imprime o número do WhatsApp da instância como um JID ("5511…:3@s.whatsapp.net" ou
 * "5511…@s.whatsapp.net"), ou nada. Pergunta à UAZAPI no máximo a cada 10 min (o cache também cai quando o uazapi.env
 * muda); sem resposta dela, vale o último número visto. A URL tem de ser https (o urllib abriria `file:`, e por
 * `http://` o token iria em claro); `http://` só vale para a própria máquina.
 */
export const HERMES_UAZAPI_ME_SH = `hermes_uazapi_me() { python3 -c '
import json, os, re, sys, time, urllib.request
c = os.path.expanduser("~/.cache/meu-bot/uazapi-me")
e = os.path.expanduser("~/.hermes/uazapi.env")
def guardado():
    try:
        return open(c).read().strip()
    except Exception:
        return ""
try:
    if time.time() - os.path.getmtime(c) < 600 and os.path.getmtime(e) <= os.path.getmtime(c) and guardado():
        print(guardado()); sys.exit(0)
except Exception:
    pass
v = {}
try:
    for l in open(e):
        m = re.match(r"\\s*([A-Z0-9_]+)\\s*=\\s*(.*?)\\s*$", l)
        if m: v[m.group(1)] = m.group(2).strip("\\"").strip("\\x27")
except Exception:
    pass
u = v.get("UAZAPI_URL", "").rstrip("/"); t = v.get("UAZAPI_INSTANCE_TOKEN", "")
me = ""
if re.match(r"https://|http://(127\\.0\\.0\\.1|localhost)(:\\d+)?(/|$)", u) and t:
    try:
        r = urllib.request.Request(u + "/instance/status", headers={"token": t, "Accept": "application/json", "User-Agent": "meu-bot"})
        d = json.load(urllib.request.urlopen(r, timeout=6))
        j = (d.get("status") or {}).get("jid")
        if isinstance(j, dict): j = "%s@%s" % (j.get("user") or "", j.get("server") or "s.whatsapp.net")
        o = re.sub(r"\\D", "", str((d.get("instance") or {}).get("owner") or ""))
        if isinstance(j, str) and re.match(r"\\d{8,15}[:@]", j): me = j
        elif re.match(r"\\d{8,15}$", o): me = o + "@s.whatsapp.net"
    except Exception:
        me = ""
if me:
    try:
        os.makedirs(os.path.dirname(c), exist_ok=True)
        open(c, "w").write(me + "\\n")
    except Exception:
        pass
print(me or guardado())
' 2>/dev/null | head -1; }`;

/**
 * Trecho do status do Hermes, depois de `$PY` e de `$HEALTH` (a resposta do /health da ponte): decide o provedor, imprime
 * `provedor=` e deixa `$ME` com o número. Com a UAZAPI o número é o da instância (um creds.json que sobrou do bridge
 * nativo seria o número de antes); sem ela, o cache do número é apagado para não valer numa máquina que voltou ao nativo.
 */
export const HERMES_UAZAPI_STATUS_SH = `${HERMES_UAZAPI_ME_SH}
  ${HERMES_PROVEDOR_COM_PY_SH}
  case "$HEALTH" in *'"provider":"uazapi"'*) HPROV=uazapi;; *'"status"'*) HPROV=;; esac
  echo "provedor=$HPROV"
  if [ "$HPROV" = uazapi ]; then ME=$(hermes_uazapi_me); else rm -f "${HERMES_UAZAPI_ME_FILE}"; fi`;

/** O que a pessoa lê quando pede algo que é só do bridge nativo numa máquina com UAZAPI. */
export const UAZAPI_SEM_QR = "o WhatsApp desta máquina é entregue pela UAZAPI: o número é conectado no tutorial 21 (WhatsApp pela UAZAPI), não pelo QR do bridge do Hermes";
export const UAZAPI_SEM_LOGOUT = "o WhatsApp desta máquina é entregue pela UAZAPI: desconecte o número no tutorial 21 (WhatsApp pela UAZAPI)";
export const UAZAPI_SEM_LISTAGEM = "o WhatsApp desta máquina é entregue pela UAZAPI, e o app ainda não lista os grupos por ela";

/** Recusas no começo dos scripts do bridge nativo (antes de parar o gateway ou mexer na pasta da sessão). */
export const HERMES_UAZAPI_RECUSA_PAIR_SH = `${HERMES_PROVEDOR_SH}
if [ "$HPROV" = uazapi ]; then echo '{"event":"error","error":"${UAZAPI_SEM_QR}"}'; exit 2; fi`;
export const HERMES_UAZAPI_RECUSA_LOGOUT_SH = `${HERMES_PROVEDOR_SH}
if [ "$HPROV" = uazapi ]; then echo OUT=uazapi; exit 0; fi`;
export const HERMES_UAZAPI_RECUSA_LISTAGEM_SH = `${HERMES_PROVEDOR_SH}
if [ "$HPROV" = uazapi ]; then echo "ERRO=${UAZAPI_SEM_LISTAGEM}"; exit 0; fi`;

/**
 * O provedor, pelo que o status trouxe. O /health da ponte no ar é a prova (com ela respondendo sem `provider`, é o
 * bridge nativo, mesmo com um bridge_script antigo no config.yaml); com a ponte fora do ar, vale o config.yaml.
 */
export function provedorHermes(kv: Map<string, string>): WhatsappProvedor | null {
  return kv.get("provedor") === "uazapi" ? "uazapi" : null;
}

/** O estado da instância como a UAZAPI o chama, para a ficha do WhatsApp quando o número não está conectado. */
export function uazapiDetalhe(state: string): string {
  if (state === "sem bridge") return "a ponte da UAZAPI não respondeu nesta máquina (o gateway do Hermes a sobe; confira se ele está no ar)";
  const estado = state === "disconnected" ? "desconectado" : state === "connecting" ? "esperando a leitura do QR" : state === "hibernated" ? "com a sessão pausada" : `em "${state}"`;
  return `o número está ${estado} na UAZAPI; conecte pelo tutorial 21 (WhatsApp pela UAZAPI)`;
}
