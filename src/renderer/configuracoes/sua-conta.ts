/**
 * Configurações › Sua conta, o desenho: o cartão da conta (avatar, e-mail, Sair), a faixa da licença da conta nesta
 * máquina ("Usar o meu Pro neste bot" / "Tirar"), o cartão "Licença deste bot" em tabela de campos e o cartão "Seus
 * aparelhos", uma linha por aparelho que abre para mostrar os apps. Recebe tudo por parâmetro e não lê o `ctx`: quem
 * junta os dados e repinta é configuracoes.ts, e a bancada desenha a página com dados de exemplo. Os textos e os tons
 * vêm de lib/sua-conta-view.ts e lib/admin-view.ts (puros, testados).
 */
import type { ContaView, LicenseView } from "../../shared/ipc";
import { camposDaLicenca, type AddonRotulo, type CampoDaLicenca } from "../lib/admin-view.js";
import { aparelhoEmPartes, fraseDaLicencaLivre, linhaDoPlanoDaConta, seloDaLicenca } from "../lib/sua-conta-view.js";
import { caminhoDoPlano, fraseDaLicencaDaConta } from "../lib/pro.js";
import { porFoto } from "../lib/conta-menu.js";
import { textoDaPlataforma } from "../lib/plataforma.js";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { faixaDeAviso, selo } from "../admin/pecas.js";
import { avatar, camposEmTabela, cartaoDeLinhas, cartaoSolto, faixaDeDestaque, linhaDeAparelho, medidor } from "./pecas-config.js";

export type ResultadoDoPlano = { ok: true } | { ok: false; erro: string; semVaga?: string[] };

export interface DadosSuaConta {
  /** A conta meu-bot deste Mac; null = ainda lendo. */
  conta: ContaView | null;
  /** A licença da máquina desta janela: undefined = janela deste Mac (não tem), "lendo" = a primeira leitura não voltou, null = backend antigo ou fora do ar. */
  licenca: LicenseView | null | undefined | "lendo";
  /** A janela é de uma máquina (e não deste Mac): só nela a licença da conta se leva e se tira. */
  remoto: boolean;
  /** Como a pessoa chama a máquina desta janela. */
  onde: string;
  addons: readonly AddonRotulo[];
  /** Aparelhos que a pessoa deixou abertos; null = ainda não mexeu (o primeiro abre). */
  abertos: ReadonlySet<string> | null;
  agora?: number;
}
export interface AcoesSuaConta {
  entrar: () => Promise<unknown>;
  cancelar: () => Promise<unknown>;
  sair: () => Promise<unknown>;
  usarDaConta: () => Promise<ResultadoDoPlano>;
  tirarDaConta: () => Promise<ResultadoDoPlano>;
  /** Usar ou tirar deu certo: quem chama relê o plano e repinta. */
  aoMudarPlano: () => void | Promise<void>;
  aoAlternarAparelho: (id: string, aberto: boolean) => void;
}

const botao = (texto: string, classe: string): HTMLButtonElement => { const b = el("button", `btn ${classe}`, texto); b.type = "button"; return b; };
const fileira = (...botoes: HTMLElement[]): HTMLElement => { const a = el("div", "cfg-acoes"); a.append(...botoes); return a; };

/** Um lugar para o erro de uma ação: vazio até falhar, e a falha seguinte troca a anterior. */
function lugarDoErro(): { no: HTMLElement; dizer: (texto: string) => void } {
  const no = el("div", "cfg-erro"); no.hidden = true;
  return { no, dizer: (texto) => { no.hidden = false; no.replaceChildren(faixaDeAviso("erro", texto)); } };
}

/** O cartão de quem ainda não entrou: aguardando o navegador, ou o convite para entrar (com o erro do último login). */
function cartaoDeEntrada(c: ContaView, acoes: AcoesSuaConta): HTMLElement {
  const erro = lugarDoErro();
  if (c.situacao === "entrando") {
    const reabrir = botao("Reabrir o navegador", "btn-ghost");
    reabrir.addEventListener("click", () => { reabrir.disabled = true; void acoes.entrar().catch(() => { reabrir.disabled = false; }); });
    const cancelar = botao("Cancelar", "btn-ghost");
    cancelar.addEventListener("click", () => { void acoes.cancelar().catch(() => undefined); });
    return cartaoSolto(el("strong", "", "Aguardando login…"), el("p", "hint", "Conclua o login na janela do navegador que acabou de abrir."), fileira(reabrir, cancelar));
  }
  const entrar = botao("Continuar com seu navegador", "btn-primary");
  entrar.addEventListener("click", () => { entrar.disabled = true; void acoes.entrar().catch((err: unknown) => { entrar.disabled = false; erro.dizer(`Não consegui abrir o login: ${ipcErrorText(err)}`); }); });
  const cartao = cartaoSolto(el("strong", "", textoDaPlataforma("Você ainda não entrou com sua conta meu-bot neste Mac.")), el("p", "hint", "O login abre no seu navegador e volta para o app sozinho. O plano free continua funcionando sem conta."));
  if (c.situacao === "erro" && c.erro !== null) cartao.append(faixaDeAviso("erro", `O último login não terminou: ${c.erro}`));
  cartao.append(erro.no, fileira(entrar));
  return cartao;
}

