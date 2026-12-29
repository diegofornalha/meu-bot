import type { Mexeu } from "../shared/desfazer.js";
import type { ZoomAction, ZoomState, BrowserAgentState, BrowserExtensionInfo, NavFavorito, NavService, NavWorkspace, NavWorkspaces, CrmInfo, CrmDiag, CrmLocal, LicenseView, NetState, UpdateState, AccountStatus, ClaudeAuthInfo, ClaudeLoginEvent, ContasClaudeView, ObjectiveChoice, ObjectiveInfo, WaMarkPatch, WhatsappChat, WhatsappEvent, WhatsappReplyChoice, WhatsappStatus, WhatsappThreadMessage, WhatsappMenuAction, WhatsappGroup, WhatsappGroups, WhatsappGroupMenuAction, WhatsappGroupPatch, WhatsappOrigin, WhatsappArchive, AudioSetup, VoiceReplyMode, VozId, SupportInfo, SupportShare, Capabilities, ToolEvent, BackendModel, BackendStatusEvent, ContextEvent, DoneEvent, ErrorEvent, ExportFormat, MemoryView, SettingsView, StoredConversationView, SuporteNaConversa, TabMenuAction, TabMenuState, Theme, StatusLineSegments, ContaEstado, ContaEvento, ContaId , DonoInfo } from "../shared/ipc";
import { hostAccent } from "./lib/host-color.js";
import { byId as $, el, rotular } from "./lib/dom.js";
import { icone, pintarIcones } from "./lib/icones.js";
import { CHAVE_LATERAL, CLASSE_DUO_FECHADO, CLASSE_LISTA_NA_TELA, CLASSE_TRILHO, estadoDaLateral, listaNaTelaDoDuo, mediaDuoFechado, preferenciaDaLateral, proximaLateral } from "./lib/dobra.js";
import type { PreferenciaDaLateral } from "./lib/dobra.js";
import { deviceLine, licenseSummary } from "./lib/admin-view.js";
import type { PageTab } from "./lib/pages-types.js";
import { produtoSoDoApp } from "./lib/pagina-unica.js";
import { mountSuportePage } from "./admin/suporte-page.js";
import { mountAuditoriaPage } from "./admin/auditoria-page.js";
import { mountUsuariosPage } from "./admin/usuarios-page.js";
import { mountClaudeGlobalPage } from "./admin/claude-global-page.js";
import { mountLinkPublicoPage } from "./admin/link-publico-page.js";
import { mountPrepararPage } from "./admin/preparar-page.js";
import { mountBotMirror, type BotMirror } from "./admin/bot-mirror.js";
import { ipcErrorText } from "./lib/ipc-error.js";
import { avisoSemConta, estadoTexto, nomeConta, usoTexto } from "./lib/contas-claude.js";
import { planMascots } from "./lib/intro-mascots.js";
import { mountSnake } from "./snake.js";
import { ACERVO_SKILLS, installPrompt } from "./lib/acervo.js";
import { hostLabel, setHostNicknames } from "./lib/probe-text.js";
import { shellBlockToPaste, xtermTheme } from "./lib/terminal.js";
import { ID_INFO_TEXT, ID_INFO_TITLE, infoBalloon } from "./lib/info-balloon.js";
import { GUIDE_ACTION_LABEL, TUTORIAIS, emptyFlags, guideTabTitle, parseTutMemory, parseTutPulados, sidebarBadge, tutorialState, tutorialBadge, tutoriaisDoApp, tutorialTemPagina, visibleTutorials, type GuideContext, type GuideFlagName, type GuideFlags, type GuideTarget, type Tutorial, type TutorialState } from "./lib/tutoriais.js";
import { REPLY_NOTE, REPLY_OPTIONS, listedNumbers, parseWaNumbers, replyChoiceOf } from "./lib/whatsapp-resposta.js";
import { GRUPOS_AVISO, GRUPOS_QUEM_NOTA, grupoAlvo, quemEscolhido } from "./lib/whatsapp-grupos.js";
import { gruposDeAgentes, matizDoModelo, modelosDaMaquina, perfilNoMenu, rotuloDoModelo } from "../shared/modelos.js";
import { LEVEL_OPTIONS, OBJECTIVE_OPTIONS } from "./lib/objetivo.js";
import { desenharBlocos } from "./lib/desenhos.js";
import { renderMarkdown } from "./lib/markdown.js";
import { MODELOS_PIPELINE, etapasDoTexto, validarPipeline } from "./lib/crm-modelos.js";
import { groupByDate, inicialDe, matches, normalize, previaDaConversa, shortDate, type SidebarConversation } from "./lib/sidebar.js";
import { separarFixadas } from "../shared/conversa-marcas.js";
import { MODULO_CONEXOES, REPO_CONEXOES, juntarMcps, type McpDoTurno } from "../shared/mcps.js";
import { rotuloDoId } from "./lib/mcps-core.js";
import { linhasDoCartao } from "./lib/cartao-conversa-core.js";
import { abrirCartaoConversa, fecharCartaoConversa } from "./conversa/cartao.js";
import { abrirListaDeMcps, fecharListaDeMcps, listaDeMcpsAberta } from "./conversa/mcps.js";
import { dropCache, readCache, writeCache, type CacheStore, type Cached } from "./lib/cache.js";
import { conversationReferenceText, grupoReferenceText, waReferenceText } from "./lib/reference.js";
import { providerLabel } from "./lib/provider-label.js";
import { CHAVE_PAGINAS, SEM_MODO, SEM_MODO_RE, etiquetaPro, grupoAgente, iconeDoModo, paginasAbertas, partesNovaConversa, placeholderDaCaixa, resumoAgente, rotuloDoResumo } from "./lib/casca.js";
import { nesteComputador } from "./lib/plataforma.js";
import { textosDaPagina } from "./lib/textos-da-pagina.js";
import { updateBlockerText, updateStateText } from "./lib/update-text.js";
import { offlineBarText } from "./lib/offline-text.js";
import { acessoDaPagina, acessoModulos, navegadorAccess, crmAccess, statuslineAccess, browserAccess, displayUrl, proBlockText, proEmVigor, tabLabel, type ProAccess, crmProprioOk, modulosNaLicenca } from "./lib/pro.js";
import { mountModulosPage } from "./modulos/modulos-page.js";
import { pintarMenuDeModos } from "./conversa/menu-modos.js";
import { CHAVE_FORA_DA_LATERAL, lerForaDaLateral, mudarForaDaLateral, PAGINAS_TIRAVEIS } from "./lib/paginas-na-lateral-core.js";
import { idDaLinha, type ModuloNaLateral } from "./modulos/modulos-lateral-core.js";
import { COBRINHA, telaVazia, type TelaVazia } from "./modulos/modulos-cobrinha.js";
import { inspectorLigado, ofereceInspector } from "../shared/inspector-modulo.js";
import { ligarCobrinhaGuia } from "./modulos/cobrinha-guia.js";
import { paginaModulos } from "./modulos/modulos-crm.js";
import { mountContaGoogle } from "./conta-google/conta-google-page.js";
import { mountGmail } from "./gmail/gmail-page.js";
import { gmailGuiaFato, ligarGmailGuia, refreshGmailGuia } from "./gmail/gmail-guia.js";
import { mountComputador } from "./computador/computador-page.js";
import { mountInspector } from "./inspector/inspector-page.js";
import { montarExtensao } from "./extensao/extensao.js";
import { ligarRecursos } from "./recursos/recursos.js";
import { pintarRecursos } from "./recursos/recursos-config.js";
import { navegadorDoRecurso, tirarRecursoDaBarra } from "./navegador/nav-recursos.js";
import type { PaginaDeExtensao } from "./extensao/api.js";
import { clampSplitRatio, maxColunas, minDireita, parseSplitPref, splitAdd, splitLabel, splitLayout, splitPrefPageIds, SPLIT_MIN_PX } from "./lib/split.js";
import { recorteOculto, recorteTitulo, recortesPara, parseRecortesPref, type Recorte, type RecortesPref } from "./lib/recortes.js";
import { favLabel, favOf, favTitleFor } from "./lib/favoritos.js";
import { rankPalette, type PaletteItem } from "./lib/palette-rank.js";
import { AGORA, APERTO_MAX, ESPACO_THRESHOLDS, apertoQueCabe, buildSegments, gruposDaLinha, isClaudeModel, previewLine, segmentosPadrao, SL_TEST_COMMAND, thresholdToWarn, timeUntil } from "./lib/status-line.js";
import { advanceOnboard, FINAL_MESSAGE, SKIPPED_MESSAGE, TOUR_INVITE, initialOnboardState, pickFeedback, welcomeMessage, type Feedback, type OnboardEvent, type OnboardState } from "./lib/onboarding.js";
import { firstReplyOnHost, FALLBACK_TUTORIAL, clAuth, enterClaude, ligarContasAgente, logoutClaude, navHostsIn, offerClaudeLogin, offerContaExigida, offerSkillFromTurn, refreshClaudeLine, refreshContasClaude, renderContasClaude, contasClaudeView } from "./agente/contas-agente.js";
import { ctx, ehRemoto } from "./app/ctx.js";
import { conferirPassos } from "./tutoriais/passos.js";
import { abaFixaAtual, inserirAba, activatePage, closePage, pintarLinhaAtiva, deactivatePage, definePage, pintarFixada, pintarVazias, paginaAbre, ehVazia, ligarPaginas, openPage, pageActive, pagePrev, pageShown, pages, preencherEsquerda, relayoutSplit, restoreSplit, splitColunaVazia, splitOff, splitOn, splitOnAny, splitPages, toggleSplit } from "./app/paginas.js";
import { acervoList, ligarAcervo, paintAcervoCount } from "./acervo/acervo.js";
import { nomesImportados, refreshSkillsImportadas, renderMinhasSkills } from "./acervo/minhas-skills.js";
import { activeGuide, ligarTutoriais, loadGuideFlags, openGuide, paintGuide, paintGuideTargets, paintTutCount, pintarDicaDoReset, reportProgress, resetTutorial, saveGuideFlag, tutCounts, tutorialDone, tutorialsReady, visibleNow } from "./tutoriais/tutoriais.js";
import { chooseReply, comPareamento, disconnectWhatsapp, fmtPhone, ligarAgenteWhatsapp, openWhatsapp, paintWhatsapp, pairWhatsapp, refreshWhatsapp, renderAudioControls, renderChannelEditor, renderReplyCards, replyChoiceNow, requestAgentPrepare, waAgentBtn, waConnected, waDialog, waPairBtn, waPairing, waPolicyBox, waPolicyCards, waPolicySaving, waProgress, waProgressText, waQr, waSuccess } from "./whatsapp/agente-whatsapp.js";
import { cacheDrop, cacheRead, cacheWrite, getListMode, ligarConversas, paintArquivadas, paintListMode, paintWaSidebar, setListMode, waChatTitle } from "./whatsapp/conversas.js";
import { TUT_GRUPOS, ligarGrupos, loadGrupoAlvo, refreshWaGroups, waGroupReplied, waGroupTitle, waGroups, waGroupsAt, waGroupsInflight, waGroupsSection } from "./whatsapp/grupos.js";
import { ligarChat, openWaBranch, openWaChat, paintWaChatTab, renderWaChat, renderWaQuote, waBubble, waChatPages, waCopy, waMsgKey, waSkeleton } from "./whatsapp/chat.js";
import { iniciarPonteLocal, ligarPonteLocal, trocarAcessoPeloLink } from "./agente/ponte-local.js";
import { iniciarSuporteRemoto, ligarSuportePelaPaleta, ligarSuportePeloLink } from "./agente/suporte-remoto.js";
import { OLLAMA_TUTORIAL, enterOllama, ligarOllama, ollamaNoMenu, refreshOllamaLine, removerOllama } from "./agente/ollama-guia.js";
import { ligarInicio, onboardEvent, playIntro, prefersReducedMotion, restEl, restartTour, showAiChoice, showTourWelcome, syncRest } from "./inicio/inicio.js";
import { receberDaWeb, despacharFila, ligarEnvio, sendMessage, sendText } from "./conversa/envio.js";
import { anexosNaBolha, aoAbrirModulos, aoMudarAnexos, assinarAnexos, conferirAnexos, estadoDosAnexos, ligarAnexos, limparAnexos, mudarAnexos, pintarAnexos, relerAnexos } from "./conversa/anexos.js";
import { removerDaFila, tituloDaFila, type FimDoTurno } from "./lib/fila-core.js";
import { aoMudarFila, assinarFila, comFila, conferirFila, estadoDaFila, ligarFila, mudarFila, relerFila } from "./conversa/fila.js";
import { aoMudarStatusline, assinarStatusline, conferirStatusline, estadoDaStatusline, ligarStatusline, mudarStatusline } from "./conversa/statusline.js";
import { noDoGrupo, noDoGrupoAvulso } from "./conversa/linha-de-uso.js";
import { aoMudarMaisContas, assinarMaisContas, conferirMaisContas, estadoDasMaisContas, ligarMaisContas, mudarMaisContas } from "./agente/contas-claude-adicional.js";
import { aoMudarEsforco, assinarEsforco, conferirEsforco, estadoDoEsforco, ligarEsforcoAdicional, mudarEsforco } from "./conversa/esforco-adicional.js";
import { aoMudarAcessoWeb, assinarAcessoWeb, conferirAcessoWeb, detalhesDoAcessoWeb, estadoDoAcessoWeb, ligarAcessoWeb, mudarAcessoWeb } from "./conversa/acesso-web.js";
import { temAcessoWeb } from "../shared/acesso-web.js";
import { temTema } from "../shared/tema.js";
import { statuslineAtiva } from "./lib/statusline-adicional-core.js";
import { conferirBackend, ligarBackendFalta } from "./conversa/backend-falta.js";
import { ligarModeloClaude, paintModeloClaude } from "./conversa/modelo-claude.js";
import { ligarEsforcoClaude, paintEsforcoClaude } from "./conversa/esforco-claude.js";
import { ligarPlano, paintPlano } from "./conversa/planejar.js";
import { esquecerPergunta, ligarPerguntas, paintPergunta } from "./conversa/perguntas.js";
import { aoMudarSugestoes, assinarSugestoes, conferirSugestoes, estadoDasSugestoes, ligarSugestoes, mudarSugestoes } from "./conversa/perguntas-adicional.js";
import { ligarArquivos, porFaixa } from "./conversa/arquivos.js";
import { abrirLateral, alternarLateral, ligarLateral, paintLateral } from "./conversa/lateral.js";
import { desenharTemas } from "./conversa/tema-bloco.js";
import { ligarGuiaSecoes, paintSupport, refreshStatusLine, refreshSupportState, renderStatusLineSegments, renderStatusLineTest, renderSupportParts, repaintSupport } from "./tutoriais/guia-secoes.js";
import { conferirFontes, montarGuideCtx } from "./tutoriais/fontes.js";
import { abrirLinkDoChat, ligarNavegadorGuia, refreshNavInst } from "./navegador/navegador-guia.js";
import { ligarLinkPublicoGuia, refreshLinkPublico } from "./agente/link-publico-guia.js";
import { ligarContasCliGuia, refreshContas, renderConta } from "./agente/contas-cli-guia.js";
import { guardaMsg, ligarGuardaGuia, refreshGuarda, setGuardaMsg } from "./whatsapp/guarda-guia.js";
import { ligarDigitandoGuia } from "./whatsapp/digitando-guia.js";
import { ligarUazapiGuia } from "./whatsapp/uazapi-guia.js";
import { ligarEntradaRapidaGuia } from "./configuracoes/entrada-rapida-guia.js";
import { ligarObjetivoGuia, objectiveBusy, objectiveDo, objectiveDraft, objectiveMsg, objectiveState, refreshObjective, setObjectiveDraft, setObjectiveMsg, setObjectiveState } from "./agente/objetivo-guia.js";
import { ligarCatalogo, setTutNext, tutNext, tutoriaisPage } from "./tutoriais/catalogo.js";
import { aoMudarCrm, crmAfterAgentKey, crmLocalState, crmSituacao, crmState, instalarCrm, ligarCrmGuia, refreshCrm } from "./crm/crm-guia.js";
import { crmProprio, license, motorCrm, navLicenseAsked, refreshLicense, setPlanBadge, pintarLinhasDaLicenca } from "./licenca/licenca.js";
import { ligarPortaoAddon, type PortaoDoAddon } from "./licenca/portao-addon.js";
import { ATALHOS_TRAVADOS } from "./lib/portao-addon-core.js";
import { ADDON_ACERVO, ADDON_NAVEGADOR, comandoDoApp, linhasEscondidas, semPaginasComAddons, temModoGratis, temWhatsapp } from "../shared/sem-paginas.js";
import { PAGINAS_DE_ADICIONAL, paginaDeAdicionalPresente, paginasALembrar, paginasLembradas, semPaginasDaJanela, soComAdicional } from "../shared/paginas-de-adicional.js";
import { NAV_TUTORIAL, disposeNav, ligarNavegador, navAccess, navCurrent, navCurrentHost, navDonoView, navEstavaAberto, navExtensions, navFavsShown, navMarcarAberto, navPage, navPartition, navServicosCount, navTabs, navReavaliar, navZoomStep, openNavTab, origemNome, paintNav, paintNavCount, toggleFavsBar } from "./navegador/navegador.js";
import { cssVar, disposeTerminal, ligarTerminal, openTerminalTab, pintarTravaDoTerminal, rethemeTerminals, runInTerminal, semTerminal, terminals, themeNow, xtermClass } from "./terminal/terminal.js";
import type { XTermCtor } from "./terminal/terminal.js";
import { askAgentAbout, cancelAutoSend, goToChatFromGuide, preencherChat } from "./conversa/ponte-chat.js";
import { abrirAudioDoModulo } from "./modulos/modulos-audio.js";
import { activityPage, ligarAtividade } from "./conversa/atividade.js";
import { ligarRede, net, paintNet, setNet } from "./app/rede.js";
import { ligarRecados } from "./lib/recado-cartao.js";
import { alternarDepuracao, faixaLigada, ligarFaixaDepuracao } from "./depuracao/faixa.js";
import { ligarTelaDepuracao } from "./depuracao/tela.js";
import { alternarInstagramavel, instagramavelLigado, ligarInstagramavel } from "./depuracao/instagramavel.js";
import { ligarCursorAgente } from "./depuracao/cursor-agente.js";
import { aceleracaoInput, atualizarOciosoInput, avancadosInput, corretorInput, lastUpdate, ligarAtualizacao, notificacaoSomInput, notificacoesInput, paintUpdateState } from "./atualizacao/atualizacao.js";
import { abrirAtalhos, abrirBusca, buscaAberta, ligarAlvoWebview, ligarBusca, pararBusca, type AlvoWebview } from "./busca/busca.js";
import { abrirImportacao, ligarImportacao, pintarMais, podeImportar } from "./conversa/importar-claude.js";
import { textoDaOrigem } from "./lib/importar-claude-core.js";
import { dica, usarTeclaCmd } from "./lib/teclas.js";
import { ehDoShell, temTeclaDoApp } from "./lib/teclas-core.js";
import { abrirConfiguracoesEm, ligarConfiguracoes, maybeAskNotificationsOnce } from "./configuracoes/configuracoes.js";
import { aoMudarTema, assinarTema, conferirTema, estadoDoTema, ligarTema, mudarTema, pintarEscolhaDoTema } from "./configuracoes/tema-personalizado.js";
import { aoMudarControleExterno, assinarControleExterno, conferirControleExterno, estadoDoControleExterno, ligarControleExterno, mudarControleExterno } from "./configuracoes/controle-externo.js";
import { aoMudarConta, contaAtual, ligarConta, papelDaConta } from "./conta/conta.js";
import { ligarAvisoPlano } from "./lib/aviso-pagamento.js";
import { paintEspaco } from "./configuracoes/espaco.js";
import { tam as tamEspaco } from "./lib/espaco.js";
import type { CotaInfo } from "../shared/ipc";

/* ctx:inicio */
// Ponte para as páginas por domínio: cada uma usa o que é do renderer por ctx.<nome> (app/ctx.ts).
// Getters preguiçosos: valem a partir do momento em que o nome já existiria aqui.
const ctxImpl = {
  get abrirLinkDoChat() { return abrirLinkDoChat; },
  get abrirCopia() { return abrirCopia; },
  get account() { return account; }, set account(v) { account = v; syncModelos(); },
  get acervoPage() { return acervoPage; },
  get activate() { return activate; },
  get activatePage() { return activatePage; },
  get active() { return active; },
  get activeGuide() { return activeGuide; },
  get activeId() { return activeId; }, set activeId(v) { activeId = v; },
  get activityPage() { return activityPage; },
  get addNotice() { return addNotice; },
  get adminBotMirror() { return adminBotMirror; },
  get appBuild() { return appBuild; },
  get appendMessage() { return appendMessage; },
  get applyCustomTitle() { return applyCustomTitle; },
  get applySettings() { return applySettings; },
  get appVersion() { return appVersion; },
  get armConfirm() { return armConfirm; },
  get askAgentAbout() { return askAgentAbout; },
  get autoSend() { return autoSend; }, set autoSend(v) { autoSend = v; },
  get buildTab() { return buildTab; },
  get cacheDrop() { return cacheDrop; },
  get cacheRead() { return cacheRead; },
  get cacheWrite() { return cacheWrite; },
  get cancelBtn() { return cancelBtn; },
  get caps() { return caps; },
  get checkSessionThreshold() { return checkSessionThreshold; },
  get checkEspacoThreshold() { return checkEspacoThreshold; },
  get atualizarCota() { return atualizarCota; },
  get chooseReply() { return chooseReply; },
  get clAuth() { return clAuth; },
  get closePage() { return closePage; },
  get closePalette() { return closePalette; },
  get copyReference() { return copyReference; },
  get marcarNaoLida() { return marcarNaoLida; },
  get crmAfterAgentKey() { return crmAfterAgentKey; },
  get crmKeyFromAgent() { return crmKeyFromAgent; }, set crmKeyFromAgent(v) { crmKeyFromAgent = v; },
  get crmLocalState() { return crmLocalState; },
  get crmProprio() { return crmProprio; },
  get crmState() { return crmState; },
  get cssVar() { return cssVar; },
  get definePage() { return definePage; },
  get dialog() { return dialog; },
  get disconnectWhatsapp() { return disconnectWhatsapp; },
  get disposeNav() { return disposeNav; },
  get disposeTerminal() { return disposeTerminal; },
  get ehVazia() { return ehVazia; },
  get telaVazia() { return telaVaziaAgora; },
  get cobrinhaPossivel() { return cobrinhaPossivel; },
  get mudarCobrinha() { return mudarCobrinha; },
  get moduloDaTelaVazia() { return moduloDaTelaVazia; },
  get prepararTelaVazia() { return prepararTelaVazia; },
  get abrirModuloDaTelaVazia() { return abrirModuloDaTelaVazia; },
  get abrirModulos() { return abrirModulos; },
  get mostrarListaNoDuo() { return mostrarListaNoDuo; },
  get enterClaude() { return enterClaude; },
  get enterOllama() { return enterOllama; },
  get refreshOllamaLine() { return refreshOllamaLine; },
  get removerOllama() { return removerOllama; },
  get OLLAMA_TUTORIAL() { return OLLAMA_TUTORIAL; },
  get FALLBACK_TUTORIAL() { return FALLBACK_TUTORIAL; },
  get firstReplyOnHost() { return firstReplyOnHost; },
  get flushRender() { return flushRender; },
  get fmtPhone() { return fmtPhone; },
  get fecharListaNoDuo() { return fecharListaNoDuo; },
  get form() { return form; },
  get getListMode() { return getListMode; },
  get gmailPage() { return gmailPage; },
  get contaGooglePage() { return contaGooglePage; },
  get refreshGmailGuia() { return refreshGmailGuia; },
  get goToChatFromGuide() { return goToChatFromGuide; },
  get guardaMsg() { return guardaMsg; }, set guardaMsg(v) { setGuardaMsg(v); },
  get guideCtx() { return montarGuideCtx; },
  get hostLocalAddr() { return hostLocalAddr; },
  get hostStatus() { return hostStatus; },
  get ICON_CHECK() { return ICON_CHECK; },
  get ICON_COPY() { return ICON_COPY; },
  get iconButton() { return iconButton; },
  get index() { return index; },
  get inputEl() { return inputEl; },
  get license() { return license; },
  get loadGrupoAlvo() { return loadGrupoAlvo; },
  get loadGuideFlags() { return loadGuideFlags; },
  get logoutClaude() { return logoutClaude; },
  get resetTutorial() { return resetTutorial; },
  get maybeAskNotificationsOnce() { return maybeAskNotificationsOnce; },
  get maybeNotify() { return maybeNotify; },
  get motorCrm() { return motorCrm; },
  get NAV_TUTORIAL() { return NAV_TUTORIAL; },
  get navAccess() { return navAccess; },
  get navAgent() { return navAgent; }, set navAgent(v) { navAgent = v; },
  get navAskedPro() { return navAskedPro; }, set navAskedPro(v) { navAskedPro = v; },
  get navCurrent() { return navCurrent; },
  get navCurrentHost() { return navCurrentHost; },
  get navDonoView() { return navDonoView; },
  get navExtensions() { return navExtensions; },
  get navHostsIn() { return navHostsIn; },
  get navLicenseAsked() { return navLicenseAsked; },
  get navMarcarAberto() { return navMarcarAberto; },
  get navPage() { return navPage; },
  get navPartition() { return navPartition; },
  get navServicosCount() { return navServicosCount; },
  get navTabs() { return navTabs; },
  get newBtn() { return newBtn; },
  get newTab() { return newTab; },
  get objectiveBusy() { return objectiveBusy; },
  get objectiveDo() { return objectiveDo; },
  get objectiveDraft() { return objectiveDraft; }, set objectiveDraft(v) { setObjectiveDraft(v); },
  get objectiveMsg() { return objectiveMsg; }, set objectiveMsg(v) { setObjectiveMsg(v); },
  get objectiveState() { return objectiveState; }, set objectiveState(v) { setObjectiveState(v); },
  get offerClaudeLogin() { return offerClaudeLogin; },
  get offerContaExigida() { return offerContaExigida; },
  get offerSkillFromTurn() { return offerSkillFromTurn; },
  get onboardEvent() { return onboardEvent; },
  get openFromIndex() { return openFromIndex; },
  get openGuide() { return openGuide; },
  get visibleNow() { return visibleNow; },
  get openNavTab() { return openNavTab; },
  get openPage() { return openPage; },
  get openPalette() { return openPalette; },
  get openTerminalTab() { return openTerminalTab; },
  get openWaBranch() { return openWaBranch; },
  get openWaChat() { return openWaChat; },
  get openWhatsapp() { return openWhatsapp; },
  get origemNome() { return origemNome; },
  get pageActive() { return pageActive; },
  get pagePrev() { return pagePrev; },
  get pages() { return pages; },
  get pageShown() { return pageShown; },
  get paintAcervoCount() { return paintAcervoCount; },
  get paintContext() { return paintContext; },
  get paintModulosLine() { return paintModulosLine; },
  get paginasDaLicenca() { return paginasDaLicenca; },
  get paintEtiquetasPro() { return paintEtiquetasPro; },
  get paintGuide() { return paintGuide; },
  get paintGuideTargets() { return paintGuideTargets; },
  get paintListMode() { return paintListMode; },
  get paintNav() { return paintNav; },
  get paintProviderLabel() { return paintProviderLabel; },
  get paintStatus() { return paintStatus; },
  get paintSupport() { return paintSupport; },
  get paintUpdateState() { return paintUpdateState; },
  get paintWaChatTab() { return paintWaChatTab; },
  get pairWhatsapp() { return pairWhatsapp; },
  get paletteBtn() { return paletteBtn; },
  get paletteEl() { return paletteEl; },
  get panelsEl() { return panelsEl; },
  get patchIndex() { return patchIndex; },
  get perguntar() { return perguntar; },
  get prefersReducedMotion() { return prefersReducedMotion; },
  get refreshClaudeLine() { return refreshClaudeLine; },
  get refreshContas() { return refreshContas; },
  get refreshLinkPublico() { return refreshLinkPublico; },
  get refreshContasClaude() { return refreshContasClaude; },
  get refreshCrm() { return refreshCrm; },
  get refreshGuarda() { return refreshGuarda; },
  get refreshLicense() { return refreshLicense; },
  get refreshNavInst() { return refreshNavInst; },
  get refreshStatusLine() { return refreshStatusLine; },
  get refreshSupportState() { return refreshSupportState; },
  get refreshWaGroups() { return refreshWaGroups; },
  get refreshWhatsapp() { return refreshWhatsapp; },
  get relayoutSplit() { return relayoutSplit; },
  get renderAssistant() { return renderAssistant; },
  get renderAudioControls() { return renderAudioControls; },
  get renderChannelEditor() { return renderChannelEditor; },
  get renderConta() { return renderConta; },
  get renderContasClaude() { return renderContasClaude; },
  get contasClaudeView() { return contasClaudeView; },
  get renderReplyCards() { return renderReplyCards; },
  get renderSidebar() { return renderSidebar; },
  get renderStatusLineSegments() { return renderStatusLineSegments; },
  get renderStatusLineTest() { return renderStatusLineTest; },
  get renderSupportParts() { return renderSupportParts; },
  get renderWaChat() { return renderWaChat; },
  get repaintSupport() { return repaintSupport; },
  get replyChoiceNow() { return replyChoiceNow; },
  get reportProgress() { return reportProgress; },
  get requestAgentPrepare() { return requestAgentPrepare; },
  get restEl() { return restEl; },
  get runInTerminal() { return runInTerminal; },
  get saveGuideFlag() { return saveGuideFlag; },
  get scheduleRender() { return scheduleRender; },
  get scrollToBottom() { return scrollToBottom; },
  get sendBtn() { return sendBtn; },
  get sendMessage() { return sendMessage; },
  get sendPhase() { return sendPhase; },
  get sendText() { return sendText; },
  get setBusy() { return setBusy; },
  get setListMode() { return setListMode; },
  get setSendPhase() { return setSendPhase; },
  get setTabModel() { return setTabModel; },
  get settings() { return settings; },
  get settingsBtn() { return settingsBtn; },
  get settingsError() { return settingsError; },
  get settingsGroups() { return settingsGroups; },
  get setTitle() { return setTitle; },
  get setTopbarHidden() { return setTopbarHidden; },
  get showModeToast() { return showModeToast; },
  get showTextToast() { return showTextToast; },
  get sidebarArchived() { return sidebarArchived; },
  get botoesDaLista() { return botoesDaLista; },
  get sidebarEl() { return sidebarEl; },
  get sidebarList() { return sidebarList; },
  get sidebarSearch() { return sidebarSearch; },
  get splitOn() { return splitOn; },
  get splitOnAny() { return splitOnAny; },
  get splitPages() { return splitPages; },
  get startAssistantBubble() { return startAssistantBubble; },
  get statusLineSegs() { return statusLineSegs; }, set statusLineSegs(v) { statusLineSegs = v; },
  get supportState() { return supportState; }, set supportState(v) { supportState = v; },
  get svgIcon() { return svgIcon; },
  get syncComposer() { return syncComposer; },
  get paintFila() { return paintFila; },
  get syncRest() { return syncRest; },
  get tabs() { return tabs; },
  get tabsEl() { return tabsEl; },
  get themeNow() { return themeNow; },
  get listaAberta() { return listaAberta; },
  get toggleSidebar() { return toggleSidebar; },
  get toggleSplit() { return toggleSplit; },
  get TUT_GRUPOS() { return TUT_GRUPOS; },
  get tutNext() { return tutNext; }, set tutNext(v) { setTutNext(v); },
  get tutoriaisPage() { return tutoriaisPage; },
  get tutorialDone() { return tutorialDone; },
  get tutorialsReady() { return tutorialsReady; },
  get upsertIndex() { return upsertIndex; },
  get waAgentBtn() { return waAgentBtn; },
  get waBubble() { return waBubble; },
  get waChatPages() { return waChatPages; },
  get waChats() { return waChats; }, set waChats(v) { waChats = v; },
  get waChatTitle() { return waChatTitle; },
  get waConnected() { return waConnected; },
  get waDialog() { return waDialog; },
  get waGroupReplied() { return waGroupReplied; },
  get waGroups() { return waGroups; },
  get waGroupsAt() { return waGroupsAt; },
  get waGroupsInflight() { return waGroupsInflight; },
  get waGroupsSection() { return waGroupsSection; },
  get waGroupTitle() { return waGroupTitle; },
  get waMsgKey() { return waMsgKey; },
  get waPairBtn() { return waPairBtn; },
  get waPairing() { return waPairing; },
  get waPolicyBox() { return waPolicyBox; },
  get waPolicyCards() { return waPolicyCards; },
  get waPolicySaving() { return waPolicySaving; },
  get waProgress() { return waProgress; },
  get waProgressText() { return waProgressText; },
  get waQr() { return waQr; },
  get waSkeleton() { return waSkeleton; },
  get waStatus() { return waStatus; }, set waStatus(v) { waStatus = v; },
  get waSuccess() { return waSuccess; },
  get waTimer() { return waTimer; }, set waTimer(v) { waTimer = v; },
  get windowHost() { return windowHost; },
  get xtermClass() { return xtermClass; },
};
export type AppCtx = typeof ctxImpl;
Object.defineProperties(ctx, Object.getOwnPropertyDescriptors(ctxImpl));
/* ctx:fim */


