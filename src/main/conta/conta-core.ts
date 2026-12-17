/**
 * Conta meu-bot, a parte pura (sem Electron, testável): endereços por canal, o login pendente (state + PKCE, como
 * `pkce()` de src/main/google/google-core.ts), a URL da página, o que a API devolve e o que o app guarda. Tudo que
 * vem da API ou do disco passa por um parse: dado, nunca comando. O lado de fora é conta-api/ (Cloudflare Worker).
 */
import { createHash, randomBytes } from "node:crypto";
import type { Canal } from "../app/variant-core";
import type { ContaAddonPago, ContaAdminDevice, ContaAdminResumo, ContaDaPessoa, VisaoContasAdmin, ContaDevice, ContaInfo, ContaMaquina, ContaOrg, ContaPerfil, AtribuirMaquinaResultado, DiagnosticoLido, DiagnosticoResumo, DiagnosticosDoDevice, UsoCliente, UsoCompartilhadoLido, UsoContaClaude, UsoDetalhe, UsoSoma } from "../../shared/ipc";
import { DEVICE_ID_RE, parseLicense, UUID_RE } from "../licenca/licenca";

/** Página de login e API, por canal: o staging nunca fala com a produção (conta e D1 separados). */
export const URLS: Record<Canal, { auth: string; api: string; console: string }> = {
  estavel: { auth: "https://auth.agentesgrok.com", api: "https://conta.agentesgrok.com", console: "https://console.agentesgrok.com" },
  staging: { auth: "https://auth-staging.agentesgrok.com", api: "https://conta-staging.agentesgrok.com", console: "https://console-staging.agentesgrok.com" },
};
/** Code do deep link e `state`: 32 bytes em base64url (43 caracteres), como TOKEN_RE do Worker. */
export const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const VERIFIER_RE = /^[A-Za-z0-9._~-]{43,128}$/;
/** Quanto tempo o login no navegador pode levar; depois disso o retorno é recusado e a pessoa entra de novo. */
export const LOGIN_PENDENTE_MS = 10 * 60 * 1000;
/** Renova o token de acesso quando faltam menos de 5 min (ele vale 1 h). */
export const RENOVAR_ANTES_MS = 5 * 60 * 1000;

export interface LoginPendente { state: string; verifier: string; challenge: string; em: string }
/** State + PKCE S256 novos para um login. */
export function novoLogin(now: number = Date.now()): LoginPendente {
  const verifier = randomBytes(48).toString("base64url");
  return { state: randomBytes(32).toString("base64url"), verifier, challenge: createHash("sha256").update(verifier).digest("base64url"), em: new Date(now).toISOString() };
}
/** O login pendente gravado em disco (o app pode reabrir no meio): válido se inteiro e com menos de 10 min. */
export function parseLoginPendente(raw: unknown, now: number = Date.now()): LoginPendente | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.state !== "string" || !TOKEN_RE.test(r.state) || typeof r.verifier !== "string" || !VERIFIER_RE.test(r.verifier) || typeof r.challenge !== "string" || !TOKEN_RE.test(r.challenge) || typeof r.em !== "string") return null;
  const em = Date.parse(r.em);
  if (Number.isNaN(em) || now - em > LOGIN_PENDENTE_MS || em > now + 60_000) return null;
  return { state: r.state, verifier: r.verifier, challenge: r.challenge, em: r.em };
}
/** URL da página de login com o que a página devolve no `POST /sessao` (esquema do deep link, state, challenge, app e versão). */
export function urlDeLogin(auth: string, p: { esquema: string; state: string; challenge: string; app: string; versao: string }): string {
  const q = new URLSearchParams({ esquema: p.esquema, state: p.state, challenge: p.challenge, app: p.app, v: p.versao });
  return `${auth}/entrar?${q.toString()}`;
}

/** O que o app guarda cifrado (conta.bin): a sessão e a última cópia da conta. É o mesmo formato que `POST /token` devolve. */
export interface SessaoGuardada { refresh: string; acesso: string; expiraEm: string; conta: ContaInfo; /** Foto do perfil em data URL (a CSP da janela não deixa carregar de fora); null = não buscada ou sem foto. */ fotoLocal: string | null }
/** Teto da foto guardada em data URL; um avatar do Google fica bem abaixo. */
export const FOTO_MAX = 512 * 1024;
export const fotoLocalOk = (v: unknown): v is string => typeof v === "string" && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= FOTO_MAX * 1.4;

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const strOuNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const iso = (v: unknown): string | null => (typeof v === "string" && ISO_RE.test(v) ? v : null);

