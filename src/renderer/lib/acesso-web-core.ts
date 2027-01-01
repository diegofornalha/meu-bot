/**
 * "Acesso pela web" (add-on meu-bot-acesso-web), a parte da janela sem DOM: o cartão da página Módulos (bloco
 * Adicionais), o sinal da lateral e as frases da lista de navegadores. Testável com node --test.
 */
import type { AcessoWebEstado, AoEncerrar } from "../../shared/ipc";
import { SLUG_ACESSO_WEB } from "../../shared/acesso-web.js";
import { DESLIGAR_MODULO, type VistaDoCartao } from "./cartao-adicional.js";
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import { situacao } from "../modulos/modulos-ficha.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_ACESSO_WEB = "Use este meu-bot pelo celular, numa página da web, sem instalar app: leia, responda e pare o agente.";

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDoAcessoWeb = NaJanela<Parameters<typeof situacao>[0]>;

/**
 * O cartão. null = não aparece: a conta não tem o adicional e ele não está à venda neste canal. Como o Tema pelo chat,
 * o adicional é também um módulo com repositório próprio (shared/modulos-do-app.ts): assinado, falta instalar o módulo
 * na máquina, e só com ele instalado aparece o "Permitir acesso pela web". Instalar não liga o acesso: permitir é um
 * passo à parte, com a confirmação do sistema.
 *
 * O selo e o "Desligar" são do módulo desta máquina, como em todo cartão (lib/cartao-adicional.ts › DESLIGAR_MODULO);
 * o acesso tem o par dele, "Permitir acesso pela web" e "Bloquear acesso pela web". O acesso é do app inteiro: com o
 * módulo ligado em outra máquina deste app ele segue permitido, e o selo daqui diz só isso ("Acesso permitido").
 */
