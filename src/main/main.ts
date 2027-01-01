/**
 * Arranque do app: instância única, argumentos (atalhos da mesa), menu, seletor, entrada rápida, túneis e
 * energia. Os handlers IPC moram em ipc/ (comuns e do meu-bot normal) e admin/ (meu-bot-admin); aqui só se
 * compõe: registerIpc, initPicker e o que depende da variante (caps()).
 */
import { retomarExclusoes } from "./conversa/excluir";
import { ligarDepuracao } from "./app/depuracao";
import { iniciarSuporteMensagens } from "./client/suporte-mensagens";
import { aoConcluirFumaca, falharFumaca, fumacaAtalhosLigada, fumacaLigada, fumacaMolduraLigada, fumacaNavegadorLigada, fumacaPonteLigada, fumacaSuporteLigada, fumacaTelaLigada, fumacaWslLigada, ligarFumaca, segurarFumacaWsl } from "./app/fumaca";
import { provaDaTela } from "./maquina/tela-prova";
import { provaDosAtalhos } from "./app/shortcuts-prova";
import { app, BrowserWindow, dialog, powerMonitor } from "electron";
import { onVersaoMinima } from "./maquina/backend";
import { LOCAL_HOST } from "./maquina/localBackend";
import { ponteArranque, ponteEncerrar } from "./ponte-local/ponte";
import { ligarMoldura } from "./app/moldura";
import { aplicarTema, ligarTema } from "./tema/tema";
import { provaDaMoldura } from "./app/moldura-prova";
import { provaDoNavegador } from "./navegador/nav-prova";
import { encerrarSuporteRemoto, ligarSuporteRemoto, provaDoSuporte } from "./suporte-remoto/suporte-remoto";
import { provaDaPonteWindows } from "./ponte-local/ponte-windows";
import { closeTunnel, ehSemBackend, ensureTunnel, log, markSuspect, onTunnelState, revalidate } from "./maquina/tunnel";
import { TIQUE_MS, saltoDoRelogio, sonoFoiAvisado } from "./maquina/sono-core";
import { getConversation, loadConversations } from "./conversa/conversation";
import { getAceleracaoHardware, getLastHost, getQuickEntry, loadSettings, setLastHost, setQuickEntryStatusProvider } from "./app/settings";
import { applyQuickEntryShortcut, disposeQuickEntry, initQuickEntry, quickEntryStatus } from "./app/quickEntry";
import { loadMemory } from "./conversa/memory";
import { caps, produto, userDataName } from "./app/variant";
import { personInfo } from "./admin/support-admin";
import { adminPickerSource } from "./admin/picker-source";
import { migrateAdminPessoas } from "./admin/user-data";
import { herdarDe, useVariantUserData, fundirDe, relatorioFusao } from "./app/user-data";
import { registerIpc } from "./ipc/index";
import { applyStagedOnQuit, onAntesDeRelancar, onAntesDeVoltar, onExigeSuper, applyUpdate as applyUpdateNow, atualizarAgora as atualizarAgoraNow, checkIfStale as checkUpdateIfStale, checkNow as checkUpdateNow, disposeUpdater, initUpdater, lastUpdateErrorWasNetwork, noteVersaoMinima, onUpdateState, updateMenuState } from "./atualizacao/updater";
import { checkNow as checkNetNow, disposeNet, initNet, onBackOnline } from "./app/net";
import { installBrowserHooks } from "./navegador/browser";
import { startTermApi } from "./terminal/term-api";
import { startControleRemoto, stopControleRemoto } from "./controle-remoto/controle-remoto";
import { limparSessaoAntiga, pararInspector, pararInspectorSemAcesso } from "./inspector/inspector";
import { ativarExtensao, encerrarExtensao } from "./extensao/extensao";
import { encerrarRecursos, iniciarRecursos } from "./recursos/recursos";
import { getBackendPort, getControleRemoto, guardarAntesDeVoltar } from "./app/settings";
import { installAppMenu, refreshAppMenu } from "./app/menu";
import { changeWindowZoom } from "./app/zoom";
import { aberturaDoApp, abrirAppOuSeletor, abrirEsteMac, abrirMaquinaUnica, clientPickerSource, prepararMaquinaFixa, hostPadraoAtual, initPicker, mostrarSeletorOuEsteMac, podeAbrirMaquina, seletorPodeAbrirAgora, showPicker } from "./maquina/picker";
import { rotuloDaMaquinaUnica } from "./maquina/so-este-mac-core";
import { registerUsuariosMacIpc, showUsuariosMac } from "./usuarios-mac/usuarios-mac-janela";
import { hostFromArgv, reliefHostFromArgv } from "./app/shortcuts";
import { initRelief, showRelief } from "./app/relief";
import { listSshHosts } from "./maquina/sshConfig";
import { aliasWsl, iniciarWsl, pararWsl, prepararWsl } from "./maquina/wsl";
import { allMainWindows, broadcast, disposeWindows, getLastFocusedHost, hostOfWindow, lastFocusedWindow, openMainWindow, sendToHost, sendWhenLoaded } from "./app/windows";
import { esquemaDe } from "./app/variant-core";
import { aoReceberUrl, instalarOpenUrl, registrarEsquema, tratarArgv } from "./conta/deep-link";
import { parseLinkConfiguracoes, parseLinkConversa } from "./conta/deep-link-core";
import { acordarAcessoWeb, encerrarAcessoWeb, iniciarAcessoWeb } from "./acesso-web/acesso-web";
import { iniciarSegundoPlano, voltarDoFundo } from "./acesso-web/segundo-plano";
import { iniciarDiagnostico } from "./conta/diagnostico";
import { iniciarRecados } from "./conta/recados";
import { iniciarAvisosDeModulos } from "./modulos/modulos-avisos";
import { aoEntrar, aoMudarConta, aoRetornarAuth, aoRetorno, aoSair, contaEntrada, papelConfirmado } from "./conta/conta";

