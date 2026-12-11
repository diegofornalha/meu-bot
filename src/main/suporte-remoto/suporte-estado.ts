/**
 * O "Permitir suporte" está ligado agora? Um módulo só com isto, sem dependências: o controle do app (term-api.ts)
 * pergunta antes de responder as rotas que só existem com o suporte ligado (a tela inteira), e o suporte-remoto.ts,
 * que depende do controle, é quem muda. Assim não há ciclo de importação.
 */
let ligado = false;
export const suporteLigado = (): boolean => ligado;
export const marcarSuporte = (v: boolean): void => { ligado = v; };
