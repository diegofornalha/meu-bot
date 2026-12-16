/**
 * Claude Code Global (parte pura): os scripts que o admin roda como root na máquina. O intermediário
 * (backend-colima/claude-global.js) serve a assinatura do root a todos os usuários; aqui ficam o estado para a tela,
 * ligar/desligar o global por usuário (a chave dele) e as contas do rodízio do root. O token do root nunca sai do
 * /root/.claude: cada usuário recebe só a chave dele, que só abre o intermediário desta máquina.
 */
import type { CgConta, CgEstado, CgRegra, CgUsoSemana, CgUsuario } from "../../shared/ipc";
import { NOME_USUARIO_RE } from "./usuarios-core";

export const CG_DIR = "/opt/meu-bot-claude-global";
export const CG_ETC = "/etc/meu-bot/claude-global";
export const CG_SERVICO = "meu-bot-claude-global";

/** Node da máquina para os scripts do root (o do Hermes global primeiro, como o instalador). */
const NODE_SH = `NODE=""; for n in /opt/hermes/node/bin/node "$(command -v node 2>/dev/null)" /usr/bin/node /usr/local/bin/node; do [ -n "$n" ] && [ -x "$n" ] && { NODE=$n; break; }; done`;

/**
 * Estado para a tela, em uma linha `ESTADO=<json>`: instalado e no ar, porta, conta do root (e-mail e plano), as
 * contas do rodízio do root com o uso de cada uma e os usuários da máquina com o global ligado ou não e quanto usaram
 * (o acumulado de chamadas e, com o intermediário que mede, os tokens e o peso dos últimos 7 dias).
 */
