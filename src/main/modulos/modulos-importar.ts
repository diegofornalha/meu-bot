/**
 * Importar um módulo pelo link do repositório dele, lado do I/O (a parte pura é modulos-importar-core.ts): a prévia
 * baixa o repositório neste computador e confere com o que a máquina já tem; o Instalar fixa o commit visto (o
 * origem.json na máquina) e liga o módulo pelo caminho de sempre (modulos.ts). Atualizar é prévia + Instalar de novo;
 * remover roda o desinstalar.sh e apaga a cópia, sem tocar nos dados. A instalação só aceita a prévia que esta janela
 * acabou de pedir: o repositório, o commit e o id vêm do que este computador leu, nunca do que a tela manda.
 */
import fs from "node:fs";
import path from "node:path";
import type { ModuloPrevia, ModuloPreviaResultado, ModuloResultado, ModulosLista } from "../../shared/ipc";
import { moduloLigadoNaListagem } from "../../shared/modulos-listagem";
import { MODULO_MAX_ARQUIVOS, conflito, conhecidosNaListagem, linkDoModulo, montarPrevia, pastaLocal, origemSh, removerOrigemSh } from "./modulos-importar-core";
import { apagarCopia, arquivosDaCopia, fraseRepo, garantirRepo } from "./modulos-repos";
import { IMPORTADOS, desligarModulo, esquecerImportados, ligarModulo, listarModulos, origemImportada } from "./modulos";
import { runSsh } from "../whatsapp/whatsapp";
import { log } from "../maquina/backend";
import { registrar } from "../auditoria/auditoria";

const lastLine = (r: { stdout: string; stderr: string }): string => (r.stderr.trim() || r.stdout.trim()).split("\n").pop() || "sem resposta da máquina";
const motivo = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/**
 * A listagem de agora, para quem remove um módulo ou põe outro no lugar: ela relê a máquina (os origem.json e o que
 * está ligado), e a decisão sai do que está nela agora, não da página ou da prévia que a pessoa tinha aberta. Sem
 * resposta, lança com o erro da máquina: nada é removido nem trocado às cegas.
 */
async function listarAgora(host: string): Promise<ModulosLista[]> {
  const listas = await listarModulos(host);
  const erro = listas.find((l) => l.erroMaquina !== null)?.erroMaquina ?? null;
  if (erro !== null) throw new Error(erro);
  return listas;
}
/** A última prévia de cada máquina e quando foi pedida: é ela que o "Instalar" instala. */
const previas = new Map<string, { previa: ModuloPrevia; em: number }>();
const PREVIA_VALE_MS = 30 * 60_000;

export async function moduloPrevia(host: string, link: unknown): Promise<ModuloPreviaResultado> {
  const url = linkDoModulo(link);
  if (url === null) return { ok: false, erro: "isso não parece o link de um repositório. Cole o endereço do repositório do módulo (https://github.com/dono/repositorio, de qualquer dono, ou outro servidor git), só dono/repositorio, ou a pasta dele neste computador (/Users/voce/meu-modulo)" };
  previas.delete(host);
  const pasta = pastaLocal(url);
  if (pasta !== null) {
    if (!fs.existsSync(pasta)) return { ok: false, erro: `não achei a pasta ${pasta} neste computador` };
    if (!fs.existsSync(path.join(pasta, ".git"))) return { ok: false, erro: `a pasta ${pasta} não é um repositório git: rode git init nela e faça um commit. O que é instalado é o último commit` };
  }
  const b = await garantirRepo(url, null);
  if (!b.ok) return { ok: false, erro: fraseRepo(b) };
  let manifesto: string | null = null;
  try { manifesto = fs.readFileSync(path.join(b.dir, "modulos.json"), "utf8"); } catch { /* não é módulo: a prévia diz */ }
  const res = montarPrevia({ url, commit: b.commit, data: b.data, manifesto, arquivos: arquivosDaCopia(b.dir, MODULO_MAX_ARQUIVOS) });
  if (!res.ok) return res;
  // O que a máquina já tem: os módulos de produto e os importados (id e porta), para atualizar, substituir ou recusar.
  const listas = await listarModulos(host);
  const erroMaquina = listas.find((l) => l.erroMaquina !== null)?.erroMaquina ?? null;
  if (erroMaquina !== null) return { ok: false, erro: erroMaquina };
  const previa: ModuloPrevia = { ...res.previa, ...conflito(res.previa, conhecidosNaListagem(listas, res.previa.modulo.id)) };
  if (previa.recusa === null) previas.set(host, { previa, em: Date.now() });
  return { ok: true, previa };
}

