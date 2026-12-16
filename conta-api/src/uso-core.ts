/**
 * Uso das contas do Claude que os usuários de uma máquina dividem (parte pura): a régua do que o provisionador manda
 * (`POST /provisionador/uso`) e a montagem do ranking que o super admin lê (`GET /admin/uso-compartilhado`).
 *
 * A máquina mede por dia, usuário Linux, conta do root e modelo (backend-colima/claude-global-uso.js) e manda os totais
 * do dia inteiro; aqui só entram quantidades. Quem é cliente é a conta dizer: o usuário que tem acesso (`acessos`)
 * naquela máquina. Os demais usuários da máquina entram somados numa linha só, sem nome.
 */
import { maquinaDeAcesso } from "./acesso-core.js";

/** Quantos dias para trás um envio pode trazer, quantas linhas cabem num envio e por quanto tempo o uso fica guardado. */
export const USO_DIAS_ACEITOS = 35, USO_LINHAS_MAX = 600, USO_GUARDA_DIAS = 120;
/** Os períodos que a tela oferece: hoje, 7 dias, 30 dias. */
export const USO_PERIODOS = [1, 7, 30] as const;
/** Corpo do envio: até 256 KB (o provisionador parte em envios menores que isso). */
export const USO_CORPO_MAX = 256 * 1024;

const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
const USUARIO_RE = /^[a-z_][a-z0-9_-]{0,31}$/;
const CONTA_CLAUDE_RE = /^(?:padrao|sem-conta|c-[a-f0-9]{8})$/;
const MODELO_RE = /^[a-z0-9._[\]-]{1,64}$/;
const ESTADOS = ["ok", "desconhecida", "aviso", "esgotada", "bloqueada"];
/** Teto de um contador: bem acima de qualquer dia real, bem abaixo do inteiro seguro. */
const TETO = 1e14;

const FMT_DIA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
/** O dia (AAAA-MM-DD) de um instante, no fuso de São Paulo: o mesmo corte de dia da máquina. */
export const diaDe = (ms: number): string => FMT_DIA.format(new Date(ms));
/** O dia `n` dias depois de `dia` (negativo = antes), por calendário. */
export function diaMais(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
const diaValido = (x: unknown): x is string => typeof x === "string" && DIA_RE.test(x) && diaMais(x, 0) === x;
const conta = (x: unknown): number | null => (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= TETO ? x : null);
const pct = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1000 ? Math.round(x) : null);

export interface LinhaDeUso { dia: string; usuario: string; contaClaude: string; modelo: string; pedidos: number; entrada: number; cacheEscrita: number; cacheLeitura: number; saida: number; peso: number }
export interface DiaDoUsuario { dia: string; usuario: string; limites: number; semLeitura: number; ultimaEm: string | null }
/**
 * Uma conta do Claude do root, como a máquina a viu. `numero` é o fixo do rodízio ("Conta 4", o mesmo que o app
 * mostra), `ativa` diz se está ligada nele e `email` é o da conta: só o super admin o lê (GET /admin/uso-compartilhado).
 * Os três são null quando a máquina (provisionador de antes) não manda.
 */
export interface ContaClaudeVista { id: string; rotulo: string | null; sessaoPct: number | null; semanalPct: number | null; estado: string | null; numero: number | null; email: string | null; ativa: boolean | null }
/** Um e-mail que cabe numa linha da tela; o que não tem essa forma não é guardado. */
const EMAIL_DA_CONTA_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,120}$/;
/** O teto de contas num envio: o do rodízio do root (40). */
export const USO_CONTAS_POR_ENVIO = 40;
export interface EnvioDeUso { maquina: string; dias: string[]; linhas: LinhaDeUso[]; usuarios: DiaDoUsuario[]; contas: ContaClaudeVista[] | null }

/**
 * O que o provisionador mandou, conferido campo a campo. `dias` são os dias que este envio substitui por inteiro (toda
 * linha é de um deles); `contas` null = a máquina não soube dizer, e o que havia fica. Nada fora da régua entra.
 */
