/**
 * Variante: admin. Cartão "Quem entra" da aba Usuários: as chaves SSH que abrem cada conta da máquina (root primeiro)
 * e, no app do super admin, autorizar e revogar admins por box, dar nome a uma chave que já está lá e tirar chaves.
 * Lista de uma coluna (iPhone Duo fechado primeiro): cada conta é uma linha que quebra, nada de tabela. O main confere
 * tudo e decide o que pode; a tela só pede. Tirar e revogar pedem dois cliques.
 */
import type { AcessosVisao, ChaveDeAcesso, MeuBotApi } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { carregando as espera } from "../lib/carregando.js";
import { ipcErrorText } from "../lib/ipc-error.js";

export type AcessosApi = Pick<MeuBotApi, "adminAcessos" | "adminAcessoAutorizar" | "adminAcessoRevogar" | "adminAcessoRemoverChave" | "adminAcessoReconhecer" | "adminAcessoCodigo">;
/** Conta em que um admin pode ser autorizado (espelha contaAutorizavel, src/main/admin/acessos-core.ts; o main confere de novo). */
const CONTA_COMUM = /^[a-z][a-z0-9_-]{1,31}$/;
const FORA = new Set(["root", "openclaw", "hermes", "auditoria"]);
const autorizavel = (conta: string): boolean => CONTA_COMUM.test(conta) && !FORA.has(conta);
const curta = (impressao: string): string => impressao.replace(/^SHA256:/, "").slice(0, 10);
/** O nome que a própria linha sugere: "meu-bot-admin:Fulano" → "Fulano". */
const sugestao = (comentario: string): string => /^meu-bot-admin:([A-Za-z0-9._-]{1,40})$/.exec(comentario)?.[1] ?? "";

