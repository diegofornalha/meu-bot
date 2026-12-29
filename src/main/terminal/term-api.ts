/**
 * Terminal do app controlado de fora (Claude Code neste Mac): o mesmo molde do Navegador (nav-api.ts), mas o
 * socket fica SÓ neste Mac (/tmp/<app>-<uid>/term.sock, 0600) e nunca vai pelo túnel para as máquinas: lá
 * quem pede seria o agente, e o terminal é o shell da pessoa. Tudo que é digitado aparece no xterm da aba, na
 * hora, para a pessoa ver.
 *
 * API (JSON): GET /terminais · POST /abrir {maquina?} (aba nova na janela da máquina) · POST /ler {id, linhas?}
 * · POST /digitar {id, texto, enter?} | {id, tecla} · POST /fechar {id}: encerra a sessão e a aba (como o × da aba)
 * · POST /dividir {id} | {pagina: "navegador"|"tutoriais"|"acervo"|"vazia", maquina?}: mais uma coluna à direita (quantas a
 *   largura da janela comportar) · POST /juntar {id?|pagina?, maquina?}: tira essa coluna, ou todas
 * · POST /nota {texto}: uma linha de quem está dirigindo o app de fora, para a faixa de depuração ("vou pedir ao agente…");
 *   devolve `visivel: false` quando o modo está desligado (a nota foi só ao log, ninguém viu)
 * · POST /depuracao {on: true|false|null}: liga/desliga o modo de depuração (null = padrão da variante)
 * Rotas do app em si (6 nov; o scripts/app-mcp.mjs e o controle externo por MCP usam as duas famílias):
 * · GET /app: nome, versão, tema, janelas abertas (qual em foco) e máquinas conhecidas
 * · GET /uso: a pessoa está usando o app agora? {emUso, motivos[], ociosoHaSeg, conversaOcupada, terminais, janelaEmFoco}
 *   (uso-core.ts). É o que `scripts/app-fechar.mjs` pergunta antes de fechar o app para reinstalar; só leitura
 * · POST /janela {maquina}: abre (ou traz) a janela de uma máquina do ~/.ssh/config, ou "local"
 * · POST /pagina {pagina, maquina?}: põe uma página na frente (tutoriais, acervo, inspector, modulos, extensao, conta-google, gmail, computador, navegador)
 * · POST /tema {tema: system|light|dark} · POST /print {maquina?, marcas?}: a janela inteira como PNG (png_base64, ≤ 1280 px)
 * A interface do app em si (25 nov): o que o Navegador já tinha para as páginas da web, agora na janela do app, com os
 * mesmos trechos (nav-scripts.ts). Fica só neste socket, que não vai pelo túnel: o agente da máquina nunca a alcança.
 * · POST /ui/ler {maquina?}: o texto da janela e os botões, links e campos à vista, numerados (webviews e terminais ficam
 *   de fora: têm as ferramentas deles) · POST /ui/clicar {n | texto | seletor} · POST /ui/digitar {texto, n?, seletor?, enter?}
 * · POST /erros {maquina?, desde?, limite?}: erros e avisos do console da interface dessa janela, quedas e travamentos
 * · POST /log {linhas?, filtro?, desde?}: as últimas linhas do meu-bot.log deste app
 * · POST /menu: os itens do menu nativo aberto (o da aba da conversa, o do WhatsApp), ou null · POST /menu/escolher {rotulo | fechar}
 * · POST /conversa/exportar {id, formato?: md|json}: o texto da conversa, sem o "Salvar como"
 * · Nas rotas /ui/…, alvo: "pagina" mira a página embutida que está à vista (Inspector, página de módulo), que é outra
 *   página dentro da janela; as abas do Navegador ficam com as rotas dele, que respeitam de quem é cada aba
 * · POST /estado {maquina?}: o retrato da máquina (configurações, WhatsApp, Claude, Ollama, Google, backup, licença, módulos)
 * · POST /conversas {maquina?}: as conversas da máquina · POST /conversa/ler {id, ultimas?}: as últimas mensagens de uma
 * · POST /comandos {maquina?}: tudo o que a paleta de comandos oferece (ações, conversas, tutoriais), com o id de cada item
 * · POST /comando {id}: roda um deles · POST /conversa/enviar {texto, id?}: manda a mensagem na conversa da frente,
 *   ou na conversa desse id sem trazê-la para a frente
 * · Só no meu-bot-admin: POST /suporte/mensagens {maquina, conversa} e POST /suporte/enviar {maquina, conversa, texto}: as
 *   mensagens do Suporte Claude numa conversa do espelho e mandar uma nova (vai ao chat da pessoa; fica no registro)
 * · POST /ui/tecla {tecla}. Agir na interface é execução (um clique desconecta o WhatsApp ou sai da conta): o controle
 *   externo só oferece as três com "Executar comandos e código" ligado (FERRAMENTAS_EXECUCAO).
 * Quem pede vem no cabeçalho `X-Meu-Bot-Dono` (o mesmo do Navegador, nav-donos-core.ts) e aparece como selo no
 * terminal ("✳️ Claude Code (Mac) · digitou"), para a pessoa saber quem está mexendo.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow, desktopCapturer, powerMonitor, screen, systemPreferences, webContents, type WebContents } from "electron";
import type { Theme } from "../../shared/ipc";
import { controlDir } from "../app/control-dir";
import { allMainWindows, broadcast, hostOfWindow, lastFocusedWindow, openMainWindow, sendWhenLoaded, windowForHost } from "../app/windows";
import { isValidHost, setLastHost, settingsView, updateSettings } from "../app/settings";
import { temaDoAppEscolhido } from "../tema/tema-adicional";
import { isTheme } from "../app/settings-normalize";
import { appTitle, caps, produto } from "../app/variant";
import { inspectorLigadoAgora } from "../inspector/ligado";
import { hostsDoSeletor, maquinaUnicaDoApp } from "../maquina/so-este-mac-core";
import { LOCAL_HOST } from "../maquina/localBackend";
import { listSshHosts } from "../maquina/sshConfig";
import { PAGINAS_APP, paginasDeDividir, paginasDoControle } from "../controle-remoto/controle-remoto-core";
import { paginaDoApp } from "../../shared/sem-paginas";
import { closeTerminal, liveTerminals, replayTerminal, terminalById, waitNewTerminal, writeTerminal } from "./terminal";
import { entradaDigitar, textoDoTerminal } from "./term-api-core";
import { anyConversationBusy, getConversation } from "../conversa/conversation";
import { decideUso, USO_LIMITE_SEG } from "../app/uso-core";
import { parseDono, type Dono } from "../navegador/nav-donos-core";
import { GRAVACAO_CONTROLE, GRAVACAO_DESLIGAR, GRAVACAO_ESTADO, GRAVACAO_LIGAR, respostaGravacao } from "./gravacao-scripts";
import { alvoDeClique, alvoDeDigitacao, apertar, clicarScript, cliqueDireitoScript, codigoDaTecla, comErro, DESMARCAR_SCRIPT, digitarValorScript, focarScript, MARCAR_SCRIPT, readScript, valorOuErro } from "../navegador/nav-scripts";
import { log } from "../maquina/backend";
import { adminSuporteEnviar, adminSuporteMensagens } from "../admin/support-admin";
import { errosDaJanela, lerLog } from "../app/erros-janela";
import { suporteLigado } from "../suporte-remoto/suporte-estado";
import { ponteParaDiagnostico } from "../ponte-local/ponte";
import { colherDiagnostico } from "../conta/diagnostico";
import { assertTerminalDoSuper } from "../licenca/acesso";
import { enviarMensagem, enviarNaConversa, LISTAR_COMANDOS, rodarComando } from "./ui-acoes-core";
import { conversasDaMaquina, estadoDaMaquina, exportarConversa, lerConversa } from "../controle-remoto/estado";
import { escolherNoMenu, menuAberto } from "../app/menu-aberto";
import { browserWebContents } from "../navegador/browser";
import { estado as estadoDepuracao, evento as eventoDepuracao, modoDepuracao, registrarAcao, setDepuracao } from "../app/depuracao";

export const termSocketPath = (): string => path.join(controlDir(), "term.sock");

interface Req { id?: unknown; maquina?: unknown; linhas?: unknown; texto?: unknown; enter?: unknown; tecla?: unknown; pagina?: unknown; on?: unknown; tema?: unknown; n?: unknown; seletor?: unknown; marcas?: unknown; desde?: unknown; limite?: unknown; filtro?: unknown; ultimas?: unknown; alvo?: unknown; direito?: unknown; rotulo?: unknown; fechar?: unknown; formato?: unknown; conversa?: unknown }
/** O que a leitura da interface pula: o conteúdo das webviews (Navegador, Inspector, módulos) e dos terminais não é interface do app. */
const UI_IGNORAR = "webview, .xterm";
const assentar = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Roda o trecho numa página e devolve o valor; o erro lançado lá chega aqui com a mensagem dele. */
const naPagina = async (wc: WebContents, script: string): Promise<unknown> => valorOuErro(await wc.executeJavaScript(comErro(script), true));
const naJanela = (w: BrowserWindow, script: string): Promise<unknown> => naPagina(w.webContents, script);
/** Os ids das páginas embutidas (<webview>) que estão à vista na janela, de cima para baixo. */
const WEBVIEWS_A_VISTA = `[...document.querySelectorAll("webview")].filter((v) => { const r = v.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!v.checkVisibility || v.checkVisibility()); }).map((v) => { try { return v.getWebContentsId(); } catch { return null; } }).filter((id) => typeof id === "number")`;
/**
 * Onde a rota /ui/… age: a janela do app, ou (alvo "pagina") a página embutida à vista que não é aba do Navegador.
 * As abas do Navegador têm dono (nav-donos-core) e ficam só com as rotas dele.
 */