export const CG_ESTADO_SH = `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
${NODE_SH}
INST=0; [ -f /etc/systemd/system/${CG_SERVICO}.service ] && [ -f ${CG_DIR}/claude-global.js ] && INST=1
ATIVO=0; systemctl is-active --quiet ${CG_SERVICO} 2>/dev/null && ATIVO=1
CONTAS="{}"
if [ "$INST" = 1 ] && [ -n "$NODE" ]; then
  CONTAS=$(cd /tmp && HOME=/root timeout 40 "$NODE" -e '
const st = require("${CG_DIR}/account-status.js"); const cc = require("${CG_DIR}/contas-claude.js");
const reg = cc.abrir();
(async () => {
  const l = reg.listar();
  for (const c of l.contas) { try { await st.refreshRateLimits({ configDir: c.home }); const s = st.readClaudeStatus("/root", c.home); c.sessaoPct = s.sessionPct; c.semanalPct = s.weeklyPct; } catch (_) { /* sem uso */ } }
  // Uso por dia: o resumo dos 7 dias sai do mesmo módulo que soma (uma régua só). Sem o módulo (intermediário de antes
  // da medição), semana fica null; com ele e sem arquivo ainda, {}.
  let semana = null;
  try { const m = require("${CG_DIR}/claude-global-uso.js"); let doc = null; try { doc = JSON.parse(require("fs").readFileSync("${CG_ETC}/uso-diario.json", "utf8")); } catch (_) { doc = null; } semana = m.resumir(doc, m.diaDe(Date.now()), 7); } catch (_) { semana = null; }
  process.stdout.write(JSON.stringify({ semana, limiares: l.limiares, contas: l.contas.map((c) => ({ id: c.id, numero: c.numero ?? null, rotulo: c.rotulo, email: c.email, dono: c.dono ?? null, logada: c.logada, ativa: c.ativa, estado: c.uso.estado, motivo: c.uso.motivo, ate: c.uso.ate, sessaoPct: c.sessaoPct ?? (c.uso.sessao ? c.uso.sessao.pct : null), semanalPct: c.semanalPct ?? (c.uso.semanal ? c.uso.semanal.pct : null) })) }));
})().catch(() => process.stdout.write("{}"));' 2>/dev/null) || CONTAS="{}"
  [ -n "$CONTAS" ] || CONTAS="{}"
fi
INST=$INST ATIVO=$ATIVO CONTAS="$CONTAS" python3 -c '
import json, os, pwd
etc = "${CG_ETC}"
def ler(f, d):
    try: return json.load(open(f))
    except Exception: return d
cfg = ler(etc + "/config.json", {})
cj = ler("/root/.claude.json", {}).get("oauthAccount") or {}
cred = (ler("/root/.claude/.credentials.json", {}).get("claudeAiOauth") or {})
uso = ler(etc + "/uso.json", {})
exg = ler(etc + "/exigencia.json", {})
exg = exg.get("usuarios") if isinstance(exg, dict) and isinstance(exg.get("usuarios"), dict) else {}
try: rod = json.loads(os.environ.get("CONTAS") or "{}")
except Exception: rod = {}
if not isinstance(rod, dict): rod = {}
sem = rod.get("semana") if isinstance(rod.get("semana"), dict) else None
contas = rod.get("contas", [])
if not isinstance(contas, list): contas = []
def dele(nome): return [c for c in contas if isinstance(c, dict) and c.get("dono") == nome]
def vale(c): return c.get("ativa") is not False and c.get("logada") is True and c.get("estado") != "bloqueada"
tiram = cfg.get("tiramContas") if isinstance(cfg.get("tiramContas"), list) else []
try: marca = "tiramContas" in open("${CG_DIR}/claude-global-contas.js").read()
except Exception: marca = False
usuarios = []
for p in pwd.getpwall():
    if p.pw_uid < 1000 or p.pw_uid >= 60000 or p.pw_shell.endswith(("nologin", "false")): continue
    u = uso.get(p.pw_name, {})
    r = exg.get(p.pw_name)
    regra = {"exige": r.get("exige") is True, "cortesiaAte": r.get("cortesiaAte") if isinstance(r.get("cortesiaAte"), str) else None} if isinstance(r, dict) else None
    usuarios.append({"tiraPelaConta": isinstance(r, dict) and r.get("tiraContas") is True, "tiraPeloAdmin": p.pw_name in tiram, "nome": p.pw_name, "ligado": os.path.isfile(os.path.join(etc, "chaves", p.pw_name)), "chamadas": u.get("chamadas", 0), "ultima": u.get("ultima"), "limites": u.get("limites", 0), "semana": (sem or {}).get(p.pw_name), "regra": regra, "contasSuas": len(dele(p.pw_name)), "contasValidas": len([c for c in dele(p.pw_name) if vale(c)])})
usuarios.sort(key=lambda x: x["nome"])
limiares = rod.get("limiares")
peso = 0
for s in (sem or {}).values():
    if isinstance(s, dict) and isinstance(s.get("peso"), (int, float)): peso += s["peso"]
print("ESTADO=" + json.dumps({
    "instalado": os.environ.get("INST") == "1", "ativo": os.environ.get("ATIVO") == "1", "porta": cfg.get("porta"),
    "login": bool(cj) and bool(cred.get("refreshToken")), "email": cj.get("emailAddress"),
    "plano": " · ".join(x for x in [cred.get("subscriptionType"), cred.get("rateLimitTier")] if x) or None,
    "contas": contas, "limiares": limiares, "usuarios": usuarios, "medindo": sem is not None, "pesoSemana": peso,
    "contasDeUsuarios": os.path.isfile("${CG_DIR}/claude-global-contas.js"), "contribuicao": cfg.get("contribuicao") is True, "exigirConta": cfg.get("exigirConta") is True, "marcaQuemTira": marca}))
'`;

const nomeOk = (nome: string): string => { if (!NOME_USUARIO_RE.test(nome)) throw new Error("nome de usuário inválido"); return nome; };

/**
 * Liga o global para o usuário: uma chave nova (a antiga deixa de valer), guardada em ${CG_ETC}/chaves/<nome> (root
 * 600) e entregue só a ele em ~/.local/share/meu-bot/claude-global.json (dono ele, 0600) com o endereço do
 * intermediário. O e-mail da conta do root não vai: a conta é do admin, e o usuário vê só "Conta 1", "Conta 2" (o
 * intermediário conta quais estão no rodízio). Saída `GLOBAL=ok`.
 */
