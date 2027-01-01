/**
 * Recursos do app (docs/guia/recursos.md), lado do processo principal: acha os recursos que o empacotamento compilou
 * para dentro do asar (dist/main/recursos-codigo/<id>/, de scripts/recursos.mjs), ativa os que a pessoa ligou em
 * Configurações › Recursos, entrega a cada um a API estreita do contrato (src/shared/ipc/recurso.ts) e os encerra ao
 * desligar e ao sair. O que o app leva é o que está no pacote: sem a pasta, não há recurso nenhum e nada aqui roda.
 * A parte pura (manifesto, registro, despacho, quem ativar) está em recursos-core.ts.
 *
 * O recurso que é um adicional (campo `adicional` do manifesto) não tem interruptor em Configurações. Ele segue o
 * padrão do Tema pelo chat (src/shared/adicionais.ts): a conta dá o direito (ou, na regra que aceita, a licença da
 * máquina da janela), e o módulo dele, importado em cada máquina, é o que liga. Aqui ele é ativado enquanto há pelo
 * menos uma máquina com o direito e o módulo ligado; cada janela só o monta se a máquina dela é uma dessas
 * (`recursosInfo`), e o `recurso:invoke` de outra máquina é recusado. Tudo é conferido de novo a cada mudança da
 * conta, dos módulos de uma máquina e do que a licença dela dá (`reaplicarRecursos`).
 *
 * O app nunca cai por causa de um recurso: código que falta, que lança ao carregar ou ao ativar fica no log, o
 * recurso aparece como "não carregou" em Configurações e o `recurso:invoke` dele passa a recusar.
 */
