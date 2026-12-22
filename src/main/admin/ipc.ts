/**
 * Variante: admin. Handlers IPC do meu-bot-admin: a página "Suporte" da máquina de uma pessoa (saúde,
 * registros, ações). Só valem numa janela de pessoa do suporte (alias `suporte-…`); no meu-bot normal o
 * registro vira recusa (ipc/registry.ts).
 */
import { aplicarPreparar, estadoPreparar } from "./preparar-admin";
import { elasticaMarcar, elasticaModo, medidorDaMaquina } from "./medidor-admin";
import { Menu } from "electron";
import type { BotMenuAction } from "../../shared/ipc";
import { isSupportAlias } from "../suporte/support-code";
import type { LicensePatch } from "../../shared/ipc";
import { caps } from "../app/variant";
import { iniciarVarreduraSuporte } from "./support-admin";
import { adminAction, adminBotChats, adminBotDelete, adminBotThread, adminSuporteEnviar, adminSuporteMensagens, adminHealth, adminLogs, approveDevice, atribuirMaquina, removeDevice, setLicense, zerarAberturas } from "./support-admin";
import { hostFromEvent, windowFromEvent } from "../ipc/context";
import { handleAdmin } from "../ipc/registry";
import { listProdutos } from "./produtos";
import { auditoriaDaJanela, auditoriaExportarDaJanela, auditoriaLimparDaJanela, auditoriaVisivel } from "./auditoria-admin";
import { contaEditarClaudeGlobal, contaNovaClaudeGlobal, contaRemoverClaudeGlobal, contaUsarAgoraClaudeGlobal, entrarClaudeGlobal, estadoClaudeGlobal, instalarClaudeGlobal, interruptoresClaudeGlobal, tiraContasClaudeGlobal, limiaresClaudeGlobal, usuarioClaudeGlobal } from "./claude-global-admin";
import { entrarLinkPublico, estadoLinkPublico, instalarLinkPublico, publicarLinkPublico, removerLinkPublico, tunelLinkPublico, usuarioLinkPublico } from "./link-publico-admin";
import { acessosDaMaquina, autorizarAdmin, codigoDeAcesso, reconhecerAdmin, removerChave, revogarAdmin } from "./acessos-admin";
import { aplicarGovernanca, prepararUsuarioDeNovo, manterLigado, nosSeletores, sincronizarSeletores, definirApelido, ligarSwap, instalarHermesGlobal, instalarOpenclawGlobal, definirRecursos, apagarItemDoUsuario, apagarUsuario, criarUsuario, definirLimite, maioresDoUsuario, usuariosDaMaquina, usuariosVisivel, atualizarBackends, definirAlvoDoUsuario } from "./usuarios-admin";
import { conferirRestauracao, criarBackup, listarBackups, restaurarBackup, trocarWhatsapp } from "./backup-admin";

/** A máquina da pessoa do suporte que pediu; recusa qualquer outra janela. */
const adminHost = (event: Electron.IpcMainInvokeEvent): string => {
  const h = hostFromEvent(event);
  if (h === null || !isSupportAlias(h.host)) throw new Error("origem inválida");
  return h.host;
};