export function validaEnvioDeUso(raw: unknown, hoje: string): EnvioDeUso | { erro: string } {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return { erro: "corpo fora do formato" };
  const c = raw as Record<string, unknown>;
  const maquina = maquinaDeAcesso(c.maquina);
  if (maquina === null) return { erro: "máquina desconhecida" };
  if (!Array.isArray(c.dias) || c.dias.length === 0 || c.dias.length > USO_DIAS_ACEITOS + 2) return { erro: "dias: a lista dos dias deste envio" };
  const desde = diaMais(hoje, -USO_DIAS_ACEITOS), ate = diaMais(hoje, 1);
  const dias: string[] = [];
  for (const d of c.dias) {
    if (!diaValido(d) || d < desde || d > ate) return { erro: `dia fora da janela de ${USO_DIAS_ACEITOS} dias` };
    if (dias.includes(d)) return { erro: "dia repetido" };
    dias.push(d);
  }
  if (!Array.isArray(c.linhas) || !Array.isArray(c.usuarios)) return { erro: "linhas e usuarios: listas" };
  if (c.linhas.length > USO_LINHAS_MAX || c.usuarios.length > USO_LINHAS_MAX) return { erro: `no máximo ${USO_LINHAS_MAX} linhas por envio` };
  const linhas: LinhaDeUso[] = [], vistas = new Set<string>();
  for (const x of c.linhas) {
    const l = (x !== null && typeof x === "object" ? x : {}) as Record<string, unknown>;
    if (typeof l.dia !== "string" || !dias.includes(l.dia)) return { erro: "linha de um dia que não está em dias" };
    if (typeof l.usuario !== "string" || !USUARIO_RE.test(l.usuario)) return { erro: "usuário fora do formato" };
    if (typeof l.conta !== "string" || !CONTA_CLAUDE_RE.test(l.conta)) return { erro: "conta do Claude fora do formato" };
    if (typeof l.modelo !== "string" || !MODELO_RE.test(l.modelo)) return { erro: "modelo fora do formato" };
    const n = { pedidos: conta(l.pedidos), entrada: conta(l.entrada), cacheEscrita: conta(l.cacheEscrita), cacheLeitura: conta(l.cacheLeitura), saida: conta(l.saida), peso: conta(l.peso) };
    if (n.pedidos === null || n.entrada === null || n.cacheEscrita === null || n.cacheLeitura === null || n.saida === null || n.peso === null) return { erro: "contador fora do formato (inteiro de zero para cima)" };
    const chave = `${l.dia} ${l.usuario} ${l.conta} ${l.modelo}`;
    if (vistas.has(chave)) return { erro: "linha repetida" };
    vistas.add(chave);
    linhas.push({ dia: l.dia, usuario: l.usuario, contaClaude: l.conta, modelo: l.modelo, pedidos: n.pedidos, entrada: n.entrada, cacheEscrita: n.cacheEscrita, cacheLeitura: n.cacheLeitura, saida: n.saida, peso: n.peso });
  }
  const usuarios: DiaDoUsuario[] = [], vistos = new Set<string>();
  for (const x of c.usuarios) {
    const u = (x !== null && typeof x === "object" ? x : {}) as Record<string, unknown>;
    if (typeof u.dia !== "string" || !dias.includes(u.dia)) return { erro: "usuário de um dia que não está em dias" };
    if (typeof u.usuario !== "string" || !USUARIO_RE.test(u.usuario)) return { erro: "usuário fora do formato" };
    const limites = conta(u.limites), semLeitura = conta(u.semLeitura);
    if (limites === null || semLeitura === null) return { erro: "contador fora do formato (inteiro de zero para cima)" };
    // `ultima` em segundos desde 1970; fora de uma faixa plausível, fica sem.
    const ultima = typeof u.ultima === "number" && Number.isInteger(u.ultima) && u.ultima > 1_600_000_000 && u.ultima < 4_000_000_000 ? new Date(u.ultima * 1000).toISOString() : null;
    const chave = `${u.dia} ${u.usuario}`;
    if (vistos.has(chave)) return { erro: "usuário repetido no dia" };
    vistos.add(chave);
    usuarios.push({ dia: u.dia, usuario: u.usuario, limites, semLeitura, ultimaEm: ultima });
  }
  let contas: ContaClaudeVista[] | null = null;
  if (c.contas !== null && c.contas !== undefined) {
    if (!Array.isArray(c.contas) || c.contas.length > USO_CONTAS_POR_ENVIO) return { erro: `contas: lista de até ${USO_CONTAS_POR_ENVIO}` };
    contas = [];
    for (const x of c.contas) {
      const k = (x !== null && typeof x === "object" ? x : {}) as Record<string, unknown>;
      if (typeof k.id !== "string" || !CONTA_CLAUDE_RE.test(k.id) || contas.some((o) => o.id === k.id)) return { erro: "conta do Claude fora do formato" };
      // O rótulo é texto livre do admin: só o começo, sem caracteres de controle; um e-mail não passa por ele (o e-mail da conta tem o campo dele).
      const bruto = typeof k.rotulo === "string" ? [...k.rotulo].filter((ch) => ch >= " " && ch !== "\u007f").join("").trim().slice(0, 60) : "";
      const rotulo = bruto === "" || bruto.includes("@") ? null : bruto;
      const numero = typeof k.numero === "number" && Number.isInteger(k.numero) && k.numero >= 1 && k.numero <= 999 && !contas.some((o) => o.numero === k.numero) ? k.numero : null;
      const email = typeof k.email === "string" && EMAIL_DA_CONTA_RE.test(k.email) ? k.email : null;
      contas.push({ id: k.id, rotulo, sessaoPct: pct(k.sessaoPct), semanalPct: pct(k.semanalPct), estado: typeof k.estado === "string" && ESTADOS.includes(k.estado) ? k.estado : null, numero, email, ativa: typeof k.ativa === "boolean" ? k.ativa : null });
    }
  }
  return { maquina, dias, linhas, usuarios, contas };
}

/** O período pedido (`?dias=`): 1, 7 ou 30; qualquer outra coisa vira 7. */
export const periodoDoUso = (x: unknown): number => { const n = Number(x); return (USO_PERIODOS as readonly number[]).includes(n) ? n : 7; };

