/**
 * Variante: admin. Uso do compartilhado na janela Contas (parte pura): o que a tela mostra a partir do que a conta
 * devolve em GET /admin/uso-compartilhado. É o porte de conta-api/public/console/uso-core.js: as duas telas mostram o
 * mesmo, e o teste uso-compartilhado-view.test.mjs compara as duas saídas.
 */
import type { UsoCompartilhado } from "../../shared/ipc";

/** Os períodos que a API aceita, com o rótulo do botão. */
export const PERIODOS_DO_USO: readonly (readonly [number, string])[] = [[1, "Hoje"], [7, "7 dias"], [30, "30 dias"]];
export const LEGENDA_DO_USO = "A fatia é uma estimativa de quanto cada um pesa no limite que todos dividem: os tokens de cada conversa na proporção dos preços públicos da API (saída pesa mais que entrada, modelo maior pesa mais). A Anthropic não publica a conta exata do limite da assinatura.";

const COMPACTO = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
type Solto = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const texto = (v: unknown): string => (typeof v === "string" ? v : "");
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const objeto = (v: unknown): Solto => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Solto) : {});
/** Quantidade de tokens para ler de relance: 950, 12 mil, 1,2 mi. */
export const tokensCurto = (n: unknown): string => COMPACTO.format(Math.round(num(n))).replace(/ /g, " ");
/** A fatia (0 a 1) em texto: "42%", "menos de 1%" (usou, mas não chega a 1%) ou "—" (não usou). */
export function fatiaTexto(f: unknown): string {
  const p = num(f) * 100;
  return p <= 0 ? "—" : p < 1 ? "menos de 1%" : `${Math.round(p)}%`;
}
/** "saída 12 mil · entrada 3 mil · cache 1,2 mi", ou "—" sem conversa nenhuma. */
export function tokensTexto(s: unknown): string {
  const o = objeto(s);
  if (num(o.pedidos) === 0 && num(o.saida) === 0 && num(o.entrada) === 0) return "—";
  return `saída ${tokensCurto(o.saida)} · entrada ${tokensCurto(o.entrada)} · cache ${tokensCurto(num(o.cacheLeitura) + num(o.cacheEscrita))}`;
}
const dia = (d: unknown): string => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto(d)); return m === null ? texto(d) : `${m[3]}/${m[2]}`; };
const ROTULO_ACESSO: Readonly<Record<string, string>> = { pronto: "", pedido: "acesso pedido", suspenso: "acesso suspenso", "sem-vaga": "sem vaga" };
const ROTULO_CONTA: Readonly<Record<string, string>> = { ok: "disponível", desconhecida: "disponível", aviso: "perto do limite", esgotada: "no limite", bloqueada: "sem login" };
const pct = (v: unknown): string => (typeof v === "number" && Number.isFinite(v) ? `${Math.round(v)}%` : "—");

export interface ContaDoUso { id: string; titulo: string; /** O e-mail da conta do Claude, quando a máquina o manda. */ email: string | null; sessao: string; semana: string; estado: string; tom: "ok" | "aviso" | "mau" | "neutro"; vistoEm: string | null }
export interface DetalheDoUso { dia: string; conta: string; modelo: string; pedidos: number; tokens: string; parte: string }
export interface ColunaDaCurva { x: number; y: number; w: number; h: number }
export interface LinhaDoUso {
  chave: string; outros: boolean; titulo: string; sub: string; contaId: string | null;
  fatia: string; fracao: number; tokens: string; pedidos: number; limites: number; semLeitura: number;
  ultimaEm: string | null; curva: number[]; detalhe: DetalheDoUso[];
}

const EMAIL_DA_CONTA_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,120}$/;
/**
 * As contas do Claude do root, como a máquina as viu por último: o limite que todos dividem. O título é o número fixo
 * do rodízio ("Conta 4", o mesmo que o app mostra); sem ele (máquina de antes), o rótulo ou o id. `email` é o da
 * conta, quando a máquina o manda. Conta desligada do rodízio pelo admin diz "desligada", e não "disponível".
 */
export function contasDoUso(v: UsoCompartilhado): ContaDoUso[] {
  return lista(objeto(v).contas).map((c): ContaDoUso => {
    const o = objeto(c);
    const numero = typeof o.numero === "number" && Number.isInteger(o.numero) && o.numero >= 1 && o.numero <= 999 ? o.numero : null;
    const desligada = o.ativa === false;
    return {
      id: texto(o.id), titulo: numero !== null ? `Conta ${numero}` : texto(o.rotulo) || texto(o.id),
      email: EMAIL_DA_CONTA_RE.test(texto(o.email)) ? texto(o.email) : null,
      sessao: pct(o.sessaoPct), semana: pct(o.semanalPct),
      estado: desligada ? "desligada" : ROTULO_CONTA[texto(o.estado)] ?? "",
      tom: desligada ? "neutro" : o.estado === "esgotada" || o.estado === "bloqueada" ? "mau" : o.estado === "aviso" ? "aviso" : "ok",
      vistoEm: texto(o.vistoEm) || null,
    };
  });
}

