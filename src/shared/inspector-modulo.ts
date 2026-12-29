/**
 * O Inspector como módulo do app (decisão do dono, 29 dez 2026: nada de app só para um módulo). Até aqui a página
 * Inspector só existia no meu-bot-inspector-staging; agora ela vale em todo app da pessoa com lateral. No mesmo dia o
 * dono tirou o cartão dele da página Módulos ("ele não deve aparecer mais lá"): o Inspector não é anunciado, e entra
 * só pelo link, em Módulos › Meus módulos (o repositório do módulo dele, shared/modulos-do-app.ts › REPO_INSPECTOR).
 * Com o módulo ligado, a linha aparece em Páginas; atualizar e remover são em Meus módulos. A regra é a mesma no
 * processo principal (quem sobe a interface e deixa o <webview> anexar) e na janela (quem mostra a linha). Puro:
 * testável com node --test.
 *
 * Por que ele acompanha o adicional Controle externo (MCP): o Inspector fala com o controle do app por uma chave
 * interna, que fica num arquivo da pasta de dados enquanto a interface está de pé. Liberado a quem não tem o adicional,
 * seria um jeito de usar o controle externo sem ele.
 */
/**
 * O que a regra lê das capacidades do app. `inspector` é o pedido da ficha de um derivado (a página sempre presente,
 * como era no app antigo); `hostLocal`: a interface sobe pelo npx deste computador, e isso só foi provado fora do
 * Windows (o app antigo nunca saiu para lá).
 */
export interface AppDoInspector { inspector: boolean; chat: boolean; controleRemoto: boolean; hostLocal: boolean; paginaUnica: string | null }
/**
 * O módulo e a conta da pessoa: `ligado` = o módulo Inspector está ligado (na máquina da janela; no processo principal,
 * que não tem janela, em alguma máquina do app), `liberado` = tem o Controle externo (MCP). null = ainda não chegou.
 */
export interface EscolhaDoInspector { ligado: boolean | null; liberado: boolean | null }

/** A ficha de um derivado pediu o Inspector (`"inspector": true`): ali a página existe sempre, sem cartão nem escolha. */
export const inspectorDaFicha = (c: AppDoInspector): boolean => c.inspector && c.controleRemoto;

/**
 * O app aceita o módulo? No app da pessoa (com conversa), onde o Inspector tem com quem falar (o controle
 * externo roda neste app), fora do Windows, e com lateral para a linha dele: app de uma página só não tem.
 */
export const ofereceInspector = (c: AppDoInspector): boolean => !c.inspector && c.chat && c.controleRemoto && c.hostLocal && c.paginaUnica === null;

/** A página Inspector existe agora? */
export const inspectorLigado = (c: AppDoInspector, e: EscolhaDoInspector): boolean => inspectorDaFicha(c) || (ofereceInspector(c) && e.ligado === true && e.liberado === true);