function parseDevice(raw: unknown): ContaDevice | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  if (id === null || !DEVICE_ID_RE.test(id)) return null;
  const apps: ContaDevice["apps"] = {};
  if (r.apps !== null && typeof r.apps === "object") for (const [k, v] of Object.entries(r.apps as Record<string, unknown>)) { const a = v as Record<string, unknown> | null; if (a !== null && typeof a === "object" && typeof a.version === "string" && typeof a.lastSeen === "string") apps[k] = { version: a.version, lastSeen: a.lastSeen }; }
  return { id, alias: strOuNull(r.alias), name: str(r.name) ?? "", user: str(r.user) ?? "", platform: str(r.platform) ?? "", status: r.status === "pending" ? "pending" : "active", requestedAt: strOuNull(r.requestedAt), firstSeen: str(r.firstSeen) ?? "", lastSeen: str(r.lastSeen) ?? "", apps, este: r.este === true };
}
function parseMaquina(raw: unknown): ContaMaquina | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  if (id === null || !UUID_RE.test(id)) return null;
  const data = (v: unknown): string | null => { const t = strOuNull(v); return t !== null && !Number.isNaN(Date.parse(t)) ? t : null; };
  return { id, apelido: strOuNull(r.apelido), vinculadaPor: str(r.vinculadaPor) ?? "", proAte: data(r.proAte), desvinculadaEm: data(r.desvinculadaEm) };
}
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
function parseOrg(raw: unknown): ContaOrg | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id), slug = str(r.slug), nome = strOuNull(r.nome);
  if (id === null || !UUID_RE.test(id) || slug === null || !SLUG_RE.test(slug) || nome === null) return null;
  const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { id, slug, nome, papel: r.papel === "dona" || r.papel === "admin" ? r.papel : "membro", membros: n(r.membros), assentos: n(r.assentos) };
}
const PROVEDOR_RE = /^(google\.com|password|emailLink)$/;
/** O perfil editável, campo a campo; o que não vier (API antiga) fica null. */
export function parsePerfil(raw: unknown): ContaPerfil {
  const r = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { nomeProprio: strOuNull(r.nomeProprio), sobrenome: strOuNull(r.sobrenome) };
}
/**
 * Por que `parseContaInfo` recusou a resposta (para o log; nunca leva valores, só o nome do campo); null = aceita.
 * Sem isto, um GET /conta recusado deixava a cópia antiga da conta em silêncio (licença velha na tela).
 */
export function motivoContaRecusada(raw: unknown): string | null {
  if (raw === null || typeof raw !== "object") return "o corpo não é um objeto";
  const r = raw as Record<string, unknown>;
  const id = str(r.id), email = str(r.email);
  if (id === null) return "sem o campo id";
  if (!UUID_RE.test(id)) return "id fora do formato uuid v4";
  if (email === null) return "sem o campo email";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "email fora do formato";
  return null;
}
/** `addonsAte` da API: só nome de add-on (`meu-bot-<app>`) com data ISO que se lê; o resto cai fora. */
function parseAddonsAte(raw: unknown): Record<string, string> {
  const ate: Record<string, string> = {};
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return ate;
  for (const [k, v] of Object.entries(raw)) if (/^meu-bot-[a-z0-9-]{1,40}$/.test(k) && typeof v === "string" && !Number.isNaN(Date.parse(v))) ate[k] = v;
  return ate;
}
/**
 * A conta como a API devolve; null se faltar o essencial (id, e-mail). A licença passa pelo mesmo parse da máquina; o
 * `semPrazo` (Pro sem prazo do super admin) é só da licença da conta, então é lido aqui e não no parse da máquina.
 */
