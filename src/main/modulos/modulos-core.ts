/**
 * Módulos de repositório, lado do app (puro, testado): o manifesto modulos.json do repositório, seja o de um produto de
 * módulos ou o de um módulo só (baixado com git, modulos-fonte-core.ts), e os scripts curtos que leem e gravam o estado
 * na máquina. O que é módulo, os dois tipos (de repositório e do app) e o contrato inteiro: docs/guia/modulos.md. Além
 * do que liga o módulo, o manifesto traz a ficha dele (categoria, pedidos de exemplo, guia, teste de conexão e primeiros
 * passos), que a página Módulos desenha: tudo texto puro, cortado nos limites (o repositório é de fora; nada vira HTML).
 * O contrato na máquina é o de backend-colima/modulos.js:
 * ~/.local/share/meu-bot/modulos/<id>/{ligado,VERSION,opcoes.json,turno.json} e as credenciais em
 * ~/.config/meu-bot/modulos/<id>.env (0600). As credenciais nunca voltam ao app: o estado só diz quais chaves têm valor.
 */
import { fraseDaFalha, parsePagina } from "./modulos-pagina-core";
import { repoValido } from "./modulos-fonte-core";
import type { Modulo, ModuloRepoRef, ModuloCredencial, ModuloEstado, ModuloFerramenta, ModuloGateway, ModuloGuia, ModuloOpcao, ModuloPasso, ModuloTeste } from "../../shared/ipc";

export const MODULOS_DIR = "$HOME/.local/share/meu-bot/modulos";
export const MODULOS_CONF = "$HOME/.config/meu-bot/modulos";
/**
 * A versão do MBP (meu-bot-protocol, o contrato público de um módulo: github.com/meu-bot-modulos/meu-bot-protocol) que
 * este app lê. O `modulos.json` pode dizer a dele no campo `mbp`; sem o campo vale 1. Módulo que pede outra é recusado
 * com a frase: o app não adivinha um contrato que não conhece.
 */
export const MBP = 1;
const ID_RE = /^[a-z][a-z0-9-]{1,40}$/;
const VERSAO_RE = /^\d+\.\d+\.\d+$/;
const PASTA_RE = /^[a-z0-9][a-z0-9._-]{0,60}$/;
const SCRIPT_RE = /^[A-Za-z0-9_.-]{1,60}\.sh$/;
const CRED_RE = /^[A-Z][A-Z0-9_]{1,63}$/;
const OPCAO_RE = /^[a-zA-Z][A-Za-z0-9_]{0,40}$/;
const GATEWAYS: readonly ModuloGateway[] = ["openclaw", "hermes"];