async function alvoDaUi(b: Req): Promise<{ w: BrowserWindow; wc: WebContents; embutida: boolean }> {
  const w = janela(b.maquina);
  if (b.alvo === undefined || b.alvo === "app") return { w, wc: w.webContents, embutida: false };
  if (b.alvo !== "pagina") throw new Error('alvo: "app" (a interface do app, o padrão) ou "pagina" (a página embutida à vista)');
  const doNavegador = new Set(browserWebContents(hostOfWindow(w) ?? "").map((x) => x.id));
  const ids = (await naJanela(w, WEBVIEWS_A_VISTA) as number[]).filter((id) => !doNavegador.has(id));
  const wc = ids.map((id) => webContents.fromId(id)).find((x) => x !== undefined && !x.isDestroyed());
  if (wc === undefined) throw new Error("nenhuma página embutida à vista nesta janela (as abas do Navegador usam nav_ler, nav_clicar…)");
  return { w, wc, embutida: true };
}
const PAGINAS = ["navegador", "tutoriais", "acervo", "vazia"] as const;
/** O que este app sabe da própria lista de máquinas: a fixa da ficha ou só este computador, quando é o caso. */
const umaSo = (): { soEsteMac: boolean; hostLocal: boolean; hostLocalNome: string; maquinaFixa: string | null } => ({ soEsteMac: caps().soEsteMac, hostLocal: caps().hostLocal, hostLocalNome: LOCAL_HOST, maquinaFixa: caps().maquinaFixa });
/** As máquinas que o app abre: a única dele, ou este computador (onde o app o tem como máquina) mais as do ~/.ssh/config. */
const maquinasDoApp = (): string[] => hostsDoSeletor([...(caps().hostLocal ? [LOCAL_HOST] : []), ...listSshHosts()], umaSo());

