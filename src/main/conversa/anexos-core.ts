/**
 * Anexos na conversa (add-on `meu-bot-anexos`): a regra pura. O anexo é a referência ao arquivo, como no Claude Code:
 * o caminho vai no texto da mensagem e o Claude Code da máquina lê o arquivo com a ferramenta Read (imagem, PDF,
 * texto). No bot deste computador o caminho vai como está; no bot de outra máquina o main copia o arquivo antes para
 * uma pasta de passagem lá (`ANEXOS_DIR`) e manda o caminho de lá. Puro: testável com node --test.
 */

import { ANEXOS_MAX } from "../../shared/anexos";
import type { AcessoProduto } from "../licenca/licenca";
export { ADDON_ANEXOS, ANEXOS_MAX, ANEXO_MAX_BYTES, SLUG_ANEXOS } from "../../shared/anexos";

/** Pasta de passagem na máquina, relativa ao home dela: `<conversa>/<lote>/<arquivo>`. */
export const ANEXOS_DIR = ".local/share/meu-bot/anexos";
/** Lotes mais velhos que isso são apagados no envio seguinte para a mesma máquina. */
export const ANEXOS_DIAS = 7;

/** O recado do main quando a conta não tem o add-on (a janela só mostra o clipe com ele ligado). */
export const ANEXOS_REQUIRED_MSG = "Anexar arquivos é o adicional \"Anexos na conversa\": assine na página Módulos (lateral › Módulos) e a mensagem segue com os arquivos.";
/** Comprado, mas desligado neste app. */
export const ANEXOS_DESLIGADO_MSG = "Os anexos estão desligados neste app: ligue em Módulos › Anexos na conversa e envie de novo.";

/**
 * Ligado neste app: a escolha da pessoa na página Módulos; sem escolha ainda, o padrão. O padrão é desligado (quem
 * compra liga), menos para o super admin, que já tem o adicional incluído e o recebe ligado.
 */
export const anexosLigados = (escolha: boolean | null, incluido: boolean): boolean => escolha ?? incluido;

/** O que o cartão da página Módulos e a caixa de escrever precisam saber dos anexos (o mesmo formato de AcessoAoAdicional, licenca/adicional-core.ts). */
export interface AcessoAosAnexos { liberado: boolean; ligado: boolean; incluido: boolean; peloTeste?: true }
/**
 * Quem tem os anexos neste app, pela licença da conta:
 * - o add-on em dia ("ok"): liberado, e ligado só quando a pessoa liga na página Módulos (quem compra liga);
 * - sem o add-on, no teste grátis do Pro (`teste`, licenca.ts › testeOk): liberado e, sem escolha, ligado, para a pessoa
 *   testar com todos os recursos; acabou o teste, sai junto;
 * - super admin: incluído e, sem escolha, ligado. O que o libera continua sendo o add-on, que a API dá a ele com o
 *   catálogo inteiro;
 * - o resto (ausente, vencido, sem licença lida): a oferta.
 */
export function acessoAosAnexos(addon: AcessoProduto, superAdmin: boolean, escolha: boolean | null, teste: boolean): AcessoAosAnexos {
  const peloTeste = addon !== "ok" && teste;
  if (addon !== "ok" && !peloTeste) return { liberado: false, ligado: false, incluido: false };
  return { liberado: true, ligado: anexosLigados(escolha, superAdmin || peloTeste), incluido: superAdmin, ...(peloTeste && !superAdmin ? { peloTeste: true as const } : {}) };
}
/** O modo grátis (Ollama) não lê arquivos: não tem a ferramenta Read do Claude Code. */
export const ANEXOS_SEM_CLAUDE_MSG = "O modo grátis não lê arquivos. Troque para Conversa ou Agente (botão redondo, à esquerda da caixa) e envie de novo.";

/** Um anexo guardado na mensagem: o nome que a pessoa vê e o caminho que o Claude Code lê (na máquina do bot). */
export interface AnexoGuardado { nome: string; caminho: string }

/**
 * O pedido de anexos que chega do renderer: lista de caminhos absolutos deste computador, sem repetir, até
 * `ANEXOS_MAX`. undefined/null = sem anexos. Qualquer outra forma é recusa com o motivo.
 */
