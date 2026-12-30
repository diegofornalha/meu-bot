/**
 * Adicionais do app que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts), lado do main: o direito e as
 * máquinas que o carregador dos recursos consulta (src/main/recursos/recursos.ts), o estado que o cartão da página
 * Módulos lê, o "Assinar", a releitura da conta depois da compra e a anotação de em que máquina o módulo de cada um
 * está ligado. Um caminho só para todos: antes cada adicional tinha os três canais dele (`fila:estado`,
 * `fila:assinar`, `fila:conferir`). A regra pura está em adicional-core.ts.
 *
 * O direito vale pela licença da conta (`licencaDaConta`), sem "Liberar na máquina"; a regra que diz `maquina`
 * aceita também a licença da máquina da janela, lida quando ela pergunta. O módulo é da máquina: a pessoa
 * o importa do repositório do adicional (Módulos › Meus módulos, pelo "Instalar" do cartão), e o app anota o que cada
 * máquina disse por último: na listagem dos módulos dela, como faz com o Tema pelo chat
 * (src/main/tema/tema-adicional.ts), e numa leitura só disso quando a janela dela abre (`lerModulosNaAbertura`).
 */
import type { AdicionalEstado, LicenseView, ModuloAssinarResultado, ModulosLista } from "../../shared/ipc";
import { ADICIONAIS_DO_APP, regraDoAdicional, regraDoModulo, type RegraDoAdicional } from "../../shared/adicionais";
import { hostsDoAdicional, isValidHost, setAdicionalHost } from "../app/settings";
import { caps } from "../app/variant";
import { atualizarConta, contaView } from "../conta/conta";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { modulosLigados } from "../modulos/modulos";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { adicionalRodaNaMaquina, criarDireitosPelaMaquina, criarEsperaDoTurno, criarImportacoes, criarLeituraDaLicenca, criarLeituraDosModulos, direitoAoAdicional, direitoPelaMaquina, moduloLigadoNasListas, type DireitoAoAdicional } from "./adicional-core";
import { acessoAddonNaLicenca, proOk, testeOk } from "./licenca";
import { lerLicenca, licencaDaConta } from "./licenca-maquina";

const SEM_ADICIONAL = "este app não tem esse adicional";
/** A regra do add-on que a janela pediu; o que não é um adicional da tabela é recusado (o payload vem da janela). */
function regraOuRecusa(addon: unknown): RegraDoAdicional {
  const regra = regraDoAdicional(addon);
  if (regra === null) throw new Error(SEM_ADICIONAL);
  return regra;
}

/**
 * Este app leva o recurso deste adicional? Quem sabe é o carregador (recursos/recursos.ts), que acha os recursos do
 * pacote na abertura e responde por aqui. Sem o recurso a janela não tem o cartão nem o que ele liga, e o que o core
 * faz pelo adicional também não vale: os dois lados respondem pelo mesmo pacote. Enquanto o carregador não disse, o
 * app não leva nenhum.
 */
let levaORecurso: (addon: string) => boolean = () => false;
export function aoPerguntarPeloRecurso(fn: (addon: string) => boolean): void { levaORecurso = fn; }

/** O direito pela conta guardada neste Mac: sem rede e sem esperar (o carregador dos recursos o consulta a cada mudança). */
export function direitoDoAdicional(regra: RegraDoAdicional): DireitoAoAdicional {
  const conta = contaView().conta, lic = licencaDaConta();
  return direitoAoAdicional(regra, acessoAddonNaLicenca(lic, regra.addon), conta?.licenca.semPrazo === true, lic !== null && testeOk(lic.license), lic !== null && proOk(lic.license));
}

/*
 * ---------- a licença da máquina (regra `maquina`) ----------
 * Quem recebeu o plano do admin, máquina por máquina, não tem o adicional na conta: tem na licença da máquina. O app a
 * lê quando a janela dela pergunta pelo adicional, guarda o que ela disse, e o direito de cada janela soma os dois.
 */
const chaveDaMaquina = (regra: RegraDoAdicional, host: string): string => `${regra.addon}\n${host}`;
const partesDaChave = (chave: string): [addon: string, host: string] => { const i = chave.indexOf("\n"); return [chave.slice(0, i), chave.slice(i + 1)]; };
/**
 * Quem tem o direito pela licença da máquina: a licença que cada uma disse por último, por `add-on\nmáquina`. O que
 * fica guardado é a licença, e o direito sai dela na hora de cada pergunta: ela também vence pelo relógio, sem evento
 * nenhum, e um "sim" guardado seguiria valendo depois da data (adicional-core.ts › criarDireitosPelaMaquina).
 */
