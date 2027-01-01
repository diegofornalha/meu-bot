/**
 * Importar um módulo pelo link do repositório dele (docs/planos/marketplace-skills.md, fase 4), a parte pura. O
 * repositório de um módulo é o modulos.json de sempre com UM módulo só; o app o baixa neste computador com o git e o
 * GitHub da pessoa (como os produtos, modulos-fonte-core.ts), mostra a prévia e, no Instalar, fixa o commit visto: grava
 * o origem.json na máquina e liga o módulo pelo caminho de sempre (modulos.ts, com as variáveis MODULO_*). O mesmo
 * código resolve as entradas `repo` de um agregador. Aqui: o link, a pasta da cópia, a leitura do repositório, as
 * recusas (id ou porta de outro módulo), a ordem do `requer` e os scripts curtos do origem.json. Testável sem Electron.
 */
import { homedir } from "node:os";
import type { Modulo, ModuloEstado, ModuloNaoMostrado, ModuloOrigem, ModuloPrevia, ModuloPreviaResultado, ModulosLista } from "../../shared/ipc";
import { COMMIT_RE, MODULOS_DIR, parseManifesto } from "./modulos-core";
import { linkDoRepo, repoValido, rotuloRepo } from "./modulos-fonte-core";

/**
 * Uma pasta DESTE computador como origem de um módulo (pedido do dono, 29 dez 2026: instalar sem passar pelo GitHub,
 * para quem está criando o módulo). Só vale no campo do link, que é a pessoa quem preenche, e no origem.json que ele
 * grava: a entrada `repo` de um agregador e as fontes seguem em `repoValido`, sem pasta local. Guardada como
 * file:///…, com tudo fora de [A-Za-z0-9._~/-] escapado: nunca vira opção do git nem texto do shell.
 */
