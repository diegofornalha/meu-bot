/**
 * O montador dos cartões do bloco "Adicionais": os estados do módulo na máquina (falta instalar, lendo, desligado,
 * ligado) e a oferta de quem não tem o adicional, escritos uma vez só. Cada cartão entra com as frases dele e, se
 * tiver, com o botão próprio ("Personalizar", "Gerenciar contas", "Permitir acesso pela web"); o selo, a ordem dos
 * botões e a regra do Desligar são daqui. Cartão novo não escreve os estados de novo: quem cobra é
 * scripts/tests/cartao-regra-unica.test.mjs. Sem DOM: testável com node --test.
 */
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import { DESLIGAR_MODULO, type VistaDoCartao } from "../lib/cartao-adicional.js";
import { situacao } from "./modulos-ficha.js";
import { reais } from "./modulos-oferta-core.js";

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDoCartao = NaJanela<Parameters<typeof situacao>[0]>;
type Selo = VistaDoCartao["selo"];
type Botao = VistaDoCartao["acoes"][number];

export const SELO_LIGADO: Selo = { texto: "Ligado", classe: "pill-on" };
const DESLIGADO: Selo = { texto: "Desligado", classe: "" };
export const ABRIR_MODULO = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
const INSTALAR = { acao: "instalar", rotulo: "Instalar", principal: true } as const;
/** A lista da máquina ainda não chegou, ou não veio. */
export const SEM_A_LISTA = { lendo: "Vendo se o módulo já está nesta máquina…", "sem-resposta": "Não consegui ver se o módulo está nesta máquina." } as const;

export interface PartesDoCartao<B> {
  /** Vem antes de toda frase: de onde vem o direito ("Assinado na sua conta."). */
  origem: string;
  /** O que instalar muda, o que vale ligado ("" = só a origem) e o que ligar traz de volta. */
  falta: string;
  ligado: string;
  desligado: string;
  /** O app já sabia que o módulo está ligado aqui: vale enquanto a máquina não responde. */
  sabia?: boolean;
  /** Os botões do recurso que só valem com o módulo ligado: vêm antes do Desligar. */
  doRecurso?: readonly B[];
  /** O botão que vale em todo estado em que dá para agir daqui: vem depois do Instalar ou do Ligar. */
  sempre?: readonly B[];
  /** "ligar-modulo" quando "ligar" já é o recurso (Acesso pela web). */
  ligar?: "ligar" | "ligar-modulo";
}

/** O cartão de quem tem o direito: o módulo do adicional nesta máquina. */
export function estadoDoModulo<B = Botao>(naMaquina: ModuloDoCartao, p: PartesDoCartao<B>): { selo: Selo; linha: string; acoes: (Botao | B)[] } {
  const { doRecurso = [], sempre = [] } = p, com = (frase: string): string => (frase === "" ? p.origem : `${p.origem} ${frase}`);
  // Para quem usa são dois estados só, ligado ou desligado (decisão do dono em 1 jan 2027): fora da máquina também é
  // desligado, e o botão diz como ligar (Instalar traz o módulo do GitHub; Ligar, o que já está na máquina).
  // O Instalar abre a prévia de Meus módulos com o repositório do adicional.
  if (naMaquina === "fora") return { selo: DESLIGADO, linha: com(p.falta), acoes: [INSTALAR, ...sempre] };
  // Na máquina e sem ficha neste computador: vale o que ela disse. Não há o que abrir nem como ligar daqui.
  if (naMaquina === "desligado-sem-ficha") return { selo: DESLIGADO, linha: com(DESLIGADO_SEM_FICHA), acoes: [] };
  if (typeof naMaquina === "string") {
    if (naMaquina === "ligado-sem-ficha" || p.sabia === true) return { selo: SELO_LIGADO, linha: com(p.ligado), acoes: [...doRecurso, ...sempre] };
    // Sem a lista da máquina, e sem o app saber dela: o cartão diz que não sabe.
    return { selo: { texto: "Adicional", classe: "" }, linha: com(SEM_A_LISTA[naMaquina]), acoes: [...sempre] };
  }
  return naMaquina.estado.ligado
    ? { selo: situacao(naMaquina), linha: com(p.ligado), acoes: [...doRecurso, ...sempre, DESLIGAR_MODULO, ABRIR_MODULO] }
    : { selo: situacao(naMaquina), linha: com(p.desligado), acoes: [{ acao: p.ligar ?? "ligar", rotulo: "Ligar", principal: true }, ...sempre, ABRIR_MODULO] };
}

/** O cartão de quem não tem o adicional, à venda neste canal. `linha`: a frase dele, com o preço ("R$ 97"). */
export function ofertaDoCartao(e: { logado: boolean }, centavos: number, linha: (preco: string) => string, sempre: readonly Botao[] = []): Omit<VistaDoCartao, "caminho"> {
  const p = reais(centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, ...ENTRE_NA_CONTA };
  return { selo, linha: linha(p), acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, CONFERIR, ...sempre] };
}
export const CONFERIR: Botao = { acao: "conferir", rotulo: "Já assinei: conferir", principal: false };
export const VER_NO_MARKETPLACE: Botao = { acao: "marketplace", rotulo: "Ver no Marketplace", principal: true };
/** Sem conta entrada não há o que assinar daqui. */
export const ENTRE_NA_CONTA: Pick<VistaDoCartao, "linha" | "acoes"> = { linha: "Entre na sua conta meu-bot para assinar.", acoes: [VER_NO_MARKETPLACE] };