const tabsEl = $<HTMLElement>("tabs");
const panelsEl = $<HTMLElement>("panels");
const inputEl = $<HTMLTextAreaElement>("input");
const filaEl = $<HTMLElement>("fila");
const sendBtn = $<HTMLButtonElement>("btn-send");
/** Contagem "Enviando em 3…" em andamento (startAutoSend); null fora dela. */
let autoSend: { timer: number; tab: Tab } | null = null;
/** Fase do botão Enviar por conversa: ausente = parado. "sending" até a resposta começar, "streaming" enquanto chega, "done" por 900 ms. */
const sendPhase = new Map<string, "sending" | "streaming" | "done">();
function setSendPhase(tab: Tab, phase: "sending" | "streaming" | "done" | null): void {
  if (phase === null) sendPhase.delete(tab.id); else sendPhase.set(tab.id, phase);
  if (tab.id === activeId) syncComposer();
}
const newBtn = $<HTMLButtonElement>("btn-new");
const settingsBtn = $<HTMLButtonElement>("btn-settings");
const keyPill = $<HTMLSpanElement>("key-pill");
const hostPill = $<HTMLSpanElement>("host-pill");
const statusPill = $<HTMLSpanElement>("status-pill");
const sidebarStatus = $<HTMLElement>("sidebar-status");
const modelSelect = $<HTMLSelectElement>("model-select");
const dialog = $<HTMLDialogElement>("settings-dialog");
const form = $<HTMLFormElement>("settings-form");
/** Máquina desta janela; vem do main em window:info e não muda. */
let windowHost = "";
/** meu-bot-admin: nome da pessoa desta janela (o mesmo da aba e do seletor); null no app da pessoa. */
let windowPersonName: string | null = null;
/** Janela do meu-bot-admin (suporte): espelho só leitura + ações de suporte. */
/** O que esta variante pode fazer (vem do main em window:info); até lá, o padrão do meu-bot normal. */
/** meu-bot-admin: espelho das conversas dela com o meu-bot (admin/bot-mirror.ts); null no meu-bot normal. */
let adminBotMirror: BotMirror | null = null;
/** Aba Usuários do admin, quando ele entra como root nesta máquina (null = não é admin ou não é root). */
let usuariosAdmin: { open: () => void } | null = null;
/** Versão deste app (de window:info) e quando esta sessão abriu: vão no progresso para o admin ver se ela está atualizada e ativa. */
let appVersion = "";
/** Build deste app (`WindowInfo.build`): o cache só devolve o que este mesmo build gravou. */
let appBuild = "";
let caps: Capabilities = { variant: "client", produto: "meu-bot", canal: "estavel", nome: "meu-bot", titulo: "meu-bot", chat: true, pair: true, login: true, manageWa: true, tunnel: true, install: true, supportClient: true, supportAdmin: false, navegador: true, planoExigido: "free", usuariosMac: false, inspector: false, modulos: null, extensao: null, addon: null, abreEm: null, paginaUnica: null, soEsteMac: false, maquinaFixa: null, tutoriais: null, semPaginas: [], ponteLocal: false, ponteLocalPedida: false, custoNaConversa: false, semSessaoNaLinha: false, addons: [], hostLocal: true, terminalLocal: true, atalhosMesa: true, agenteNavegador: true, controleRemoto: true, telaComputador: true, semaforoNaBarra: true, teclaCmd: true, hostWsl: false, botoesNaBarra: false };
/** Portão do add-on (licenca/portao-addon.ts): ligado quando as capacidades chegam; null até lá. */
let portaoAddon: PortaoDoAddon | null = null;
/** A releitura da licença da janela, com tudo o que repinta junto (definida no arranque, onde as páginas são montadas). */
let relerLicencaDaJanela: () => Promise<void> = async () => { await refreshLicense(); portaoAddon?.repintar(); };
const lastHostEl = $<HTMLParagraphElement>("last-host");
const settingsError = $<HTMLParagraphElement>("settings-error");
const cancelBtn = $<HTMLButtonElement>("btn-cancel");
const ctxLine = $<HTMLElement>("ctx-line");
/** A janela terminou de abrir (abas restauradas e a fixada na frente): a status line pode aparecer. */
let aberturaPronta = false;
const sidebarEl = $<HTMLElement>("sidebar");
// O botão da lista: na lateral nova ele mora na barra do topo e na recolhida; o da linha das abas ficou para o admin.
// A folha de estilo mostra o da vez (style.css, body.lateral-nova); os três fazem o mesmo.
const botoesDaLista: readonly HTMLButtonElement[] = [$<HTMLButtonElement>("btn-sidebar"), $<HTMLButtonElement>("btn-sidebar-topo"), $<HTMLButtonElement>("btn-sidebar-mini")];
const sidebarSearch = $<HTMLInputElement>("sidebar-search");
const sidebarArchived = $<HTMLInputElement>("sidebar-archived");
const sidebarList = $<HTMLElement>("sidebar-list");
const paletteBtn = $<HTMLButtonElement>("btn-palette");
const modeBtn = $<HTMLButtonElement>("mode-btn");
const modeIcon = $<HTMLSpanElement>("mode-icon");
const modeMenu = $<HTMLDivElement>("mode-menu");
const modeList = $<HTMLUListElement>("mode-list");
const modePadrao = $<HTMLButtonElement>("mode-padrao");
const topbarMini = $<HTMLElement>("topbar-mini");
const composerToggle = $<HTMLButtonElement>("composer-toggle");
const miniText = $<HTMLSpanElement>("mini-text");
const topbarHost = $<HTMLSpanElement>("topbar-host");
const atalhosHost = $<HTMLSpanElement>("atalhos-host");
const lateralMaquinaNome = $<HTMLSpanElement>("lateral-maquina-nome");
const topbarHideBtn = $<HTMLButtonElement>("btn-topbar-hide");
const topbarShowBtn = $<HTMLButtonElement>("btn-topbar-show");
const paletteEl = $<HTMLElement>("palette");
const paletteInput = $<HTMLInputElement>("palette-input");
const paletteList = $<HTMLUListElement>("palette-list");

export interface Tab {
  id: string;
  model: BackendModel;
  tabEl: HTMLElement;
  titleEl: HTMLElement;
  modelEl: HTMLElement;
  /** Sites que o agente visitou pelo Navegador neste turno (para sugerir uma skill no fim). */
  navSitesTurn: Set<string>;
  /** Máquina (host SSH) desta conversa; fixa desde a criação. */
  host: string;
  dotEl: HTMLElement;
  messagesEl: HTMLElement;
  /** Acompanhar o fim durante a resposta: só enquanto a pessoa estiver perto do fim. Rolou para cima para ler = fica onde está. */
  followBottom: boolean;
  currentAssistant: HTMLElement | null;
  /** Texto acumulado da resposta em andamento (renderizado com throttle). */
  pendingText: string;
  renderTimer: number | null;
  busy: boolean;
  draft: string;
  /** Já tem título automático pela primeira mensagem. */
  titled: boolean;
  /** Nome dado pelo usuário; não é trocado pelo título automático. */
  customTitle: boolean;
  context: ContextEvent | null;
  /** Último turno concluído (status line). */
  lastTurn: { ms: number; completion: number } | null;
  /** Os MCPs do agente (status line), da última resposta ou da lista aberta no contador; null = ninguém informou ainda. */
  mcps: McpDoTurno[] | null;
  /** Mensagens escritas durante a resposta: saem sozinhas, na ordem, quando ela termina bem (lib/fila-core.ts). */
  fila: string[];
  /** Parar, recusa ou erro pausam a fila: as mensagens ficam e a pessoa manda quando quiser. */
  filaPausada: boolean;
  /** Como o último turno terminou (null enquanto roda ou sem aviso do main): decide se a fila anda. */
  fimDoTurno: FimDoTurno | null;
  /** A resposta parou no limite de uso: quando a janela manda o "continue" sozinha (epoch ms; conversa/envio.ts). */
  retomarEm: number | null;
  /** O aviso da retomada na conversa (com o Cancelar), enquanto ela espera a hora. */
  retomadaEl: HTMLElement | null;
  /** O turno em andamento é o "continue" da retomada; e quantas vezes ele já falhou sem resposta. */
  retomando: boolean;
  retomadaTentativas: number;
}

const tabs = new Map<string, Tab>();
/** Todas as conversas conhecidas (abertas ou não), para a lista lateral e a paleta. */
const index = new Map<string, StoredConversationView>();
let activeId: string | null = null;
let tabCount = 0;
let draggingId: string | null = null;
let settings: SettingsView | null = null;


const active = (): Tab | null => (activeId === null ? null : (tabs.get(activeId) ?? null));
/** Rola até o fim. Sem `force`, só se a pessoa já estava acompanhando o fim (não puxa quem rolou para cima para ler). */
const scrollToBottom = (tab: Tab, force = true): void => {
  if (!force && !tab.followBottom) return;
  tab.followBottom = true;
  tab.messagesEl.scrollTop = tab.messagesEl.scrollHeight;
};
const NEAR_BOTTOM_PX = 48;
const nearBottom = (elm: HTMLElement): boolean => elm.scrollHeight - elm.scrollTop - elm.clientHeight <= NEAR_BOTTOM_PX;

function addNotice(tab: Tab, text: string, kind: "info" | "error" | "warn" = "info"): void {
  const cls = kind === "error" ? "notice notice-error" : kind === "warn" ? "notice notice-warn" : "notice";
  tab.messagesEl.appendChild(el("div", cls, text));
  scrollToBottom(tab, false);
}

/**
 * O aviso que abre uma conversa nova. Enquanto é a única coisa na conversa, o CSS o põe no meio da tela, com o ícone
 * (`.notice-nova:only-child`); com a primeira mensagem ou outro aviso, volta a ser a linha discreta do alto.
 */
function addNoticeNova(tab: Tab, partes: { frase: string; bot: string | null }): void {
  const aviso = el("div", "notice notice-nova");
  const quadro = el("span", "notice-nova-ic"); quadro.setAttribute("aria-hidden", "true"); quadro.append(icone("message-square-more", 22));
  const texto = el("span", "notice-nova-txt", partes.frase);
  if (partes.bot !== null) texto.append(" ", el("code", undefined, partes.bot));
  aviso.append(quadro, texto);
  tab.messagesEl.appendChild(aviso);
  scrollToBottom(tab, false);
}

/** Resposta do assistente: Markdown sanitizado. Mensagens do usuário continuam texto puro. */
function renderAssistant(target: HTMLElement, text: string): void {
  let body = target.querySelector<HTMLElement>(":scope > .md-body");
  if (body === null) { body = el("div", "md-body"); target.prepend(body); }
  // Bolha à espera da primeira palavra: três pontinhos (como o "digitando…" do WhatsApp), não uma bolha vazia.
  if (text === "" && target.classList.contains("typing")) { body.replaceChildren(el("span", "typing-dot"), el("span", "typing-dot"), el("span", "typing-dot")); return; }
  target.classList.remove("typing");
  const pronto = renderMarkdown(text); desenharBlocos(pronto);
  body.replaceChildren(pronto);
  desenharTemas(body);
}

/** Bolha do assistente recém-aberta, antes de qualquer texto: nasce "digitando". */
function startAssistantBubble(tab: Tab, conversationId: string): HTMLElement {
  const node = appendMessage(tab, "assistant", "", index.get(conversationId)?.messages.length ?? 0);
  node.classList.add("typing");
  node.setAttribute("aria-label", "o assistente está respondendo");
  renderAssistant(node, "");
  return node;
}

function flushRender(tab: Tab): void {
  tab.renderTimer = null;
  if (tab.currentAssistant !== null) renderAssistant(tab.currentAssistant, tab.pendingText);
  scrollToBottom(tab, false);
}

function scheduleRender(tab: Tab): void {
  if (tab.renderTimer !== null) return;
  tab.renderTimer = window.setTimeout(() => flushRender(tab), 80);
}

function syncComposer(): void {
  const tab = active();
  const busy = tab?.busy ?? true;
  // Com o adicional "Fila de mensagens" ligado, a caixa segue livre durante a resposta: o que se manda entra na fila da
  // conversa (paintFila). Sem ele, a caixa espera a resposta acabar, como antes da fila (conversa/fila.ts).
  const fila = comFila();
  inputEl.disabled = tab === null || (busy && !fila);
  // O exemplo fala da máquina desta janela ("neste Mac" ou "na máquina"); "na VM" era mentira na janela local.
  inputEl.placeholder = tab !== null && busy && fila ? "Escreva a próxima: Enter põe na fila…" : placeholderDaCaixa(windowHost, nesteComputador());
  paintFila(tab);
  // Enviar (shot "cred-button-loading-to-tick"): clique → ponto pulsando até a resposta começar; aí Parar; ao terminar, ✓.
  const phase = tab === null ? "idle" : (sendPhase.get(tab.id) ?? (busy ? "streaming" : "idle"));
  sendBtn.disabled = tab === null;
  if (autoSend !== null && phase === "idle") return; // contagem "Enviando em 3…" no botão; sai com cancelAutoSend
  rotular(sendBtn, phase === "streaming" ? "Parar" : "Enviar");
  sendBtn.classList.toggle("btn-bad", phase === "streaming");
  sendBtn.classList.toggle("is-sending", phase === "sending");
  sendBtn.classList.toggle("is-done", phase === "done");
  modelSelect.disabled = tab === null;
  syncModelos();
  paintPlano();
  paintPergunta();
  paintLateral();
  keyPill.textContent = tab === null ? "modo" : `modo · ${tab.model}`;
  hostPill.textContent = `bot: ${hostLabel(windowHost)}`;
  paintStatus(windowHost);
  paintContext(tab);
  pintarAnexos();
  if (!busy) inputEl.focus();
}

/** Bloco da fila acima do campo: o que a conversa ativa vai mandar quando a resposta terminar. */
function paintFila(tab: Tab | null): void {
  const fila = tab?.fila ?? [];
  filaEl.hidden = fila.length === 0;
  if (tab === null || fila.length === 0) { filaEl.replaceChildren(); return; }
  const topo = el("div", "fila-topo");
  topo.append(el("span", "fila-titulo", tituloDaFila(fila.length, tab.filaPausada)));
  if (tab.filaPausada && !tab.busy) {
    const agora = el("button", "btn btn-ghost btn-small", "Enviar agora"); agora.type = "button";
    agora.addEventListener("click", () => despacharFila(tab));
    topo.append(agora);
  }
  const limpar = el("button", "btn btn-ghost btn-small", "Limpar"); limpar.type = "button";
  limpar.addEventListener("click", () => { tab.fila = []; tab.filaPausada = false; paintFila(tab); inputEl.focus(); });
  topo.append(limpar);
  const lista = el("ol", "fila-lista");
  fila.forEach((texto, i) => {
    const item = el("li", "fila-item");
    const t = el("span", "fila-texto", texto); t.title = texto;
    const editar = el("button", "fila-acao", "✎"); editar.type = "button"; editar.title = "Editar: volta para a caixa"; editar.setAttribute("aria-label", "Editar esta mensagem da fila");
    editar.addEventListener("click", () => {
      tab.fila = removerDaFila(tab.fila, i);
      inputEl.value = inputEl.value.trim() === "" ? texto : `${inputEl.value}\n${texto}`;
      paintFila(tab); inputEl.focus();
    });
    const tirar = el("button", "fila-acao", "✕"); tirar.type = "button"; tirar.title = "Tirar da fila"; tirar.setAttribute("aria-label", "Tirar esta mensagem da fila");
    tirar.addEventListener("click", () => { tab.fila = removerDaFila(tab.fila, i); paintFila(tab); inputEl.focus(); });
    item.append(t, editar, tirar);
    lista.append(item);
  });
  filaEl.replaceChildren(topo, lista);
}

/** Como o contexto da conversa foi montado: vai na dica do grupo Contexto da linha de uso. */
function describeContext(c: ContextEvent): string {
  const base = c.mode === "full" ? `${c.total} mensagens inteiras`
    : c.mode === "summary" ? `resumo + ${c.sent} de ${c.total} mensagens`
    : `${c.sent} de ${c.total} mensagens (sem resumo ainda)`;
  return c.summarizing ? `${base} · resumindo…` : base;
}

/** Conta e limites do Claude nesta máquina (GET /v1/meu-bot/status); null = backend sem o endpoint. */
let account: AccountStatus | null = null;
/** Último limiar de sessão já avisado nesta janela (80, 90 ou 95); zera quando a sessão renova. */
let warnedThreshold = 0;

/**
 * A linha de uso nunca quebra nem corta um grupo no meio: se não cabe, sobe um degrau de aperto de cada vez (última
 * resposta e detalhe do contexto, conta, idade e prazos, uso, medidores, folga entre grupos, MCPs, contexto) até caber.
 * Medido na linha, não na janela: com a lista aberta ao lado a conversa é mais estreita que a janela.
 */
function apertarLinhaDeUso(): void {
  const aplica = (n: number): void => { for (let i = 1; i <= APERTO_MAX; i += 1) ctxLine.classList.toggle(`aperto-${i}`, i <= n); };
  aplica(apertoQueCabe((n) => { aplica(n); return ctxLine.scrollWidth > ctxLine.clientWidth; }));
}
new ResizeObserver(() => apertarLinhaDeUso()).observe(ctxLine);

/** A linha de uso aparece? O adicional Status line pela conta (estado do main) ou pela licença da máquina desta janela. */
const comStatusline = (): boolean => statuslineAtiva(estadoDaStatusline(), statuslineAccess(license, windowHost, caps.planoExigido, caps.produto));

/** Linha de uso acima da caixa de escrever, em grupos: Modelo, Contexto, Uso, MCPs, Limites, Conta e Espaço. */
function paintContext(tab: Tab | null): void {
  // Zoom da janela fora de 100%: um segmento no fim (clique volta ao tamanho real), como a entrada de status do Cursor.
  // Sozinho ele é uma linha só ("Zoom 120%"); ao lado dos grupos vira mais um, com o rótulo em cima.
  const zoomSeg = (emGrupo: boolean): HTMLElement => {
    const pct = `${Math.round(Math.pow(1.2, zoomLevel) * 100)}%`;
    const span = el("span", "seg seg-zoom", emGrupo ? pct : `Zoom ${pct}`);
    span.title = dica("Zoom da janela (Cmd+= / Cmd+-). Clique para voltar a 100%.");
    span.addEventListener("click", () => zoomWindow({ action: "reset" }));
    return emGrupo ? noDoGrupoAvulso("zoom", "Zoom", span) : span;
  };
  // Só com uma conversa na frente, e só depois da abertura: antes disso a conversa restaurada acendia a linha e a aba
  // fixada (Tutoriais) a apagava logo em seguida.
  if (!aberturaPronta) tab = null;
  // A linha é o adicional Status line (Pro ou o adicional): sem ele, fica só o zoom. Os avisos de limite
  // (checkSessionThreshold) e as Contas Claude leem a conta do Claude por conta própria e continuam para todos.
  if (!comStatusline()) tab = null;
  if (tab === null) {
    if (zoomLevel === 0) { ctxLine.hidden = true; return; }
    ctxLine.hidden = false; ctxLine.replaceChildren(zoomSeg(false)); apertarLinhaDeUso(); return;
  }
  const ctx = tab.context !== null && tab.context.tokens !== undefined && tab.context.budget !== undefined ? { tokens: tab.context.tokens, budget: tab.context.budget } : null;
  const segs = buildSegments({
    model: tab.model, ctx, ...(tab.context !== null && tab.context.total > 0 ? { ctxDica: describeContext(tab.context) } : {}),
    turn: tab.lastTurn, uso: index.get(tab.id)?.uso ?? null, custo: caps.custoNaConversa, mcps: tab.mcps, account, segments: statusLineSegs ?? account?.segments ?? segmentosPadrao(caps.semSessaoNaLinha),
  });
  ctxLine.hidden = false;
  const nodes = gruposDaLinha(segs).map(noDoGrupo);
  if (zoomLevel !== 0) nodes.push(zoomSeg(true));
  const comFoco = ctxLine.contains(document.activeElement);
  ctxLine.replaceChildren(...nodes);
  apertarLinhaDeUso();
  // O contador dos MCPs é um botão, e a pintura o refaz: ele continua dizendo que a lista está aberta, e com o foco.
  const contador = contadorDosMcps();
  if (listaDeMcpsAberta()) contador?.setAttribute("aria-expanded", "true");
  if (comFoco) contador?.focus({ preventScroll: true });
}

/** O contador dos MCPs na linha de uso; null = fora da tela (linha desligada ou recolhida, janela estreita demais, outro provedor). */
function contadorDosMcps(): HTMLElement | null { const b = ctxLine.querySelector<HTMLElement>(".grp-mcps"); return b === null || b.offsetParent === null ? null : b; }
/**
 * A lista dos MCPs do agente desta conversa (conversa/mcps.ts): o clique no contador da linha de uso, ou a paleta. O que
 * a máquina responde é do agente dela, e não só desta conversa: as outras abas com o mesmo modo acompanham.
 */
function abrirMcps(tab: Tab): void {
  const modulos = modulosPage !== null && paginaAbre("modulos") ? modulosPage : null;
  abrirListaDeMcps({
    contador: contadorDosMcps, apoio: ctxLine.parentElement ?? inputEl,
    lista: () => tab.mcps,
    consultar: async () => {
      const r = await window.meuBot.mcpsAgora(tab.id);
      if ("mcps" in r) { for (const t of tabs.values()) if (t.model === tab.model) t.mcps = r.mcps; paintContext(active()); }
      return r;
    },
    rotuloDoModulo: (id) => modulosPage?.rotuloDoModulo(id) ?? rotuloDoId(id),
    abrirModulo: modulos === null ? null : (id) => { void modulos.abrirDaLateral(id); },
    abrirNoTerminal: semTerminal() ? null : () => { void runInTerminal("claude /mcp", "bash", true, true); },
    conexoes: modulos === null ? null : {
      naMaquina: () => modulos.situacaoDoModulo(MODULO_CONEXOES), pro: () => proEmVigor(license?.license),
      instalar: () => { void modulos.instalarPeloLink(REPO_CONEXOES); }, ligar: () => { void modulos.abrirFichaDoModulo(MODULO_CONEXOES, true); }, abrir: () => { void modulos.abrirDaLateral(MODULO_CONEXOES); },
    },
  });
}
// Os nós da linha são refeitos a cada pintura: o clique no contador é ouvido aqui.
ctxLine.addEventListener("click", (ev) => { const tab = active(); if (tab !== null && ev.target instanceof Element && ev.target.closest(".grp-mcps") !== null) abrirMcps(tab); });