export function cartaoAcessoWeb(e: AcessoWebEstado, naMaquina: ModuloDoAcessoWeb): VistaDoCartao | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_ACESSO_WEB);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : "Assinado na sua conta.";
    const abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
    const instalado = typeof naMaquina === "object", ligadoAqui = instalado && naMaquina.estado.ligado;
    if (e.ligado) {
      const linha = e.conectado
        ? "No celular, abra o endereço abaixo e entre com esta mesma conta. Na primeira vez, este computador pergunta se pode."
        : "Permitido, mas sem conexão com o servidor agora. O meu-bot tenta de novo sozinho.";
      const texto = !e.conectado ? "Sem conexão" : ligadoAqui || naMaquina === "ligado-sem-ficha" ? "Ligado" : "Acesso permitido";
      return { selo: { texto, classe: e.conectado ? "pill-on" : "" }, linha, acoes: [{ acao: "desligar", rotulo: "Bloquear acesso pela web", principal: false }, ...(ligadoAqui ? [DESLIGAR_MODULO] : []), ...(instalado ? [abrir] : [])], caminho };
    }
    if (naMaquina === "fora") return { selo: { texto: "Falta instalar", classe: "" }, linha: `${origem} Instale nesta máquina; depois é só permitir o acesso aqui e abrir este meu-bot no celular.`, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }], caminho };
    if (naMaquina === "lendo" || naMaquina === "sem-resposta") return { selo: { texto: "Adicional", classe: "" }, linha: `${origem} ${naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina."}`, acoes: [], caminho };
    // Na máquina e sem ficha neste computador: vale o que ela disse. Desligado, daqui não dá para ligar; ligado, só
    // falta permitir (o main cobra o módulo ligado em alguma máquina, e a listagem anotou esta), sem a ficha para abrir.
    if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, linha: `${origem} ${DESLIGADO_SEM_FICHA}`, acoes: [], caminho };
    if (naMaquina !== "ligado-sem-ficha" && !naMaquina.estado.ligado) return { selo: situacao(naMaquina), linha: `${origem} Ligue o módulo para poder permitir o acesso pela web.`, acoes: [{ acao: "ligar-modulo", rotulo: "Ligar", principal: true }, abrir], caminho };
    // O módulo está ligado e o acesso, bloqueado: o selo é o do módulo, e a linha diz do acesso.
    return {
      selo: naMaquina === "ligado-sem-ficha" ? { texto: "Ligado", classe: "pill-on" } : situacao(naMaquina), linha: `${origem} O acesso está bloqueado: permita para abrir este meu-bot no celular.`,
      acoes: [{ acao: "ligar", rotulo: "Permitir acesso pela web", principal: true }, ...(naMaquina === "ligado-sem-ficha" ? [] : [DESLIGAR_MODULO, abrir])], caminho,
    };
  }
  if (e.aVenda === null) return null;
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo, linha: `Adicional de ${p} por mês, à parte do plano (o Pro não o inclui). O pagamento abre no navegador; assinou, é só instalar aqui.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }], caminho,
  };
}

/** "Manter acordado": o que vale agora. A tampa fechada dorme de qualquer jeito, e isso precisa estar dito. */
export const frasesDoSono = (e: AcessoWebEstado): string => (e.acordado && !e.naTomada ? "Agora está na bateria: ele pode dormir. " : "") + "Só na tomada; a tela pode apagar. Com a tampa do notebook fechada, ele dorme.";
export const AO_ENCERRAR: readonly [AoEncerrar, string][] = [["fundo", "Continuar em segundo plano"], ["perguntar", "Perguntar"], ["tudo", "Encerrar tudo"]];

/**
 * "Permitir acesso remoto" (ou desligar) escrito na conversa. Só vale a mensagem inteira ser a ordem: "permitir acesso
 * remoto no servidor do cliente" é trabalho para o agente, e segue para ele. Quem reconhece é o app, no que a pessoa
 * digita; texto que o agente lê ou escreve nunca passa por aqui.
 */
const EDUCACAO = "(?:oi|ola|por favor|pfv|voce|eu|me|pode|poderia|consegue|quero|queria|gostaria de|preciso|agora|ja)";
const ACESSO = "(?:o |meu |o meu |um )?acesso (?:remoto(?: (?:pela web|pelo celular|pelo navegador))?|pela web|pelo celular|pelo navegador)";
const ORDEM = new RegExp(`^(?:${EDUCACAO} )*(?:(permitir|permita|permite|liberar|libere|libera|ligar|ligue|liga|ativar|ative|ativa|habilitar|habilite|habilita)|(desligar|desligue|desliga|desativar|desative|desativa|bloquear|bloqueie|bloqueia)) ${ACESSO}(?: (?:por favor|pfv|agora|aqui|do meu bot|deste computador|neste computador))*$`);
export function ordemDeAcesso(texto: string): "ligar" | "desligar" | null {
  if (texto.length > 120) return null;
  const m = ORDEM.exec(texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  return m === null ? null : m[1] !== undefined ? "ligar" : "desligar";
}
/**
 * O que o app faz com a ordem. null = o recurso não existe para esta conta, e a mensagem segue para o agente.
 * `temModulo`: o módulo dele está ligado em alguma máquina deste app (o que o main cobra para ligar); sem ele, a
 * resposta é onde instalar, em vez de uma recusa.
 */
export function passoDaOrdem(e: AcessoWebEstado | null, ordem: "ligar" | "desligar" | null, temModulo: boolean): "ligar" | "desligar" | "assinar" | "instalar" | null {
  if (e === null || ordem === null) return null;
  if (e.liberado) return ordem === "ligar" && !e.ligado && !temModulo ? "instalar" : ordem;
  return ordem === "ligar" && e.aVenda !== null ? "assinar" : null;
}
/** O que a conversa diz depois de "ligar": pode não ter ligado, se a pessoa cancelou a confirmação. */
export const avisoDaOrdem = (e: AcessoWebEstado): string => (e.ligado
  ? `Acesso pela web permitido. No celular, abra ${e.endereco} e entre com esta mesma conta. Na primeira vez, este computador pergunta se pode. Para bloquear, escreva "bloquear acesso remoto".`
  : "Acesso pela web bloqueado.");

/** O sinal da lateral, enquanto alguém usa este computador pelo celular; null = ninguém. */
export function sinalDaWeb(e: AcessoWebEstado | null): string | null {
  const dentro = e?.navegadores.filter((n) => n.dentro) ?? [];
  return dentro.length === 0 ? null : dentro.length === 1 ? `Em uso pela web: ${dentro[0]!.nome}` : `Em uso pela web: ${dentro.length} navegadores`;
}

/** "usando agora", "último acesso hoje, 14:02" ou "último acesso em 28/12/2026". */
export function ultimoAcesso(n: { vistoEm: string; dentro: boolean }, agora = new Date()): string {
  if (n.dentro) return "usando agora";
  const d = new Date(n.vistoEm);
  return d.toDateString() === agora.toDateString()
    ? `último acesso hoje, ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : `último acesso em ${d.toLocaleDateString("pt-BR")}`;
}