/**
 * Instala o commit da prévia: (se substitui outro módulo com o mesmo id, roda antes o desinstalar.sh dele; os dados
 * ficam), grava o origem.json e liga. Com credenciais por preencher, o módulo fica importado e desligado, e a ficha
 * diz o que falta. `substituir`: a pessoa confirmou trocar o módulo de mesmo id (o fork no lugar do original).
 */
export async function moduloInstalar(host: string, commit: unknown, substituir: unknown, onLine?: (l: string) => void): Promise<ModuloResultado> {
  const p = previas.get(host);
  if (p === undefined || p.previa.commit !== commit || Date.now() - p.em > PREVIA_VALE_MS) throw new Error("a prévia venceu; peça a prévia de novo antes de instalar");
  const v = p.previa; const id = v.modulo.id;
  if (v.substitui !== null && substituir !== true) throw new Error(`confirme a troca: este módulo substitui ${v.substitui.rotulo}`);
  const b = await garantirRepo(v.url, v.commit);
  if (!b.ok) throw new Error(fraseRepo(b));
  const log1: string[] = [];
  if (v.substitui !== null) {
    onLine?.(`desinstalando ${v.substitui.rotulo}${v.substitui.repositorio !== null ? ` (de ${v.substitui.repositorio})` : ""}; os dados ficam`);
    // O que a máquina tem com este id agora, com a ficha neste computador ou sem ela (outro computador pode ter posto
    // um fork no lugar depois da prévia): ligado, o desinstalar.sh dele roda antes. Sem ele rodar, nada é trocado.
    if (moduloLigadoNaListagem(await listarAgora(host), id) === true) {
      let r: ModuloResultado;
      try { r = await desligarModulo(host, id, onLine); }
      catch (e) { return { ok: false, log: [`não desinstalei ${v.substitui.rotulo} (${motivo(e)}); nada foi trocado`] }; }
      log1.push(...r.log);
      if (!r.ok) return { ok: false, log: [...log1, `não desinstalei ${v.substitui.rotulo}; nada foi trocado`] };
    }
  }
  const antes = await origemImportada(host, id).catch(() => null);
  const r = await runSsh(host, `${origemSh(id, { url: v.url, commit: v.commit, em: new Date().toISOString() })}\n`, 30_000);
  if (!r.stdout.includes("ORIGEM=ok")) {
    // Na troca, o desinstalador do antigo já rodou: a pessoa precisa saber que ele saiu e que os dados ficaram.
    const ja = v.substitui !== null && log1.length > 0 ? ` ${v.substitui.rotulo} já tinha sido desinstalado (os dados dele ficaram); religue-o em Módulos ou tente importar de novo.` : "";
    throw new Error(`não gravei a origem do módulo na máquina: ${lastLine(r)}.${ja}`);
  }
  esquecerImportados(host);
  previas.delete(host);
  // A cópia do commit anterior deste módulo (atualização ou fork trocado) não serve mais a esta máquina. Ela é
  // compartilhada pelas máquinas deste Mac, mas é refeita sob demanda: outra máquina ainda nesse commit a baixa de novo
  // ao listar ou ao agir (lerImportados, localizarLendo).
  if (antes !== null && (antes.commit !== v.commit || antes.url !== v.url)) void apagarCopia(antes.url, antes.commit).catch(() => undefined);
  const acao = v.substitui !== null ? "modulo.importar" : r.stdout.includes("ERA=1") ? "modulo.atualizar" : "modulo.importar";
  log(`[modulos] ${host}: ${id} importado de ${v.repositorio} (${v.commit.slice(0, 7)})${v.substitui !== null ? ` no lugar de ${v.substitui.repositorio ?? "um produto"}` : ""}`);
  void registrar(host, acao, id, `${v.repositorio}, commit ${v.commit.slice(0, 7)}${v.substitui !== null ? `, no lugar de ${v.substitui.repositorio ?? "um módulo de produto"}` : ""}`);
  const vista = (await listarModulos(host)).find((l) => l.produto === IMPORTADOS)?.modulos.find((m) => m.id === id);
  const faltam = v.modulo.credenciais.filter((c) => !(vista?.estado.preenchidas ?? []).includes(c.chave));
  if (faltam.length > 0) return { ok: true, log: [...log1, `✓ ${v.modulo.rotulo} importado (commit ${v.commit.slice(0, 7)}). Para ligar, preencha: ${faltam.map((c) => c.rotulo).join(", ")}`] };
  const l = await ligarModulo(host, id, onLine);
  return { ok: l.ok, log: [...log1, `✓ ${v.modulo.rotulo} importado (commit ${v.commit.slice(0, 7)})`, ...l.log] };
}