export function parseContaInfo(raw: unknown, now: number = Date.now()): ContaInfo | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id), email = str(r.email);
  if (id === null || !UUID_RE.test(id) || email === null || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const foto = strOuNull(r.foto);
  return {
    id, email: email.toLowerCase(), nome: strOuNull(r.nome), nomeLogin: strOuNull(r.nomeLogin), foto: foto !== null && /^https:\/\//.test(foto) ? foto : null,
    perfil: parsePerfil(r.perfil),
    provedores: Array.isArray(r.provedores) ? r.provedores.filter((p): p is string => typeof p === "string" && PROVEDOR_RE.test(p)) : [],
    dadosUso: r.dadosUso !== false,
    admin: r.admin === "super" || r.admin === "admin" ? r.admin : null,
    licenca: { ...parseLicense(r.licenca, now), ...((r.licenca as { semPrazo?: unknown } | null)?.semPrazo === true ? { semPrazo: true as const } : {}) },
    addonsAte: parseAddonsAte(r.addonsAte),
    devices: Array.isArray(r.devices) ? r.devices.map(parseDevice).filter((d): d is ContaDevice => d !== null) : [],
    maquinas: Array.isArray(r.maquinas) ? r.maquinas.map(parseMaquina).filter((m): m is ContaMaquina => m !== null) : [],
    maquinaLimite: typeof r.maquinaLimite === "number" && Number.isInteger(r.maquinaLimite) && r.maquinaLimite >= 1 ? r.maquinaLimite : null,
    pedidos: typeof r.pedidos === "number" && Number.isFinite(r.pedidos) && r.pedidos >= 0 ? Math.floor(r.pedidos) : 0,
    orgs: Array.isArray(r.orgs) ? r.orgs.map(parseOrg).filter((o): o is ContaOrg => o !== null) : [],
  };
}
/** conta-prefs.json (em claro, sobrevive ao "Sair"): o que o app precisa saber antes de ter sessão. Hoje só `dadosUso`. */
export interface ContaPrefs { dadosUso: boolean }
export const parsePrefs = (raw: unknown): ContaPrefs => ({ dadosUso: !(raw !== null && typeof raw === "object" && (raw as Record<string, unknown>).dadosUso === false) });
/** Resposta do `POST /token` (grant code ou refresh) e o conteúdo de conta.bin: os dois têm o mesmo formato. */
export function parseSessao(raw: unknown, now: number = Date.now()): SessaoGuardada | null {
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const refresh = str(r.refresh), acesso = str(r.acesso), expiraEm = iso(r.expiraEm);
  if (refresh === null || !TOKEN_RE.test(refresh) || acesso === null || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(acesso) || expiraEm === null) return null;
  const conta = parseContaInfo(r.conta, now);
  if (conta === null) return null;
  return { refresh, acesso, expiraEm, conta, fotoLocal: fotoLocalOk(r.fotoLocal) ? r.fotoLocal : null };
}
/** O token de acesso está perto de vencer (ou a data não é legível): renova antes de usar. */
export function deveRenovar(expiraEm: string, now: number = Date.now()): boolean {
  const t = Date.parse(expiraEm);
  return Number.isNaN(t) || t - now < RENOVAR_ANTES_MS;
}
/** Texto do erro de uma resposta da API para a tela: o `erro` do corpo quando há, senão o status. */
export function erroDaApi(status: number, corpo: unknown): string {
  const e = corpo !== null && typeof corpo === "object" ? (corpo as Record<string, unknown>).erro : undefined;
  if (typeof e === "string" && e.trim() !== "") return e.trim().slice(0, 200);
  return status === 429 ? "muitas tentativas; espere um minuto" : status >= 500 ? `a API da conta respondeu ${status}` : `pedido recusado (${status})`;
}
/** O que liga a máquina de uma pessoa à conta dela (meu-bot-admin-gestao); cada pista pode faltar. */
export interface PistasDaConta { maquina: string | null; id: string | null; email: string | null }
/** `GET /admin/conta?…` com as pistas que valem; null sem nenhuma (não há o que perguntar à API). */
export function rotaDaContaAdmin(p: PistasDaConta): string | null {
  const q = new URLSearchParams();
  if (p.maquina !== null && UUID_RE.test(p.maquina)) q.set("maquina", p.maquina);
  if (p.id !== null && UUID_RE.test(p.id)) q.set("id", p.id);
  if (p.email !== null && /^[^\s@]{1,100}@[^\s@]{1,100}\.[^\s@]{1,50}$/.test(p.email.trim())) q.set("email", p.email.trim().toLowerCase());
  const s = q.toString();
  return s === "" ? null : `/admin/conta?${s}`;
}
/** A resposta de `GET /admin/conta` para a tela. Vem da API: passa pelo mesmo parse da conta do próprio app. */
export function parseContaDoAdmin(status: number, corpo: unknown, now: number = Date.now()): ContaDaPessoa {
  const r = corpo !== null && typeof corpo === "object" ? (corpo as Record<string, unknown>) : null;
  // 404 sem `semConta` é a própria rota que não existe (API publicada antes dela), não uma conta que falta.
  if (status === 404) return r?.semConta === true ? { estado: "nao-achada" } : { estado: "sem-resposta", motivo: "a API da conta ainda não tem esta leitura (aguarda publicação)" };
  const conta = status === 200 && r !== null ? parseContaInfo(r.conta, now) : null;
  const por = r?.achadaPor;
  if (conta === null || (por !== "maquina" && por !== "id" && por !== "email")) return { estado: "sem-resposta", motivo: status === 200 ? "a API da conta respondeu fora do formato" : erroDaApi(status, corpo) };
  const c = r!.conta as Record<string, unknown>;
  const extras = c.maquinaExtras;
  const addonsPagos: ContaAddonPago[] = (Array.isArray(c.assinaturas) ? c.assinaturas : []).flatMap((a: unknown): ContaAddonPago[] => {
    if (a === null || typeof a !== "object") return [];
    const x = a as Record<string, unknown>;
    // Só add-on em andamento: o Pro (produto null) já está na licença e a máquina extra na contagem de máquinas.
    if (x.status !== "ACTIVE" || typeof x.produto !== "string" || !/^meu-bot-[a-z0-9-]{1,40}$/.test(x.produto)) return [];
    return [{ produto: x.produto, valeAte: iso(x.valeAte) }];
  });
  const cortesias = c.maquinaCortesias;
  return { estado: "ok", conta, maquinaExtras: typeof extras === "number" && Number.isInteger(extras) && extras >= 0 ? extras : 0, maquinaCortesias: typeof cortesias === "number" && Number.isInteger(cortesias) && cortesias >= 0 ? cortesias : 0, addonsPagos, achadaPor: por, lidaEm: new Date(now).toISOString(), ...(r!.atribuida === true ? { atribuida: true } : {}) };
}
/** 401 da API: a sessão não vale mais (vencida, revogada, conta apagada): o app sai sozinho e pede para entrar de novo. */
export const sessaoAcabou = (status: number): boolean => status === 401;
/** Retorno do deep link confere com o login pendente? (state igual: o code é de outro login ou de outro app senão.) */
export const retornoConfere = (pendente: LoginPendente | null, state: string): boolean => pendente !== null && pendente.state === state;
/**
 * Para onde vai um retorno de login que chegou pelo esquema do app. O meu-bot-admin-gestao pode ter dois logins em
 * curso, o da conta (produção) e o do staging (conta-staging.ts), e o link de retorno não diz de qual ambiente veio:
 * quem decide é o `state`. Sem casar com o do staging, segue o caminho de sempre (que recusa o que não é dele).
 */