const pelaMaquina = criarDireitosPelaMaquina<LicenseView>((chave, view, now) => {
  const [addon, host] = partesDaChave(chave), regra = regraDoAdicional(addon), c = caps();
  return regra === null ? false : direitoPelaMaquina(regra, view, host, c.planoExigido, c.produto, now);
}, () => Date.now());
/** Quem confere os recursos de novo quando a licença de uma máquina muda o direito de alguém (o carregador: recursos.ts). */
let aoMudarDireito: () => void = () => undefined;
export function aoMudarDireitoDaMaquina(fn: () => void): void { aoMudarDireito = fn; }

/** O direito na janela desta máquina: o da conta, que vale em todas, ou o que a licença que ela disse por último dá agora. */
export function direitoNaMaquina(regra: RegraDoAdicional, host: string): DireitoAoAdicional {
  const d = direitoDoAdicional(regra);
  return !d.liberado && pelaMaquina.tem(chaveDaMaquina(regra, host)) ? { liberado: true, incluido: false, pelaMaquina: true } : d;
}
/** As máquinas em que a licença delas dá o direito a este adicional agora (para o carregador notar a mudança). */
export const maquinasComLicenca = (regra: RegraDoAdicional): readonly string[] => pelaMaquina.chaves().map(partesDaChave).filter(([addon]) => addon === regra.addon).map(([, host]) => host);

/** De quanto em quanto tempo o app confere se a licença de alguma máquina venceu pelo relógio: ela não avisa. */
const CONFERE_VENCIMENTO_MS = 60_000;
let vigia: ReturnType<typeof setInterval> | null = null;
/**
 * Avisa o carregador do que virou desde o último aviso: a licença lida que passou a dar (ou deixou de dar) o direito,
 * e a que venceu pelo relógio com o app aberto. Roda depois de cada leitura e, enquanto a licença de alguma máquina dá
 * o direito, de minuto em minuto (sem nenhuma, a conferência para). Não lança.
 */
export function conferirDireitosDasMaquinas(): void {
  const viradas = pelaMaquina.mudancas();
  for (const v of viradas) { const [addon, host] = partesDaChave(v.chave); log(`[adicional ${addon}] ${host}: a licença da máquina ${v.tem ? "dá" : "não dá mais"} o direito`); }
  if (pelaMaquina.vazio()) { if (vigia !== null) { clearInterval(vigia); vigia = null; } }
  else if (vigia === null) { vigia = setInterval(conferirDireitosDasMaquinas, CONFERE_VENCIMENTO_MS); vigia.unref(); }
  if (viradas.length === 0) return;
  try { aoMudarDireito(); } catch (e) { log(`[adicional] não conferi os recursos depois de a licença de uma máquina mudar: ${e instanceof Error ? e.message : String(e)}`); }
}

/**
 * A leitura da licença de uma máquina: guarda o que ela disse para cada adicional de regra `maquina` e avisa o
 * carregador quando o direito de alguém mudou. A máquina que não respondeu não muda nada. Quando ler (uma leitura de cada vez, a de
 * há pouco vale, o pedido fresco) é regra pura: adicional-core.ts › criarLeituraDaLicenca.
 */
const lerLicencaDe = criarLeituraDaLicenca({
  agora: () => Date.now(),
  ler: async (host) => {
    const view = await lerLicenca(host).catch(() => null);
    if (view === null) return false;
    for (const regra of ADICIONAIS_DO_APP) if (regra.maquina === true) pelaMaquina.anotar(chaveDaMaquina(regra, host), view);
    conferirDireitosDasMaquinas();
    return true;
  },
});
/**
 * A janela desta máquina perguntou por um adicional de regra `maquina`: lê a licença dela. Só na máquina por SSH (em
 * Este Mac a licença é a da conta) e só quando alguém depende disso (algum adicional que a conta não dá). `fresco`: a
 * licença acabou de mudar, e a leitura de há pouco não serve. Resolve se a licença está lida (onde não há o que ler,
 * está). Não lança.
 */