/** Mesma regra do alerta do Hermes no WhatsApp: avisa ao cruzar 80, 90 e 95% da sessão de 5 h. */
function checkSessionThreshold(): void {
  const pct = account?.sessionPct ?? null;
  if (pct !== null && pct < 80) warnedThreshold = 0;
  const t = thresholdToWarn(pct, warnedThreshold);
  if (t === null || account === null) return;
  warnedThreshold = t;
  const tab = active();
  if (tab === null) return;
  const falta = account.sessionResets !== null ? timeUntil(account.sessionResets) : null;
  const renew = falta === null ? "" : falta === AGORA ? " Renova agora." : ` Renova em ${falta}.`;
  addNotice(tab, `⚠ Sessão do Claude em ${Math.round(pct ?? 0)}% do limite de 5 h.${renew}`, "warn");
}

/** Último limiar do espaço (cota de disco) já avisado nesta janela (80 ou 95); zera quando baixa de 75. */
let warnedEspaco = 0;
/** Mesma regra do aviso do backend no WhatsApp: avisa na conversa ao cruzar 80 e 95% do espaço da conta na máquina. */
function checkEspacoThreshold(): void {
  const c = account?.cota ?? null;
  const pct = c?.pct ?? null;
  if (pct !== null && pct < 75) warnedEspaco = 0;
  const t = thresholdToWarn(pct, warnedEspaco, ESPACO_THRESHOLDS);
  if (t === null || c === null) return;
  warnedEspaco = t;
  const tab = active();
  if (tab === null) return;
  addNotice(tab, `⚠ O espaço da sua conta está em ${c.pct}% (${tamEspaco(c.usadoKb)} de ${tamEspaco(c.limiteKb)}). Em Configurações › Espaço dá para liberar ou aumentar.`, "warn");
}
/** A cota relida (depois de "Liberar espaço"): rodapé, aviso e o bloco Espaço acompanham. */
function atualizarCota(c: CotaInfo | null): void {
  if (account !== null) account = { ...account, cota: c };
  paintContext(active()); checkEspacoThreshold(); paintEspaco(c);
}

function setBusy(tab: Tab, value: boolean): void {
  tab.busy = value;
  tab.tabEl.classList.toggle("busy", value);
  if (tab.id === activeId) syncComposer();
}

/**
 * A conversa que a pessoa acompanha nesta janela: a última que ela pôs na frente (uma página por cima não muda isso).
 * O main usa para o Navegador: só o agente dela abre aba na frente; os das outras conversas trabalham em silêncio.
 */
let conversaAcompanhada: string | null | undefined;
function acompanhar(id: string | null): void {
  if (conversaAcompanhada === id) return;
  conversaAcompanhada = id;
  window.meuBot.browserConversa(id);
}

function activate(id: string, opts: { lida?: boolean } = {}): void {
  // App de página única: nenhuma conversa toma a frente (nem a de uma notificação).
  if (caps.paginaUnica !== null) return;
  fecharCartaoConversa(); fecharListaDeMcps();
  deactivatePage();
  const prev = active();
  if (prev !== null) prev.draft = inputEl.value;
  for (const t of tabs.values()) {
    const on = t.id === id;
    t.tabEl.classList.toggle("active", on);
    t.messagesEl.hidden = !on;
  }
  activeId = id;
  // Abrir a conversa é lê-la: a marca de não lida (da resposta que chegou por trás, ou posta à mão) sai e fica gravado.
  // Menos quando quem a pôs na frente foi a janela ao abrir (restoreTabs): a pessoa ainda não viu, e a marca fica.
  if (opts.lida !== false) marcarNaoLida(id, false);
  acompanhar(id);
  const tab = tabs.get(id);
  inputEl.value = tab?.draft ?? "";
  if (tab !== undefined) scrollToBottom(tab);
  relayoutSplit();
  syncComposer();
  renderSidebar();
  syncRest();
  fecharListaNoDuo();
}

const shorten = (text: string): string => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 28 ? `${clean.slice(0, 28)}…` : clean;
};

/** Título automático: só quando o usuário não deu um nome. */
function setTitle(tab: Tab, text: string): void {
  if (tab.customTitle) return;
  tab.titleEl.textContent = shorten(text);
  tab.titleEl.title = text.replace(/\s+/g, " ").trim();
  tab.titled = true;
}

function applyCustomTitle(tab: Tab, title: string): void {
  tab.customTitle = true;
  tab.titled = true;
  tab.titleEl.textContent = shorten(title);
  tab.titleEl.title = title;
}

/** Grava o nome que a pessoa deu (já sem espaços sobrando): na aba, na máquina e na lista. Vazio volta ao título automático. */
function aplicarNome(tab: Tab, value: string): void {
  if (value === "") {
    tab.customTitle = false;
    tab.titled = false;
    const firstUser = tab.messagesEl.querySelector(".msg-user");
    if (firstUser !== null) setTitle(tab, firstUser.textContent ?? "");
    // Sem mensagem ainda: a dica sai junto, senão ela (e o cartão, que lê o nome dela) continuaria com o nome apagado.
    else { tab.titleEl.textContent = "Nova conversa"; tab.titleEl.title = ""; }
  } else {
    applyCustomTitle(tab, value);
  }
  void window.meuBot.renameConversation(tab.id, value);
  const v = index.get(tab.id);
  if (v !== undefined) patchIndex(tab.id, { title: value === "" ? undefined : value, updatedAt: v.updatedAt });
}

/** "Renomear" do menu e da paleta: campo de edição no lugar do título da aba. Enter confirma, Esc cancela, vazio volta ao automático. */
function startRename(tab: Tab): void {
  if (tab.tabEl.querySelector("input") !== null) return;
  const input = el("input", "tab-rename");
  input.type = "text";
  input.value = tab.titleEl.title || tab.titleEl.textContent || "";
  input.maxLength = 60;
  tab.titleEl.replaceWith(input);
  input.focus();
  input.select();
  let finished = false;
  const finish = (commit: boolean): void => {
    if (finished) return;
    finished = true;
    input.replaceWith(tab.titleEl);
    if (commit) aplicarNome(tab, input.value.replace(/\s+/g, " ").trim());
  };
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
    if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
    ev.stopPropagation();
  });
  input.addEventListener("blur", () => finish(true));
  input.addEventListener("click", (ev) => ev.stopPropagation());
}

/** Ordem atual das abas no DOM, salva no processo principal. */
function persistOrder(): void {
  const ids = [...tabsEl.querySelectorAll<HTMLElement>(".tab")]
    .map((node) => [...tabs.values()].find((t) => t.tabEl === node)?.id)
    .filter((id): id is string => id !== undefined);
  void window.meuBot.reorderConversations(ids);
}

function setTabModel(tab: Tab, model: BackendModel): void {
  tab.model = model;
  refreshTabBadges();
  if (tab.id === activeId) syncComposer();
}

/** Badge da aba: o modelo; a máquina é a da janela inteira. */
function refreshTabBadges(): void {
  for (const t of tabs.values()) {
    t.modelEl.textContent = rotuloDoModelo(t.model, account?.providers ?? null); t.modelEl.style.setProperty("--hue", String(matizDoModelo(t.model)));
    t.tabEl.title = `Bot: ${hostLabel(t.host)} · modo: ${t.model}`;
  }
}

/** Modelos anunciados por cada host (preenchido pela sondagem das Configurações). */
const hostModels = new Map<string, string[]>();
/**
 * As opções do <select> que não estão no index.html: um provedor que o backend desta máquina informa (do providers.json
 * ou de um módulo) vira modelo escolhível, com o rótulo dele. As fixas (perfis do Claude, modo grátis) ficam como estão.
 */
function syncProviderOptions(select: HTMLSelectElement, host: string | null): void {
  const fixas = new Set([...select.options].filter((o) => o.dataset["provedor"] === undefined).map((o) => o.value));
  const modelos = modelosDaMaquina({ provedores: account?.providers ?? null, anunciados: host === null ? [] : hostModels.get(host) ?? [], atual: active()?.model ?? null }).filter((m) => !fixas.has(m.nome));
  for (const o of [...select.options]) if (o.dataset["provedor"] !== undefined && !modelos.some((m) => m.nome === o.value)) o.remove();
  const depois = [...select.options].find((o) => o.value === "ollama-local") ?? null;
  for (const m of modelos) {
    let o = [...select.options].find((x) => x.value === m.nome);
    if (o === undefined) { o = document.createElement("option"); o.value = m.nome; o.dataset["provedor"] = "1"; select.insertBefore(o, depois); }
    o.disabled = !m.disponivel;
    o.textContent = `${m.rotulo !== m.nome ? `${m.rotulo} · ${m.nome}` : m.nome}${m.disponivel ? "" : SEM_MODO}`;
  }
}
/** A lista de modelos e o botão de modo acompanham a conversa ativa e a conta (os provedores chegam com o /status), sem mexer no foco. */
function syncModelos(): void {
  refreshTabBadges(); // o nome do modelo de um agente chega com o /status
  const tab = active();
  applyModelAvailability(modelSelect, tab === null ? null : tab.host);
  if (tab !== null) modelSelect.value = tab.model;
  paintModeButton();
  paintModeloClaude();
  paintEsforcoClaude();
  paintLateral();
}
/** Esconde ou desabilita no <select> os modelos que o host não oferece (perfilNoMenu); host nunca sondado deixa liberados os de toda máquina. */
function applyModelAvailability(select: HTMLSelectElement, host: string | null): void {
  syncProviderOptions(select, host);
  const avail = host === null ? undefined : hostModels.get(host);
  for (const opt of select.options) {
    if (opt.dataset["provedor"] !== undefined) continue; // quem diz se responde é o /status, não a sondagem da abertura
    // O ollama-local segue o estado do Ollama, não a sondagem (que é anterior à instalação dele).
    if (opt.value === "ollama-local") {
      const o = ollamaNoMenu(active()?.model === "ollama-local");
      opt.hidden = !o.mostrar; opt.disabled = !o.disponivel;
      opt.textContent = `${o.texto}${o.disponivel ? "" : SEM_MODO}`;
      continue;
    }
    // Os perfis que só algumas máquinas têm (os do René) só aparecem na janela da máquina que os anuncia.
    const p = perfilNoMenu(opt.value, avail ?? [], active()?.model ?? null);
    const off = !p.disponivel;
    opt.hidden = !p.mostrar; opt.disabled = off;
    opt.textContent = `${opt.textContent?.replace(SEM_MODO_RE, "") ?? opt.value}${off ? SEM_MODO : ""}`;
  }
}

/** Último estado do túnel por host; o pill mostra o da conversa ativa. */
const hostStatus = new Map<string, BackendStatusEvent>();
function paintStatus(host: string | null): void {
  paintMini();
  // Sem internet, a pill diz isso e nada mais: o estado do túnel não explica o que a pessoa está vendo.
  if (net.online === false) { statusPill.hidden = false; statusPill.textContent = "sem internet"; statusPill.className = "pill pill-off"; sidebarStatus.hidden = false; return; }
  const st = host === null ? undefined : hostStatus.get(host);
  if (st === undefined) { statusPill.hidden = true; sidebarStatus.hidden = true; return; }
  statusPill.hidden = false;
  statusPill.textContent = st.state === "degraded" ? `conexão instável: ${st.detail}` : st.detail;
  statusPill.className = `pill ${st.state === "ready" ? "pill-on" : st.state === "error" ? "pill-off" : "pill-neutral"}`;
  // Verde não precisa aparecer: o bloco na base da lista só abre quando há algo a resolver.
  sidebarStatus.hidden = !(st.state === "error" || st.state === "degraded");
}

/** Tira a aba da tela; a conversa continua na lista lateral. */
function detachTab(id: string): void {
  const tab = tabs.get(id);
  if (tab === undefined) return;
  tabs.delete(id);
  refreshTabBadges();
  if (id === activeId) fecharListaDeMcps();
  fecharCartaoConversa(tab.tabEl); // o cartão dela não fica solto na tela (a última aba não tem vizinha que o feche)
  tab.tabEl.remove();
  tab.messagesEl.remove();
}

/** Depois de fechar/arquivar/excluir: ativa a aba vizinha. Sem nenhuma, a tela fica vazia (sem aba
 *  automática): Novo, Cmd+N ou a lista lateral abrem a próxima. */
function afterTabGone(id: string): void {
  limparAnexos(id);
  esquecerPergunta(id);
  if (conversaAcompanhada === id) acompanhar(null); // fechou a que acompanhava: se outra tomar a frente, o activate avisa
  if (activeId !== id) { renderSidebar(); return; }
  const last = [...tabs.keys()].at(-1);
  if (last !== undefined) { activate(last); return; }
  activeId = null;
  if (preencherEsquerda()) return;
  // Duo fechado: fechou a última aba e nada ocupou a frente, então a tela é a lista (senão ficaria vazia).
  if (document.body.classList.contains(CLASSE_DUO_FECHADO) && pageActive === null) mostrarListaNoDuo(true);
  inputEl.value = "";
  syncComposer();
  renderSidebar();
  syncRest();
}

async function closeTab(id: string): Promise<void> {
  if (!tabs.has(id)) return;
  detachTab(id);
  const cur = index.get(id);
  if (cur !== undefined && cur.messages.length === 0) {
    index.delete(id);
    void window.meuBot.deleteConversation(id);
  } else {
    patchIndex(id, { openAsTab: false, updatedAt: cur?.updatedAt });
    void window.meuBot.closeConversation(id);
  }
  afterTabGone(id);
}

/** "Excluir" exclui direto, sem confirmar (27 out), como as conversas do WhatsApp e o espelho do admin. */
async function deleteConversation(id: string): Promise<void> {
  detachTab(id);
  index.delete(id);
  renderSidebar();
  void window.meuBot.deleteConversation(id);
  afterTabGone(id);
}

/**
 * Conversas que o admin excluiu na máquina: o main já as tirou do armazenamento; aqui saem da lista e das abas, sem
 * confirmar (a exclusão já foi decidida). Na abertura e ao voltar o foco, no máximo uma vez por minuto.
 */
let apagadasEm = 0;
function aplicarApagadas(): void {
  if (windowHost === "" || windowHost === "local" || Date.now() - apagadasEm < 60_000) return;
  apagadasEm = Date.now();
  void window.meuBot.syncApagadas().then((ids) => {
    for (const id of ids) { if (!index.has(id) && !tabs.has(id)) continue; detachTab(id); index.delete(id); afterTabGone(id); }
    if (ids.length > 0) renderSidebar();
  }).catch(() => { /* sem máquina agora: tenta no próximo foco */ });
}

async function archive(id: string, archived: boolean): Promise<void> {
  const cur = index.get(id);
  if (archived) detachTab(id);
  patchIndex(id, { archived, openAsTab: archived ? false : (cur?.openAsTab ?? false), updatedAt: cur?.updatedAt, ...(archived ? { pinnedAt: undefined } : {}) });
  await window.meuBot.archiveConversation(id, archived);
  if (archived) afterTabGone(id);
}

/** Abre (ou foca) a aba de uma conversa da lista. */
async function openFromIndex(id: string): Promise<void> {
  if (caps.paginaUnica !== null) return;
  if (tabs.has(id)) { activate(id); return; }
  const view = await window.meuBot.openConversation(id);
  if (view === null) return;
  upsertIndex(view);
  buildTab(view.id, view.model, view.host, view);
  activate(view.id);
}

async function duplicate(id: string): Promise<void> {
  const view = await window.meuBot.duplicateConversation(id);
  if (view === null) return;
  upsertIndex(view);
  const tab = buildTab(view.id, view.model, view.host, view);
  const origin = tabs.get(id)?.tabEl;
  if (origin !== undefined) origin.after(tab.tabEl);
  persistOrder();
  activate(view.id);
}

async function branchFrom(id: string, messageIndex: number): Promise<void> {
  const view = await window.meuBot.branchConversation(id, messageIndex);
  if (view === null) { const t = tabs.get(id); if (t !== undefined) addNotice(t, "Não dá pra ramificar agora (resposta em andamento?).", "warn"); return; }
  abrirCopia(view);
}
/** Uma conversa que o main acabou de copiar de outra: entra na lista, vira aba e fica na frente. */
function abrirCopia(view: StoredConversationView): void { upsertIndex(view); buildTab(view.id, view.model, view.host, view); activate(view.id); }

async function exportConversation(id: string, format: ExportFormat): Promise<void> {
  const result = await window.meuBot.exportConversation(id, format);
  const tab = active();
  if (tab !== null) addNotice(tab, result === null ? "Exportação cancelada." : `Exportado em ${result.path}`);
}

/** Abre o menu de ações da aba e devolve o que a pessoa escolheu (null = fechou sem escolher). */
const pedirMenuDaAba = (tab: Tab, ponto?: { x: number; y: number }): Promise<TabMenuAction | null> => window.meuBot.showTabMenu(tab.id, estadoDoMenu(tab.id), ponto);

async function showTabMenu(tab: Tab): Promise<void> {
  await runTabAction(tab.id, await pedirMenuDaAba(tab));
}
/** O que o menu da conversa precisa saber dela (aba ou linha da lista) para escolher os itens. */
function estadoDoMenu(id: string): TabMenuState {
  const cur = index.get(id);
  return { busy: tabs.get(id)?.busy ?? false, archived: cur?.archived ?? false, pinned: cur?.pinnedAt !== undefined, unread: cur?.unread === true };
}

/** Fixa a conversa no grupo "Fixadas" do topo da lista, ou solta. Não mexe na data dela: fixar não é atividade. */
function fixarConversa(id: string, fixada: boolean): void {
  const cur = index.get(id);
  if (cur === undefined || (cur.pinnedAt !== undefined) === fixada || (fixada && cur.archived)) return;
  patchIndex(id, { pinnedAt: fixada ? new Date().toISOString() : undefined, updatedAt: cur.updatedAt });
  void window.meuBot.pinConversation(id, fixada);
}

/**
 * Não lida: o ponto na aba e na linha da lista. Acende quando chega resposta com a conversa fora da frente (envio.ts)
 * ou pelo menu; apaga ao abrir a conversa. Fica gravado na conversa, então sobrevive a fechar e abrir o app.
 */
function marcarNaoLida(id: string, naoLida: boolean): void {
  const cur = index.get(id);
  const tab = tabs.get(id);
  if (tab !== undefined) tab.dotEl.hidden = !naoLida;
  if (cur === undefined || (cur.unread === true) === naoLida) return;
  patchIndex(id, { unread: naoLida, updatedAt: cur.updatedAt });
  void window.meuBot.markConversationUnread(id, naoLida);
}

/** "Copiar link": o endereço `<esquema>://app/v1/conversa?id=…` que reabre esta conversa neste app. */
async function copiarLinkDaConversa(id: string): Promise<void> {
  let link: string | null = null;
  try { link = await window.meuBot.conversationLink(id); } catch { /* cai no aviso */ }
  if (link === null) { sidebarNotice("✗ Não deu para copiar"); return; }
  void navigator.clipboard.writeText(link).then(() => sidebarNotice("✓ Link copiado"), () => sidebarNotice("✗ Não deu para copiar"));
}

/** Linha discreta no topo da lateral por 1,5 s ("✓ ID copiado"). */
function sidebarNotice(text: string): void {
  const n = el("div", "sidebar-empty sidebar-notice", text);
  sidebarList.prepend(n);
  window.setTimeout(() => n.remove(), 1500);
}
/** Copia e avisa; em erro de clipboard, avisa também (sem caixa). `aoCopiar` roda só se copiou (o aviso de quem pediu). */
function copyReference(text: string, aoCopiar?: () => void): void {
  void navigator.clipboard.writeText(text).then(() => {
    sidebarNotice("✓ ID copiado");
    aoCopiar?.();
    // O ⓘ do item: na primeira cópia neste Mac, o balão explica o que o ID é; depois, só copia.
    let seen = false; try { seen = localStorage.getItem("idInfoSeen") === "1"; } catch { /* opcional */ }
    if (!seen) { infoBalloon(ID_INFO_TITLE, ID_INFO_TEXT); try { localStorage.setItem("idInfoSeen", "1"); } catch { /* opcional */ } }
  }, () => sidebarNotice("✗ Não deu para copiar"));
}

/** "Copiar ID" de uma conversa (menu da aba e cartão): a sessão do Claude Code (o .jsonl) vem guardada ou do backend; sem ela, plano B com o id do app. */
async function copiarIdDaConversa(id: string, aoCopiar?: () => void): Promise<void> {
  let claude = null;
  try { claude = (await window.meuBot.conversationReference(id)).claude; } catch { /* plano B */ }
  copyReference(conversationReferenceText(id, hostLabel(windowHost), claude, index.get(id)?.model ?? ""), aoCopiar);
}

/**
 * Cartão da conversa (molde do Conductor): máquina, modo, datas, mensagens e origem, com renomear no nome, o menu de
 * ações no ⋯ (que abre por cima, sem fechar o cartão) e o "Copiar ID". Abre no clique do título da aba que já está na
 * frente e pela paleta.
 */
function abrirCartao(tab: Tab): void {
  // Aba nova, ainda sem mensagem, pode não estar na lista: o cartão mostra o que a aba sabe (máquina e modo).
  const vista = (): StoredConversationView => index.get(tab.id) ?? { id: tab.id, model: tab.model, host: tab.host, messages: [], createdAt: "", updatedAt: "", order: 0, archived: false, openAsTab: true };
  abrirCartaoConversa(tab.tabEl, {
    titulo: () => tab.titleEl.title || tab.titleEl.textContent || "Nova conversa",
    linhas: () => linhasDoCartao({ ...vista(), model: tab.model }, { rotuloDaMaquina: hostLabel(tab.host), custo: caps.custoNaConversa, tituloDe: (id) => { const v = index.get(id); return v === undefined ? undefined : titleOf(v); } }),
    aoRenomear: (valor) => aplicarNome(tab, valor),
    // "Abrir em": só onde o app tem a ponte Este computador; o main confere a máquina e guarda o caminho.
    pasta: () => (caps.ponteLocal ? window.meuBot.abrirEmListar() : Promise.resolve(null)),
    aoAbrirEm: (id) => window.meuBot.abrirEmAbrir(id),
    aoCopiarCaminho: (pasta, copiado) => { void navigator.clipboard.writeText(pasta).then(copiado, () => sidebarNotice("✗ Não deu para copiar")); },
    // O cartão continua aberto por trás do menu: renomear e copiar acontecem nele; o resto é o menu do clique direito.
    aoMenu: async (cartao, ponto) => {
      const acao = await pedirMenuDaAba(tab, ponto);
      if (acao === "rename" && cartao.renomear()) return;
      if (acao === "copy-ref") { await copiarIdDaConversa(tab.id, cartao.copiado); return; }
      await runTabAction(tab.id, acao);
    },
    aoCopiarId: (copiado) => { void copiarIdDaConversa(tab.id, copiado); },
    sessao: async () => (await window.meuBot.conversationReference(tab.id)).claude,
  });
}

async function runTabAction(id: string, action: TabMenuAction | null): Promise<void> {
  const tab = tabs.get(id);
  switch (action) {
    case "rename": if (tab !== undefined) startRename(tab); else { const v = index.get(id); if (v !== undefined) { void perguntar("Novo nome:", titleOf(v)).then((name) => { if (name !== null) { patchIndex(id, { title: name.trim() || undefined, updatedAt: v.updatedAt }); void window.meuBot.renameConversation(id, name); } }); } } break;
    case "duplicate": await duplicate(id); break;
    case "export-md": await exportConversation(id, "md"); break;
    case "export-json": await exportConversation(id, "json"); break;
    case "copy-ref": await copiarIdDaConversa(id); break;
    case "copy-link": await copiarLinkDaConversa(id); break;
    case "pin": fixarConversa(id, true); break;
    case "unpin": fixarConversa(id, false); break;
    case "mark-unread": marcarNaoLida(id, true); break;
    case "mark-read": marcarNaoLida(id, false); break;
    case "archive": await archive(id, true); break;
    case "unarchive": await archive(id, false); break;
    case "close": await closeTab(id); break;
    case "delete": await deleteConversation(id); break;
    default: break;
  }
}

function maybeNotify(tab: Tab, body: string): void {
  if (settings?.notifications !== true) return;
  if (document.hasFocus() && tab.id === activeId) return;
  const cur = index.get(tab.id);
  void window.meuBot.notify(tab.id, cur !== undefined ? titleOf(cur) : "meu-bot", body.replace(/\s+/g, " ").trim().slice(0, 140));
}

/* ---------- Lista lateral ---------- */
let sidebarTimer: number | null = null;

function renderSidebar(): void {
  if (sidebarTimer !== null) return;
  sidebarTimer = window.setTimeout(() => { sidebarTimer = null; paintSidebar(); }, 30);
}

function paintSidebar(): void {
  const query = sidebarSearch.value;
  // Antes dos desvios abaixo: arquivar ou desarquivar muda se o interruptor deve existir.
  paintArquivadas();
  if (getListMode() === "whatsapp") { paintWaSidebar(query); return; }
  // meu-bot-admin: no modo "meu-bot" a lista são as conversas dela, lidas da máquina (não há conversas locais).
  if (adminBotMirror !== null) { adminBotMirror.paintList(sidebarList, query); return; }
  const showArchived = sidebarArchived.checked;
  const rows: (SidebarConversation & { view: StoredConversationView })[] = [...index.values()]
    .filter((c) => c.messages.length > 0 && (showArchived || !c.archived))
    .map((c) => ({ id: c.id, title: titleOf(c), updatedAt: c.updatedAt, archived: c.archived, pinnedAt: c.pinnedAt, text: c.messages.map((m) => m.content).join("\n"), view: c }))
    .filter((c) => matches(c, query));
  sidebarList.replaceChildren();
  if (rows.length === 0) { sidebarList.appendChild(el("div", "sidebar-empty", query ? "Nada encontrado." : "Nenhuma conversa ainda.")); return; }
  // As fixadas sobem para um grupo próprio, na ordem em que foram fixadas; o resto segue por data.
  const { fixadas, resto } = separarFixadas(rows);
  for (const group of [...(fixadas.length > 0 ? [{ label: "Fixadas", items: fixadas }] : []), ...groupByDate(resto)]) {
    sidebarList.appendChild(el("div", "sidebar-group", group.label));
    for (const row of group.items) {
      const item = el("div", `sidebar-item${row.id === activeId ? " active" : ""}${row.archived ? " archived" : ""}${row.view.unread === true ? " nao-lida" : ""}`);
      item.dataset["id"] = row.id;
      // Linha com rosto, como num app de mensagens: círculo, título com a data na ponta e uma linha de prévia embaixo.
      item.classList.add("si-rosto");
      const avatar = el("span", "si-avatar");
      if (row.view.fromWhatsapp !== undefined) { avatar.classList.add("wa"); avatar.append(icone("message-circle")); } else if (row.view.fromClaudeCode !== undefined) avatar.append(icone("terminal")); else avatar.textContent = inicialDe(row.title ?? "");
      avatar.setAttribute("aria-hidden", "true");
      const corpo = el("div", "si-corpo"), linha1 = el("div", "si-linha1");
      if (row.view.unread === true) { const ponto = el("span", "si-naolida"); ponto.title = "Não lida"; ponto.setAttribute("aria-label", "Não lida"); linha1.appendChild(ponto); }
      linha1.appendChild(el("span", "si-title", row.title));
      if (tabs.has(row.id)) linha1.appendChild(el("span", "si-tab", "aba"));
      linha1.appendChild(el("span", "si-date", shortDate(row.updatedAt)));
      corpo.append(linha1, el("div", "si-previa", previaDaConversa(row.view.messages)));
      item.append(avatar, corpo);
      const menu = el("button", "si-menu", "…");
      menu.type = "button";
      menu.title = "Ações";
      menu.addEventListener("click", (ev) => {
        ev.stopPropagation();
        void window.meuBot.showTabMenu(row.id, estadoDoMenu(row.id)).then((a) => runTabAction(row.id, a));
      });
      item.appendChild(menu);
      item.addEventListener("click", () => { void openFromIndex(row.id); });
      sidebarList.appendChild(item);
    }
  }
}