import { app, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { RecursoInfo, RecursoMainApi, RecursoManifesto } from "../../shared/ipc";
import { regraDoAdicional } from "../../shared/adicionais";
import { recursosLigados, setRecursoLigado } from "../app/settings";
import { allMainWindows, hostOfWindow } from "../app/windows";
import { aoMudarConta } from "../conta/conta";
import { encerrarDoRetorno, ativarDoModulo } from "../extensao/extensao-core";
import { adicionalValeNaMaquina, aoMudarDireitoDaMaquina, aoPerguntarPeloRecurso, direitoDoAdicional, direitoNaMaquina, maquinasComLicenca, maquinasDoAdicional } from "../licenca/adicional";
import { adicionalRodaNoApp } from "../licenca/adicional-core";
import { log } from "../maquina/tunnel";
import { paraJanelasDe } from "../navegador/browser";
import { abaDoNavegador, buscarPelaSessao, inscreverGanchos, soltarGanchos } from "../navegador/nav-ganchos";
import { ERRO_RECURSO_DESCONHECIDO, ERRO_RECURSO_E_ADICIONAL, criarAnuncio, criarRegistroDeRecurso, decidirRecursos, dentroDe, despacharRecursoInvoke, parseManifesto, recursosQueRodam, type EstadoDoRecurso, type RegistroDeRecurso } from "./recursos-core";

/** Onde o empacotamento deixa o compilado dos recursos: ao lado desta pasta, uma subpasta por recurso (dentro do asar). */
const PASTA = path.join(__dirname, "..", "recursos-codigo");
/** O nome do arquivo de estilo que o empacotamento copia para a pasta do recurso na janela (scripts/recursos.mjs). */
const ESTILO = path.join(__dirname, "..", "..", "renderer", "recursos-codigo");

interface Presente {
  manifesto: RecursoManifesto;
  estilo: boolean;
  /** undefined = ainda não tentado (desligado); "falhou" = ligado, mas não carregou. */
  estado: { registro: RegistroDeRecurso; encerrar: () => void } | "falhou" | undefined;
}

const presentes = new Map<string, Presente>();
const motivo = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const dono = (id: string): string => `recurso:${id}`;

function achar(): void {
  let pastas: string[] = [];
  try { pastas = fs.readdirSync(PASTA).sort(); } catch { return; } // app sem recursos: a pasta nem existe
  for (const nome of pastas) {
    try {
      const lido = parseManifesto(JSON.parse(fs.readFileSync(path.join(PASTA, nome, "recurso.json"), "utf8")));
      if (!lido.ok) throw new Error(lido.erro);
      if (lido.manifesto.id !== nome) throw new Error(`o recurso.json diz "${lido.manifesto.id}", mas a pasta é ${nome}`);
      // Um add-on, um recurso: dois cartões do mesmo adicional na página Módulos não diriam qual dos dois a pessoa ligou.
      const addon = lido.manifesto.adicional?.addon;
      const outro = addon === undefined ? undefined : [...presentes.values()].find((p) => p.manifesto.adicional?.addon === addon);
      if (outro !== undefined) throw new Error(`o adicional ${addon} já é do recurso ${outro.manifesto.id}`);
      presentes.set(nome, { manifesto: lido.manifesto, estilo: fs.existsSync(path.join(ESTILO, nome, "estilo.css")), estado: undefined });
    } catch (e) { log(`[recurso ${nome}] fica de fora: ${motivo(e)}`); }
  }
}

function apiDe(id: string, registro: RegistroDeRecurso): RecursoMainApi {
  const pastaDados = path.join(app.getPath("userData"), "recursos", id);
  const pastaDownloads = app.getPath("downloads");
  /** O caminho resolvido, se está numa das duas pastas do recurso e existe; senão, lança. */
  const arquivoDoRecurso = (quem: string, caminho: unknown): string => {
    const alvo = path.resolve(String(caminho));
    if (!dentroDe(alvo, [path.resolve(pastaDownloads), path.resolve(pastaDados)], path.sep)) throw new Error(`${quem}: só arquivos da pasta Downloads ou da pasta de dados do recurso`);
    if (!fs.existsSync(alvo)) throw new Error("o arquivo não está mais lá");
    return alvo;
  };
  return {
    pastaDados, pastaDownloads,
    log: (linha) => { log(`[recurso ${id}] ${String(linha)}`); },
    canal: (nome, handler) => { registro.canal(nome, handler); },
    publicar: (maquina, payload) => { paraJanelasDe(maquina, (win) => { win.webContents.send("recurso:evento", { recurso: id, payload }); }); },
    mostrarArquivo: (caminho) => { shell.showItemInFolder(arquivoDoRecurso("mostrarArquivo", caminho)); },
    jogarNaLixeira: async (caminho) => {
      const alvo = arquivoDoRecurso("jogarNaLixeira", caminho);
      if (!fs.lstatSync(alvo).isFile()) throw new Error("jogarNaLixeira: só arquivos, nunca uma pasta");
      await shell.trashItem(alvo);
    },
    navegador: {
      aoResponder: (tipos, ouvinte) => { registro.aoResponder(tipos, ouvinte); },
      aoNavegar: (ouvinte) => { registro.aoNavegar(ouvinte); },
      aoFechar: (ouvinte) => { registro.aoFechar(ouvinte); },
      aba: (maquina, aba) => abaDoNavegador(maquina, aba),
      buscar: (maquina, url, opc) => buscarPelaSessao(maquina, url, opc),
    },
  };
}

function ativar(id: string, p: Presente): void {
  const registro = criarRegistroDeRecurso();
  // O que o `ativar` devolveu, guardado fora do try: se algo falhar depois dele, é por aqui que se para o que ele iniciou.
  let devolvido: unknown;
  try {
    // `require` de um caminho calculado: o arquivo só existe no pacote que leva o recurso, nunca em src/.
    const modulo: unknown = require(path.join(PASTA, id, "index.js"));
    const f = ativarDoModulo(modulo);
    if (f === null) throw new Error("o código do recurso não exporta a função ativar");
    devolvido = f(apiDe(id, registro));
    registro.fechar();
    const encerrar = encerrarDoRetorno(devolvido);
    if (encerrar === null) throw new Error("o ativar não devolveu { encerrar }");
    const erro = (e: unknown): void => { log(`[recurso ${id}] um ouvinte do Navegador lançou: ${motivo(e)}`); };
    inscreverGanchos(dono(id), {
      tipos: registro.tipos(),
      aoResponder: (r) => { registro.entregarResposta(r, erro); },
      aoNavegar: (a) => { registro.entregarNavegou(a, erro); },
      aoFechar: (a) => { registro.entregarFechou(a, erro); },
    });
    p.estado = { registro, encerrar };
    log(`[recurso ${id}] ativo (${p.manifesto.versao}): canais ${registro.nomes().join(", ") || "(nenhum)"}`);
  } catch (e) {
    registro.fechar();
    // O `ativar` pode já ter subido algo antes de a ativação falhar: se devolveu um `encerrar`, ele roda agora.
    const encerrar = encerrarDoRetorno(devolvido);
    if (encerrar !== null) { try { encerrar(); } catch (err) { log(`[recurso ${id}] o encerrar depois da falha também falhou: ${motivo(err)}`); } }
    p.estado = "falhou";
    log(`[recurso ${id}] não carregou, o app segue sem ele: ${motivo(e)}`);
  }
}

function encerrar(id: string, p: Presente): void {
  const e = p.estado;
  p.estado = undefined;
  if (e === undefined || e === "falhou") return;
  // Primeiro os ganchos: depois do `encerrar` o recurso não recebe mais nada do Navegador.
  soltarGanchos(dono(id));
  try { e.encerrar(); log(`[recurso ${id}] encerrado`); } catch (err) { log(`[recurso ${id}] o encerrar falhou: ${motivo(err)}`); }
}

/** Este adicional roda no app agora? Com a conta, as máquinas e o que a licença de cada uma disse, anotados neste Mac: sem rede. */
function adicionalRoda(addon: string): boolean {
  const regra = regraDoAdicional(addon);
  return regra !== null && adicionalRodaNoApp((maquina) => direitoNaMaquina(regra, maquina), maquinasDoAdicional(regra));
}
/** O recurso vale na janela desta máquina? O comum vale em todas; o adicional, só onde o módulo dele está ligado. */
function valeNaMaquina(p: Presente, maquina: string): boolean {
  if (p.manifesto.adicional === undefined) return true;
  const regra = regraDoAdicional(p.manifesto.adicional.addon);
  return regra !== null && adicionalValeNaMaquina(regra, maquina);
}

/**
 * Põe o estado de acordo com a escolha da pessoa e com a conta: ativa os que têm de rodar e ainda não foram tentados,
 * encerra os que não têm mais (o desligado, e o adicional que a conta deixou de ter).
 */
function aplicar(): void {
  const tentados = [...presentes].filter(([, p]) => p.estado !== undefined).map(([id]) => id);
  const d = decidirRecursos([...presentes.keys()], recursosQueRodam([...presentes.values()].map((p) => p.manifesto), recursosLigados(), adicionalRoda), tentados);
  for (const id of d.encerrar) encerrar(id, presentes.get(id)!);
  for (const id of d.ativar) ativar(id, presentes.get(id)!);
}

/**
 * Em que pé cada recurso está, numa linha: é o que diz se uma mudança da conta, dos módulos ou da licença de uma
 * máquina mexeu no que alguma janela recebe. No adicional entram as máquinas com o módulo ligado (`@`), as que têm o
 * direito pela licença delas (`#`) e se a conta dá o direito (`$`): o processo pode seguir ativo e uma janela ganhar ou
 * perder o recurso, ou o cartão dela passar da oferta ao "Falta instalar".
 */
const retrato = (): string => [...presentes].map(([id, p]) => {
  const regra = regraDoAdicional(p.manifesto.adicional?.addon);
  return `${id}:${p.estado === undefined ? "desligado" : p.estado === "falhou" ? "falhou" : "ativo"}${regra === null ? "" : `@${[...maquinasDoAdicional(regra)].sort().join("|")}#${[...maquinasComLicenca(regra)].sort().join("|")}$${direitoDoAdicional(regra).liberado ? "conta" : ""}`}`;
}).join(",");
/** O que as janelas já receberam: o retrato da abertura do app e, depois, o de cada aviso (recursos-core.ts › criarAnuncio). */
const anuncio = criarAnuncio(retrato);
/** Cada janela recebe a lista como ela vale na máquina dela. */
function avisarJanelas(): void {
  anuncio.marcar();
  for (const win of allMainWindows()) {
    const maquina = hostOfWindow(win);
    if (maquina !== undefined) win.webContents.send("recursos:mudou", recursosInfo(maquina));
  }
}

/**
 * A conta mudou (entrou, saiu, a licença foi relida) ou o módulo de um adicional foi ligado, desligado ou removido
 * numa máquina: os recursos são conferidos de novo, e as janelas só ficam sabendo quando o retrato é outro em relação
 * ao último que receberam. Quem chama já anotou a mudança (a máquina com o módulo ligado): o retrato de antes desta
 * conferência já a trazia, e é por isso que a comparação é com o do último aviso. Não lança.
 */
export function reaplicarRecursos(): void {
  if (presentes.size === 0) return;
  try { aplicar(); } catch (e) { log(`[recursos] não conferi os recursos de novo: ${motivo(e)}`); }
  if (anuncio.mudou()) avisarJanelas();
}

/** Na abertura do app, antes das janelas: acha os recursos do pacote e ativa os que têm de rodar. Não lança. */
export function iniciarRecursos(): void {
  achar();
  // O que o core faz por um adicional (a linha de uso da Status line) só vale no app que leva o recurso dele: é daqui
  // que a janela tira o cartão e o que ele liga, e o portão do processo principal responde pelo mesmo pacote.
  aoPerguntarPeloRecurso((addon) => [...presentes.values()].some((p) => p.manifesto.adicional?.addon === addon));
  try { aplicar(); } catch (e) { log(`[recursos] não ativei os recursos: ${motivo(e)}`); }
  // Nenhuma janela abriu ainda: a que abrir lê a lista como ela está agora.
  anuncio.marcar();
  // Só o adicional depende da conta e da licença das máquinas: sem nenhum no pacote, ninguém precisa ouvir as mudanças delas.
  if ([...presentes.values()].some((p) => p.manifesto.adicional !== undefined)) { aoMudarConta(reaplicarRecursos); aoMudarDireitoDaMaquina(reaplicarRecursos); }
}

/**
 * Os recursos que este app leva, como a janela da máquina `maquina` os mostra. `ligado` é o pé em que o recurso está
 * neste processo (ativo, ou ligado e sem carregar) e, no adicional, também se o módulo dele está ligado nessa máquina:
 * duas janelas de máquinas diferentes podem receber respostas diferentes.
 */
export function recursosInfo(maquina: string): RecursoInfo[] {
  return [...presentes.values()].map((p) => ({ id: p.manifesto.id, rotulo: p.manifesto.rotulo, descricao: p.manifesto.descricao, versao: p.manifesto.versao, ligado: p.estado !== undefined && valeNaMaquina(p, maquina), falhou: p.estado === "falhou", estilo: p.estilo, adicional: p.manifesto.adicional ?? null }));
}

/** A pessoa ligou ou desligou um recurso (Configurações › Recursos) na janela de `maquina`: vale na hora, e todas as janelas ficam sabendo. */
export function ligarRecurso(id: unknown, ligado: unknown, maquina: string): RecursoInfo[] {
  if (typeof id !== "string" || !presentes.has(id)) throw new Error(ERRO_RECURSO_DESCONHECIDO);
  if (typeof ligado !== "boolean") throw new Error("ligado: true ou false");
  const p = presentes.get(id)!;
  // O adicional não se liga por aqui: quem o tem é a conta, e quem o liga é o módulo dele, pelo cartão da página Módulos.
  if (p.manifesto.adicional !== undefined) throw new Error(ERRO_RECURSO_E_ADICIONAL);
  // O que não carregou é tentado de novo ao religar: desligar limpa a marca da falha.
  if (!ligado || p.estado === "falhou") encerrar(id, p);
  setRecursoLigado(id, ligado);
  aplicar();
  avisarJanelas();
  return recursosInfo(maquina);
}

/** O `recurso:invoke` de uma janela da máquina `maquina`. */
export function despacharRecurso(maquina: string, raw: unknown): Promise<unknown> {
  return despacharRecursoInvoke((id): EstadoDoRecurso | undefined => {
    const p = presentes.get(id);
    if (p === undefined) return undefined;
    // O adicional ativo no processo não atende a janela de uma máquina sem o módulo dele: para ela, está desligado.
    if (p.estado === undefined || !valeNaMaquina(p, maquina)) return { kind: "desligado" };
    return p.estado === "falhou" ? { kind: "falhou" } : { kind: "ativo", registro: p.estado.registro };
  }, maquina, raw);
}

/** Ao sair do app, no mesmo ponto em que a extensão de um derivado é encerrada. Não lança. */
export function encerrarRecursos(): void {
  for (const [id, p] of presentes) encerrar(id, p);
}
