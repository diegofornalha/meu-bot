/**
 * Acesso de uma conta à máquina que um app abre direto (parte pura): quem tem direito, o que o app da pessoa lê e o que
 * o provisionador da máquina tem de fazer. As rotas (rotas/acessos.ts) só leem o banco e chamam estas funções.
 *
 * O caminho: o app gera uma chave no computador da pessoa e manda a parte pública; quando a conta tem direito, o
 * provisionador (serviço root na máquina) cria o usuário Linux dela, grava a chave e devolve endereço, porta, usuário e
 * chave do host; o app monta o alias no ~/.ssh/config e abre. Quem perde o direito é suspenso depois de uma carência.
 */

/** As máquinas a que se pede acesso por aqui, pelo alias da ficha do app, e o add-on que dá direito a cada uma. */
export const MAQUINAS_DE_ACESSO: Readonly<Record<string, { addon: string }>> = {
  "meu-box-compartilhado": { addon: "meu-bot-compartilhado" },
};
export const maquinaDeAcesso = (x: unknown): string | null => (typeof x === "string" && Object.hasOwn(MAQUINAS_DE_ACESSO, x) ? x : null);

/** Quantos computadores da mesma conta podem ter chave na máquina. */
export const CHAVES_POR_ACESSO = 5;
/** Quanto tempo a conta que perdeu o direito ainda entra, antes de o provisionador suspender o usuário dela. */
export const CARENCIA_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * A chave pública que o app manda: só `ssh-ed25519`, com o corpo no tamanho exato (51 bytes em base64 = 68 caracteres),
 * e devolvida sem o comentário (o provisionador põe o dele). O corpo decodificado tem de começar pelo nome do tipo,
 * como o OpenSSH grava: o que não for uma chave ed25519 de verdade não chega à máquina.
 */
export function chavePublica(x: unknown): string | null {
  if (typeof x !== "string" || x.length > 200) return null;
  const m = /^ssh-ed25519 ([A-Za-z0-9+/]{68})(?: [\w@.:-]{0,80})?$/.exec(x.trim());
  if (m === null) return null;
  let bin: string;
  try { bin = atob(m[1]!); } catch { return null; }
  if (bin.length !== 51 || bin.slice(0, 19) !== "\u0000\u0000\u0000\u000bssh-ed25519\u0000\u0000\u0000 ") return null;
  return `ssh-ed25519 ${m[1]!}`;
}

export type Canal = "producao" | "staging";
export type Papel = "super" | "admin" | null;
/**
 * A conta tem direito ao acesso? O super admin, ou quem tem o add-on da máquina na licença em vigor (pago em dia, ou
 * liberado pelo dono). Igual no staging e na produção (decisão do dono, 10 dez 2026: no staging a compra de teste
 * prova o fluxo inteiro, do pagamento à máquina). `canal` fica para o texto do app.
 */
export function temDireito(p: { canal: Canal; papel: Papel; produtos: readonly string[]; maquina: string }): boolean {
  const m = MAQUINAS_DE_ACESSO[p.maquina];
  if (m === undefined) return false;
  return p.papel === "super" || p.produtos.includes(m.addon);
}
/**
 * A conta própria no rodízio do Claude Code Compartilhado (decisão do dono, 12 dez 2026): quem participa entra com uma
 * conta do Claude dele, que passa a atender todos. Quem tem o add-on por cortesia válida é dispensado até o prazo dela;
 * o super admin (a máquina é dele) nunca é exigido; os demais são. `cortesiaAte` é o prazo da cortesia do add-on desta
 * máquina (o mais longo entre as que valem), ou null. A máquina só aplica isto com a exigência ligada nela.
 *
 * `tiraContas` (decisão do dono, 15 dez 2026): o super admin tira uma conta do rodízio pelo próprio app, sem passar pelo
 * meu-bot-admin. Só ele leva a marca, e quem obedece é o Claude Code Global da máquina; nos demais o campo nem vai.
 */
export interface RegraDoRodizio { exige: boolean; cortesiaAte: string | null; tiraContas?: true }
export function regraDoRodizio(p: { superAdmin: boolean; cortesiaAte: string | null; agoraMs: number }): RegraDoRodizio {
  if (p.superAdmin) return { exige: false, cortesiaAte: null, tiraContas: true };
  const t = p.cortesiaAte === null ? NaN : Date.parse(p.cortesiaAte);
  if (Number.isFinite(t) && t > p.agoraMs) return { exige: false, cortesiaAte: new Date(t).toISOString() };
  return { exige: true, cortesiaAte: null };
}
/** O nome de usuário que a máquina devolveu para um acesso (a box da conta): só ele vira chave nas regras. */
export const USUARIO_DE_ACESSO_RE = /^[a-z_][a-z0-9_-]{0,31}$/;

/** O que o app mostra a quem não tem direito: falta o add-on (nos dois ambientes). */
export const semDireito = (_canal: Canal): "sem-addon" => "sem-addon";

