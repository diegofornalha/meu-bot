/**
 * Recurso de exemplo que é um adicional (testes do core), janela. Usa a conversa do contrato 2 inteira: fica com o que
 * a pessoa manda durante a resposta, mostra acima da caixa de escrever e manda quando a resposta termina bem. É a
 * Fila de mensagens reduzida ao que exercita o contrato; a de verdade mora no repositório dela (meu-bot-fila).
 */
import type { FimDoTurno, MontarRecurso, ResultadoDoEnvio } from "meu-bot/recurso-pagina";

export const montar: MontarRecurso = (api) => {
  const c = api.conversa;
  const guardadas = new Map<string, string[]>();
  const bloco = c.acimaDaCaixa();
  bloco.hidden = true;
  let ultimo: FimDoTurno | null = null;
  let envio: ResultadoDoEnvio | null = null;

  function pintar(): void {
    const conversa = c.ativa();
    const fila = conversa === null ? [] : guardadas.get(conversa) ?? [];
    bloco.hidden = fila.length === 0;
    bloco.textContent = conversa === null ? "" : `${fila.length} esperando${c.ocupada(conversa) ? "" : " · livre"}${ultimo === null ? "" : ` · ${ultimo}`}${envio === null ? "" : ` · ${envio}`}`;
  }
  c.aoMandarDuranteAResposta("Exemplo: Enter guarda…", (conversa, texto) => { guardadas.set(conversa, [...(guardadas.get(conversa) ?? []), texto]); pintar(); });
  c.aoTerminarTurno((_conversa, fim) => { ultimo = fim; });
  c.aoLiberar((conversa, fim) => {
    const [primeira, ...resto] = guardadas.get(conversa) ?? [];
    if (fim !== "ok" || primeira === undefined) { pintar(); return; }
    guardadas.set(conversa, resto);
    envio = c.enviar(conversa, primeira);
    pintar();
  });
  c.aoMandarAMao(() => { envio = null; });
  c.aoFechar((conversa) => { guardadas.delete(conversa); });
  c.aoMudar(pintar);
  return {
    desmontar: () => {
      for (const [conversa, fila] of guardadas) if (fila.length > 0) c.porNaCaixa(conversa, fila.join("\n"));
      guardadas.clear();
      c.focarCaixa();
    },
  };
};