/** Janela da máquina pedida (ou a última focada que tenha máquina). */
function janela(maquina: unknown): BrowserWindow {
  const wins = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && hostOfWindow(w) !== undefined);
  if (typeof maquina === "string" && maquina !== "") {
    const w = wins.find((x) => hostOfWindow(x) === maquina);
    if (w === undefined) throw new Error(`nenhuma janela aberta da máquina "${maquina}": abertas: ${wins.map((x) => hostOfWindow(x)).join(", ") || "nenhuma"}`);
    return w;
  }
  const f = lastFocusedWindow();
  const w = f !== null && wins.includes(f) ? f : wins[0];
  if (w === undefined) throw new Error("nenhuma janela de máquina aberta no app");
  return w;
}
const sessao = (id: unknown) => {
  const s = typeof id === "string" ? terminalById(id) : null;
  if (s === null) throw new Error("terminal não existe ou foi encerrado: veja /terminais");
  return s;
};
const info = (t: { id: string; host: string; n: number }) => ({ id: t.id, maquina: t.host, terminal: t.n });

/** Pedido sem identidade: ainda é alguém neste Mac (o socket é 0600), só sem nome. */
const SEM_ID: Dono = { id: "local:sem-id", rotulo: "controle local (sem identificação)", origem: "claude-code" };
/** Selo no terminal: quem usou por último e o quê. */
function marcar(s: { id: string; winId: number }, dono: Dono, acao: "abriu" | "leu" | "digitou" | "dividiu"): void {
  const w = BrowserWindow.fromId(s.winId);
  if (w !== null && !w.isDestroyed()) w.webContents.send("term:dono", { id: s.id, dono: { ...dono, acao, em: Date.now() } });
}

