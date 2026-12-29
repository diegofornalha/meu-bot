/**
 * O bloco ```tema da resposta como cartão, a parte pura: o que ele mostra e o botão que cabe agora. Sem DOM: testado em
 * scripts/tests/tema-chat.test.mjs. Quem desenha é o conversa/tema-bloco.ts; quem aplica o bloco é o main, quando ele
 * fecha (src/main/tema/tema-adicional.ts › ouvirTema).
 *
 * O cartão não lembra qual bloco foi aplicado: "Em uso" é o tema das janelas bater com tudo o que o bloco pede. Assim os
 * cartões da conversa são uma lista de temas que está sempre certa, com o app reaberto, com outra janela mudando o tema
 * ou com a pessoa mexendo nas Configurações.
 */
import type { TemaEstado } from "../../shared/ipc";
import { CORES_DO_TEMA, ROTULO_DA_COR, ROTULO_DA_FONTE, derivarTema, fraseDosAjustes, mesclarTema, temaInicial, type PedidoDeTema, type PedidoQueVale, type Tema, type TemaParcial } from "../../shared/tema.js";

export type AcaoDoBloco = "usar" | "desfazer" | "modulos";
export interface VistaDoBloco {
  titulo: string;
  /** O que o bloco muda ("Destaque, fundo e fonte mono"). */
  resumo: string;
  /** O tema da prévia; null = o do próprio app, ou um bloco que não se leu. */
  tema: Tema | null;
  selo: { texto: string; classe: "" | "pill-on" } | null;
  acao: AcaoDoBloco | null;
  /** O que ficou de fora, o que o app corrigiu ou o que falta para usar; "" = nada a dizer. */
  recado: string;
}

/**
 * O bloco vira cartão nesta janela? Como o cartão da página Módulos (modulos-tema-core.ts): sem o adicional e com ele
 * fora de venda neste canal, não há o que oferecer nem aonde levar, e o bloco continua código.
 */
export const blocoViraCartao = (e: TemaEstado): boolean => e.liberado || e.aVenda !== null;

/** O tema das janelas agora; null = o do próprio app. */
const naTela = (e: TemaEstado): Tema | null => (e.escolhido && !e.suspenso ? e.tema : null);
/** Este tema (null = o do app) já é o que o bloco pede? */
const bate = (t: Tema | null, p: PedidoQueVale): boolean => (p.acao === "padrao" ? t === null : t !== null && (Object.keys(p.parcial) as (keyof Tema)[]).every((c) => t[c] === p.parcial[c]));

function resumoDe(p: TemaParcial): string {
  const partes = [
    ...CORES_DO_TEMA.filter((c) => p[c] !== undefined).map((c) => ROTULO_DA_COR[c]),
    ...(p.contraste === undefined ? [] : [`Contraste em ${Math.round(p.contraste * 100)}%`]),
    ...(p.fonte === undefined ? [] : [`Fonte ${ROTULO_DA_FONTE[p.fonte].toLowerCase()}`]),
  ].map((t, i) => (i === 0 ? t : `${t.charAt(0).toLowerCase()}${t.slice(1)}`));
  return partes.length < 2 ? (partes[0] ?? "Só o nome") : `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
}

/** `aplicando`: é o bloco que o main está aplicando agora (o primeiro da resposta que ainda está chegando). */
export function vistaDoBloco(e: TemaEstado, p: PedidoDeTema, aplicando = false): VistaDoBloco {
  if (p.acao === "nada") {
    const motivo = p.erros.length === 0 ? "Ele não diz nenhuma cor, contraste ou fonte." : `Motivo: ${p.erros.join("; ")}.`;
    return { titulo: "O app não entendeu este tema", resumo: "", tema: null, selo: null, acao: null, recado: `${motivo} Peça ao agente para tentar de novo.` };
  }
  const podeMudar = e.liberado && e.ligado, emUso = bate(naTela(e), p), esperando = aplicando && podeMudar && !emUso;
  const tema = p.acao === "padrao" ? null : mesclarTema(naTela(e) ?? temaInicial(e.escuro), p.parcial);
  // O Desfazer só aparece onde ele tira este tema da tela: depois de um ajuste à mão, ele voltaria o ajuste, não o bloco.
  const volta = e.desfazer !== null && !bate(e.desfazer.tema, p) && (podeMudar || e.desfazer.tema === null);
  // Voltar ao tema do app vale sempre; usar um tema pede o adicional e o módulo ligado, e sem eles o botão leva aonde resolver.
  const semUso = esperando ? null : podeMudar || p.acao === "padrao" ? "usar" : "modulos";
  const recados: string[] = [];
  if (p.acao === "usar") {
    if (p.erros.length > 0) recados.push(`Ficou de fora: ${p.erros.join("; ")}.`);
    const mexeNasCores = p.parcial.contraste !== undefined || CORES_DO_TEMA.some((c) => p.parcial[c] !== undefined);
    if (emUso && mexeNasCores && tema !== null) recados.push(fraseDosAjustes(derivarTema(tema).ajustes));
    if (!emUso && !podeMudar) recados.push(e.liberado ? "Para usar este tema, ligue o módulo Tema pelo chat nesta máquina." : "Para usar este tema, falta o adicional Tema pelo chat.");
  }
  return {
    titulo: p.acao === "padrao" ? "Tema padrão do app" : (p.parcial.nome ?? "Ajuste no tema"),
    resumo: p.acao === "padrao" ? "As cores e a fonte do próprio meu-bot" : resumoDe(p.parcial),
    tema,
    selo: emUso ? { texto: "Em uso", classe: "pill-on" } : esperando ? { texto: "Aplicando…", classe: "" } : null,
    acao: emUso ? (volta ? "desfazer" : null) : semUso,
    recado: recados.filter((t) => t !== "").join(" "),
  };
}
