/**
 * Anexos na conversa (add-on `meu-bot-anexos`), lado de I/O; a regra pura está em anexos-core.ts.
 * - O add-on vale pela licença da conta meu-bot (`licencaDaConta`), não pela da máquina: quem faz o trabalho é o app,
 *   e não há o passo "Liberar na máquina". Comprou no Marketplace, o app relê a conta e o clipe passa a anexar.
 * - Bot neste computador: o caminho do arquivo vai como está. Bot em outra máquina: o arquivo vai por scp para uma pasta
 *   de passagem lá (`ANEXOS_DIR/<conversa>/<lote>`), apagada depois de `ANEXOS_DIAS` dias, e o caminho de lá vai no texto.
 *
 * Os caminhos chegam do renderer (arrastar do Finder só dá o caminho no lado da janela, webUtils.getPathForFile): aqui
 * se confere que cada um é um arquivo comum dentro do limite. Ele só vai para a máquina da própria pessoa.
 */
import { dialog, type BrowserWindow } from "electron";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import type { AnexoEscolhido, AnexosEstado } from "../../shared/ipc";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { atualizarConta, contaView } from "../conta/conta";
import { acessoAddonNaLicenca, testeOk } from "../licenca/licenca";
import { licencaDaConta } from "../licenca/licenca-maquina";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { getAnexosEscolha } from "../app/settings";
import { runSsh, scpPara } from "../whatsapp/whatsapp";
import type { ModuloAssinarResultado } from "../../shared/ipc";
import { ADDON_ANEXOS, ANEXO_MAX_BYTES, ANEXOS_DESLIGADO_MSG, ANEXOS_MAX, ANEXOS_REQUIRED_MSG, anexosLigados, homeDoLote, nomeDoCaminho, nomeNaMaquina, nomesSemRepetir, pastaDoLote, scriptDoLote, type AnexoGuardado } from "./anexos-core";

/** A conta tem o add-on em dia (a cópia da licença que o app tem; `atualizarConta` a relê). */
const comAddon = (): boolean => acessoAddonNaLicenca(licencaDaConta(), ADDON_ANEXOS) === "ok";
/** Sem o add-on, no teste grátis do Pro (licenca.ts › testeOk): a pessoa testa com todos os recursos, e os anexos saem com o fim do teste. */
const peloTeste = (): boolean => { const l = licencaDaConta(); return !comAddon() && l !== null && testeOk(l.license); };
export const anexosLiberados = (): boolean => comAddon() || peloTeste();

/** Conta de super admin (o Pro sem prazo): o adicional vem incluído e, sem escolha da pessoa, ligado. */
const incluido = (): boolean => contaView().conta?.licenca.semPrazo === true;
/** Ligado sem escolha: o super admin e quem está no teste (para testar, sem procurar o interruptor). */
const ligados = (): boolean => anexosLigados(getAnexosEscolha(), incluido() || peloTeste());

/** Segunda camada (a janela só mostra o clipe com o adicional ligado): sem ele, a mensagem com anexos não sai. */
export function assertAnexos(): void {
  if (!anexosLiberados()) throw new Error(ANEXOS_REQUIRED_MSG);
  if (!ligados()) throw new Error(ANEXOS_DESLIGADO_MSG);
}

/** O cartão da página Módulos e a caixa de escrever: liberado e ligado, ou a oferta do catálogo (preço e página do Marketplace). */
export async function estadoDosAnexos(): Promise<AnexosEstado> {
  const logado = contaView().conta !== null;
  if (anexosLiberados()) return { liberado: true, ligado: ligados(), incluido: incluido(), ...(peloTeste() && !incluido() ? { peloTeste: true as const } : {}), logado, aVenda: null };
  const o = await ofertaDoProduto(LOCAL_HOST, ADDON_ANEXOS).catch(() => null);
  return { liberado: false, ligado: false, incluido: false, logado, aVenda: o?.aVenda ?? null };
}

/** "Assinar" do cartão: o checkout do adicional no navegador, o mesmo caminho do "Assinar" dos módulos. */
export const assinarAnexos = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_ANEXOS);

/** "Já assinei, conferir" (e a volta do foco à janela): relê a conta na API e diz o estado de novo. */
export async function conferirAnexos(): Promise<AnexosEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[anexos] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDosAnexos();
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

/** O clipe: o seletor de arquivos do sistema (vários de uma vez). Lista vazia = cancelou. */
export async function escolherAnexos(win: BrowserWindow | null): Promise<AnexoEscolhido[]> {
  assertAnexos();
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