/**
 * Atalhos da lateral (Acervo, Conta Google, Finanças, Terminal, Navegador, Produtos, Tutoriais) num grupo
 * recolhível: eram sete linhas comendo a altura da lista de conversas. Recolhido por padrão; a escolha fica no
 * localStorage da janela, como a barra de cima. As linhas de conta ficam fora do grupo, porque o ponto verde
 * delas é sinal de estado e esconder isso por padrão esconderia problema.
 */
function setAtalhosAbertos(abertos: boolean, opts: { lembrar: boolean } = { lembrar: true }): void {
  const grupo = document.getElementById("atalhos");
  const bt = document.getElementById("atalhos-toggle");
  if (grupo === null || bt === null) return;
  grupo.hidden = !abertos;
  bt.setAttribute("aria-expanded", abertos ? "true" : "false");
  // `lembrar: false` quando quem fechou foi o Cmd+B: recolher tudo não deve apagar a escolha do grupo.
  if (opts.lembrar) { try { localStorage.setItem(chaveDasPaginas(), abertos ? "1" : "0"); } catch { /* opcional */ } }
  paintAtalhosAviso();
}
/**
 * Recolhido, pendencia la dentro vira um ponto no chevron, para a faixa fina nao virar ruido.
 *
 * So conta o que esta marcado com `data-pendencia` no HTML (Tutoriais, que sao "N para confirmar" e
 * "N para fazer"). Os outros contadores sao estado, nao pendencia: "33 skills" do Acervo, "2 abertos" do
 * Terminal, "1 aba" do Navegador. Somar todos dava 35 onde o certo era 2.
 */
function paintAtalhosAviso(): void {
  const grupo = document.getElementById("atalhos");
  const ponto = document.querySelector<HTMLElement>(".atalhos-dot");
  if (grupo === null || ponto === null) return;
  if (grupo.hidden === false) { ponto.hidden = true; return; }
  let pendente = false;
  for (const b of grupo.querySelectorAll<HTMLElement>("[data-pendencia]")) {
    const linha = b.closest<HTMLElement>(".acervo-line");
    if (linha !== null && linha.hidden !== false) continue; // atalho escondido por licenca nao conta
    if (/^\d+/.test((b.textContent ?? "").trim())) { pendente = true; break; }
  }
  ponto.hidden = !pendente;
}
/**
 * Um padrão só para toda a moldura: **Cmd+B** recolhe (ou mostra) de uma vez a barra de cima, os atalhos da
 * lateral, a lista de conversas e a barra de escrever. É o "modo limpo": sobra a conversa (ou a página). Cmd+Shift+B
 * faz o mesmo, por hábito antigo.
 *
 * Cada peça continua tendo o controle dela no clique, para quem quer granularidade: o ☰ para a lista, o botão
 * Atalhos para o grupo e a seta ⌄ (no fim da linha de uso) para a barra de escrever.
 */
/**
 * Windows (caps.botoesNaBarra): os botões da janela são nativos e ficam por cima da faixa do topo (a barra, ou a
 * recolhida). A altura deles acompanha a dela: mede em pixels da tela (com o zoom) e avisa o main a cada mudança.
 */
let medirBotoesNaBarra = (): void => undefined;
function ligarBotoesNaBarra(): void {
  const faixas = [document.querySelector<HTMLElement>(".topbar"), document.getElementById("topbar-mini")].filter((f): f is HTMLElement => f !== null);
  let ultima = 0;
  medirBotoesNaBarra = (): void => {
    const faixa = faixas.find((f) => f.offsetHeight > 0);
    if (faixa === undefined) return;
    const px = Math.round(faixa.getBoundingClientRect().height * window.meuBot.zoomFactorNow());
    if (px !== ultima) { ultima = px; window.meuBot.alturaDaBarra(px); }
  };
  const ro = new ResizeObserver(() => medirBotoesNaBarra());
  for (const f of faixas) ro.observe(f);
  medirBotoesNaBarra();
}
const interfaceRecolhida = (): boolean => document.body.classList.contains("topbar-hidden");
function setInterfaceRecolhida(recolhida: boolean): void {
  setTopbarHidden(recolhida);
  // Ao mostrar de volta, o grupo volta ao que a pessoa escolheu, não forçado aberto: a preferência dela manda.
  setAtalhosAbertos(recolhida ? false : atalhosLembrado(), { lembrar: recolhida ? false : true });
  // Lateral nova: recolher tudo esconde a lateral inteira (o trilho também) e mostrar a devolve como estava lembrada,
  // aberta ou no trilho. Na gaveta, mostrar tudo não abre a lista por cima da conversa: ela só abre quando a pessoa pede.
  if (lateralNova()) { if (duoFechado()) { lembrarLateralEscondida(recolhida); if (recolhida) toggleSidebar(false); } else definirLateral(recolhida ? "escondida" : preferenciaLateral); }
  else toggleSidebar(!recolhida);
  setComposerHidden(recolhida);
}
/**
 * Barra de escrever recolhida: some o cartão e a seta do fim da linha de uso vira para cima, com o nome "Escrever".
 * Volta pelo clique nela, pelo Cmd+B ou simplesmente começando a digitar fora de um campo: a tecla já cai na caixa.
 * A escolha fica no localStorage.
 */
const composerHidden = (): boolean => document.body.classList.contains("composer-hidden");
function setComposerHidden(hidden: boolean, opts: { focar?: boolean } = {}): void {
  document.body.classList.toggle("composer-hidden", hidden);
  composerToggle.title = hidden ? "Mostrar a barra de escrever" : "Recolher a barra de escrever";
  composerToggle.setAttribute("aria-label", composerToggle.title);
  composerToggle.setAttribute("aria-expanded", String(!hidden));
  try { localStorage.setItem("composerShown", hidden ? "0" : "1"); } catch { /* opcional */ }
  if (!hidden && opts.focar === true) inputEl.focus();
}
/** A lateral nova (meu-bot e derivados) está valendo; no admin e na página única o arranque tira a classe. */
const lateralNova = (): boolean => document.body.classList.contains("lateral-nova");
const chaveDasPaginas = (): string => lateralNova() ? CHAVE_PAGINAS.nova : CHAVE_PAGINAS.antiga;
/** O que a pessoa escolheu para o grupo de páginas; sem escolha, aberto na lateral nova e recolhido na de antes. */
function atalhosLembrado(): boolean {
  try { return paginasAbertas(localStorage.getItem(chaveDasPaginas()), lateralNova()); } catch { return lateralNova(); }
}