/**
 * A licença da conta na máquina desta janela: ela já a usa ("Tirar o Pro deste bot", em dois toques), a conta tem o que
 * levar ("Usar o meu Pro neste bot"), ou nada disso (null: só o que o admin gravou, e a linha do plano vai no cartão).
 */
function faixaDaMaquina(d: DadosSuaConta, acoes: AcoesSuaConta): HTMLElement | null {
  const conta = d.conta?.conta ?? null;
  if (!d.remoto || conta === null) return null;
  const licenca = typeof d.licenca === "object" ? d.licenca : null;
  const erro = lugarDoErro();
  const rodar = (b: HTMLButtonElement, enquanto: string, acao: () => Promise<ResultadoDoPlano>): void => {
    const antes = b.textContent; b.disabled = true; b.textContent = enquanto;
    const falhou = (texto: string): void => { b.disabled = false; b.textContent = antes; erro.dizer(texto); };
    void acao().then(async (r) => {
      if (r.ok) { await acoes.aoMudarPlano(); return; }
      falhou(r.semVaga !== undefined && r.semVaga.length > 0 ? `A sua conta já usa a licença em ${r.semVaga.join(", ")}. Tire de lá primeiro.` : `Não deu certo: ${r.erro}`);
    }, (err: unknown) => falhou(`Não deu certo: ${ipcErrorText(err)}`));
  };
  const titulo = linhaDoPlanoDaConta(conta);
  const caixa = el("div", "cfg-maquina");
  if (licenca?.origem === "conta") {
    const frase = fraseDaLicencaDaConta(d.onde, licenca.avisoRenovacao);
    const tirar = botao("Tirar o Pro deste bot", "btn-ghost");
    tirar.addEventListener("click", () => {
      if (tirar.dataset["confirma"] !== "1") {
        tirar.dataset["confirma"] = "1"; tirar.textContent = "Toque de novo para tirar";
        setTimeout(() => { if (tirar.isConnected && !tirar.disabled) { delete tirar.dataset["confirma"]; tirar.textContent = "Tirar o Pro deste bot"; } }, 5000);
        return;
      }
      rodar(tirar, "Tirando…", acoes.tirarDaConta);
    });
    const faixa = faixaDeDestaque(titulo, frase.texto, [tirar]);
    if (frase.alerta) faixa.classList.add("alerta");
    caixa.append(faixa, erro.no);
    return caixa;
  }
  if (caminhoDoPlano({ remoto: true, conta: conta.licenca, maquinaLimite: conta.maquinaLimite, origem: licenca?.origem }) !== "usar-da-conta") return null;
  const usar = botao(conta.licenca.plan === "pro" ? "Usar o meu Pro neste bot" : "Usar a minha assinatura neste bot", "btn-primary");
  usar.addEventListener("click", () => rodar(usar, "Aplicando…", acoes.usarDaConta));
  caixa.append(faixaDeDestaque(titulo, fraseDaLicencaLivre(d.onde, conta.maquinaLimite ?? 1), [usar]), erro.no);
  return caixa;
}