const str = (v: unknown, max = 400): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function credencial(v: unknown): ModuloCredencial | null {
  if (v === null || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const chave = str(o.chave, 64);
  return CRED_RE.test(chave) ? { chave, rotulo: str(o.rotulo, 80) || chave, ajuda: str(o.ajuda) } : null;
}
function opcao(v: unknown): ModuloOpcao | null {
  if (v === null || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const chave = str(o.chave, 41);
  const tipo = o.tipo === "numero" || o.tipo === "booleano" ? o.tipo : "texto";
  if (!OPCAO_RE.test(chave)) return null;
  const padrao = tipo === "booleano" ? o.padrao === true : tipo === "numero" ? (typeof o.padrao === "number" && Number.isFinite(o.padrao) ? o.padrao : 0) : str(o.padrao);
  return { chave, rotulo: str(o.rotulo, 80) || chave, tipo, padrao, ajuda: str(o.ajuda) };
}

/** Link de fora (o guia completo): só https, sem usuário e senha. */
const httpsOk = (v: unknown): string | null => {
  const t = str(v, 500);
  try { const u = new URL(t); return u.protocol === "https:" && u.username === "" && u.password === "" ? u.toString() : null; } catch { return null; }
};
function guia(v: unknown): ModuloGuia {
  const o = v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return { paraQue: str(o.paraQue, 600), cuidados: lista(o.cuidados).map((c) => str(c, 300)).filter(Boolean).slice(0, 8), texto: lista(o.texto).map((c) => str(c, 1200)).filter(Boolean).slice(0, 20), completo: httpsOk(o.completo) };
}
/** Como um passo dos primeiros passos se conclui: pelo estado do módulo na máquina, pelo teste, ou à mão. */
const CONCLUI_RE = /^(credenciais|ligado|testado|manual|opcao:[a-zA-Z][A-Za-z0-9_]{0,40})$/;
function passos(v: unknown, opcoes: readonly ModuloOpcao[]): ModuloPasso[] {
  const out: ModuloPasso[] = [];
  for (const p of lista(v).slice(0, 10)) {
    const o = p !== null && typeof p === "object" ? (p as Record<string, unknown>) : {};
    const id = str(o.id, 41); const conclui = str(o.conclui, 50);
    if (!/^[a-z][a-z0-9-]{0,40}$/.test(id) || out.some((x) => x.id === id) || !CONCLUI_RE.test(conclui)) continue;
    if (conclui.startsWith("opcao:") && !opcoes.some((x) => x.chave === conclui.slice(6))) continue;
    out.push({ id, titulo: str(o.titulo, 100) || id, texto: str(o.texto, 1200), conclui, botao: str(o.botao, 40) || "Feito", pergunta: str(o.pergunta, 400) });
  }
  return out;
}

/** Commit inteiro (40 hex): é o que se fixa num módulo importado ou numa entrada `repo` do agregador. */
export const COMMIT_RE = /^[0-9a-f]{40}$/;

/** `requer`: os ids dos módulos que este usa (o app liga cada um antes dele). Lixo derruba o manifesto, não some calado. */
function requer(v: unknown, id: string, onde: string): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 10) throw new Error(`${onde}: requer precisa ser uma lista de até 10 ids de módulo`);
  const out: string[] = [];
  for (const r of v) {
    if (typeof r !== "string" || !ID_RE.test(r)) throw new Error(`${onde}: requer tem um id inválido`);
    if (r === id) throw new Error(`${onde}: o módulo não pode requerer a si mesmo`);
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

/**
 * Entrada do agregador que aponta para o repositório de um módulo só: `{"repo": "<url>", "commit"?: "<40 hex>",
 * "id"?: "<id>"}`. A URL segue a mesma regra das fontes (`repoValido`); sem `commit`, vale o último do repositório.
 */
function repoRef(m: Record<string, unknown>, onde: string): ModuloRepoRef {
  if (m.pasta !== undefined) throw new Error(`${onde}: use pasta ou repo, não os dois`);
  if (!repoValido(m.repo)) throw new Error(`${onde}: repo precisa ser a URL de um repositório git (https://, ssh:// ou git@host:caminho)`);
  const commit = m.commit === undefined ? null : m.commit;
  if (commit !== null && (typeof commit !== "string" || !COMMIT_RE.test(commit))) throw new Error(`${onde}: commit precisa ser o hash inteiro (40 caracteres)`);
  const id = m.id === undefined ? null : str(m.id, 41);
  if (id !== null && !ID_RE.test(id)) throw new Error(`${onde}: id inválido (letras minúsculas, números e hífen)`);
  return { url: m.repo, commit, id };
}

/**
 * modulos.json → { produto, modulos, repos }; erro com a frase do que está errado (o build do produto falha com ela).
 * `repos`: as entradas `repo` do agregador, que o modulos.ts resolve clonando cada repositório (o mesmo código do
 * importar pelo link). Um produto pode misturar entradas com `pasta` e com `repo`.
 */
export function parseManifesto(raw: unknown): { produto: string; modulos: Modulo[]; repos: ModuloRepoRef[]; mbp: number } {
  if (raw === null || typeof raw !== "object") throw new Error("modulos.json: não é um objeto");
  const o = raw as Record<string, unknown>;
  const produto = str(o.produto, 40);
  if (!/^meu-bot-[a-z0-9-]{1,30}$/.test(produto)) throw new Error("modulos.json: `produto` precisa ser meu-bot-<nome> (o add-on na licença)");
  if (o.mbp !== undefined && o.mbp !== MBP) throw new Error(`modulos.json: este módulo pede o MBP ${JSON.stringify(o.mbp)} e este app conhece o MBP ${MBP}; atualize o app`);
  const modulos: Modulo[] = [];
  const repos: ModuloRepoRef[] = [];
  for (const [i, v] of lista(o.modulos).entries()) {
    const m = v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {};
    const id = str(m.id, 41);
    const onde = `modulos.json: módulo ${i + 1}${id ? ` (${id})` : ""}`;
    if (m.repo !== undefined) {
      const r = repoRef(m, onde);
      if (repos.some((x) => x.url.toLowerCase() === r.url.toLowerCase())) throw new Error(`${onde}: repo repetido`);
      if (r.id !== null && (modulos.some((x) => x.id === r.id) || repos.some((x) => x.id === r.id))) throw new Error(`${onde}: id repetido`);
      repos.push(r);
      continue;
    }
    if (!ID_RE.test(id)) throw new Error(`${onde}: id inválido (letras minúsculas, números e hífen)`);
    if (modulos.some((x) => x.id === id) || repos.some((x) => x.id === id)) throw new Error(`${onde}: id repetido`);
    const versao = str(m.versao, 20);
    if (!VERSAO_RE.test(versao)) throw new Error(`${onde}: versao precisa ser x.y.z`);
    const pasta = str(m.pasta, 61) || id;
    if (!PASTA_RE.test(pasta)) throw new Error(`${onde}: pasta inválida`);
    const instalar = str(m.instalar, 61) || "instalar.sh";
    const desinstalar = str(m.desinstalar, 61) || "desinstalar.sh";
    if (!SCRIPT_RE.test(instalar) || !SCRIPT_RE.test(desinstalar)) throw new Error(`${onde}: instalar/desinstalar precisam ser <nome>.sh dentro da pasta`);
    const credenciais = lista(m.credenciais).map(credencial).filter((c): c is ModuloCredencial => c !== null);
    const opcoes = lista(m.opcoes).map(opcao).filter((c): c is ModuloOpcao => c !== null);
    const gateways = lista(m.gateways).filter((g): g is ModuloGateway => GATEWAYS.includes(g as ModuloGateway));
    const testar = str(m.testar, 61) || null;
    if (testar !== null && !SCRIPT_RE.test(testar)) throw new Error(`${onde}: testar precisa ser <nome>.sh dentro da pasta`);
    modulos.push({ id, rotulo: str(m.rotulo, 80) || id, descricao: str(m.descricao, 600), versao, pasta, instalar, desinstalar, credenciais, opcoes, gateways, requisitos: lista(m.requisitos).map((r) => str(r, 200)).filter(Boolean) ,
      categoria: str(m.categoria, 40), exemplos: lista(m.exemplos).map((e) => str(e, 200)).filter(Boolean).slice(0, 6), guia: guia(m.guia), testar, passos: passos(m.passos, opcoes), pagina: parsePagina(m.pagina, onde), precisaPonte: m.precisaPonte === true, avisos: m.avisos === true && m.pagina !== undefined && m.pagina !== null,
      requer: requer(m.requer, id, onde), repo: null });
  }
  if (modulos.length === 0 && repos.length === 0) throw new Error("modulos.json: nenhum módulo");
  return { produto, modulos, repos, mbp: MBP };
}

/**
 * Por que o módulo não liga neste app; null = liga. Hoje, só o que precisa da ponte "Este computador" num app sem ela.
 * `pedida` = a ficha do app pede a ponte (`caps.ponteLocalPedida`): então ela falta só por ser Windows (`caps.ponteLocal`
 * só existe no macOS); senão este app não tem a ponte em lugar nenhum.
 */
export function indisponivelAqui(m: Pick<Modulo, "precisaPonte">, ponte: { tem: boolean; pedida: boolean }): string | null {
  if (!m.precisaPonte || ponte.tem) return null;
  return ponte.pedida
    ? "Este módulo trabalha pelo Este computador, que por enquanto só existe no app do Mac. Aqui, o Claude Code trabalha direto na sua máquina: é só usar o chat."
    : "Este módulo trabalha pelo Este computador, que este app não tem.";
}

/**
 * Tira o CR dos arquivos de texto do módulo copiados para a máquina. No Windows o git do app baixa o repositório com
 * CRLF (o padrão do Git for Windows), e o `sh` do Linux sai com código 2 no `set -eu\r`. Só os tipos de texto (um
 * binário não pode ser mexido), com `tr` (o macOS e o Linux têm; o `sed -i` dos dois é diferente e o perl pode faltar).
 * O `cat >` regrava no lugar e mantém as permissões.
 */
export function semCrSh(stage: string): string {
  if (!/^[A-Za-z0-9_~/.$-]+$/.test(stage)) throw new Error("pasta do módulo inválida");
  return `find ${stage} -type f \\( -name '*.sh' -o -name '*.md' -o -name '*.json' -o -name '*.mjs' -o -name '*.js' -o -name '*.py' -o -name '*.txt' \\) -exec sh -c 'for f; do tr -d "\\r" <"$f" >"$f.semcr" && cat "$f.semcr" >"$f" && rm -f "$f.semcr" || exit 1; done' _ {} + || { echo "não consegui ajustar o fim de linha dos scripts do módulo (vieram do Windows)"; exit 1; }`;
}

/** x.y.z → número comparável; a versão instalada é mais antiga que a do app? */
const num = (v: string): number => v.split(".").reduce((a, p) => a * 1000 + (Number(p) || 0), 0);
export const desatualizado = (instalada: string | null, doApp: string): boolean => instalada !== null && VERSAO_RE.test(instalada) && num(instalada) < num(doApp);

/**
 * Estado dos módulos na máquina: uma linha por módulo, `mod=<id> ligado=0|1 versao=<v> preenchidas=<A,B>
 * opcoes=<base64>`. Só os NOMES das credenciais com valor saem da máquina. Id fora do padrão (pasta estranha) sai
 * na linha, mas o `parseEstado` a ignora.
 */
export function estadoSh(ids: readonly string[], importados = false): string {
  const ok = ids.filter((id) => ID_RE.test(id));
  // `importados`: também os módulos importados pelo link (uma pasta com origem.json), que o app ainda não conhece.
  const imp = importados ? ` $(for f in "${MODULOS_DIR}"/*/origem.json; do [ -f "$f" ] && basename "$(dirname "$f")"; done)` : "";
  return `for id in ${ok.join(" ")}${imp}; do
  d="${MODULOS_DIR}/$id"; e="${MODULOS_CONF}/$id.env"
  l=0; [ -f "$d/ligado" ] && l=1
  v=$(head -c 20 "$d/VERSION" 2>/dev/null | tr -cd '0-9.')
  p=$(grep -E '^[A-Z][A-Z0-9_]*=.+' "$e" 2>/dev/null | cut -d= -f1 | tr '\\n' ',' )
  o=$(head -c 20000 "$d/opcoes.json" 2>/dev/null | base64 | tr -d '\\n')
  echo "mod=$id ligado=$l versao=$v preenchidas=$p opcoes=$o"
done`;
}

export function parseEstado(stdout: string): Record<string, ModuloEstado> {
  const out: Record<string, ModuloEstado> = {};
  for (const linha of stdout.split("\n")) {
    const m = /^mod=([a-z][a-z0-9-]{1,40}) ligado=([01]) versao=([0-9.]*) preenchidas=(\S*) opcoes=([A-Za-z0-9+/=]*)$/.exec(linha.trim());
    if (m === null) continue;
    let opcoes: Record<string, string | number | boolean> = {};
    try {
      const j = m[5] ? JSON.parse(Buffer.from(m[5], "base64").toString("utf8")) as unknown : {};
      if (j !== null && typeof j === "object" && !Array.isArray(j)) opcoes = Object.fromEntries(Object.entries(j as Record<string, unknown>).filter((e): e is [string, string | number | boolean] => ["string", "number", "boolean"].includes(typeof e[1])));
    } catch { /* opcoes.json corrompido: sem opções */ }
    out[m[1]!] = { ligado: m[2] === "1", versao: m[3] ? m[3] : null, preenchidas: (m[4] ?? "").split(",").filter((c) => CRED_RE.test(c)), opcoes };
  }
  return out;
}

/**
 * De um estado lido (`parseEstado`), só se cada módulo pedido está ligado. O que a máquina não disse fica de fora:
 * quem lê não toma "sem resposta" por "desligado".
 */
export function ligadosNoEstado(estado: Readonly<Record<string, Pick<ModuloEstado, "ligado">>>, ids: readonly string[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const id of ids) if (Object.hasOwn(estado, id)) out[id] = estado[id]!.ligado;
  return out;
}

/**
 * Grava credenciais no .env do módulo (0600, tmp + mv), uma `CHAVE=valor` cru por linha (sem aspas: quem lê pega
 * tudo depois do primeiro "="; módulos não fazem `source` dele). Valor vazio apaga a chave; as outras ficam. Os
 * valores vão em base64 dentro do script e nunca são impressos. Só chaves declaradas no manifesto. Imprime `cred=ok`.
 */
export function credenciaisSh(m: Modulo, patch: Record<string, string>): string {
  const validas = new Set(m.credenciais.map((c) => c.chave));
  const limpo: Record<string, string> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!validas.has(k)) throw new Error(`credencial desconhecida: ${k}`);
    if (typeof v !== "string" || v.length > 4000 || /[\n\r]/.test(v)) throw new Error(`${k}: valor inválido (uma linha só)`);
    limpo[k] = v.trim();
  }
  const b64 = Buffer.from(JSON.stringify(limpo), "utf8").toString("base64");
  return `python3 - "${MODULOS_CONF}/${m.id}.env" '${b64}' <<'PY'
import base64, json, os, sys
p = os.path.expandvars(sys.argv[1]); patch = json.loads(base64.b64decode(sys.argv[2]).decode("utf-8"))
cur = {}
try:
    for l in open(p):
        if "=" in l and not l.startswith("#"):
            k, v = l.rstrip("\\n").split("=", 1); cur[k] = v
except FileNotFoundError: pass
for k, v in patch.items():
    if v == "": cur.pop(k, None)
    else: cur[k] = v
os.makedirs(os.path.dirname(p), mode=0o700, exist_ok=True)
t = p + ".tmp"; fd = os.open(t, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w") as f: f.write("".join(f"{k}={v}\\n" for k, v in cur.items()))
os.replace(t, p); print("cred=ok")
PY`;
}