function ligarAtalhos(): void {
  const bt = document.getElementById("atalhos-toggle");
  const grupo = document.getElementById("atalhos");
  if (bt === null || grupo === null) return;
  // `hidden` no DOM moderno é `boolean | string` (por causa de hidden="until-found"): normaliza antes de inverter.
  bt.addEventListener("click", () => { setAtalhosAbertos(Boolean(grupo.hidden)); });
  // Sem gravar: o padrão não é escolha da pessoa (gravado, ele valeria como escolha na próxima abertura).
  setAtalhosAbertos(atalhosLembrado(), { lembrar: false });
  // Os números são escritos em vários lugares; observar o grupo evita ter que lembrar de avisar em cada um.
  new MutationObserver(() => { paintAtalhosAviso(); }).observe(grupo, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
}

/**
 * Grupo "Agente" da lateral: WhatsApp, Claude Code e Ollama (as linhas de estado). Com duas ou mais à mostra o grupo
 * vira uma linha de resumo ("2 de 3 prontos", verde com tudo pronto, âmbar no resto) e o clique abre as linhas com os
 * botões de cada uma; com uma só ela aparece direto, sem resumo; sem nenhuma o grupo some com o título. Recolhido por
 * padrão; a escolha fica no localStorage da janela, como a do grupo de atalhos. "Pronta" é a linha com a classe `on`,
 * que cada dono pinta (paintWhatsapp, paintClaudeLine, paintOllamaLine).
 */
const LINHAS_AGENTE = ["wa-line", "cl-line", "ollama-line", "ponte-line"];
function agenteAberto(): boolean {
  try { return localStorage.getItem("agenteAberto") === "1"; } catch { return false; }
}
function pintarAgente(): void {
  const grupo = document.getElementById("agente-grupo");
  const resumo = document.getElementById("agente-resumo");
  const texto = document.getElementById("agente-resumo-texto");
  const linhas = document.getElementById("agente-linhas");
  if (grupo === null || resumo === null || texto === null || linhas === null) return;
  // Linha que a ficha tirou do app (`data-sem-pagina`) não conta, mesmo que o dono dela a tenha pintado à mostra.
  const r = resumoAgente(LINHAS_AGENTE.map((id) => { const l = document.getElementById(id); return { visivel: l !== null && !l.hidden && !l.hasAttribute("data-sem-pagina"), pronto: l?.classList.contains("on") === true }; }));
  const aberto = r.modo !== "resumo" || agenteAberto();
  grupo.hidden = r.modo === "grupo-vazio";
  resumo.hidden = r.modo !== "resumo";
  resumo.className = `wa-line agente-resumo ${r.tom === "ok" ? "on" : "warn"}`;
  resumo.setAttribute("aria-expanded", aberto ? "true" : "false");
  texto.textContent = r.texto;
  linhas.hidden = !aberto;
  // No trilho o grupo é um ícone: o ponto âmbar repete o tom do resumo e o nome diz o que o cartão diria.
  const titulo = document.getElementById("agente-titulo")?.textContent ?? "";
  const rotulo = r.modo === "resumo" ? rotuloDoResumo(titulo, r.texto) : rotuloDoResumo(titulo, r.tom === "ok" ? "pronto" : "falta conectar");
  trilhoAgente.hidden = r.modo === "grupo-vazio";
  trilhoAgente.classList.toggle("warn", r.tom !== "ok");
  trilhoAgente.title = `${rotulo}: mostrar na lateral`;
  trilhoAgente.setAttribute("aria-label", trilhoAgente.title);
}
function ligarAgente(): void {
  document.getElementById("agente-resumo")?.addEventListener("click", () => {
    try { localStorage.setItem("agenteAberto", agenteAberto() ? "0" : "1"); } catch { /* opcional */ }
    pintarAgente();
  });
  // Trilho: o ícone do agente abre a lateral com o cartão aberto, e o foco vai para ele.
  trilhoAgente.addEventListener("click", () => {
    try { localStorage.setItem("agenteAberto", "1"); } catch { /* opcional */ }
    definirLateral("aberta");
    pintarAgente();
    document.querySelector<HTMLElement>("#agente-resumo:not([hidden]), #agente-linhas button:not([hidden])")?.focus();
  });
  // Cada linha é pintada pelo seu dono (hidden e classe on/off): observar as três, e só elas, evita avisar em cada
  // um. Não observa o contêiner: pintarAgente mexe no hidden dele e se chamaria de volta.
  const obs = new MutationObserver(() => { pintarAgente(); });
  for (const id of LINHAS_AGENTE) { const l = document.getElementById(id); if (l !== null) obs.observe(l, { attributes: true, attributeFilter: ["hidden", "class"] }); }
  pintarAgente();
}

/**
 * Caixa de pergunta com um campo, no lugar de window.prompt: o Electron não implementa prompt (devolve undefined
 * e o código seguia como se a pessoa tivesse cancelado). Resolve com o texto, ou null se cancelou.
 */
function perguntar(rotulo: string, valor = ""): Promise<string | null> {
  return new Promise((resolve) => {
    const dlg = document.createElement("dialog"); dlg.className = "perguntar";
    const form = document.createElement("form"); form.method = "dialog";
    const lab = document.createElement("label"); lab.textContent = rotulo;
    const inp = document.createElement("input"); inp.type = "text"; inp.value = valor; inp.maxLength = 200;
    const no = document.createElement("button"); no.type = "button"; no.className = "btn btn-ghost btn-small"; no.textContent = "Cancelar";
    const ok = document.createElement("button"); ok.type = "submit"; ok.className = "btn btn-primary btn-small"; ok.textContent = "OK";
    lab.append(inp); form.append(lab, no, ok); dlg.append(form); document.body.append(dlg);
    const fim = (v: string | null): void => { dlg.close(); dlg.remove(); resolve(v); };
    no.addEventListener("click", () => fim(null));
    dlg.addEventListener("cancel", (ev) => { ev.preventDefault(); fim(null); });
    form.addEventListener("submit", (ev) => { ev.preventDefault(); fim(inp.value); });
    dlg.showModal(); inp.focus(); inp.select();
  });
}

/** Barra recolhida por padrão; a escolha fica no localStorage da janela. */
function setTopbarHidden(hidden: boolean): void {
  document.body.classList.toggle("topbar-hidden", hidden);
  topbarMini.hidden = !hidden;
  try { localStorage.setItem("topbarShown", hidden ? "0" : "1"); } catch { /* opcional */ }
  paintMini();
}
/**
 * O nome da máquina (ou da pessoa, na janela de suporte): o mesmo que a barra recolhida mostra. Na lateral ele fica no
 * cartão da máquina (no admin, ao lado da seta dos atalhos); a barra de cima só o mostra quando a lista está escondida
 * (style.css decide pelo `:has`).
 */
function paintTopbarHost(): void {
  const nome = windowHost === "" ? "" : windowPersonName ?? hostLabel(windowHost);
  topbarHost.textContent = nome;
  atalhosHost.textContent = nome;
  lateralMaquinaNome.textContent = nome;
}
function paintMini(): void {
  if (topbarMini.hidden) return;
  const st = hostStatus.get(windowHost);
  const tab = active();
  const off = net.online === false;
  miniText.textContent = `${windowPersonName ?? hostLabel(windowHost)}${tab !== null ? ` · ${tab.model}` : ""}${off ? " · sem internet" : st !== undefined ? ` · ${st.detail}` : ""}`;
}

/** Botão e menu "Modos do agente", espelhando o <select> escondido (que continua sendo a fonte do valor). */
function paintModeButton(): void {
  const cur = modelSelect.selectedOptions[0];
  const text = cur?.textContent?.replace(SEM_MODO_RE, "") ?? modelSelect.value;
  // O botão é só o ícone do modo, na cor do texto (o mesmo do menu e do aviso de troca). A cor do modo fica na pílula
  // da aba e da linha de uso.
  modeIcon.replaceChildren(icone(iconeDoModo(modelSelect.value)));
  modeBtn.title = `Como o seu bot trabalha nesta conversa: ${text}`;
  modeBtn.setAttribute("aria-label", modeBtn.title); // o botão é só o ícone: sem isto o leitor de tela diz "botão"
  modeBtn.disabled = modelSelect.disabled;
}
function paintModeMenu(): void {
  const paginas = modulosPage?.naLateral() ?? [];
  pintarMenuDeModos(modeList, modePadrao, {
    opcoes: [...modelSelect.options].filter((o) => !o.hidden), atual: modelSelect.value, padrao: settings?.backendModelForHost ?? "agente",
    grupos: gruposDeAgentes(account?.providers ?? null, modulosPage?.agentes() ?? [], paginas),
    escolher: (modo) => { modelSelect.value = modo; modelSelect.dispatchEvent(new Event("change")); abrirMenuDeModos(false); paintModeButton(); },
    abrirPagina: (id) => { abrirMenuDeModos(false); void modulosPage?.abrirDaLateral(id); },
  });
}
modePadrao.addEventListener("click", () => {
  modePadrao.disabled = true;
  window.meuBot.setSettings({ backendModelForHost: modelSelect.value }).then((v) => { applySettings(v); })
    .catch((err: unknown) => { const t = active(); if (t !== null) addNotice(t, `Não consegui mudar o modelo das conversas novas: ${ipcErrorText(err)}`, "warn"); })
    .finally(() => { if (!modeMenu.hidden) paintModeMenu(); });
});
function abrirMenuDeModos(abrir: boolean): void {
  if (abrir) {
    paintModeMenu();
    // A pessoa pode ter acabado de entrar ou de marcar modelos na página de um agente: relê e repinta, se ainda aberto.
    if ((modulosPage?.agentes() ?? []).length > 0) void window.meuBot.getAccountStatus().then((s) => { if (s === null) return; account = s; syncModelos(); if (!modeMenu.hidden) paintModeMenu(); }).catch(() => undefined);
  }
  modeMenu.hidden = !abrir;
  modeBtn.setAttribute("aria-expanded", String(abrir));
}
modeBtn.addEventListener("click", (ev) => { ev.stopPropagation(); abrirMenuDeModos(modeMenu.hidden !== false); });
document.addEventListener("click", (ev) => { if (!modeMenu.hidden && !(ev.target as HTMLElement).closest(".mode-wrap")) abrirMenuDeModos(false); });

const modeToast = $<HTMLElement>("mode-toast");
let modeToastTimer: ReturnType<typeof setTimeout> | null = null;
/** Toast de modo (shot "telegram-copy-link-toast"): sobe acima da caixa com mola, com o ícone do modo e um ponto na cor dele, e sai descendo 2 s depois. */
function showModeToast(model: string): void {
  const opt = [...modelSelect.options].find((o) => o.value === model);
  const label = (opt?.textContent ?? model).replace(SEM_MODO_RE, "");
  const [name, ...rest] = label.split(" · ");
  const ponto = el("span", "ponto-modo"); ponto.style.setProperty("--hue", String(matizDoModelo(model)));
  modeToast.querySelector(".mt-icon")?.replaceChildren(icone(iconeDoModo(model)), ponto);
  const nameEl = modeToast.querySelector(".mt-name"); if (nameEl !== null) nameEl.textContent = `modo ${name ?? model}`;
  const descEl = modeToast.querySelector(".mt-desc"); if (descEl !== null) descEl.textContent = rest.join(" · ");
  if (modeToastTimer !== null) clearTimeout(modeToastTimer);
  modeToast.classList.remove("in"); modeToast.hidden = false; void modeToast.offsetWidth;
  modeToast.classList.add("in");
  modeToastTimer = setTimeout(() => { modeToast.classList.remove("in"); modeToastTimer = setTimeout(() => { modeToast.hidden = true; modeToastTimer = null; }, 240); }, 2000);
}
/** O mesmo toast com um texto qualquer (zoom da janela, modo de depuração): ícone de informação, nome e descrição. */
function showTextToast(name: string, desc: string): void {
  modeToast.querySelector(".mt-icon")?.replaceChildren(icone("info"));
  const nameEl = modeToast.querySelector(".mt-name"); if (nameEl !== null) nameEl.textContent = name;
  const descEl = modeToast.querySelector(".mt-desc"); if (descEl !== null) descEl.textContent = desc;
  if (modeToastTimer !== null) clearTimeout(modeToastTimer);
  modeToast.classList.remove("in"); modeToast.hidden = false; void modeToast.offsetWidth;
  modeToast.classList.add("in");
  modeToastTimer = setTimeout(() => { modeToast.classList.remove("in"); modeToastTimer = setTimeout(() => { modeToast.hidden = true; modeToastTimer = null; }, 240); }, 2000);
}

/* ---------- Zoom da janela (interface inteira; modelo do Cursor/VS Code) ----------
 * Nível -8..8 (fator 1.2^nível), um só para todas as janelas, guardado em settings.json pelo main. Cmd+= / Cmd+- /
 * Cmd+0 com o foco na página do Navegador (webview, barra de endereço, botões dela) continuam sendo o zoom do site;
 * em qualquer outro lugar são o zoom da janela. O menu Visualizar, a paleta e as Configurações são sempre da janela. */
let zoomLevel = 0;
/** O foco está na página do Navegador (webview ativa ou a barra dela)? Aí Cmd+=/-/0 são do site, não da janela. */
function navHasFocus(): boolean {
  if (navPage === null || navPage.panel.hidden) return false;
  const a = document.activeElement;
  if (a !== null && a !== document.body && navPage.panel.contains(a)) return true;
  // Nada focado (clique numa área da barra do Navegador que não recebe foco) com o Navegador na frente: ainda é dele.
  return (a === null || a === document.body) && pageActive === navPage;
}
/**
 * ⌘F não tem um dono só: com o terminal em foco ele busca no terminal (terminal.ts trata e nós saímos da frente);
 * com o Navegador em foco, busca dentro da página aberta; no resto, no conteúdo da janela.
 */
const termHasFocus = (): boolean => document.activeElement?.closest(".term-panel") != null;
const webviewDoNavegador = (): AlvoWebview => (navHasFocus() ? (navCurrent()?.wv as unknown as AlvoWebview) ?? null : null);

function zoomWindow(action: ZoomAction): void { void window.meuBot.zoomWindow(action).catch(() => { /* a janela fica como está */ }); }
/** Pinta o nível: variável CSS (a barra de título compensa os semáforos), rodapé, Configurações e, se mudou, o toast. */
function applyZoomState(st: ZoomState, announce: boolean): void {
  const changed = st.level !== zoomLevel;
  zoomLevel = st.level;
  document.documentElement.style.setProperty("--zoom-factor", String(st.factor));
  requestAnimationFrame(medirBotoesNaBarra);
  document.documentElement.dataset["zoom"] = String(st.level);
  paintContext(active());
  if (announce && changed) showTextToast(`Zoom ${st.percent}%`, st.level === 0 ? "tamanho real" : dica("Cmd+0 volta a 100%"));
}
window.meuBot.on("window:zoom-changed", (st) => applyZoomState(st, true));

/* Duo fechado ("iPhone Duo first", lib/dobra.ts): janela até 760 px CSS (o zoom entra na conta) é o iPhone Duo fechado,
 * uma coluna só. Na lateral nova a lista de conversas é uma gaveta por cima da conversa (19 dez 2026): abre pelo botão
 * da barra ou Cmd+B e fecha no ×, no véu, com Esc e ao tocar numa conversa ou página. No admin ela ainda é uma tela
 * inteira no lugar da conversa, e o ‹ (o #btn-sidebar) volta para a lista. A preferência da lista (localStorage) fica
 * como estava: ao alargar, a janela volta ao Duo aberto, lista ao lado se ela estava visível. */
const duoFechadoMq = window.matchMedia(mediaDuoFechado);
let sidebarAutoHidden = false;
const duoFechado = (): boolean => document.body.classList.contains(CLASSE_DUO_FECHADO);
/** Duo fechado na lateral nova: a lista é uma gaveta por cima da conversa (no admin, ainda a tela inteira no lugar dela). */
const gaveta = (): boolean => duoFechado() && lateralNova();
const lateralVeu = $<HTMLElement>("lateral-veu");
const lateralFechar = $<HTMLButtonElement>("lateral-fechar");
/** O que a gaveta deixou inerte atrás dela. Só isso volta ao fechar: o portão do add-on também põe `inert` na caixa. */
const inertesDaGaveta = new Set<HTMLElement>();
function pintarGaveta(aberta: boolean): void {
  lateralVeu.hidden = !aberta;
  if (aberta) {
    for (const sel of [".content", ".ctx-row", ".composer"]) { const e = document.querySelector<HTMLElement>(sel); if (e !== null && !e.inert) { e.inert = true; inertesDaGaveta.add(e); } }
  } else { for (const e of inertesDaGaveta) e.inert = false; inertesDaGaveta.clear(); }
}
/* Lateral nova no Duo aberto (lib/dobra.ts): a lista inteira ("aberta") ou o trilho de ícones, como a pessoa deixou, e
 * escondida só enquanto vale o "recolher tudo" (Cmd+B). As três coisas ficam no localStorage da janela. No admin nada
 * disso vale: lá a lista só aparece ou some (`sidebarShown`). */
let preferenciaLateral: PreferenciaDaLateral = "trilho";
let lateralEscondida = false;
const trilhoBusca = $<HTMLButtonElement>("trilho-busca");
const trilhoHistorico = $<HTMLButtonElement>("trilho-historico");
const trilhoAgente = $<HTMLButtonElement>("trilho-agente");
/** A lista de conversas está à mostra: nem escondida, nem só o trilho. */
const listaAberta = (): boolean => !sidebarEl.hidden && !sidebarEl.classList.contains(CLASSE_TRILHO);
function lerLateral(): void {
  try {
    preferenciaLateral = preferenciaDaLateral(localStorage.getItem(CHAVE_LATERAL.preferencia), localStorage.getItem(CHAVE_LATERAL.antiga));
    lateralEscondida = localStorage.getItem(CHAVE_LATERAL.escondida) === "1";
  } catch { /* sem localStorage: trilho, à mostra */ }
}
function lembrarLateralEscondida(escondida: boolean): void {
  lateralEscondida = escondida;
  try { localStorage.setItem(CHAVE_LATERAL.escondida, escondida ? "1" : "0"); } catch { /* opcional */ }
}
/** Pinta a lateral nova do Duo aberto a partir do que está lembrado. Não grava nada. */
function pintarLateral(): void {
  const estado = estadoDaLateral(preferenciaLateral, "aberto", lateralEscondida);
  sidebarEl.hidden = estado === "escondida";
  sidebarEl.classList.toggle(CLASSE_TRILHO, estado === "trilho");
  pintarBotoesDaLista();
}
/** Um gesto da pessoa no Duo aberto: a lista inteira, o trilho ou (recolher tudo) nada. Grava e pinta. */
function definirLateral(estado: PreferenciaDaLateral | "escondida"): void {
  const estavaAberta = listaAberta();
  const estavaEscondida = sidebarEl.hidden;
  if (estado !== "escondida") { preferenciaLateral = estado; try { localStorage.setItem(CHAVE_LATERAL.preferencia, estado); } catch { /* opcional */ } }
  lembrarLateralEscondida(estado === "escondida");
  pintarLateral();
  // Voltando do "recolher tudo", entra deslizando com um brilho curto: quem apertou Cmd+B olhando o teclado percebe.
  if (estavaEscondida && !sidebarEl.hidden) revelarLateral();
  if (!estavaAberta && listaAberta()) onboardEvent("sidebar");
}
function revelarLateral(): void {
  sidebarEl.classList.remove("reveal");
  void sidebarEl.offsetWidth; // reinicia a animação
  sidebarEl.classList.add("reveal");
  window.setTimeout(() => sidebarEl.classList.remove("reveal"), 3700);
}
/** O rótulo e o estado dos botões da lista: "voltar" só onde a lista ainda troca de tela com a conversa (admin no Duo fechado). */
function pintarBotoesDaLista(): void {
  const rotulo = duoFechado() && !lateralNova() ? "Voltar para a lista" : "Mostrar ou ocultar a lista";
  for (const bt of botoesDaLista) { bt.title = rotulo; bt.setAttribute("aria-label", rotulo); bt.setAttribute("aria-expanded", String(listaAberta())); }
}
/** O botão da lista que está na tela agora (um por barra do topo; no admin, o da linha das abas). */
const botaoDaListaNaTela = (): HTMLButtonElement | undefined => botoesDaLista.find((b) => b.offsetWidth > 0);
/** Fecha a gaveta por um gesto da pessoa (×, véu, Esc) e devolve o foco ao botão que a abre. */
function fecharGaveta(): void {
  if (!gaveta() || sidebarEl.hidden) return;
  mostrarListaNoDuo(false);
  botaoDaListaNaTela()?.focus();
}
/** O botão da lista ou Cmd+B: alterna a lista; na gaveta, o foco entra nela ao abrir e volta ao botão ao fechar. */
function alternarLista(): void {
  toggleSidebar();
  if (!gaveta()) return;
  if (sidebarEl.hidden) botaoDaListaNaTela()?.focus(); else lateralFechar.focus();
}
const nadaNaFrente = (): boolean => activeId === null && pageActive === null;
function applyNarrow(): void {
  const fechado = duoFechadoMq.matches;
  if (fechado === duoFechado()) return;
  document.body.classList.toggle(CLASSE_DUO_FECHADO, fechado);
  if (fechado) {
    // No Duo fechado não há trilho: a lista é a gaveta (ou, no admin, a tela inteira).
    if (lateralNova()) sidebarEl.classList.remove(CLASSE_TRILHO); else if (!sidebarEl.hidden) sidebarAutoHidden = true;
    // Uma coluna: com nada na frente, a lista aparece sozinha (na gaveta, a pessoa pode fechá-la); com uma conversa ou página, é ela.
    mostrarListaNoDuo(nadaNaFrente());
  } else {
    pintarGaveta(false);
    const listaNaTela = document.body.classList.contains(CLASSE_LISTA_NA_TELA);
    document.body.classList.remove(CLASSE_LISTA_NA_TELA);
    sidebarEl.classList.remove("peek");
    // Abriu o Duo. Lateral nova: volta como estava lembrada (aberta, trilho ou escondida), a gaveta não muda a escolha.
    // Admin: a lista fica ao lado se estava visível antes de fechar ou se era ela que estava na tela.
    if (lateralNova()) pintarLateral();
    else { sidebarEl.hidden = !(sidebarAutoHidden || listaNaTela); pintarBotoesDaLista(); }
    sidebarAutoHidden = false;
  }
}
duoFechadoMq.addEventListener("change", applyNarrow);
/** No Duo fechado: a lista à mostra (true; gaveta por cima da conversa, ou a tela inteira no admin) ou fora (false). Não grava preferência. */
function mostrarListaNoDuo(lista: boolean): void {
  sidebarEl.hidden = !lista;
  sidebarEl.classList.toggle("peek", lista);
  document.body.classList.toggle(CLASSE_LISTA_NA_TELA, lista);
  pintarGaveta(lista && lateralNova());
  pintarBotoesDaLista();
  if (lista) onboardEvent("sidebar");
}
/** Uma conversa ou página tomou a frente: no Duo fechado a lista sai da tela (no aberto, nada muda). */
function fecharListaNoDuo(): void {
  if (duoFechado() && !sidebarEl.hidden) mostrarListaNoDuo(false);
}
function toggleSidebar(force?: boolean): void {
  if (duoFechado()) { mostrarListaNoDuo(listaNaTelaDoDuo(force, !sidebarEl.hidden, nadaNaFrente(), lateralNova())); return; }
  // Lateral nova: o botão alterna a lista inteira e o trilho (escondida pelo "recolher tudo", volta como estava);
  // quem pede a lista (true) a abre, e quem pede espaço (false) deixa só o trilho.
  if (lateralNova()) { definirLateral(force === undefined ? proximaLateral(estadoDaLateral(preferenciaLateral, "aberto", lateralEscondida), preferenciaLateral) : force ? "aberta" : "trilho"); return; }
  const hidden = force === undefined ? !sidebarEl.hidden : !force;
  sidebarEl.hidden = hidden;
  pintarBotoesDaLista();
  if (!hidden) {
    // Entra deslizando com um brilho curto: quem apertou Cmd+B olhando o teclado percebe que ela apareceu.
    revelarLateral();
    onboardEvent("sidebar");
  }
  try { localStorage.setItem(CHAVE_LATERAL.antiga, hidden ? "0" : "1"); } catch { /* opcional */ }
}

/* ---------- Paleta de comandos ---------- */
let paletteItems: PaletteItem[] = [];
let paletteSelected = 0;
const paletteActions = new Map<string, () => void | Promise<void>>();

function buildPaletteItems(): PaletteItem[] {
  paletteActions.clear();
  const items: PaletteItem[] = [];
  // Página que a ficha tirou do app (caps.semPaginas): o item dela não entra na paleta (nem no comando_listar).
  // O detalhe de um item cita atalhos escritos para o macOS ("Cmd+N"): passa por dica() aqui, num lugar só.
  const add = (cru: PaletteItem, run: () => void | Promise<void>): void => { const item = cru.detail === undefined ? cru : { ...cru, detail: dica(cru.detail) }; if (!comandoDoApp(caps.semPaginas, item.id)) return; items.push(item); paletteActions.set(item.id, run); };
  const cur = active();
  add({ id: "a:new", kind: "action", label: "Nova conversa", detail: "Cmd+N" }, async () => { await newTab(); });
  if (podeImportar()) add({ id: "a:importar-claude", kind: "action", label: "Importar do Claude Code", detail: "Cmd+Shift+I · continua aqui uma conversa do terminal deste computador", keywords: ["importar", "claude code", "terminal", "sessão", "cli"] }, () => abrirImportacao());
  if (account?.lateral === true && active() !== null) add({ id: "a:lateral", kind: "action", label: "Perguntar ao lado", detail: "sem parar a conversa aberta (Cmd+Shift+L)", keywords: ["lateral", "lado", "pergunta"] }, () => abrirLateral());
  add({ id: "a:settings", kind: "action", label: "Configurações" }, () => settingsBtn.click());
  if (windowHost !== "" && windowHost !== "local") add({ id: "a:suporte", kind: "action", label: "Permitir suporte", detail: "quem dá suporte entra neste app; você confirma antes e desliga em Configurações › Suporte", keywords: ["suporte", "ajuda", "permitir", "remoto", "tela"] }, ligarSuportePelaPaleta);
  add({ id: "a:acervo", kind: "action", label: "Acervo: o que o seu bot sabe fazer", detail: ACERVO_SKILLS.length === 0 ? "vazio por enquanto" : `${ACERVO_SKILLS.length} skills; instalar é pedir a ele`, keywords: ["acervo", "skills", "biblioteca", "instalar"] }, () => openPage(acervoPage));
  if (gmailPage !== null) { const g = gmailPage; add({ id: "a:gmail", kind: "action", label: "E-mail", detail: `os e-mails da sua Conta Google, dentro do meu-bot: ler, buscar e mandar para a lixeira${caps.planoExigido === "free" ? " (Pro)" : ""}`, keywords: ["e-mail", "email", "correio", "gmail", "caixa", "mensagens", "google"] }, () => g.open()); }
  add({ id: "a:atividade", kind: "action", label: "Atividade do agente", detail: "o que o seu bot está fazendo, ao vivo", keywords: ["atividade", "agente", "ferramentas", "comandos", "log"] }, () => { openPage(activityPage(), true); });
  add({ id: "a:split-vazia", kind: "action", label: "Nova coluna vazia", detail: "a próxima página que você abrir entra nela", keywords: ["coluna", "dividir", "vazia", "split", "tela"] }, () => splitColunaVazia());
  add({ id: "a:split", kind: "action", label: splitLabel(splitPages.at(-1)?.title ?? null, (pageActive ?? [...pages.values()].filter((p) => p.tabEl !== null).at(-1))?.title ?? null), detail: "Cmd+\\ · conversa à esquerda, página à direita", keywords: ["dividir", "split", "lado a lado", "tela"] }, () => toggleSplit());
  if (navPage !== null && navAccess === "ok") add({ id: "a:favs", kind: "action", label: navFavsShown ? "Navegador: esconder a barra de favoritos" : "Navegador: mostrar a barra de favoritos", detail: "Cmd+Shift+F", keywords: ["favoritos", "barra", "bookmarks", "navegador"] }, () => toggleFavsBar());
  if (usuariosAdmin !== null) { const u = usuariosAdmin; add({ id: "a:usuarios", kind: "action", label: `Usuários de ${hostLabel(windowHost)}`, detail: "criar, limitar e apagar os usuários de login desta máquina", keywords: ["usuarios", "usuários", "contas", "box", "criar", "linux"] }, () => u.open()); }
  if (!semTerminal()) add({ id: "a:terminal", kind: "action", label: `Terminal em ${hostLabel(windowHost)}`, detail: "abre um shell nesta máquina (Cmd+J)", keywords: ["terminal", "shell", "ssh", "console"] }, () => { void openTerminalTab(); });
  if (caps.chat) add({ id: "a:navegador", kind: "action", label: `Navegador em ${hostLabel(windowHost)}`, detail: `quick view com extensões do Chrome; o agente pode navegar por você${caps.planoExigido === "free" ? " (Pro)" : ""}`, keywords: ["navegador", "browser", "site", "web", "extensão", "chrome", "pro"] }, () => { void openNavTab(); });
  for (const t of visibleNow()) if (t.comingSoon !== true) add({ id: `a:tut:${t.id}`, kind: "action", label: `Tutorial ${t.number}: ${t.title}`, detail: tutorialBadge(t, false), keywords: ["tutorial", String(t.number), t.short.toLowerCase(), ...t.title.toLowerCase().split(/\s+/)] }, () => { setTutNext(false); openGuide(t); });
  add({ id: "a:tutoriais", kind: "action", label: "Tutoriais: passo a passo do meu-bot", detail: ((c) => c.todo === 0 ? "tudo feito" : `${c.todo} para fazer`)(tutCounts()), keywords: ["tutorial", "tutoriais", "ajuda", "como"] }, () => openPage(tutoriaisPage));
  add({ id: "a:sidebar", kind: "action", label: "Mostrar ou ocultar lista de conversas", detail: "Cmd+B" }, () => toggleSidebar());
  add({ id: "a:topbar", kind: "action", label: "Recolher ou mostrar tudo (barra, atalhos, lista e barra de escrever)", detail: "Cmd+B" }, () => setInterfaceRecolhida(!interfaceRecolhida()));
  add({ id: "a:depuracao", kind: "action", label: faixaLigada() ? "Modo de depuração: desligar" : "Modo de depuração: ligar", detail: "faixa no rodapé com build, batimento do processo principal, túnel e o que chega de fora", keywords: ["debug", "depuração", "depuracao", "faixa", "log"] }, () => { void alternarDepuracao(); });
  add({ id: "a:instagramavel", kind: "action", label: instagramavelLigado() ? "Modo instagramável: desligar" : "Modo instagramável: ligar", detail: "com a depuração ligada, marca na página os elementos que o agente leu, com o número de cada um", keywords: ["instagram", "instagramável", "instagramavel", "cursores", "show", "video"] }, () => { void alternarInstagramavel(); });
  add({ id: "a:composer", kind: "action", label: "Mostrar ou ocultar barra de escrever", detail: "seta ⌄ no fim da linha de uso", keywords: ["escrever", "caixa", "composer", "barra de baixo", "recolher"] }, () => setComposerHidden(!composerHidden(), { focar: true }));
  add({ id: "a:zoom-in", kind: "action", label: "Aumentar zoom da janela", detail: "Cmd+= (fora da página do Navegador)", keywords: ["zoom", "ampliar", "maior", "aumentar", "fonte"] }, () => zoomWindow({ action: "step", delta: 1 }));
  add({ id: "a:zoom-out", kind: "action", label: "Diminuir zoom da janela", detail: "Cmd+-", keywords: ["zoom", "reduzir", "menor", "diminuir", "fonte"] }, () => zoomWindow({ action: "step", delta: -1 }));
  add({ id: "a:zoom-reset", kind: "action", label: "Restaurar zoom da janela (100%)", detail: "Cmd+0", keywords: ["zoom", "restaurar", "100", "tamanho real"] }, () => zoomWindow({ action: "reset" }));
  add({ id: "a:claude-login", kind: "action", label: "Entrar no Claude Code", detail: "tutorial 1: link no navegador + código", keywords: ["login", "claude", "deslogado", "entrar"] }, () => enterClaude());
  add({ id: "a:whatsapp", kind: "action", label: "WhatsApp: estado e pareamento por QR", detail: waStatus?.present ? (waStatus.connected ? `conectado · ${fmtPhone(waStatus.number)}` : "desconectado") : "só em máquinas com Hermes, OpenClaw ou PicoClaw", keywords: ["whatsapp", "qr", "parear", "hermes", "openclaw", "picoclaw"] }, async () => { await refreshWhatsapp(); if (waStatus?.present) openWhatsapp(); else { const tab = active(); if (tab !== null) addNotice(tab, "Esta máquina não tem agente com WhatsApp (Hermes, OpenClaw ou PicoClaw).", "warn"); } });
  add({ id: "a:tailscale-off", kind: "action", label: "Tailscale: desligar verificação do SSH", detail: "edita a política do tailnet: check → accept", keywords: ["tailscale", "ssh", "check", "verificação"] }, async () => {
    const r = await window.meuBot.disableTailscaleCheck();
    const tab = active();
    if (tab !== null) addNotice(tab, r.ok ? `✓ ${r.detail}` : `✗ ${r.detail}`, r.ok ? "info" : "error");
  });
  add({ id: "a:tailscale-restore", kind: "action", label: "Tailscale: restaurar política do último backup", detail: "desfaz a última edição", keywords: ["tailscale", "backup", "restaurar"] }, async () => {
    const r = await window.meuBot.restoreTailscalePolicy();
    const tab = active();
    if (tab !== null) addNotice(tab, r.ok ? `✓ ${r.detail}` : `✗ ${r.detail}`, r.ok ? "info" : "error");
  });
  add({ id: "a:onboard", kind: "action", label: "Tour do meu-bot (rever onboarding)", detail: "começa agora nesta janela", keywords: ["tour", "onboarding", "ajuda"] }, () => restartTour());
  add({ id: "a:quick", kind: "action", label: "Entrada rápida: mostrar", detail: settings?.quickEntryShortcut ?? "" }, () => window.meuBot.toggleQuickEntry());
  if (cur !== null) {
    add({ id: "a:info", kind: "action", label: "Informações da conversa atual", detail: "máquina, modo, datas e sessão", keywords: ["cartão", "detalhes", "info", "sobre"] }, () => abrirCartao(cur));
    // A lista é da linha de uso: mesmo com ela estreita demais para o contador, quem tem a linha chega aos MCPs por aqui.
    if (comStatusline() && isClaudeModel(cur.model)) add({ id: "a:mcps", kind: "action", label: "MCPs do agente", detail: "quais são, as ferramentas de cada um e o que falhou", keywords: ["mcp", "mcps", "ferramentas", "conexões", "conectores", "servidores"] }, () => abrirMcps(cur));
    { const fixada = index.get(cur.id)?.pinnedAt !== undefined;
      add({ id: "a:fixar", kind: "action", label: fixada ? "Desafixar a conversa atual" : "Fixar a conversa atual", detail: fixada ? "volta para a lista por data" : "fica no topo da lista, em Fixadas", keywords: ["fixar", "pin", "alfinete", "topo", "favorita"] }, () => fixarConversa(cur.id, !fixada)); }
    add({ id: "a:nao-lida", kind: "action", label: "Marcar a conversa atual como não lida", detail: "o ponto fica até você abrir a conversa de novo", keywords: ["não lida", "nao lida", "unread", "lembrar", "depois"] }, () => marcarNaoLida(cur.id, true));
    add({ id: "a:link", kind: "action", label: "Copiar o link da conversa atual", detail: "reabre esta conversa neste app", keywords: ["link", "endereço", "url", "compartilhar"] }, () => { void copiarLinkDaConversa(cur.id); });
    add({ id: "a:rename", kind: "action", label: "Renomear conversa atual" }, () => startRename(cur));
    add({ id: "a:export-md", kind: "action", label: "Exportar conversa atual em Markdown" }, () => exportConversation(cur.id, "md"));
    add({ id: "a:export-json", kind: "action", label: "Exportar conversa atual em JSON" }, () => exportConversation(cur.id, "json"));
    add({ id: "a:archive", kind: "action", label: "Arquivar conversa atual" }, () => archive(cur.id, true));
    add({ id: "a:close", kind: "action", label: "Fechar aba atual", detail: "Cmd+W" }, () => closeTab(cur.id));
    // Os mesmos modelos do menu de modos: os fixos e os provedores que a máquina informa (um que ela não tem mais fica de fora).
    for (const opt of modelSelect.options) {
      if (opt.hidden || (opt.dataset["provedor"] !== undefined && opt.disabled)) continue;
      const m = opt.value;
      add({ id: `a:model:${m}`, kind: "action", label: `Usar modelo ${rotuloDoModelo(m, account?.providers ?? null)} nesta conversa`, ...(rotuloDoModelo(m, account?.providers ?? null) !== m ? { keywords: [m] } : {}) }, () => { if (cur.model !== m && !prefersReducedMotion) showModeToast(m); setTabModel(cur, m); void window.meuBot.setConversationModel(cur.id, m); });
    }
  }
  for (const c of index.values()) {
    if (c.messages.length === 0) continue;
    add({
      id: `c:${c.id}`, kind: "conversation", label: titleOf(c),
      detail: `${c.model}${c.archived ? " · arquivada" : ""} · ${shortDate(c.updatedAt)}`,
      keywords: c.messages.filter((m) => m.role === "user").map((m) => m.content.slice(0, 500)),
      recency: new Date(c.updatedAt).getTime(),
    }, () => openFromIndex(c.id));
  }
  add({ id: "a:new-window", kind: "action", label: "Nova janela em outra máquina", detail: "Cmd+Shift+N", keywords: ["janela", "máquina", "host", "ssh", "trocar"] }, () => { void window.meuBot.openPicker(); });
  // Conexão saiu das Configurações (30 out): o modelo de cada conversa muda no seletor da caixa de texto e a porta é
  // ajustada pelo seletor de máquinas; a informação continua à mão pela paleta.
  if (settings !== null) {
    const info = `Modelo padrão ${settings.backendModelForHost} · porta ${settings.backendPortForHost}`;
    add({ id: "s:backend-info", kind: "setting", label: "Backend desta máquina", detail: info, keywords: ["modelo", "porta", "backend", "padrão", "conexão"] }, () => showTextToast(info, "O modelo de cada conversa muda no seletor da caixa de texto; a porta, no seletor de máquinas."));
  }
  return items;
}

/**
 * Marca o item selecionado sem reconstruir a lista. Reconstruir (replaceChildren) zera a rolagem: era o
 * "pulo para cima" ao mover o mouse sobre a lista rolada. `scroll` só no teclado; com o mouse o item já
 * está à vista.
 */
function selectPalette(i: number, scroll: boolean): void {
  const lis = paletteList.querySelectorAll<HTMLElement>("li[role=option]");
  if (lis.length === 0) { paletteSelected = 0; return; }
  paletteSelected = Math.max(0, Math.min(i, lis.length - 1));
  lis.forEach((li, k) => li.setAttribute("aria-selected", k === paletteSelected ? "true" : "false"));
  if (scroll) lis[paletteSelected]?.scrollIntoView({ block: "nearest" });
}

/** Reconstrói a lista (ao abrir e ao digitar). */
function paintPalette(): void {
  const ranked = rankPalette(paletteItems, paletteInput.value);
  paletteList.replaceChildren();
  if (ranked.length === 0) { paletteList.appendChild(el("li", "palette-empty", "Nada encontrado.")); return; }
  ranked.forEach((item, i) => {
    const li = el("li");
    li.setAttribute("role", "option");
    li.dataset["id"] = item.id;
    li.appendChild(el("span", "pk", item.kind === "action" ? "ação" : item.kind === "conversation" ? "conversa" : "config"));
    li.appendChild(el("span", "pl", item.label));
    if (item.detail !== undefined) li.appendChild(el("span", "pd", item.detail));
    li.addEventListener("click", () => { void runPalette(item.id); });
    li.addEventListener("mousemove", () => { if (paletteSelected !== i) selectPalette(i, false); });
    paletteList.appendChild(li);
  });
  selectPalette(paletteSelected, true);
}

// Controle externo (comando_listar, comando_rodar): o processo principal dispara estes eventos na página e lê a resposta
// no `detail` (src/main/terminal/ui-acoes-core.ts). A lista vai inteira, sem o corte de 30 da tela da paleta.
document.addEventListener("meu-bot:comandos", (ev) => {
  (ev as CustomEvent<{ itens?: unknown }>).detail.itens = buildPaletteItems().map((i) => ({ id: i.id, tipo: i.kind === "action" ? "ação" : i.kind === "conversation" ? "conversa" : "config", rotulo: i.label, detalhe: i.detail ?? null }));
});
document.addEventListener("meu-bot:comando", (ev) => {
  const d = (ev as CustomEvent<{ id?: unknown; achou?: boolean }>).detail;
  buildPaletteItems();
  const run = typeof d.id === "string" ? paletteActions.get(d.id) : undefined;
  d.achou = run !== undefined;
  // A resposta do comando_rodar sai antes de a ação terminar: a que falha depois cai no console, e erros_ler a mostra.
  if (run !== undefined) { if (!paletteEl.hidden) closePalette(); void Promise.resolve().then(run).catch((e: unknown) => { console.error("comando da paleta falhou:", typeof d.id === "string" ? d.id : "", e); }); }
});

async function runPalette(id: string): Promise<void> {
  const run = paletteActions.get(id);
  closePalette();
  if (run !== undefined) await run();
}

function openPalette(): void {
  paletteItems = buildPaletteItems();
  paletteSelected = 0;
  paletteInput.value = "";
  paletteEl.hidden = false;
  paintPalette();
  paletteInput.focus();
  onboardEvent("palette-open");
}

function closePalette(): void {
  paletteEl.hidden = true;
  if (!inputEl.disabled) inputEl.focus();
  onboardEvent("palette-close");
}

const titleOf = (c: StoredConversationView): string =>
  (c.title ?? c.messages.find((m) => m.role === "user")?.content ?? "Nova conversa").replace(/\s+/g, " ").trim().slice(0, 60) || "Nova conversa";

function addNote(tab: Tab, text: string): void {
  tab.messagesEl.appendChild(el("div", "branch-note", text));
}

/** Ícone SVG inline (traço, 16px) construído via DOM, compatível com a CSP sem img-src. */
function svgIcon(d: string): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", "14"); svg.setAttribute("height", "14");
  svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path"); path.setAttribute("d", d);
  svg.appendChild(path);
  return svg;
}

const ICON_COPY = "M9 11a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1";
const ICON_CHECK = "M20 6 9 17l-5-5";
const ICON_BRANCH = "M6 3v12M18 9a9 9 0 0 1-9 9M21 6a3 3 0 1 1-6 0a3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0";

/** Botão só com ícone: tooltip e rótulo acessível carregam o texto. */
function iconButton(action: string, label: string, iconPath: string): HTMLButtonElement {
  const btn = el("button", "icon-btn");
  btn.type = "button"; btn.dataset["action"] = action;
  btn.title = label; btn.setAttribute("aria-label", label);
  btn.appendChild(svgIcon(iconPath));
  return btn;
}

/** Mensagem com índice no histórico e ações no hover (Copiar, Ramificar daqui). */
/** Rótulo "quem respondeu" no pé da bolha do assistente (o nome do provedor; ou "respondeu X (fallback de agente)", em aviso). */
function paintProviderLabel(node: HTMLElement, model: string, provider: string | undefined, fallback: string | undefined): void {
  node.querySelector(":scope > .msg-provider")?.remove();
  const text = providerLabel(model, provider, fallback);
  if (text === "") return;
  const tag = el("span", `msg-provider${provider !== undefined && provider !== model ? " fallback" : ""}`, text);
  if (fallback !== undefined) tag.title = fallback;
  node.appendChild(tag);
}
function appendMessage(tab: Tab, role: "user" | "assistant", content: string, indexInHistory: number, meta?: { provider?: string | undefined; fallback?: string | undefined; anexos?: readonly { nome: string }[] | undefined; pelaWeb?: boolean | undefined; mexeu?: Mexeu | undefined }): HTMLElement {
  const node = el("div", role === "user" ? "msg msg-user" : "msg msg-assistant");
  node.dataset["index"] = String(indexInHistory);
  if (role === "user") { node.textContent = content; if (meta?.anexos !== undefined && meta.anexos.length > 0) node.appendChild(anexosNaBolha(meta.anexos)); if (meta?.pelaWeb === true) node.appendChild(el("span", "msg-pela-web", "pela web")); }
  else { renderAssistant(node, content); if (meta !== undefined) paintProviderLabel(node, tab.model, meta.provider, meta.fallback); }
  const actions = el("div", "msg-actions");
  const copy = iconButton("copy", "Copiar", ICON_COPY);
  const branch = iconButton("branch", "Ramificar daqui", ICON_BRANCH);
  actions.append(copy, branch);
  node.appendChild(actions);
  if (meta?.mexeu !== undefined) porFaixa(tab.id, { ...meta.mexeu }, node, tab.messagesEl);
  tab.messagesEl.appendChild(node);
  return node;
}