export type EstadoGravado = "pedido" | "pronto" | "sem-vaga" | "suspenso";
export const estadoGravado = (x: unknown): EstadoGravado => (x === "pronto" || x === "sem-vaga" || x === "suspenso" ? x : "pedido");
export interface AcessoBase { estado: EstadoGravado; usuario: string | null; endereco: string | null; porta: number | null; portaBackend: number | null; chaveHost: string | null; semDireitoDesde: string | null }
/** Os dados para conectar, só quando estão todos lá. */
export interface Conexao { endereco: string; porta: number; usuario: string; chaveHost: string; portaBackend: number }
export function conexaoDe(a: AcessoBase): Conexao | null {
  return a.usuario !== null && a.endereco !== null && a.porta !== null && a.chaveHost !== null && a.portaBackend !== null ? { endereco: a.endereco, porta: a.porta, usuario: a.usuario, chaveHost: a.chaveHost, portaBackend: a.portaBackend } : null;
}

/**
 * O que o app da pessoa lê (GET /conta/acesso):
 * - `sem-pedido`: este computador ainda não mandou a chave.
 * - `sem-permissao` (staging) / `sem-addon` (produção): a conta não tem direito.
 * - `aguardando`: pedido feito, o provisionador ainda não gravou a chave deste computador.
 * - `sem-vaga`: a máquina está cheia; o pedido fica na fila.
 * - `suspenso`: a conta perdeu o direito e a carência passou.
 * - `pronto`: com os dados para conectar.
 */
export type EstadoDoApp = { estado: "sem-pedido" | "sem-permissao" | "sem-addon" | "aguardando" | "sem-vaga" | "suspenso" } | ({ estado: "pronto" } & Conexao);
export function estadoParaOApp(p: { canal: Canal; direito: boolean; acesso: AcessoBase | null; chaveDesteDevice: { aplicada: boolean } | null }): EstadoDoApp {
  const a = p.acesso;
  // Suspenso continua suspenso até o provisionador reativar; com o direito de volta, o app espera.
  if (a !== null && a.estado === "suspenso") return { estado: p.direito ? "aguardando" : "suspenso" };
  // Sem direito e ainda sem usuário na máquina: é o que falta. Com o usuário pronto, a carência deixa entrar.
  if (!p.direito && (a === null || a.estado !== "pronto")) return { estado: semDireito(p.canal) };
  if (a === null || p.chaveDesteDevice === null) return { estado: "sem-pedido" };
  if (a.estado === "sem-vaga") return { estado: "sem-vaga" };
  const c = a.estado === "pronto" && p.chaveDesteDevice.aplicada ? conexaoDe(a) : null;
  return c === null ? { estado: "aguardando" } : { estado: "pronto", ...c };
}

/**
 * O que o provisionador tem de fazer com um acesso (GET /provisionador/pendentes); null = nada.
 * - `criar`: a conta tem direito e ainda não tem usuário na máquina (ou a máquina estava cheia: tenta de novo).
 * - `chaves`: o usuário existe e há chave de computador novo (ou trocada) para gravar.
 * - `suspender`: a conta perdeu o direito há mais que a carência.
 * - `reativar`: estava suspensa e o direito voltou.
 * `marcarSemDireito` / `limparSemDireito`: o que a rota grava em `sem_direito_desde` para a carência contar.
 * `carenciaMs`: 0 para a conta apagada, que é suspensa na leitura seguinte.
 */
export type Acao = "criar" | "chaves" | "suspender" | "reativar";
export function tarefaDoAcesso(p: { direito: boolean; acesso: AcessoBase; chaves: readonly { aplicada: boolean }[]; agoraMs: number; carenciaMs?: number }): { acao: Acao | null; marcarSemDireito: boolean; limparSemDireito: boolean } {
  const a = p.acesso, nada = { acao: null, marcarSemDireito: false, limparSemDireito: false };
  if (p.direito) {
    const limpar = a.semDireitoDesde !== null;
    if (a.estado === "suspenso") return { acao: "reativar", marcarSemDireito: false, limparSemDireito: limpar };
    if (p.chaves.length === 0) return { ...nada, limparSemDireito: limpar };
    if (a.estado === "pedido" || a.estado === "sem-vaga") return { acao: "criar", marcarSemDireito: false, limparSemDireito: limpar };
    return { acao: p.chaves.some((c) => !c.aplicada) ? "chaves" : null, marcarSemDireito: false, limparSemDireito: limpar };
  }
  // Sem direito: só há o que fazer com quem já tem usuário na máquina.
  if (a.estado !== "pronto") return nada;
  if (a.semDireitoDesde === null) return { ...nada, marcarSemDireito: true };
  const desde = Date.parse(a.semDireitoDesde);
  return { ...nada, acao: !Number.isNaN(desde) && p.agoraMs - desde >= (p.carenciaMs ?? CARENCIA_MS) ? "suspender" : null };
}

