/**
 * Variante: admin. A vista da janela Contas do meu-bot-admin-gestao: toda conta que a API conhece, com ou sem máquina
 * do agente, separada por sistema do computador onde a pessoa abre o app. É onde aparece quem só tem o app (por
 * exemplo no Windows) e nunca entrou na lista de suporte, que é de máquinas alcançáveis por SSH. Liberar plano,
 * cortesia ou device continua no console: "Console ↗" leva à ficha da conta. Fábrica com dependências
 * explícitas, como produtos-page.ts; as regras ficam em lib/contas-admin-view.ts.
 */
import type { AmbienteContas, ContaAdminDevice, ContaAdminResumo, ContasJanelaApi, DiagnosticosDoDevice, PessoaDoSuporte, RecadosDoAdmin, StagingDoAdmin, UsoCompartilhadoLido, VisaoContasAdmin } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { agoText, timeAgo } from "../lib/admin-view.js";
import { pintarUsoCompartilhado } from "./uso-compartilhado-page.js";
import { envioParaSegmento, formularioDeRecado, listaDeRecados } from "./recados-page.js";
import { ABAS_CONTAS, blocosDoDiagnostico, contarContas, deviceTexto, seloDiagnostico, filtrarContas, maquinasSemPessoa, pessoasDaConta, semMaquinaNoSuporte, usoDeDevices, type AbaContas } from "../lib/contas-admin-view.js";

export interface ContasViewDeps {
  /** Onde a tabela é pintada. */
  container: HTMLElement;
  abasEl: HTMLElement;
  buscaEl: HTMLInputElement;
  /** "lido há 2 min", ou o que impediu a leitura. */
  statusEl: HTMLElement;
  /** Onde ficam os botões Produção | Staging. */
  ambienteEl: HTMLElement;
  /** Onde ficam os botões Contas | Uso do compartilhado. */
  visaoEl: HTMLElement;
  api: ContasJanelaApi;
}
/** De quanto em quanto a lista é relida com a janela visível (o mesmo passo da caixa de entrada do suporte). */
const RELER_MS = 60_000;

