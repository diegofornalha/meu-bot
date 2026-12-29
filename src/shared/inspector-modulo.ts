/**
 * O Inspector como módulo do app (decisão do dono, 29 dez 2026: nada de app só para um módulo). Até aqui a página
 * Inspector só existia no meu-bot-inspector-staging; agora todo app da pessoa com lateral traz o cartão "Inspector" na
 * página Módulos (bloco Adicionais, ao lado do Controle externo), a pessoa liga e a linha aparece em Páginas. Nasce
 * desligado. A regra é a mesma no processo principal (quem sobe a interface e deixa o <webview> anexar) e na janela
 * (quem mostra a linha e o cartão). Puro: testável com node --test.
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
/** A escolha da pessoa e a conta dela: `ligado` como está nas configurações, `liberado` = tem o Controle externo (MCP). null = ainda não chegou. */
export interface EscolhaDoInspector { ligado: boolean | null; liberado: boolean | null }

/** A ficha de um derivado pediu o Inspector (`"inspector": true`): ali a página existe sempre, sem cartão nem escolha. */
export const inspectorDaFicha = (c: AppDoInspector): boolean => c.inspector && c.controleRemoto;

/**
 * O app mostra o cartão do módulo? No app da pessoa (com conversa), onde o Inspector tem com quem falar (o controle
 * externo roda neste app), fora do Windows, e com lateral para a linha dele: app de uma página só não tem.
 */
export const ofereceInspector = (c: AppDoInspector): boolean => !c.inspector && c.chat && c.controleRemoto && c.hostLocal && c.paginaUnica === null;

/** A página Inspector existe agora? */
export const inspectorLigado = (c: AppDoInspector, e: EscolhaDoInspector): boolean => inspectorDaFicha(c) || (ofereceInspector(c) && e.ligado === true && e.liberado === true);

export const INSPECTOR = {
  rotulo: "Inspector",
  categoria: "Controle externo (MCP)",
  descricao: "A interface oficial do MCP Inspector dentro do app, já conectada ao controle externo (MCP) dele: veja as ferramentas e chame uma a uma, sem montar um cliente.",
} as const;

/** `acao` null = não há o que ligar (a conta ainda não tem o Controle externo, ou o estado dela não chegou). */
export interface InspectorCartaoVista { selo: { texto: string; classe: string }; linha: string; acao: { rotulo: string; ligar: boolean } | null; abrir: boolean }
/** O cartão do módulo na página Módulos: ligado, a linha diz onde ele está e há o atalho para abrir. */
export function cartaoInspector(e: EscolhaDoInspector): InspectorCartaoVista {
  if (e.liberado === null) return { selo: { texto: "Conferindo", classe: "" }, linha: "Conferindo se a sua conta tem o Controle externo (MCP)…", acao: null, abrir: false };
  if (!e.liberado) return { selo: { texto: "Com o Controle externo", classe: "" }, linha: "Vem com o adicional Controle externo (MCP), o cartão antes deste, ou com o Pro. Depois é só ligar aqui.", acao: null, abrir: false };
  return e.ligado === true
    ? { selo: { texto: "Ligado", classe: "pill-on" }, linha: "Está em Páginas, na lateral. A interface sobe na primeira vez que você abre.", acao: { rotulo: "Desligar", ligar: false }, abrir: true }
    : { selo: { texto: "Desligado", classe: "" }, linha: "Incluído no seu Controle externo (MCP). Ligue para o Inspector aparecer em Páginas.", acao: { rotulo: "Ligar", ligar: true }, abrir: false };
}
