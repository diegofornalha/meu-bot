/**
 * Variante: admin. Aba "Claude Code Global", abaixo de Usuários: a assinatura do root servindo todos os usuários desta
 * máquina, gerida só aqui. Instala o intermediário do root, entra na conta do root (Terminal), mantém o rodízio de
 * contas do root (o que o tutorial 2 faz para uma pessoa, aqui para todos) e liga ou desliga o global por usuário.
 * Quem está no global vê isso no meu-bot dele, sem poder mexer; se o global esgotar, cai para a conta própria dele.
 * Fábrica como usuarios-page.ts; o main confere tudo como root.
 */
import type { CgConta, CgEstado, MeuBotApi } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { carregando as espera } from "../lib/carregando.js";
import type { PageTab } from "../lib/pages-types.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { contaPropriaTexto, legendaDoUso, linhasDeUso, quemTiraContas } from "../lib/cg-uso-view.js";

export interface ClaudeGlobalPageDeps {
  who: string;
  panelsEl: HTMLElement;
  definePage(id: string, title: string, panel: HTMLElement, render: () => void): PageTab;
  openPage(page: PageTab): void;
  api: Pick<MeuBotApi, "adminClaudeGlobal" | "adminClaudeGlobalInstalar" | "adminClaudeGlobalEntrar" | "adminClaudeGlobalContaNova" | "adminClaudeGlobalContaRemover" | "adminClaudeGlobalContaUsar" | "adminClaudeGlobalUsuario" | "adminClaudeGlobalLimiares" | "adminClaudeGlobalInterruptores" | "adminClaudeGlobalTiraContas" | "adminClaudeGlobalContaEditar" | "on">;
}

const quando = (s: number | null): string => (s === null ? "nunca" : new Date(s * 1000).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }));
const pct = (v: number | null): string => (v === null ? "—" : `${Math.round(v)}%`);
function estadoConta(c: CgConta): string {
  if (!c.logada) return "sem login";
  if (c.estado === "esgotada") return `no limite${c.ate !== null ? ` até ${quando(c.ate)}` : ""}`;
  if (c.estado === "bloqueada") return c.motivo ?? "recusada";
  if (c.estado === "aviso") return "perto do limite";
  return "disponível";
}