export function caminhosDoPedido(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Error("anexos inválidos");
  const out: string[] = [];
  for (const c of v) {
    if (typeof c !== "string" || c.length === 0 || c.length > 4096 || c.includes("\0") || !absoluto(c)) throw new Error("anexo inválido: caminho que não é absoluto");
    if (!out.includes(c)) out.push(c);
  }
  if (out.length > ANEXOS_MAX) throw new Error(`no máximo ${ANEXOS_MAX} arquivos por mensagem`);
  return out;
}
/** Absoluto no macOS/Linux (`/…`) ou no Windows (`C:\…`, `\\servidor\…`). */
const absoluto = (c: string): boolean => c.startsWith("/") || /^[A-Za-z]:[\\/]/.test(c) || c.startsWith("\\\\");

/** O nome de um caminho deste computador, com a barra do macOS e a do Windows. */
export const nomeDoCaminho = (c: string): string => c.split(/[\\/]/).filter((p) => p !== "").pop() ?? "arquivo";

/**
 * Nome seguro para a pasta de passagem na máquina (vai numa linha de shell e no texto da mensagem): letras, números,
 * ponto, hífen e sublinhado; o resto vira "_". Guarda a extensão, que diz ao Claude Code o que o arquivo é.
 */
export function nomeNaMaquina(nome: string): string {
  const limpo = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[._]+/, "");
  if (limpo === "" || /^_*$/.test(limpo)) return "arquivo";
  if (limpo.length <= 100) return limpo;
  const ponto = limpo.lastIndexOf(".");
  const ext = ponto > 0 && limpo.length - ponto <= 12 ? limpo.slice(ponto) : "";
  return limpo.slice(0, 100 - ext.length) + ext;
}

/** Os nomes de um lote sem repetir: o segundo "foto.png" vira "foto-2.png". */
export function nomesSemRepetir(nomes: readonly string[]): string[] {
  const usados = new Set<string>();
  return nomes.map((n) => {
    if (!usados.has(n)) { usados.add(n); return n; }
    const ponto = n.lastIndexOf(".");
    const [base, ext] = ponto > 0 ? [n.slice(0, ponto), n.slice(ponto)] : [n, ""];
    let i = 2;
    while (usados.has(`${base}-${i}${ext}`)) i++;
    const novo = `${base}-${i}${ext}`;
    usados.add(novo);
    return novo;
  });
}

/** A pasta do lote, relativa ao home da máquina: `<ANEXOS_DIR>/<conversa>/<lote>`. */
export const pastaDoLote = (conversa: string, lote: string): string =>
  `${ANEXOS_DIR}/${conversa.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80) || "conversa"}/${lote.replace(/[^A-Za-z0-9_-]/g, "") || "lote"}`;

/**
 * O script que prepara a pasta do lote na máquina e varre os lotes velhos (mais de `ANEXOS_DIAS` dias); a última linha
 * útil é `HOME=<home da máquina>`, para o main montar o caminho absoluto que vai no texto.
 */
export const scriptDoLote = (pasta: string): string =>
  `mkdir -p "$HOME/${pasta}" && find "$HOME/${ANEXOS_DIR}" -mindepth 2 -maxdepth 2 -type d -mtime +${ANEXOS_DIAS} -exec rm -rf {} + 2>/dev/null; ` +
  `find "$HOME/${ANEXOS_DIR}" -mindepth 1 -maxdepth 1 -type d -empty -delete 2>/dev/null; [ -d "$HOME/${pasta}" ] && echo "HOME=$HOME"\n`;
/** O home que o `scriptDoLote` devolveu; null = a pasta não foi criada. */
export const homeDoLote = (stdout: string): string | null => /^HOME=(\/.*)$/m.exec(stdout)?.[1]?.trim() ?? null;

/**
 * O que vai no texto da mensagem para o modelo: o pedido de leitura e um caminho por linha. Fica na mensagem do
 * histórico, então uma conversa achatada (sem retomada de sessão) ainda diz quais arquivos a pessoa mandou.
 */
export function blocoDosAnexos(anexos: readonly AnexoGuardado[]): string {
  if (anexos.length === 0) return "";
  return `[Arquivos anexados pela pessoa. Leia cada um com a ferramenta Read antes de responder:]\n${anexos.map((a) => `- ${a.caminho}`).join("\n")}`;
}

/** Os anexos guardados numa mensagem lida do disco: só os que têm nome e caminho; o resto some. */
export function anexosGuardados(v: unknown): AnexoGuardado[] {
  if (!Array.isArray(v)) return [];
  return v.filter((a): a is AnexoGuardado => a !== null && typeof a === "object" && typeof (a as AnexoGuardado).nome === "string" && typeof (a as AnexoGuardado).caminho === "string" && (a as AnexoGuardado).caminho !== "")
    .slice(0, ANEXOS_MAX).map((a) => ({ nome: a.nome, caminho: a.caminho }));
}