export function mountContasView(deps: ContasViewDeps): { refresh: () => Promise<void> } {
  let visao: VisaoContasAdmin | null = null;
  let aba: AbaContas = "todos";
  let lendo = false;
  let aviso: string | null = null;
  // De qual API a lista vem. Produção é a sessão do próprio app; staging é uma segunda sessão, só de leitura, onde
  // ficam as contas de quem usa um app de staging (hoje, todo o Windows).
  let ambiente: AmbienteContas = "estavel";
  let stg: StagingDoAdmin | null = null;
  // O que a janela mostra: a lista de contas ou quem mais pesa nas contas do Claude que os clientes dividem.
  let modo: "contas" | "uso" | "recados" = "contas";
  // Recados do meu-bot: os enviados (vista Recados), o formulário aberto numa conta e o do segmento. Os formulários são
  // guardados entre repinturas (a lista é relida a cada minuto) para o texto digitado não se perder.
  let recadosLidos: RecadosDoAdmin | null = null;
  let recadoDaConta: { conta: string; form: HTMLElement } | null = null;
  let recadoDoSegmento: HTMLElement | null = null;
  let recadoOk: string | null = null;
  let uso: UsoCompartilhadoLido | null = null;
  let diasDoUso = 7;
  const abertosNoUso = new Set<string>();

  function pintarVisao(): void {
    deps.visaoEl.replaceChildren();
    for (const [id, rotulo, dica] of [["contas", "Contas", "Quem tem conta, pelo computador onde abre o app"], ["uso", "Uso do compartilhado", "Quem mais pesa nas contas do Claude que os clientes do Compartilhado dividem (só o super admin lê)"], ["recados", "Recados", "Avisos do meu-bot no app das pessoas: mandar para um segmento e ver os enviados"]] as const) {
      const b = el("button", `btn btn-ghost btn-small${id === modo ? " on" : ""}`, rotulo); b.type = "button"; b.title = dica;
      b.setAttribute("aria-pressed", String(id === modo));
      b.addEventListener("click", () => { if (modo === id) return; modo = id; aviso = null; void refresh(); });
      deps.visaoEl.append(b);
    }
    deps.abasEl.hidden = modo !== "contas"; deps.buscaEl.hidden = modo !== "contas";
  }
  function pintarUso(box: HTMLElement): void {
    deps.abasEl.replaceChildren();
    const onde = ambiente === "staging" ? "Staging" : "Produção";
    deps.statusEl.textContent = uso === null ? "Lendo o uso…" : uso.estado === "ok" ? `${onde} · ${lendo ? "relendo… · " : ""}lido ${agoText(uso.lidoEm)}` : onde;
    if (aviso !== null) box.append(el("p", "hint bad-hint", aviso));
    pintarUsoCompartilhado({
      box, lido: uso, dias: diasDoUso, abertos: abertosNoUso,
      aoTrocarPeriodo: (d) => { diasDoUso = d; uso = null; void refresh(); },
      aoAbrir: (chave) => { if (!abertosNoUso.delete(chave)) abertosNoUso.add(chave); pintar(); },
      aoAbrirConsole: (contaId) => { aviso = null; void deps.api.abrirConsole(contaId, ambiente).catch((e: unknown) => { aviso = `Não abri o console: ${ipcErrorText(e)}`; pintar(); }); },
    });
  }
  function pintarRecados(box: HTMLElement): void {
    deps.abasEl.replaceChildren();
    if (ambiente === "staging") { deps.statusEl.textContent = "Staging"; box.append(el("p", "hint", "Recados saem só pela produção: troque para Produção.")); return; }
    deps.statusEl.textContent = lendo ? "Produção · relendo…" : "Produção";
    if (aviso !== null) box.append(el("p", "hint bad-hint", aviso));
    if (recadoOk !== null) box.append(el("p", "hint", recadoOk));
    if (recadosLidos?.estado === "ok" && recadoDoSegmento === null) {
      const segmentos = recadosLidos.segmentos;
      recadoDoSegmento = envioParaSegmento({ api: deps.api, segmentos: () => segmentos, aoEnviado: (n) => { recadoOk = `✓ Recado enviado para ${n} conta${n === 1 ? "" : "s"}.`; recadosLidos = null; void refresh(); } });
    }
    if (recadoDoSegmento !== null) box.append(recadoDoSegmento);
    box.append(el("p", "hint", "Para uma pessoa só, use \"Recado\" na linha dela, em Contas."));
    box.append(listaDeRecados(recadosLidos, deps.api, () => { recadosLidos = null; void refresh(); }));
  }
  function pintarAmbiente(): void {
    deps.ambienteEl.replaceChildren();
    for (const [id, rotulo, dica] of [["estavel", "Produção", "As contas de quem usa os apps estáveis"], ["staging", "Staging", "As contas de quem usa um app de staging: hoje, todo o Windows"]] as const) {
      const b = el("button", `btn btn-ghost btn-small${id === ambiente ? " on" : ""}`, rotulo); b.type = "button"; b.title = dica;
      b.setAttribute("aria-pressed", String(id === ambiente));
      b.addEventListener("click", () => { if (ambiente === id) return; ambiente = id; visao = null; uso = null; abertos.clear(); abertosNoUso.clear(); aba = "todos"; void refresh(); });
      deps.ambienteEl.append(b);
    }
  }
  /** No staging sem sessão (ou com uma conta que não é admin lá): o que falta e o botão que resolve. */
  function portaoDoStaging(box: HTMLElement): boolean {
    if (ambiente !== "staging" || stg === null) return false;
    const acao = (rotulo: string, fazer: () => Promise<StagingDoAdmin>): HTMLButtonElement => {
      const b = el("button", "btn btn-small", rotulo); b.type = "button";
      b.addEventListener("click", () => { b.disabled = true; void fazer().then((r) => { stg = r; }).catch((e: unknown) => { aviso = ipcErrorText(e); }).finally(() => { if (stg?.situacao === "dentro") void refresh(); else pintar(); }); });
      return b;
    };
    if (stg.erro !== null) box.append(el("p", "hint bad-hint", `Staging: ${stg.erro}.`));
    if (stg.situacao === "dentro") {
      const p = el("p", "hint", `Staging · você entrou como ${stg.email ?? "?"}${stg.admin ? "" : ", que não é admin no ambiente de teste"}. `);
      p.append(acao("Sair do staging", () => deps.api.sairDoStaging())); box.append(p);
      return !stg.admin;
    }
    const p = el("p", "hint", stg.situacao === "entrando" ? "Esperando o login no navegador… Ao terminar lá, a lista aparece aqui. " : "As contas de quem usa um app de staging (hoje, todo o Windows) ficam no ambiente de teste, que tem login próprio. Entre com a sua conta de admin de lá: é só leitura, e a gestão continua na produção. ");
    p.append(acao(stg.situacao === "entrando" ? "Reabrir o navegador" : "Entrar no staging", () => deps.api.entrarNoStaging())); box.append(p);
    return true;
  }
  // Os diagnósticos abertos, por "conta/device": null = lendo. Ficam abertos enquanto a lista é relida.
  const abertos = new Map<string, DiagnosticosDoDevice | null>();

  /**
   * O selo do computador e o botão do diagnóstico, na célula dele; `painel` é o conteúdo aberto (o que o app contou por
   * último), que vai numa linha própria sob a conta, na largura inteira da tabela.
   */
  function diagnosticoDe(c: ContaAdminResumo, d: ContaAdminDevice): { linha: HTMLElement; painel: HTMLElement | null } {
    const chave = `${c.id}/${d.id}`;
    const s = seloDiagnostico(d.diagnostico);
    const linha = el("div", "contas-diag");
    linha.append(el("span", `contas-selo${s.tom !== "" ? ` ${s.tom}` : ""}`, s.texto));
    if (d.diagnostico === null) return { linha, painel: null };
    const b = el("button", "btn btn-ghost btn-small", abertos.has(chave) ? "Fechar" : "Diagnóstico"); b.type = "button";
    b.title = "O que o app deste computador contou por último: versão, sistema, o preparo do Este Windows e os erros do log";
    b.addEventListener("click", () => {
      if (abertos.has(chave)) { abertos.delete(chave); pintar(); return; }
      abertos.set(chave, null); pintar();
      void deps.api.lerDiagnostico(c.id, d.id, ambiente).catch((e: unknown): DiagnosticosDoDevice => ({ estado: "sem-resposta", motivo: ipcErrorText(e) })).then((r) => { if (abertos.has(chave)) { abertos.set(chave, r); pintar(); } });
    });
    linha.append(b);
    if (!abertos.has(chave)) return { linha, painel: null };
    const r = abertos.get(chave) ?? null;
    const painel = el("div", "contas-diag-painel");
    painel.append(el("p", "hint", `Diagnóstico de ${d.name !== "" ? d.name : d.id.slice(0, 8)}`));
    if (r === null) painel.append(el("p", "hint", "Lendo o diagnóstico…"));
    else if (r.estado !== "ok") painel.append(el("p", "hint bad-hint", `Não deu para ler o diagnóstico: ${r.motivo}.`));
    else if (r.diagnosticos.length === 0) painel.append(el("p", "hint", "Este computador ainda não mandou diagnóstico."));
    else for (const x of r.diagnosticos) for (const bl of blocosDoDiagnostico(x, x.em === null ? "" : agoText(x.em))) { painel.append(el("strong", "", bl.titulo), el("pre", "", bl.linhas.join("\n"))); }
    return { linha, painel };
  }

  function pintarAbas(contas: readonly ContaAdminResumo[], pessoas: readonly PessoaDoSuporte[]): void {
    const n = contarContas(contas, pessoas);
    deps.abasEl.replaceChildren();
    for (const [id, rotulo] of ABAS_CONTAS) {
      const b = el("button", id === aba ? "on" : ""); b.type = "button"; b.setAttribute("role", "tab"); b.dataset["aba"] = id;
      b.setAttribute("aria-selected", String(id === aba));
      b.append(el("span", "rot", rotulo), el("span", "n", String(n[id])));
      b.addEventListener("click", () => { aba = id; pintar(); });
      deps.abasEl.append(b);
    }
  }
  function linha(c: ContaAdminResumo, pessoas: readonly PessoaDoSuporte[]): HTMLTableRowElement[] {
    const tr = el("tr");
    const paineis: HTMLElement[] = [];
    // A janela é estreita (a largura da de uma máquina): plano, papel e pedidos vão sob o nome, não em colunas próprias.
    const quem = el("td"); quem.append(el("strong", "", c.nome ?? c.email)); if (c.nome !== null) quem.append(el("br"), el("span", "hint", c.email));
    quem.append(el("br"), el("span", "hint", [c.plano, c.admin === "super" ? "super admin" : c.admin === "admin" ? "admin" : "", c.pedidos === 0 ? "" : c.pedidos === 1 ? "1 pedido aberto" : `${c.pedidos} pedidos abertos`].filter((x) => x !== "").join(" · ")));
    const devices = el("td");
    if (c.devices.length === 0) devices.append(el("span", "hint", "nenhum computador entrou ainda"));
    for (const d of c.devices) {
      const p = el("div", d.status === "pending" ? "notice-warn" : "", deviceTexto(d));
      const visto = d.lastSeen === null ? "" : timeAgo(d.lastSeen);
      p.append(el("span", "hint", `${d.status === "pending" ? " · pendente" : ""}${visto !== "" ? ` · ${visto}` : ""}`));
      const dg = diagnosticoDe(c, d);
      devices.append(p, dg.linha);
      if (dg.painel !== null) paineis.push(dg.painel);
    }
    // Máquinas: quem da lista de suporte é desta conta (um botão por pessoa, que abre a janela dela) e as que ainda
    // não casaram com ninguém. O vínculo vem do cache da página Suporte: sem abrir a pessoa lá uma vez, não casa.
    const donas = pessoasDaConta(c, pessoas);
    const maq = el("td");
    for (const p of donas) {
      const b = el("button", "btn btn-ghost btn-small", `${p.nome} ↗`); b.type = "button"; b.disabled = !p.on;
      b.title = p.on ? `Abre a janela de suporte de ${p.nome}` : `${p.nome} desligou o suporte`;
      b.addEventListener("click", () => { aviso = null; b.disabled = true; void deps.api.abrirMaquina(p.alias).catch((e: unknown) => { aviso = `Não abri a máquina: ${ipcErrorText(e)}`; pintar(); }).finally(() => { b.disabled = !p.on; }); });
      maq.append(b);
    }
    const soltas = maquinasSemPessoa(c, pessoas);
    if (semMaquinaNoSuporte(c, pessoas)) {
      const sm = el("span", "hint", "sem máquina");
      sm.title = "Tem conta e nenhuma máquina do agente: não aparece na lista de suporte. Ela entra lá quando ligar o suporte numa máquina alcançável, ou quando você criar uma box e atribuir a esta conta (página Suporte da box).";
      maq.append(sm);
    } else if (soltas > 0) {
      const ns = el("span", "hint", donas.length === 0 ? `${soltas} · ainda não vista${soltas === 1 ? "" : "s"} no suporte` : `+${soltas} não vista${soltas === 1 ? "" : "s"}`);
      ns.title = "Máquina desta conta que ainda não casou com ninguém da sua lista: a pessoa não ligou o suporte, ou você ainda não abriu a página Suporte dela depois desta versão (é lá que o vínculo é lido).";
      maq.append(ns);
    }
    const acoes = el("td");
    const abrir = el("button", "btn btn-ghost btn-small", "Console ↗"); abrir.type = "button";
    abrir.title = "Abre o console na ficha desta conta: plano, limites, cortesias e devices";
    abrir.addEventListener("click", () => {
      abrir.disabled = true; aviso = null;
      void deps.api.abrirConsole(c.id, ambiente).catch((e: unknown) => { aviso = `Não abri o console: ${ipcErrorText(e)}`; pintar(); }).finally(() => { abrir.disabled = false; });
    });
    acoes.append(abrir);
    // Recado do meu-bot para esta conta: só na produção (a sessão de staging da janela é de leitura).
    if (ambiente === "estavel") {
      const aberto = recadoDaConta?.conta === c.id;
      const rec = el("button", "btn btn-ghost btn-small", aberto ? "Fechar recado" : "Recado"); rec.type = "button";
      rec.title = "Manda um aviso que aparece no app desta pessoa (notificação e cartão), sem depender de máquina ou suporte";
      rec.addEventListener("click", () => {
        if (aberto) { recadoDaConta = null; pintar(); return; }
        recadoOk = null;
        recadoDaConta = { conta: c.id, form: formularioDeRecado({
          alvo: () => ({ tipo: "conta", conta: c.id }), para: c.nome ?? c.email, api: deps.api,
          aoEnviado: () => { recadoDaConta = null; recadoOk = `✓ Recado enviado para ${c.nome ?? c.email}.`; pintar(); },
          aoCancelar: () => { recadoDaConta = null; pintar(); },
        }) };
        pintar();
      });
      acoes.append(el("br"), rec);
      if (aberto && recadoDaConta !== null) paineis.push(recadoDaConta.form);
    }
    tr.append(quem, el("td", "", usoDeDevices(c)), devices, maq, acoes);
    if (paineis.length === 0) return [tr];
    const sob = el("tr", "contas-diag-linha"); const td = el("td"); td.colSpan = 5; td.append(...paineis); sob.append(td);
    return [tr, sob];
  }
  function pintar(): void {
    const box = deps.container; box.replaceChildren();
    pintarAmbiente(); pintarVisao();
    if (modo === "recados") { pintarRecados(box); return; }
    if (modo === "uso") {
      // Staging sem sessão: em vez do erro da leitura, o que falta para ler.
      if (portaoDoStaging(box)) { deps.abasEl.replaceChildren(); deps.statusEl.textContent = "Staging"; return; }
      pintarUso(box); return;
    }
    if (visao === null) { deps.statusEl.textContent = "Lendo as contas…"; return; }
    if (aviso !== null && visao.estado !== "ok") box.append(el("p", "hint bad-hint", aviso));
    // Staging sem sessão: em vez do erro da leitura, o que falta para ler.
    if (portaoDoStaging(box)) { deps.abasEl.replaceChildren(); deps.statusEl.textContent = "Staging"; return; }
    if (visao.estado !== "ok") { deps.abasEl.replaceChildren(); deps.statusEl.textContent = ""; box.append(el("p", "hint bad-hint", `Não deu para ler as contas: ${visao.motivo}.`)); return; }
    pintarAbas(visao.contas, visao.pessoas);
    deps.statusEl.textContent = `${visao.ambiente === "staging" ? "Staging" : "Produção"} · ${lendo ? "relendo… · " : ""}lido ${agoText(visao.lidaEm)}${visao.contas.length >= 500 ? " · só as 500 contas mais novas" : ""}`;
    if (aviso !== null) box.append(el("p", "hint bad-hint", aviso));
    if (recadoOk !== null) box.append(el("p", "hint", recadoOk));
    const contas = filtrarContas(visao.contas, aba, deps.buscaEl.value, visao.pessoas);
    if (contas.length === 0) { box.append(el("p", "hint", visao.contas.length === 0 ? "Ninguém entrou ainda." : "Nenhuma conta nesta aba com essa busca.")); return; }
    const t = el("table", "auditoria-tabela contas-tabela");
    const cab = el("tr"); for (const h of ["Conta", "Devices", "Computadores", "Máquinas", ""]) cab.append(el("th", "", h)); t.append(cab);
    for (const c of contas) t.append(...linha(c, visao.pessoas));
    box.append(t);
  }
  async function refresh(): Promise<void> {
    if (lendo) return;
    // Um aviso de clique que falhou vale até a próxima ação: a releitura não o repete para sempre.
    aviso = null; lendo = true; pintar();
    const pedido = ambiente, pedidoModo = modo, pedidoDias = diasDoUso;
    const mudou = (): boolean => pedido !== ambiente || pedidoModo !== modo || (pedidoModo === "uso" && pedidoDias !== diasDoUso);
    try {
      const st = pedido === "staging" ? deps.api.staging() : Promise.resolve(null);
      if (pedidoModo === "recados") {
        const r = pedido === "staging" ? null : await deps.api.recados(null, pedido);
        if (mudou()) return;
        recadosLidos = r; stg = await st;
      } else if (pedidoModo === "uso") {
        const [u, s] = await Promise.all([deps.api.lerUsoCompartilhado(pedidoDias, pedido), st]);
        if (mudou()) return; // trocou de ambiente, de visão ou de período no meio: a leitura que vale é a outra
        uso = u; stg = s;
      } else {
        const [v, s] = await Promise.all([deps.api.listar(pedido), st]);
        if (mudou()) return;
        visao = v; stg = s;
      }
    }
    catch (e) { const falha = { estado: "sem-resposta", motivo: ipcErrorText(e) } as const; if (pedidoModo === "uso") uso = falha; else if (pedidoModo === "recados") recadosLidos = falha; else visao = falha; }
    // Trocou durante a leitura: lê o outro agora (o clique não pôde, havia uma leitura em curso).
    finally { lendo = false; if (mudou()) void refresh(); else pintar(); }
  }
  deps.buscaEl.addEventListener("input", () => pintar());
  // O login de staging termina no navegador: o main avisa quando a sessão muda.
  deps.api.aoMudarStaging(() => { if (ambiente === "staging") void refresh(); });
  // Com um formulário de recado aberto a releitura espera: o foco e a seleção no campo não se perdem.
  setInterval(() => { if (document.visibilityState === "visible" && !document.activeElement?.closest(".recado-form")) void refresh(); }, RELER_MS);
  return { refresh };
}