/** Mensagem do Suporte Claude (equipe do meu-bot): bolha própria, sem ações, fora do histórico do agente. */
function appendSuporte(tab: Tab, m: SuporteNaConversa): HTMLElement {
  const node = el("div", "msg msg-suporte");
  node.dataset["suporte"] = m.id;
  const hora = new Date(m.em);
  node.append(el("span", "msg-suporte-quem", `Suporte Claude${Number.isNaN(hora.getTime()) ? "" : ` · ${hora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`}`), document.createTextNode(m.texto));
  tab.messagesEl.appendChild(node);
  return node;
}

function upsertIndex(view: StoredConversationView): void {
  index.set(view.id, view);
  renderSidebar();
}

type IndexPatch = { [K in keyof StoredConversationView]?: StoredConversationView[K] | undefined };

/** Atualiza o índice local sem ir ao processo principal. `title: undefined` remove o nome. */
function patchIndex(id: string, patch: IndexPatch): void {
  const cur = index.get(id);
  if (cur === undefined) return;
  const next: StoredConversationView = { ...cur, updatedAt: patch.updatedAt ?? new Date().toISOString() };
  if (patch.messages !== undefined) next.messages = patch.messages;
  if (patch.archived !== undefined) next.archived = patch.archived;
  if (patch.openAsTab !== undefined) next.openAsTab = patch.openAsTab;
  if (patch.model !== undefined) next.model = patch.model;
  if (patch.unread !== undefined) { if (patch.unread) next.unread = true; else delete next.unread; }
  if ("pinnedAt" in patch) { if (patch.pinnedAt === undefined) delete next.pinnedAt; else next.pinnedAt = patch.pinnedAt; }
  if ("title" in patch) { if (patch.title === undefined) delete next.title; else next.title = patch.title; }
  index.set(id, next);
  renderSidebar();
}

/** Cria a aba de uma conversa já existente (nova ou restaurada do disco). */
function buildTab(conversationId: string, model: BackendModel, host: string, restored?: StoredConversationView): Tab {
  tabCount += 1;
  const tabEl = el("div", "tab");
  const dotEl = el("span", "tab-dot");
  dotEl.hidden = restored?.unread !== true;
  const titleEl = el("span", "tab-title", `Conversa ${tabCount}`);
  const modelEl = el("span", "tab-model", model); modelEl.style.setProperty("--hue", String(matizDoModelo(model)));
  const closeBtn = el("button", "tab-close", "×");
  closeBtn.type = "button";
  closeBtn.title = "Fechar aba";
  tabEl.append(dotEl, titleEl, modelEl, closeBtn);
  const messagesEl = el("div", "messages");
  messagesEl.setAttribute("aria-live", "polite");
  // Rolagem da pessoa decide se a resposta em andamento continua puxando para o fim.
  messagesEl.addEventListener("scroll", () => { tab.followBottom = nearBottom(messagesEl); }, { passive: true });
  const tab: Tab = {
    id: conversationId, model, host, tabEl, titleEl, modelEl, dotEl, messagesEl, followBottom: true, currentAssistant: null,
    pendingText: "", navSitesTurn: new Set(), renderTimer: null, busy: false, fila: [], filaPausada: false, fimDoTurno: null, draft: "", titled: false, customTitle: false, context: null, lastTurn: null, mcps: null,
    retomarEm: restored?.retomarEm ?? null, retomadaEl: null, retomando: false, retomadaTentativas: 0,
  };
  tabs.set(conversationId, tab);
  // Voltando do disco, na ordem salva; aberta agora, entra na frente (depois da fixada) e a ordem nova fica salva.
  if (restaurandoAbas) tabsEl.appendChild(tabEl); else { inserirAba(tabEl); persistOrder(); }
  refreshTabBadges();
  panelsEl.appendChild(messagesEl);
  // Clique na aba que já está na frente: o cartão da conversa. Aba de trás (ou com uma página na frente) só vem para a frente.
  tabEl.addEventListener("click", () => { if (activeId === conversationId && tabEl.querySelector("input") === null) abrirCartao(tab); else activate(conversationId); });
  closeBtn.addEventListener("click", (ev) => { ev.stopPropagation(); void closeTab(conversationId); });
  tabEl.draggable = true;
  tabEl.addEventListener("dragstart", (ev) => {
    if (tabEl.querySelector("input") !== null) { ev.preventDefault(); return; }
    draggingId = conversationId;
    tabEl.classList.add("dragging");
    ev.dataTransfer?.setData("text/plain", conversationId);
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "move";
  });
  tabEl.addEventListener("dragend", () => {
    tabEl.classList.remove("dragging");
    draggingId = null;
    persistOrder();
  });
  tabEl.addEventListener("dragover", (ev) => {
    if (draggingId === null || draggingId === conversationId) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
    const dragged = tabs.get(draggingId)?.tabEl;
    if (dragged === undefined) return;
    const rect = tabEl.getBoundingClientRect();
    const before = ev.clientX < rect.left + rect.width / 2;
    const next = before ? tabEl : tabEl.nextSibling;
    if (dragged !== next) tabsEl.insertBefore(dragged, next);
  });
  tabEl.addEventListener("drop", (ev) => ev.preventDefault());
  tabEl.addEventListener("contextmenu", (ev) => { ev.preventDefault(); void showTabMenu(tab); });
  if (restored?.fromWhatsapp !== undefined) {
    const w = restored.fromWhatsapp;
    if (w.messages !== undefined && w.messages.length > 0) renderWaQuote(tab, w, restored.pendingNote !== undefined);
    else {
      // Conversas trazidas antes de a aba guardar as mensagens: só a nota.
      const until = new Date(w.until).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      addNote(tab, `Trazida do WhatsApp: ${w.name} · ${w.count} ${w.count === 1 ? "mensagem" : "mensagens"} até ${until}`);
    }
  }
  if (restored?.fromClaudeCode !== undefined) addNote(tab, textoDaOrigem(restored.fromClaudeCode));
  if (restored !== undefined && restored.messages.length > 0) {
    if (restored.branchedFrom !== undefined) {
      const origin = index.get(restored.branchedFrom.id);
      addNote(tab, `Ramificada de "${origin !== undefined ? titleOf(origin) : "outra conversa"}" (mensagem ${restored.branchedFrom.index + 1})`);
    }
    // As do Suporte Claude entram onde chegaram (depois das `depoisDe` primeiras mensagens do histórico).
    const suporte = [...(restored.suporte ?? [])].sort((a, b) => a.depoisDe - b.depoisDe);
    restored.messages.forEach((m, i) => {
      while (suporte.length > 0 && suporte[0]!.depoisDe <= i) appendSuporte(tab, suporte.shift()!);
      appendMessage(tab, m.role, m.content, i, { provider: m.provider, fallback: m.fallback, anexos: m.anexos, pelaWeb: m.pelaWeb, mexeu: m.mexeu });
    });
    for (const s of suporte) appendSuporte(tab, s);
    const first = restored.messages.find((m) => m.role === "user");
    if (first !== undefined) setTitle(tab, first.content);
  } else if (restored?.fromWhatsapp === undefined) {
    addNoticeNova(tab, partesNovaConversa(host === "local" ? null : hostLabel(host), nesteComputador()));
  }
  if (restored?.title !== undefined && restored.title !== "") applyCustomTitle(tab, restored.title);
  return tab;
}

async function newTab(): Promise<Tab> {
  // App de página única: sem conversa nova. Recusa antes de criar qualquer coisa (no main ou na tela), para nada ficar pela metade.
  if (caps.paginaUnica !== null) throw new Error("este app é de uma página só: não abre conversa");
  const { conversationId } = await window.meuBot.newConversation();
  const model = settings?.backendModelForHost ?? "agente";
  const host = windowHost;
  const now = new Date().toISOString();
  index.set(conversationId, { id: conversationId, model, host, messages: [], createdAt: now, updatedAt: now, order: index.size, archived: false, openAsTab: true });
  const tab = buildTab(conversationId, model, host);
  activate(conversationId);
  onboardEvent("new-tab");
  return tab;
}

/** Reabre as abas salvas; sem nenhuma, cria a primeira. */
/** true enquanto restoreTabs monta as abas salvas: aí elas vão em ordem, sem pular para a frente. */
let restaurandoAbas = false;
async function restoreTabs(): Promise<void> {
  // App de página única: nem as conversas herdadas voltam, nem se cria a primeira, nem há convite do tour.
  if (caps.paginaUnica !== null) { syncRest(); return; }
  const saved = await window.meuBot.listConversations();
  // Conversas vazias não voltam; são apagadas de vez.
  for (const c of saved) if (c.messages.length === 0) void window.meuBot.deleteConversation(c.id);
  for (const c of saved) if (c.messages.length > 0) index.set(c.id, c);
  const asTabs = saved.filter((c) => c.messages.length > 0 && c.openAsTab && !c.archived);
  // Onboarding pendente (primeira vez, ou interruptor "Onboarding" ligado no seletor): começa
  // sempre, com ou sem conversas; o passo "Novo" cria a conversa, então não se cria a automática.
  const pending = settings?.onboarding === "pending";
  // Convite; o tour só começa se a pessoa aceitar. No staging, antes dele vem "Você já tem assinatura de IA?".
  if (pending) { if (caps.canal === "staging") void showAiChoice(); else showTourWelcome(); }
  if (asTabs.length === 0) {
    if (!pending) await newTab();
    else syncRest();
    return;
  }
  restaurandoAbas = true;
  try { for (const c of asTabs) buildTab(c.id, c.model, c.host, c); } finally { restaurandoAbas = false; }
  const latest = [...asTabs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  // A conversa mais recente volta para a frente, mas isso não é a pessoa abrindo: a não lida continua marcada.
  activate(latest?.id ?? asTabs[asTabs.length - 1]!.id, { lida: false });
}

function applySettings(view: SettingsView): void {
  // O módulo da cobrinha mudou (nesta janela ou em outra): a tela sem abas, as colunas vazias, o cartão e o guia acompanham.
  const cobrinhaMudou = settings !== null && settings.cobrinha !== view.cobrinha;
  // Os anexos foram ligados ou desligados (nesta janela ou em outra): o clipe e o cartão releem o estado.
  const anexosMudou = settings !== null && settings.anexos !== view.anexos;
  // A fila de mensagens também (a caixa e o cartão releem).
  const filaMudou = settings !== null && settings.fila !== view.fila;
  // O módulo Inspector (nesta janela ou em outra): a linha em Páginas e o cartão acompanham.
  const inspectorMudou = settings !== null && settings.inspector !== view.inspector;
  settings = view;
  if (inspectorMudou) { sincronizarInspector(); modulosPage?.repintarLista(); }
  if (cobrinhaMudou) { pintarVazias(); syncRest(); modulosPage?.repintarLista(); paintGuide(); }
  if (anexosMudou) void relerAnexos();
  if (filaMudou) void relerFila();
  setHostNicknames(view.hostNames);
  paintTopbarHost();
  // Antes dos terminais, que leem o claro ou escuro da janela.
  pintarEscolhaDoTema();
  rethemeTerminals();
  if (windowHost !== "" && caps.chat) document.title = `${caps.titulo} · ${hostLabel(windowHost)}`;
  if (tutorialsReady) paintTutCount(); // o tour concluído sai da contagem de ativos
  lastHostEl.textContent = view.lastHost === null ? "" : `Última máquina aberta pelo seletor: ${hostLabel(view.lastHost)}.`;
  atualizarOciosoInput.checked = view.atualizarOcioso;
  corretorInput.checked = view.corretorOrtografico;
  // Vista simples: some o que só serve a quem dá suporte ou programa (style.css, `body.simples`); o admin nunca fica nela.
  avancadosInput.checked = view.recursosAvancados;
  document.body.classList.toggle("simples", !view.recursosAvancados);
  aceleracaoInput.checked = view.aceleracaoHardware;
  notificacoesInput.checked = view.notifications;
  notificacaoSomInput.checked = view.notificacaoSom;
  // Sem aviso não há som para escolher.
  notificacaoSomInput.disabled = !view.notifications;
  applyZoomState({ level: view.zoomLevel, factor: Math.pow(1.2, view.zoomLevel), percent: Math.round(Math.pow(1.2, view.zoomLevel) * 100) }, false);
  pintarFixada();
  syncComposer();
}
ligarContasAgente();
ligarOllama();
ligarPonteLocal();
ligarPaginas();

/** A Biblioteca do meu-bot (skills do Cloudflare) fica oculta até a pessoa pedir. */
let acervoBibliotecaAberta = false;
const acervoPage = definePage("acervo", "Acervo", $<HTMLElement>("acervo-panel"), () => {
  acervoList.replaceChildren();
  // Minhas skills (importadas pelo link) vêm primeiro; elas moram nas mesmas pastas, então saem das listas de baixo.
  if (caps.install) renderMinhasSkills(acervoList);
  const importadas = nomesImportados();
  const machine = (objectiveState?.skills ?? []).filter((sk) => sk.learned !== true && !importadas.has(sk.name));
  const learned = (objectiveState?.skills ?? []).filter((sk) => sk.learned === true && !importadas.has(sk.name));
  if (objectiveState?.available === true && learned.length > 0) {
    acervoList.append(el("div", "tut-group", `Skills aprendidas em ${hostLabel(windowHost)}`));
    acervoList.append(el("div", "acervo-empty", "O agente da conversa registra aqui o que aprendeu (ex.: como operar um site pelo Navegador) e consulta antes de repetir a tarefa. Para mudar uma, peça na conversa: \"atualize a skill <nome>: …\"."));
    for (const sk of learned) {
      const info = el("div", "acervo-info");
      info.append(el("strong", "", sk.name), el("span", "", sk.description !== "" ? sk.description : "sem descrição"));
      const item = el("div", "acervo-item on");
      item.append(info);
      acervoList.append(item);
    }
  }
  // Só no app que tem o WhatsApp: no Claude Code Compartilhado (a ficha tira o WhatsApp) a seção e o tutorial 7 não existem.
  if (objectiveState?.available === true && temWhatsapp(caps.semPaginas)) {
    acervoList.append(el("div", "tut-group", `Skills do agente do WhatsApp em ${hostLabel(windowHost)}`));
    if (machine.length === 0) acervoList.append(el("div", "acervo-empty", "O agente do WhatsApp ainda não tem skills próprias. O tutorial 7 cria a primeira: o objetivo dele no WhatsApp."));
    for (const sk of machine) {
      const info = el("div", "grow");
      info.append(el("strong", "", sk.objective ? `${sk.name} · objetivo do WhatsApp` : sk.name), el("span", "", sk.description !== "" ? sk.description : "sem descrição"));
      const item = el("div", `acervo-item${sk.objective ? " on" : ""}`);
      item.append(info);
      if (sk.objective) {
        const go = el("button", "btn btn-ghost btn-small", "Ajustar no tutorial 7"); go.type = "button";
        go.addEventListener("click", () => { const t = TUTORIAIS.find((x) => x.id === "whatsapp-objetivo"); if (t !== undefined) openGuide(t); });
        item.append(go);
      }
      acervoList.append(item);
    }
  }
  if (ACERVO_SKILLS.length === 0 && machine.length === 0 && objectiveState?.available !== true) {
    acervoList.append(el("div", "acervo-empty", "Nenhuma skill no acervo ainda. As mais usadas vão entrar aqui; para instalar, é só pedir ao seu bot."));
  }
  if (ACERVO_SKILLS.length > 0) {
    const head = el("div", "tut-group", "Biblioteca do meu-bot ");
    const tg = el("button", "btn btn-ghost btn-small", acervoBibliotecaAberta ? "Ocultar" : "Mostrar"); tg.type = "button";
    tg.addEventListener("click", () => { acervoBibliotecaAberta = !acervoBibliotecaAberta; acervoPage.render(); });
    head.append(tg); acervoList.append(head);
  }
  for (const skill of acervoBibliotecaAberta ? ACERVO_SKILLS : []) {
    const info = el("div", "grow");
    info.append(el("strong", "", skill.name), el("span", "", skill.summary));
    const btn = el("button", "btn btn-primary btn-small", skill.usar?.botao ?? "Pedir ao agente para instalar");
    btn.type = "button";
    btn.addEventListener("click", () => {
      void (async () => {
        const tab = await newTab();
        await sendText(tab, skill.usar?.pedido ?? installPrompt(skill, hostLabel(windowHost)));
      })();
    });
    const item = el("div", "acervo-item");
    item.append(info, btn);
    acervoList.append(item);
  }
});
ligarAcervo();

ligarCatalogo();
ligarTutoriais();
/** Pede ao agente da máquina para preparar (modal ou guia): fecha o modal se aberto, abre uma conversa e manda o pedido. */
/** Confirmação sem caixa sobreposta: o 1º clique arma o botão ("Confirmar?"), o 2º em até 4 s executa. */
function armConfirm(btn: HTMLButtonElement, label: string, run: () => void): void {
  const armed = btn.dataset.armed === "1";
  // Botão de perigo que já nasce com `btn-bad` (páginas com seções que abrem) fica vermelho ao desarmar: só se tira a
  // cor que o próprio armConfirm pôs.
  const soltar = (): void => { if (btn.dataset.eraBad !== "1") btn.classList.remove("btn-bad"); };
  if (armed) { btn.dataset.armed = ""; btn.textContent = btn.dataset.label ?? btn.textContent; soltar(); run(); return; }
  btn.dataset.label = btn.textContent ?? "";
  btn.dataset.eraBad = btn.classList.contains("btn-bad") ? "1" : "";
  btn.dataset.armed = "1"; btn.textContent = label; btn.classList.add("btn-bad");
  const reset = (): void => { if (btn.dataset.armed === "1") { btn.dataset.armed = ""; btn.textContent = btn.dataset.label ?? ""; soltar(); } };
  window.setTimeout(reset, 4000);
}
let waStatus: WhatsappStatus | null = null;
let waChats: WhatsappChat[] = [];
ligarConversas();
ligarChat();

let waTimer: ReturnType<typeof setTimeout> | null = null;
ligarAgenteWhatsapp();
ligarGrupos();
ligarInicio();
ligarEnvio();

// Cliques dentro das respostas: botão Copiar dos blocos de código e links externos.
panelsEl.addEventListener("click", (ev) => {
  const target = ev.target as HTMLElement | null;
  if (target === null) return;
  const run = target.closest<HTMLButtonElement>(".btn-run");
  if (run !== null) {
    const block = run.closest<HTMLElement>(".code-block");
    const code = block?.querySelector("pre")?.textContent ?? "";
    void runInTerminal(code, block?.dataset["lang"] ?? "bash");
    return;
  }
  const copy = target.closest<HTMLButtonElement>(".btn-copy");
  if (copy !== null) {
    const code = copy.closest(".code-block")?.querySelector("pre")?.textContent ?? "";
    void navigator.clipboard.writeText(code).then(() => {
      copy.textContent = "Copiado";
      window.setTimeout(() => { copy.textContent = "Copiar"; }, 1500);
    });
    return;
  }
  const link = target.closest<HTMLAnchorElement>("a[href]");
  if (link !== null) {
    ev.preventDefault();
    // O link de trocar o nível de acesso de "Este computador" (o Claude o oferece no chat) age no app, não abre página.
    if (trocarAcessoPeloLink(link.href)) return;
    // O link de "permitir suporte" (o Claude o oferece quando a pessoa pede): abre a confirmação do app.
    if (ligarSuportePeloLink(link.href)) return;
    void abrirLinkDoChat(link.href, ev.metaKey || ev.ctrlKey);
    return;
  }
  const waBtn = target.closest<HTMLButtonElement>(".wa-msg .msg-actions button");
  if (waBtn !== null) { waCopy(waBtn); return; }
  const actionBtn = target.closest<HTMLButtonElement>(".msg-actions button");
  if (actionBtn !== null) {
    const msg = actionBtn.closest<HTMLElement>(".msg");
    const tab = active();
    if (msg === null || tab === null) return;
    const i = Number(msg.dataset["index"]);
    if (actionBtn.dataset["action"] === "copy") {
      const content = index.get(tab.id)?.messages[i]?.content ?? msg.textContent ?? "";
      void navigator.clipboard.writeText(content).then(() => {
        actionBtn.replaceChildren(svgIcon(ICON_CHECK)); actionBtn.title = "Copiado"; actionBtn.classList.add("done");
        window.setTimeout(() => { actionBtn.replaceChildren(svgIcon(ICON_COPY)); actionBtn.title = "Copiar"; actionBtn.classList.remove("done"); }, 1500);
      });
    } else if (actionBtn.dataset["action"] === "branch") {
      void branchFrom(tab.id, i);
    }
  }
});

for (const bt of botoesDaLista) bt.addEventListener("click", () => alternarLista());
// A gaveta fecha no ×, no clique fora dela (o véu) e com Esc (no keydown do documento, abaixo).
lateralFechar.addEventListener("click", () => fecharGaveta());
lateralVeu.addEventListener("click", () => fecharGaveta());
// Trilho de ícones: a lupa abre a lateral com o cursor na busca; o relógio abre a lista de conversas. O botão clicado
// some junto com o trilho, então o foco vai para o botão da lista (os itens da lista ainda não recebem foco).
trilhoBusca.addEventListener("click", () => { definirLateral("aberta"); sidebarSearch.focus(); });
trilhoHistorico.addEventListener("click", () => { definirLateral("aberta"); botaoDaListaNaTela()?.focus(); });
// O cartão da máquina, no alto da lateral, abre o seletor de máquinas (no app de máquina fixa ele vira rótulo no arranque).
document.getElementById("lateral-maquina")?.addEventListener("click", () => { void window.meuBot.openPicker(); });
composerToggle.addEventListener("click", () => { if (composerHidden()) setComposerHidden(false, { focar: true }); else setComposerHidden(true); });
sidebarSearch.addEventListener("input", () => renderSidebar());
sidebarArchived.addEventListener("change", () => renderSidebar());
// Os assuntos das Configurações: um aberto por vez, escolhido na navegação (configuracoes/configuracoes.ts).
const settingsGroups = [...document.querySelectorAll<HTMLDetailsElement>("#settings-dialog details.group")];
paletteBtn.addEventListener("click", () => openPalette());
topbarHideBtn.addEventListener("click", () => setTopbarHidden(true));
topbarShowBtn.addEventListener("click", () => setTopbarHidden(false));
// Antes de qualquer página abrir: a aba de cada página copia o desenho da sua linha na lateral.
pintarIcones(document);
ligarAtalhos();
ligarAgente();
paletteInput.addEventListener("input", () => { paletteSelected = 0; paintPalette(); });
paletteInput.addEventListener("keydown", (ev) => {
  const count = paletteList.querySelectorAll("li[role=option]").length;
  if (ev.key === "ArrowDown") { ev.preventDefault(); selectPalette(count === 0 ? 0 : (paletteSelected + 1) % count, true); }
  else if (ev.key === "ArrowUp") { ev.preventDefault(); selectPalette(count === 0 ? 0 : (paletteSelected - 1 + count) % count, true); }
  else if (ev.key === "Enter") { ev.preventDefault(); const sel = paletteList.querySelector<HTMLElement>("li[aria-selected=true]"); if (sel?.dataset["id"] !== undefined) void runPalette(sel.dataset["id"]); }
  else if (ev.key === "Escape") { ev.preventDefault(); closePalette(); }
  // Cmd+K de novo fecha. O handler global não recebe a tecla: o stopPropagation abaixo é para as setas/Enter não vazarem.
  else if ((ev.metaKey || ev.ctrlKey) && ev.key === "k") { ev.preventDefault(); closePalette(); }
  ev.stopPropagation();
});
paletteEl.addEventListener("click", (ev) => { if (ev.target === paletteEl) closePalette(); });
const pendingFocus: string[] = [];
window.meuBot.on("ui:focus-conversation", ({ conversationId }) => {
  if (!tabsReady) { pendingFocus.push(conversationId); return; }
  void openFromIndex(conversationId);
});
// Chegou uma mensagem do Suporte Claude: entra na aba aberta (ou abre a conversa) e a lista lateral se atualiza.
window.meuBot.on("suporte:mensagem", ({ conversationId, mensagem, conversa }) => {
  if (caps.paginaUnica !== null) return;
  upsertIndex(conversa);
  const tab = tabs.get(conversationId);
  if (tab === undefined) {
    // As abas ainda estão voltando do disco: a conversa já foi gravada com a mensagem e volta junto.
    if (!tabsReady) return;
    buildTab(conversa.id, conversa.model, conversa.host, conversa);
    return;
  }
  if (tab.messagesEl.querySelector(`[data-suporte="${CSS.escape(mensagem.id)}"]`) !== null) return;
  const seguia = tab.followBottom;
  appendSuporte(tab, mensagem);
  if (seguia) scrollToBottom(tab);
});
// O celular (Acesso pela web) criou uma conversa ou mandou uma mensagem: a janela mostra e acompanha a resposta.
window.meuBot.on("chat:da-web", ({ conversationId, texto, conversa }) => {
  if (caps.paginaUnica !== null) return;
  upsertIndex(conversa);
  if (texto === null || !tabsReady) return;
  receberDaWeb(tabs.get(conversationId) ?? buildTab(conversa.id, conversa.model, conversa.host, conversa), texto);
});
window.meuBot.on("chat:da-web-apagou", ({ conversationId: id }) => {
  if (!index.has(id) && !tabs.has(id)) return;
  detachTab(id);
  index.delete(id);
  renderSidebar();
  afterTabGone(id);
});
window.meuBot.on("chat:context", (c: ContextEvent) => {
  const tab = tabs.get(c.conversationId);
  if (tab === undefined) return;
  // "sent: 0" vem dos avisos de resumo; preserva a contagem do último envio.
  tab.context = { ...c, sent: c.sent === 0 && tab.context !== null ? tab.context.sent : c.sent };
  if (tab.id === activeId) paintContext(tab);
});
window.meuBot.on("chat:mcps", ({ conversationId, mcps }) => {
  const tab = tabs.get(conversationId);
  if (tab === undefined) return;
  tab.mcps = juntarMcps(tab.mcps, mcps);
  if (tab.id === activeId) paintContext(tab);
});
// A memória não tem mais editor nas Configurações: o agente a preenche sozinho e a pessoa ajusta pelo chat.
window.meuBot.on("memory:changed", (_m: MemoryView) => {
  const tab = active();
  if (tab !== null) addNotice(tab, "Memória atualizada automaticamente.");
});

/** Texto vindo da entrada rápida: vai pra aba ativa (ou nova se ocupada) e confirma pro main. */
const pendingQuick: { correlationId: string; text: string }[] = [];
let tabsReady = false;
async function handleQuickSubmit(correlationId: string, text: string): Promise<void> {
  try {
    let tab = active();
    if (tab === null || tab.busy) tab = await newTab();
    window.meuBot.quickAck(correlationId, true);
    // Tutorial 13: uma mensagem chegou pela janela flutuante; a flag lembra, senão o passo "desfaz" ao recarregar.
    const tq = TUTORIAIS.find((x) => x.id === "entrada-rapida");
    if (tq !== undefined && !loadGuideFlags(tq).quickUsado) { saveGuideFlag(tq, "quickUsado"); paintGuide(); }
    await sendText(tab, text);
  } catch (err) {
    window.meuBot.quickAck(correlationId, false, err instanceof Error ? err.message : String(err));
  }
}
window.meuBot.on("ui:quick-submit", ({ correlationId, text }) => {
  if (!tabsReady) { pendingQuick.push({ correlationId, text }); return; }
  void handleQuickSubmit(correlationId, text);
});

tabsEl.addEventListener("dragover", (ev) => {
  if (draggingId === null) return;
  ev.preventDefault();
  const dragged = tabs.get(draggingId)?.tabEl;
  const last = tabsEl.lastElementChild;
  if (dragged !== undefined && last !== null && last !== dragged && ev.clientX > last.getBoundingClientRect().right) tabsEl.appendChild(dragged);
});
tabsEl.addEventListener("drop", (ev) => ev.preventDefault());

modelSelect.addEventListener("change", () => {
  const tab = active();
  if (tab === null) return;
  const model = modelSelect.value as BackendModel;
  if (tab.model !== model && !prefersReducedMotion) showModeToast(model);
  setTabModel(tab, model);
  void window.meuBot.setConversationModel(tab.id, model);
});
sendBtn.addEventListener("click", () => {
  const tab = active();
  if (tab !== null && tab.busy) { void window.meuBot.cancel(tab.id); return; }
  cancelAutoSend();
  void sendMessage();
});
inputEl.addEventListener("input", () => cancelAutoSend());
// Arrastar um arquivo ou pasta do Finder para a caixa escreve o endereço dele no texto, como no terminal.
// Com o adicional de anexos, o arrastar vira chip (conversa/anexos.ts) e esta caixa sai da frente.
ligarAnexos();
// O adicional "Fila de mensagens": a caixa durante a resposta acompanha o estado dele (ligado, desligado, comprado).
aoMudarFila(() => syncComposer());
ligarFila();
// O adicional "Status line": a linha de uso embaixo da conversa acompanha o estado dele (comprado, Pro, troca de conta).
aoMudarStatusline(() => paintContext(active()));
ligarStatusline();
ligarAcessoWeb($("acesso-web-line"), $("acesso-web-text"), () => modulosPage?.open());
ligarMaisContas();
// O adicional "Esforço do Claude": o botão do medidor (ligarEsforcoClaude) acompanha o estado dele.
ligarEsforcoAdicional();
// O adicional "Sugestões": o estado para o cartão da página Módulos (o cartão da conversa é o ligarPerguntas, abaixo).
ligarSugestoes();
inputEl.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && autoSend !== null) { ev.preventDefault(); cancelAutoSend(); return; }
  if (ev.key === "Enter" && !ev.shiftKey) {
    ev.preventDefault();
    cancelAutoSend();
    void sendMessage();
  }
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && !modeMenu.hidden) { modeMenu.hidden = true; return; }
  // Esc fecha a gaveta da lista, depois do que estiver por cima dela (diálogo, paleta, busca na página).
  if (ev.key === "Escape" && gaveta() && !sidebarEl.hidden && paletteEl.hidden && !buscaAberta() && document.querySelector("dialog[open]") === null) { ev.preventDefault(); fecharGaveta(); return; }
  // Com o terminal focado, Ctrl+* é do shell (Ctrl+C, Ctrl+W, Ctrl+N…); só Cmd+* continua do app.
  // Sem a ⌘ (caps.teclaCmd falso), a tecla do app é a Ctrl, e no terminal Ctrl+Shift (teclas-core.ts).
  const inTerm = (ev.target as HTMLElement | null)?.closest?.(".term-panel") != null;
  if (inTerm && ehDoShell(ev, caps.teclaCmd)) return;
  // App de página única: os atalhos que levariam para fora dela (terminal, paleta, conversa nova, lateral, tela
  // dividida) não fazem nada. Zoom, Localizar, a folha de atalhos e Cmd+W (fecha a página de um módulo; a única fica) seguem.
  if (caps.paginaUnica !== null && (ev.metaKey || ev.ctrlKey) && ["j", "k", "n", "b", "\\"].includes(ev.key.toLowerCase())) { ev.preventDefault(); return; }
  // Portão do add-on fechado: o terminal, a paleta, a conversa nova e a tela dividida esperam a assinatura.
  if (portaoAddon?.travado() === true && (ev.metaKey || ev.ctrlKey) && ATALHOS_TRAVADOS.includes(ev.key.toLowerCase())) { ev.preventDefault(); return; }
  if (temTeclaDoApp(ev, caps.teclaCmd, inTerm) && (ev.key === "j" || ev.key === "J")) { ev.preventDefault(); void openTerminalTab(ev.shiftKey ? "new" : "focus"); return; }
  const mod = ev.metaKey || ev.ctrlKey;
  // Cmd+= / Cmd++ / Cmd+- / Cmd+0: com o foco na página do Navegador (webview, barra de endereço, botões dela) é o zoom
  // do site; clicou fora (lateral, conversa, terminal, outra aba) é o zoom da janela inteira, como no Cursor.
  if (mod && !ev.altKey && ["=", "+", "-", "0"].includes(ev.key)) {
    ev.preventDefault();
    const dir = ev.key === "-" ? -1 : ev.key === "0" ? 0 : 1;
    if (navHasFocus()) navZoomStep(dir); else zoomWindow(dir === 0 ? { action: "reset" } : { action: "step", delta: dir });
    return;
  }
  if (mod && ev.key === "k") { ev.preventDefault(); if (paletteEl.hidden) openPalette(); else closePalette(); return; }
  // Localizar na página. O terminal tem a sua busca e já tratou o ⌘F dele: aqui só se sai da frente.
  if (mod && (ev.key === "f" || ev.key === "F") && !ev.shiftKey && !ev.altKey) {
    if (termHasFocus()) return;
    ev.preventDefault();
    const sel = String(window.getSelection() ?? "");
    abrirBusca(sel.trim());
    return;
  }
  if (mod && ev.key === "/") { ev.preventDefault(); abrirAtalhos(); return; }
  if (mod && ev.shiftKey && ev.key.toLowerCase() === "l") { ev.preventDefault(); alternarLateral(); return; }
  // Esc fecha a busca mesmo com o foco fora do campo dela.
  if (ev.key === "Escape" && buscaAberta() && paletteEl.hidden) { ev.preventDefault(); pararBusca(); return; }
  // Barra de escrever recolhida e a pessoa começou a digitar fora de um campo: a barra volta e a tecla cai nela.
  if (caps.paginaUnica === null && portaoAddon?.travado() !== true && composerHidden() && !mod && !ev.altKey && ev.key.length === 1 && (ev.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable], webview, dialog") == null) { setComposerHidden(false, { focar: true }); return; }
  if (!paletteEl.hidden) return;
  if (mod && ev.key === "n" && !ev.shiftKey) { ev.preventDefault(); void newTab(); } // Cmd+Shift+N é a janela nova (menu)
  if (mod && ev.shiftKey && (ev.key === "i" || ev.key === "I") && podeImportar()) { ev.preventDefault(); void abrirImportacao(); return; }
  if (mod && ev.shiftKey && (ev.key === "b" || ev.key === "B")) { ev.preventDefault(); setInterfaceRecolhida(!interfaceRecolhida()); return; }
  // Cmd+B é o padrão único: recolhe tudo. Cmd+Shift+B (acima) continua valendo como atalho antigo, para a mesma coisa.
  if (mod && ev.key === "b") { ev.preventDefault(); if (duoFechado()) alternarLista(); else setInterfaceRecolhida(!interfaceRecolhida()); }
  if (mod && ev.key === "\\") { ev.preventDefault(); toggleSplit(); return; }
  if (mod && ev.shiftKey && (ev.key === "f" || ev.key === "F") && navPage !== null && pageShown(navPage)) { ev.preventDefault(); toggleFavsBar(); return; }
  if (mod && ev.key === "w" && pageActive !== null) { ev.preventDefault(); closePage(pageActive); return; }
  if (mod && ev.key === "w" && activeId !== null) { ev.preventDefault(); void closeTab(activeId); }
});
/** Novo: o retorno do clique. O botão afunda e volta com mola, cheio do destaque por um instante, enquanto a aba nova aparece. */
function pressNew(): void {
  if (prefersReducedMotion) return;
  newBtn.classList.remove("pressed"); void newBtn.offsetWidth; newBtn.classList.add("pressed");
  setTimeout(() => newBtn.classList.remove("pressed"), 500);
}
newBtn.addEventListener("click", () => { pressNew(); void newTab(); });
aoMudarConta(pintarMais);
ligarImportacao({
  novaConversa: () => { void newTab(); },
  mostrar: (view) => { upsertIndex(view); buildTab(view.id, view.model, view.host, view); activate(view.id); },
  abrirExistente: (id) => { void openFromIndex(id); },
  maquina: () => (windowHost === "local" ? nesteComputador() : hostLabel(windowHost)),
});