const PASTA_RE = /^file:\/\/\/[A-Za-z0-9._~%/-]{1,900}$/;
export function pastaLocal(url: unknown): string | null {
  if (typeof url !== "string" || !PASTA_RE.test(url)) return null;
  let p: string;
  try { p = decodeURIComponent(url.slice("file://".length)); } catch { return null; }
  return p.split("/").includes("..") || /[\u0000-\u001f]/.test(p) ? null : p;
}
/** O que a pessoa colou é um caminho ("/Users/…", "~/…", file:///…, com ou sem aspas)? → file:///…; null = não é. */
function linkDaPasta(texto: unknown, casa: string): string | null {
  if (typeof texto !== "string") return null;
  let t = texto.trim().replace(/^(["'])(.*)\1$/, "$2");
  if (t.startsWith("file:///")) { try { t = decodeURIComponent(t.slice("file://".length)); } catch { return null; } }
  if (t.startsWith("~/")) t = casa + t.slice(1);
  if (!t.startsWith("/") || t.startsWith("//") || t.length > 300) return null;
  const limpo = t.replace(/\/+/g, "/").replace(/\/$/, "");
  const url = `file://${limpo.split("/").map((s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)).join("/")}`;
  return pastaLocal(url) === null ? null : url;
}
const origemValida = (url: unknown): url is string => repoValido(url) || pastaLocal(url) !== null;
/** Como a origem aparece na tela: o repositório ("dono/nome") ou o caminho da pasta. */
export const rotuloDaOrigem = (url: string): string => pastaLocal(url) ?? rotuloRepo(url);

/** O link colado → a URL do git: a mesma leitura do importar skill (`linkDoRepo`), ou uma pasta deste computador. */
export const linkDoModulo = (texto: unknown, casa: string = homedir()): string | null => linkDaPasta(texto, casa) ?? linkDoRepo(texto);

const ID_RE = /^[a-z][a-z0-9-]{1,40}$/;
/**
 * Limites do que se importa, medidos no repositório inteiro (a cópia baixada neste computador; para a máquina vai só a
 * pasta do módulo). Têm folga para o repositório que guarda junto o que foi feito com o módulo: o meu-bot-video-biblia
 * leva o código de cada história da série (uns 70 arquivos e 1,5 MB por história) e passou dos 5000 arquivos e 300 MB
 * de antes. Seguem barrando acervo de mídia: o clone tem 2 min (`git`, modulos-repos.ts), a lista de arquivos é lida de
 * uma vez no processo principal e cada commit em uso guarda a sua cópia em disco.
 */
export const MODULO_MAX_ARQUIVOS = 20000;
export const MODULO_MAX_BYTES = 500 * 1024 * 1024;

/**
 * A pasta da cópia de um repositório num commit, dentro de <userData>/modulos-fonte/repos: "dono-nome-<commit>". O
 * commit no nome faz a cópia valer para sempre (nada a atualizar nela) e deixa duas máquinas em commits diferentes
 * conviverem no mesmo Mac.
 */
export function pastaDoRepo(url: string, commit: string): string {
  if (!origemValida(url) || !COMMIT_RE.test(commit)) throw new Error("repositório inválido");
  const nome = rotuloDaOrigem(url).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(pastaLocal(url) === null ? 0 : -60).slice(0, 80).replace(/^[-.]+/, "") || "repo";
  return `${nome}-${commit}`;
}

/** Git, só com argumentos (nunca shell): o commit inteiro, a data dele, e buscar/ir a um commit fixado. */
export const headArgs = (pasta: string): string[] => ["-C", pasta, "rev-parse", "HEAD"];
export const dataArgs = (pasta: string): string[] => ["-C", pasta, "log", "-1", "--format=%cI"];
export function buscarCommitArgs(pasta: string, commit: string): string[] {
  if (!COMMIT_RE.test(commit)) throw new Error("commit inválido");
  return ["-C", pasta, "fetch", "--quiet", "--depth", "1", "--no-tags", "origin", commit];
}
export const irAoCommitArgs = (pasta: string): string[] => ["-C", pasta, "checkout", "--quiet", "--detach", "FETCH_HEAD"];

/** O modulos.json do repositório de um módulo: válido (`parseManifesto`) e com exatamente um módulo, sem `repo`. */
export function moduloDoRepo(raw: unknown): { produto: string; modulo: Modulo; mbp: number } {
  const m = parseManifesto(raw);
  if (m.repos.length > 0) throw new Error("o modulos.json deste repositório aponta para outros repositórios: ele é um agregador, não um módulo");
  if (m.modulos.length !== 1) throw new Error(`o modulos.json deste repositório tem ${m.modulos.length} módulos; o repositório de um módulo traz um só`);
  return { produto: m.produto, modulo: m.modulos[0]!, mbp: m.mbp };
}

/**
 * Um arquivo da cópia (o I/O percorre a pasta, sem a .git, sem entrar nos atalhos): o caminho relativo, o tamanho, se é
 * atalho (symlink) e, se for, o alvo como está gravado nele (`readlink`; no git, o conteúdo do blob de modo 120000).
 */
export interface ArquivoDoRepo { caminho: string; bytes: number; link: boolean; alvo?: string }

/**
 * Arquivos que a cópia de um repositório pode ter, no download: os mesmos de um módulo (o número do download não mudou;
 * foi o da prévia que subiu até ele). Vale em todo caminho que baixa (a prévia, a entrada `repo` de um agregador, a
 * cópia refeita), e a prévia, que lê até MODULO_MAX_ARQUIVOS, nunca recebe a lista cortada: o total que ela diz é o
 * de verdade.
 */
export const COPIA_MAX_ARQUIVOS = MODULO_MAX_ARQUIVOS;
/**
 * A cópia recém-baixada pode valer? `lista` é o `arquivosDaCopia(dir, limite)`, que para em `limite`+1: passou disso, a
 * lista está cortada e os atalhos depois do corte não foram vistos, então a cópia é recusada (nunca vale sem conferir
 * todos os atalhos). Senão, `conferirAtalhos` com a lista completa. Devolve a frase da recusa, ou null.
 */
export function conferirCopia(lista: readonly ArquivoDoRepo[], limite = COPIA_MAX_ARQUIVOS): string | null {
  if (lista.length > limite) return `o repositório tem mais de ${limite} arquivos; um módulo leva no máximo ${MODULO_MAX_ARQUIVOS}`;
  return conferirAtalhos(lista, true);
}
/** Absoluto em qualquer sistema: /x, \\x, C:x. */
const absoluto = (alvo: string): boolean => /^[/\\]/.test(alvo) || /^[A-Za-z]:/.test(alvo);
/** Saltos de atalho em atalho antes de desistir (o mesmo limite do realpath do Linux): passou disso, é círculo. */
const MAX_SALTOS = 40;

/**
 * Os atalhos (symlinks) de um repositório cabem num módulo? Só os internos: relativos e que, resolvidos a partir da
 * pasta do próprio atalho (passando pelos outros atalhos do caminho, como o sistema faz), continuam dentro da raiz do
 * repositório, fora da .git. Atalhos assim são comuns (`modelo/lib -> ../lib`) e inofensivos. Recusa o absoluto, o que
 * escapa da raiz (direto ou por outro atalho), os em círculo (um atalho para a pasta que o contém faria a cópia por
 * SSH, que segue atalhos, não terminar) e, com a lista `completa`, o quebrado (alvo que o repositório não tem). A pasta
 * vai inteira para a máquina: um atalho para fora levaria junto o que estiver lá (~/.ssh, por exemplo).
 * Devolve a frase da recusa, ou null.
 */
export function conferirAtalhos(arquivos: readonly ArquivoDoRepo[], completa = true): string | null {
  const alvos = new Map<string, string>();
  for (const a of arquivos) if (a.link) alvos.set(a.caminho, a.alvo ?? "");
  if (alvos.size === 0) return null;
  const arquivosComuns = new Set(arquivos.filter((a) => !a.link).map((a) => a.caminho));
  const pastas = new Set<string>();
  for (const c of arquivosComuns) { const p = c.split("/"); for (let k = 1; k < p.length; k++) pastas.add(p.slice(0, k).join("/")); }
  type Fim = { partes: string[] } | { erro: "escapa" | "circulo" };
  let saltos = 0;
  // O caminho `alvo` lido a partir de `base` (partes já resolvidas), componente a componente: um componente que é
  // atalho é trocado pelo destino dele (que por sua vez é resolvido a partir da pasta dele).
  const resolver = (base: string[], alvo: string): Fim => {
    const partes = [...base];
    for (const comp of alvo.split("/")) {
      if (comp === "" || comp === ".") continue;
      if (comp === "..") { if (partes.length === 0) return { erro: "escapa" }; partes.pop(); continue; }
      partes.push(comp);
      const chave = partes.join("/");
      const destino = alvos.get(chave);
      if (destino !== undefined) {
        if (++saltos > MAX_SALTOS) return { erro: "circulo" };
        if (absoluto(destino)) return { erro: "escapa" };
        const r = resolver(partes.slice(0, -1), destino);
        if ("erro" in r) return r;
        partes.splice(0, partes.length, ...r.partes);
      }
    }
    return { partes };
  };
  for (const [caminho, alvo] of alvos) {
    const nome = caminho.slice(0, 200);
    if (alvo === "") return `o atalho ${nome} não tem alvo; um módulo importado só aceita atalhos para dentro do próprio repositório`;
    if (absoluto(alvo)) return `o atalho ${nome} aponta para ${alvo.slice(0, 200)}, um caminho absoluto; um módulo importado só aceita atalhos relativos, para dentro do próprio repositório`;
    saltos = 0;
    const pasta = caminho.split("/").slice(0, -1);
    const r = resolver(pasta, alvo);
    if ("erro" in r) {
      if (r.erro === "circulo") return `o atalho ${nome} entra num círculo de atalhos; um módulo importado só aceita atalhos que terminam num arquivo ou pasta do repositório`;
      return `o atalho ${nome} (-> ${alvo.slice(0, 200)}) sai da pasta do repositório; um módulo importado só aceita atalhos para dentro dele`;
    }
    const fim = r.partes.join("/");
    if (r.partes[0] === ".git") return `o atalho ${nome} aponta para dentro da .git; um módulo importado só aceita atalhos para os arquivos do repositório`;
    // Um atalho para a pasta que o contém (ou para a raiz) é um círculo: quem percorre a pasta seguindo atalhos não sai dele.
    if (fim === "" || pasta.join("/") === fim || pasta.join("/").startsWith(`${fim}/`)) return `o atalho ${nome} aponta para uma pasta que o contém (um círculo); um módulo importado só aceita atalhos para outros arquivos ou pastas do repositório`;
    if (completa && !arquivosComuns.has(fim) && !pastas.has(fim)) return `o atalho ${nome} está quebrado: ${alvo.slice(0, 200)} não existe no repositório`;
  }
  return null;
}

/**
 * A prévia a partir do que a cópia trouxe: o modulos.json (texto; null = não tem), o commit e os arquivos. Recusa o
 * que não é módulo, mais de um módulo, o que passa dos limites e atalhos (symlinks) que não sejam internos
 * (`conferirAtalhos`: a pasta vai inteira para a máquina).
 * `atual`, `substitui` e `recusa` saem vazios: quem sabe o que a máquina tem é o `conflito`.
 */
export function montarPrevia(i: { url: string; commit: string; data: string | null; manifesto: string | null; arquivos: readonly ArquivoDoRepo[] }): ModuloPreviaResultado {
  if (!origemValida(i.url) || !COMMIT_RE.test(i.commit)) return { ok: false, erro: "não consegui ler o repositório neste computador" };
  if (i.manifesto === null) return { ok: false, erro: "esse repositório não tem um modulos.json na raiz: não é um módulo do meu-bot" };
  let raw: unknown;
  try { raw = JSON.parse(i.manifesto); } catch (e) { return { ok: false, erro: `o modulos.json desse repositório não é um JSON válido (${e instanceof Error ? e.message : String(e)})` }; }
  let lido: ReturnType<typeof moduloDoRepo>;
  try { lido = moduloDoRepo(raw); } catch (e) { return { ok: false, erro: e instanceof Error ? e.message : String(e) }; }
  const total = i.arquivos.length;
  const bytes = i.arquivos.reduce((s, a) => s + a.bytes, 0);
  if (total > MODULO_MAX_ARQUIVOS) return { ok: false, erro: `o repositório tem ${total} arquivos; o limite de um módulo é ${MODULO_MAX_ARQUIVOS}` };
  // Arredonda para cima: quem passou por pouco lê "501 MB; o limite é 500 MB", nunca o mesmo número dos dois lados.
  if (bytes > MODULO_MAX_BYTES) return { ok: false, erro: `o repositório tem ${Math.ceil(bytes / 1024 / 1024)} MB; o limite de um módulo é ${MODULO_MAX_BYTES / 1024 / 1024} MB` };
  const atalhos = conferirAtalhos(i.arquivos);
  if (atalhos !== null) return { ok: false, erro: atalhos };
  const pasta = `${lido.modulo.pasta}/`;
  if (!i.arquivos.some((a) => a.caminho === `${pasta}${lido.modulo.instalar}`)) return { ok: false, erro: `o repositório não traz ${pasta}${lido.modulo.instalar}, o instalador do módulo` };
  const arquivos = i.arquivos.map((a) => a.caminho).sort().slice(0, 200).map((c) => c.slice(0, 200));
  const previa: ModuloPrevia = { url: i.url, repositorio: rotuloDaOrigem(i.url), commit: i.commit, data: i.data, produto: lido.produto, mbp: lido.mbp, modulo: { ...lido.modulo, repo: { url: i.url, commit: i.commit } }, arquivos, total, bytes, atual: null, substitui: null, recusa: null };
  return { ok: true, previa };
}

/** Um módulo que a máquina já conhece (de um produto ou importado), para as recusas da prévia. */
export interface ModuloConhecido { id: string; rotulo: string; porta: number | null; origem: ModuloOrigem | null }

/**
 * O módulo da prévia cabe nesta máquina? Módulo é código aberto: qualquer pessoa pode fazer um fork, mudar e instalar
 * o fork pelo link, de qualquer dono ou servidor git (não há lista de donos). Então o mesmo id não é recusa:
 * - do MESMO repositório é atualização (`atual` = o commit de agora);
 * - de outro repositório, ou de um produto, é substituição (`substitui`): a tela pede confirmação, e o Instalar roda o
 *   desinstalar.sh do antigo, mantém os dados e liga o novo no lugar.
 * Só a porta da página de OUTRO módulo é recusa (o serviço de um derrubaria o do outro).
 */
export function conflito(previa: Pick<ModuloPrevia, "url" | "modulo">, conhecidos: readonly ModuloConhecido[]): Pick<ModuloPrevia, "atual" | "substitui" | "recusa"> {
  const mesmo = (a: string, b: string): boolean => a.replace(/\.git$/i, "").toLowerCase() === b.replace(/\.git$/i, "").toLowerCase();
  const m = previa.modulo;
  let atual: string | null = null;
  let substitui: ModuloPrevia["substitui"] = null;
  const igual = conhecidos.find((c) => c.id === m.id);
  if (igual !== undefined) {
    if (igual.origem !== null && mesmo(igual.origem.url, previa.url)) atual = igual.origem.commit;
    else substitui = { id: igual.id, rotulo: igual.rotulo, repositorio: igual.origem?.repositorio ?? null };
  }
  const porta = m.pagina?.porta ?? null;
  const dono = porta === null ? undefined : conhecidos.find((c) => c.id !== m.id && c.porta === porta);
  // Sem ficha neste computador, o nome que se tem do módulo é o id: não se repete entre parênteses.
  if (dono !== undefined) return { atual, substitui, recusa: `a porta ${porta} já é do módulo ${dono.rotulo}${dono.rotulo === dono.id ? "" : ` (${dono.id})`}; os dois não podem ficar na mesma máquina. Troque a porta da página no modulos.json do módulo` };
  return { atual, substitui, recusa: null };
}

/**
 * O que a prévia de importar conta como já na máquina: as fichas da listagem e, dos importados que este computador não
 * conseguiu mostrar, a porta que se conhece de cada um (a do módulo de produto com o mesmo id, `naoMostrados[].porta`):
 * a ficha do produto saiu da lista, mas a porta segue ocupada na máquina. O sem ficha com o id do módulo da prévia
 * fica de fora: sem a cópia dele não há como dizer "atualiza" ou "substitui", nem rodar o desinstalar.sh dele
 * (docs/guia/modulos.md, "O que ainda não avisa").
 */
export function conhecidosNaListagem(listas: readonly Pick<ModulosLista, "modulos" | "naoMostrados">[], idDaPrevia: string): ModuloConhecido[] {
  const fichas = listas.flatMap((l) => l.modulos.map((m) => ({ id: m.id, rotulo: m.rotulo, porta: m.pagina?.porta ?? null, origem: m.origem })));
  const semFicha = listas.flatMap((l) => l.naoMostrados ?? []).filter((x) => x.porta !== undefined && x.id !== idDaPrevia).map((x) => ({ id: x.id, rotulo: x.id, porta: x.porta ?? null, origem: null }));
  return [...fichas, ...semFicha];
}

/**
 * A ordem de ligar um módulo e o que ele requer (o requerido primeiro, sem repetir). `achar` devolve o módulo pelo id
 * (null = a máquina não o conhece). Ciclo ou requerido desconhecido é erro com a frase para a pessoa.
 */
export function ordemDeLigar(id: string, achar: (id: string) => Pick<Modulo, "id" | "rotulo" | "requer"> | null): { ordem: string[] } | { erro: string } {
  const ordem: string[] = [];
  const visitando: string[] = [];
  const visitar = (x: string, quem: string | null): string | null => {
    if (ordem.includes(x)) return null;
    if (visitando.includes(x)) return `os módulos se requerem em círculo (${[...visitando.slice(visitando.indexOf(x)), x].join(" → ")})`;
    const m = achar(x);
    if (m === null) return quem === null ? `módulo desconhecido: ${x}` : `${quem} precisa do módulo ${x}, que esta máquina não tem: importe-o (ou o produto dele) antes`;
    visitando.push(x);
    for (const r of m.requer) { const e = visitar(r, m.rotulo); if (e !== null) return e; }
    visitando.pop();
    ordem.push(x);
    return null;
  };
  const e = visitar(id, null);
  return e === null ? { ordem } : { erro: e };
}

/**
 * Os canais de um módulo (ligar, desligar, chaves, opções, testar, página, remover) valem num app com produto de
 * módulos (como sempre) ou, em qualquer app, para um módulo importado pelo link nesta máquina. Nada além disso.
 */
export const moduloUsavel = (appTemModulos: boolean, importadoAqui: boolean): boolean => appTemModulos || importadoAqui;

const shq = (s: string): string => `'${s.replace(/'/g, "'\\''")}'`;
/** Grava ~/.local/share/meu-bot/modulos/<id>/origem.json (url, commit, em, origem "link"). ERA=1: já havia (atualização). */
export function origemSh(id: string, o: { url: string; commit: string; em: string }): string {
  if (!ID_RE.test(id) || !origemValida(o.url) || !COMMIT_RE.test(o.commit) || !/^[0-9TZ:.+-]{10,40}$/.test(o.em)) throw new Error("pedido de instalação inválido");
  const json = JSON.stringify({ url: o.url, commit: o.commit, em: o.em, origem: "link" });
  return `d="${MODULOS_DIR}/${id}"; mkdir -p "$d" || exit 1
[ -f "$d/origem.json" ] && echo "ERA=1"
printf '%s\\n' ${shq(json)} > "$d/origem.json.tmp" && mv "$d/origem.json.tmp" "$d/origem.json" && echo "ORIGEM=ok"`;
}
/** Os módulos importados na máquina: uma linha `origem\t<id>\t<json>` por origem.json. */
export function origensSh(): string {
  return `for f in "${MODULOS_DIR}"/*/origem.json; do
  [ -f "$f" ] || continue
  printf 'origem\\t%s\\t%s\\n' "$(basename "$(dirname "$f")")" "$(head -c 2000 "$f" | tr -d '\\n\\t')"
done`;
}
/**
 * Os importados que estão na máquina (`naMaquina`: os ids dos origem.json dela) e que a listagem não mostra
 * (`mostrados`: a cópia do repositório não está neste computador, ou o manifesto dela não se lê), cada um com o que a
 * máquina disse dele (`estado`; sem linha de estado, desligado). `doProduto`: os módulos dos produtos deste app; o
 * que tem o id de um não mostrado e página própria empresta a porta dele (sem ficha, é a única que se conhece).
 */
export function importadosNaoMostrados(naMaquina: readonly string[], mostrados: readonly string[], estado: Readonly<Record<string, Pick<ModuloEstado, "ligado">>>, doProduto: readonly Pick<Modulo, "id" | "pagina">[] = []): ModuloNaoMostrado[] {
  const vistos = new Set(mostrados);
  return [...new Set(naMaquina)].filter((id) => !vistos.has(id)).sort().map((id) => {
    const porta = doProduto.find((p) => p.id === id)?.pagina?.porta;
    return { id, ligado: estado[id]?.ligado === true, ...(porta === undefined ? {} : { porta }) };
  });
}
export function parseOrigens(out: string): Map<string, ModuloOrigem> {
  const r = new Map<string, ModuloOrigem>();
  for (const l of out.split("\n")) {
    if (!l.startsWith("origem\t")) continue;
    const [, id = "", json = ""] = l.split("\t");
    if (!ID_RE.test(id)) continue;
    let o: Record<string, unknown> | null = null;
    try { const v: unknown = JSON.parse(json); o = v !== null && typeof v === "object" ? (v as Record<string, unknown>) : null; } catch { /* origem.json estragado: fica de fora */ }
    if (o === null || !origemValida(o.url) || typeof o.commit !== "string" || !COMMIT_RE.test(o.commit)) continue;
    r.set(id, { url: o.url, repositorio: rotuloDaOrigem(o.url), commit: o.commit, em: typeof o.em === "string" ? o.em : null });
  }
  return r;
}
/**
 * Tira o registro do módulo importado (depois do desinstalar.sh): o origem.json e a marca de ligado. Opções, token,
 * credenciais e os dados do produto (~/.local/share/<produto>) ficam: reimportar volta com tudo.
 */
export function removerOrigemSh(id: string): string {
  if (!ID_RE.test(id)) throw new Error("módulo inválido");
  return `d="${MODULOS_DIR}/${id}"; [ -f "$d/origem.json" ] || { echo "ERRO=ausente"; exit 0; }
rm -f "$d/origem.json" "$d/ligado" && echo "OK=1"`;
}
