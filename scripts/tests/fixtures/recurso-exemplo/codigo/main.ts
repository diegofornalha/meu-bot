/**
 * Recurso de exemplo (testes do core), processo principal. Só `import type` do contrato: tudo o que ele usa do app
 * chega em `api`. Conta as respostas de mídia e XHR de cada aba do Navegador, publica a contagem para as janelas da
 * máquina e responde a dois canais (`contagem`, `eco`).
 */
import type { AtivarRecurso } from "meu-bot/recurso-main";
import { CANAL_CONTAGEM, CANAL_ECO, type Contagem } from "./comum";

export const ativar: AtivarRecurso = (api) => {
  const vistas = new Map<string, Contagem>();
  const chave = (maquina: string, aba: number): string => `${maquina}\n${aba}`;
  const de = (maquina: string, aba: number): Contagem => vistas.get(chave(maquina, aba)) ?? { aba, respostas: 0, ultima: null };
  const esquecer = ({ maquina, aba }: { maquina: string; aba: number }): void => { vistas.delete(chave(maquina, aba)); api.publicar(maquina, de(maquina, aba)); };

  api.navegador.aoResponder(["media", "xhr"], (r) => {
    const c: Contagem = { aba: r.aba, respostas: de(r.maquina, r.aba).respostas + 1, ultima: r.url };
    vistas.set(chave(r.maquina, r.aba), c);
    api.publicar(r.maquina, c);
  });
  api.navegador.aoNavegar(esquecer);
  api.navegador.aoFechar(esquecer);
  // A máquina vem de quem chamou (ctx), nunca do payload: uma janela só lê as abas da máquina dela.
  api.canal(CANAL_CONTAGEM, async (ctx, payload) => de(ctx.maquina, typeof payload === "number" ? payload : -1));
  api.canal(CANAL_ECO, async (ctx, payload) => ({ maquina: ctx.maquina, payload, titulo: typeof payload === "number" ? api.navegador.aba(ctx.maquina, payload)?.titulo ?? null : null }));
  api.log("recurso de exemplo ativo");
  return { encerrar: () => { vistas.clear(); } };
};
