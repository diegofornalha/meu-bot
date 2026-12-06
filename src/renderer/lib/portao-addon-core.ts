/**
 * Portão do add-on (parte pura, testada em scripts/tests/portao-addon.test.mjs). Quem desenha é o
 * licenca/portao-addon.ts.
 *
 * No app de um produto pago que abre direto numa máquina remota (ficha com `addon` e `maquinaFixa`, como o Claude Code
 * Compartilhado), a pessoa baixa, entra na conta, paga e só então usa: enquanto o add-on do app não está liberado na
 * máquina, a janela mostra uma tela de bloqueio com a oferta, no lugar da lateral, da conversa e do terminal. Liberou
 * (a licença relida diz "ok"), a tela some sozinha.
 *
 * A oferta é a mesma da página Módulos (modulos-oferta-core.ts, `vistaDaOferta`): "Assinar" com o preço do catálogo do
 * ambiente, "Liberar nesta máquina" quando a conta já tem o add-on, "Conferir minha conta" quando ele não está à venda
 * pelo app, e os recados de sem vaga e de outra conta (`textoDoProblema`). Aqui muda só o texto, que fala do app e não
 * de "estes módulos". Nenhum texto promete teste grátis nem manda ao admin ou ao suporte.
 * A mesma regra de quem tem portão vale no main (variant-core.ts, `temPortaoDoAddon`), que recusa a conversa e o
 * terminal por baixo da tela.
 */
import type { LicenseView } from "../../shared/ipc";
import { type EsperaCompra, type VistaOferta, vistaDaOferta } from "../modulos/modulos-oferta-core.js";
import { acessoAddon } from "./pro.js";

/** O que o portão precisa das capacidades do app. */
export interface CapsDoPortao {
  addon: string | null;
  maquinaFixa: string | null;
  addons: readonly { nome: string; rotulo: string; semLicenca: boolean }[];
}
/** O app tem portão: produto pago (`addon`, com licença) numa máquina fixa. A cópia do main é `temPortaoDoAddon`. */
export const temPortao = (c: CapsDoPortao): boolean => c.addon !== null && c.maquinaFixa !== null && !c.addons.some((a) => a.nome === c.addon && a.semLicenca);
/** O nome do produto para a pessoa ("Claude Code Compartilhado"); sem rótulo no catálogo, o próprio nome. */
export const rotuloDoPortao = (c: CapsDoPortao): string => c.addons.find((a) => a.nome === c.addon)?.rotulo ?? c.addon ?? "";

/**
 * - "livre": o app não tem portão, ou o add-on está liberado na máquina; a janela é a de sempre.
 * - "conferindo": a licença da máquina ainda não foi lida; a janela espera fechada (ninguém usa nesse meio tempo).
 * - "sem-leitura": a máquina não respondeu; fechada, com "Tentar de novo" (pagar não resolve o que é conexão).
 * - "fechado": a licença foi lida e o add-on falta (`venceu` false) ou a licença com ele venceu; a tela mostra a oferta.
 */
export type Portao = { estado: "livre" } | { estado: "conferindo" } | { estado: "sem-leitura" } | { estado: "fechado"; produto: string; venceu: boolean };
export interface EntradaPortao {
  caps: CapsDoPortao;
  /** A máquina desta janela. */
  host: string;
  /** A licença já foi pedida ao main ao menos uma vez (`navLicenseAsked`). */
  licencaLida: boolean;
  /** A licença em vigor na máquina; null = não lida ou a máquina não respondeu. */
  licenca: LicenseView | null;
}
export function portaoDoAddon(e: EntradaPortao, now: number = Date.now()): Portao {
  const produto = e.caps.addon;
  if (produto === null || !temPortao(e.caps)) return { estado: "livre" };
  if (!e.licencaLida) return { estado: "conferindo" };
  const a = acessoAddon(e.licenca, e.host, produto, now);
  if (a === "ok") return { estado: "livre" };
  if (a === "unknown") return { estado: "sem-leitura" };
  return { estado: "fechado", produto, venceu: a === "expirada" };
}
/** A janela está travada (a lateral, a conversa e o terminal ficam fora de alcance) em tudo o que não é "livre". */
export const portaoTrava = (p: Portao): boolean => p.estado !== "livre";