export function mountAcessosCartao(api: AcessosApi, pedirRender: () => void): { ler(): Promise<void>; cartao(): HTMLElement } {
  let v: AcessosVisao | null = null;
  let erro: string | null = null;
  let ocupado: string | null = null;
  /** O botão de tirar/revogar que levou o primeiro clique (o segundo executa). */
  let armado: string | null = null;
  let msg: { text: string; bad: boolean } | null = null;
  /** A chave que está ganhando nome de admin (o campo aparece na linha dela). */
  let nomeando: { conta: string; impressao: string; texto: string } | null = null;

  async function ler(): Promise<void> {
    try { v = await api.adminAcessos(); erro = null; } catch (e) { erro = ipcErrorText(e); }
    pedirRender();
  }
  async function rodar(chave: string, f: () => Promise<AcessosVisao>, ok: string): Promise<void> {
    ocupado = chave; armado = null; msg = null; pedirRender();
    try { v = await f(); msg = { text: ok, bad: false }; }
    catch (e) { msg = { text: `✗ ${ipcErrorText(e)}`, bad: true }; }
    finally { ocupado = null; pedirRender(); }
  }
  /** Botão de dois cliques: o primeiro arma ("Confirmar?"), o segundo roda. */
  function doisCliques(chave: string, rotulo: string, titulo: string, f: () => Promise<AcessosVisao>, ok: string): HTMLButtonElement {
    const b = el("button", "btn btn-ghost btn-small", ocupado === chave ? "…" : armado === chave ? "Confirmar?" : rotulo); b.type = "button"; b.disabled = ocupado !== null; b.title = titulo;
    b.addEventListener("click", () => { if (armado !== chave) { armado = chave; pedirRender(); return; } void rodar(chave, f, ok); });
    return b;
  }
  function botao(rotulo: string, titulo: string, onClick: () => void): HTMLButtonElement {
    const b = el("button", "btn btn-ghost btn-small", rotulo); b.type = "button"; b.disabled = ocupado !== null; b.title = titulo;
    b.addEventListener("click", onClick);
    return b;
  }

  function chave(conta: string, k: ChaveDeAcesso, superAdmin: boolean): HTMLElement {
    const s = el("span", "acessos-chave");
    const id = `${conta}:${k.impressao}`;
    const titulo = `${k.impressao}${k.comentario !== "" ? ` · ${k.comentario}` : ""}`;
    if (k.classe === "voce") { const c = el("span", "contas-selo ok", "você"); c.title = `${titulo} · chave deste Mac`; s.append(c); return s; }
    if (k.classe === "cliente" || k.classe === "entrega") {
      const c = el("span", "contas-selo", k.classe === "cliente" ? "cliente" : "entrega");
      c.title = `${titulo} · ${k.classe === "cliente" ? "o app da pessoa (é o que a linha diz ser)" : "chave de entrega: caixa, ponte ou auditoria (é o que a linha diz ser)"}`;
      s.append(c); return s;
    }
    if (k.classe === "admin" && k.admin !== null) {
      const nome = k.admin;
      const autorizado = k.origem === "root";
      const c = el("span", `contas-selo ${autorizado ? "ok" : "aviso"}`, autorizado ? `admin ${nome}` : `admin ${nome} · sem autorização`);
      c.title = autorizado ? `${titulo} · autorizado por você (arquivo do root; a conta não muda)` : `${titulo} · a chave está no authorized_keys da própria conta, sem autorização sua`;
      s.append(c);
      if (!superAdmin) return s;
      if (!autorizado && autorizavel(conta)) s.append(botao(ocupado === `aut:${id}` ? "…" : "Autorizar", `Passa a chave de ${nome} para o arquivo do root de ${conta}: fica autorizada por você e a conta não consegue mexer`, () => { void rodar(`aut:${id}`, () => api.adminAcessoAutorizar(conta, nome), `✓ ${nome} autorizado em ${conta}.`); }));
      s.append(doisCliques(`rev:${id}`, "Revogar", `Tira a chave de ${nome} de ${conta}. Vale para as próximas entradas; uma sessão já aberta segue até fechar`, () => api.adminAcessoRevogar(conta, nome), `✓ ${nome} não entra mais em ${conta}.`));
      return s;
    }
    const c = el("span", "contas-selo mau", `desconhecida${k.comentario !== "" ? `: ${k.comentario}` : ""} · ${curta(k.impressao)}`);
    c.title = `${titulo} · não é deste Mac nem de um admin que este app conheça`;
    s.append(c);
    if (!superAdmin) return s;
    if (nomeando !== null && nomeando.conta === conta && nomeando.impressao === k.impressao) {
      const n = nomeando;
      const i = el("input") as HTMLInputElement; i.type = "text"; i.maxLength = 40; i.placeholder = "nome do admin"; i.value = n.texto; i.style.width = "130px";
      i.addEventListener("input", () => { n.texto = i.value; });
      const salvar = (): void => { const nome = n.texto.trim(); nomeando = null; void rodar(`nome:${id}`, () => api.adminAcessoReconhecer(conta, k.impressao, nome), `✓ Essa chave agora é do admin ${nome}. Autorize nas boxes em que ele deve entrar e revogue do resto.`); };
      i.addEventListener("keydown", (ev) => { if (ev.key === "Enter") salvar(); if (ev.key === "Escape") { nomeando = null; pedirRender(); } });
      const ok = botao("OK", "Grava o nome neste app", salvar);
      s.append(i, ok);
      setTimeout(() => i.focus(), 0);
    } else {
      s.append(botao("É um admin…", "Dá nome a esta chave: ela passa a aparecer como um admin, que você autoriza ou revoga por box", () => { nomeando = { conta, impressao: k.impressao, texto: sugestao(k.comentario) }; armado = null; pedirRender(); }));
    }
    s.append(doisCliques(`tirar:${id}`, "Tirar", `Tira esta chave de ${conta} (fica uma cópia do arquivo ao lado). Vale para as próximas entradas`, () => api.adminAcessoRemoverChave(conta, k.impressao), `✓ Chave ${curta(k.impressao)} tirada de ${conta}.`));
    return s;
  }

  function cartao(): HTMLElement {
    const c = el("div", "admin-card");
    const topo = el("div", "admin-actions"); topo.append(el("strong", "grow", "Quem entra"));
    const at = botao("Atualizar", "Lê de novo as chaves de cada conta", () => { void ler(); }); topo.append(at);
    c.append(topo);
    c.append(el("p", "hint", "As chaves SSH que abrem cada conta desta máquina. Um admin só entra nas boxes em que você o autorizar; quem tem a chave no root entra em tudo."));
    if (erro !== null) { c.append(el("p", "hint bad-hint", erro)); return c; }
    if (v === null) { c.append(espera("Lendo quem entra em cada conta…")); return c; }
    const visao = v;
    if (visao.senha === true) c.append(el("p", "hint notice-warn", "O SSH desta máquina aceita senha: qualquer um na internet pode ficar tentando adivinhar. Desligue em Preparar máquina › SSH só por chave."));
    if (!visao.superAdmin) c.append(el("p", "hint", "Só o super admin autoriza, revoga e tira chaves."));
    const root = visao.contas.find((x) => x.conta === "root");
    const estranhasNoRoot = root?.chaves.filter((k) => k.classe !== "voce").length ?? 0;
    if (estranhasNoRoot > 0) c.append(el("p", "hint notice-warn", `${estranhasNoRoot === 1 ? "1 chave que não é deste Mac entra" : `${estranhasNoRoot} chaves que não são deste Mac entram`} como root: quem entra como root lê e muda todas as boxes, e nenhuma autorização daqui o limita.`));
    // Por admin: onde ele entra hoje, e o botão que o tira de tudo de uma vez.
    for (const a of visao.admins) {
      const onde = visao.contas.filter((x) => x.chaves.some((k) => k.impressao === a.impressao)).map((x) => x.conta);
      const linha = el("div", "acessos-conta");
      const nome = el("strong", "", `admin ${a.nome}`); nome.title = a.impressao;
      linha.append(nome, el("span", "hint", onde.length === 0 ? "não entra em nenhuma conta desta máquina" : `entra em: ${onde.join(", ")}`));
      if (visao.superAdmin && onde.length > 0) linha.append(doisCliques(`tudo:${a.nome}`, "Revogar de tudo", `Tira a chave de ${a.nome} de todas as contas desta máquina, root incluído`, () => api.adminAcessoRevogar("*", a.nome), `✓ ${a.nome} não entra mais em nenhuma conta desta máquina.`));
      c.append(linha);
    }
    for (const x of visao.contas) {
      const linha = el("div", "acessos-conta");
      linha.append(el("strong", "", x.conta));
      if (x.chaves.length === 0) linha.append(el("span", "hint", "nenhuma chave"));
      for (const k of x.chaves) linha.append(chave(x.conta, k, visao.superAdmin));
      if (visao.superAdmin && autorizavel(x.conta)) {
        const faltam = visao.admins.filter((a) => !x.chaves.some((k) => k.impressao === a.impressao));
        if (faltam.length > 0) {
          const sel = el("select") as HTMLSelectElement; sel.disabled = ocupado !== null; sel.title = `Autoriza um admin a entrar em ${x.conta} (uma linha no arquivo do root desta conta)`;
          const o0 = el("option", "", "Autorizar admin…"); o0.value = ""; sel.append(o0);
          for (const a of faltam) { const o = el("option", "", a.nome); o.value = a.nome; sel.append(o); }
          sel.addEventListener("change", () => { const nome = sel.value; if (nome !== "") void rodar(`aut:${x.conta}:${nome}`, () => api.adminAcessoAutorizar(x.conta, nome), `✓ ${nome} autorizado em ${x.conta}. Mande a ele o código de acesso desta box.`); });
          linha.append(sel);
        }
        if (x.chaves.some((k) => k.classe === "admin" && k.origem === "root")) {
          const cp = botao("Copiar código", `O código de acesso de ${x.conta}: o admin autorizado cola em "Adicionar pessoa" no app dele. Sem segredo: só diz onde a conta fica`, () => {
            void api.adminAcessoCodigo(x.conta).then((r) => navigator.clipboard.writeText(r.codigo)).then(() => { msg = { text: `✓ Código de acesso de ${x.conta} copiado.`, bad: false }; }).catch((e: unknown) => { msg = { text: `✗ ${ipcErrorText(e)}`, bad: true }; }).finally(pedirRender);
          });
          linha.append(cp);
        }
      }
      c.append(linha);
    }
    if (msg !== null) c.append(el("p", `hint ${msg.bad ? "bad-hint" : "audio-ok"}`, msg.text));
    return c;
  }

  return { ler, cartao };
}