// Modo de fumaça (MEU_BOT_FUMACA=<arquivo>, a prova automática do app empacotado): sem a variável não faz nada. Antes
// de tudo, para um erro do arranque já entrar no relatório.
ligarFumaca();

// Cada produto além do meu-bot tem userData próprio (senão dividiria pasta e trava de instância). Antes de tudo.
// O admin traz o pessoas.json antigo; um produto da pessoa (um derivado com `herdaDe`) nasce como cópia do meu-bot dela.
{ const ud = userDataName(); const de = produto().herdaDe; if (ud !== null) useVariantUserData(ud, caps().supportAdmin ? migrateAdminPessoas : de !== null ? herdarDe(de, produto().abreEm !== null) : undefined); }
// O meu-bot adota a pasta do antigo meu-bot-crm (uma vez; a origem fica como backup). Depois de herdar, antes de ler qualquer coisa.
{ const fd = produto().fundeDe; if (fd !== null && !app.commandLine.hasSwitch("user-data-dir")) fundirDe(fd)(app.getPath("userData"), app.getPath("appData")); }

// `app.disableHardwareAcceleration()` só vale ANTES do ready, então as configurações são lidas aqui, logo depois de
// a pasta de dados estar decidida. `loadSettings` é idempotente: o whenReady torna a chamar sem efeito colateral.
loadSettings();
if (!getAceleracaoHardware()) app.disableHardwareAcceleration();

// Staging (recompilado várias vezes por dia): o Chromium não guarda a chave dos cookies no Keychain. Com assinatura
// própria (sem Team ID da Apple) cada build é "outro app" para o macOS e o pedido de senha voltava a cada rebuild,
// mesmo com "Permitir Sempre". Produção segue no Keychain até haver certificado Apple. Custo em staging, uma vez na
// troca: os logins do Navegador e o que o safeStorage guardou (Google, Tailscale) precisam ser refeitos.
if (produto().canal === "staging") app.commandLine.appendSwitch("use-mock-keychain");

// Esquema do deep link do login da conta (`meu-bot://auth?…`, um por produto). O `open-url` do macOS precisa estar
// ligado antes do `ready`: com o app fechado, o clique no link o abre e o evento chega ainda no arranque.
const ESQUEMA = esquemaDe(produto());
instalarOpenUrl(ESQUEMA);

