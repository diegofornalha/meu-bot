/**
 * "A pessoa está usando este app agora?" A pergunta de quem quer fechá-lo de fora para reinstalar (o hook de rebuild,
 * uma sessão do Claude, `scripts/app-fechar.mjs`), respondida pela rota GET /uso do term.sock. As entradas são as
 * mesmas do reinício ocioso do atualizador (`decideReinicioOcioso`, updater-core.ts): há quanto tempo ninguém mexe no
 * computador, conversa respondendo e terminais abertos. Em 5 dez 2026 uma sessão fechou duas vezes o app que o dono
 * usava para instalar por cima; fechar passou a depender desta resposta. Puro: testável com node --test.
 */
import { OCIOSO_SEG } from "../atualizacao/updater-core";

/** Mexeu no computador há menos que isto = em uso (o mesmo limite do reinício ocioso: 10 min). */
export const USO_LIMITE_SEG = OCIOSO_SEG;

export interface EntradaUso {
  /** Segundos desde a última tecla ou movimento no computador (`powerMonitor.getSystemIdleTime()`); null = o sistema não disse. */
  ociosoSeg: number | null;
  /** Tela bloqueada: ninguém está olhando, por mais recente que seja a última tecla. */
  bloqueada: boolean;
  /** Alguma conversa com resposta em andamento. */
  ocupado: boolean;
  /** Terminais abertos no app (cada um é uma sessão da pessoa; nunca se fecha por ela). */
  terminais: number;
  /** Uma janela do app é a que está na frente. */
  janelaEmFoco: boolean;
}
export interface Uso { emUso: boolean; motivos: string[]; ociosoHaSeg: number | null; conversaOcupada: boolean; terminais: number; janelaEmFoco: boolean }

/** "40 s", "3 min": o tempo desde a última mexida, do jeito que se fala. */
const haQuanto = (seg: number): string => (seg < 60 ? `${seg} s` : `${Math.floor(seg / 60)} min`);

/** Em uso se qualquer motivo vale; `motivos` diz quais, em frases que vão direto para a tela de quem pediu para fechar. */
export function decideUso(e: EntradaUso, limiteSeg: number = USO_LIMITE_SEG): Uso {
  const ocioso = e.ociosoSeg !== null && Number.isFinite(e.ociosoSeg) && e.ociosoSeg >= 0 ? Math.floor(e.ociosoSeg) : null;
  const terminais = Number.isInteger(e.terminais) && e.terminais > 0 ? e.terminais : 0;
  const motivos: string[] = [];
  if (e.ocupado) motivos.push("conversa respondendo");
  if (terminais > 0) motivos.push(terminais === 1 ? "1 terminal aberto" : `${terminais} terminais abertos`);
  if (!e.bloqueada) {
    // Sem saber há quanto tempo a pessoa mexeu, não se presume que ela saiu.
    if (ocioso === null) motivos.push("não deu para saber há quanto tempo você mexeu no computador");
    else if (ocioso < limiteSeg) motivos.push(`você mexeu há ${haQuanto(ocioso)}${e.janelaEmFoco ? ", com o app na frente" : ""}`);
  }
  return { emUso: motivos.length > 0, motivos, ociosoHaSeg: ocioso, conversaOcupada: e.ocupado, terminais, janelaEmFoco: e.janelaEmFoco };
}
