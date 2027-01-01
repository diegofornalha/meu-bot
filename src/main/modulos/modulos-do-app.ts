/**
 * Os módulos do app que se instalam (src/shared/modulos-do-app.ts: a cobrinha, o Inspector, o Acesso pela web, o
 * Controle externo e o Mais contas do Claude), no
 * processo principal: anota em que máquina cada um está ligado, a cada leitura dos módulos de uma máquina (a listagem
 * da página Módulos e a leitura de quando a janela abre, licenca/adicional.ts › lerModulosNaAbertura) e a cada ligar,
 * desligar ou remover, e avisa as janelas (a visão das configurações leva o mapa). É o que faz o recurso valer na
 * janela da máquina sem esperar ela responder, como o `temaHosts` do Tema pelo chat.
 *
 * O que não tem janela segue "alguma máquina": o Inspector (a interface dele sobe neste computador), o Acesso pela web
 * e o Controle externo (o servidor de cada um é do app). Quando o módulo sai da última máquina, o que estava de pé para.
 */
import type { ModulosLista } from "../../shared/ipc";
import { MODULO_ACESSO_WEB, MODULO_CONTROLE_EXTERNO, MODULO_INSPECTOR, ehModuloDoApp, moduloDoAppEmAlguma, modulosDoAppNasListas } from "../../shared/modulos-do-app";
import { acessoWebSemModulo } from "../acesso-web/acesso-web";
import { getModulosDoAppHosts, setModuloDoAppHost, settingsView } from "../app/settings";
import { broadcast } from "../app/windows";
import { desligarSemModulo } from "../controle-remoto/controle-remoto";
import { pararInspector } from "../inspector/inspector";
import { log } from "../maquina/backend";

function anotar(host: string, estados: Readonly<Record<string, boolean>>): void {
  const mudaram: string[] = [];
  for (const [modulo, ligado] of Object.entries(estados)) {
    if (!setModuloDoAppHost(modulo, host, ligado)) continue;
    mudaram.push(modulo);
    log(`[modulos-do-app] ${host}: módulo ${modulo} ${ligado ? "ligado" : "desligado"}`);
  }
  if (mudaram.length === 0) return;
  const mapa = getModulosDoAppHosts();
  // Sem o módulo em máquina nenhuma, a interface do Inspector (o processo do npx) não fica de pé sem a página.
  if (mudaram.includes(MODULO_INSPECTOR) && !moduloDoAppEmAlguma(mapa, MODULO_INSPECTOR)) pararInspector();
  // E o acesso pela web desliga: a pessoa tirou (ou desligou) o módulo que o instalava.
  if (mudaram.includes(MODULO_ACESSO_WEB) && !moduloDoAppEmAlguma(mapa, MODULO_ACESSO_WEB)) void acessoWebSemModulo().catch((e: unknown) => { log(`[modulos-do-app] não desliguei o acesso pela web: ${e instanceof Error ? e.message : String(e)}`); });
  // O controle externo também: "Desligar" no cartão dele é o módulo, e sem módulo em máquina nenhuma o controle desliga.
  if (mudaram.includes(MODULO_CONTROLE_EXTERNO) && !moduloDoAppEmAlguma(mapa, MODULO_CONTROLE_EXTERNO)) desligarSemModulo();
  broadcast("settings:changed", settingsView());
}

/** A listagem dos módulos da máquina: anota o que está ligado nela (máquina sem resposta não muda nada). */
export function anotarModulosDoApp(host: string, listas: readonly ModulosLista[]): void {
  const estados = modulosDoAppNasListas(listas);
  if (estados !== null) anotar(host, estados);
}
/** Ligar, desligar ou remover um módulo deu certo: se é um módulo do app, as janelas acompanham na hora. */
export function moduloDoAppMudou(host: string, id: string, ligado: boolean): void { if (ehModuloDoApp(id)) anotar(host, { [id]: ligado }); }