export function registerAdminIpc(): void {
  // Visão macro no console (/support-window): o admin com suporte varre todas as pessoas e manda o resumo de cada uma.
  if (caps().supportAdmin) iniciarVarreduraSuporte();
  // Produtos (MVPs de bots verticais): registro local do admin, em qualquer janela do meu-bot-admin.
  handleAdmin("admin:produtos-list", () => listProdutos());
  handleAdmin("admin:health", (event) => adminHealth(adminHost(event)));
  // Auditoria (só o super admin): o registro da máquina desta janela, na aba própria abaixo de Suporte.
  handleAdmin("admin:auditoria-visivel", () => auditoriaVisivel());
  handleAdmin("admin:auditoria", (event, payload: unknown) => auditoriaDaJanela(adminHost(event), (payload as { arquivadas?: unknown } | null)?.arquivadas === true));
  handleAdmin("admin:auditoria-limpar", (event) => auditoriaLimparDaJanela(adminHost(event)));
  handleAdmin("admin:auditoria-exportar", (event) => auditoriaExportarDaJanela(adminHost(event)));
  // Usuários (máquina em que o admin entra como root): listar e criar usuários comuns com a chave deste Mac.
  handleAdmin("admin:usuarios-visivel", (event) => usuariosVisivel(adminHost(event)));
  handleAdmin("admin:usuarios", (event) => usuariosDaMaquina(adminHost(event)));
  // Histórico de recursos e gargalo: só o super admin recebe (os outros, null).
  handleAdmin("admin:medidor", (event) => medidorDaMaquina(adminHost(event)));
  // Memória elástica: quem não é o super admin é recusado em medidor-admin.ts, antes de qualquer comando na máquina.
  handleAdmin("admin:elastica-marcar", (event, payload: unknown) => { const p = (payload ?? {}) as { nome?: unknown; ligada?: unknown; baseMb?: unknown; maxMb?: unknown }; return elasticaMarcar(adminHost(event), p.nome, p.ligada, p.baseMb, p.maxMb); });
  handleAdmin("admin:elastica-modo", (event, payload: unknown) => elasticaModo(adminHost(event), ((payload ?? {}) as { modo?: unknown }).modo));
  // O job de criar/preparar manda cada passo à janela que pediu (log ao vivo na aba Usuários).
  const progresso = (event: Electron.IpcMainInvokeEvent) => (line: string): void => { if (!event.sender.isDestroyed()) event.sender.send("admin:usuarios-progresso", { line }); };
  handleAdmin("admin:usuario-criar", (event, payload: unknown) => { const p = (payload ?? {}) as { nome?: unknown; pct?: unknown; motor?: unknown }; return criarUsuario(adminHost(event), p.nome, p.pct, progresso(event), p.motor); });
  handleAdmin("admin:usuario-limite", (event, payload: unknown) => { const p = (payload ?? {}) as { nome?: unknown; pct?: unknown }; return definirLimite(adminHost(event), p.nome, p.pct); });
  handleAdmin("admin:usuario-apagar", (event, payload: unknown) => apagarUsuario(adminHost(event), (payload as { nome?: unknown } | null)?.nome));
  // Usuário de login nos dois seletores (meu-bot pelo ~/.ssh/config e admin), sem preparar a conta: um ou todos os que faltam.
  handleAdmin("admin:usuario-seletores", (event, payload: unknown) => nosSeletores(adminHost(event), (payload as { nome?: unknown } | null)?.nome));
  handleAdmin("admin:usuarios-sincronizar", (event) => sincronizarSeletores(adminHost(event)));
  // Quem entra (as chaves de cada conta) e a autorização de admins por box: ler é de quem tem root; mudar, só do super admin.
  handleAdmin("admin:acessos", (event) => acessosDaMaquina(adminHost(event)));
  handleAdmin("admin:acesso-autorizar", (event, payload: unknown) => { const p = (payload ?? {}) as { conta?: unknown; nome?: unknown }; return autorizarAdmin(adminHost(event), p.conta, p.nome); });
  handleAdmin("admin:acesso-revogar", (event, payload: unknown) => { const p = (payload ?? {}) as { conta?: unknown; nome?: unknown }; return revogarAdmin(adminHost(event), p.conta, p.nome); });
  handleAdmin("admin:acesso-remover-chave", (event, payload: unknown) => { const p = (payload ?? {}) as { conta?: unknown; impressao?: unknown }; return removerChave(adminHost(event), p.conta, p.impressao); });
  handleAdmin("admin:acesso-reconhecer", (event, payload: unknown) => { const p = (payload ?? {}) as { conta?: unknown; impressao?: unknown; nome?: unknown }; return reconhecerAdmin(adminHost(event), p.conta, p.impressao, p.nome); });
  handleAdmin("admin:acesso-codigo", (event, payload: unknown) => codigoDeAcesso(adminHost(event), (payload as { conta?: unknown } | null)?.conta));
  handleAdmin("admin:usuario-apelido", (event, payload: unknown) => { const p = (payload ?? {}) as { nome?: unknown; apelido?: unknown }; return definirApelido(adminHost(event), p.nome, p.apelido); });
  handleAdmin("admin:claude-global", (event) => estadoClaudeGlobal(adminHost(event)));
  handleAdmin("admin:claude-global-instalar", (event) => instalarClaudeGlobal(adminHost(event)));
  handleAdmin("admin:claude-global-entrar", (event) => entrarClaudeGlobal(adminHost(event)));
  handleAdmin("admin:claude-global-conta-nova", (event) => contaNovaClaudeGlobal(adminHost(event)));
  handleAdmin("admin:claude-global-conta-remover", (event, payload: unknown) => contaRemoverClaudeGlobal(adminHost(event), (payload as { id?: unknown } | null)?.id));
  handleAdmin("admin:claude-global-conta-usar", (event, payload: unknown) => contaUsarAgoraClaudeGlobal(adminHost(event), (payload as { id?: unknown } | null)?.id));
  handleAdmin("admin:claude-global-conta-editar", (event, payload: unknown) => contaEditarClaudeGlobal(adminHost(event), payload));
  handleAdmin("admin:claude-global-limiares", (event, payload: unknown) => limiaresClaudeGlobal(adminHost(event), payload));
  handleAdmin("admin:claude-global-interruptores", (event, payload: unknown) => interruptoresClaudeGlobal(adminHost(event), payload));
  handleAdmin("admin:claude-global-tira-contas", (event, payload: unknown) => tiraContasClaudeGlobal(adminHost(event), (payload as { nome?: unknown } | null)?.nome, (payload as { ligado?: unknown } | null)?.ligado));
  handleAdmin("admin:claude-global-usuario", (event, payload: unknown) => usuarioClaudeGlobal(adminHost(event), (payload as { nome?: unknown } | null)?.nome, (payload as { ligado?: unknown } | null)?.ligado));
  // Link Público Global (abaixo do Claude Code Global, também só como root): nginx + Cloudflare Tunnel do root, um link por usuário.
  handleAdmin("admin:link-publico", (event) => estadoLinkPublico(adminHost(event)));
  handleAdmin("admin:link-publico-instalar", (event, payload: unknown) => instalarLinkPublico(adminHost(event), (payload as { dominio?: unknown } | null)?.dominio));
  handleAdmin("admin:link-publico-entrar", (event) => entrarLinkPublico(adminHost(event)));
  handleAdmin("admin:link-publico-tunel", (event) => tunelLinkPublico(adminHost(event)));
  handleAdmin("admin:link-publico-usuario", (event, payload: unknown) => usuarioLinkPublico(adminHost(event), (payload as { nome?: unknown } | null)?.nome, (payload as { ligado?: unknown } | null)?.ligado));
  // Publicar (arquivo deste Mac, escolhido no diálogo do main) e tirar do ar no link de um usuário, sempre como ele.
  handleAdmin("admin:link-publico-publicar", (event, payload: unknown) => publicarLinkPublico(adminHost(event), (payload as { nome?: unknown } | null)?.nome, windowFromEvent(event)));
  handleAdmin("admin:link-publico-remover", (event, payload: unknown) => removerLinkPublico(adminHost(event), (payload as { nome?: unknown } | null)?.nome, (payload as { item?: unknown } | null)?.item));
  handleAdmin("admin:usuario-preparar", (event, payload: unknown) => prepararUsuarioDeNovo(adminHost(event), (payload as { nome?: unknown } | null)?.nome, progresso(event)));
  handleAdmin("admin:usuario-ligado", (event, payload: unknown) => manterLigado(adminHost(event), (payload as { nome?: unknown } | null)?.nome));
  handleAdmin("admin:swap-ligar", (event) => ligarSwap(adminHost(event)));
  handleAdmin("admin:governanca", (event) => aplicarGovernanca(adminHost(event)));
  handleAdmin("admin:backends-atualizar", (event) => atualizarBackends(adminHost(event), progresso(event)));
  // Preparar máquina (root): o checklist e o "aplicar o que falta", com o log no mesmo canal do job de criar.
  handleAdmin("admin:preparar-estado", (event) => estadoPreparar(adminHost(event)));
  handleAdmin("admin:preparar-aplicar", (event, payload: unknown) => aplicarPreparar(adminHost(event), (payload as { ids?: unknown } | null)?.ids, progresso(event)));
  handleAdmin("admin:hermes-global", (event) => instalarHermesGlobal(adminHost(event)));
  handleAdmin("admin:openclaw-global", (event) => instalarOpenclawGlobal(adminHost(event)));
  handleAdmin("admin:whatsapp-alvo", (event, payload: unknown) => { const p = (payload ?? {}) as { nome?: unknown; alvo?: unknown }; return definirAlvoDoUsuario(adminHost(event), p.nome, p.alvo); });
  handleAdmin("admin:usuario-recursos", (event, payload: unknown) => { const p = (payload ?? {}) as { nome?: unknown; ramMb?: unknown; cpuPct?: unknown }; return definirRecursos(adminHost(event), p.nome, p.ramMb, p.cpuPct); });
  handleAdmin("admin:usuario-maiores", (event, payload: unknown) => maioresDoUsuario(adminHost(event), (payload as { nome?: unknown } | null)?.nome));
  handleAdmin("admin:usuario-apagar-item", (event, payload: unknown) => { const p = (payload ?? {}) as { nome?: unknown; caminho?: unknown }; return apagarItemDoUsuario(adminHost(event), p.nome, p.caminho); });
  // Backup e mudança de máquina (backup-admin.ts): o progresso vai para a janela que pediu.
  const arq = (payload: unknown): string => { const a = String((payload as { arquivo?: unknown } | null)?.arquivo ?? ""); if (!/^[a-z0-9-]+\.mbbak$/.test(a)) throw new Error("backup inválido"); return a; };
  const subst = (payload: unknown): boolean => (payload as { substituir?: unknown } | null)?.substituir === true;
  const enviar = (event: Electron.IpcMainInvokeEvent) => (p: { bytes?: number; line?: string }): void => { if (!event.sender.isDestroyed()) event.sender.send("admin:backup-progress", p); };
  handleAdmin("admin:backup-listar", (event, payload: unknown) => listarBackups((payload as { todos?: unknown } | null)?.todos === true ? undefined : adminHost(event)));
  handleAdmin("admin:backup-criar", (event) => criarBackup(adminHost(event), (bytes) => enviar(event)({ bytes })));
  handleAdmin("admin:backup-conferir", (event, payload: unknown) => conferirRestauracao(arq(payload), adminHost(event), subst(payload)));
  handleAdmin("admin:backup-restaurar", (event, payload: unknown) => restaurarBackup(arq(payload), adminHost(event), subst(payload), (line) => enviar(event)({ line })));
  handleAdmin("admin:backup-whatsapp", (event, payload: unknown) => trocarWhatsapp(arq(payload), adminHost(event), (payload as { antigaDesligada?: unknown } | null)?.antigaDesligada === true));
  handleAdmin("admin:logs", (event) => adminLogs(adminHost(event)));
  handleAdmin("admin:bot-chats", (event) => adminBotChats(adminHost(event)));
  handleAdmin("admin:bot-thread", (event, payload: unknown) => adminBotThread(adminHost(event), String((payload as { sessionId?: unknown } | null)?.sessionId ?? "")));
  handleAdmin("admin:bot-delete", (event, payload: unknown) => adminBotDelete(adminHost(event), String((payload as { sessionId?: unknown } | null)?.sessionId ?? "")));
  handleAdmin("admin:suporte-mensagens", (event, payload: unknown) => adminSuporteMensagens(adminHost(event), String((payload as { sessionId?: unknown } | null)?.sessionId ?? "")));
  handleAdmin("admin:suporte-enviar", (event, payload: unknown) => {
    const p = payload as { sessionId?: unknown; texto?: unknown } | null;
    return adminSuporteEnviar(adminHost(event), String(p?.sessionId ?? ""), p?.texto, "admin");
  });
  // Menu "…" de uma conversa dela com o meu-bot (espelho): "Copiar ID" e "Excluir conversa" (direto, sem confirmar:
  // some da máquina e do app dela, como o "Apagar esta conversa" do cabeçalho).
  handleAdmin("ui:bot-menu", (event) => {
    const h = hostFromEvent(event);
    if (h === null || !isSupportAlias(h.host)) return null;
    return new Promise<BotMenuAction | null>((resolve) => {
      let settled = false;
      const pick = (action: BotMenuAction | null): void => { if (!settled) { settled = true; resolve(action); } };
      const menu = Menu.buildFromTemplate([{ label: "Copiar ID  ⓘ", click: () => pick("copy-ref") }, { type: "separator" }, { label: "Excluir conversa", click: () => pick("delete") }]);
      // O callback de fechamento corre antes do click; o adiamento deixa o click vencer.
      menu.popup({ window: h.win, callback: () => setTimeout(() => pick(null), 0) });
    });
  });
  handleAdmin("admin:action", (event, payload: unknown) => {
    const host = adminHost(event);
    const a = (payload as { action?: unknown } | null)?.action;
    // Toda ação de ADMIN_ACTIONS (renderer/lib/admin-view.ts) tem de estar aqui: o teste admin-view.test.mjs confere.
    if (a !== "install-backend" && a !== "restart-gateway" && a !== "restart-backend" && a !== "transcription" && a !== "transcription-off" && a !== "support-off" && a !== "support-on") throw new Error("ação inválida");
    return adminAction(host, a);
  });
  // Licença da conta: o admin é o dono e grava por SSH (plano/status/validade/limite e liberar device pendente).
  handleAdmin("admin:license-set", (event, payload: unknown) => {
    const patch = (payload as { patch?: unknown } | null)?.patch;
    if (patch === null || typeof patch !== "object" || Array.isArray(patch)) throw new Error("mudança inválida");
    return setLicense(adminHost(event), patch as LicensePatch);
  });
  handleAdmin("admin:license-approve", (event, payload: unknown) => {
    const id = String((payload as { deviceId?: unknown } | null)?.deviceId ?? "");
    return approveDevice(adminHost(event), id);
  });
  handleAdmin("admin:license-revoke", (event, payload: unknown) => {
    const id = String((payload as { deviceId?: unknown } | null)?.deviceId ?? "");
    return removeDevice(adminHost(event), id);
  });
  handleAdmin("admin:aberturas-zerar", (event) => zerarAberturas(adminHost(event)));
  // A máquina aparece no console da conta desse e-mail como "licença do admin" (só exibição; a API confere o papel).
  handleAdmin("admin:maquina-atribuir", (event, payload: unknown) => {
    const p = payload as { email?: unknown; desfazer?: unknown } | null;
    return atribuirMaquina(adminHost(event), p?.email, p?.desfazer === true);
  });
}