/** Valida as opções contra o manifesto (tipos) e devolve o objeto completo (padrões + o que já havia + o patch). */
export function mesclarOpcoes(m: Modulo, atuais: Record<string, string | number | boolean>, patch: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const o of m.opcoes) {
    const v = Object.prototype.hasOwnProperty.call(patch, o.chave) ? patch[o.chave] : Object.prototype.hasOwnProperty.call(atuais, o.chave) ? atuais[o.chave] : o.padrao;
    if (o.tipo === "booleano") { if (typeof v !== "boolean") throw new Error(`${o.rotulo}: sim ou não`); out[o.chave] = v; }
    else if (o.tipo === "numero") { const n = typeof v === "number" ? v : Number(v); if (!Number.isFinite(n)) throw new Error(`${o.rotulo}: número`); out[o.chave] = n; }
    else { if (typeof v !== "string" || v.length > 2000) throw new Error(`${o.rotulo}: texto até 2000 caracteres`); out[o.chave] = v.trim(); }
  }
  for (const k of Object.keys(patch)) if (!m.opcoes.some((o) => o.chave === k)) throw new Error(`opção desconhecida: ${k}`);
  return out;
}

/** Grava opcoes.json do módulo (tmp + mv, 0600). Imprime `opcoes=ok`. */
export function opcoesSh(id: string, opcoes: Record<string, string | number | boolean>): string {
  if (!ID_RE.test(id)) throw new Error("módulo inválido");
  const b64 = Buffer.from(JSON.stringify(opcoes), "utf8").toString("base64");
  return `d="${MODULOS_DIR}/${id}"; mkdir -p "$d" && umask 077 && echo '${b64}' | base64 -d > "$d/opcoes.json.tmp" && mv "$d/opcoes.json.tmp" "$d/opcoes.json" && echo opcoes=ok`;
}