export function cgLigarSh(nome: string): string {
  const n = nomeOk(nome);
  return `set -e; umask 077
[ "$(id -u)" = 0 ] || { echo "ERRO=só o root liga o Claude Code Global"; exit 0; }
P=$(python3 -c 'import json; print(int(json.load(open("${CG_ETC}/config.json"))["porta"]))' 2>/dev/null) || { echo "ERRO=o Claude Code Global ainda não está instalado nesta máquina"; exit 0; }
H=$(getent passwd ${n} | cut -d: -f6); [ -n "$H" ] && [ -d "$H" ] || { echo "ERRO=usuário ${n} não existe"; exit 0; }
K=$(head -c 96 /dev/urandom | base64 | tr -dc A-Za-z0-9 | head -c 48)
[ \${#K} -ge 32 ] || { echo "ERRO=não consegui gerar a chave"; exit 0; }
mkdir -p ${CG_ETC}/chaves; printf '%s' "$K" > ${CG_ETC}/chaves/${n}.tmp; mv ${CG_ETC}/chaves/${n}.tmp ${CG_ETC}/chaves/${n}; chmod 600 ${CG_ETC}/chaves/${n}
A="$H/.local/share/meu-bot/claude-global.json"
J=$(K="$K" P="$P" python3 -c '
import json, os
print(json.dumps({"url": "http://127.0.0.1:%s" % os.environ["P"], "chave": os.environ["K"]}))
')
# Dentro do home quem grava é o usuário, nunca o root: um symlink plantado ali (claude-global.json.tmp → /etc/shadow)
# faria o root truncar o alvo e entregá-lo ao usuário. Como o usuário, o link só leva aonde ele já escrevia; umask 077 dá o 0600.
printf '%s' "$J" | runuser -u ${n} -- sh -c 'umask 077; mkdir -p "$(dirname "$1")" && cat > "$1.tmp" && mv -f "$1.tmp" "$1"' sh "$A"
echo "GLOBAL=ok"`;
}

/** Desliga o global para o usuário: a chave some dos dois lados e o intermediário passa a recusar. Saída `GLOBAL=desligado`. */
export function cgDesligarSh(nome: string): string {
  const n = nomeOk(nome);
  return `[ "$(id -u)" = 0 ] || { echo "ERRO=só o root desliga o Claude Code Global"; exit 0; }
rm -f ${CG_ETC}/chaves/${n}
H=$(getent passwd ${n} | cut -d: -f6); [ -n "$H" ] && runuser -u ${n} -- rm -f "$H/.local/share/meu-bot/claude-global.json"
echo "GLOBAL=desligado"`;
}

/**
 * Conta nova no rodízio do root: cria a pasta isolada pelo registro (o mesmo do tutorial 2) e imprime
 * `CONTA=<id> <home>` para o admin abrir o login nela.
 */
export const CG_CONTA_NOVA_SH = `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
${NODE_SH}
cd /tmp && HOME=/root "$NODE" -e 'const c = require("${CG_DIR}/contas-claude.js").abrir().criar(""); console.log("CONTA=" + c.id + " " + c.home)'`;

/** Limiares do rodízio do root (os mesmos do tutorial 2): troca ao passar de sessão %/semana %. Quem vai primeiro é sempre a conta com mais folga. Saída `LIMIARES=ok`. */
export function cgLimiaresSh(t: { sessao?: unknown; semanal?: unknown }): string {
  const p: Record<string, unknown> = {};
  for (const k of ["sessao", "semanal"] as const) { const n = Number(t[k]); if (t[k] !== undefined) { if (!Number.isInteger(n) || n < 50 || n > 100) throw new Error("limiar: um número inteiro de 50 a 100"); p[k] = n; } }
  return `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
${NODE_SH}
cd /tmp && HOME=/root "$NODE" -e 'require("${CG_DIR}/contas-claude.js").abrir().definirLimiares(${JSON.stringify(p)}); console.log("LIMIARES=ok")'`;
}

/**
 * Os interruptores do Claude Code Compartilhado, no config.json do intermediário (que os relê sem reiniciar):
 * `contribuicao` (a máquina aceita no rodízio a conta que um usuário entrar) e `exigirConta` (quem a regra manda só
 * conversa com uma conta própria válida no rodízio). Exigir sem aceitar deixaria os exigidos sem saída: o script recusa.
 * O resto do arquivo (a porta) fica como está. Saída `INTERRUPTORES=ok`.
 */
