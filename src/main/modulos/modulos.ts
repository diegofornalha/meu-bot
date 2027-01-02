/**
 * Módulos de produto, lado do app (I/O): os produtos de módulos de uma máquina são o fixo do app (caps.modulos) e os
 * add-ons com módulos liberados na licença dela (`produtosDeModulos`). Baixa com git o repositório de cada um para
 * <userData>/modulos-fonte/<produto> (src/main/modulos/modulos-fonte-core.ts), lê o modulos.json dele e liga, desliga e
 * configura cada módulo na máquina da janela: por SSH, ou neste Mac (LOCAL_HOST) com o mesmo contrato, em `bash` aqui
 * (runSsh e enviarModulo já sabem rodar no host local). O app não leva módulo nenhum dentro; quem não tem acesso ao repositório só vê "sem acesso aos
 * módulos". O núcleo puro é o modulos-core.ts (manifesto, scripts) e o modulos-fonte-core.ts (URL, git, estados); o
 * contrato na máquina, backend-colima/modulos.js.
 */
import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import type { EstadoFonte, FonteModulos, LicenseView, Modulo, ModuloEstado, ModuloGateway, ModuloOrigem, ModuloPaginaAberta, ModuloPlanilhaResultado, ModuloRepoRef, ModuloResultado, ModuloTeste, ModuloVista, ModulosLista } from "../../shared/ipc";
import { caps } from "../app/variant";
import { getModulosRepo } from "../app/settings";
import { lerLicenca } from "../licenca/licenca-maquina";
import { acessoAddon, acessoModulos } from "../licenca/licenca";
import { log } from "../maquina/backend";
import { enviarModulo } from "../maquina/hostProbe";
import { runSsh } from "../whatsapp/whatsapp";
import { WA_MOTOR_SH } from "../whatsapp/whatsapp-capacidades";
import { lerValoresPlanilha } from "../google/planilha";
import { idDaPlanilha } from "../google/planilha-core";
import { fraseSemRespostaDoModulo, garantirPaginaNoAr, lerRespostaPlanilha, origemForward, paginaStatusSh, parsePaginaStatus, particaoModulo, tokenSh, urlPagina } from "./modulos-pagina-core";
import { ensureForwardExtra } from "../maquina/tunnel";
import { type AvisoModulo, RESPOSTA_MAX, lerAvisos } from "./modulos-avisos-core";
import { LOCAL_HOST } from "../maquina/localBackend";
import { umaPorVez } from "../maquina/uma-por-vez";
import { MODULOS_DIR, ambienteSh, credenciaisSh, desatualizado, estadoSh, indisponivelAqui, lerTeste, ligadosNoEstado, mesclarOpcoes, opcoesSh, parseEstado, parseManifesto } from "./modulos-core";
import { apagarPasta, trocarPasta } from "./pasta-teimosa";
import { type SaidaGit, appTemModulos, cloneArgs, commitArgs, estadoDepois, lerResultado, montarFonte, parseFonteGravada, produtosDeModulos, pullArgs, repoEfetivo, repoPadrao, rotuloRepo } from "./modulos-fonte-core";
import { importadosNaoMostrados, ordemDeLigar, origensSh, parseOrigens, pastaLocal } from "./modulos-importar-core";
import { copiaExiste, fraseRepo, garantirRepo, git, moduloDaCopia, pastaRepo, ultimaLinha } from "./modulos-repos";

/** Onde o app guarda os repositórios de módulos baixados: uma pasta por produto e, ao lado, o <produto>.json da origem. */
const raizFonte = (): string => path.join(app.getPath("userData"), "modulos-fonte");
/** Pasta da cópia baixada do repositório de um produto de módulos. */
const pastaDe = (produto: string): string => path.join(raizFonte(), produto);
const arquivoDaFonte = (nome: string): string => path.join(raizFonte(), `${nome}.json`);
const lerGravada = (nome: string) => { try { return parseFonteGravada(fs.readFileSync(arquivoDaFonte(nome), "utf8")); } catch { return null; } };
/** A URL de Configurações (modulosRepo) só vale para o produto fixo do app; os add-ons da licença usam a padrão. */
const urlDe = (produto: string): string => (produto === caps().modulos ? repoEfetivo(getModulosRepo(), produto) : repoPadrao(produto));

/** Os módulos do produto dispensam a licença (a trava é o acesso git ao repositório privado: `Addon.semLicenca`)? */
const semLicenca = (produto: string): boolean => caps().addons.some((a) => a.nome === produto && a.semLicenca);
/** O produto está liberado nesta máquina: sem licença por desenho, ou o add-on na licença em dia (em Este Mac, a da conta). */
export const produtoLiberado = (lic: LicenseView | null, host: string, produto: string): boolean => semLicenca(produto) || acessoModulos(lic, host, produto) === "ok";

/** O app pode ter módulos em alguma máquina (produto fixo ou add-on com módulos no catálogo)? */
export const temModulos = (): boolean => appTemModulos(caps().modulos, caps().addons);
/**
 * Os produtos de módulos desta máquina: o fixo do app e os add-ons com módulos liberados na licença dela.
 * `todos`: também os add-ons com módulos fora da licença (para desligar e testar o que já estava ligado).
 */
const produtosDe = (host: string, lic: LicenseView | null, todos = false): string[] =>
  produtosDeModulos(caps().modulos, caps().addons, (n) => todos || acessoAddon(lic, host, n) === "ok");

/** Resultado da última tentativa de baixar cada produto, nesta sessão do app ("nunca" até a primeira). */
const ultimos = new Map<string, { estado: EstadoFonte; detalhe: string }>();
/** A fonte de um produto como está agora, sem rodar o git: repositório, commit e data da cópia, e a última tentativa. */
function fonteAtual(produto: string): FonteModulos {
  const u = ultimos.get(produto) ?? { estado: "nunca", detalhe: "" };
  return montarFonte({ url: urlDe(produto), gravada: lerGravada(produto), temManifesto: fs.existsSync(path.join(pastaDe(produto), "modulos.json")), estado: u.estado, detalhe: u.detalhe, agora: Date.now() });
}

