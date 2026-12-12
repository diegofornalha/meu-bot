/**
 * Recursos do app (docs/guia/recursos.md), parte pura do processo principal: o `recurso.json`, o registro do que o
 * código de um recurso declara no `ativar` (canais e inscrições no Navegador), o despacho do canal IPC único
 * `recurso:invoke` e a conta de quem ativar e encerrar quando a pessoa liga ou desliga. Sem Electron: testável com
 * node --test. Quem carrega o código é o recursos.ts; o contrato está em src/shared/ipc/recurso.ts.
 */
import type { IdDaAba, RecursoApiVersao, RecursoHandler, RecursoManifesto, RespostaDaAba, TipoDeResposta } from "../../shared/ipc";
import { NOME_DE_CANAL_RE } from "../extensao/extensao-core";

/** A versão do contrato que este core fala (amarrada ao tipo `RecursoApiVersao`). */
export const RECURSO_API: RecursoApiVersao = 1;
/** Id de um recurso: vira nome de pasta dentro do asar, chave em settings.json e parte do nome de um canal. */
export const ID_DE_RECURSO_RE = /^[a-z][a-z0-9-]{1,30}$/;
export const TIPOS_DE_RESPOSTA: readonly TipoDeResposta[] = ["media", "xhr"];

export const ERRO_RECURSO_DESCONHECIDO = "este app não tem esse recurso";
export const ERRO_RECURSO_DESLIGADO = "esse recurso está desligado (Configurações › Recursos)";
export const ERRO_RECURSO_NAO_CARREGOU = "esse recurso não carregou (veja o log do app)";

const texto = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() !== "" && v.length <= max ? v.trim() : null);

/** Lê um `recurso.json` (qualquer JSON): o manifesto conferido, ou o que está errado nele. */
export function parseManifesto(raw: unknown): { ok: true; manifesto: RecursoManifesto } | { ok: false; erro: string } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, erro: "recurso.json tem de ser um objeto" };
  const o = raw as Record<string, unknown>;
  if (typeof o["id"] !== "string" || !ID_DE_RECURSO_RE.test(o["id"])) return { ok: false, erro: 'recurso.json: "id" em minúsculas, dígitos e hífen, começando por letra (2 a 31 caracteres)' };
  if (o["api"] !== RECURSO_API) return { ok: false, erro: `recurso.json: "api" tem de ser ${RECURSO_API} (a versão do contrato deste core); veio ${JSON.stringify(o["api"])}` };
  const rotulo = texto(o["rotulo"], 60), descricao = texto(o["descricao"], 300), versao = texto(o["versao"], 40);
  if (rotulo === null) return { ok: false, erro: 'recurso.json: falta "rotulo" (até 60 caracteres)' };
  if (descricao === null) return { ok: false, erro: 'recurso.json: falta "descricao" (até 300 caracteres)' };
  if (versao === null) return { ok: false, erro: 'recurso.json: falta "versao"' };
  return { ok: true, manifesto: { id: o["id"], api: RECURSO_API, rotulo, descricao, versao } };
}

/** O que um recurso declarou no `ativar`. */
export interface RegistroDeRecurso {
  canal(nome: string, handler: RecursoHandler): void;
  aoResponder(tipos: readonly TipoDeResposta[], ouvinte: (r: RespostaDaAba) => void): void;
  aoNavegar(ouvinte: (aba: IdDaAba) => void): void;
  aoFechar(ouvinte: (aba: IdDaAba) => void): void;
  /** Fim do `ativar`: daqui em diante nada mais é registrado. */
  fechar(): void;
  handler(nome: string): RecursoHandler | undefined;
  nomes(): string[];
  /** Os tipos de resposta que este recurso acompanha (sem repetição, na ordem de TIPOS_DE_RESPOSTA). */
  tipos(): TipoDeResposta[];
  /** Entrega aos ouvintes; o que um deles lança vai para `erro` e não impede os outros. */
  entregarResposta(r: RespostaDaAba, erro: (e: unknown) => void): void;
  entregarNavegou(aba: IdDaAba, erro: (e: unknown) => void): void;
  entregarFechou(aba: IdDaAba, erro: (e: unknown) => void): void;
}