/** O cartão de quem entrou (avatar, e-mail, nome, selo de admin, Sair) e, logo abaixo, a faixa da máquina e os avisos. */
function blocosDaConta(d: DadosSuaConta, acoes: AcoesSuaConta): HTMLElement[] {
  const c = d.conta;
  if (c === null) return [cartaoSolto(el("p", "hint", "Lendo a conta…"))];
  const conta = c.situacao === "dentro" ? c.conta : null;
  if (conta === null) return [cartaoDeEntrada(c, acoes)];
  const erro = lugarDoErro();
  // A identidade some no modo gravação (`body.gravando .conta-quem`, style.css); o Sair fica.
  const quem = el("div", "conta-quem cfg-conta-quem");
  const foto = avatar(); porFoto(foto, c);
  const textos = el("div", "cfg-conta-textos");
  textos.append(el("strong", "", conta.email));
  const sub = el("p", "cfg-conta-sub");
  if (conta.nome !== null && conta.nome !== "") sub.append(el("span", "", conta.nome));
  if (conta.admin !== null) sub.append(selo("admin"));
  if (sub.childNodes.length > 0) textos.append(sub);
  quem.append(foto, textos);
  const sair = botao("Sair", "btn-ghost");
  sair.addEventListener("click", () => { sair.disabled = true; void acoes.sair().catch((err: unknown) => { sair.disabled = false; erro.dizer(`Não consegui sair: ${ipcErrorText(err)}`); }); });
  const topo = el("div", "cfg-conta-topo");
  topo.append(quem, sair);
  const cartao = cartaoSolto(topo);
  const blocos: HTMLElement[] = [cartao];
  const faixa = faixaDaMaquina(d, acoes);
  // Sem a faixa (janela deste Mac, ou máquina que segue só o que o admin gravou), a linha do plano da conta vai no cartão.
  if (faixa === null) cartao.append(el("p", "hint", `${linhaDoPlanoDaConta(conta)}.${d.remoto ? "" : textoDaPlataforma(" Este Mac usa o plano da conta.")}`));
  else blocos.push(faixa);
  cartao.append(erro.no);
  const este = conta.devices.find((x) => x.este);
  if (este !== undefined && este.status === "pending") {
    const n = conta.licenca.deviceLimit;
    blocos.push(faixaDeAviso("aviso", textoDaPlataforma(`Este Mac aguarda a liberação do admin: a conta já usa ${n} aparelho${n === 1 ? "" : "s"}.`)));
  }
  return blocos;
}

/** O valor de um campo da licença: o plano em negrito com os add-ons em selos, os aparelhos com o medidor e os pedidos. */
function valorDoCampo(c: CampoDaLicenca): (string | Node)[] {
  const texto = c.valor === "-" ? "–" : c.valor;
  if (c.id === "plano") return [el("strong", "", texto), ...(c.selos.length > 0 ? [el("span", "cfg-mais", "+"), ...c.selos.map((s) => selo(s))] : [])];
  if (c.id === "aparelhos") return [el("span", "", texto), ...(c.pct !== null ? [medidor(c.pct)] : []), ...(c.nota !== "" ? [selo(c.nota, "aviso")] : [])];
  return [el("span", c.ok === false ? "cfg-ruim" : "", texto)];
}

/** Os cartões "Licença deste bot" e "Seus aparelhos" (nenhum na janela deste Mac, que não tem licença de máquina). */
function blocosDaLicenca(d: DadosSuaConta, acoes: AcoesSuaConta): HTMLElement[] {
  const view = d.licenca;
  if (view === undefined) return [];
  const agora = d.agora ?? Date.now();
  if (view === "lendo" || view === null) {
    const { raiz, corpo } = cartaoDeLinhas("Licença deste bot");
    const linha = el("div", "cfg-linha");
    linha.append(view === null ? faixaDeAviso("aviso", "A máquina ainda não tem o backend novo: reinstale o backend para ver o plano e os aparelhos.") : el("p", "hint", "Lendo a licença…"));
    corpo.append(linha);
    return [raiz];
  }
  const s = seloDaLicenca(view.license, agora);
  const { raiz: licenca, corpo: campos } = cartaoDeLinhas("Licença deste bot", [el("span", `adm-selo cfg-selo-ponto${s.tom === "neutro" ? "" : ` ${s.tom}`}`, s.texto)]);
  campos.append(camposEmTabela(camposDaLicenca(view, agora, d.addons).map((c) => ({ rotulo: c.rotulo, valor: valorDoCampo(c) }))));
  const { raiz: aparelhos, corpo: lista } = cartaoDeLinhas("Seus aparelhos", [el("span", "cfg-contagem", String(view.devices.length))]);
  if (view.devices.length === 0) { const linha = el("div", "cfg-linha"); linha.append(el("p", "hint", "Nenhum aparelho ainda.")); lista.append(linha); }
  const partes = view.devices.map((x) => aparelhoEmPartes(x, agora));
  const primeiro = partes.find((p) => p.apps.length > 0)?.id;
  for (const p of partes) lista.append(linhaDeAparelho(p, d.abertos === null ? p.id === primeiro : d.abertos.has(p.id), (aberto) => acoes.aoAlternarAparelho(p.id, aberto)));
  return [licenca, aparelhos];
}

/** A página inteira, de cima para baixo. */
export function desenharSuaConta(d: DadosSuaConta, acoes: AcoesSuaConta): HTMLElement[] {
  return [...blocosDaConta(d, acoes), ...blocosDaLicenca(d, acoes)];
}