// Uma instância só: abrir o app de novo (Dock, Finder, `open -a`) mostra o seletor de máquinas; chegando pelo deep
// link do login (Windows/Linux: a URL vem nos argumentos da instância nova), só o retorno é tratado, sem seletor.
if (!app.requestSingleInstanceLock()) {
  // Na fumaça, sair calado seria um relatório que nunca chega: o motivo vai para o arquivo e o app sai com 1.
  if (fumacaLigada()) falharFumaca("outra instância deste app já está aberta: a fumaça não subiu"); else app.quit();
} else {
  app.on("second-instance", (_event, argv) => { voltarDoFundo(); if (!tratarArgv(argv, ESQUEMA)) openFromArgs(argv); });
}

/**
 * `--host=<x>` abre a janela da máquina direto (atalho da mesa); qualquer outra coisa abre o seletor. Num app sem lista
 * de máquinas (caps.soEsteMac), tudo vai para Este Mac, ou só para o login sem a conta (so-este-mac-core.ts).
 */
function openFromArgs(argv: readonly string[]): void {
  // meu-bot-admin-mac: o app é só a janela das contas deste Mac.
  if (caps().usuariosMac) { showUsuariosMac(); return; }
  const relief = reliefHostFromArgv(argv);
  if (relief !== null) { showRelief(relief); return; }
  const host = hostFromArgv(argv);
  const so = aberturaDoApp(host);
  if (so.destino === "login") { showPicker(); return; }
  if (so.destino === "sem-maquina-fixa") { showPicker({ error: prepararMaquinaFixa(so.host) }); return; }
  if (so.destino === "maquina-fixa") {
    if (so.ignorado !== null) log(`[abertura] app de máquina fixa: o atalho para "${so.ignorado}" abre "${so.host}"`);
    abrirMaquinaUnica(so.host, host === null ? "startup" : "shortcut");
    return;
  }
  if (so.destino === "este-mac") {
    if (so.ignorado !== null) log(`[abertura] app só de Este Mac: o atalho para "${so.ignorado}" abre Este Mac`);
    abrirEsteMac(host === null ? "startup" : "shortcut");
    return;
  }
  if (host === null) { abrirAppOuSeletor(); return; }
  // Portão da conta: sem sessão neste Mac, o atalho da mesa cai no seletor (que abre no cartão de login).
  if (!contaEntrada()) { showPicker({ preselect: host }); return; }
  // Gestão: conta sem papel de admin não abre máquina nem pelo atalho; o seletor diz por quê.
  if (!podeAbrirMaquina()) { showPicker(); return; }
  if ((host !== LOCAL_HOST || !caps().hostLocal) && !listSshHosts().includes(host)) { showPicker({ error: `A máquina "${host}" do atalho não está no ~/.ssh/config.`, preselect: host }); return; }
  setLastHost(host);
  openMainWindow(host, "shortcut");
}