export function criarRegistroDeRecurso(): RegistroDeRecurso {
  // Map, não objeto: um canal chamado "constructor" ou "__proto__" não acha nada herdado.
  const canais = new Map<string, RecursoHandler>();
  const respostas: { tipos: ReadonlySet<TipoDeResposta>; ouvinte: (r: RespostaDaAba) => void }[] = [];
  const navegou: ((aba: IdDaAba) => void)[] = [];
  const fechou: ((aba: IdDaAba) => void)[] = [];
  let aberto = true;
  const exigeAberto = (o: string): void => { if (!aberto) throw new Error(`${o} só pode ser chamado durante o ativar`); };
  const exigeFuncao = (o: string, f: unknown): void => { if (typeof f !== "function") throw new Error(`${o}: falta o ouvinte`); };
  const chamar = <T>(fs: readonly ((v: T) => void)[], v: T, erro: (e: unknown) => void): void => { for (const f of fs) { try { f(v); } catch (e) { erro(e); } } };
  return {
    canal(nome, handler) {
      exigeAberto("canal()");
      if (typeof nome !== "string" || !NOME_DE_CANAL_RE.test(nome)) throw new Error(`nome de canal inválido (${JSON.stringify(nome)}): use minúsculas, dígitos e hífen, começando por letra, até 41 caracteres`);
      if (typeof handler !== "function") throw new Error(`canal "${nome}": falta o handler`);
      if (canais.has(nome)) throw new Error(`canal "${nome}" registrado duas vezes`);
      canais.set(nome, handler);
    },
    aoResponder(tipos, ouvinte) {
      exigeAberto("navegador.aoResponder()");
      exigeFuncao("navegador.aoResponder()", ouvinte);
      if (!Array.isArray(tipos) || tipos.length === 0 || tipos.some((t) => !TIPOS_DE_RESPOSTA.includes(t as TipoDeResposta))) throw new Error(`navegador.aoResponder(): tipos aceitos: ${TIPOS_DE_RESPOSTA.join(", ")}`);
      respostas.push({ tipos: new Set(tipos as TipoDeResposta[]), ouvinte });
    },
    aoNavegar(ouvinte) { exigeAberto("navegador.aoNavegar()"); exigeFuncao("navegador.aoNavegar()", ouvinte); navegou.push(ouvinte); },
    aoFechar(ouvinte) { exigeAberto("navegador.aoFechar()"); exigeFuncao("navegador.aoFechar()", ouvinte); fechou.push(ouvinte); },
    fechar() { aberto = false; },
    handler: (nome) => canais.get(nome),
    nomes: () => [...canais.keys()],
    tipos: () => TIPOS_DE_RESPOSTA.filter((t) => respostas.some((r) => r.tipos.has(t))),
    entregarResposta(r, erro) { chamar(respostas.filter((x) => x.tipos.has(r.tipo)).map((x) => x.ouvinte), r, erro); },
    entregarNavegou(aba, erro) { chamar(navegou, aba, erro); },
    entregarFechou(aba, erro) { chamar(fechou, aba, erro); },
  };
}

/** Em que pé está um recurso que o app leva: o que o `recurso:invoke` precisa saber para despachar ou recusar. */
export type EstadoDoRecurso =
  | { kind: "desligado" }
  | { kind: "falhou" }
  | { kind: "ativo"; registro: RegistroDeRecurso };

/**
 * O despacho do `recurso:invoke`. O payload vem da janela: nada nele é confiável além do formato conferido aqui; a
 * máquina vem de quem chamou. Recusa (lançando, como todo handler IPC do app) o recurso que o app não tem, o que está
 * desligado, o que não carregou e o canal que ninguém registrou. O payload em si vai cru ao handler: validar é dele.
 */
export async function despacharRecursoInvoke(estadoDe: (id: string) => EstadoDoRecurso | undefined, maquina: string, raw: unknown): Promise<unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("recurso:invoke: payload inválido");
  const { recurso, nome, payload } = raw as { recurso?: unknown; nome?: unknown; payload?: unknown };
  if (typeof recurso !== "string" || !ID_DE_RECURSO_RE.test(recurso)) throw new Error("recurso:invoke: id de recurso inválido");
  if (typeof nome !== "string" || !NOME_DE_CANAL_RE.test(nome)) throw new Error("recurso:invoke: nome de canal inválido");
  const estado = estadoDe(recurso);
  if (estado === undefined) throw new Error(ERRO_RECURSO_DESCONHECIDO);
  if (estado.kind === "desligado") throw new Error(ERRO_RECURSO_DESLIGADO);
  if (estado.kind === "falhou") throw new Error(ERRO_RECURSO_NAO_CARREGOU);
  const handler = estado.registro.handler(nome);
  if (handler === undefined) throw new Error(`recurso:invoke: o recurso ${recurso} não tem o canal "${nome}"`);
  return handler({ maquina }, payload);
}

/**
 * Quem ativar e quem encerrar para o estado bater com a escolha da pessoa. `presentes` = os recursos que este app
 * leva; `ligados` = os que ela ligou (ids que o app não leva são ignorados: o settings.json pode vir de outro app);
 * `tentados` = os que já foram ativados ou já falharam nesta abertura (o que falhou não é tentado de novo sozinho:
 * só desligando e ligando).
 */
export function decidirRecursos(presentes: readonly string[], ligados: readonly string[], tentados: readonly string[]): { ativar: string[]; encerrar: string[] } {
  const quer = new Set(ligados), ja = new Set(tentados);
  return { ativar: presentes.filter((id) => quer.has(id) && !ja.has(id)), encerrar: presentes.filter((id) => !quer.has(id) && ja.has(id)) };
}

/** `caminho` está dentro de uma das `pastas`? (Os caminhos já vêm resolvidos, com o separador da plataforma.) */
export function dentroDe(caminho: string, pastas: readonly string[], sep: string): boolean {
  return pastas.some((p) => p !== "" && caminho.startsWith(p.endsWith(sep) ? p : p + sep));
}