/** Variáveis que o instalador e o desinstalador recebem (o contrato do repositório do produto). */
export function ambienteSh(id: string, produto: string, versao: string): string {
  if (!ID_RE.test(id) || !VERSAO_RE.test(versao) || !/^meu-bot-[a-z0-9-]{1,30}$/.test(produto)) throw new Error("módulo inválido");
  return `export MODULO_ID=${id} MODULO_PRODUTO=${produto} MODULO_VERSAO=${versao} MODULO_DIR="${MODULOS_DIR}/${id}" MODULO_ENV="${MODULOS_CONF}/${id}.env" MODULO_OPCOES="${MODULOS_DIR}/${id}/opcoes.json"`;
}

/**
 * Um passo do módulo dentro da pasta dele, com a saída de erro junto. As chaves são o que faz isso valer: sem elas o
 * `2>&1` pega só o último comando do passo, e o erro do instalador se perde (só sobrava "saiu com código 127"). As de
 * dentro mantêm o passo inteiro depois do `cd`: o teste de conexão tem um `||`, que senão responderia por ele.
 */
export const passoNaPastaSh = (pasta: string, comando: string): string => `{ cd ${pasta} && { ${comando}; }; } 2>&1`;

/**
 * Um passo do módulo (instalar, desinstalar, testar) neste Mac: o mesmo `comando` que vai por SSH, rodando dentro da
 * pasta do módulo. Por SSH o app copia a pasta para o stage da máquina (~/.meu-bot-install/modulo-<id>/) e roda lá;
 * neste Mac não há o que copiar, e o passo roda na própria pasta do módulo da cópia baixada do repositório (um módulo
 * feito para este Mac, como o do Vídeos, acha o resto do repositório em `..`). A pasta vem do app (userData + `pasta`
 * do manifesto, já validada), nunca de texto livre: tem de ser absoluta e de uma linha, e vai entre aspas simples
 * (o "Application Support" tem espaço). A saída de erro vem junto, como no SSH.
 */