app.whenReady().then(() => {
  // "Este Windows": a fumaça com MEU_BOT_FUMACA_WSL roda o preparo de verdade (o mesmo do botão) e espera por ele; fora
  // dela, a abertura sobe a distro e o sshd (ou retoma um preparo pela metade) antes da primeira sondagem.
  if (fumacaWslLigada()) segurarFumacaWsl(aliasWsl() === null ? Promise.resolve({ ok: false, estado: "sem-suporte", alias: "", erro: "este app não tem o Este Windows (caps.hostWsl)", log: [], ms: 0 }) : prepararWsl());
  // "Permitir suporte": a fumaça com MEU_BOT_FUMACA_SUPORTE=1 prova o controle do app aberto para o suporte.
  if (fumacaSuporteLigada()) segurarFumacaWsl(provaDoSuporte());
  // Computador: a fumaça com MEU_BOT_FUMACA_TELA=1 instala a tela no "Este Windows", liga e abre o noVNC pelo forward.
  if (fumacaTelaLigada()) segurarFumacaWsl(provaDaTela());
  // Navegador do agente: a fumaça com MEU_BOT_FUMACA_NAVEGADOR=1 prova a porta com senha, o túnel de volta e o MCP da máquina.
  if (fumacaNavegadorLigada()) segurarFumacaWsl(provaDoNavegador());
  // Atalhos na mesa: a fumaça com MEU_BOT_FUMACA_ATALHOS=<pasta> cria, abre e remove os atalhos da Área de Trabalho.
  const pastaDosAtalhos = fumacaAtalhosLigada();
  if (pastaDosAtalhos !== null) segurarFumacaWsl(provaDosAtalhos(pastaDosAtalhos));
  // A moldura do Windows: a fumaça com MEU_BOT_FUMACA_MOLDURA=<pasta> abre uma janela de máquina, confere e fotografa.
  const pastaDaMoldura = fumacaMolduraLigada();
  if (pastaDaMoldura !== null) segurarFumacaWsl(provaDaMoldura(pastaDaMoldura));
  const pastaDaProva = fumacaPonteLigada();
  if (pastaDaProva !== null) segurarFumacaWsl(process.platform === "win32" ? provaDaPonteWindows(pastaDaProva) : Promise.resolve({ ok: false, estado: "sem-suporte", alias: "ponte", erro: "a prova da ponte do Windows só roda no Windows", log: [], ms: 0 }));
  else void iniciarWsl();
  loadSettings();
  // O tema (o do app ou o da pessoa, módulo Tema pelo chat) entra antes da primeira janela, e cada janela nova o recebe.
  ligarTema();
  void aplicarTema();
  loadMemory();
  loadConversations();
  registerIpc({ person: personInfo });
  // Aviso único depois de adotar a pasta do antigo meu-bot-crm: o que veio e o que precisa ser refeito.
  if (relatorioFusao !== null) {
    const r = relatorioFusao;
    void dialog.showMessageBox({ type: "info", title: "meu-bot", message: `Trouxe o que você tinha no ${r.origem}.`, detail: `${r.conversas} ${r.conversas === 1 ? "conversa veio" : "conversas vieram"} junto, com favoritos, memória e preferências. O CRM no Gmail abre com o seu plano. Só o login do Google (tutorial 14) e os logins do Navegador precisam ser refeitos uma vez. A pasta do ${r.origem} ficou intacta, como cópia de segurança.`, buttons: ["Entendi"] });
  }
  installAppMenu({
    openPicker: () => { if (caps().usuariosMac) showUsuariosMac(); else mostrarSeletorOuEsteMac(); },
    rotuloMaquinaUnica: rotuloDaMaquinaUnica({ soEsteMac: caps().soEsteMac, hostLocal: caps().hostLocal, maquinaFixa: caps().maquinaFixa }),
    toggleSettings: () => {
      // Só as janelas de máquina têm Configurações; seletor e alívio ignoram.
      const win = BrowserWindow.getFocusedWindow() ?? lastFocusedWindow();
      if (win !== null && !win.isDestroyed() && hostOfWindow(win) !== undefined) win.webContents.send("ui:toggle-settings", {});
    },
    zoom: (action) => { changeWindowZoom(action); },
    abrir: (oQue) => {
      const win = BrowserWindow.getFocusedWindow() ?? lastFocusedWindow();
      if (win !== null && !win.isDestroyed() && hostOfWindow(win) !== undefined) win.webContents.send("ui:abrir", { oQue });
    },
    permitirSuporte: () => {
      const win = BrowserWindow.getFocusedWindow() ?? lastFocusedWindow();
      const host = win !== null && !win.isDestroyed() ? hostOfWindow(win) : undefined;
      if (win === null || host === undefined || host === LOCAL_HOST) { void dialog.showMessageBox({ type: "info", message: "Abra primeiro a janela da sua máquina.", detail: "O suporte chega pela conexão dessa janela. Com ela aberta, escolha de novo Ajuda › Permitir suporte." }); return; }
      // Este caminho existe para quando a conversa não responde: o erro inesperado aparece para a pessoa, não só no log.
      void ligarSuporteRemoto(win, host).catch((e: unknown) => { const m = e instanceof Error ? e.message : String(e); log(`[suporte-remoto] pelo menu: ${m}`); void dialog.showMessageBox({ type: "error", message: "O suporte não ligou.", detail: m }); });
    },
    atualizacao: {
      estado: updateMenuState,
      verificar: () => { void checkUpdateNow("explicito"); },
      atualizarAgora: () => { void atualizarAgoraNow().catch((e: unknown) => log(`[atualização] "Atualizar agora" pelo menu: ${e instanceof Error ? e.message : String(e)}`)); },
      aplicar: (versao) => { void applyUpdateNow(versao, "clique").catch((e: unknown) => log(`[atualização] pelo menu: ${e instanceof Error ? e.message : String(e)}`)); },
    },
  });
  // O Electron não tem item de menu reativo: o menu se refaz a cada mudança para "Reiniciar para atualizar" aparecer.
  onUpdateState(refreshAppMenu);
  initPicker(caps().supportAdmin ? adminPickerSource : clientPickerSource);
  if (caps().usuariosMac) registerUsuariosMacIpc();
  initRelief();
  initUpdater();
  iniciarDiagnostico();
  iniciarRecados();
  iniciarAvisosDeModulos();
  // A troca sai por app.exit (sem will-quit): o backend local e o Ollama do modo grátis deste Mac fecham antes, senão ficam
  // órfãos segurando a porta e o app reaberto não sobe os dele.
  onAntesDeRelancar(() => { ponteEncerrar(); closeTunnel(); });
  // Ponte local: sshd ou processo que sobrou de uma abertura anterior (queda brusca) cai antes de qualquer janela.
  ponteArranque();
  // Escolher a versão (super admin): o papel vem do servidor na hora; voltar guarda as configurações que a velha apagaria.
  onExigeSuper(async () => {
    const p = await papelConfirmado();
    if (p === null) throw new Error("não consegui confirmar a sua conta agora (entre na conta e confira a internet)");
    if (p.admin !== "super") throw new Error("só um super admin pode escolher a versão do app");
    return p.email;
  });
  onAntesDeVoltar(guardarAntesDeVoltar);
  // O backend de cada máquina diz no hello a versão mínima do app que atende: abaixo dela, a janela bloqueia até atualizar.
  onVersaoMinima(noteVersaoMinima);
  // Internet deste Mac (faixa OFFLINE). Quando volta: revalida os túneis, reabre o das janelas abertas que
  // caíram e refaz a checagem de atualização se ela falhou por rede.
  initNet();
  ligarMoldura();
  installBrowserHooks();
  // Na fumaça, nem o controle local nem o MCP sobem: o socket (/tmp/<app>-<uid>/term.sock) e a porta são do app, não
  // da pasta de dados, e uma fumaça ao lado do app aberto (--user-data-dir) tomaria o socket dele.
  const controle = caps().controleRemoto && !fumacaLigada();
  // O socket do controle local é Unix: no Windows não existe, e o controle externo atende no próprio processo.
  if (controle && process.platform !== "win32") void startTermApi().catch((e: unknown) => { log(`[terminal] controle local não subiu: ${e instanceof Error ? e.message : String(e)}`); });
  // Controle remoto (MCP): só se a pessoa ligou em Configurações; porta ocupada fica como erro no estado, não derruba nada.
  // Inspector (módulo): o arquivo de sessão de uma execução anterior que caiu não fica no disco, e a conta que perde o
  // adicional Controle externo com a interface de pé a encerra (a chave dela também cai no portão do controle externo).
  limparSessaoAntiga();
  aoMudarConta(pararInspectorSemAcesso);
  // Página própria de um app derivado: ativa antes de qualquer janela abrir (só quando a ficha tem `extensao`; não lança).
  ativarExtensao();
  // Recursos do app (docs/guia/recursos.md): os que o pacote leva e a pessoa ligou; como a extensão, não lançam.
  iniciarRecursos();
  iniciarAcessoWeb();
  iniciarSegundoPlano(() => { abrirAppOuSeletor(); });
  // Mensagens do Suporte Claude: o app da pessoa busca as que o admin deixou na máquina (client/suporte-mensagens.ts).
  iniciarSuporteMensagens();
  // Sobe com o que está gravado, com ou sem o adicional: sem ele, o servidor de pé é o que responde ao cliente da
  // pessoa que o Controle externo (MCP) agora é um adicional e onde assinar (o portão é por pedido, controle-remoto.ts).
  if (controle && getControleRemoto().ligado) void startControleRemoto().catch((e: unknown) => { log(`[mcp] não subiu: ${e instanceof Error ? e.message : String(e)}`); });
  onBackOnline(() => {
    acordarAcessoWeb();
    markSuspect(); void revalidate();
    const hosts = new Set(allMainWindows().map((w) => hostOfWindow(w)).filter((h): h is string => h !== undefined && h !== LOCAL_HOST));
    // Só onde a janela usa túnel (o mesmo caps().tunnel do pré-aquecimento): no admin, reabrir aqui dava "túnel: erro"
    // na barra das pessoas sem o nosso backend (o este Mac, 10 nov 2026), sem nada que precisasse dele.
    if (caps().tunnel) for (const h of hosts) void ensureTunnel(h, getBackendPort(h)).catch(() => { /* a próxima mensagem tenta de novo */ });
    if (lastUpdateErrorWasNetwork()) void checkUpdateNow("rede-voltou");
  });
  // A entrada rápida é do chat: o meu-bot-admin não a sobe nem registra o atalho global; nem o app de página única,
  // que não tem conversa onde a pergunta cairia.
  if (caps().chat && caps().paginaUnica === null) {
    setQuickEntryStatusProvider(quickEntryStatus);
    initQuickEntry({
      // Sem janela e sem máquina nenhuma (só onde o host "local" não é oferecido): o seletor abre no lugar.
      mainWindow: () => { const w = lastFocusedWindow(); if (w !== null) return w; const host = getLastFocusedHost() ?? getLastHost() ?? hostPadraoAtual(); if (host === null) { mostrarSeletorOuEsteMac(); return null; } return openMainWindow(host, "quick"); },
      hostLabel: (win) => { const h = hostOfWindow(win) ?? "?"; return h === LOCAL_HOST ? "este Mac" : h; },
    });
    const qe = getQuickEntry();
    applyQuickEntryShortcut(qe.enabled, qe.shortcut);
  }
  // Deep link do login da conta: registra o esquema e passa a ouvir as URLs (as que chegaram antes saem agora);
  // conta.ts confere o state e troca o code pela sessão.
  registrarEsquema(ESQUEMA);
  // `meu-bot://app/v1/settings?id=sobre` (molde do Grok Bot): abre as Configurações da janela em uso naquela seção;
  // sem janela de máquina, reabre a última; sem nenhuma, o seletor. Qualquer outra URL é o retorno do login.
  aoReceberUrl((url) => {
    // `meu-bot://app/v1/conversa?id=…` ("Copiar link" no menu da conversa): abre a janela da máquina daquela conversa
    // e a põe na frente. Só navega, e só para conversa que existe aqui; sem conta ou sem a conversa, o app só vem à frente.
    const conversa = parseLinkConversa(url, ESQUEMA);
    if (conversa !== null) {
      const conv = conversa.id === null ? undefined : getConversation(conversa.id);
      log(`[deep link] conversa: ${conversa.id === null ? "id fora do formato" : conv === undefined ? `"${conversa.id}" não existe neste computador` : `"${conv.id}" em ${conv.host}`}`);
      if (conv === undefined || !caps().chat || !podeAbrirMaquina()) {
        const w = lastFocusedWindow();
        if (w !== null && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else mostrarSeletorOuEsteMac();
        app.focus({ steal: true });
        return;
      }
      const win = openMainWindow(conv.host, "shortcut");
      if (win.isMinimized()) win.restore();
      win.show(); win.focus(); app.focus({ steal: true });
      sendWhenLoaded(win, "ui:focus-conversation", { conversationId: conv.id });
      return;
    }
    const cfg = parseLinkConfiguracoes(url, ESQUEMA);
    if (cfg === null) { void aoRetornarAuth(url); return; }
    log(`[deep link] configurações: id "${cfg.id}" → ${cfg.grupo ?? "sem seção"}`);
    const focada = BrowserWindow.getFocusedWindow() ?? lastFocusedWindow();
    const ultimo = getLastFocusedHost();
    const win = focada !== null && !focada.isDestroyed() && hostOfWindow(focada) !== undefined ? focada : ultimo !== null ? openMainWindow(ultimo, "shortcut") : null;
    if (win === null) { mostrarSeletorOuEsteMac(); return; }
    if (win.isMinimized()) win.restore();
    win.show(); win.focus(); app.focus({ steal: true });
    sendWhenLoaded(win, "ui:settings", { grupo: cfg.grupo });
  });
  // Saiu da conta (ou a API derrubou a sessão): as janelas de máquina fecham e o seletor volta, no cartão de login.
  aoSair(() => { if (caps().usuariosMac) return; for (const w of allMainWindows()) w.close(); showPicker(); });
  // App sem lista de máquinas: o login concluiu no cartão do seletor; a janela de Este Mac abre e o seletor fecha.
  aoEntrar(() => { if (rotuloDaMaquinaUnica({ soEsteMac: caps().soEsteMac, hostLocal: caps().hostLocal, maquinaFixa: caps().maquinaFixa }) !== null && podeAbrirMaquina()) mostrarSeletorOuEsteMac(); });
  // A pessoa estava no navegador e clicou em "Abrir o meu-bot" (ou o login concluiu): o app vem para a frente, na
  // janela que estava em uso; sem janela de máquina, o seletor.
  aoRetorno(() => {
    const w = lastFocusedWindow();
    if (w !== null && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else mostrarSeletorOuEsteMac();
    app.focus({ steal: true });
  });
  // Abertura: pelo seletor (Enter reabre a última máquina), ou direto na máquina de um atalho; no Windows/Linux a
  // URL do deep link também pode vir aqui.
  openFromArgs(process.argv);
  tratarArgv(process.argv, ESQUEMA);
  // Modo de depuração: o tique de 1 s do main para a faixa da janela (ligado no staging, pela paleta ou --depuracao).
  ligarDepuracao(broadcast);
  // Clicar no app (Dock, Finder) abre o seletor, ou a conversa de quem tem um bot só; para ir direto a uma máquina existe o atalho dela. O clique numa
  // notificação também dispara `activate` no macOS: aí não (ele abre a janela da máquina e foca a conversa).
  app.on("activate", () => { if (!seletorPodeAbrirAgora() || voltarDoFundo()) return; if (caps().usuariosMac) showUsuariosMac(); else abrirAppOuSeletor(); });

  // Estado do túnel de cada máquina vai para a janela dela.
  onTunnelState((host, state, detail) => {
    if (state === "ready") void retomarExclusoes(host);
    const mapped = state === "ready" ? "ready" : state === "error" ? "error" : state === "degraded" ? "degraded" : state === "connecting" ? "connecting" : "idle";
    sendToHost(host, "backend:status", { host, state: mapped, detail: state === "ready" ? "túnel ativo" : detail, ...(state === "error" && ehSemBackend(detail) ? { semBackend: true } : {}) });
  });

  // O Mac dormiu/acordou: revalida os túneis antes de confiar neles.
  let resumeTimer: NodeJS.Timeout | null = null;
  const scheduleRevalidate = (): void => {
    if (resumeTimer !== null) clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { resumeTimer = null; void revalidate(); }, 2000);
  };
  let suspensoEm: number | null = null;
  powerMonitor.on("suspend", () => { suspensoEm = Date.now(); markSuspect(); });
  powerMonitor.on("resume", () => { acordarAcessoWeb(); scheduleRevalidate(); void checkNetNow(true); checkUpdateIfStale("acordou"); });
  powerMonitor.on("unlock-screen", () => { scheduleRevalidate(); void checkNetNow(true); checkUpdateIfStale("acordou"); });
  // Sono que o sistema não avisa (despertar curto do macOS, processo suspenso): o tique chega atrasado.
  let ultimoTique = Date.now();
  setInterval(() => {
    const agora = Date.now();
    const salto = saltoDoRelogio(ultimoTique, agora);
    const avisado = sonoFoiAvisado(ultimoTique, suspensoEm);
    ultimoTique = agora;
    if (salto === 0) return;
    // Sono que o sistema avisou: o `suspend` já marcou os túneis e o `resume` revalida. Aqui só o que veio sem aviso.
    if (avisado) return;
    log(`o relógio saltou ${Math.round(salto / 1000)} s (o computador dormiu sem avisar)`);
    markSuspect(); scheduleRevalidate();
  }, TIQUE_MS).unref();
});

app.on("window-all-closed", () => {
  // No macOS o app fica no Dock; clicar nele reabre o seletor. Os túneis caem pela carência.
  if (process.platform !== "darwin") app.quit();
});

const encerrar = (): void => { encerrarAcessoWeb(); encerrarSuporteRemoto(); ponteEncerrar(); pararWsl(); pararInspector(); encerrarExtensao(); encerrarRecursos(); stopControleRemoto(); disposeNet(); disposeUpdater(); disposeQuickEntry(); disposeWindows(); closeTunnel(); };
app.on("will-quit", () => { encerrar(); applyStagedOnQuit(); });
// A fumaça sai por app.exit (sem will-quit): a mesma limpeza, menos aplicar a atualização preparada.
aoConcluirFumaca(encerrar);