/** O que a tela de bloqueio escreve: título, texto e os rótulos dos botões (null = sem o botão). */
export interface VistaDoPortao {
  titulo: string;
  texto: string;
  /** "Assinar … · R$ …/mês", "Liberar nesta máquina", "Conferir minha conta", "Tentar de novo" ou "Já paguei, conferir". */
  principal: { rotulo: string; acao: "assinar" | "conferir" | "reler" } | null;
  /** "Ver no Marketplace" (a página do item no console). */
  marketplace: string | null;
  /** Depois do "Assinar": a tela espera o pagamento e oferece voltar à oferta. */
  voltar: string | null;
  /** A tela está só esperando (licença sendo lida, oferta sendo lida, pagamento aguardado): mostra o giro. */
  esperando: boolean;
}
export interface EntradaVista {
  portao: Exclude<Portao, { estado: "livre" }>;
  rotulo: string;
  /** A oferta do main (`modulos:oferta`): undefined = ainda lendo. */
  oferta: { naConta: boolean; aVenda: { rotulo: string; centavos: number } | null } | undefined;
  /** A espera depois do "Assinar"; null = não há pagamento em andamento. */
  espera: EsperaCompra | null;
}
/** O texto da oferta no portão, para cada vista da página Módulos (a decisão é a dela; a frase é a do app). */
function textoDaVista(v: VistaOferta, rotulo: string, venceu: boolean): string {
  const antes = venceu ? `A assinatura do "${rotulo}" nesta máquina venceu. ` : "";
  if (v.tipo === "oferta") return `${antes}Para usar este app, assine o "${rotulo}". O pagamento abre no navegador. Assim que ele for confirmado, a licença da sua conta vai para esta máquina e o app abre sozinho.`;
  if (v.tipo === "aviso" && v.principal) return `O "${rotulo}" já está na sua conta meu-bot. Falta liberar nesta máquina: ela passa a usar a licença da sua conta, e o app abre em seguida.`;
  return `${antes}Para usar este app, a sua conta meu-bot precisa do "${rotulo}", e ele não está à venda pelo app agora. Veja no Marketplace. Quando a assinatura estiver na sua conta, toque em "Conferir minha conta" e o app abre.`;
}
/** A espera do pagamento, com o desfecho do portão (o app abre) no lugar do da página Módulos (os módulos liberam). */
export function textoDaEsperaNoPortao(e: EsperaCompra, rotulo: string): string {
  return e.fase === "aguardando"
    ? `Aguardando o pagamento do "${rotulo}"… Assim que ele for confirmado, o app abre sozinho.`
    : `Ainda não vi o pagamento do "${rotulo}" confirmado na sua conta. A confirmação pode levar alguns minutos. Se você já pagou, toque em "Já paguei, conferir".`;
}
export function vistaDoPortao(e: EntradaVista): VistaDoPortao {
  const titulo = e.rotulo;
  if (e.portao.estado === "conferindo") return { titulo, texto: "Conferindo a sua assinatura nesta máquina…", principal: null, marketplace: null, voltar: null, esperando: true };
  if (e.portao.estado === "sem-leitura") return { titulo, texto: "Não consegui ler a licença desta máquina. Confira a internet e tente de novo.", principal: { rotulo: "Tentar de novo", acao: "reler" }, marketplace: null, voltar: null, esperando: false };
  if (e.espera !== null) return { titulo, texto: textoDaEsperaNoPortao(e.espera, e.rotulo), principal: { rotulo: "Já paguei, conferir", acao: "conferir" }, marketplace: null, voltar: "Voltar à oferta", esperando: e.espera.fase === "aguardando" };
  if (e.oferta === undefined) return { titulo, texto: "Vendo como liberar o app nesta máquina…", principal: null, marketplace: null, voltar: null, esperando: true };
  const v = vistaDaOferta({ local: false, liberado: false, naConta: e.oferta.naConta, rotulo: e.rotulo, aVenda: e.oferta.aVenda });
  const rotulo = e.oferta.aVenda?.rotulo ?? e.rotulo;
  const texto = textoDaVista(v, rotulo, e.portao.venceu);
  if (v.tipo === "oferta") return { titulo, texto, principal: { rotulo: v.assinar, acao: "assinar" }, marketplace: v.marketplace, voltar: null, esperando: false };
  if (v.tipo === "aviso") return { titulo, texto, principal: v.conferir === null ? null : { rotulo: v.conferir, acao: "conferir" }, marketplace: v.marketplace, voltar: null, esperando: false };
  // "nada" e "lendo" não saem daqui (liberado é false e a oferta já chegou); por via das dúvidas, a tela espera.
  return { titulo, texto: "Vendo como liberar o app nesta máquina…", principal: null, marketplace: null, voltar: null, esperando: true };
}
/** Os atalhos que levariam para fora da tela de bloqueio (terminal, paleta, conversa nova, tela dividida): com o portão fechado não fazem nada. */
export const ATALHOS_TRAVADOS: readonly string[] = ["j", "k", "n", "\\"];