export function passoLocalSh(pasta: string, comando: string): string {
  if (!pasta.startsWith("/") || /[\u0000-\u001f\u007f]/.test(pasta)) throw new Error("pasta do módulo inválida");
  return passoNaPastaSh(`'${pasta.replace(/'/g, "'\\''")}'`, comando);
}

/**
 * Saída do testar.sh de um módulo: uma linha por ferramenta (`ferramenta\t<nome>\t<descrição>`) e, no fim,
 * `teste=ok` ou `teste=erro <motivo>`. Sem a linha final (o script caiu ou o SSH cortou), conta como erro.
 */
export function lerTeste(linhas: readonly string[], em: string): ModuloTeste {
  const ferramentas: ModuloFerramenta[] = [];
  let fim: string | null = null;
  for (const l of linhas) {
    const f = /^ferramenta\t([A-Za-z0-9_.:-]{1,80})\t?(.*)$/.exec(l);
    if (f !== null && ferramentas.length < 200 && !ferramentas.some((x) => x.nome === f[1])) ferramentas.push({ nome: f[1]!, descricao: f[2]!.trim().slice(0, 300) });
    else if (/^teste=/.test(l)) fim = l;
  }
  if (fim === "teste=ok") return { ok: true, em, ferramentas, erro: null };
  const ditas = linhas.filter((l) => !l.startsWith("ferramenta\t"));
  const motivo = fim !== null ? fim.replace(/^teste=erro\s*/, "").slice(0, 300) : (ditas.length > 0 ? fraseDaFalha(ditas) : "o teste não terminou");
  return { ok: false, em, ferramentas, erro: motivo || "o teste falhou" };
}