export const destinoDoRetorno = (state: string, pendenteStaging: LoginPendente | null): "staging" | "conta" => (retornoConfere(pendenteStaging, state) ? "staging" : "conta");

/**
 * Quem abre o meu-bot-admin-gestao: só conta com papel de admin ou super admin. "sem-conta": ninguém entrou (o seletor
 * mostra o cartão de login); "sem-papel": entrou uma conta comum, que não vê as pessoas nem abre máquina.
 */
export type AcessoGestao = "ok" | "sem-conta" | "sem-papel";
export function acessoGestao(conta: { admin: "super" | "admin" | null } | null): AcessoGestao {
  if (conta === null) return "sem-conta";
  return conta.admin === "super" || conta.admin === "admin" ? "ok" : "sem-papel";
}
/**
 * O papel que vale na hora de abrir uma máquina pelo Gestão: o que o servidor confirmou agora; sem resposta (este Mac
 * sem internet, API fora), o último confirmado, que é o guardado na sessão. O suporte não para por uma queda da API, e
 * quem foi rebaixado perde o acesso na primeira conferência que chegar ao servidor.
 */
export function papelParaGestao<P extends "super" | "admin" | null>(confirmado: { admin: P } | null, guardado: { admin: P } | null): { admin: P } | null {
  return confirmado ?? guardado;
}
export const SEM_PAPEL_GESTAO = "Esta conta não tem acesso à gestão: só admin ou super admin. Saia e entre com uma conta de admin.";

/**
 * Quem abre máquina neste app, pela conta. O meu-bot-admin-gestao: a regra de `acessoGestao`. App de máquina fixa
 * (o Claude Code Compartilhado), igual no de teste e no de produção (decisão do dono, 10 dez 2026): super admin, ou
 * quem tem o add-on do app na licença (pago ou de cortesia do admin); sem ele, "sem-addon", e o app leva ao pagamento.
 * `addon` é o add-on que é a razão do app (caps.addon); sem add-on, não há portão. Os outros apps: "ok".
 */
export type AcessoDoApp = AcessoGestao | "sem-addon";
export interface ContaParaAcesso { admin: "super" | "admin" | null; licenca?: { produtos: readonly string[] } }
export function acessoDoApp(app: { supportAdmin: boolean; maquinaFixa: string | null; addon?: string | null }, conta: ContaParaAcesso | null): AcessoDoApp {
  if (app.supportAdmin) return acessoGestao(conta);
  if (app.maquinaFixa === null) return "ok";
  if (conta === null) return "sem-conta";
  if (conta.admin === "super") return "ok";
  const addon = app.addon ?? null;
  return addon === null || (conta.licenca?.produtos ?? []).includes(addon) ? "ok" : "sem-addon";
}
/** O aviso para a conta sem o add-on: o pagamento abre no navegador e o app libera sozinho quando ele chega. */
export const SEM_ADDON_COMPARTILHADO = "Esta conta ainda não tem o Claude Code Compartilhado. A página de pagamento abriu no seu navegador: assim que o pagamento for confirmado, o app libera sozinho. Fechou a página sem pagar? Use o botão abaixo. Para entrar com outra conta, use Sair no menu da conta.";
/**
 * O cartão de assinatura do seletor para a conta sem o add-on do app (no lugar do aviso em texto). O preço tem de ser
 * o do catálogo de produção da conta-api (ABACATEPAY_ADDONS em conta-api/wrangler.toml): o teste confere os dois.
 */