export interface SomaDeUso { peso: number; pedidos: number; entrada: number; cacheEscrita: number; cacheLeitura: number; saida: number; limites: number; semLeitura: number }
export interface ClienteDoAcesso { usuario: string; estado: string; conta: { id: string; nome: string | null; email: string } }
export interface UsoDoCliente extends SomaDeUso {
  usuario: string; estado: string; conta: ClienteDoAcesso["conta"];
  /** Parte do peso do período que é dele, de 0 a 1, sobre o total da máquina (clientes e demais usuários). */
  fatia: number;
  ultimaEm: string | null;
  /** Um ponto por dia do período, do mais antigo para o mais novo (zero nos dias sem uso). */
  porDia: { dia: string; peso: number; pedidos: number }[];
  /** O detalhe: por dia, conta do Claude e modelo, do dia mais novo para o mais antigo. */
  detalhe: Omit<LinhaDeUso, "usuario">[];
}
export interface RankingDeUso {
  desde: string; ate: string;
  total: SomaDeUso;
  /** Os clientes, de quem pesa mais para quem pesa menos; quem tem acesso e não usou vem no fim, com zero. */
  clientes: UsoDoCliente[];
  /** Os usuários da máquina que não são de cliente (os do dono), somados. */
  outros: SomaDeUso & { usuarios: number; fatia: number; ultimaEm: string | null };
}

const zero = (): SomaDeUso => ({ peso: 0, pedidos: 0, entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0, limites: 0, semLeitura: 0 });
const maisNova = (a: string | null, b: string | null): string | null => (a === null ? b : b === null ? a : a > b ? a : b);

/** O ranking do período `desde`..`ate` (dias inteiros, os dois incluídos). Linhas fora do período são ignoradas. */
export function montarRanking(p: { linhas: readonly LinhaDeUso[]; usuarios: readonly DiaDoUsuario[]; clientes: readonly ClienteDoAcesso[]; desde: string; ate: string }): RankingDeUso {
  const dias: string[] = [];
  for (let d = p.desde; d <= p.ate && dias.length < 400; d = diaMais(d, 1)) dias.push(d);
  const noPeriodo = (dia: string): boolean => dia >= p.desde && dia <= p.ate;
  const porUsuario = new Map<string, UsoDoCliente>();
  for (const c of p.clientes) {
    if (porUsuario.has(c.usuario)) continue;
    porUsuario.set(c.usuario, { ...zero(), usuario: c.usuario, estado: c.estado, conta: c.conta, fatia: 0, ultimaEm: null, porDia: dias.map((dia) => ({ dia, peso: 0, pedidos: 0 })), detalhe: [] });
  }
  const total = zero();
  const outros: RankingDeUso["outros"] = { ...zero(), usuarios: 0, fatia: 0, ultimaEm: null };
  const nomesDeOutros = new Set<string>();
  for (const l of p.linhas) {
    if (!noPeriodo(l.dia)) continue;
    const cliente = porUsuario.get(l.usuario);
    const alvos: SomaDeUso[] = [total, cliente ?? outros];
    for (const a of alvos) { a.peso += l.peso; a.pedidos += l.pedidos; a.entrada += l.entrada; a.cacheEscrita += l.cacheEscrita; a.cacheLeitura += l.cacheLeitura; a.saida += l.saida; }
    if (cliente === undefined) { nomesDeOutros.add(l.usuario); continue; }
    const ponto = cliente.porDia[dias.indexOf(l.dia)];
    if (ponto !== undefined) { ponto.peso += l.peso; ponto.pedidos += l.pedidos; }
    cliente.detalhe.push({ dia: l.dia, contaClaude: l.contaClaude, modelo: l.modelo, pedidos: l.pedidos, entrada: l.entrada, cacheEscrita: l.cacheEscrita, cacheLeitura: l.cacheLeitura, saida: l.saida, peso: l.peso });
  }
  for (const u of p.usuarios) {
    if (!noPeriodo(u.dia)) continue;
    const cliente = porUsuario.get(u.usuario);
    const alvo = cliente ?? outros;
    total.limites += u.limites; total.semLeitura += u.semLeitura;
    alvo.limites += u.limites; alvo.semLeitura += u.semLeitura;
    alvo.ultimaEm = maisNova(alvo.ultimaEm, u.ultimaEm);
    if (cliente === undefined) nomesDeOutros.add(u.usuario);
  }
  outros.usuarios = nomesDeOutros.size;
  outros.fatia = total.peso > 0 ? outros.peso / total.peso : 0;
  const clientes = [...porUsuario.values()];
  for (const c of clientes) {
    c.fatia = total.peso > 0 ? c.peso / total.peso : 0;
    c.detalhe.sort((a, b) => (a.dia === b.dia ? b.peso - a.peso : a.dia < b.dia ? 1 : -1));
  }
  clientes.sort((a, b) => b.peso - a.peso || b.pedidos - a.pedidos || a.usuario.localeCompare(b.usuario));
  return { desde: p.desde, ate: p.ate, total, clientes, outros };
}