async function lerLicencaDaJanela(host: string, fresco: boolean): Promise<boolean> {
  if (host === LOCAL_HOST || !isValidHost(host)) return true;
  if (!ADICIONAIS_DO_APP.some((r) => r.maquina === true && !direitoDoAdicional(r).liberado)) return true;
  return lerLicencaDe(host, fresco);
}

/**
 * O portão do que o core faz por um adicional na máquina de uma janela (a janela já esconde; aqui é a defesa): o
 * recurso no pacote deste app, o direito, da conta ou da licença da máquina (lida agora, se a conta não dá), e o
 * módulo ligado nela. As duas frases são de quem chama: cada adicional diz o que falta com as palavras dele.
 */
export async function assertAdicional(addon: string, host: string, semDireito: string, semModulo: string): Promise<void> {
  const regra = regraDoAdicional(addon);
  if (regra === null) throw new Error(semDireito);
  if (!levaORecurso(regra.addon)) throw new Error(SEM_ADICIONAL);
  if (regra.maquina === true && !direitoDoAdicional(regra).liberado) await lerLicencaDaJanela(host, false);
  if (!direitoNaMaquina(regra, host).liberado) throw new Error(semDireito);
  if (!maquinasDoAdicional(regra).includes(host)) throw new Error(semModulo);
}

/** As máquinas em que o módulo deste adicional está ligado, pelo que cada uma disse por último. */
export const maquinasDoAdicional = (regra: RegraDoAdicional): readonly string[] => hostsDoAdicional(regra.modulo);
/**
 * O adicional vale na janela desta máquina agora? O recurso dele no pacote deste app, o direito nela (o da conta, ou o
 * da licença dela) e o módulo dele ligado nela.
 */
export const adicionalValeNaMaquina = (regra: RegraDoAdicional, host: string): boolean => levaORecurso(regra.addon) && adicionalRodaNaMaquina(direitoNaMaquina(regra, host), maquinasDoAdicional(regra), host);

/**
 * A espera de um turno pela licença da máquina: até o teto, a mesma leitura para os turnos que chegam juntos, e sem
 * repetir a espera a cada mensagem com a máquina que não respondeu (adicional-core.ts › criarEsperaDoTurno).
 */
const esperaDoTurno = criarEsperaDoTurno({
  agora: () => Date.now(),
  ler: (host) => lerLicencaDaJanela(host, false),
  dormir: (ms) => { let t: ReturnType<typeof setTimeout> | undefined; return { fim: new Promise<void>((ok) => { t = setTimeout(ok, ms); }), parar: () => { clearTimeout(t); } }; },
});
/**
 * O adicional num turno desta máquina: o direito e `roda` (o adicional vale nela: o recurso no pacote, o direito e o
 * módulo dele ligado). É a pergunta do que o core faz por um adicional a cada mensagem (o nível de esforço do Claude),
 * e por isso não segura o turno: a conta e o módulo anotado respondem sem rede. Sem o recurso no pacote ou sem o módulo
 * ligado nesta máquina a resposta já é "não roda", e o turno nem espera a licença (o direito que vai junto é o que se
 * sabia). Na regra que aceita a licença da máquina, e só quando a conta não dá o direito, vale a licença lida há pouco;
 * a que envelheceu é lida de novo, por no máximo `esperaMs` (passou disso, fica o que se sabia dela, e a leitura
 * termina por trás para o turno seguinte; sem nada sabido, o direito não está provado). Dois turnos juntos esperam a
 * mesma leitura; depois de uma espera sem resposta, os seguintes não esperam de novo por 30 s. O módulo é o que a
 * máquina disse por último (a janela dela o relê quando abre). Não lança.
 */
export async function adicionalNoTurno(addon: string, host: string, esperaMs: number): Promise<DireitoAoAdicional & { roda: boolean }> {
  const regra = regraDoAdicional(addon);
  if (regra === null) return { liberado: false, incluido: false, roda: false };
  if (!levaORecurso(regra.addon) || !maquinasDoAdicional(regra).includes(host)) return { ...direitoNaMaquina(regra, host), roda: false };
  if (regra.maquina === true && !direitoDoAdicional(regra).liberado) await esperaDoTurno(host, esperaMs);
  return { ...direitoNaMaquina(regra, host), roda: adicionalValeNaMaquina(regra, host) };
}

