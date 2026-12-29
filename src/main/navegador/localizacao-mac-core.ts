/**
 * A regra da autorização de localização do macOS, sem o módulo nativo: quando pedir, quanto esperar e como ler o estado.
 * Puro: testável com node --test. Quem carrega o Resources/localizacao.node é localizacao-mac.ts.
 */
/** O que o módulo nativo oferece: `estado()` é o CLAuthorizationStatus (0 ainda não perguntou, 1 restrito, 2 negado, 3 e 4 liberado). */
export interface Nativo { estado(): number; pedir(): void }
/** indisponivel = o módulo nativo não carregou neste build; sem-resposta = a pergunta do macOS ficou aberta até o fim da espera. */
export type Autorizacao = "liberada" | "negada" | "sem-resposta" | "indisponivel";

/** Pergunta ao macOS só se ele ainda não perguntou e espera a resposta: `tentativas` voltas de `pausa` (480 × 250 ms = 2 min). */
export async function autorizacaoDoMac(n: Nativo | null, pausa: () => Promise<void>, tentativas = 480): Promise<Autorizacao> {
  if (n === null) return "indisponivel";
  if (n.estado() === 0) {
    n.pedir();
    for (let i = 0; i < tentativas && n.estado() === 0; i++) await pausa();
  }
  const e = n.estado();
  return e >= 3 ? "liberada" : e === 0 ? "sem-resposta" : "negada";
}

/** Uma pergunta por vez: quem chama enquanto ela está aberta recebe a mesma resposta; depois dela, a próxima pergunta de novo. */
export function umaPorVez<T>(f: () => Promise<T>): () => Promise<T> {
  let aberta: Promise<T> | null = null;
  return () => { aberta ??= f().finally(() => { aberta = null; }); return aberta; };
}