/**
 * As linhas do ranking: os clientes, de quem pesa mais para quem pesa menos (a ordem é a da API), e por último a soma
 * dos outros usuários da máquina, quando eles usaram. `fracao` (0 a 1) é a barra; `curva` tem um peso por dia do
 * período; `detalhe` é o que abre ao clicar: por dia, conta do Claude e modelo.
 */
export function linhasDoUso(v: UsoCompartilhado): LinhaDoUso[] {
  const r = objeto(v);
  const rotuloDaConta = new Map(contasDoUso(v).map((c) => [c.id, c.titulo]));
  const linhas = lista(r.clientes).map((x): LinhaDoUso => {
    const c = objeto(x), conta = objeto(c.conta);
    const nome = texto(conta.nome).trim(), email = texto(conta.email), usuario = texto(c.usuario);
    const peso = num(c.peso);
    return {
      chave: usuario, outros: false,
      titulo: nome || email || usuario,
      sub: [nome !== "" ? email : "", usuario, ROTULO_ACESSO[texto(c.estado)] ?? texto(c.estado)].filter((t) => t !== "").join(" · "),
      contaId: texto(conta.id) || null,
      fatia: fatiaTexto(c.fatia), fracao: Math.min(1, num(c.fatia)),
      tokens: tokensTexto(c), pedidos: num(c.pedidos), limites: num(c.limites), semLeitura: num(c.semLeitura),
      ultimaEm: texto(c.ultimaEm) || null,
      curva: lista(c.porDia).map((p) => num(objeto(p).peso)),
      detalhe: lista(c.detalhe).map((d): DetalheDoUso => {
        const o = objeto(d);
        return { dia: dia(o.dia), conta: rotuloDaConta.get(texto(o.contaClaude)) ?? texto(o.contaClaude), modelo: texto(o.modelo), pedidos: num(o.pedidos), tokens: tokensTexto(o), parte: peso > 0 ? fatiaTexto(num(o.peso) / peso) : "—" };
      }),
    };
  });
  const o = objeto(r.outros), n = num(o.usuarios);
  if (n > 0) linhas.push({
    chave: "(outros)", outros: true,
    titulo: "Outros usuários da máquina", sub: `${n} ${n === 1 ? "usuário que não é" : "usuários que não são"} de cliente, somados`, contaId: null,
    fatia: fatiaTexto(o.fatia), fracao: Math.min(1, num(o.fatia)),
    tokens: tokensTexto(o), pedidos: num(o.pedidos), limites: num(o.limites), semLeitura: num(o.semLeitura),
    ultimaEm: texto(o.ultimaEm) || null, curva: [], detalhe: [],
  });
  return linhas;
}

/**
 * A curva por dia como colunas num desenho de `largura` × `altura`: uma coluna por dia, a mais alta com a altura
 * inteira. Dia com uso nunca some (no mínimo 1 de altura); dia sem uso não tem coluna. Sem uso no período: [].
 */
export function colunasDaCurva(curva: readonly number[], largura = 60, altura = 16): ColunaDaCurva[] {
  const v = lista(curva).map(num), max = Math.max(0, ...v);
  if (v.length === 0 || max <= 0) return [];
  const passo = largura / v.length, w = Math.max(1, Math.round((passo - 1) * 10) / 10);
  return v.flatMap((n, i): ColunaDaCurva[] => {
    if (n <= 0) return [];
    const h = Math.max(1, Math.round((n / max) * altura));
    return [{ x: Math.round(i * passo * 10) / 10, y: altura - h, w, h }];
  });
}

/** A frase de cima: o período lido e se a máquina já mandou alguma coisa. `quando(iso)` escreve a hora do jeito da tela. */
export function estadoDoUso(v: UsoCompartilhado, quando: (iso: string) => string = (iso) => iso): string {
  const r = objeto(v);
  if (texto(r.recebidoEm) === "") return "A máquina ainda não mandou nenhum uso. A contagem começa quando o intermediário do Claude Code Global e o provisionador da máquina forem atualizados.";
  const t = objeto(r.total), sem = num(t.semLeitura);
  const periodo = num(r.dias) === 1 ? "Hoje" : `De ${dia(r.desde)} a ${dia(r.ate)}`;
  return `${periodo}: ${num(t.pedidos).toLocaleString("pt-BR")} conversas na máquina. Último envio ${quando(texto(r.recebidoEm))}.${sem > 0 ? ` ${sem} ${sem === 1 ? "conversa passou" : "conversas passaram"} sem dar para ler os tokens.` : ""}`;
}