async function act(route: string, b: Req, dono: Dono): Promise<unknown> {
  switch (route) {
    case "/terminais": return { terminais: liveTerminals().map(info) };
    case "/abrir": {
      // App de uma página só: o renderer nem abre o terminal; responde já, sem esperar a aba que não vem.
      if (caps().paginaUnica !== null) throw new Error("este app é de uma página só: não tem terminal");
      // Máquina do produto: quem não é super admin não abre terminal; responde já com o motivo, sem esperar a aba que não vem.
      await assertTerminalDoSuper();
      const w = janela(b.maquina);
      const antes = new Set(liveTerminals().map((t) => t.id));
      w.webContents.send("term:ask", { kind: "new" });
      const id = await waitNewTerminal(w.id, antes);
      if (id === null) throw new Error("a aba nova do terminal não abriu a tempo (veja a janela do app)");
      const t = liveTerminals().find((x) => x.id === id)!;
      marcar(t, dono, "abriu");
      await new Promise((r) => setTimeout(r, 800)); // o prompt chegar
      return { ...info(t), tela: textoDoTerminal(replayTerminal(terminalById(id)!), 20) };
    }
    case "/ler": {
      const s = sessao(b.id);
      marcar(s, dono, "leu");
      return { id: s.id, maquina: s.host, tela: textoDoTerminal(replayTerminal(s), typeof b.linhas === "number" ? b.linhas : 60) };
    }
    case "/digitar": {
      const s = sessao(b.id);
      const e = entradaDigitar(b);
      if ("erro" in e) throw new Error(e.erro);
      writeTerminal(s, e.dados);
      marcar(s, dono, "digitou");
      return { ok: true };
    }
    case "/dividir": {
      if (typeof b.id === "string") {
        const s = sessao(b.id);
        const w = BrowserWindow.fromId(s.winId);
        if (w === null || w.isDestroyed()) throw new Error("a janela desse terminal fechou");
        w.webContents.send("ui:split", { alvo: "terminal", id: s.id });
        marcar(s, dono, "dividiu");
        return { ok: true, direita: `terminal ${s.id}` };
      }
      const pagina = PAGINAS.find((x) => x === b.pagina);
      if (pagina === undefined) throw new Error(`diga o terminal (id) ou a página: ${PAGINAS.join(", ")}`);
      // A ficha tirou a página (ou o app é de uma página só): recusa aqui, como o /pagina, em vez de dividir no vazio.
      if (caps().paginaUnica !== null) throw new Error("este app é de uma página só: não tem tela dividida");
      if (pagina !== "vazia" && !paginasDeDividir(caps()).includes(pagina)) throw new Error(`este app não tem a página "${pagina}"`);
      janela(b.maquina).webContents.send("ui:split", { alvo: pagina });
      return { ok: true, direita: pagina };
    }
    case "/juntar": {
      if (typeof b.id === "string") {
        const s = sessao(b.id); const w = BrowserWindow.fromId(s.winId);
        if (w !== null && !w.isDestroyed()) w.webContents.send("ui:split", { alvo: "juntar", id: s.id });
        return { ok: true };
      }
      const pagina = PAGINAS.find((x) => x === b.pagina);
      janela(b.maquina).webContents.send("ui:split", pagina === undefined || pagina === "vazia" ? { alvo: "juntar" } : { alvo: "juntar", pagina });
      return { ok: true };
    }
    case "/nota": {
      const texto = typeof b.texto === "string" ? b.texto.trim().slice(0, 500) : "";
      if (texto === "") throw new Error("falta texto");
      eventoDepuracao({ origem: "nota", dono: `${dono.rotulo} (${dono.origem})`, rota: "/nota", ok: true, ms: null, resumo: texto });
      // Com o modo desligado a nota vai só ao log: quem anunciou precisa saber que ninguém viu na tela.
      return { ok: true, visivel: modoDepuracao() };
    }
    case "/fechar": {
      const s = sessao(b.id);
      closeTerminal(s);
      return { ok: true, id: s.id };
    }
    case "/depuracao": {
      const e = b.on === true ? setDepuracao(true) : b.on === false ? setDepuracao(false) : b.on === null ? setDepuracao(null) : estadoDepuracao();
      return { ligado: e.ligado, gravado: e.gravado, padraoDaVariante: e.padraoDaVariante, forcado: e.forcado };
    }
    // O app em si (as mesmas ações do Remote Control do Rambox: estado, janela, página, tema, print).
    case "/app": {
      const foco = lastFocusedWindow();
      return { app: appTitle().replace(/\s.*$/, ""), variante: produto().variant, versao: app.getVersion(), tema: settingsView().theme, janelas: allMainWindows().map((w) => ({ maquina: hostOfWindow(w), foco: w === foco })), maquinas: maquinasDoApp() };
    }
    // Quem quer fechar o app de fora (rebuild, outra sessão) pergunta antes se a pessoa está usando.
    case "/uso": {
      let ociosoSeg: number | null = null; let bloqueada = false;
      try { ociosoSeg = powerMonitor.getSystemIdleTime(); } catch { /* fica null: conta como em uso */ }
      try { bloqueada = powerMonitor.getSystemIdleState(USO_LIMITE_SEG) === "locked"; } catch { /* não bloqueada */ }
      return decideUso({ ociosoSeg, bloqueada, ocupado: anyConversationBusy(), terminais: liveTerminals().length, janelaEmFoco: BrowserWindow.getFocusedWindow() !== null });
    }
    case "/janela": {
      // App de uma máquina só (ficha com soEsteMac ou maquinaFixa): o controle externo também não abre outra, e nem
      // precisa dizer qual (o `janela_abrir` desse app não tem argumento).
      const unica = maquinaUnicaDoApp(umaSo());
      const host = typeof b.maquina === "string" && b.maquina !== "" ? b.maquina : unica ?? "";
      if (unica !== null && host !== unica) throw new Error(`este app só abre a máquina "${unica}"`);
      const local = caps().hostLocal && host === LOCAL_HOST;
      if (!local && !listSshHosts().includes(host)) throw new Error(`a máquina "${host}" não está no ~/.ssh/config${caps().hostLocal ? " (use \"local\" para este Mac)" : ""}; veja /app`);
      setLastHost(host);
      const existia = windowForHost(host) !== undefined;
      openMainWindow(host, "menu");
      return { ok: true, maquina: host, nova: !existia };
    }
    case "/pagina": {
      const pagina = PAGINAS_APP.find((p) => p === b.pagina);
      if (pagina === undefined) throw new Error(`página desconhecida; use uma de: ${PAGINAS_APP.join(", ")}`);
      if (!paginaDoApp(caps().semPaginas, pagina)) throw new Error(`este app não tem a página "${pagina}"`);
      // E as que o app nem monta (Inspector, página própria, Computador sem a capacidade): a mesma lista do pagina_abrir.
      if (!paginasDoControle({ ...caps(), inspector: inspectorLigadoAgora() }).includes(pagina)) throw new Error(`este app não tem a página "${pagina}"`);
      const w = janela(b.maquina);
      sendWhenLoaded(w, "ui:abrir-pagina", { pagina });
      return { ok: true, pagina, maquina: hostOfWindow(w) };
    }
    case "/tema": {
      if (!isTheme(b.tema)) throw new Error("tema inválido: system, light ou dark");
      const view = updateSettings({ theme: b.tema as Theme });
      // O claro ou escuro pedido entra no lugar do tema da pessoa (módulo Tema pelo chat), que fica guardado.
      await temaDoAppEscolhido();
      broadcast("settings:changed", settingsView());
      return { ok: true, tema: view.theme };
    }
    case "/print": {
      const wc = janela(b.maquina).webContents; const marcar = b.marcas === true;
      if (marcar) {
        const n = await wc.executeJavaScript(MARCAR_SCRIPT, true) as unknown;
        if (n === 0) { await wc.executeJavaScript(DESMARCAR_SCRIPT, true); throw new Error("sem elementos numerados à vista: leia a interface antes (ui_ler)"); }
        await assentar(120); // um quadro para as marcas serem pintadas
      }
      try { const img = await wc.capturePage(); return { png_base64: (img.getSize().width > 1280 ? img.resize({ width: 1280 }) : img).toPNG().toString("base64") }; }
      finally { if (marcar) await wc.executeJavaScript(DESMARCAR_SCRIPT, true).catch(() => undefined); }
    }
    case "/erros": {
      const host = hostOfWindow(janela(b.maquina)) ?? "";
      const erros = errosDaJanela(host, b.desde, b.limite);
      return { maquina: host, erros: erros.map((e) => ({ em: new Date(e.em).toISOString(), nivel: e.nivel, texto: e.texto, origem: e.origem })) };
    }
    case "/log": return lerLog({ linhas: b.linhas, filtro: b.filtro, desde: b.desde });
    case "/tela": {
      // A tela inteira do computador (não só a janela do app): só com o "Permitir suporte" ligado, que a pessoa vê.
      if (!suporteLigado()) throw Object.assign(new Error("a tela inteira só existe com o \"Permitir suporte\" ligado pela pessoa"), { status: 403 });
      // No macOS a captura da tela depende de a pessoa ter permitido (Gravação de Tela): sem isso o Electron só diz
      // "Failed to get sources". Quem dá suporte precisa saber o que pedir a ela.
      const semPermissao = "o macOS não deixou capturar a tela: peça à pessoa para permitir este app em Ajustes do Sistema › Privacidade e Segurança › Gravação de Tela e Áudio do Sistema, e reabrir o app. Enquanto isso, print_janela mostra a janela do app";
      if (process.platform === "darwin" && ["denied", "restricted"].includes(systemPreferences.getMediaAccessStatus("screen"))) throw Object.assign(new Error(semPermissao), { status: 403 });
      const d = screen.getPrimaryDisplay();
      const escala = Math.min(1, 1600 / Math.max(1, d.size.width));
      const fontes = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: Math.round(d.size.width * escala), height: Math.round(d.size.height * escala) } }).catch((e: unknown) => {
        // O primeiro pedido no macOS (permissão ainda não respondida) também falha aqui, e faz o sistema perguntar a ela.
        throw process.platform === "darwin" ? Object.assign(new Error(semPermissao), { status: 403 }) : e;
      });
      const f = fontes.find((x) => x.display_id === String(d.id)) ?? fontes[0];
      if (f === undefined || f.thumbnail.isEmpty()) throw new Error("não consegui capturar a tela deste computador");
      return { telas: fontes.length, png_base64: f.thumbnail.toPNG().toString("base64") };
    }
    case "/ponte": {
      const p = ponteParaDiagnostico();
      return { ponte: p, log: lerLog({ linhas: 60, filtro: "[ponte]" }).linhas };
    }
    case "/diagnostico": return colherDiagnostico();
    case "/estado": return estadoDaMaquina(hostOfWindow(janela(b.maquina)) ?? "");
    case "/conversas": { const host = hostOfWindow(janela(b.maquina)) ?? ""; return { maquina: host, conversas: conversasDaMaquina(host) }; }
    case "/conversa/ler": return lerConversa(hostOfWindow(janela(b.maquina)) ?? "", b.id, b.ultimas);
    case "/comandos": {
      const w = janela(b.maquina);
      return { maquina: hostOfWindow(w), comandos: await naJanela(w, LISTAR_COMANDOS) };
    }
    case "/comando": {
      if (typeof b.id !== "string" || b.id === "") throw new Error("falta id (veja comando_listar)");
      const w = janela(b.maquina);
      await naJanela(w, rodarComando(b.id));
      await assentar(300);
      return { ok: true, id: b.id, maquina: hostOfWindow(w) };
    }
    case "/suporte/mensagens":
    case "/suporte/enviar": {
      if (!caps().supportAdmin) throw new Error("só o meu-bot-admin fala como Suporte Claude");
      const host = typeof b.maquina === "string" ? b.maquina : "";
      if (!host.startsWith("suporte-") || !isValidHost(host)) throw new Error("maquina: o alias de suporte da pessoa (suporte-…)");
      const conversa = typeof b.conversa === "string" ? b.conversa : "";
      if (route === "/suporte/mensagens") return { maquina: host, conversa, mensagens: await adminSuporteMensagens(host, conversa) };
      const r = await adminSuporteEnviar(host, conversa, b.texto, "mcp");
      return { ok: true, maquina: host, ...r, aviso: r.ligada ? "aparece no chat dela quando o app estiver aberto" : "não achei esta conversa no app dela: vai para a conversa mais recente" };
    }
    case "/conversa/enviar": {
      const texto = typeof b.texto === "string" ? b.texto.trim() : "";
      if (texto === "") throw new Error("falta texto");
      // Com id: a mensagem vai àquela conversa, na janela da máquina dela, sem trazê-la para a frente.
      if (b.id !== undefined) {
        const conv = typeof b.id === "string" ? getConversation(b.id) : undefined;
        if (conv === undefined || (typeof b.maquina === "string" && b.maquina !== "" && b.maquina !== conv.host)) throw new Error("conversa não encontrada nesta máquina: veja os ids em conversas_listar");
        const w = janela(conv.host);
        await naJanela(w, enviarNaConversa(conv.id, texto));
        return { ok: true, maquina: conv.host, id: conv.id };
      }
      const w = janela(b.maquina);
      await naJanela(w, enviarMensagem(texto));
      return { ok: true, maquina: hostOfWindow(w) };
    }
    case "/ui/ler": {
      const { w, wc, embutida } = await alvoDaUi(b);
      const lido = await wc.executeJavaScript(readScript(embutida ? "" : UI_IGNORAR), true) as Record<string, unknown>;
      const { marcas: _m, ...resto } = lido; if (!embutida) delete resto["url"]; // a url da janela do app é um caminho de arquivo
      return { maquina: hostOfWindow(w), alvo: embutida ? "pagina" : "app", ...resto };
    }
    case "/ui/clicar": {
      const { w, wc } = await alvoDaUi(b);
      // O clique direito abre os menus nativos (o da aba, o do WhatsApp), que se leem e escolhem por /menu.
      // O ponto clicado (centro do elemento, em pixels da página, com a largura e a altura dela) volta para quem grava a
      // tela saber onde mirar o zoom e por onde passar o cursor (o Estúdio de tela do meu-bot-video).
      const ponto = await naPagina(wc, (b.direito === true ? cliqueDireitoScript : clicarScript)(alvoDeClique(b)));
      await assentar(300); // a tela repinta antes da próxima leitura
      return { ok: true, maquina: hostOfWindow(w), ...(ponto !== null && typeof ponto === "object" ? { ponto } : {}) };
    }
    case "/ui/digitar": {
      if (typeof b.texto !== "string") throw new Error("falta texto");
      const { w, wc } = await alvoDaUi(b);
      // Campo de valor: entra direto, com os eventos (funciona com a janela atrás). Área editável: digitação de verdade.
      const alvo = alvoDeDigitacao(b);
      await naPagina(wc, GRAVACAO_CONTROLE);
      if (await naPagina(wc, digitarValorScript(alvo, b.texto)) !== true) { await naPagina(wc, focarScript(alvo)); wc.focus(); await wc.insertText(b.texto); }
      if (b.enter === true) { apertar(wc, "Return"); await assentar(300); }
      return { ok: true, maquina: hostOfWindow(w) };
    }
    case "/ui/gravacao": {
      const { w, wc } = await alvoDaUi(b);
      const r = await naPagina(wc, b.on === true ? GRAVACAO_LIGAR : b.on === false ? GRAVACAO_DESLIGAR : GRAVACAO_ESTADO);
      return { ok: true, maquina: hostOfWindow(w), ...respostaGravacao(r) };
    }
    case "/ui/tecla": {
      const { w, wc } = await alvoDaUi(b);
      await naPagina(wc, GRAVACAO_CONTROLE);
      apertar(wc, codigoDaTecla(b.tecla));
      await assentar(300);
      return { ok: true, maquina: hostOfWindow(w) };
    }
    case "/menu": return { menu: menuAberto() };
    case "/menu/escolher": return { ok: true, ...escolherNoMenu(b.rotulo, b.fechar) };
    case "/conversa/exportar": return exportarConversa(hostOfWindow(janela(b.maquina)) ?? "", b.id, b.formato);
    default: throw Object.assign(new Error(`rota desconhecida: ${route}`), { status: 404 });
  }
}

