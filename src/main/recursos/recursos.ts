/**
 * Recursos do app (docs/guia/recursos.md), lado do processo principal: acha os recursos que o empacotamento compilou
 * para dentro do asar (dist/main/recursos-codigo/<id>/, de scripts/recursos.mjs), ativa os que a pessoa ligou em
 * Configurações › Recursos, entrega a cada um a API estreita do contrato (src/shared/ipc/recurso.ts) e os encerra ao
 * desligar e ao sair. O que o app leva é o que está no pacote: sem a pasta, não há recurso nenhum e nada aqui roda.
 * A parte pura (manifesto, registro, despacho, quem ativar) está em recursos-core.ts.
 *
 * O app nunca cai por causa de um recurso: código que falta, que lança ao carregar ou ao ativar fica no log, o
 * recurso aparece como "não carregou" em Configurações e o `recurso:invoke` dele passa a recusar.
 */
import { app, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { RecursoInfo, RecursoMainApi, RecursoManifesto } from "../../shared/ipc";
import { recursosLigados, setRecursoLigado } from "../app/settings";
import { broadcast } from "../app/windows";
import { encerrarDoRetorno, ativarDoModulo } from "../extensao/extensao-core";
import { log } from "../maquina/tunnel";
import { paraJanelasDe } from "../navegador/browser";
import { abaDoNavegador, buscarPelaSessao, inscreverGanchos, soltarGanchos } from "../navegador/nav-ganchos";
import { criarRegistroDeRecurso, decidirRecursos, dentroDe, despacharRecursoInvoke, parseManifesto, type EstadoDoRecurso, type RegistroDeRecurso } from "./recursos-core";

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

/** Põe o estado de acordo com a escolha da pessoa: ativa os ligados que ainda não foram tentados, encerra os desligados. */
function aplicar(): void {
  const tentados = [...presentes].filter(([, p]) => p.estado !== undefined).map(([id]) => id);
  const d = decidirRecursos([...presentes.keys()], recursosLigados(), tentados);
  for (const id of d.encerrar) encerrar(id, presentes.get(id)!);
  for (const id of d.ativar) ativar(id, presentes.get(id)!);
}

/** Na abertura do app, antes das janelas: acha os recursos do pacote e ativa os ligados. Não lança. */
export function iniciarRecursos(): void {
  achar();
  aplicar();
}

/** Os recursos que este app leva, como a janela os mostra. */
export function recursosInfo(): RecursoInfo[] {
  const ligados = recursosLigados();
  return [...presentes.values()].map((p) => ({ id: p.manifesto.id, rotulo: p.manifesto.rotulo, descricao: p.manifesto.descricao, versao: p.manifesto.versao, ligado: ligados.includes(p.manifesto.id), falhou: p.estado === "falhou", estilo: p.estilo }));
}

/** A pessoa ligou ou desligou um recurso (Configurações › Recursos): vale na hora, e todas as janelas ficam sabendo. */
export function ligarRecurso(id: unknown, ligado: unknown): RecursoInfo[] {
  if (typeof id !== "string" || !presentes.has(id)) throw new Error("este app não tem esse recurso");
  if (typeof ligado !== "boolean") throw new Error("ligado: true ou false");
  const p = presentes.get(id)!;
  // O que não carregou é tentado de novo ao religar: desligar limpa a marca da falha.
  if (!ligado || p.estado === "falhou") encerrar(id, p);
  setRecursoLigado(id, ligado);
  aplicar();
  const info = recursosInfo();
  broadcast("recursos:mudou", info);
  return info;
}

/** O `recurso:invoke` de uma janela da máquina `maquina`. */
export function despacharRecurso(maquina: string, raw: unknown): Promise<unknown> {
  return despacharRecursoInvoke((id): EstadoDoRecurso | undefined => {
    const p = presentes.get(id);
    if (p === undefined) return undefined;
    return p.estado === undefined ? { kind: "desligado" } : p.estado === "falhou" ? { kind: "falhou" } : { kind: "ativo", registro: p.estado.registro };
  }, maquina, raw);
}

/** Ao sair do app, no mesmo ponto em que a extensão de um derivado é encerrada. Não lança. */
export function encerrarRecursos(): void {
  for (const [id, p] of presentes) encerrar(id, p);
}