export interface OfertaDoApp { nome: string; titulo: string; centavos: number; itens: readonly string[] }
export const OFERTAS_DOS_APPS: Readonly<Record<string, OfertaDoApp>> = {
  "meu-bot-compartilhado": {
    nome: "Claude Code Compartilhado",
    titulo: "Seu Claude Code pronto na nuvem",
    centavos: 24900,
    itens: [
      "Abre direto numa máquina na nuvem: nada para instalar nem configurar",
      "O Claude Code responde por um rodízio de contas do Claude, que é de todos os participantes",
      "Além da assinatura, você entra com uma conta do Claude sua (Pro, Max ou Team): ela atende todos",
      "Cartão ou Pix, e o app libera sozinho quando o pagamento chega",
    ],
  },
};
export const precoPorMes = (centavos: number): string => `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: centavos % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
/** O cartão como o seletor o recebe: só para a conta sem o add-on, e para um add-on com oferta; null = sem cartão. */
export interface OfertaNaTela { nome: string; titulo: string; preco: string; itens: string[] }
export function ofertaDoAcesso(addon: string | null, acesso: AcessoDoApp): OfertaNaTela | null {
  const o = addon === null || acesso !== "sem-addon" ? undefined : OFERTAS_DOS_APPS[addon];
  return o === undefined ? null : { nome: o.nome, titulo: o.titulo, preco: precoPorMes(o.centavos), itens: [...o.itens] };
}
/** Reabrir o pagamento pelo botão do cartão: só com a conta sem o add-on; o motivo da recusa, senão. */
export const recusaReabrirPagamento = (addon: string | null, acesso: AcessoDoApp): string | null =>
  addon === null || acesso !== "sem-addon" ? "esta conta já tem acesso; não há o que pagar" : null;
/** O aviso quando o pagamento não abriu: o motivo e o outro caminho. */
export const pagamentoNaoAbriu = (erro: string): string => `Esta conta ainda não tem o Claude Code Compartilhado, e não consegui abrir a página de pagamento (${erro}). Feche e abra o app para tentar de novo, ou assine pelo console.`;
/**
 * O que fazer com a espera do pagamento, a cada vez que o seletor aparece (`podeAbrirCheckout`) ou que a espera relê
 * a conta (sem abrir o checkout de novo). Puro, testado:
 * - sem o add-on: abre o checkout se ainda não abriu nesta espera (e se pode) e começa a esperar, se não esperava;
 * - com o portão aberto ou a conta fora: para a espera e zera o "checkout aberto" (outra conta sem o add-on, na mesma
 *   sessão, recebe o checkout de novo); se a espera terminou porque o add-on chegou, abre a máquina.
 */
export interface EstadoDoPagamento { checkoutAberto: boolean; esperando: boolean }
export interface PassoDoPagamento { abrirCheckout: boolean; esperar: boolean; parar: boolean; abrirMaquina: boolean }
export function passoDoPagamento(acesso: AcessoDoApp, temAddon: boolean, e: EstadoDoPagamento, podeAbrirCheckout: boolean): PassoDoPagamento {
  if (temAddon && acesso === "sem-addon") return { abrirCheckout: podeAbrirCheckout && !e.checkoutAberto, esperar: !e.esperando, parar: false, abrirMaquina: false };
  return { abrirCheckout: false, esperar: false, parar: e.esperando || e.checkoutAberto, abrirMaquina: e.esperando && acesso === "ok" };
}
/** O texto que o seletor mostra para cada portão fechado; null quando não há o que dizer (aberto, ou sem conta: o login). */
export const avisoDoAcesso = (a: AcessoDoApp): string | null => (a === "sem-papel" ? SEM_PAPEL_GESTAO : a === "sem-addon" ? SEM_ADDON_COMPARTILHADO : null);


/** O e-mail de uma conta, como a gestão o digita: aparado e minúsculo; null se não tem a forma de um e-mail. */
export function emailDeConta(v: unknown): string | null {
  const t = typeof v === "string" ? v.trim().toLowerCase() : "";
  return /^[^\s@]{1,100}@[^\s@]{1,100}\.[^\s@]{1,50}$/.test(t) ? t : null;
}
/** A resposta de `POST|DELETE /admin/maquinas/:id/conta` para a tela da gestão. */
export function parseAtribuicao(status: number, corpo: unknown): AtribuirMaquinaResultado {
  const r = corpo !== null && typeof corpo === "object" ? (corpo as Record<string, unknown>) : null;
  if (status === 200) {
    const c = r?.conta !== null && typeof r?.conta === "object" ? (r.conta as Record<string, unknown>) : null;
    return { ok: true, conta: c !== null && typeof c.email === "string" ? { email: c.email, nome: typeof c.nome === "string" && c.nome !== "" ? c.nome : null } : null };
  }
  // 404 sem texto de erro, ou "rota desconhecida", é a rota que ainda não existe na API publicada.
  if (status === 404 && (typeof r?.erro !== "string" || r.erro === "rota desconhecida")) return { ok: false, erro: "a API da conta ainda não tem a atribuição de máquina (aguarda publicação)" };
  return { ok: false, erro: erroDaApi(status, corpo) };
}

// ---- Janela Contas do meu-bot-admin-gestao: a lista do admin (GET /admin/visao) reduzida ao que a tela usa.

/** O selo do plano pela origem do Pro (`origemDoPro` da visão), como o console mostra (ROTULO_ORIGEM_PRO, admin-core.js). */
const ROTULO_ORIGEM_PRO: Record<string, string> = { pago: "Pro pago", cortesia: "Pro cortesia", teste: "Pro em teste", organizacao: "Pro pela organização", super: "Pro", admin: "Pro (ajuste do admin)" };
const ID_CONTA_RE = /^[A-Za-z0-9-]{1,40}$/;
/** O caminho do console que abre a ficha de uma conta (`/account/plan/<id>`); null se o id não tem o formato. */
export function caminhoDaFicha(contaId: unknown): string | null {
  return typeof contaId === "string" && ID_CONTA_RE.test(contaId) ? `/account/plan/${contaId}` : null;
}
function parseDeviceDoAdmin(raw: unknown): ContaAdminDevice | null {
  if (raw === null || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.id !== "string" || d.id === "") return null;
  const texto = (v: unknown): string => (typeof v === "string" ? v.slice(0, 120) : "");
  const apps = d.apps !== null && typeof d.apps === "object" ? Object.entries(d.apps as Record<string, unknown>).flatMap(([nome, x]) => { const v = x !== null && typeof x === "object" ? (x as Record<string, unknown>).version : null; return typeof v === "string" ? [`${nome.slice(0, 60)} ${v.slice(0, 40)}`] : []; }).join(", ") : "";
  return { id: d.id.slice(0, 40), name: texto(d.name), platform: texto(d.platform), user: texto(d.user), status: d.status === "pending" ? "pending" : "active", lastSeen: iso(d.lastSeen), apps, diagnostico: parseResumoDiagnostico(d.diagnostico) };
}
const curto = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
/** O resumo do diagnóstico de um device na visão; API de antes dele (sem o campo) ou device que nunca mandou: null. */
function parseResumoDiagnostico(raw: unknown): DiagnosticoResumo | null {
  if (raw === null || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  return { em: iso(d.em), app: curto(d.app, 40), versao: curto(d.versao, 40), wsl: typeof d.wsl === "string" && d.wsl !== "" ? d.wsl.slice(0, 40) : null, preparoOk: typeof d.preparoOk === "boolean" ? d.preparoOk : null, erros: typeof d.erros === "number" && Number.isFinite(d.erros) && d.erros > 0 ? Math.floor(d.erros) : 0 };
}
/** O caminho da API que lê o diagnóstico de um device de uma conta; null se algum id não tem o formato. */
export function rotaDoDiagnostico(contaId: unknown, deviceId: unknown): string | null {
  if (typeof contaId !== "string" || !ID_CONTA_RE.test(contaId) || typeof deviceId !== "string" || !DEVICE_ID_RE.test(deviceId)) return null;
  return `/admin/contas/${contaId}/devices/${deviceId}/diagnostico`;
}
const LINHAS_DIAG = 40, LINHA_DIAG = 300;
const linhasDiag = (v: unknown): string[] => (Array.isArray(v) ? v.filter((l): l is string => typeof l === "string" && l !== "").slice(-LINHAS_DIAG).map((l) => l.slice(0, LINHA_DIAG)) : []);
/**
 * A resposta de `GET /admin/contas/:id/devices/:device/diagnostico` para a janela Contas. O Worker já saneou o que o
 * app mandou; aqui o conteúdo é tratado de novo como dado de fora: só texto curto e listas cortadas chegam à tela.
 */
export function parseDiagnosticosDoAdmin(status: number, corpo: unknown): DiagnosticosDoDevice {
  if (status === 404) return { estado: "sem-resposta", motivo: "a API da conta ainda não tem o diagnóstico (site de antes dele)" };
  if (status !== 200) return { estado: "sem-resposta", motivo: status === 403 ? "esta conta não é de admin" : erroDaApi(status, corpo) };
  const r = corpo !== null && typeof corpo === "object" ? (corpo as Record<string, unknown>) : null;
  if (r === null || !Array.isArray(r.diagnosticos)) return { estado: "sem-resposta", motivo: "a API da conta respondeu fora do formato" };
  const diagnosticos = r.diagnosticos.flatMap((x: unknown): DiagnosticoLido[] => {
    if (x === null || typeof x !== "object") return [];
    const l = x as Record<string, unknown>;
    const c = l.corpo !== null && typeof l.corpo === "object" ? (l.corpo as Record<string, unknown>) : {};
    const w = c.wsl !== null && typeof c.wsl === "object" ? (c.wsl as Record<string, unknown>) : null;
    const p = w !== null && w.preparo !== null && typeof w.preparo === "object" ? (w.preparo as Record<string, unknown>) : null;
    const erro = p === null ? "" : curto(p.erro, LINHA_DIAG), atualizacao = curto(c.atualizacao, LINHA_DIAG);
    const pt = c.ponte !== null && typeof c.ponte === "object" ? (c.ponte as Record<string, unknown>) : null;
    const erroPonte = pt === null ? "" : curto(pt.erro, LINHA_DIAG);
    return [{
      app: curto(l.app, 40), em: iso(l.em), versao: curto(c.versao, 40), commit: curto(c.commit, 40), origem: curto(c.origem, 40), plataforma: curto(c.plataforma, 20), arch: curto(c.arch, 20), so: curto(c.so, 80), empacotado: c.empacotado !== false,
      wsl: w === null || typeof w.estado !== "string" ? null : { estado: w.estado.slice(0, 40), texto: curto(w.texto, LINHA_DIAG), preparo: p === null || typeof p.ok !== "boolean" ? null : { ok: p.ok, estado: curto(p.estado, 40), erro: erro === "" ? null : erro, log: linhasDiag(p.log) } },
      ponte: pt === null || typeof pt.fase !== "string" ? null : { fase: pt.fase.slice(0, 20), acesso: pt.acesso === "completo" ? "completo" : "pasta", pasta: pt.pasta === true, detalhe: curto(pt.detalhe, LINHA_DIAG), erro: erroPonte === "" ? null : erroPonte, log: linhasDiag(pt.log) },
      atualizacao: atualizacao === "" ? null : atualizacao, erros: linhasDiag(c.erros), ambiente: linhasDiag(c.ambiente),
    }];
  });
  return { estado: "ok", diagnosticos };
}
/** Os períodos que a API do uso aceita; qualquer outro pedido vira 7 dias. */
export const PERIODOS_DO_USO: readonly number[] = [1, 7, 30];
export const rotaDoUsoCompartilhado = (dias: unknown): string => `/admin/uso-compartilhado?dias=${typeof dias === "number" && PERIODOS_DO_USO.includes(dias) ? dias : 7}`;
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
const USO_CLIENTES = 200, USO_DETALHE = 1500, USO_CONTAS = 40, USO_DIAS = 31;
/** Um e-mail que cabe numa linha da tela; o que não tem essa forma não chega à janela. */
const EMAIL_DA_CONTA_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,120}$/;
const qtd = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const umDia = (v: unknown): string => (typeof v === "string" && DIA_RE.test(v) ? v : "");
const pctOuNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : null);
const solto = (v: unknown): Record<string, unknown> => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const somaDoUso = (o: Record<string, unknown>): UsoSoma => ({ pedidos: qtd(o.pedidos), entrada: qtd(o.entrada), cacheEscrita: qtd(o.cacheEscrita), cacheLeitura: qtd(o.cacheLeitura), saida: qtd(o.saida), peso: qtd(o.peso) });
/**
 * A resposta de `GET /admin/uso-compartilhado` para a janela Contas. Dado de fora: só número finito, dia no formato,
 * texto cortado e listas com teto chegam à tela. São só quantidades; a rota não devolve conteúdo de conversa.
 */
export function parseUsoCompartilhado(status: number, corpo: unknown, agora: number = Date.now()): UsoCompartilhadoLido {
  if (status === 404) return { estado: "sem-resposta", motivo: "a API da conta ainda não tem o uso do compartilhado (site de antes dele)" };
  if (status !== 200) return { estado: "sem-resposta", motivo: status === 403 ? "só o super admin vê o uso do compartilhado" : erroDaApi(status, corpo) };
  const r = corpo !== null && typeof corpo === "object" && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null;
  if (r === null || !Array.isArray(r.clientes) || !Array.isArray(r.contas)) return { estado: "sem-resposta", motivo: "a API da conta respondeu fora do formato" };
  const total = solto(r.total), outros = solto(r.outros);
  const clientes = r.clientes.slice(0, USO_CLIENTES).flatMap((x: unknown): UsoCliente[] => {
    const c = solto(x), usuario = curto(c.usuario, 40);
    if (usuario === "") return [];
    const ct = solto(c.conta), id = curto(ct.id, 40), nome = curto(ct.nome, 120);
    return [{
      ...somaDoUso(c), usuario, estado: curto(c.estado, 20),
      conta: id === "" || !ID_CONTA_RE.test(id) ? null : { id, nome: nome === "" ? null : nome, email: curto(ct.email, 200) },
      fatia: Math.min(1, qtd(c.fatia)), limites: qtd(c.limites), semLeitura: qtd(c.semLeitura), ultimaEm: iso(c.ultimaEm),
      porDia: (Array.isArray(c.porDia) ? c.porDia : []).slice(0, USO_DIAS).map((p: unknown) => { const o = solto(p); return { dia: umDia(o.dia), peso: qtd(o.peso), pedidos: qtd(o.pedidos) }; }),
      detalhe: (Array.isArray(c.detalhe) ? c.detalhe : []).slice(0, USO_DETALHE).map((d: unknown): UsoDetalhe => { const o = solto(d); return { ...somaDoUso(o), dia: umDia(o.dia), contaClaude: curto(o.contaClaude, 40), modelo: curto(o.modelo, 80) }; }),
    }];
  });
  const contas = r.contas.slice(0, USO_CONTAS).flatMap((x: unknown): UsoContaClaude[] => {
    const o = solto(x), id = curto(o.id, 40);
    const numero = typeof o.numero === "number" && Number.isInteger(o.numero) && o.numero >= 1 && o.numero <= 999 ? o.numero : null;
    const email = typeof o.email === "string" && EMAIL_DA_CONTA_RE.test(o.email) ? o.email : null;
    return id === "" ? [] : [{ id, rotulo: curto(o.rotulo, 80), sessaoPct: pctOuNull(o.sessaoPct), semanalPct: pctOuNull(o.semanalPct), estado: curto(o.estado, 20), vistoEm: iso(o.vistoEm), numero, email, ativa: typeof o.ativa === "boolean" ? o.ativa : null }];
  });
  return {
    estado: "ok", lidoEm: new Date(agora).toISOString(),
    uso: {
      maquina: curto(r.maquina, 60), dias: PERIODOS_DO_USO.includes(r.dias as number) ? (r.dias as number) : 7, desde: umDia(r.desde), ate: umDia(r.ate), recebidoEm: iso(r.recebidoEm),
      contas, clientes,
      total: { ...somaDoUso(total), limites: qtd(total.limites), semLeitura: qtd(total.semLeitura) },
      outros: { ...somaDoUso(outros), usuarios: qtd(outros.usuarios), fatia: Math.min(1, qtd(outros.fatia)), limites: qtd(outros.limites), semLeitura: qtd(outros.semLeitura), ultimaEm: iso(outros.ultimaEm) },
    },
  };
}
/**
 * A resposta de `GET /admin/visao` para a janela Contas. Dado, nunca comando: conta sem id ou e-mail é pulada, texto é
 * cortado, e `maquinasIds` só aceita uuid (API de antes deles: lista vazia, e a janela segue sem casar com o suporte).
 */
export function parseVisaoAdmin(status: number, corpo: unknown, ambiente: Canal, agora: number = Date.now()): VisaoContasAdmin {
  const r = corpo !== null && typeof corpo === "object" ? (corpo as Record<string, unknown>) : null;
  if (status !== 200) return { estado: "sem-resposta", motivo: status === 403 ? "esta conta não é de admin" : erroDaApi(status, corpo) };
  if (r === null || !Array.isArray(r.contas)) return { estado: "sem-resposta", motivo: "a API da conta respondeu fora do formato" };
  const contas = r.contas.flatMap((x: unknown): ContaAdminResumo[] => {
    if (x === null || typeof x !== "object") return [];
    const c = x as Record<string, unknown>;
    if (typeof c.id !== "string" || !ID_CONTA_RE.test(c.id) || typeof c.email !== "string" || c.email === "") return [];
    const lic = c.licenca !== null && typeof c.licenca === "object" ? (c.licenca as Record<string, unknown>) : {};
    const origem = typeof c.origemDoPro === "string" ? ROTULO_ORIGEM_PRO[c.origemDoPro] : undefined;
    const admin = c.admin === "super" ? "super" : c.admin === "admin" ? "admin" : null;
    const numero = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    return [{
      id: c.id, email: c.email.slice(0, 200), nome: typeof c.nome === "string" && c.nome.trim() !== "" ? c.nome.trim().slice(0, 120) : null,
      plano: origem ?? (lic.plan === "pro" ? "Pro" : "Free"), admin, criadaEm: iso(c.criadaEm) ?? "",
      devices: (Array.isArray(c.devices) ? c.devices : []).flatMap((d: unknown) => { const p = parseDeviceDoAdmin(d); return p === null ? [] : [p]; }),
      // O super admin não tem limite de devices (Pro sem prazo): o número gravado não diz nada.
      deviceLimit: admin === "super" || typeof lic.deviceLimit !== "number" ? null : numero(lic.deviceLimit),
      maquinas: numero(c.maquinas), maquinasIds: (Array.isArray(c.maquinasIds) ? c.maquinasIds : []).filter((m: unknown): m is string => typeof m === "string" && UUID_RE.test(m)), pedidos: numero(c.pedidos),
    }];
  });
  return { estado: "ok", contas, lidaEm: new Date(agora).toISOString(), ambiente, pessoas: [] };
}