/** Remove o módulo importado: desinstalar.sh (se ligado), o origem.json e a cópia neste computador. Os dados ficam. */
export async function moduloRemover(host: string, id: string, onLine?: (l: string) => void): Promise<ModuloResultado> {
  // A listagem vem antes de tudo: a origem e o "ligado" são os que a máquina tem agora, e não os da página que a
  // pessoa tinha aberta (outro computador pode ter atualizado ou religado o módulo depois).
  const listas = await listarAgora(host);
  const o = await origemImportada(host, id);
  if (o === null) throw new Error("esse módulo não foi importado pelo link nesta máquina");
  const vista = listas.find((l) => l.produto === IMPORTADOS)?.modulos.find((m) => m.id === id);
  const out: string[] = [];
  // Ligado na máquina, com a ficha neste computador ou sem ela (a cópia do repositório não está aqui): o desinstalar.sh
  // roda antes. Sem conseguir rodá-lo, o módulo fica como está: o sem ficha era dado por desligado, e saía da máquina
  // com os serviços dele no ar.
  if (moduloLigadoNaListagem(listas, id) === true) {
    let r: ModuloResultado;
    try { r = await desligarModulo(host, id, onLine); }
    catch (e) { return { ok: false, log: [`não removi ${vista?.rotulo ?? id}, ligado nesta máquina: o desinstalar.sh dele não rodou (${motivo(e)}); o módulo continua importado`] }; }
    out.push(...r.log);
    if (!r.ok) return { ok: false, log: [...out, "o desinstalar.sh falhou; o módulo continua importado"] };
  }
  const r = await runSsh(host, `${removerOrigemSh(id)}\n`, 30_000);
  if (!r.stdout.includes("OK=1")) throw new Error(r.stdout.includes("ERRO=ausente") ? "esse módulo não está mais importado nesta máquina" : `não deu para remover: ${lastLine(r)}`);
  esquecerImportados(host);
  // A cópia é deste Mac, compartilhada pelas máquinas; outra máquina no mesmo commit a baixa de novo quando precisar.
  await apagarCopia(o.url, o.commit).catch(() => undefined);
  log(`[modulos] ${host}: ${id} (importado de ${o.repositorio}) removido`);
  void registrar(host, "modulo.remover", id, o.repositorio);
  return { ok: true, log: [...out, `✓ ${vista?.rotulo ?? id} removido desta máquina. Os dados dele ficam; importar de novo volta com eles.`] };
}
