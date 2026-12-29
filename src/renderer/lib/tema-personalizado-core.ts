/**
 * O tema personalizado (módulo Tema pelo chat) em Configurações › Aparência, a parte pura: o que a tela mostra em cada
 * situação, o que cada campo manda ao main e o que a pessoa colou. Sem DOM: testado em scripts/tests/tema-tela.test.mjs.
 * Quem desenha é o configuracoes/tema-personalizado.ts; o cartão da página Módulos é o modulos/modulos-tema-core.ts.
 */
import type { TemaEstado, TemaPedido } from "../../shared/ipc";
import { derivarTema, fraseDosAjustes, mesclarTema, pedidoDoTexto, temaInicial, type Tema, type TemaParcial } from "../../shared/tema.js";

export interface VistaDoTema {
  /** "Personalizado" aparece ao lado de claro, escuro e igual ao do computador. */
  opcao: boolean;
  /** O tema da pessoa está nas janelas agora: é ele a opção marcada. */
  emUso: boolean;
  /** Os campos ("editar"), só o recado do tema que ficou guardado ("guardado") ou nada. */
  cartao: "editar" | "guardado" | null;
  /** O que os campos mostram: o tema da pessoa ou, sem nenhum, o do app, de onde parte um tema novo. */
  tema: Tema;
  selo: { texto: string; classe: "" | "pill-on" };
  frase: string;
  /** O que o app corrigiu para o tema se ler (shared/tema.ts › derivarTema); "" quando nada mudou. */
  ajustes: string;
}

/**
 * A tela, a partir do estado. Os campos pedem o adicional e o módulo ligado nesta máquina, que é quando o main aceita a
 * mudança; sem eles, quem já tem um tema em uso vê o que está valendo e o caminho de volta, nunca um campo que recusa.
 */
export function vistaDoTema(e: TemaEstado | null): VistaDoTema {
  const guardado = e?.tema ?? null, tema = guardado ?? temaInicial(e?.escuro === true);
  const escolhido = guardado !== null && e?.escolhido === true, emUso = escolhido && e?.suspenso !== true;
  const selo = emUso ? ({ texto: "Em uso", classe: "pill-on" } as const) : ({ texto: guardado === null ? "Fora de uso" : "Guardado", classe: "" } as const);
  if (e?.liberado === true && e.ligado) {
    return {
      opcao: true, emUso, cartao: "editar", tema, selo,
      frase: emUso ? "Cada mudança vale na hora, em todas as janelas do app. Também dá para pedir na conversa: “deixe o app rosa”." : "Mude um campo, ou escolha Personalizado ali em cima, e o app passa a usar o seu tema.",
      ajustes: fraseDosAjustes(derivarTema(tema).ajustes),
    };
  }
  if (!escolhido) return { opcao: false, emUso: false, cartao: null, tema, selo, frase: "", ajustes: "" };
  const frase = !emUso ? `O adicional Tema pelo chat não está valendo na sua conta: o app voltou ao tema dele e guardou o "${tema.nome}", que volta sozinho com a assinatura.`
    : e?.liberado === true ? `O tema "${tema.nome}" está em uso. Para mudar as cores, ligue o módulo Tema pelo chat nesta máquina, em Módulos › Adicionais.`
      : `O tema "${tema.nome}" está em uso. Para mudar as cores nesta janela falta o adicional Tema pelo chat; voltar ao tema do app sempre dá.`;
  return { opcao: emUso, emUso, cartao: "guardado", tema, selo, frase, ajustes: "" };
}

/**
 * O pedido de uma mudança. Com o tema em uso vai só o que mudou; fora de uso vai o tema inteiro que a tela mostra, com a
 * mudança por cima: o main parte do tema do app quando o da pessoa está fora de uso, e os outros campos trocariam de
 * valor sem ninguém mexer neles.
 */
export function pedidoDaMudanca(e: TemaEstado, parcial: TemaParcial, gesto?: number): TemaPedido {
  const v = vistaDoTema(e);
  return { parcial: v.emUso ? parcial : mesclarTema(v.tema, parcial), ...(gesto === undefined ? {} : { gesto }) };
}
/** O estado como fica depois da mudança, para a tela não esperar a resposta do main (que o confirma ou corrige). */
export const aposMudanca = (e: TemaEstado, parcial: TemaParcial): TemaEstado => ({ ...e, tema: mesclarTema(vistaDoTema(e).tema, parcial), escolhido: true, suspenso: false });
/** Dois pedidos à espera viram um: o último valor de cada campo, no gesto do mais novo. */
export const somarPedidos = (a: TemaPedido | null, b: TemaPedido): TemaPedido => (a === null ? b : { ...b, parcial: { ...a.parcial, ...b.parcial } });

export type Colado = { acao: "usar"; parcial: TemaParcial; aviso: string } | { acao: "padrao" } | { acao: "nada"; aviso: string };
/** O que a pessoa pôs em "Colar tema": um tema copiado daqui, da conversa (com a cerca ```tema ou sem) ou de outro app. O que veio certo vale; o resto é dito. */
export function lerColado(texto: string): Colado {
  if (texto.trim() === "") return { acao: "nada", aviso: "Cole um tema no campo acima." };
  const p = pedidoDoTexto(texto);
  if (p.acao === "padrao") return p;
  const erros = p.erros.join("; ");
  if (p.acao === "nada") return { acao: "nada", aviso: erros === "" ? "Isto não tem nenhum campo de tema." : `Não deu para usar: ${erros}.` };
  return { acao: "usar", parcial: p.parcial, aviso: erros === "" ? "" : `Usei o que estava certo. Ficou de fora: ${erros}.` };
}