let server: http.Server | null = null;
export async function startTermApi(): Promise<void> {
  if (server !== null) return;
  const sock = termSocketPath();
  try { fs.unlinkSync(sock); } catch { /* não existia */ }
  const s = http.createServer((req, res) => { void handle(req, res); });
  await new Promise<void>((resolve, reject) => { s.once("error", reject); s.listen(sock, () => { s.off("error", reject); resolve(); }); });
  fs.chmodSync(sock, 0o600);
  server = s;
  log(`[terminal] controle local em ${sock}`);
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const route = (req.url ?? "/").split("?")[0] ?? "/";
  const send = (code: number, body: unknown): void => { const s = JSON.stringify(body); res.writeHead(code, { "Content-Type": "application/json; charset=UTF-8", "Content-Length": Buffer.byteLength(s) }); res.end(s); };
  let body: Req = {};
  if (req.method === "POST") {
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Req; } catch { return send(400, { erro: "JSON inválido" }); }
  }
  const r = await atenderNoApp(route, body as Record<string, unknown>, parseDono(req.headers["x-meu-bot-dono"]) ?? SEM_ID);
  send(r.status, r.corpo);
}

/**
 * Uma rota deste controle, no próprio processo, com o mesmo registro do socket: é por aqui que o controle externo
 * (MCP) chega ao app quando não há socket Unix (Windows) — a mesma API, sem o salto. Nunca lança.
 */
