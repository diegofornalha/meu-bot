/**
 * Recursos do app (docs/guia/recursos.md), parte pura do processo principal: o `recurso.json`, o registro do que o
 * código de um recurso declara no `ativar` (canais e inscrições no Navegador), o despacho do canal IPC único
 * `recurso:invoke` e a conta de quem ativar e encerrar quando a pessoa liga ou desliga. Sem Electron: testável com
 * node --test. Quem carrega o código é o recursos.ts; o contrato está em src/shared/ipc/recurso.ts.
 */
import type { AdicionalDoRecurso, IdDaAba, RecursoApiVersao, RecursoHandler, RecursoManifesto, RespostaDaAba, TipoDeResposta } from "../../shared/ipc";
import { ADICIONAIS_DO_APP, regraDoAdicional } from "../../shared/adicionais";
import { NOME_DE_CANAL_RE } from "../extensao/extensao-core";

/** As versões do contrato que este core fala (amarradas ao tipo `RecursoApiVersao`): nenhuma tirou nada da anterior. */
export const APIS_DE_RECURSO: readonly RecursoApiVersao[] = [1, 2, 3];
/** A primeira versão em que o recurso pode ser um adicional (o campo `adicional` do manifesto). */
const API_DO_ADICIONAL: RecursoApiVersao = 2;
/** Id de um recurso: vira nome de pasta dentro do asar, chave em settings.json e parte do nome de um canal. */
export const ID_DE_RECURSO_RE = /^[a-z][a-z0-9-]{1,30}$/;
/** O nome de um ícone do app (src/renderer/lib/icones.ts). Se a lista de lá tem esse nome, quem confere é a janela. */
const NOME_DE_ICONE_RE = /^[a-z][a-z0-9-]{0,40}$/;
export const TIPOS_DE_RESPOSTA: readonly TipoDeResposta[] = ["media", "xhr"];

export const ERRO_RECURSO_DESCONHECIDO = "este app não tem esse recurso";
export const ERRO_RECURSO_DESLIGADO = "esse recurso está desligado (Configurações › Recursos)";
export const ERRO_RECURSO_NAO_CARREGOU = "esse recurso não carregou (veja o log do app)";
export const ERRO_RECURSO_E_ADICIONAL = "esse recurso é um adicional: instala, liga e desliga no cartão dele, na página Módulos";

const texto = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() !== "" && v.length <= max ? v.trim() : null);

/**
 * O campo `adicional` do `recurso.json`: o add-on tem de ser um da tabela do core, que é quem diz quem o tem, e o
 * recurso (`id`) tem de ser o que a tabela dá a esse add-on: outro recurso não se passa por ele.
 */
function parseAdicional(raw: unknown, id: string): { ok: true; adicional: AdicionalDoRecurso } | { ok: false; erro: string } {
  const onde = 'recurso.json, "adicional"';
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, erro: `${onde}: tem de ser um objeto com addon, icone, area, genero, falta, ligado, desligado e venda` };
  const a = raw as Record<string, unknown>;
  const regra = regraDoAdicional(a["addon"]);
  if (regra === null) return { ok: false, erro: `${onde}: "addon" tem de ser um adicional da tabela do core (src/shared/adicionais.ts: ${ADICIONAIS_DO_APP.map((r) => r.addon).join(", ")}); veio ${JSON.stringify(a["addon"])}` };
  if (regra.recurso !== id) return { ok: false, erro: `${onde}: o adicional ${regra.addon} é do recurso "${regra.recurso}" (src/shared/adicionais.ts); este se chama "${id}"` };
  if (typeof a["icone"] !== "string" || !NOME_DE_ICONE_RE.test(a["icone"])) return { ok: false, erro: `${onde}: "icone" é o nome de um ícone do app, em minúsculas, dígitos e hífen` };
  const area = texto(a["area"], 40), falta = texto(a["falta"], 200), ligado = texto(a["ligado"], 200), desligado = texto(a["desligado"], 200), venda = texto(a["venda"], 300);
  if (area === null) return { ok: false, erro: `${onde}: falta "area" (até 40 caracteres: onde o adicional age, como "Conversa")` };
  if (a["genero"] !== "o" && a["genero"] !== "a") return { ok: false, erro: `${onde}: "genero" é "o" ou "a" (a concordância de "Incluído" e "Assinado" no cartão)` };
  if (falta === null) return { ok: false, erro: `${onde}: falta "falta" (até 200 caracteres: a frase do cartão quando o módulo ainda não está na máquina)` };
  if (ligado === null) return { ok: false, erro: `${onde}: falta "ligado" (até 200 caracteres: a frase do cartão com o módulo ligado na máquina)` };
  if (desligado === null) return { ok: false, erro: `${onde}: falta "desligado" (até 200 caracteres: a frase do cartão com o módulo desligado)` };
  if (venda === null) return { ok: false, erro: `${onde}: falta "venda" (até 300 caracteres: o que muda para quem assina, antes do preço)` };
  return { ok: true, adicional: { addon: regra.addon, icone: a["icone"], area, genero: a["genero"], falta, ligado, desligado, venda } };
}

