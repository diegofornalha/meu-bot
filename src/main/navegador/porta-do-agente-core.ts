/**
 * A porta dos serviços do agente (Navegador e Gmail) onde não há socket Unix, a parte pura. No macOS e no Linux o
 * serviço escuta num socket 0600 que só a pessoa lê, e o túnel de volta (`ssh -R`) o leva à máquina. No Windows o
 * `-R` só sabe apontar para uma porta de 127.0.0.1, e uma porta local sem senha atenderia qualquer programa do PC e
 * qualquer página aberta num navegador dele (um `fetch` para 127.0.0.1 sai mesmo sem a página ler a resposta).
 *
 * Por isso, na porta: cada sessão do serviço tem uma senha sorteada, que o app entrega à máquina num arquivo 0600 ao
 * lado do arquivo da porta (`<serviço>-senha-<porta remota>`); o servidor MCP da máquina (`navegador-mcp.mjs`,
 * `gmail-mcp.mjs`) lê o arquivo a cada pedido e manda a senha num cabeçalho. A senha não passa por linha de comando
 * nem pelo backend. Pedido com `Origin` (veio de uma página) é recusado, e o `Host` tem de ser o loopback.
 * Sem Electron: testável com node --test.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";

/** O cabeçalho em que a máquina manda a senha da sessão. */
export const CABECALHO_DA_SENHA = "x-meu-bot-senha";
/** A rota que o túnel de volta sonda para saber que chegou ao app: responde sem senha e não faz nada. */
export const ROTA_VIVO = "/vivo";
/** Os dois serviços, pelo nome que vai no arquivo da máquina. */
export type ServicoDoAgente = "navegador" | "gmail";

export interface PedidoLocal { method?: string | undefined; url?: string | undefined; headers: Record<string, string | string[] | undefined> }
export type EntradaLocal = { tipo: "entra" } | { tipo: "vivo" } | { tipo: "recusa"; status: 401 | 403 | 421; erro: string };

const um = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] ?? "" : v ?? "");
const igual = (a: string, b: string): boolean => { const x = Buffer.from(a, "utf8"); const y = Buffer.from(b, "utf8"); return x.length === y.length && timingSafeEqual(x, y); };

/** Senha de uma sessão do serviço: 32 bytes ao acaso, só com letras, dígitos, hífen e sublinhado (cabe num script de shell). */
export const novaSenha = (): string => randomBytes(32).toString("base64url");
const SENHA_RE = /^[A-Za-z0-9_-]{20,100}$/;

/**
 * O pedido entra? `senha` null é o socket Unix (quem chega já passou pela permissão do arquivo): entra como sempre.
 * Com senha (porta local, no Windows): sem `Origin`, com `Host` no loopback (o pedido chega pelo `-R`, então a porta
 * do Host é a da máquina, qualquer uma) e com a senha no cabeçalho. A rota de vida responde sem senha.
 */
export function entradaDoServico(req: PedidoLocal, senha: string | null): EntradaLocal {
  if (senha === null) return { tipo: "entra" };
  if (um(req.headers["origin"]) !== "") return { tipo: "recusa", status: 403, erro: "este serviço não atende páginas de navegador" };
  if (!/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(um(req.headers["host"]))) return { tipo: "recusa", status: 421, erro: "host inválido" };
  if (req.method === "GET" && (req.url ?? "/").split("?")[0] === ROTA_VIVO) return { tipo: "vivo" };
  const veio = um(req.headers[CABECALHO_DA_SENHA]);
  if (senha === "" || veio === "" || !igual(veio, senha)) return { tipo: "recusa", status: 401, erro: "o app não reconheceu a senha desta sessão (o servidor da máquina pode ser antigo, ou o app acabou de religar o agente): tente de novo em alguns segundos" };
  return { tipo: "entra" };
}

const portaOk = (n: number): boolean => Number.isInteger(n) && n > 1024 && n < 65536;
/** O arquivo da senha na máquina, relativo ao home: ao lado do arquivo da porta, um por porta remota. */
export const arquivoDaSenha = (servico: ServicoDoAgente, porta: number): string => `.local/share/meu-bot/${servico}-senha-${Math.trunc(porta)}`;

/** Script (vai pelo stdin do `bash -s`) que grava a senha na máquina: pasta 0700, arquivo 0600, troca atômica. */
export function gravarSenhaSh(servico: ServicoDoAgente, porta: number, senha: string): string {
  if (!portaOk(porta)) throw new Error(`senha do agente: porta inválida (${String(porta)})`);
  if (!SENHA_RE.test(senha)) throw new Error("senha do agente: formato inesperado");
  const f = `"$HOME/${arquivoDaSenha(servico, porta)}"`;
  return `umask 077\nmkdir -p "$HOME/.local/share/meu-bot"\nprintf '%s' '${senha}' > ${f}.tmp && mv ${f}.tmp ${f} && chmod 600 ${f} && echo gravada=1\n`;
}
/** Script que apaga a senha de uma porta (o túnel caiu, o agente foi desligado). */
export function apagarSenhaSh(servico: ServicoDoAgente, porta: number): string {
  if (!portaOk(porta)) throw new Error(`senha do agente: porta inválida (${String(porta)})`);
  return `rm -f "$HOME/${arquivoDaSenha(servico, porta)}"\n`;
}