/** O usuário Linux que o provisionador escolheu: o mesmo formato da aba Usuários do admin (`box-…`). */
export const USUARIO_RE = /^box-[a-z0-9_-]{1,28}$/;
/** O endereço público da máquina: nome de host ou IPv4, sem nada que o ssh leia como opção. */
const ENDERECO_RE = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/;
const porta = (x: unknown): number | null => (typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 65535 ? x : null);
const ID_DEVICE_RE = /^(?:[a-f0-9]{12}|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;

/**
 * O que o provisionador devolve (POST /provisionador/acessos/:id):
 * - `pronto`: criou (ou reativou) o usuário; vem com os dados para conectar e as chaves que gravou.
 * - `chaves`: gravou essas chaves num usuário que já existia.
 * As chaves voltam com o computador E o texto da chave: se a pessoa trocou a chave entre a leitura e a gravação, a
 * nova não é dada como gravada (o app só recebe os dados para conectar depois de a chave dele estar na máquina).
 * - `sem-vaga`: a máquina está cheia.
 * - `suspenso`: suspendeu o usuário.
 * - `erro`: não conseguiu; o motivo fica para o admin ler, e o pedido continua na fila.
 */
export interface ChaveGravada { device: string; chave: string }
export type Resultado =
  | { resultado: "pronto"; usuario: string; endereco: string; porta: number; portaBackend: number; chaveHost: string; chaves: ChaveGravada[] }
  | { resultado: "chaves"; chaves: ChaveGravada[] }
  | { resultado: "sem-vaga" }
  | { resultado: "suspenso" }
  | { resultado: "erro"; motivo: string };
export function validaResultado(x: unknown): Resultado | { erro: string } {
  if (x === null || typeof x !== "object" || Array.isArray(x)) return { erro: "corpo fora do formato" };
  const o = x as Record<string, unknown>;
  const chaves = (): ChaveGravada[] | null => {
    if (!Array.isArray(o.chaves) || o.chaves.length > CHAVES_POR_ACESSO) return null;
    const lista: ChaveGravada[] = [];
    for (const c of o.chaves as unknown[]) {
      const k = c !== null && typeof c === "object" ? (c as Record<string, unknown>) : {};
      const chave = chavePublica(k.chave);
      if (typeof k.device !== "string" || !ID_DEVICE_RE.test(k.device) || chave === null) return null;
      lista.push({ device: k.device, chave });
    }
    return lista;
  };
  if (o.resultado === "sem-vaga") return { resultado: "sem-vaga" };
  if (o.resultado === "suspenso") return { resultado: "suspenso" };
  if (o.resultado === "erro") return { resultado: "erro", motivo: typeof o.motivo === "string" ? o.motivo.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200) : "sem motivo" };
  if (o.resultado === "chaves") { const d = chaves(); return d === null ? { erro: "chaves fora do formato" } : { resultado: "chaves", chaves: d }; }
  if (o.resultado !== "pronto") return { erro: "resultado desconhecido" };
  const d = chaves(), p = porta(o.porta), pb = porta(o.portaBackend), host = chavePublica(o.chaveHost);
  if (typeof o.usuario !== "string" || !USUARIO_RE.test(o.usuario)) return { erro: "usuario fora do formato" };
  if (typeof o.endereco !== "string" || !ENDERECO_RE.test(o.endereco)) return { erro: "endereco fora do formato" };
  if (p === null || pb === null) return { erro: "porta fora do formato" };
  if (host === null) return { erro: "chaveHost fora do formato" };
  if (d === null) return { erro: "chaves fora do formato" };
  return { resultado: "pronto", usuario: o.usuario, endereco: o.endereco, porta: p, portaBackend: pb, chaveHost: host, chaves: d };
}

/**
 * O resultado cabe no estado em que o acesso está? Devolve o estado novo, ou o motivo da recusa. Repetir o mesmo
 * resultado é aceito (o provisionador pode ter caído depois de agir e antes de avisar); trocar o usuário de um acesso
 * que já tem um, não.
 */
export function aplicarResultado(a: AcessoBase, r: Resultado): { estado: EstadoGravado } | { erro: string } {
  if (r.resultado === "erro") return { estado: a.estado };
  if (r.resultado === "sem-vaga") return a.estado === "pedido" || a.estado === "sem-vaga" ? { estado: "sem-vaga" } : { erro: "este acesso já tem usuário na máquina" };
  if (r.resultado === "suspenso") return a.estado === "pronto" || a.estado === "suspenso" ? { estado: "suspenso" } : { erro: "não há usuário para suspender" };
  if (r.resultado === "chaves") return a.estado === "pronto" ? { estado: "pronto" } : { erro: "o usuário deste acesso não está pronto" };
  if (a.usuario !== null && a.usuario !== r.usuario) return { erro: `este acesso já é do usuário ${a.usuario}` };
  return { estado: "pronto" };
}