/** Lê um `recurso.json` (qualquer JSON): o manifesto conferido, ou o que está errado nele. */
export function parseManifesto(raw: unknown): { ok: true; manifesto: RecursoManifesto } | { ok: false; erro: string } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, erro: "recurso.json tem de ser um objeto" };
  const o = raw as Record<string, unknown>;
  if (typeof o["id"] !== "string" || !ID_DE_RECURSO_RE.test(o["id"])) return { ok: false, erro: 'recurso.json: "id" em minúsculas, dígitos e hífen, começando por letra (2 a 31 caracteres)' };
  const api = APIS_DE_RECURSO.find((v) => v === o["api"]);
  if (api === undefined) return { ok: false, erro: `recurso.json: "api" tem de ser ${APIS_DE_RECURSO.join(" ou ")} (as versões do contrato deste core); veio ${JSON.stringify(o["api"])}` };
  const rotulo = texto(o["rotulo"], 60), descricao = texto(o["descricao"], 300), versao = texto(o["versao"], 40);
  if (rotulo === null) return { ok: false, erro: 'recurso.json: falta "rotulo" (até 60 caracteres)' };
  if (descricao === null) return { ok: false, erro: 'recurso.json: falta "descricao" (até 300 caracteres)' };
  if (versao === null) return { ok: false, erro: 'recurso.json: falta "versao"' };
  const manifesto: RecursoManifesto = { id: o["id"], api, rotulo, descricao, versao };
  if (o["adicional"] === undefined) return { ok: true, manifesto };
  // Calado, o campo viraria um recurso comum, com interruptor em Configurações e sem o portão do add-on: recusa.
  if (api < API_DO_ADICIONAL) return { ok: false, erro: `recurso.json: "adicional" pede "api": ${API_DO_ADICIONAL} (o manifesto diz ${api})` };
  const a = parseAdicional(o["adicional"], manifesto.id);
  return a.ok ? { ok: true, manifesto: { ...manifesto, adicional: a.adicional } } : a;
}

/**
 * O repositório de um adicional leva também o módulo dele (o padrão do Tema, 29 dez 2026): um `modulos.json` com um
 * módulo só, de `produto` igual ao add-on e com o id que a tabela do core espera. O cartão instala esse módulo pelo
 * link do repositório e depois procura esse id na máquina: com outro id, ele diria "Falta instalar" para sempre.
 * `modulos` é o `modulos.json` já lido pelo leitor do app (modulos-core.ts › parseManifesto). Devolve o que está
 * errado, ou null. Quem chama é o empacotamento (scripts/recursos.mjs): o app aberto não vê o repositório.
 */
export function erroNoModuloDoAdicional(adicional: Pick<AdicionalDoRecurso, "addon">, modulos: { produto: string; modulos: readonly { id: string }[]; repos: readonly unknown[] }): string | null {
  const regra = regraDoAdicional(adicional.addon);
  if (regra === null) return `o adicional ${adicional.addon} não está na tabela do core (src/shared/adicionais.ts)`;
  if (modulos.repos.length > 0 || modulos.modulos.length !== 1) return "o repositório de um adicional leva um módulo só, com a pasta dele (é o que o importar pelo link aceita)";
  if (modulos.produto !== regra.addon) return `"produto" tem de ser o add-on do adicional, ${regra.addon}; veio ${JSON.stringify(modulos.produto)}`;
  const id = modulos.modulos[0]!.id;
  if (id !== regra.modulo) return `o módulo do adicional ${regra.addon} se chama "${regra.modulo}" (src/shared/adicionais.ts); este se chama "${id}"`;
  return null;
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
 * Os recursos que têm de estar rodando no processo principal. O comum, quando a pessoa o ligou em Configurações ›
 * Recursos. O que é um adicional, quando a conta tem o add-on dele e o módulo está ligado em alguma máquina (`ativo`,
 * src/main/licenca/adicional-core.ts › adicionalRodaNoApp): a lista de Configurações não o liga nem desliga, nem com
 * o id dele escrito à mão no settings.json. Em que janela ele roda é outra pergunta, de cada máquina.
 */
export function recursosQueRodam(presentes: readonly Pick<RecursoManifesto, "id" | "adicional">[], ligadosEmConfiguracoes: readonly string[], ativo: (addon: string) => boolean): string[] {
  return presentes.filter((m) => (m.adicional === undefined ? ligadosEmConfiguracoes.includes(m.id) : ativo(m.adicional.addon))).map((m) => m.id);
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

/**
 * O que as janelas já sabem dos recursos: o retrato do último aviso (`marcar`), e se o de agora é outro (`mudou`).
 * Compara com o que foi avisado, e não com o estado de um instante antes: quem anota a mudança (o módulo de um
 * adicional ligado numa máquina) mexe no estado antes de pedir a conferência, e o "antes" lido dentro dela já vinha
 * com a mudança que a provocou. Com o adicional ativo por causa de uma máquina, a janela de outra ficava sem saber
 * que o módulo dele tinha sido ligado ou desligado nela, até ser reaberta.
 */
export interface AnuncioDosRecursos {
  /** O retrato de agora é diferente do que as janelas receberam por último? */
  mudou(): boolean;
  /** As janelas estão recebendo o retrato de agora (ou o app acabou de abrir: a janela que abrir lê a lista). */
  marcar(): void;
}
export function criarAnuncio(retrato: () => string): AnuncioDosRecursos {
  let avisado: string | null = null;
  return { mudou: () => retrato() !== avisado, marcar: () => { avisado = retrato(); } };
}

/** `caminho` está dentro de uma das `pastas`? (Os caminhos já vêm resolvidos, com o separador da plataforma.) */
export function dentroDe(caminho: string, pastas: readonly string[], sep: string): boolean {
  return pastas.some((p) => p !== "" && caminho.startsWith(p.endsWith(sep) ? p : p + sep));
}