export function cgInterruptoresSh(t: { contribuicao?: unknown; exigirConta?: unknown }): string {
  const p: Record<string, boolean> = {};
  for (const k of ["contribuicao", "exigirConta"] as const) { const v = t[k]; if (v !== undefined) { if (typeof v !== "boolean") throw new Error("interruptor: ligado ou desligado"); p[k] = v; } }
  if (Object.keys(p).length === 0) throw new Error("nada a mudar");
  return `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
[ -f ${CG_DIR}/claude-global-contas.js ] || { echo "ERRO=o intermediário desta máquina é de antes das contas de usuários: atualize-o primeiro"; exit 0; }
MUDA='${JSON.stringify(p)}' python3 -c '
import json, os
arq = "${CG_ETC}/config.json"
try: cfg = json.load(open(arq))
except Exception: cfg = None
if not isinstance(cfg, dict) or "porta" not in cfg:
    print("ERRO=o Claude Code Global ainda não está instalado nesta máquina"); raise SystemExit(0)
cfg.update(json.loads(os.environ["MUDA"]))
if cfg.get("exigirConta") is True and cfg.get("contribuicao") is not True:
    print("ERRO=para exigir a conta de cada participante, a máquina precisa aceitar contas de usuários no rodízio"); raise SystemExit(0)
tmp = arq + ".tmp"
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w") as f: json.dump(cfg, f)
os.replace(tmp, arq)
print("INTERRUPTORES=ok")
'`;
}

/** Quantos usuários cabem na marca (o mesmo teto do intermediário, `MAX_TIRAM_CONTAS`). */
export const CG_MAX_TIRAM_CONTAS = 16;
/**
 * Marca (ou desmarca) um usuário desta máquina para tirar contas do rodízio pelo app: a lista `tiramContas` do
 * config.json do intermediário, que ele relê sem reiniciar. É para a box feita à mão (a do dono), que o provisionador
 * não conhece: a marca do super admin que a conta manda só chega às boxes que ele criou. O intermediário de antes
 * ignoraria a lista: o script recusa. Marcar exige que o usuário exista e esteja no global. Saída `TIRAM=ok`.
 */
export function cgTiraContasSh(nome: string, ligado: unknown): string {
  const n = nomeOk(nome);
  if (typeof ligado !== "boolean") throw new Error("marca: ligada ou desligada");
  return `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
grep -q tiramContas ${CG_DIR}/claude-global-contas.js 2>/dev/null || { echo "ERRO=o intermediário desta máquina é de antes desta marca: atualize-o primeiro"; exit 0; }
NOME=${n} LIGA=${ligado ? "1" : "0"} python3 -c '
import json, os, re
arq = "${CG_ETC}/config.json"; nome = os.environ["NOME"]; liga = os.environ["LIGA"] == "1"
try: cfg = json.load(open(arq))
except Exception: cfg = None
if not isinstance(cfg, dict) or "porta" not in cfg:
    print("ERRO=o Claude Code Global ainda não está instalado nesta máquina"); raise SystemExit(0)
if liga and not os.path.isfile("${CG_ETC}/chaves/" + nome):
    print("ERRO=ligue antes o global para " + nome + ": sem ele o app dele nem fala com o rodízio"); raise SystemExit(0)
atual = [x for x in (cfg.get("tiramContas") if isinstance(cfg.get("tiramContas"), list) else []) if isinstance(x, str) and re.fullmatch("[a-z_][a-z0-9_-]{0,31}", x) and x != nome]
if liga:
    if len(atual) >= ${CG_MAX_TIRAM_CONTAS}:
        print("ERRO=já são ${CG_MAX_TIRAM_CONTAS} usuários marcados nesta máquina: desmarque um antes"); raise SystemExit(0)
    atual.append(nome)
if atual: cfg["tiramContas"] = sorted(set(atual))
else: cfg.pop("tiramContas", None)
tmp = arq + ".tmp"
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w") as f: json.dump(cfg, f)
os.replace(tmp, arq)
print("TIRAM=ok")
'`;
}

/**
 * Mexe numa conta do rodízio do root, como o tutorial 2 faz numa conta da pessoa: `ativa` (ligar/desligar no rodízio,
 * sem sair) ou `conferir` (relê login, e-mail e uso). Saída `CONTA=ok`.
 */