/** Abre as Configurações (botão ou Cmd+,): sempre com as seções recolhidas e a memória recém-lida. */
/**
 * Suporte, lado da pessoa: o estado (`supportState`) e as peças da tela, usadas nas Configurações › Suporte e
 * nos passos do tutorial "Ligar o suporte": nome, interruptor, aviso entregue/código (plano B) e o registro do
 * que o suporte fez aqui. Tudo vale na hora; depois de cada ação as duas telas repintam.
 */
let supportState: SupportInfo | null = null;
/** Segmentos escolhidos (arquivo na máquina); null = nunca escolheu (`segmentosPadrao`). O rodapé e a barra do terminal seguem a mesma escolha; sem ela, a do terminal mostra tudo. */
let statusLineSegs: StatusLineSegments | null = null;
ligarCrmGuia();
/** O agente rodou o `chave-set`? Quando o resultado chegar, consulta o CRM e segue (teste da chave, pipeline único). */
let crmKeyFromAgent = false;
ligarGuiaSecoes();
ligarNavegadorGuia();
ligarObjetivoGuia();
ligarLinkPublicoGuia();
ligarContasCliGuia();
ligarGuardaGuia();
ligarDigitandoGuia();
ligarUazapiGuia();
ligarEntradaRapidaGuia();
ligarCobrinhaGuia();
ligarGmailGuia();
ligarBackendFalta();
ligarModeloClaude();
ligarEsforcoClaude();
ligarPlano();
ligarPerguntas();
ligarLateral();
ligarArquivos();
let navAskedPro = false;
let navAgent: BrowserAgentState = { on: false, state: "down", port: null };

/** Página Gmail (31 out): montada na abertura, como a Conta Google; a paleta e a aba fixada a alcançam por aqui. */
let gmailPage: ReturnType<typeof mountGmail> | null = null;
let contaGooglePage: ReturnType<typeof mountContaGoogle> | null = null;
/** Página Computador, para o controle remoto (`pagina_abrir`) alcançar como as outras. */
let computadorPage: ReturnType<typeof mountComputador> | null = null;
/** A página Inspector: existe com o módulo ligado (página Módulos) ou na ficha que a põe na frente (shared/inspector-modulo.ts). */
let inspectorPage: ReturnType<typeof mountInspector> | null = null;
let inspectorComClique = false;
/** A janela abriu com o Inspector fixado (📌) antes de a página existir: abre quando ela for montada. */
let inspectorFixadoEsperando = false;
/** A escolha (configurações) e a conta (o adicional Controle externo, de quem o Inspector depende), como chegaram até aqui. */
const escolhaDoInspector = (): { ligado: boolean | null; liberado: boolean | null } => ({ ligado: settings === null ? null : settings.inspector, liberado: estadoDoControleExterno()?.liberado ?? null });
/** O módulo Inspector foi ligado ou desligado (nesta janela ou em outra): a linha em Páginas acompanha; desligado, a aba dele fecha. */
function sincronizarInspector(): void {
  const ligado = inspectorLigado(caps, escolhaDoInspector());
  const linha = $<HTMLButtonElement>("inspector-line");
  if (ligado && inspectorPage === null) {
    inspectorPage = mountInspector({ panelsEl, definePage, openPage, api: window.meuBot });
    // A aba fixada era o Inspector e a conta só chegou depois de a janela abrir: ele vai para a frente agora.
    if (inspectorFixadoEsperando) { inspectorFixadoEsperando = false; inspectorPage.open(); }
  }
  if (!inspectorComClique) { inspectorComClique = true; linha.addEventListener("click", () => inspectorPage?.open()); }
  linha.hidden = !ligado;
  if (!ligado && inspectorPage !== null) { const pg = pages.get("inspector"); if (pg !== undefined && pg.tabEl !== null) closePage(pg); inspectorPage.parar(); }
}
/** Lida por função: quem monta a página é sincronizarInspector, e o TypeScript não vê a atribuição de dentro de outra função. */
const paginaDoInspector = (): ReturnType<typeof mountInspector> | null => inspectorPage;
async function mudarInspector(ligar: boolean): Promise<void> {
  applySettings(await window.meuBot.setSettings({ inspector: ligar }));
}
/** Página própria de um app derivado (`caps.extensao`); null nos apps da tabela e quando o código dela não carregou. */
let extensaoPage: PaginaDeExtensao | null = null;
let modulosPage: ReturnType<typeof mountModulosPage> | null = null;
/**
 * Etiqueta "Pro" nas linhas da lateral (Conta Google, E-mail, Computador e Navegador): só no produto free e só para
 * quem não tem o acesso; quem é Pro via a etiqueta em tudo o que já podia usar. Em branco enquanto a licença não
 * chegou; refreshLicense (licenca.ts) repinta a cada leitura.
 */
function paintEtiquetasPro(): void {
  const etiqueta = etiquetaPro(caps.planoExigido, navLicenseAsked ? browserAccess(license, windowHost, caps.planoExigido, caps.produto) : null);
  for (const id of ["conta-google-count", "gmail-count", "computador-count"]) $<HTMLElement>(id).textContent = etiqueta;
  paintNavCount();
}
/** A página Módulos nesta janela (regra em modulos-crm.ts): produto fixo do app, add-on de módulos em vigor, máquina por SSH (o CRM), ou o app com abas (o módulo da cobrinha). */
const modulosAqui = (): { visivel: boolean; temProdutos: boolean } => paginaModulos({ produtoFixo: caps.modulos !== null, addonEmVigor: modulosNaLicenca(license, windowHost, caps.addons), remoto: ehRemoto(), cobrinha: caps.paginaUnica === null });
/**
 * O módulo "Jogo da cobrinha" (modulos/modulos-cobrinha.ts). Esta janela tem onde ligá-lo? Só com a página Módulos
 * montada e permitida no app; null enquanto a janela abre (as páginas ainda estão sendo montadas).
 */
const cobrinhaPossivel = (): boolean | null => (!aberturaPronta ? null : caps.paginaUnica === null && modulosPage !== null && paginaAbre("modulos"));
/** O que a tela sem aba nenhuma mostra agora: a página Módulos (o padrão), a cobrinha (módulo ligado, ou app sem Módulos) ou nada ainda. */
const telaVaziaAgora = (): TelaVazia => telaVazia({ cobrinha: settings === null ? null : settings.cobrinha, temModulos: cobrinhaPossivel(), modulo: moduloDaTelaVazia() !== null });
/** O módulo que a pessoa pôs na tela sem abas desta máquina ("Abrir ao fechar todas as abas", na ficha dele); null = nenhum. */
const moduloDaTelaVazia = (): { id: string; rotulo: string } | null => modulosPage?.daTelaVazia() ?? null;
const prepararTelaVazia = (): Promise<void> | null => modulosPage?.prepararTelaVazia() ?? null;
/** Abre a página dele; se não dá (desligado, sem licença, máquina fora), o mesmo caminho da linha da lateral: a ficha ou a lista. */
function abrirModuloDaTelaVazia(): void { const m = moduloDaTelaVazia(); if (m !== null) void modulosPage?.abrirDaLateral(m.id); }
/** Liga ou desliga o módulo (cartão da página Módulos e tutorial 22); a escolha é do app e chega às outras janelas pelo settings:changed. */
async function mudarCobrinha(ligar: boolean): Promise<void> {
  applySettings(await window.meuBot.setSettings({ cobrinha: ligar }));
  if (ligar) modulosPage?.escolherTelaVazia(null); // a cobrinha toma o lugar do módulo que estava na tela sem abas
}
/** Traz a página Módulos para a frente; false = esta janela não a tem. */
function abrirModulos(): boolean {
  if (modulosPage === null || !paginaAbre("modulos")) return false;
  modulosPage.open();
  return pageActive?.id === "modulos";
}
/** Botão "Módulos" da lateral. A etiqueta "Custom" é dos produtos sob medida: quem só tem o CRM (do Pro) não a vê. */
/** O `semPaginas` da ficha, como veio (caps.semPaginas passa a ser o que vale com a licença lida: paginasDaLicenca). */
let semPaginasDaFicha: readonly string[] = [];
/**
 * As páginas que esta janela tem, pela licença lida. Parte sempre da ficha (semPaginasDaFicha), em dois passos:
 * - página que a ficha tirou e que o acesso devolve: o Navegador volta ao Claude Code Compartilhado com o mesmo acesso
 *   que abre a aba (navegadorAccess: o Pro ou o adicional Navegador do agente) e sai de novo quando ele cai;
 * - no meu-bot (soComAdicional), as páginas de adicional (Acervo, Conta Google, E-mail, Computador, Navegador) só
 *   existem para quem tem o acesso; o super admin vê as cinco. Sem licença para ler vale o que a última leitura
 *   deixou lembrado (paginaDeAdicionalPresente, shared/paginas-de-adicional.ts).
 * Recalculado a cada licença lida e quando a conta muda; a linha da lateral acompanha, e a aba aberta de uma página
 * que saiu é fechada.
 */
const chaveDasLembradas = (): string => `paginasDeAdicional:${windowHost}`;
function paginasDaLicenca(): void {
  // O que a ficha tirou volta com o acesso à página: o Navegador pela regra dele, o Acervo pela das páginas de adicional
  // (o adicional ou o Pro).
  const temAcesso = (addon: string): boolean => (addon === ADDON_NAVEGADOR ? navegadorAccess(license, windowHost, caps.planoExigido, caps.produto) : addon === ADDON_ACERVO ? acessoDaPagina("acervo", license, windowHost, caps.planoExigido, caps.produto) : acessoModulos(license, windowHost, addon)) === "ok";
  const daFicha = semPaginasComAddons(semPaginasDaFicha, temAcesso);
  const soAdicional = soComAdicional(caps);
  let lembradas: string[] | null = null;
  if (soAdicional) { try { lembradas = paginasLembradas(localStorage.getItem(chaveDasLembradas())); } catch { /* sem lembrança */ } }
  const superAdmin = papelDaConta() === "super";
  const acesso = (pagina: string): string => acessoDaPagina(pagina, license, windowHost, caps.planoExigido, caps.produto);
  const presente = (pagina: string): boolean => paginaDeAdicionalPresente({ acesso: acesso(pagina), lembradas, perguntou: navLicenseAsked, superAdmin }, pagina);
  const ficam = semPaginasDaJanela(daFicha, soAdicional, presente);
  // Licença lida: o que ela libera é o que a próxima abertura mostra antes de a licença chegar (sem o papel de super
  // admin: a lembrança é da máquina, e a próxima pessoa a abrir o app nela pode não ser ele).
  if (soAdicional && license !== null) { try { localStorage.setItem(chaveDasLembradas(), JSON.stringify(paginasALembrar(acesso))); } catch { /* sem lembrança */ } }
  if (ficam.length === caps.semPaginas.length && ficam.every((p) => caps.semPaginas.includes(p))) return;
  const sairam = ficam.filter((p) => !caps.semPaginas.includes(p));
  // A aba aberta de uma página que saiu fecha antes: o closePage ainda precisa vê-la como página do app.
  for (const id of sairam) { const pg = pages.get(id); if (pg !== undefined && pg.tabEl !== null) closePage(pg); }
  // O guia aberto de um tutorial que saiu junto (o do Navegador, o do Gmail) também fecha.
  for (const t of TUTORIAIS) { const pg = tutorialTemPagina(t, caps.tutoriais, ficam) ? undefined : pages.get(`tut-${t.id}`); if (pg !== undefined && pg.tabEl !== null) closePage(pg); }
  caps = { ...caps, semPaginas: ficam };
  const escondidas = new Set(linhasEscondidas(ficam));
  for (const linha of linhasEscondidas([...semPaginasDaFicha, ...(soAdicional ? PAGINAS_DE_ADICIONAL : [])])) document.getElementById(linha)?.toggleAttribute("data-sem-pagina", escondidas.has(linha));
}
function paintModulosLine(): void {
  if (modulosPage === null) return;
  const m = modulosAqui();
  $<HTMLButtonElement>("modulos-line").hidden = !m.visivel;
  $<HTMLElement>("modulos-count").textContent = caps.planoExigido === "free" && m.temProdutos ? "Custom" : "";
  pintarModulosNaLateral(modulosPage.naLateral());
  pintarPaginasNaLateral();
  modulosPage.repintarLista();
}
/**
 * As páginas de adicional que a pessoa tirou da lateral (lib/paginas-na-lateral-core.ts). Só vale onde a página Módulos
 * aparece, porque é nela que a linha volta: sem ela não há × e nada fica escondido.
 */
const foraDaLateral = (): string[] => { try { return lerForaDaLateral(localStorage.getItem(CHAVE_FORA_DA_LATERAL)); } catch { return []; } };
const linhaDePaginaPresente = (linha: string): boolean => { const l = document.getElementById(linha); return l !== null && !l.hidden && !l.hasAttribute("data-sem-pagina"); };
function pintarPaginasNaLateral(): void {
  const podeTirar = modulosPage !== null && !$<HTMLButtonElement>("modulos-line").hidden && paginaAbre("modulos") && !caps.supportAdmin;
  const fora = podeTirar ? foraDaLateral() : [];
  for (const p of PAGINAS_TIRAVEIS) {
    const caixa = document.getElementById(p.linha)?.closest<HTMLElement>(".pagina-lateral");
    caixa?.toggleAttribute("data-fora", fora.includes(p.id));
    const x = caixa?.querySelector<HTMLButtonElement>(".modulo-lateral-x"); if (x != null) x.hidden = !podeTirar;
  }
}
function mudarPaginaNaLateral(id: string, mostrar: boolean): void {
  try { localStorage.setItem(CHAVE_FORA_DA_LATERAL, JSON.stringify(mudarForaDaLateral(foraDaLateral(), id, mostrar))); } catch { showTextToast("Não deu para guardar a escolha", "O armazenamento deste app não respondeu; tente de novo."); }
  pintarPaginasNaLateral();
  modulosPage?.repintarLista();
}
for (const x of document.querySelectorAll<HTMLButtonElement>("[data-tirar-pagina]")) x.addEventListener("click", () => { mudarPaginaNaLateral(x.dataset.tirarPagina ?? "", false); $<HTMLButtonElement>("modulos-line").focus({ preventScroll: true }); });
// Outra janela do app (outra máquina) mudou a escolha: esta acompanha.
window.addEventListener("storage", (e) => { if (e.key === CHAVE_FORA_DA_LATERAL) { pintarPaginasNaLateral(); modulosPage?.repintarLista(); } });
/**
 * Os módulos com "Mostrar na lateral" (ficha do módulo, modulos-lateral-core.ts): uma linha cada, logo abaixo de
 * Módulos, na ordem das escolhas. Só onde a página Módulos aparece; a linha abre a página do módulo ou a ficha, e o ×
 * ao lado (um botão irmão, sempre à vista: no toque não há hover) a tira daqui sem remover o módulo.
 */
function pintarModulosNaLateral(lista: ModuloNaLateral[]): void {
  for (const b of document.querySelectorAll(".modulo-lateral-item:not(.pagina-lateral)")) b.remove();
  const base = $<HTMLButtonElement>("modulos-line");
  if (base.hidden || modulosPage === null) return;
  const pg = modulosPage;
  let depois: HTMLElement = base;
  for (const m of lista) {
    const item = el("div", "modulo-lateral-item");
    const b = el("button", "wa-line acervo-line modulo-lateral-line"); b.type = "button"; b.id = idDaLinha(m.id);
    b.title = `${m.rotulo}: abre a página do módulo (ou a ficha, se ele não tem página)`;
    b.append(el("span", "acervo-icon modulo-lateral-letra", (m.rotulo.trim()[0] ?? "?").toUpperCase()), el("span", "grow", m.rotulo));
    b.addEventListener("click", () => { void pg.abrirDaLateral(m.id); });
    const x = el("button", "modulo-lateral-x", "×"); x.type = "button";
    x.title = 'Tirar da lateral. O módulo continua instalado; para voltar, marque "Mostrar na lateral" na ficha dele';
    x.setAttribute("aria-label", `Tirar ${m.rotulo} da lateral`);
    x.addEventListener("click", () => { pg.tirarDaLateral(m.id); base.focus({ preventScroll: true }); });
    item.append(b, x);
    depois.after(item); depois = item;
  }
  pintarLinhaAtiva(); // as linhas são novas: o "você está aqui" volta para a da página na frente
}
ligarNavegador();
ligarTerminal();
// Controle local pedindo a tela dividida: a página vai para a direita, como arrastar a aba.
window.meuBot.on("ui:split", (msg) => {
  if (msg.alvo === "juntar") {
    const page = msg.id !== undefined ? [...terminals.values()].find((x) => x.id === msg.id)?.page : msg.pagina === "navegador" ? navPage : msg.pagina === "tutoriais" ? tutoriaisPage : msg.pagina === "acervo" ? acervoPage : undefined;
    if (page === null || (page === undefined && (msg.id !== undefined || msg.pagina !== undefined))) return;
    splitOff(false, page); return;
  }
  if (msg.alvo === "terminal") { const t = [...terminals.values()].find((x) => x.id === msg.id); if (t !== undefined) splitOn(t.page); return; }
  if (msg.alvo === "vazia") { splitColunaVazia(); return; }
  if (msg.alvo === "navegador") { void openNavTab(undefined, false).then(() => { if (navPage !== null) splitOn(navPage); }); return; }
  const page = msg.alvo === "tutoriais" ? tutoriaisPage : acervoPage;
  openPage(page, false); splitOn(page);
});
// Controle remoto (MCP), `pagina_abrir`: a mesma escolha da aba fixada ao abrir a janela.
window.meuBot.on("ui:abrir-pagina", ({ pagina }) => {
  if (pagina === "tutoriais") openPage(tutoriaisPage);
  else if (pagina === "acervo") openPage(acervoPage);
  else if (pagina === "inspector") inspectorPage?.open();
  else if (pagina === "extensao") extensaoPage?.open();
  else if (pagina === "modulos") modulosPage?.open();
  else if (pagina === "conta-google") contaGooglePage?.open();
  else if (pagina === "gmail") gmailPage?.open();
  else if (pagina === "computador") computadorPage?.open();
  else if (pagina === "navegador") void openNavTab();
});
// Clique foca o último terminal; Option+clique (ou o "+" na aba) abre mais um.
$<HTMLButtonElement>("terminal-line").addEventListener("click", (ev) => { void openTerminalTab(ev.altKey ? "new" : "focus"); });
ligarAtividade();
/** A máquina desta janela é este próprio Mac (colima): sem internet o túnel segue, só o Claude não responde. */
let hostLocalAddr = false;
ligarRede();
// Recado do meu-bot para esta conta: faixa sob a barra da janela até a pessoa dispensar.
ligarRecados(document.getElementById("recado-bar") as HTMLElement, window.meuBot, (cb) => { window.meuBot.on("recados:mudou", cb); });
ligarFaixaDepuracao();
ligarTelaDepuracao();
ligarInstagramavel();
ligarCursorAgente();
ligarAtualizacao();
ligarAlvoWebview(webviewDoNavegador);
ligarBusca();
ligarConfiguracoes();
ligarConta();
// Todo body dos tutoriais precisa de alguém que o desenhe (cada módulo registra os seus no `ligar…()` dele).
{ const faltam = conferirPassos(TUTORIAIS); if (faltam.length > 0) console.error("passos de tutorial sem tela:", faltam.join(", ")); }
{ const faltam = conferirFontes(); if (faltam.length > 0) console.error("fontes do guia sem registro:", faltam.join(", ")); }