/**
 * O cartão da página Módulos, na janela desta máquina: o direito, se o módulo estava ligado nela na última leitura
 * (a lista da própria página diz o de agora) e, sem o direito, a oferta do catálogo (preço e página do Marketplace).
 * Na regra que aceita a licença da máquina, e só quando a conta não dá o direito, a resposta espera a leitura dela
 * (`fresco`: a licença acabou de mudar).
 */
export async function estadoDoAdicional(addon: unknown, host: string, fresco = false): Promise<AdicionalEstado> {
  const regra = regraOuRecusa(addon);
  if (regra.maquina === true && !direitoDoAdicional(regra).liberado) await lerLicencaDaJanela(host, fresco);
  const d = direitoNaMaquina(regra, host);
  const ligado = maquinasDoAdicional(regra).includes(host);
  const logado = contaView().conta !== null;
  if (d.liberado) return { ...d, ligado, logado, aVenda: null };
  const o = await ofertaDoProduto(LOCAL_HOST, regra.addon).catch(() => null);
  return { ...d, ligado, logado, aVenda: o?.aVenda ?? null };
}

/** "Assinar" do cartão: o checkout do adicional no navegador, o mesmo caminho do "Assinar" dos módulos. */
export const assinarAdicional = (addon: unknown): Promise<ModuloAssinarResultado> => assinarProduto(regraOuRecusa(addon).addon);

/** "Já assinei, conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirAdicional(addon: unknown, host: string): Promise<AdicionalEstado> {
  const regra = regraOuRecusa(addon);
  await atualizarConta().catch((e: unknown) => { log(`[adicional ${regra.addon}] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDoAdicional(regra.addon, host, true);
}

function anotar(regra: RegraDoAdicional, host: string, ligado: boolean): boolean {
  if (!setAdicionalHost(regra.modulo, host, ligado)) return false;
  log(`[adicional ${regra.addon}] ${host}: módulo ${ligado ? "ligado" : "desligado"}`);
  return true;
}
/**
 * A listagem dos módulos de uma máquina: anota, de cada adicional, se o módulo dele está ligado nela (máquina sem
 * resposta não muda nada). Devolve se algo mudou: quem chama confere os recursos de novo (`reaplicarRecursos`).
 */
export function anotarModulosDosAdicionais(host: string, listas: readonly ModulosLista[]): boolean {
  let mudou = false;
  for (const regra of ADICIONAIS_DO_APP) {
    const ligado = moduloLigadoNasListas(listas, regra.modulo);
    if (ligado !== null && anotar(regra, host, ligado)) mudou = true;
  }
  return mudou;
}
/**
 * As importações de módulo em curso, por máquina. Quem importa (ipc/client.ts › modulos:importar) avisa o começo e o
 * fim; a leitura abaixo não lê a máquina no meio de uma, e descarta o que leu se uma começou enquanto lia.
 */
export const importacoesDeModulo = criarImportacoes();
/**
 * A janela desta máquina perguntou por um adicional (ou pelo tema): se o app ainda não leu os módulos dela, ou leu há
 * mais de 5 minutos, lê agora, por trás (a resposta à janela não espera), e entrega o que ela disse de cada módulo de
 * `ids`.
 * Quem chama diz quais são e anota (`mudouModulo` no ipc/client.ts: o do Tema, os da tabela e os módulos do app que
 * se instalam). As regras de quando ler estão em adicional-core.ts (`criarLeituraDosModulos`).
 */
export const lerModulosNaAbertura = criarLeituraDosModulos({
  importacoes: importacoesDeModulo,
  ler: async (host, ids) => {
    const lido = await modulosLigados(host, ids);
    log(lido === null
      ? `[adicional] ${host}: não li na máquina os módulos que se instalam (ela não respondeu); fica o que eu sabia`
      : `[adicional] ${host}: módulos que se instalam, lidos na máquina (${Object.entries(lido).map(([id, l]) => `${id}=${l ? "ligado" : "não"}`).join(", ") || "nenhum"})`);
    return lido;
  },
  agora: () => Date.now(),
  erro: (host, e) => { log(`[adicional] ${host}: a leitura dos módulos que se instalam falhou: ${e instanceof Error ? e.message : String(e)}`); },
});
/** O app acabou de ligar, desligar ou remover um módulo nesta máquina: se é o de um adicional, anota. Devolve se mudou. */
export function moduloDoAdicionalMudou(host: string, id: string, ligado: boolean): boolean {
  const regra = regraDoModulo(id);
  return regra !== null && anotar(regra, host, ligado);
}