export async function atenderNoApp(route: string, corpo: Record<string, unknown>, dono: Dono): Promise<{ status: number; corpo: unknown }> {
  const body = corpo as Req;
  const t0 = Date.now();
  try {
    const r = await act(route, body, dono);
    if (route !== "/terminais" && route !== "/ler" && route !== "/ui/ler" && !["/uso", "/erros", "/log", "/comandos", "/estado", "/conversas", "/conversa/ler", "/conversa/exportar", "/menu"].includes(route)) log(`[terminal] controle (${dono.origem}: ${dono.id}): ${route}${typeof body.id === "string" ? ` ${body.id}` : ""}`);
    // /nota já entrou no fluxo como "nota" dentro do act(); as outras rotas entram como ações do terminal (o /print sem o PNG).
    if (route !== "/nota") registrarAcao({ origem: "terminal", dono, rota: route, corpo: body as Record<string, unknown>, t0, resultado: route === "/print" || route === "/tela" ? { png: true } : r });
    return { status: 200, corpo: r };
  } catch (e) {
    const st = (e as { status?: number }).status ?? 400;
    const msg = e instanceof Error ? e.message : String(e);
    registrarAcao({ origem: "terminal", dono, rota: route, corpo: body as Record<string, unknown>, t0, erro: msg });
    return { status: st, corpo: { erro: msg } };
  }
}