export function cgContaEditarSh(p: { id?: unknown; ativa?: unknown; conferir?: unknown }): string {
  const ID = /^(padrao|c-[a-f0-9]{8})$/;
  let js: string;
  if (typeof p.id === "string" && ID.test(p.id) && typeof p.ativa === "boolean") js = `r.atualizar(${JSON.stringify(p.id)}, { ativa: ${p.ativa} })`;
  else if (typeof p.id === "string" && ID.test(p.id) && p.conferir === true) js = `r.conferir(${JSON.stringify(p.id)})`;
  else throw new Error("pedido inválido");
  return `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
${NODE_SH}
cd /tmp && HOME=/root "$NODE" -e 'const r = require("${CG_DIR}/contas-claude.js").abrir(); ${js}; console.log("CONTA=ok")'`;
}

/** Remove uma conta do rodízio do root (a padrão, o login do root, não sai). Saída `REMOVIDA=ok`. */
export function cgContaRemoverSh(id: string): string {
  if (!/^c-[a-f0-9]{8}$/.test(id)) throw new Error("conta inválida");
  return `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
${NODE_SH}
cd /tmp && HOME=/root "$NODE" -e 'require("${CG_DIR}/contas-claude.js").abrir().remover("${id}"); console.log("REMOVIDA=ok")'`;
}

/** "Usar agora": tira a conta do root de `esgotada` (o limite voltou antes do previsto). Saída `USAR=ok`. */
export function cgContaUsarAgoraSh(id: string): string {
  if (!/^(padrao|c-[a-f0-9]{8})$/.test(id)) throw new Error("conta inválida");
  return `[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }
${NODE_SH}
cd /tmp && HOME=/root "$NODE" -e 'const r = require("${CG_DIR}/contas-claude.js").abrir(); r.usarAgora("${id}"); r.conferir("${id}"); console.log("USAR=ok")'`;
}


const numero = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
/** O uso de 7 dias de um usuário como veio da máquina: só números; null se não veio. */
function lerSemana(v: unknown): CgUsoSemana | null {
  if (v === null || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  return { peso: numero(s.peso), pedidos: numero(s.pedidos), entrada: numero(s.entrada), cacheEscrita: numero(s.cacheEscrita), cacheLeitura: numero(s.cacheLeitura), saida: numero(s.saida), limites: numero(s.limites), semLeitura: numero(s.semLeitura), ultima: numero(s.ultima) || null };
}
const contagem = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 99 ? v : 0);
/** A regra da conta própria de um usuário como veio da máquina; null sem regra. */
function lerRegra(v: unknown): CgRegra | null {
  if (v === null || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  return { exige: r.exige === true, cortesiaAte: typeof r.cortesiaAte === "string" && /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(r.cortesiaAte) ? r.cortesiaAte : null };
}
/** Lê a linha `ESTADO=` (null se o script não respondeu ou não é root). */
export function lerEstado(out: string): CgEstado | null {
  const m = /^ESTADO=(.*)$/m.exec(out);
  if (m === null) return null;
  try {
    const v = JSON.parse(m[1]!) as Partial<CgEstado>;
    return {
      instalado: v.instalado === true, ativo: v.ativo === true, porta: typeof v.porta === "number" ? v.porta : null,
      login: v.login === true, email: typeof v.email === "string" ? v.email : null, plano: typeof v.plano === "string" ? v.plano : null,
      limiares: v.limiares !== null && typeof v.limiares === "object" ? v.limiares : null,
      contas: Array.isArray(v.contas) ? v.contas.map((c): CgConta => ({ ...c, numero: typeof c?.numero === "number" && Number.isInteger(c.numero) && c.numero >= 1 && c.numero <= 999 ? c.numero : null, dono: typeof c?.dono === "string" && NOME_USUARIO_RE.test(c.dono) ? c.dono : null })) : [],
      usuarios: Array.isArray(v.usuarios) ? v.usuarios.filter((u) => NOME_USUARIO_RE.test(String(u?.nome))).map((u): CgUsuario => ({ ...u, semana: lerSemana(u.semana), regra: lerRegra(u.regra), contasSuas: contagem(u.contasSuas), contasValidas: contagem(u.contasValidas), tiraPelaConta: u.tiraPelaConta === true, tiraPeloAdmin: u.tiraPeloAdmin === true })) : [],
      medindo: v.medindo === true, pesoSemana: numero(v.pesoSemana),
      contasDeUsuarios: v.contasDeUsuarios === true, contribuicao: v.contribuicao === true, exigirConta: v.exigirConta === true, marcaQuemTira: v.marcaQuemTira === true,
    };
  } catch { return null; }
}