export function mountClaudeGlobalPage(deps: ClaudeGlobalPageDeps): { open: () => void } {
  let page: PageTab | null = null;
  let estado: CgEstado | null = null;
  let erro: string | null = null;
  let ocupado: string | null = null;
  let msg: { text: string; bad: boolean } | null = null;
  /** Depois de abrir um login no Terminal, relê sozinho até o login aparecer (no máximo 15 min). */
  let vigia: ReturnType<typeof setInterval> | null = null;

  async function ler(): Promise<void> {
    erro = null; render();
    try { estado = await deps.api.adminClaudeGlobal(); } catch (e) { erro = ipcErrorText(e); }
    render();
  }
  async function rodar(chave: string, f: () => Promise<CgEstado | void>, ok: string): Promise<void> {
    ocupado = chave; msg = null; render();
    try { const r = await f(); if (r) estado = r; msg = { text: ok, bad: false }; }
    catch (e) { msg = { text: `✗ ${ipcErrorText(e)}`, bad: true }; }
    finally { ocupado = null; render(); }
  }
  /** Acompanha um login aberto no Terminal: relê a cada 10 s até `pronto(estado)` ou 15 min. */
  function vigiar(pronto: (e: CgEstado) => boolean): void {
    if (vigia !== null) clearInterval(vigia);
    const ate = Date.now() + 15 * 60_000;
    vigia = setInterval(() => {
      if (Date.now() > ate) { if (vigia !== null) clearInterval(vigia); vigia = null; return; }
      void deps.api.adminClaudeGlobal().then((e) => { estado = e; if (pronto(e) && vigia !== null) { clearInterval(vigia); vigia = null; msg = { text: "✓ Login confirmado.", bad: false }; } render(); }).catch(() => { /* tenta de novo */ });
    }, 10_000);
  }
  // O onboarding (aba Usuários) liga o global para a conta nova no fim do job. Quando esse passo chega, a lista daqui
  // relê sozinha: antes, uma aba aberta no meio do job mostrava a conta nova como "desligada" até ser reaberta.
  let releitura: ReturnType<typeof setTimeout> | null = null;
  deps.api.on("admin:usuarios-progresso", (p) => {
    if (page === null || !/Claude Code Global|^pronto|^✗ parou|^usuário .* criado/.test(p.line)) return;
    if (releitura !== null) clearTimeout(releitura);
    releitura = setTimeout(() => { releitura = null; if (ocupado === null) void ler(); }, 1500);
  });
  const botao = (rotulo: string, chave: string, primario = false): HTMLButtonElement => {
    const b = el("button", `btn ${primario ? "btn-primary" : "btn-ghost"} btn-small`, ocupado === chave ? "…" : rotulo) as HTMLButtonElement;
    b.type = "button"; b.disabled = ocupado !== null; return b;
  };

  function render(): void {
    if (page === null) return;
    const panel = page.panel; panel.replaceChildren();
    const head = el("div", "guide-head"); const hb = el("div", "tut-body");
    hb.append(el("span", "tut-badge", "claude code global"), el("h2", "", `Claude Code Global · ${deps.who}`),
      el("p", "", "A assinatura do root responde por todos os usuários desta máquina. A gestão é só daqui: cada usuário vê no meu-bot dele que está no global, sem poder mexer. Se o global chegar ao limite, quem tiver uma conta própria segue por ela; sem conta própria, outro modelo assume, se a máquina tiver um (o de um módulo instalado, por exemplo)."));
    head.append(hb); panel.append(head);
    if (estado === null) { panel.append(erro !== null ? el("p", "hint bad-hint", `✗ ${erro}`) : espera("Lendo o Claude Code Global…")); return; }
    const e = estado;

    // 1. Conta do root e o intermediário.
    const conta = el("div", "admin-card"); conta.append(el("strong", "", "Conta do root"));
    if (!e.login) {
      conta.append(el("p", "hint", "O root ainda não entrou no Claude Code. O login abre no Terminal deste Mac: aprove no navegador e volte; esta aba confirma sozinha."));
      const b = botao("Entrar no Claude Code do root", "entrar", true);
      b.addEventListener("click", () => { void rodar("entrar", () => deps.api.adminClaudeGlobalEntrar(), "Login aberto no Terminal. Esta aba confirma sozinha quando terminar.").then(() => vigiar((x) => x.login)); });
      conta.append(b);
    } else {
      conta.append(el("p", "", `${e.email ?? "conta sem e-mail"}${e.plano !== null ? ` · ${e.plano}` : ""}`));
    }
    const servico = el("p", "hint", !e.instalado ? "O intermediário ainda não está instalado nesta máquina." : e.ativo ? `Intermediário no ar (127.0.0.1:${e.porta ?? "?"}); o token fica só com o root.` : "O intermediário está instalado, mas parado: instale de novo para subir.");
    conta.append(servico);
    const inst = botao(e.instalado ? "Atualizar o intermediário" : "Instalar o Claude Code Global", "instalar", !e.instalado && e.login);
    inst.disabled = ocupado !== null || !e.login;
    if (!e.login) inst.title = "Entre no Claude Code do root antes";
    else if (e.instalado) inst.title = "Reinstala e reinicia o serviço: as conversas em andamento de todos os usuários são cortadas e recomeçam";
    inst.addEventListener("click", () => { void rodar("instalar", () => deps.api.adminClaudeGlobalInstalar(), "✓ Claude Code Global no ar. Ligue-o para os usuários abaixo; os criados daqui para frente já nascem nele."); });
    conta.append(inst);
    panel.append(conta);

    // 2. Rodízio do root (o tutorial 2, aqui para todos).
    if (e.instalado) {
      const rod = el("div", "admin-card"); rod.append(el("strong", "", "Rodízio de contas do root"));
      rod.append(el("p", "hint", "Responde sempre a conta com mais folga de limite; quando uma chega ao limite, a próxima assume para todos. O número (\"Conta 2\") é o nome que os usuários veem, sem o e-mail."));
      const t = el("table", "usuarios-tabela");
      const th = el("tr"); for (const h of ["Conta", "Sessão", "Semana", "Estado", ""]) th.append(el("th", "", h)); t.append(th);
      for (const c of e.contas) {
        const tr = el("tr");
        // A conta que um participante pôs no rodízio (Claude Code Compartilhado) diz de quem é; as demais são do admin.
        const dono = typeof c.dono === "string" && c.dono !== "" ? c.dono : null;
        tr.append(el("td", "", `${typeof c.numero === "number" ? `Conta ${c.numero} · ` : ""}${c.email ?? c.rotulo}${dono !== null ? ` · de ${dono}` : ""}`), el("td", "", pct(c.sessaoPct)), el("td", "", pct(c.semanalPct)), el("td", "", c.ativa ? estadoConta(c) : "desligada do rodízio"));
        const acoes = el("td", "");
        const lg = botao(c.ativa ? "Desligar" : "Ligar", `ativa:${c.id}`);
        lg.title = c.ativa ? "Tira esta conta do rodízio (sem sair dela)" : "Devolve esta conta ao rodízio";
        lg.addEventListener("click", () => { void rodar(`ativa:${c.id}`, () => deps.api.adminClaudeGlobalContaEditar({ id: c.id, ativa: !c.ativa }), c.ativa ? "✓ Conta fora do rodízio." : "✓ Conta de volta ao rodízio."); });
        acoes.append(lg, " ");
        const cf = botao("Conferir", `conferir:${c.id}`); cf.title = "Relê login, e-mail e uso desta conta";
        cf.addEventListener("click", () => { void rodar(`conferir:${c.id}`, () => deps.api.adminClaudeGlobalContaEditar({ id: c.id, conferir: true }), "✓ Conta conferida."); });
        acoes.append(cf, " ");
        if (c.estado === "esgotada") {
          const u = botao("Usar agora", `usar:${c.id}`);
          u.title = "O limite voltou antes do previsto: devolve a conta ao rodízio";
          u.addEventListener("click", () => { void rodar(`usar:${c.id}`, () => deps.api.adminClaudeGlobalContaUsar(c.id), "✓ Conta de volta ao rodízio."); });
          acoes.append(u, " ");
        }
        if (c.id !== "padrao") {
          const r = botao("Remover", `remover:${c.id}`);
          if (dono !== null) r.title = `Tira do rodízio a conta que ${dono} pôs. Se a máquina exige a conta de cada participante, ele deixa de conversar até entrar de novo`;
          r.addEventListener("click", () => { void rodar(`remover:${c.id}`, () => deps.api.adminClaudeGlobalContaRemover(c.id), "✓ Conta removida do rodízio."); });
          acoes.append(r);
        }
        tr.append(acoes); t.append(tr);
      }
      const rolo = el("div", "usuarios-rolo"); rolo.append(t); rod.append(rolo);
      const nova = botao("Adicionar conta ao rodízio", "nova");
      nova.addEventListener("click", () => {
        const antes = e.contas.filter((c) => c.logada).length;
        void rodar("nova", () => deps.api.adminClaudeGlobalContaNova(), "Login da conta nova aberto no Terminal. Esta aba confirma sozinha.").then(() => vigiar((x) => x.contas.filter((c) => c.logada).length > antes));
      });
      rod.append(nova);
      // Os limiares do tutorial 2, para o rodízio do root: o intermediário anota o uso a cada resposta.
      if (e.limiares !== null) {
        const lim = el("div", "conta-claude-limiares");
        const num = (rotulo: string, k: "sessao" | "semanal"): HTMLLabelElement => {
          const l = el("label", "", `${rotulo} `); const i = el("input") as HTMLInputElement; i.type = "number"; i.min = "50"; i.max = "100"; i.step = "1"; i.value = String(e.limiares![k]); i.disabled = ocupado !== null;
          i.addEventListener("change", () => { const n = Number(i.value); if (Number.isInteger(n)) void rodar("limiares", () => deps.api.adminClaudeGlobalLimiares({ [k]: n }), "✓ Limiar do rodízio gravado."); });
          l.append(i, "%"); return l;
        };
        lim.append(el("span", "hint", "Troca de conta ao passar de"), num("sessão (5 h)", "sessao"), num("semana", "semanal"));
        rod.append(lim);
      }
      panel.append(rod);

      // 2b. Claude Code Compartilhado: a conta de cada participante no rodízio de todos.
      const comp = el("div", "admin-card"); comp.append(el("strong", "", "Claude Code Compartilhado"));
      comp.append(el("p", "hint", "Cada participante entra no app com uma conta do Claude dele, e ela passa a atender todos os usuários desta máquina, junto com as do root. O participante entra e não sai: só daqui se tira uma conta do rodízio."));
      if (e.contasDeUsuarios !== true) comp.append(el("p", "hint", "O intermediário desta máquina é de antes das contas de usuários. Atualize-o (acima) para poder ligar; a atualização corta as conversas em andamento de todos."));
      else {
        const interruptor = (rotulo: string, ligado: boolean, chave: "contribuicao" | "exigirConta", dica: string, bloqueio: string | null): void => {
          const linha = el("div", "admin-actions");
          linha.append(el("span", ligado ? "audio-ok" : "hint", `${rotulo}: ${ligado ? "ligado" : "desligado"}`));
          const b = botao(ligado ? "Desligar" : "Ligar", `interruptor:${chave}`, !ligado);
          if (bloqueio !== null) { b.disabled = true; b.title = bloqueio; }
          b.addEventListener("click", () => { void rodar(`interruptor:${chave}`, () => deps.api.adminClaudeGlobalInterruptores({ [chave]: !ligado }), `✓ ${rotulo}: ${ligado ? "desligado" : "ligado"}. Vale na hora, sem reiniciar.`); });
          linha.append(b); comp.append(linha, el("p", "hint", dica));
        };
        const aceita = e.contribuicao === true, exige = e.exigirConta === true;
        interruptor("Contas dos participantes no rodízio", aceita, "contribuicao", "Ligado, a conta que um participante entrar pelo app vai para o rodízio de todos. Vale conta com plano pago (Pro, Max ou Team), até 3 por participante.", aceita && exige ? "Desligue antes a exigência da conta própria" : null);
        interruptor("Exigir a conta de cada participante", exige, "exigirConta", "Ligado, quem paga o módulo só conversa com uma conta própria válida no rodízio; quem está em cortesia continua sem precisar, até o prazo dela. Ligue só depois de os participantes estarem na versão do app que mostra o login da conta.", !aceita && !exige ? "Ligue antes as contas dos participantes no rodízio" : null);

        // Quem tira contas do rodízio pelo app: o super admin (a conta manda a marca para a box que o provisionador
        // criou) e quem o admin marcar aqui, para a box feita à mão.
        comp.append(el("strong", "", "Quem remove contas do rodízio pelo app"));
        comp.append(el("p", "hint", "O super admin vê o botão \"Remover\" na lista do rodízio do app dele. A marca chega sozinha à box que o módulo criou; para uma box criada à mão, marque o usuário aqui. No app, o botão só aparece para conta de super admin."));
        if (e.marcaQuemTira !== true) comp.append(el("p", "hint", "O intermediário desta máquina é de antes desta marca. Atualize-o (acima) para poder marcar; a atualização corta as conversas em andamento de todos."));
        else {
          const q = quemTiraContas(e);
          if (q.marcados.length === 0) comp.append(el("p", "hint", "Ninguém marcado nesta máquina."));
          for (const m of q.marcados) {
            const linha = el("div", "admin-actions");
            linha.append(el("span", "audio-ok", m.origem === "admin" ? `${m.nome}: marcado aqui` : `${m.nome}: super admin pela conta`));
            if (m.origem === "admin") {
              const b = botao("Desmarcar", `tira:${m.nome}`);
              b.addEventListener("click", () => { void rodar(`tira:${m.nome}`, () => deps.api.adminClaudeGlobalTiraContas(m.nome, false), `✓ ${m.nome} não remove mais contas do rodízio pelo app. Vale na hora.`); });
              linha.append(b);
            }
            comp.append(linha);
          }
          if (q.candidatos.length > 0) {
            const linha = el("div", "admin-actions");
            const sel = el("select", "") as HTMLSelectElement; sel.disabled = ocupado !== null; sel.title = "Usuário desta máquina que passa a remover contas do rodízio pelo app";
            for (const n of q.candidatos) { const o = el("option", "", n) as HTMLOptionElement; o.value = n; sel.append(o); }
            const b = botao("Marcar", "tira:novo", true);
            b.addEventListener("click", () => { const n = sel.value; if (n !== "") void rodar("tira:novo", () => deps.api.adminClaudeGlobalTiraContas(n, true), `✓ ${n} passa a remover contas do rodízio pelo app. Vale na hora, sem reiniciar.`); });
            linha.append(sel, b); comp.append(linha);
          }
        }
      }
      panel.append(comp);

      // 3. Usuários no global.
      const us = el("div", "admin-card");
      const cab = el("div", "admin-actions"); cab.append(el("strong", "", "Usuários no global"));
      const atualizar = botao("Atualizar", "ler"); atualizar.title = "Relê a lista agora (ela também relê sozinha quando um usuário é criado ou preparado)";
      atualizar.addEventListener("click", () => { void ler(); });
      cab.append(atualizar); us.append(cab);
      /** Ligar ou desligar o global de um usuário (a última célula da linha, nas duas tabelas). */
      const ligarDesligar = (u: CgEstado["usuarios"][number]): HTMLTableCellElement => {
        const td = el("td", "") as HTMLTableCellElement;
        const b = botao(u.ligado ? "Desligar" : "Ligar", `usuario:${u.nome}`, !u.ligado);
        b.title = u.ligado ? "Ele passa a responder só pela conta própria (ou por outro modelo que a máquina dele tiver); a chave dele deixa de valer" : "Ele passa a responder pela assinatura do root, sem ver o token";
        b.addEventListener("click", () => { void rodar(`usuario:${u.nome}`, () => deps.api.adminClaudeGlobalUsuario(u.nome, !u.ligado), u.ligado ? `✓ Global desligado para ${u.nome}.` : `✓ Global ligado para ${u.nome}: o agente dele já responde pela conta do root.`); });
        td.append(b); return td;
      };
      /** Claude Code Compartilhado: a regra do usuário (paga ou cortesia) contra as contas que ele pôs no rodízio. */
      const contaPropria = (u: CgEstado["usuarios"][number]): HTMLTableCellElement => {
        const t = contaPropriaTexto(u, e.exigirConta === true);
        return el("td", t.tone === "ok" ? "audio-ok" : t.tone === "bad" ? "bad-hint" : "hint", t.text) as HTMLTableCellElement;
      };
      if (e.usuarios.length === 0) us.append(el("p", "hint", "Nenhum usuário de login além do root."));
      else if (e.medindo) {
        // Com a medição: quem pesa mais no limite das contas do root vem primeiro.
        us.append(el("p", "hint", legendaDoUso(e)));
        const tu = el("table", "usuarios-tabela");
        const hu = el("tr"); for (const h of ["Usuário", "Global", "Conta própria", "Fatia do limite", "Tokens", "Conversas", "No limite", "Última vez", ""]) hu.append(el("th", "", h)); tu.append(hu);
        for (const l of linhasDeUso(e)) {
          const u = l.usuario; const tr = el("tr");
          const tokens = el("td", "", l.tokens); if (l.detalhe !== "") tokens.title = l.detalhe;
          tr.append(el("td", "", u.nome), el("td", u.ligado ? "audio-ok" : "hint", u.ligado ? "ligado" : "desligado"), contaPropria(u), el("td", "", l.fatia), tokens, el("td", "", String(l.pedidos)), el("td", "", String(l.limites)), el("td", "", quando(l.ultima)), ligarDesligar(u));
          tu.append(tr);
        }
        const rolo2 = el("div", "usuarios-rolo"); rolo2.append(tu); us.append(rolo2);
      } else {
        us.append(el("p", "hint", legendaDoUso(e)));
        const tu = el("table", "usuarios-tabela");
        const hu = el("tr"); for (const h of ["Usuário", "Global", "Conta própria", "Chamadas", "Última vez", "No limite", ""]) hu.append(el("th", "", h)); tu.append(hu);
        for (const u of e.usuarios) {
          const tr = el("tr");
          tr.append(el("td", "", u.nome), el("td", u.ligado ? "audio-ok" : "hint", u.ligado ? "ligado" : "desligado"), contaPropria(u), el("td", "", String(u.chamadas)), el("td", "", quando(u.ultima)), el("td", "", String(u.limites)));
          tr.append(ligarDesligar(u)); tu.append(tr);
        }
        const rolo2 = el("div", "usuarios-rolo"); rolo2.append(tu); us.append(rolo2);
      }
      panel.append(us);
    }
    if (msg !== null) panel.append(el("p", `hint ${msg.bad ? "bad-hint" : "audio-ok"}`, msg.text));
  }

  return {
    open: () => {
      if (page === null) {
        const panel = el("section", "acervo-panel usuarios-panel"); panel.hidden = true; deps.panelsEl.append(panel);
        page = deps.definePage("claude-global", `Claude Code Global · ${deps.who}`, panel, () => { render(); void ler(); });
      }
      deps.openPage(page);
    },
  };
}
