/**
 * Adicionais que seguem o padrão do Tema pelo chat (a tabela de src/shared/adicionais.ts), o estado
 * deles nesta janela: quais recursos deste app são adicionais e, de cada um, o direito da conta e se o módulo estava
 * ligado nesta máquina, ou a oferta. O cartão de cada um na página Módulos (bloco Adicionais) desenha a partir daqui e
 * da lista de módulos da própria página; o main confere a conta e anota os módulos de cada máquina
 * (src/main/licenca/adicional.ts). Um caminho só para todos: antes cada adicional tinha o arquivo dele.
 *
 * Instalar, ligar e desligar não passam por aqui: são do módulo, pela página Módulos. E quem monta e desmonta o
 * código do recurso é o carregador (./recursos.ts), pela mesma lista: este arquivo só guarda o que o cartão mostra.
 */
import type { AdicionalEstado, ModuloAssinarResultado, RecursoInfo } from "../../shared/ipc";

/** Os recursos deste app que são adicionais (os comuns ficam em Configurações › Recursos). */
let recursos: readonly RecursoInfo[] = [];
/** Já chegou alguma lista: a primeira leitura, se responder depois de um `recursos:mudou`, é mais velha e não vale. */
let chegou = false;
const estados = new Map<string, AdicionalEstado>();
const ouvintes: (() => void)[] = [];

/** Os adicionais que este app leva, na ordem do pacote. */
export const adicionaisDeRecurso = (): readonly RecursoInfo[] => recursos;
/** O estado lido por último (null = ainda não chegou: o cartão espera para aparecer). */
export const estadoDoAdicional = (addon: string): AdicionalEstado | null => estados.get(addon) ?? null;
/**
 * O adicional vale nesta janela agora? É o que o processo principal diz na lista dos recursos: o direito (da conta ou
 * da licença desta máquina) e o módulo dele ligado nela. É a pergunta do que o core faz por um adicional sem código de
 * janela para levar (a linha de uso da Status line). Antes de a lista chegar, não vale.
 */
export const adicionalLigado = (addon: string): boolean => recursos.some((r) => r.adicional?.addon === addon && r.ligado);
/** O cartão da página Módulos repinta quando a lista ou um estado muda (compra conferida, módulo ligado, troca de conta). */
export function aoMudarAdicionais(fn: () => void): void { ouvintes.push(fn); }

function avisar(): void {
  for (const fn of ouvintes) fn();
}

/** Lê o estado de novo (sem reler a conta na API). `fresco`: a licença desta máquina acabou de mudar. */
export async function relerAdicional(addon: string, fresco = false): Promise<AdicionalEstado | null> {
  try { estados.set(addon, await window.meuBot.adicionalEstado(addon, fresco)); avisar(); } catch { /* sem resposta: fica o último */ }
  return estadoDoAdicional(addon);
}
/** "Já assinei: conferir" e a espera do pagamento: relê a conta na API. */
export async function conferirAdicional(addon: string): Promise<AdicionalEstado> {
  const e = await window.meuBot.adicionalConferir(addon);
  estados.set(addon, e);
  avisar();
  return e;
}
export const assinarAdicional = (addon: string): Promise<ModuloAssinarResultado> => window.meuBot.adicionalAssinar(addon);

const relerTodos = (fresco = false): void => { for (const r of recursos) if (r.adicional !== null) void relerAdicional(r.adicional.addon, fresco); };
/**
 * A janela releu a licença desta máquina e ela veio diferente (o admin aplicou ou tirou o plano com o app aberto): os
 * adicionais que valem por ela são lidos de novo, na máquina. `fresco` = false na primeira leitura da janela, que não
 * é mudança: vale o que o processo principal leu há pouco. Quem chama é a releitura da licença (licenca/licenca.ts).
 */
export function licencaDaMaquinaMudou(fresco = true): void { relerTodos(fresco); }

/**
 * A lista chegou (na abertura, ou porque algo mudou: a conta, ou o módulo de um adicional ligado, desligado ou
 * removido nesta máquina). O estado de cada um é lido de novo: é ele que diz se o módulo estava ligado aqui.
 */
function guardar(infos: readonly RecursoInfo[]): void {
  chegou = true;
  recursos = infos.filter((i) => i.adicional !== null);
  relerTodos();
  avisar();
}

/** Liga a leitura da lista e as releituras do estado; o renderer.ts chama uma vez, só no app com conversa. */
export function ligarAdicionais(): void {
  window.meuBot.on("recursos:mudou", guardar);
  window.meuBot.on("conta:changed", () => { relerTodos(); });
  // A licença desta máquina mudou: o adicional que vale por ela (a regra `maquina`) é lido de novo na máquina.
  window.meuBot.on("license:changed", () => { relerTodos(true); });
  void window.meuBot.recursosLista().then((infos) => { if (!chegou) guardar(infos); }).catch(() => { /* sem a lista: o bloco Adicionais segue sem os cartões dos recursos */ });
}
