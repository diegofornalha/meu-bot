/**
 * Recurso de exemplo (testes do core), janela. Põe um botão na barra do Navegador com a contagem da aba à frente e,
 * no menu dele, o endereço da última resposta. Só `import type` do contrato e o que é da própria pasta `codigo/`.
 */
import type { MontarRecurso } from "meu-bot/recurso-pagina";
// Na janela o import relativo termina em .js: o arquivo é carregado como módulo ES, e o navegador não adivinha a extensão.
import { CANAL_CONTAGEM, ehContagem, type Contagem } from "./comum.js";

export const montar: MontarRecurso = (api) => {
  const contagens = new Map<number, Contagem>();
  const botao = api.navegador.botao();
  botao.el.title = "Respostas de mídia e XHR desta aba (recurso de exemplo)";
  const linha = document.createElement("p");
  linha.className = "hint exemplo-linha";
  botao.menu.append(linha);

  function pintar(): void {
    const aba = api.navegador.abaAtiva();
    const c = aba === null ? undefined : contagens.get(aba);
    botao.el.hidden = c === undefined || c.respostas === 0;
    botao.el.textContent = `🧪 ${c?.respostas ?? 0}`;
    linha.textContent = c?.ultima ?? "nada ainda";
    if (botao.el.hidden && botao.menuAberto()) botao.fecharMenu();
  }
  botao.aoAbrirMenu(pintar);
  api.aoEvento((payload) => { if (ehContagem(payload)) { contagens.set(payload.aba, payload); pintar(); } });
  api.navegador.aoMudarAba(() => {
    pintar();
    // Aba que esta janela ainda não viu (o recurso foi ligado depois de a página carregar): pergunta ao processo principal.
    const aba = api.navegador.abaAtiva();
    if (aba === null || contagens.has(aba)) return;
    void api.invocar(CANAL_CONTAGEM, aba).then((r) => { if (ehContagem(r) && !contagens.has(r.aba)) { contagens.set(r.aba, r); pintar(); } }, (e: unknown) => { api.navegador.nota(`Exemplo: ${e instanceof Error ? e.message : String(e)}`); });
  });
  pintar();
  return { desmontar: () => { contagens.clear(); } };
};
