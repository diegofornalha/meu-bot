/**
 * Os arquivos da mensagem (adicional Anexos na conversa, add-on `meu-bot-anexos`), lado de I/O do que é de todos: o
 * portão do envio, o seletor de arquivos e a cópia até a máquina do bot. A regra pura está em anexos-core.ts. A lista
 * de cada conversa (as etiquetas acima da caixa) e os avisos do que fica de fora moram no repositório do adicional
 * (meu-bot-modulos/meu-bot-anexos) e entram no app como recurso (docs/guia/recursos.md); o clipe é da caixa e só
 * aparece com esse recurso montado.
 * - O adicional segue a tabela (src/shared/adicionais.ts): o direito vale pela licença da conta meu-bot, e o módulo
 *   dele liga em cada máquina. A mensagem com arquivos só sai para a máquina em que os dois valem.
 * - Bot neste computador: o caminho do arquivo vai como está. Bot em outra máquina: o arquivo vai por scp para uma pasta
 *   de passagem lá (`ANEXOS_DIR/<conversa>/<lote>`), apagada depois de `ANEXOS_DIAS` dias, e o caminho de lá vai no texto.
 *
 * Os caminhos chegam do renderer (arrastar do Finder só dá o caminho no lado da janela, webUtils.getPathForFile): aqui
 * se confere que cada um é um arquivo comum dentro do limite. Ele só vai para a máquina da própria pessoa.
 */
import { dialog, type BrowserWindow } from "electron";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import type { AnexoEscolhido } from "../../shared/ipc";
import { regraDoAdicional } from "../../shared/adicionais";
import { direitoDoAdicional, maquinasDoAdicional } from "../licenca/adicional";
import { adicionalRodaNaMaquina } from "../licenca/adicional-core";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { runSsh, scpPara } from "../whatsapp/whatsapp";
import { ADDON_ANEXOS, ANEXO_MAX_BYTES, ANEXOS_MAX, ANEXOS_REQUIRED_MSG, ANEXOS_SEM_MODULO_MSG, homeDoLote, nomeDoCaminho, nomeNaMaquina, nomesSemRepetir, pastaDoLote, scriptDoLote, type AnexoGuardado } from "./anexos-core";

/**
 * Segunda camada (a janela só mostra o clipe com o recurso do adicional montado): a mensagem com arquivos só sai para
 * a máquina em que o adicional roda, pela mesma conta do carregador dos recursos (src/main/recursos/recursos.ts): o
 * direito na conta e o módulo dele ligado nela.
 */
export function assertAnexos(host: string): void {
  const regra = regraDoAdicional(ADDON_ANEXOS);
  if (regra === null) throw new Error(ANEXOS_REQUIRED_MSG);
  const direito = direitoDoAdicional(regra);
  if (!direito.liberado) throw new Error(ANEXOS_REQUIRED_MSG);
  if (!adicionalRodaNaMaquina(direito, maquinasDoAdicional(regra), host)) throw new Error(ANEXOS_SEM_MODULO_MSG);
}

/** Nome e tamanho de um arquivo deste computador; recusa o que não é arquivo comum ou passa do limite. */
async function arquivoDe(caminho: string): Promise<AnexoEscolhido> {
  let st: fs.Stats;
  try { st = await fs.promises.stat(caminho); } catch { throw new Error(`não achei o arquivo ${nomeDoCaminho(caminho)} neste computador`); }
  if (st.isDirectory()) throw new Error(`${nomeDoCaminho(caminho)} é uma pasta: anexe os arquivos dela (ou escreva o caminho na mensagem)`);
  if (!st.isFile()) throw new Error(`${nomeDoCaminho(caminho)} não é um arquivo`);
  if (st.size > ANEXO_MAX_BYTES) throw new Error(`${nomeDoCaminho(caminho)} tem mais de ${ANEXO_MAX_BYTES / 1024 / 1024} MB`);
  return { caminho, nome: nomeDoCaminho(caminho), bytes: st.size };
}

/** O clipe: o seletor de arquivos do sistema (vários de uma vez), na janela de `host`. Lista vazia = cancelou. */
export async function escolherAnexos(win: BrowserWindow | null, host: string): Promise<AnexoEscolhido[]> {
  assertAnexos(host);
  const opts: Electron.OpenDialogOptions = { title: "Anexar à conversa", buttonLabel: "Anexar", properties: ["openFile", "multiSelections"] };
  const r = win === null ? await dialog.showOpenDialog(opts) : await dialog.showOpenDialog(win, opts);
  if (r.canceled) return [];
  return Promise.all(r.filePaths.slice(0, ANEXOS_MAX).map(arquivoDe));
}

/**
 * Leva os anexos de uma mensagem até a máquina do bot e devolve o que fica guardado nela (nome e caminho de lá).
 * Este computador: o caminho como está. Outra máquina: uma pasta de lote e um scp por arquivo.
 */
export async function levarAnexos(host: string, conversa: string, caminhos: readonly string[]): Promise<AnexoGuardado[]> {
  if (caminhos.length === 0) return [];
  const arquivos = await Promise.all(caminhos.map(arquivoDe));
  if (host === LOCAL_HOST) return arquivos.map((a) => ({ nome: a.nome, caminho: a.caminho }));
  const pasta = pastaDoLote(conversa, `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`);
  const prep = await runSsh(host, scriptDoLote(pasta), 30_000);
  const home = homeDoLote(prep.stdout);
  if (home === null) throw new Error(`não consegui preparar a pasta dos anexos na máquina: ${prep.stderr.trim().split("\n").pop() || "sem resposta"}`);
  const nomes = nomesSemRepetir(arquivos.map((a) => nomeNaMaquina(a.nome)));
  const out: AnexoGuardado[] = [];
  for (const [i, a] of arquivos.entries()) {
    const rel = `${pasta}/${nomes[i]!}`;
    const up = await scpPara(host, a.caminho, rel, 5 * 60_000);
    if (up.code !== 0) {
      void runSsh(host, `rm -rf "$HOME/${pasta}"\n`, 20_000).catch(() => undefined);
      throw new Error(`não consegui mandar ${a.nome} para a máquina: ${up.stderr.trim().split("\n").pop() || "scp falhou"}`);
    }
    out.push({ nome: a.nome, caminho: `${home}/${rel}` });
  }
  log(`[anexos] ${out.length} arquivo(s) em ${host}:~/${pasta}`);
  return out;
}
