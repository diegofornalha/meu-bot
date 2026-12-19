/**
 * Fila de mensagens (add-on `meu-bot-fila`): quem tem a fila neste app. A fila é só da janela (o que se escreve durante
 * a resposta espera ali e sai sozinho); o main só diz se ela está liberada e ligada. Puro: testável com node --test.
 */
import type { AcessoProduto } from "../licenca/licenca";
export { ADDON_FILA, SLUG_FILA } from "../../shared/fila";

/** O que o cartão da página Módulos e a caixa de escrever precisam saber da fila. */
export interface AcessoAFila { liberado: boolean; ligado: boolean; incluido: boolean; peloTeste?: true }

/**
 * - Super admin (conta Pro sem prazo): a fila vem incluída e, sem escolha da pessoa, ligada. Não depende do add-on
 *   estar na licença: um catálogo vazio no ambiente não a tira dele.
 * - Os outros: só com o add-on em dia na licença da conta ("ok"; ausente, vencida ou sem licença lida = sem a fila), e
 *   ligada só quando a pessoa liga na página Módulos (quem compra liga, como os anexos).
 * - No teste grátis do Pro (`teste`, licenca.ts › testeOk), sem o adicional: liberada e, sem escolha, ligada, para a
 *   pessoa testar com todos os recursos. Acabou o teste, sai junto.
 */
export function acessoAFila(addon: AcessoProduto, superAdmin: boolean, escolha: boolean | null, teste = false): AcessoAFila {
  if (superAdmin) return { liberado: true, ligado: escolha ?? true, incluido: true };
  if (teste && addon !== "ok") return { liberado: true, ligado: escolha ?? true, incluido: false, peloTeste: true };
  const liberado = addon === "ok";
  return { liberado, ligado: liberado && escolha === true, incluido: false };
}