void (async () => {
  // A lateral nasce como a pessoa a deixou: a lista inteira ou, por padrão, o trilho de ícones (o admin, que só se
  // revela quando o main responde, volta à lista de antes logo abaixo: oculta por padrão, `sidebarShown`).
  lerLateral();
  pintarLateral();
  // A barra de título compensa os semáforos pelo fator de zoom: lê o atual já na primeira pintura (o main confirma em seguida).
  try { document.documentElement.style.setProperty("--zoom-factor", String(window.meuBot.zoomFactorNow())); } catch { /* fica em 1 */ }
  applyNarrow();
  // Barra recolhida por padrão (como a lista): só fica aberta se a pessoa a mostrou da última vez.
  try { setTopbarHidden(localStorage.getItem("topbarShown") !== "1"); } catch { setTopbarHidden(true); }
  try { setComposerHidden(localStorage.getItem("composerShown") === "0"); } catch { setComposerHidden(false); }
  const info = await window.meuBot.getWindowInfo();
  if (info === null) throw new Error("janela sem máquina registrada");
  windowHost = info.host;
  caps = info.caps;
  semPaginasDaFicha = caps.semPaginas;
  // Páginas de adicional (só no meu-bot): antes de a licença chegar, a janela abre com o que a última leitura lembrou.
  paginasDaLicenca();
  pintarLinhasDaLicenca();
  // App de página única: o CSS tira a lateral, as abas de conversa, o compositor e a paleta (style.css, body.pagina-unica).
  document.body.classList.toggle("pagina-unica", caps.paginaUnica !== null);
  // Máquina do produto: o terminal é só do super admin (terminal.ts, body.sem-terminal); a conta, ao chegar, repinta.
  pintarTravaDoTerminal();
  // Lateral nova (19 dez 2026): vale no meu-bot e nos derivados. O admin e o app de página única ficam com a de antes:
  // o HTML nasce com a classe (para a janela não trocar de desenho no meio da abertura) e aqui ela sai para eles, com o
  // grupo de páginas de volta à preferência de antes.
  if (caps.supportAdmin || caps.paginaUnica !== null) {
    document.body.classList.remove("lateral-nova"); setAtalhosAbertos(atalhosLembrado(), { lembrar: false });
    // Sem a lateral nova não há trilho nem gaveta: a lista aparece ou some pela preferência de antes (oculta por
    // padrão) e, na janela que nasceu estreita, volta a ser a tela inteira (sem véu, nada inerte).
    let mostrada = false;
    try { mostrada = localStorage.getItem(CHAVE_LATERAL.antiga) === "1"; } catch { /* oculta */ }
    sidebarEl.classList.remove(CLASSE_TRILHO);
    if (duoFechado()) { sidebarAutoHidden = mostrada; mostrarListaNoDuo(!sidebarEl.hidden || nadaNaFrente()); } else { sidebarEl.hidden = !mostrada; pintarBotoesDaLista(); }
  }
  // App de máquina fixa: não há outra máquina para escolher, então o cartão é só o nome (um rótulo, não um botão).
  if (caps.maquinaFixa !== null) {
    const bt = document.getElementById("lateral-maquina");
    if (bt !== null) { const rotulo = document.createElement("div"); rotulo.id = bt.id; rotulo.className = `${bt.className} fixa`; rotulo.append(...bt.childNodes); bt.replaceWith(rotulo); }
  }
  // Páginas que a ficha tirou do app (caps.semPaginas): a linha de cada uma some da lateral de vez (style.css), sem
  // depender do `hidden`, que a licença e a máquina ligam e desligam; abrir, quem recusa é o paginas.ts (paginaAbre).
  for (const linha of linhasEscondidas(caps.semPaginas)) document.getElementById(linha)?.setAttribute("data-sem-pagina", "");
  // O grupo de estado da lateral diz só o que o app tem: no app da ponte local ele é do Claude Code, não do "agente".
  { const g = grupoAgente({ whatsapp: temWhatsapp(caps.semPaginas), modoGratis: temModoGratis(caps.semPaginas), ponte: caps.ponteLocalPedida }); const titulo = document.getElementById("agente-titulo"); if (titulo !== null) titulo.textContent = g.titulo; document.getElementById("agente-resumo")?.setAttribute("title", g.dica); pintarAgente(); }
  pintarDicaDoReset();
  // Portão do add-on (app de produto pago com máquina fixa): a janela nasce fechada até a licença dizer que o add-on
  // está liberado na máquina; o app sem portão nunca mostra nada.
  portaoAddon = ligarPortaoAddon({ caps, host: () => windowHost, license: () => license, licenseKnown: () => navLicenseAsked, conta: contaAtual, api: window.meuBot, reler: () => relerLicencaDaJanela() });
  portaoAddon.repintar();
  $<HTMLElement>("mcp-group").hidden = !caps.controleRemoto;
  // O adicional Controle externo (MCP): a seção e o cartão em Módulos acompanham o estado dele pela conta.
  if (caps.controleRemoto) ligarControleExterno();
  // O tema personalizado (módulo Tema pelo chat): a opção e o cartão em Aparência e o cartão em Módulos acompanham o estado.
  if (temTema(caps)) ligarTema();
  // Fora do macOS: a barra não guarda a folga dos semáforos, e os atalhos escritos na tela dizem Ctrl em vez de ⌘.
  document.body.classList.toggle("sem-semaforo", !caps.semaforoNaBarra);
  document.body.classList.toggle("botoes-na-barra", caps.botoesNaBarra);
  if (caps.botoesNaBarra) ligarBotoesNaBarra();
  // Os textos fixos da página foram escritos para o macOS: aqui passam a dizer a tecla e o computador desta janela.
  usarTeclaCmd(caps.teclaCmd);
  textosDaPagina();
  if (caps.supportAdmin) sidebarArchived.parentElement?.setAttribute("title", "Mostrar também as conversas arquivadas e, no WhatsApp, as que a pessoa excluiu (nada foi apagado)");
  appVersion = info.version;
  for (const id of ["app-version", "mini-version"]) { const v = $<HTMLElement>(id); v.textContent = `v${info.version}`; v.title = `${caps.nome} ${info.version}`; }
  appBuild = info.build;
  // Estado da atualização só agora, com caps e versão em mãos (um estado que chegou antes ficou guardado em lastUpdate).
  void window.meuBot.updateState().then(paintUpdateState).catch(() => { if (lastUpdate !== null) paintUpdateState(lastUpdate); });
  // Faixa OFFLINE nos dois apps: estado atual da internet e se a máquina desta janela é este próprio Mac.
  void window.meuBot.netCheck().then(setNet).catch(() => { /* a próxima sondagem avisa */ });
  void window.meuBot.hostLocalAddr().then((v) => { hostLocalAddr = v; paintNet(); }).catch(() => { /* fica como remota */ });
  if (caps.supportAdmin) {
    // meu-bot-admin: espelho da máquina da pessoa (saúde, WhatsApp, registros) + ações de suporte. Sem compositor,
    // sem conversas com o agente, sem logins nem pareamento (o main nem registra esses canais no admin).
    document.body.classList.add("admin-mode");
    document.title = `${info.person ?? windowHost} · suporte`;
    windowPersonName = info.person;
    // A mesma cor que a pessoa vê na janela dela: pela máquina como ela a chama; sem isso, pelo alias de suporte.
    document.documentElement.style.setProperty("--host-accent", hostAccent(info.machine ?? windowHost));
    applySettings(await window.meuBot.getSettings());
    // O WhatsApp só entra se a pessoa compartilha: a saúde diz, e aí começa o ciclo normal de consulta.
    const suportePage = mountSuportePage({
      addons: () => caps.addons,
      who: { host: windowHost, person: info.person, machine: info.machine }, panelsEl, definePage, openPage, armConfirm, fmtPhone, api: window.meuBot, cache: { read: cacheRead, write: cacheWrite },
      onPlan: (l) => setPlanBadge(proEmVigor(l)),
      onWhatsapp: (st) => {
        if (st === null) { if (waTimer !== null) { clearTimeout(waTimer); waTimer = null; } waStatus = null; }
        else { waStatus = comPareamento(st); if (waTimer === null) void refreshWhatsapp(); }
        paintWhatsapp(); renderSidebar();
      },
    });
    suportePage.open();
    // A aba Suporte pode ser fechada no ×: a lateral a reabre. Produtos (MVPs) ficam no seletor.
    $<HTMLButtonElement>("suporte-line").addEventListener("click", () => suportePage.open());
    // Auditoria (só o super admin): aba própria logo abaixo de Suporte, com o registro desta máquina.
    const auditoriaLine = $<HTMLButtonElement>("auditoria-line");
    const auditoriaPage = mountAuditoriaPage({ who: info.person ?? windowHost, panelsEl, definePage, openPage, armConfirm, api: window.meuBot });
    auditoriaLine.addEventListener("click", () => auditoriaPage.open());
    // Usuários: só quando o admin entra como root nesta máquina (o main confirma com `id -u`).
    const usuariosLine = $<HTMLButtonElement>("usuarios-line");
    const usuariosPage = mountUsuariosPage({ who: info.person ?? windowHost, panelsEl, definePage, openPage, api: window.meuBot });
    usuariosLine.addEventListener("click", () => usuariosPage.open());
    // Como root, a aba Usuários já abre junto com a Suporte; fixada (📌), fica na frente.
    // Claude Code Global: abaixo de Usuários, também só como root (a mesma conferência).
    const claudeGlobalLine = $<HTMLButtonElement>("claude-global-line");
    const claudeGlobalPage = mountClaudeGlobalPage({ who: info.person ?? windowHost, panelsEl, definePage, openPage, api: window.meuBot });
    claudeGlobalLine.addEventListener("click", () => claudeGlobalPage.open());
    // Link Público Global: abaixo do Claude Code Global, também só como root.
    const linkPublicoLine = $<HTMLButtonElement>("link-publico-line");
    const linkPublicoPage = mountLinkPublicoPage({ who: info.person ?? windowHost, panelsEl, definePage, openPage, api: window.meuBot });
    linkPublicoLine.addEventListener("click", () => linkPublicoPage.open());
    // Preparar máquina: o checklist do root, acima de Usuários (os passos humanos abrem as duas abas de cima).
    const prepararLine = $<HTMLButtonElement>("preparar-line");
    const prepararPage = mountPrepararPage({ who: info.person ?? windowHost, panelsEl, definePage, openPage, api: window.meuBot, abrirPagina: (id) => { if (id === "claude-global") claudeGlobalPage.open(); else linkPublicoPage.open(); } });
    prepararLine.addEventListener("click", () => prepararPage.open());
    const paginaAntes = pageActive;
    void window.meuBot.adminUsuariosVisivel().then((v) => {
      usuariosLine.hidden = !v;
      claudeGlobalLine.hidden = !v;
      linkPublicoLine.hidden = !v;
      prepararLine.hidden = !v;
      if (!v) return;
      usuariosAdmin = usuariosPage;
      // A resposta leva de 2 a 20 s: quem já clicou em outra aba nesse meio tempo não é puxado de volta.
      if (pageActive !== paginaAntes) return;
      usuariosPage.open();
      if (abaFixaAtual() !== "usuarios") suportePage.open();
    }).catch(() => { /* sem resposta: sem a linha */ });
    // Terminal na máquina da pessoa: só no admin (no meu-bot da pessoa a linha fica oculta).
    $<HTMLButtonElement>("terminal-line").hidden = false;
    void window.meuBot.adminAuditoriaVisivel().then((v) => { auditoriaLine.hidden = !v; }).catch(() => { /* sem resposta: sem a linha */ });
    adminBotMirror = mountBotMirror({ panelsEl, definePage, openPage, closePage, activePage: () => pageActive, api: window.meuBot, onListChanged: () => renderSidebar(), machine: () => hostLabel(windowHost), copyReference, cache: { read: cacheRead, write: cacheWrite, drop: cacheDrop } });
    renderSidebar();
    tabsReady = true;
    return;
  }
  document.title = `${caps.titulo} · ${hostLabel(windowHost)}`;
  paintTopbarHost();
  document.documentElement.style.setProperty("--host-accent", hostAccent(windowHost));
  // Estado do WhatsApp da última vez: o modo WhatsApp e a lista em cache aparecem antes do SSH responder.
  if (temWhatsapp(caps.semPaginas)) { const c = cacheRead<WhatsappStatus>("waStatus", true); if (c !== null && waStatus === null && typeof c.value.connected === "boolean" && c.value.capacidades !== undefined) { waStatus = c.value; paintListMode(); } }
  if (info.models.length > 0) hostModels.set(windowHost, info.models);
  applySettings(await window.meuBot.getSettings());
  const contaGoogle = mountContaGoogle({ panelsEl, definePage, openPage, openGmail: () => gmailPage?.open(), armConfirm, api: window.meuBot, host: () => windowHost, license: () => license, licenseKnown: () => navLicenseAsked, planoExigido: caps.planoExigido, produto: caps.produto });
  $<HTMLButtonElement>("conta-google-line").addEventListener("click", () => contaGoogle.open());
  contaGooglePage = contaGoogle;
  const gmail = mountGmail({ panelsEl, definePage, openPage, openContaGoogle: () => contaGoogle.open(), aoUsar: gmailGuiaFato, agente: caps.agenteNavegador, api: window.meuBot, host: () => windowHost, license: () => license, licenseKnown: () => navLicenseAsked, planoExigido: caps.planoExigido, produto: caps.produto });
  gmailPage = gmail;
  $<HTMLButtonElement>("gmail-line").addEventListener("click", () => gmail.open());
  // Computador: por capacidade (caps.telaComputador); sem ela a linha fica escondida (licenca.ts) e a página nem é montada.
  const computador = caps.telaComputador ? mountComputador({ panelsEl, definePage, openPage, api: window.meuBot, host: () => windowHost, local: () => windowHost === "local", license: () => license, licenseKnown: () => navLicenseAsked, planoExigido: caps.planoExigido, produto: caps.produto }) : null;
  computadorPage = computador;
  $<HTMLButtonElement>("computador-line").addEventListener("click", () => computador?.open());
  paintEtiquetasPro();
  // Módulos de produto: o fixo do app (caps.modulos, como no meu-bot-video-staging) e os add-ons com módulos na licença
  // da máquina; e, nas máquinas por SSH, o CRM que já vem no meu-bot. A página é montada no app que pode ter módulos ou
  // instalar numa máquina; o botão segue a licença e a máquina da janela (paintModulosLine).
  if (caps.modulos !== null || caps.addons.some((a) => a.modulos) || caps.install) {
    // App de página única ou de máquina fixa, com produto fixo: a página só tem os módulos dele (sem o CRM nem outros add-ons).
    const soDoProduto = produtoSoDoApp(caps);
    modulosPage = mountModulosPage({
      panelsEl, definePage, openPage, armConfirm, api: window.meuBot, host: () => windowHost, maquina: () => hostLabel(windowHost), goToChat: goToChatFromGuide, soDoProduto,
      maquinaCompartilhada: caps.maquinaFixa !== null, gratuitos: soComAdicional(caps),
      temProdutos: () => modulosAqui().temProdutos,
      aoMudarLateral: (lista) => pintarModulosNaLateral(lista),
      paginasNaLateral: {
        lista: () => { const fora = foraDaLateral(); return caps.supportAdmin ? [] : PAGINAS_TIRAVEIS.filter((p) => linhaDePaginaPresente(p.linha)).map((p) => ({ ...p, mostrar: !fora.includes(p.id) })); },
        mudar: mudarPaginaNaLateral,
      },
      aoMudarTelaVazia: () => { pintarVazias(); syncRest(); modulosPage?.repintarLista(); paintGuide(); },
      // O Inspector é um módulo do app (bloco Adicionais, ao lado do Controle externo, de que ele depende): ligar põe a linha dele em Páginas.
      inspector: !ofereceInspector(caps) ? null : { escolha: escolhaDoInspector, mudar: mudarInspector, abrir: () => inspectorPage?.open() },
      // O jogo da tela sem abas é um módulo de "Módulos gratuitos" (ou do "Já incluído", num derivado); "Como funciona" abre o tutorial dele, se este app o mostra.
      cobrinha: caps.paginaUnica !== null ? null : {
        ligada: () => settings?.cobrinha === true,
        mudar: mudarCobrinha,
        tutorial: ((): (() => void) | null => { const t = tutoriaisDoApp(caps.tutoriais).find((x) => x.id === COBRINHA.tutorial); return t === undefined ? null : () => openGuide(t); })(),
      },
      // Adicional "Anexos na conversa" (bloco Adicionais): o estado é o do clipe (conversa/anexos.ts), em todo app com conversa.
      anexos: !caps.chat ? null : { estado: estadoDosAnexos, assinar: assinarAnexos, conferir: conferirAnexos, mudar: mudarAnexos },
      // Adicional "Fila de mensagens" (bloco Adicionais), no mesmo molde: o estado é o da caixa de escrever (conversa/fila.ts).
      fila: !caps.chat ? null : { estado: estadoDaFila, assinar: assinarFila, conferir: conferirFila, mudar: mudarFila },
      // Adicional "Status line" (bloco Adicionais), no mesmo molde, sem ligar e desligar: o estado é o da linha de uso (conversa/statusline.ts).
      // "Escolher o que aparece" abre o guia statusline, que segue fora da lista (oculto), como o "Configurar" do CRM.
      statusline: !caps.chat ? null : {
        estado: estadoDaStatusline, assinar: assinarStatusline, conferir: conferirStatusline, mudar: mudarStatusline,
        configurar: !caps.install ? null : () => { const t = TUTORIAIS.find((x) => x.id === "statusline"); if (t !== undefined) openGuide(t); },
      },
      // Adicional "Mais contas do Claude" (bloco Adicionais): "Gerenciar contas" abre a lista, no tutorial 2, mesmo fora
      // da lista de Tutoriais. No app de máquina fixa (o Compartilhado) não existe: lá a conta da pessoa vai para o rodízio.
      acessoWeb: !temAcessoWeb(caps) ? null : { estado: estadoDoAcessoWeb, assinar: assinarAcessoWeb, conferir: conferirAcessoWeb, mudar: mudarAcessoWeb, detalhes: detalhesDoAcessoWeb },
      // Adicional "Esforço do Claude" (bloco Adicionais): sem ele, o medidor não aparece na conversa (nem o cartão, antes da venda).
      esforco: !caps.chat ? null : { estado: estadoDoEsforco, assinar: assinarEsforco, conferir: conferirEsforco, mudar: mudarEsforco },
      // Adicional "Tema pelo chat" (bloco Adicionais), que é também um módulo com repositório próprio: o cartão o instala e
      // liga nesta máquina, e "Personalizar" abre os campos dele em Configurações › Aparência.
      tema: !temTema(caps) ? null : { estado: estadoDoTema, assinar: assinarTema, conferir: conferirTema, mudar: mudarTema, configurar: () => abrirConfiguracoesEm("aparencia") },
      // Adicional "Sugestões" (bloco Adicionais): o agente pergunta com opções para clicar; o cartão vende e leva ao módulo que
      // liga o recurso na máquina. No app de máquina fixa (o Compartilhado) não existe: lá o turno não pede o cartão.
      sugestoes: !caps.chat || caps.maquinaFixa !== null ? null : { estado: estadoDasSugestoes, assinar: assinarSugestoes, conferir: conferirSugestoes, mudar: mudarSugestoes },
      maisContas: !caps.chat || caps.maquinaFixa !== null ? null : {
        estado: estadoDasMaisContas, assinar: assinarMaisContas, conferir: conferirMaisContas, mudar: mudarMaisContas,
        configurar: () => { const t = TUTORIAIS.find((x) => x.id === "contas-claude"); if (t !== undefined) openGuide(t); },
      },
      // Adicional "Controle externo (MCP)" (bloco Adicionais), no molde da Status line: ligar e escolher o que o cliente vê
      // ficam na seção de Configurações, que o "Escolher o que ele vê" abre.
      controleExterno: !caps.controleRemoto ? null : {
        estado: estadoDoControleExterno, assinar: assinarControleExterno, conferir: conferirControleExterno, mudar: mudarControleExterno,
        configurar: () => abrirConfiguracoesEm("mcp"),
      },
      // Cartão do CRM ("Já incluído"): o estado e a instalação são os do guia do CRM (crm-guia.ts), um caminho só.
      // "Configurar" abre o guia direto (o tutorial segue fora da lista): o do Gmail no CRM próprio, o do Streak no outro.
      crm: !caps.install || soDoProduto !== null ? null : {
        estado: () => ({ remoto: ehRemoto(), acesso: navLicenseAsked ? crmAccess(license, windowHost, caps.planoExigido, caps.produto) : null, produto: caps.produto, info: crmState, local: crmLocalState, ...crmSituacao() }),
        atualizar: async () => { await refreshLicense(); await refreshCrm(); },
        instalar: instalarCrm,
        abrirNoGmail: () => { void openNavTab("https://mail.google.com/"); },
        configurar: () => { const id = crmProprio() && motorCrm() === "proprio" ? "crm-gmail" : "crm-whatsapp"; const t = TUTORIAIS.find((x) => x.id === id); if (t !== undefined) openGuide(t); },
      },
    });
    aoMudarCrm(() => modulosPage?.repintarLista());
    aoMudarAnexos(() => modulosPage?.repintarLista());
    aoMudarFila(() => modulosPage?.repintarLista());
    aoMudarStatusline(() => modulosPage?.repintarLista());
    aoMudarAcessoWeb(() => modulosPage?.repintarLista());
    aoMudarMaisContas(() => modulosPage?.repintarLista());
    aoMudarEsforco(() => modulosPage?.repintarLista());
    aoMudarSugestoes(() => modulosPage?.repintarLista());
    aoMudarControleExterno(() => modulosPage?.repintarLista());
    aoMudarTema(() => { modulosPage?.repintarLista(); rethemeTerminals(); });
    aoAbrirModulos(() => modulosPage?.open());
    $<HTMLButtonElement>("modulos-line").addEventListener("click", () => modulosPage?.open());
    // A página de um módulo pediu para levar um texto ao chat: só preenche; quem envia é a pessoa.
    // Planilha: só um cartão de confirmação acima da página do módulo (nada é lido sem a pessoa clicar).
    window.meuBot.on("modulos:acao", (a) => {
      if (a.acao === "chat") void preencherChat(a.texto, `Sugerido pela página ${a.rotulo}: revise e envie quando quiser.`);
      else if (a.acao === "planilha") modulosPage?.pedirPlanilha(a);
      // Áudio: a caixa toca o mp3 aqui no app; o "Aprovado" dela leva o pedido ao chat, como a ação de cima.
      // A página fica sabendo do clique (só dele) para mostrar na hora que o pedido foi ao chat.
      else if (a.acao === "audio") abrirAudioDoModulo(a, (texto) => { void preencherChat(texto, `Sugerido pela página ${a.rotulo}: revise e envie quando quiser.`); modulosPage?.responderPagina(a.id, a.ref); });
      // Aviso: o pedido da página não deu em nada (a pasta não abriu); o texto é do app, não da página.
      else if (a.acao === "aviso") showTextToast(a.titulo, a.texto);
      // Aba: outra tela da mesma página, numa aba nova do app (o detalhe de uma etapa), com o ID dela.
      else if (a.acao === "aba") {
        // a aba que não abre vira aviso na janela do app (a página do módulo não recebe resposta)
        const r = modulosPage?.abrirAba(a);
        if (r === "limite") showTextToast("Abas demais", `Feche uma das abas de ${a.rotulo} para abrir outra.`);
        else if (r === "sem-pagina") showTextToast("A aba não abriu", `Abra a página de ${a.rotulo} de novo, em Módulos, e tente outra vez.`);
      }
    });
    paintModulosLine();
  }
  // Inspector: módulo do app. Com ele desligado (o padrão) a linha fica escondida e a página nem é montada.
  // A conta ganhar ou perder o Controle externo (de que ele depende) muda a resposta: a linha acompanha.
  sincronizarInspector();
  aoMudarControleExterno(sincronizarInspector);
  void window.meuBot.getAccountStatus().then((s) => { account = s; syncModelos(); paintContext(active()); checkSessionThreshold(); checkEspacoThreshold(); paintEspaco(s?.cota); paintGuide(); });
  void refreshStatusLine();
  void refreshWhatsapp();
  // O Navegador estava aberto quando o app fechou: volta sozinho, em segundo plano, com as abas de antes.
  if (caps.chat && windowHost !== "" && navEstavaAberto()) void openNavTab(undefined, false);
  void refreshSupportState();
  void refreshObjective();
  if (caps.install) void refreshSkillsImportadas();
  void refreshClaudeLine();
  void conferirBackend();
  void refreshOllamaLine();
  iniciarPonteLocal();
  iniciarSuporteRemoto();
  // O que a lista de Tutoriais e o selo precisam saber vem todo na abertura, em paralelo: guarda, licença (Pro),
  // Navegador e CRM antes só eram consultados ao abrir o guia, e até lá os cartões ficavam "pendentes" por engano.
  void refreshGuarda();
  void refreshContas();
  void refreshLinkPublico();
  void refreshGmailGuia();
  /** A licença da janela pode ter mudado: relê e repinta toda tela que mostra bloqueio de plano. */
  const relerLicenca = async (): Promise<void> => { await refreshLicense(); portaoAddon?.repintar(); paintGuide(); contaGoogle.repintar(); gmail.repintar(); computador?.repintar(); navReavaliar(); };
  relerLicencaDaJanela = relerLicenca;
  void relerLicenca();
  // O aviso de plano sabe quem é a conta e a máquina: é ele que oferece "Usar o meu Pro nesta máquina".
  ligarAvisoPlano({ conta: contaAtual, remoto: ehRemoto, origem: () => license?.origem, aoLiberar: relerLicenca });
  // A licença da conta nesta máquina foi renovada ou tirada por baixo (main), ou a conta mudou: em Este Mac o plano
  // da janela É o da conta, então entrar, sair ou pagar muda o que abre; numa máquina, muda o que o aviso oferece.
  window.meuBot.on("license:changed", () => { void relerLicenca(); });
  let planoDaConta = JSON.stringify(contaAtual()?.conta?.licenca ?? null);
  aoMudarConta(() => { portaoAddon?.repintar(); paginasDaLicenca(); const agora = JSON.stringify(contaAtual()?.conta?.licenca ?? null); if (agora === planoDaConta) return; planoDaConta = agora; void relerLicenca(); });
  void refreshNavInst();
  void refreshCrm();
  const intro = playIntro(); // cobre a janela enquanto as abas voltam; some sozinha
  await restoreTabs();
  aplicarApagadas();
  window.addEventListener("focus", aplicarApagadas);
  renderSidebar();
  tabsReady = true;
  // Recursos do app (docs/guia/recursos.md): só os apps da pessoa têm os canais (`caps.chat`, a mesma conta do
  // handleClient; no admin eles recusam). Cada recurso monta quando está ligado em Configurações › Recursos, sem
  // segurar a abertura (o que ele põe na tela chega depois, como o resto do Navegador).
  if (caps.chat) {
    ligarRecursos({
      api: window.meuBot,
      navegador: navegadorDoRecurso,
      tirarDaBarra: tirarRecursoDaBarra,
      ligarEstilo: (id) => {
        const link = document.createElement("link");
        link.rel = "stylesheet"; link.href = `recursos-codigo/${id}/estilo.css`; link.dataset["recurso"] = id;
        document.head.append(link);
        return () => { link.remove(); };
      },
      aoMudar: (infos) => { pintarRecursos($<HTMLElement>("recursos-app-group"), $<HTMLElement>("recursos-app-lista"), infos, window.meuBot); },
      registrar: (linha) => { console.error(linha); },
    });
  }
  // Página própria de um app derivado: o código veio no pacote (dist/renderer/derivado/pagina.js). Montada aqui, antes
  // da aba fixada e da tela dividida, que podem pedi-la; se não carregar, o botão segue escondido e o app abre igual.
  if (caps.extensao !== null) {
    extensaoPage = await montarExtensao({ panelsEl, definePage, openPage, api: window.meuBot, registrar: (linha) => { console.error(linha); } });
    if (extensaoPage !== null) {
      const linha = $<HTMLButtonElement>("extensao-line");
      $<HTMLElement>("extensao-rotulo").textContent = caps.extensao.rotulo;
      linha.title = caps.extensao.dica ?? caps.extensao.rotulo;
      // O glifo da ficha entra como texto no botão e como cadeia de CSS na aba (style.css, `.tab-extensao`), nunca como
      // HTML. A ficha já recusa aspas e barra invertida, então o JSON.stringify devolve uma cadeia de CSS válida.
      if (caps.extensao.icone !== null) {
        $<HTMLElement>("extensao-icone").textContent = caps.extensao.icone;
        document.documentElement.style.setProperty("--extensao-icone", JSON.stringify(`${caps.extensao.icone} `));
      }
      linha.hidden = false;
      linha.addEventListener("click", () => extensaoPage?.open());
    }
  }
  // A aba fixada (📌) fica na frente depois de restaurar as conversas: Tutoriais por padrão (quem chega leigo começa
  // pelo passo a passo), a página que a ficha põe na frente num derivado; desafixar volta a abrir na conversa.
  const fixa = abaFixaAtual();
  if (fixa === "tutoriais") openPage(tutoriaisPage);
  else if (fixa === "acervo") openPage(acervoPage);
  else if (fixa === "inspector") { const p = paginaDoInspector(); if (p !== null) p.open(); else inspectorFixadoEsperando = true; }
  else if (fixa === "extensao") extensaoPage?.open();
  else if (fixa === "modulos") modulosPage?.open();
  else if (fixa === "conta-google") contaGoogle.open();
  else if (fixa === "gmail") gmail.open();
  else if (fixa === "computador") computador?.open();
  else if (fixa === "navegador") void openNavTab();
  aberturaPronta = true;
  // Abriu sem conversa na frente (uma página fixada, ou nenhuma aba): o main fica sabendo que a pessoa não acompanha
  // nenhuma, e as conversas que trabalham sozinhas não tomam a tela dela pelo Navegador.
  if (caps.paginaUnica === null && conversaAcompanhada === undefined) acompanhar(null);
  // A janela acabou de abrir: agora se sabe se ela tem a página Módulos (a tela sem abas e o tutorial 22 dependem disso).
  if (fixa !== "navegador") syncRest();
  paintGuide();
  paintContext(active());
  void restoreSplit();
  for (const q of pendingQuick.splice(0)) void handleQuickSubmit(q.correlationId, q.text);
  for (const id of pendingFocus.splice(0)) void openFromIndex(id);
  await intro;
})();