async function baixar(produto: string): Promise<FonteModulos> {
  const pasta = pastaDe(produto);
  const url = urlDe(produto);
  const antes = fonteAtual(produto);
  // Cópia desta mesma URL: só avança. Se o pull falhar por outro motivo que não rede nem acesso (história reescrita,
  // pasta mexida à mão), ou se ainda não há cópia (ou é de outra URL), clona de novo numa pasta ao lado e troca no fim:
  // um clone que falha no meio nunca deixa a cópia boa pela metade.
  let saida: SaidaGit = antes.baixados && fs.existsSync(path.join(pasta, ".git")) ? await git(pullArgs(pasta)) : { code: 1, stdout: "", stderr: "" };
  // O que este computador recusou (apagar ou renomear a pasta). Fica fora da leitura do git: "Permission denied" do
  // disco não é falta de acesso ao repositório.
  let falhaLocal: string | null = null;
  if (lerResultado(saida) === "erro") {
    const nova = `${pasta}.baixando`;
    fs.mkdirSync(raizFonte(), { recursive: true, mode: 0o700 });
    // Apagar e renomear com teimosia (pasta-teimosa.ts): no Windows o clone tem arquivos somente leitura e o antivírus
    // segura a pasta por instantes; sem isso uma sobra da `.baixando` travava todas as tentativas seguintes.
    const recusa = (oQue: string, e: unknown): string => `este computador não deixou ${oQue} a pasta dos módulos (${(e instanceof Error ? e.message : String(e)).slice(0, 160)}). Feche e abra o app; se repetir, avise o suporte`;
    try { await apagarPasta(nova); } catch (e) { falhaLocal = recusa("limpar", e); }
    if (falhaLocal === null) saida = await git(cloneArgs(url, nova));
    if (falhaLocal === null && lerResultado(saida) === "ok") {
      let manifestoOk = false;
      try { lerManifesto(nova, produto); manifestoOk = true; }
      catch (e) { saida = { code: 1, stdout: "", stderr: `o repositório não tem um modulos.json válido (${e instanceof Error ? e.message : String(e)})` }; }
      if (manifestoOk) {
        // A cópia que estava só é apagada depois de a nova entrar; se a troca falhar, ela volta ao lugar.
        try { await trocarPasta(nova, pasta); } catch (e) { falhaLocal = recusa("trocar", e); }
      }
    }
    // A sobra não esconde o resultado: se não der para apagar agora, a próxima tentativa apaga antes de clonar.
    await apagarPasta(nova).catch(() => undefined);
  }
  const resultado = falhaLocal !== null ? "erro" : lerResultado(saida);
  let commit: string | null = null;
  if (resultado === "ok") {
    const c = await git(commitArgs(pasta));
    commit = c.code === 0 && /^[0-9a-f]{4,40}$/.test(c.stdout.trim()) ? c.stdout.trim() : null;
    fs.writeFileSync(arquivoDaFonte(produto), `${JSON.stringify({ url, commit, em: new Date().toISOString() })}\n`, { mode: 0o600 });
    // Entradas `repo` do agregador: cada repositório baixado no commit dele (sem commit fixo, o último a cada atualização).
    await resolverRepos(produto, true);
  }
  ultimos.set(produto, { estado: estadoDepois(resultado, antes.commit, commit), detalhe: falhaLocal ?? (resultado === "erro" ? ultimaLinha(saida.stderr) : "") });
  return fonteAtual(produto);
}

const emCurso = new Map<string, Promise<FonteModulos>>();
/**
 * Baixa o repositório de módulos de um produto (primeira vez: `git clone`) ou o atualiza (`git pull --ff-only`). Uma
 * tentativa por produto por vez: a página e o seletor que pedirem juntos esperam a mesma. Nunca lança por falta de
 * acesso, rede ou git: devolve o estado, e a página mostra a frase.
 */
function atualizarFonte(produto: string): Promise<FonteModulos> {
  let p = emCurso.get(produto);
  if (p === undefined) {
    p = baixar(produto).catch((e: unknown) => { ultimos.set(produto, { estado: "erro", detalhe: e instanceof Error ? e.message : String(e) }); return fonteAtual(produto); }).finally(() => { emCurso.delete(produto); });
    emCurso.set(produto, p);
  }
  return p;
}

/** Lê e valida o modulos.json de uma pasta; o `produto` dele tem de ser o do repositório (é ele que a licença confere). */
function lerManifesto(dir: string, produto: string): { produto: string; modulos: Modulo[]; repos: ModuloRepoRef[] } {
  let raw: unknown;
  try { raw = JSON.parse(fs.readFileSync(path.join(dir, "modulos.json"), "utf8")); }
  catch (e) { throw new Error(`não li o modulos.json (${e instanceof Error ? e.message : String(e)})`); }
  const m = parseManifesto(raw);
  if (m.produto !== produto) throw new Error(`o modulos.json diz produto ${m.produto}, mas o repositório é do ${produto}`);
  return m;
}
/**
 * Entradas `repo` de um agregador já resolvidas: <produto>.repos.json, a URL → o commit baixado. Sem `commit` no
 * manifesto, vale o último do repositório, conferido a cada atualização do produto (`novos`).
 */
const arquivoRepos = (produto: string): string => path.join(raizFonte(), `${produto}.repos.json`);
function lerResolvidos(produto: string): Record<string, string> {
  try { const j = JSON.parse(fs.readFileSync(arquivoRepos(produto), "utf8")) as unknown; return j !== null && typeof j === "object" ? (j as Record<string, string>) : {}; } catch { return {}; }
}
/** O commit de uma entrada `repo`: o fixado no manifesto, ou o último resolvido; null = ainda não baixado. */
const commitDaRef = (produto: string, r: ModuloRepoRef): string | null => r.commit ?? lerResolvidos(produto)[r.url] ?? null;
/** Falhas da última resolução, por produto (viram avisos na lista). */
const falhasRepos = new Map<string, string[]>();
/** Baixa as entradas `repo` do produto que faltam (`novos`: também confere o último commit das que não fixam um). */
async function resolverRepos(produto: string, novos = false): Promise<void> {
  let refs: ModuloRepoRef[];
  try { refs = lerManifesto(pastaDe(produto), produto).repos; } catch { return; }
  const resolvidos = lerResolvidos(produto);
  const falhas: string[] = [];
  await Promise.all(refs.map(async (r) => {
    const c = commitDaRef(produto, r);
    if (c !== null && copiaExiste(r.url, c) && !(novos && r.commit === null)) return;
    const b = await garantirRepo(r.url, r.commit);
    if (b.ok) resolvidos[r.url] = b.commit; else falhas.push(`não baixei o módulo de ${rotuloRepo(r.url)}: ${fraseRepo(b)}`);
  }));
  falhasRepos.set(produto, falhas);
  fs.writeFileSync(arquivoRepos(produto), `${JSON.stringify(resolvidos)}\n`, { mode: 0o600 });
}
/** Os módulos baixados de um produto, relidos a cada chamada (um pull pode ter trocado o arquivo); null = não aparecem. */
function modulosDe(produto: string, avisos: string[] = []): Modulo[] | null {
  if (!fonteAtual(produto).visiveis) return null;
  const man = lerManifesto(pastaDe(produto), produto);
  const out = [...man.modulos];
  for (const r of man.repos) {
    const c = commitDaRef(produto, r);
    if (c === null || !copiaExiste(r.url, c)) { avisos.push(`o módulo de ${rotuloRepo(r.url)} ainda não foi baixado; toque em Atualizar módulos`); continue; }
    try {
      const { modulo } = moduloDaCopia(r.url, c);
      if (r.id !== null && modulo.id !== r.id) avisos.push(`${rotuloRepo(r.url)} traz o módulo ${modulo.id}, mas o modulos.json do produto diz ${r.id}`);
      else if (out.some((x) => x.id === modulo.id)) avisos.push(`${rotuloRepo(r.url)}: id repetido (${modulo.id})`);
      else out.push(modulo);
    } catch (e) { avisos.push(`${rotuloRepo(r.url)}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  avisos.push(...(falhasRepos.get(produto) ?? []));
  return out;
}

/** A lista "Meus módulos" (importados pelo link) usa esta chave no lugar do nome de um produto (que é sempre meu-bot-…). */
export const IMPORTADOS = "importados";
/** Os módulos importados de cada máquina (os origem.json dela), pela leitura mais nova que este app guardou. */
const importados = new Map<string, Map<string, ModuloOrigem>>();
/**
 * A ordem das leituras dos origem.json. Cada uma pega o número dela antes de ir à máquina (`novaLeitura`) e só fica
 * guardada se nenhuma pedida depois já ficou (`guardarImportados`); esquecer também avança o número, e a leitura que
 * estava a caminho não volta a valer. A listagem espera o git das cópias que faltam (minutos, sem rede) entre ler a
 * máquina e guardar: sem a ordem, ela punha a leitura velha dela por cima da que uma ação acabara de fazer, e a ação
 * seguia pelo módulo de produto por cima do fork que outro computador importou nesse meio-tempo.
 */
let leituras = 0;
const guardada = new Map<string, number>();
const novaLeitura = (): number => ++leituras;
function guardarImportados(host: string, n: number, origens: Map<string, ModuloOrigem>): void {
  if ((guardada.get(host) ?? 0) > n) return;
  guardada.set(host, n);
  importados.set(host, origens);
}
/**
 * Por que a cópia de um importado não veio para este computador, como a listagem e as ações dizem. A pasta que não
 * existe aqui (é de outro computador, ou saiu deste) e a que existe sem ser repositório git (outra pasta no mesmo
 * caminho) não são repositório privado: o git responde "sem acesso" às duas, e a frase dele mandaria a pessoa mudar a
 * visibilidade de um repositório no GitHub.
 */
const naoBaixei = (id: string, o: ModuloOrigem, b: Parameters<typeof fraseRepo>[0]): string => {
  const pasta = pastaLocal(o.url);
  const daPasta = pasta === null ? null
    : !fs.existsSync(pasta) ? "a pasta não existe neste computador (é de outro computador, ou foi apagada ou movida daqui)"
    : !fs.existsSync(path.join(pasta, ".git")) ? "a pasta que existe neste computador não é um repositório git (a importada é de outro computador, ou o .git saiu dela)"
    : null;
  return `não baixei ${id} (${o.repositorio}): ${daPasta ?? fraseRepo(b)}`;
};
/** Os origem.json da máquina, lidos agora, num comando; sem resposta, lança com o motivo. */
async function lerOrigens(host: string): Promise<Map<string, ModuloOrigem>> {
  const r = await runSsh(host, `${origensSh()}\necho FIM=1\n`, 30_000);
  if (!r.stdout.includes("FIM=1")) throw new Error(`não consegui ler os módulos importados na máquina: ${r.stderr.trim().split("\n").pop() || "ssh falhou"}`);
  return parseOrigens(r.stdout);
}
/**
 * Lê os origem.json da máquina e baixa as cópias que faltam neste computador (a máquina pode ter sido importada de
 * outro Mac). `lida`: a listagem já os leu, no comando dela (a saída, e o número que essa leitura pegou antes de ir).
 */
async function lerImportados(host: string, lida?: { out: string; n: number }): Promise<{ origens: Map<string, ModuloOrigem>; avisos: string[] }> {
  const n = lida?.n ?? novaLeitura();
  const origens = lida === undefined ? await lerOrigens(host) : parseOrigens(lida.out);
  const avisos: string[] = [];
  await Promise.all([...origens].map(async ([id, o]) => {
    if (copiaExiste(o.url, o.commit)) return;
    const b = await garantirRepo(o.url, o.commit);
    if (!b.ok) avisos.push(naoBaixei(id, o, b));
  }));
  guardarImportados(host, n, origens);
  return { origens, avisos };
}
/**
 * O módulo importado na máquina (da cópia no commit fixado), por uma leitura dos origem.json dela; null = não é
 * importado ou a cópia não está aqui. Quem chama diz qual leitura: a listagem, a dela; a ação, a que tem em mãos.
 */
function importadoDe(origens: ReadonlyMap<string, ModuloOrigem> | undefined, id: string): { produto: string; m: Modulo; pasta: string; origem: ModuloOrigem } | null {
  const o = origens?.get(id);
  if (o === undefined || !copiaExiste(o.url, o.commit)) return null;
  const { produto, modulo } = moduloDaCopia(o.url, o.commit);
  if (modulo.id !== id) return null;
  return { produto, m: modulo, pasta: path.join(pastaRepo(o.url, o.commit), modulo.pasta), origem: o };
}
/** A origem do módulo importado (lida da máquina se esta sessão ainda não leu, ou se mandaram esquecer). */
export async function origemImportada(host: string, id: string): Promise<ModuloOrigem | null> {
  const origens = importados.get(host) ?? (await lerImportados(host)).origens;
  return origens.get(id) ?? null;
}
/**
 * Esquece a leitura da máquina (depois de importar ou remover): a próxima ação relê os origem.json, e a leitura que
 * estava a caminho (uma listagem ainda esperando o git) não fica guardada no lugar.
 */
export const esquecerImportados = (host: string): void => { importados.delete(host); guardada.set(host, novaLeitura()); };

/**
 * Acha o módulo pelo id entre os produtos da máquina, na ordem da página (um id repetido num produto seguinte é
 * ignorado, como na lista: o estado na máquina é por id). O importado pelo link vem antes de todos: um fork com o id
 * de um módulo de produto toma o lugar dele, também quando este computador não consegue mostrá-lo (a cópia do
 * repositório não está aqui): a ação falha com o motivo, em vez de rodar os roteiros do produto por cima do fork que
 * está na máquina. Vale pelos origem.json da leitura que a ação tem em mãos (`origens`): a que roda roteiro ou grava
 * na máquina os lê de novo antes de chegar aqui (`localizarLendo` com `deNovo`, ou a listagem que ela mesma faz).
 * `lista`: o produto da lista, ou IMPORTADOS; `produto`: o que vai em MODULO_PRODUTO.
 */
function localizar(origens: ReadonlyMap<string, ModuloOrigem> | undefined, host: string, id: string, lic: LicenseView | null, todos = false): { produto: string; lista: string; m: Modulo; pasta: string } {
  const imp = importadoDe(origens, id);
  if (imp !== null) return { produto: imp.produto, lista: IMPORTADOS, m: imp.m, pasta: imp.pasta };
  const o = origens?.get(id);
  if (o !== undefined) throw new Error(`${id} está nesta máquina, importado pelo link (${o.repositorio}), e este computador não conseguiu mostrá-lo: o motivo está em Meus módulos`);
  for (const produto of produtosDe(host, lic, todos)) {
    let lista: Modulo[] | null = null;
    try { lista = modulosDe(produto); } catch { /* manifesto ruim: a lista mostra o aviso */ }
    const m = lista?.find((x) => x.id === id);
    if (m !== undefined) return { produto, lista: produto, m, pasta: m.repo !== null ? path.join(pastaRepo(m.repo.url, m.repo.commit), m.pasta) : path.join(pastaDe(produto), m.pasta) };
  }
  throw new Error(`módulo desconhecido: ${id}`);
}
/**
 * Os módulos importados ainda não lidos nesta sessão são lidos antes de procurar (a ação pode vir antes da lista).
 * `deNovo`: a ação roda roteiro ou grava na máquina sem listar antes (desligar, testar, salvar credenciais), e os
 * origem.json são lidos agora. Outro computador pode ter importado um fork com o id de um módulo de produto depois da
 * última leitura daqui: pelo que este app sabia, a ação rodaria os roteiros do produto por cima dele. Sem conseguir
 * ler, ela falha com o motivo, em vez de seguir com o que sabia. É um comando a mais na máquina, e só a cópia do
 * módulo da ação é baixada: as outras que faltam ficam para a listagem (cada tentativa do git pode levar minutos).
 * A ação segue até o fim pela leitura que pegou aqui (`origens`), também depois de esperar o git: o que outra leitura
 * guardar ou mandar esquecer nesse meio-tempo não troca o módulo debaixo dela.
 */
async function localizarLendo(host: string, id: string, lic: LicenseView | null, todos = false, deNovo = false): Promise<ReturnType<typeof localizar>> {
  let origens: Map<string, ModuloOrigem> | undefined;
  if (deNovo) {
    const n = novaLeitura();
    const lidas = await lerOrigens(host);
    guardarImportados(host, n, lidas);
    // Se outra leitura, pedida depois desta, voltou antes e ficou guardada, a ação segue por ela, que é a mais nova;
    // se mandaram esquecer enquanto esta ia à máquina, segue pela que acabou de fazer.
    origens = importados.get(host) ?? lidas;
  } else origens = importados.get(host) ?? (await lerImportados(host).catch(() => undefined))?.origens;
  // A cópia de um commit é deste Mac, compartilhada pelas máquinas; se outra máquina a removeu, baixa de novo aqui.
  const o = origens?.get(id);
  if (o !== undefined && !copiaExiste(o.url, o.commit)) {
    const b = await garantirRepo(o.url, o.commit);
    // O mesmo motivo que a listagem põe em Meus módulos: quem age sem a cópia fica sabendo por que não deu.
    if (!b.ok) throw new Error(naoBaixei(id, o, b));
  }
  return localizar(origens, host, id, lic, todos);
}

// O motor pela regra única (WA_MOTOR_SH); os módulos só conhecem Hermes e OpenClaw (PicoClaw sai vazio, como antes).
const GATEWAY_SH = `export PATH="$HOME/.openclaw/bin:$HOME/.local/bin:/opt/node/bin:$PATH"; ${WA_MOTOR_SH}; case "$MOTOR" in hermes|openclaw) echo "gw=$MOTOR";; *) echo gw=;; esac`;
const gatewayDe = (stdout: string): ModuloGateway | null => { const m = /^gw=(hermes|openclaw)$/m.exec(stdout); return m === null ? null : (m[1] as ModuloGateway); };
const SEM_ESTADO: ModuloEstado = { ligado: false, versao: null, preenchidas: [], opcoes: {} };

/**
 * Os produtos de módulos da máquina, cada um com a fonte, a licença e os módulos baixados com o estado de cada um. O
 * produto que nunca foi baixado neste Mac é baixado aqui na primeira vez. Sem conseguir ler a máquina (SSH caiu), as
 * listas vêm assim mesmo, com `erroMaquina`: a pessoa vê o que tem e a versão, só não liga nem desliga.
 */
export async function listarModulos(host: string): Promise<ModulosLista[]> {
  const lic = await lerLicenca(host).catch(() => null);
  const produtos = produtosDe(host, lic);
  await Promise.all(produtos.filter((p) => !ultimos.has(p) && !fonteAtual(p).baixados).map((p) => atualizarFonte(p)));
  // Entradas `repo` de agregador ainda sem cópia neste computador (o app acabou de ganhar o campo, ou a cópia sumiu).
  await Promise.all(produtos.filter((p) => fonteAtual(p).visiveis).map((p) => resolverRepos(p)));
  const brutos = produtos.map((produto) => {
    const avisos: string[] = [];
    let modulos: Modulo[] = [];
    try { modulos = modulosDe(produto, avisos) ?? []; } catch (e) { avisos.push(e instanceof Error ? e.message : String(e)); }
    return { produto, modulos, avisos };
  });
  const ids = brutos.flatMap((b) => b.modulos.map((m) => m.id));
  // O número desta leitura sai antes de o comando ir à máquina: a que for pedida depois vale mais (guardarImportados).
  const n = novaLeitura();
  const r = await runSsh(host, `${origensSh()}\n${estadoSh(ids, true)}\n${GATEWAY_SH}\n`, 30_000);
  const erroMaquina = r.code === 0 ? null : `não consegui ler os módulos na máquina: ${r.stderr.trim().split("\n").pop() || "ssh falhou"}`;
  const estado = erroMaquina === null ? parseEstado(r.stdout) : {};
  // Os importados pelo link vêm antes dos produtos: um fork importado com o id de um módulo de produto toma o lugar dele.
  const imp = erroMaquina === null ? await lerImportados(host, { out: r.stdout, n }) : { origens: importados.get(host) ?? new Map<string, ModuloOrigem>(), avisos: [] };
  const meus: { m: Modulo; origem: ModuloOrigem }[] = [];
  for (const id of [...imp.origens.keys()].sort()) {
    try {
      // Pela leitura desta listagem, e não pela guardada: uma mais nova pode ter chegado enquanto esta esperava o git.
      const x = importadoDe(imp.origens, id);
      if (x !== null) { meus.push({ m: x.m, origem: x.origem }); continue; }
      // A cópia está aqui e traz outro módulo nesse commit: sem este aviso ele ficava de fora sem motivo à vista.
      const o = imp.origens.get(id);
      if (o !== undefined && copiaExiste(o.url, o.commit)) imp.avisos.push(`${id}: ${o.repositorio} traz o módulo ${moduloDaCopia(o.url, o.commit).modulo.id} nesse commit, não o ${id}`);
    } catch (e) { imp.avisos.push(`${id}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  // Os importados que a máquina tem e este computador não conseguiu mostrar (a cópia do repositório não está aqui e
  // não deu para baixar, ou traz outro módulo: `imp.avisos` diz por quê) seguem com o que a máquina disse deles. Sem
  // isto, quem anota onde cada módulo está ligado (o Tema, os módulos do app, os adicionais) dava por desligado o que
  // outro computador importou, e o que dependia dele parava. A porta de cada um é a do módulo de produto com o mesmo
  // id, quando este app traz um: sem a ficha é a única que se conhece, e a prévia de importar a conta como ocupada.
  const naoMostrados = erroMaquina === null ? importadosNaoMostrados([...imp.origens.keys()], meus.map((x) => x.m.id), estado, brutos.flatMap((b) => b.modulos)) : [];
  const vistos = new Set<string>(meus.map((x) => x.m.id));
  // O importado que este computador não conseguiu mostrar também toma o lugar do módulo de produto com o mesmo id: na
  // máquina está o fork. Com a ficha do produto à mostra, o seletor (atualizarModulos) religava sozinho os roteiros
  // do produto por cima do fork, e o Ligar e o Desligar da página faziam o mesmo. O aviso só entra com a máquina
  // respondendo: é quando Meus módulos traz o motivo (sem resposta, a lista já diz que não leu a máquina).
  const semFicha = new Set([...imp.origens.keys()].filter((id) => !vistos.has(id)));
  const partes = brutos.map(({ produto, modulos, avisos }) => {
    const trocados = modulos.filter((m) => vistos.has(m.id) && meus.some((x) => x.m.id === m.id));
    if (trocados.length > 0) avisos.push(`no lugar de ${trocados.map((m) => m.id).join(", ")} está o importado pelo link (Meus módulos)`);
    const tomados = modulos.filter((m) => semFicha.has(m.id));
    if (tomados.length > 0 && erroMaquina === null) avisos.push(`no lugar de ${tomados.map((m) => m.id).join(", ")} esta máquina tem o importado pelo link, que este computador não conseguiu mostrar (o motivo está em Meus módulos)`);
    const repetidos = modulos.filter((m) => vistos.has(m.id) && !trocados.includes(m));
    if (repetidos.length > 0) avisos.push(`ignorado(s) por repetir o id de um módulo de outro produto: ${repetidos.map((m) => m.id).join(", ")}`);
    const ficam = modulos.filter((m) => !vistos.has(m.id) && !semFicha.has(m.id));
    for (const m of ficam) vistos.add(m.id);
    return { produto, modulos: ficam, avisos };
  });
  const gateway = gatewayDe(r.stdout);
  const ponte = { tem: caps().ponteLocal, pedida: caps().ponteLocalPedida };
  const vista = (m: Modulo, origem: ModuloOrigem | null): ModuloVista => {
    const e = estado[m.id] ?? SEM_ESTADO;
    return { ...m, estado: e, desatualizado: desatualizado(e.versao, m.versao), teste: testeDe(host, m.id), indisponivel: indisponivelAqui(m, ponte), origem };
  };
  const listas: ModulosLista[] = partes.map(({ produto, modulos, avisos }) => ({
    produto,
    rotulo: caps().addons.find((a) => a.nome === produto)?.rotulo ?? produto,
    liberado: produtoLiberado(lic, host, produto),
    gateway,
    fonte: fonteAtual(produto),
    erroMaquina,
    avisos,
    modulos: modulos.map((m) => vista(m, null)),
  }));
  // "Meus módulos": sempre (mesmo vazia, a página mostra o importar pelo link). Grátis: liberado sem licença.
  listas.push({
    produto: IMPORTADOS, rotulo: "Meus módulos", liberado: true, gateway, erroMaquina, avisos: imp.avisos,
    fonte: { repositorio: "", url: "", estado: "em-dia", commit: null, atualizadoEm: null, baixados: true, visiveis: true, linha: "Importados pelo link, cada um fixado no commit que você viu na prévia.", mensagem: "" },
    modulos: meus.map((x) => vista(x.m, x.origem)),
    naoMostrados,
  });
  return listas;
}

/**
 * Só o pé de alguns módulos na máquina (ligado ou não), num comando: é como o app fica sabendo dos módulos dos
 * adicionais quando a janela de uma máquina abre (licenca/adicional.ts), sem a lista inteira, que confere a licença e
 * baixa as fontes dos produtos. Só voltam os ids que a máquina respondeu; null = ela não respondeu.
 */
export async function modulosLigados(host: string, ids: readonly string[]): Promise<Record<string, boolean> | null> {
  const r = await runSsh(host, `${estadoSh(ids)}\n`, 15_000);
  return r.code === 0 ? ligadosNoEstado(parseEstado(r.stdout), ids) : null;
}

/** Atualizar módulos (página): confere o repositório de cada produto da máquina (pull) e relê tudo. */
export async function atualizarFontes(host: string): Promise<ModulosLista[]> {
  const lic = await lerLicenca(host).catch(() => null);
  await Promise.all(produtosDe(host, lic).map((p) => atualizarFonte(p)));
  return listarModulos(host);
}

/** Os últimos testes de conexão, por máquina e módulo, guardados no Mac (<userData>/modulos-testes.json, 0600). */
const arquivoTestes = (): string => path.join(app.getPath("userData"), "modulos-testes.json");
function lerTestes(): Record<string, ModuloTeste> {
  try { const j = JSON.parse(fs.readFileSync(arquivoTestes(), "utf8")) as unknown; return j !== null && typeof j === "object" ? (j as Record<string, ModuloTeste>) : {}; } catch { return {}; }
}
const chaveTeste = (host: string, id: string): string => `${host}::${id}`;
const testeDe = (host: string, id: string): ModuloTeste | null => lerTestes()[chaveTeste(host, id)] ?? null;
function gravarTeste(host: string, id: string, t: ModuloTeste | null): void {
  const todos = lerTestes();
  if (t === null) delete todos[chaveTeste(host, id)]; else todos[chaveTeste(host, id)] = t;
  const tmp = `${arquivoTestes()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(todos), { mode: 0o600 });
  fs.renameSync(tmp, arquivoTestes());
}

/**
 * Testar conexão: roda o `testar` do módulo na máquina (com o ambiente do contrato, como o instalador), lê as
 * ferramentas e o resultado (`lerTeste`) e guarda no Mac. Só com o módulo ligado: o teste usa o que o instalador deixou.
 */
export async function testarModulo(host: string, id: string, onLine?: (l: string) => void): Promise<ModuloTeste> {
  const { produto, m, pasta } = await localizarLendo(host, id, await lerLicenca(host).catch(() => null), true, true);
  if (m.testar === null) throw new Error(`${m.rotulo} não traz teste de conexão`);
  if (!fs.existsSync(path.join(pasta, m.testar))) throw new Error(`o repositório dos módulos não trouxe ${m.pasta}/${m.testar}`);
  const r = await enviarModulo(host, id, pasta, `${ambienteSh(id, produto, m.versao)} && [ -f "${MODULOS_DIR}/${id}/ligado" ] || { echo "teste=erro ligue o módulo antes de testar"; exit 0; }; bash ./${m.testar}`, (l) => { if (!l.startsWith("ferramenta\t")) onLine?.(l); });
  // O log do resultado, e não as linhas ouvidas: quem acompanha um teste já em andamento perdeu o começo dele.
  const t = lerTeste(r.log, new Date().toISOString());
  gravarTeste(host, id, t);
  return t;
}

/**
 * O módulo, só se o produto dele estiver liberado na licença da máquina (lida agora; sem conseguir ler, a ação falha).
 * `deNovo`: como em `localizarLendo`, para a ação que grava na máquina sem listar antes.
 */
async function liberado(host: string, id: string, deNovo = false): Promise<ReturnType<typeof localizar>> {
  const lic = await lerLicenca(host);
  const achado = await localizarLendo(host, id, lic, false, deNovo);
  // Importado pelo link: código aberto da pessoa (ou o fork dela), grátis, sem licença.
  if (achado.lista === IMPORTADOS || semLicenca(achado.produto)) return achado;
  const a = acessoModulos(lic, host, achado.produto);
  if (a === "ausente" || a === "expirada") throw new Error(`MODULOS_REQUIRED:${achado.produto}`);
  return achado;
}

/**
 * Liga (ou atualiza) um módulo: antes, os que ele requer (`requer`) e ainda estão desligados, na ordem; depois grava as
 * opções que faltarem com os padrões, manda a pasta do módulo e roda o instalador com o ambiente do contrato; com
 * sucesso, marca VERSION e `ligado` (é o que o backend lê).
 */
export async function ligarModulo(host: string, id: string, onLine?: (l: string) => void): Promise<ModuloResultado> {
  // A listagem vem antes de procurar o módulo, como no ligarSo: o `requer` é o do módulo que está na máquina agora, e
  // não o do que este app leu por último (o fork que outro computador importou depois pode requerer outros módulos).
  const listas = await listarModulos(host);
  // Sem resposta, a listagem não diz o que a máquina tem: a frase é a do erro, não "esta máquina não tem" o requerido.
  const erroMaquina = listas.find((l) => l.erroMaquina !== null)?.erroMaquina ?? null;
  if (erroMaquina !== null) return { ok: false, log: [erroMaquina] };
  const achado = await liberado(host, id);
  const { m } = achado;
  if (m.requer.length === 0) return ligarSo(host, id, onLine, { listas, achado });
  const todos = listas.flatMap((l) => l.modulos);
  // O requerido que a máquina tem e este computador não conseguiu mostrar não é "a máquina não tem": ligado, serve
  // como está; desligado, daqui não dá para ligar, e a frase diz isso.
  const semFicha = listas.flatMap((l) => l.naoMostrados ?? []);
  const ordem = ordemDeLigar(id, (x) => todos.find((y) => y.id === x) ?? (semFicha.some((y) => y.id === x) ? { id: x, rotulo: x, requer: [] } : null));
  if ("erro" in ordem) return { ok: false, log: [ordem.erro] };
  const requeridos = ordem.ordem.filter((y) => y !== id);
  // Antes de ligar qualquer um: com um requerido preso (desligado e sem ficha aqui), nada roda, e a máquina não fica
  // com metade do caminho ligada. A frase cita quem o requer, que numa cadeia não é o módulo pedido.
  const preso = requeridos.find((x) => semFicha.some((y) => y.id === x && !y.ligado));
  if (preso !== undefined) {
    const quem = todos.find((y) => ordem.ordem.includes(y.id) && y.requer.includes(preso))?.rotulo ?? m.rotulo;
    return { ok: false, log: [`${quem} precisa do módulo ${preso}, que está nesta máquina desligado e este computador não conseguiu mostrar para ligar: o motivo está em Meus módulos`] };
  }
  const log: string[] = [];
  for (const x of requeridos) {
    // Já ligado na máquina, com ficha aqui ou sem ela: serve como está.
    if (todos.find((y) => y.id === x)?.estado.ligado === true || semFicha.some((y) => y.id === x)) continue;
    onLine?.(`${m.rotulo} precisa de ${x}: ligando antes`);
    const r = await ligarSo(host, x, onLine);
    log.push(...r.log);
    if (!r.ok) return { ok: false, log: [...log, `não liguei ${x}, que ${m.rotulo} requer`] };
  }
  const r = await ligarSo(host, id, onLine);
  return { ok: r.ok, log: [...log, ...r.log] };
}
async function ligarSo(host: string, id: string, onLine?: (l: string) => void, lido?: { listas: ModulosLista[]; achado: ReturnType<typeof localizar> }): Promise<ModuloResultado> {
  // A listagem vem antes de procurar o módulo: ela relê os origem.json da máquina, e o fork que outro computador
  // importou depois da última leitura daqui toma o lugar do módulo de produto antes de qualquer roteiro rodar.
  // `lido`: quem chama acabou de listar e de achar este módulo (o ligarModulo, para o que não requer nenhum outro).
  const listas = lido?.listas ?? await listarModulos(host);
  const { produto, lista: chave, m, pasta } = lido?.achado ?? await liberado(host, id);
  const lista = listas.find((l) => l.produto === chave);
  if (lista === undefined) return { ok: false, log: [`módulo desconhecido: ${id}`] };
  if (lista.erroMaquina !== null) return { ok: false, log: [lista.erroMaquina] };
  const v = lista.modulos.find((x) => x.id === id);
  if (v?.indisponivel != null) return { ok: false, log: [v.indisponivel] };
  if (m.gateways.length > 0 && (lista.gateway === null || !m.gateways.includes(lista.gateway))) return { ok: false, log: [`este módulo precisa do WhatsApp pelo ${m.gateways.join(" ou ")}; a máquina usa ${lista.gateway ?? "nenhum"}`] };
  const faltam = m.credenciais.filter((c) => !(v?.estado.preenchidas ?? []).includes(c.chave));
  if (faltam.length > 0) return { ok: false, log: [`preencha antes: ${faltam.map((c) => c.rotulo).join(", ")}`] };
  const opcoes = mesclarOpcoes(m, v?.estado.opcoes ?? {}, {});
  if (!fs.existsSync(path.join(pasta, m.instalar))) return { ok: false, log: [`o repositório dos módulos não trouxe ${m.pasta}/${m.instalar}`] };
  const cmd = `${opcoesSh(id, opcoes)} >/dev/null && ${m.pagina === null ? "true" : tokenSh(id)} && ${ambienteSh(id, produto, m.versao)} && bash ./${m.instalar} && printf '%s\\n' '${m.versao}' > "${MODULOS_DIR}/${id}/VERSION" && touch "${MODULOS_DIR}/${id}/ligado" && echo "✓ ${m.rotulo} ligado (${m.versao})"`;
  return enviarModulo(host, id, pasta, cmd, onLine);
}

/** Desliga: roda o desinstalador do módulo e tira o `ligado` (credenciais e opções ficam para religar depois). */
export async function desligarModulo(host: string, id: string, onLine?: (l: string) => void): Promise<ModuloResultado> {
  const { produto, m, pasta } = await localizarLendo(host, id, await lerLicenca(host).catch(() => null), true, true);
  const cmd = `${ambienteSh(id, produto, m.versao)} && { [ -f ./${m.desinstalar} ] && bash ./${m.desinstalar} || true; } && rm -f "${MODULOS_DIR}/${id}/ligado" && echo "✓ ${m.rotulo} desligado"`;
  const r = await enviarModulo(host, id, pasta, cmd, onLine);
  // Desligado, o teste antigo deixa de valer (a conta pode ter saído junto, como no Salvy).
  if (r.ok) gravarTeste(host, id, null);
  return r;
}

export async function salvarCredenciais(host: string, id: string, patch: Record<string, string>): Promise<void> {
  const { m } = await liberado(host, id, true);
  const r = await runSsh(host, `${credenciaisSh(m, patch)}\n`, 30_000);
  if (!/^cred=ok$/m.test(r.stdout)) throw new Error(`não gravei as credenciais: ${r.stderr.trim().split("\n").pop() ?? "ssh falhou"}`);
}

/** Grava opções; com o módulo ligado, roda o instalador de novo para valerem (serviços relidos). */
export async function salvarOpcoes(host: string, id: string, patch: Record<string, unknown>, onLine?: (l: string) => void): Promise<ModuloResultado> {
  // Como no ligarSo: a listagem relê os origem.json antes de o módulo ser procurado.
  const listas = await listarModulos(host);
  const { lista: chave, m } = await liberado(host, id);
  const lista = listas.find((l) => l.produto === chave);
  if (lista === undefined) throw new Error(`módulo desconhecido: ${id}`);
  if (lista.erroMaquina !== null) throw new Error(lista.erroMaquina);
  const v = lista.modulos.find((x) => x.id === id);
  const opcoes = mesclarOpcoes(m, v?.estado.opcoes ?? {}, patch);
  const r = await runSsh(host, `${opcoesSh(id, opcoes)}\n`, 30_000);
  if (!/^opcoes=ok$/m.test(r.stdout)) throw new Error(`não gravei as opções: ${r.stderr.trim().split("\n").pop() ?? "ssh falhou"}`);
  if (v?.estado.ligado === true) return ligarModulo(host, id, onLine);
  return { ok: true, log: ["opções salvas"] };
}

/**
 * Seletor: confere o repositório (pull) e reinstala sozinho os módulos ligados numa versão anterior à do manifesto (só
 * sobe de versão). É assim que um push no repositório com a `versao` maior chega às máquinas, sem release do app.
 */
export async function atualizarModulos(host: string, log: (l: string) => void): Promise<void> {
  if (!temModulos()) return;
  const lic = await lerLicenca(host).catch(() => null);
  if (produtosDe(host, lic).length === 0) return;
  for (const lista of await atualizarFontes(host)) {
    if (!lista.fonte.visiveis) { log(`[modulos] ${host}: ${lista.produto}: ${lista.fonte.mensagem || "módulos ainda não baixados"}`); continue; }
    if (!lista.liberado || lista.erroMaquina !== null) continue;
    for (const m of lista.modulos.filter((x) => x.estado.ligado && x.desatualizado && x.indisponivel === null)) {
      log(`[modulos] ${host}: ${m.id} ${m.estado.versao ?? "?"} → ${m.versao}; atualizando`);
      const r = await ligarModulo(host, m.id);
      log(`[modulos] ${host}: ${m.id} ${r.ok ? "atualizado" : `falhou: ${r.log.at(-1) ?? "?"}`}`);
    }
  }
}

/** Partições de página de módulo abertas nesta sessão: a máquina e a origem do forward que cada uma pode carregar. */
const paginas = new Map<string, { host: string; origem: string; id: string; rotulo: string; token: string }>();
/** O que o windows.ts confere ao anexar o <webview> e a cada navegação; null = partição que o app não abriu. */
export const paginaRegistrada = (particao: string): { host: string; origem: string; id: string; rotulo: string } | null => { const r = paginas.get(particao); return r === undefined ? null : { host: r.host, origem: r.origem, id: r.id, rotulo: r.rotulo }; };
/** As partições de página abertas para uma máquina (o windows.ts acha a do <webview> anexado pela sessão). */
export const particoesDaMaquina = (host: string): string[] => [...paginas].filter(([, r]) => r.host === host).map(([p]) => p);

/**
 * Abre a página própria do módulo: confere a licença, lê na máquina o token e se o serviço responde, abre o forward
 * até a porta dele e registra a partição com a origem do forward (o windows.ts só deixa o <webview> carregar dali).
 * Neste Mac o serviço já está em 127.0.0.1:<porta>: sem forward, a origem é a própria porta (mesmo token).
 * Uma abertura de cada vez por página: pedida de novo enquanto abre (a tela sem abas faz isso cada vez que a última
 * aba fecha), espera a mesma. Religar leva uns 20 s, e um segundo religar derrubaria a página que acabou de subir.
 */
export const abrirPaginaModulo = (host: string, id: string): Promise<ModuloPaginaAberta> => paginaUmaPorVez(`${host}\n${id}`, "", undefined, () => abrirPaginaAgora(host, id));
const paginaUmaPorVez = umaPorVez<ModuloPaginaAberta>("", "");
async function abrirPaginaAgora(host: string, id: string): Promise<ModuloPaginaAberta> {
  const { m } = await liberado(host, id);
  if (m.pagina === null) throw new Error(`${m.rotulo} não tem página própria`);
  const porta = m.pagina.porta;
  const st = await garantirPaginaNoAr(m.rotulo, {
    ler: async () => {
      const r = await runSsh(host, `${paginaStatusSh(id, porta)}\n`, 30_000);
      const lido = r.code === 0 ? parsePaginaStatus(r.stdout) : null;
      if (lido === null) throw new Error(`não consegui ler a página de ${m.rotulo} na máquina: ${r.stderr.trim().split("\n").pop() || "ssh falhou"}`);
      return lido;
    },
    religar: () => religarPagina(host, id),
    esperar: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  });
  const local = host === LOCAL_HOST ? m.pagina.porta : await ensureForwardExtra(host, m.pagina.porta);
  const particao = particaoModulo(id, host);
  paginas.set(particao, { host, origem: origemForward(local), id, rotulo: m.rotulo, token: st.token });
  return { url: urlPagina(local, m.pagina.caminho, st.token), particao };
}

/**
 * Os avisos que o módulo tem agora (`"avisos": true` no manifesto), pelo serviço da página dele. null = não há o que
 * perguntar: módulo sem avisos ou com o serviço parado (aqui ele não é religado; abrir a página é que religa). Desligado não avisa nada.
 */
export async function avisosDoModulo(host: string, id: string): Promise<{ rotulo: string; avisos: AvisoModulo[] } | null> {
  const { m } = await liberado(host, id);
  if (m.pagina === null || !m.avisos) return null;
  const s = await runSsh(host, `${paginaStatusSh(id, m.pagina.porta)}\n`, 30_000);
  const st = s.code === 0 ? parsePaginaStatus(s.stdout) : null;
  if (st === null) throw new Error("a máquina não respondeu");
  if (!st.ligado) return { rotulo: m.rotulo, avisos: [] };
  if (!st.rodando || st.token === null) return null;
  const local = host === LOCAL_HOST ? m.pagina.porta : await ensureForwardExtra(host, m.pagina.porta);
  // `redirect: "error"`: o token da instalação vai só ao serviço do módulo, nunca atrás de um 3xx para outro destino.
  const r = await fetch(`${origemForward(local)}/__meu-bot/avisos`, { redirect: "error", headers: { authorization: `Bearer ${st.token}` }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) { await r.body?.cancel(); throw new Error(`o módulo respondeu ${r.status}`); }
  const avisos = lerAvisos(await jsonCurto(r));
  if (avisos === null) throw new Error("resposta que o app não entende");
  return { rotulo: m.rotulo, avisos };
}
/** O corpo até RESPOSTA_MAX; passou disso, para de ler (o serviço é de fora). null = não é JSON. */
async function jsonCurto(r: Response): Promise<unknown> {
  const partes: Uint8Array[] = []; let total = 0;
  for await (const p of r.body ?? []) { total += p.byteLength; if (total > RESPOSTA_MAX) throw new Error("resposta grande demais"); partes.push(p); }
  try { return JSON.parse(Buffer.concat(partes).toString("utf8")) as unknown; } catch { return null; }
}

/**
 * Religa o serviço da página, com uma linha no log ao começar e outra com o resultado. Só o fim da falha vai ao log, e
 * nunca o que o módulo escreveu (isso a tela mostra): os erros do meu-bot.log seguem no diagnóstico (conta/diagnostico.ts).
 */
async function religarPagina(host: string, id: string): Promise<ModuloResultado> {
  const inicio = Date.now();
  log(`[modulos] ${host}: a página de ${id} tinha parado; religando`);
  try {
    const r = await ligarModulo(host, id);
    log(`[modulos] ${host}: ${id} ${r.ok ? `religado em ${Math.round((Date.now() - inicio) / 1000)} s` : `não religou: ${r.log.at(-1) ?? "sem motivo"}`}`);
    return r;
  } catch (e) { log(`[modulos] ${host}: ${id} não religou: ${e instanceof Error ? e.message : String(e)}`); throw e; }
}

/**
 * Planilha pedida pela página do módulo, depois que a pessoa confirmou no app: lê as células com a Conta Google da
 * máquina e entrega ao serviço do módulo (POST /__meu-bot/planilha, com o token da instalação), que devolve a prévia
 * (`simular`) ou importa. Só com a página aberta nesta sessão (a origem e o token vêm do registro) e o módulo liberado.
 */
export async function planilhaParaModulo(host: string, id: string, p: { link: string; aba: string; tipo: string; simular: boolean }): Promise<ModuloPlanilhaResultado> {
  const reg = paginas.get(particaoModulo(id, host));
  if (reg === undefined) throw new Error("abra a página do módulo de novo e peça a planilha por ela");
  await liberado(host, id);
  const planilha = idDaPlanilha(p.link);
  if (planilha === null) throw new Error("cole o link da planilha do Google Sheets (docs.google.com/spreadsheets/d/…)");
  if (!/^[a-z]{1,20}$/.test(p.tipo)) throw new Error("tipo de importação inválido");
  const aba = p.aba.trim().slice(0, 100);
  const valores = await lerValoresPlanilha(host, planilha, aba);
  // `redirect: "error"`: o token da instalação vai só ao serviço do módulo, nunca atrás de um 3xx para outro destino.
  // Sem resposta HTTP (o serviço parou, o túnel caiu, passou de 60 s, ou veio um redirecionamento), o fetch lança em
  // inglês: a pessoa recebe a frase do que houve (fraseSemRespostaDoModulo).
  let r: Response;
  try {
    r = await fetch(`${reg.origem}/__meu-bot/planilha`, {
      method: "POST",
      redirect: "error",
      headers: { authorization: `Bearer ${reg.token}`, "content-type": "application/json" },
      body: JSON.stringify({ valores, fonte: `sheets:${planilha}${aba ? `:${aba}` : ""}`, tipo: p.tipo, simular: p.simular }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) { throw new Error(fraseSemRespostaDoModulo(e)); }
  const j = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (!r.ok) throw new Error(j?.error?.message ?? `o módulo respondeu ${r.status}`);
  const out = lerRespostaPlanilha(j);
  if (out === null) throw new Error("o módulo deu uma resposta que o app não entende para a planilha");
  return out;
}
