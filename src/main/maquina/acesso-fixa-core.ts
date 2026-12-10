/**
 * O acesso deste computador à máquina fixa do app (a meu-box-compartilhado do Claude Code Compartilhado), pedido à
 * conta e criado pelo provisionador da máquina (backend-colima/provisionador.js). Puro, testado. Os efeitos (chave,
 * API, arquivos do ~/.ssh) moram em acesso-fixa.ts.
 *
 * Só começa com o portão aberto (`acessoDoApp` = "ok": super admin, ou o add-on pago ou de cortesia): nada de chave
 * nem de contato com a máquina antes disso (decisão do dono, 10 dez 2026). Os arquivos seguem o molde do alias do WSL
 * (wsl-core.ts): chave própria, known_hosts próprio com a chave do host fixada, StrictHostKeyChecking yes, e o
 * Include no topo do ~/.ssh/config.
 */
import { chavePublicaLimpa } from "./wsl-core";

/** Os nomes no ~/.ssh: o alias é o nome da máquina fixa; a chave é a do app (uma por app, como a do WSL). */
export interface NomesDoAcesso { alias: string; conf: string; chave: string; knownHosts: string }
export function nomesDoAcesso(nomeDoApp: string, alias: string): NomesDoAcesso {
  return { alias, conf: `${alias}.conf`, chave: `${nomeDoApp}_ed25519`, knownHosts: `${alias}_known_hosts` };
}

/** Os dados para conectar, como a conta os devolve no estado "pronto". */
export interface ConexaoDoAcesso { endereco: string; porta: number; usuario: string; chaveHost: string; portaBackend: number }
export type EstadoDoAcesso =
  | { estado: "sem-pedido" | "sem-permissao" | "sem-addon" | "aguardando" | "sem-vaga" | "suspenso" }
  | ({ estado: "pronto" } & ConexaoDoAcesso);

const ENDERECO_RE = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/;
const USUARIO_RE = /^box-[a-z0-9_-]{1,28}$/;
const CHAVE_HOST_RE = /^ssh-ed25519 [A-Za-z0-9+/]{68}$/;
const ESTADOS = ["sem-pedido", "sem-permissao", "sem-addon", "aguardando", "sem-vaga", "suspenso"] as const;
const porta = (x: unknown): number | null => (typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 65535 ? x : null);

/**
 * A resposta de `GET|POST /conta/acesso`. Tudo o que vai para o ~/.ssh passa pela régua: endereço sem espaço nem
 * opção, usuário `box-…`, chave do host ed25519 sem comentário, portas válidas. Fora do formato: null.
 */
export function lerEstadoDoAcesso(x: unknown): EstadoDoAcesso | null {
  if (x === null || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  if ((ESTADOS as readonly unknown[]).includes(o.estado)) return { estado: o.estado as (typeof ESTADOS)[number] };
  if (o.estado !== "pronto") return null;
  const p = porta(o.porta), pb = porta(o.portaBackend);
  if (typeof o.endereco !== "string" || !ENDERECO_RE.test(o.endereco)) return null;
  if (typeof o.usuario !== "string" || !USUARIO_RE.test(o.usuario)) return null;
  if (typeof o.chaveHost !== "string" || !CHAVE_HOST_RE.test(o.chaveHost)) return null;
  if (p === null || pb === null) return null;
  return { estado: "pronto", endereco: o.endereco, porta: p, usuario: o.usuario, chaveHost: o.chaveHost, portaBackend: pb };
}

/** A chave pública que vai à conta: só o tipo e o base64 (o comentário fica no arquivo). null = não é ed25519. */
export const chaveParaAConta = (pub: string): string | null => chavePublicaLimpa(pub, "x")?.split(" ").slice(0, 2).join(" ") ?? null;

/** O bloco do alias, no arquivo próprio incluído no ~/.ssh/config. */
export function confDoAcesso(n: NomesDoAcesso, c: ConexaoDoAcesso, nomeDoApp: string): string {
  return [
    `# Gerado pelo ${nomeDoApp}: a sua box na máquina compartilhada. Não edite à mão; o app regrava.`,
    `Host ${n.alias}`,
    `    HostName ${c.endereco}`,
    `    Port ${c.porta}`,
    `    User ${c.usuario}`,
    `    IdentityFile ~/.ssh/${n.chave}`,
    "    IdentitiesOnly yes",
    `    HostKeyAlias ${n.alias}`,
    `    UserKnownHostsFile ~/.ssh/${n.knownHosts}`,
    "    StrictHostKeyChecking yes",
    "    ServerAliveInterval 30",
    "",
  ].join("\n");
}
export const knownHostsDoAcesso = (n: NomesDoAcesso, c: ConexaoDoAcesso): string => `${n.alias} ${c.chaveHost}\n`;
export const linhaIncludeDoAcesso = (n: NomesDoAcesso): string => `Include ~/.ssh/${n.conf}`;
/** O ~/.ssh/config com o Include no topo (antes de qualquer Host); null = já está lá. */
export function configComIncludeDoAcesso(atual: string, n: NomesDoAcesso): string | null {
  const linha = linhaIncludeDoAcesso(n);
  if (atual.split(/\r?\n/).some((l) => l.trim() === linha)) return null;
  return atual === "" ? `${linha}\n` : `${linha}\n\n${atual}`;
}

/**
 * O próximo passo com o estado lido:
 * - "pedir": este computador ainda não mandou a chave (gera, se faltar, e manda);
 * - "gravar": pronto, grava o alias e abre;
 * - "esperar": o provisionador ainda não gravou a chave, a máquina está cheia, ou o acesso está suspenso;
 * - "parar": a conta não tem direito (o portão do app fecha e leva ao pagamento).
 */
export type PassoDoAcesso = "pedir" | "gravar" | "esperar" | "parar";
export function passoDoAcesso(e: EstadoDoAcesso): PassoDoAcesso {
  if (e.estado === "sem-pedido") return "pedir";
  if (e.estado === "pronto") return "gravar";
  if (e.estado === "sem-permissao" || e.estado === "sem-addon") return "parar";
  return "esperar";
}

/** O que o seletor diz enquanto o acesso é preparado. */
export function textoDoAcesso(e: EstadoDoAcesso | "erro" | "instalando", detalhe = ""): string {
  if (e === "erro") return `Não consegui preparar o acesso à sua máquina${detalhe === "" ? "" : ` (${detalhe})`}. O app tenta de novo em instantes.`;
  if (e === "instalando") return `Instalando o meu-bot na sua máquina${detalhe === "" ? "" : ` (${detalhe})`}… Leva alguns minutos, só desta vez.`;
  switch (e.estado) {
    case "sem-pedido": case "aguardando": return "Preparando a sua máquina… Em até 2 minutos o app abre sozinho.";
    case "sem-vaga": return "A máquina compartilhada está cheia agora. Seu pedido está na fila e o app abre sozinho quando abrir uma vaga.";
    case "suspenso": return "O acesso à sua máquina está suspenso porque a assinatura do Claude Code Compartilhado não está em dia. Assim que ela voltar, o app abre sozinho.";
    case "sem-permissao": case "sem-addon": return "Esta conta ainda não tem o Claude Code Compartilhado.";
    case "pronto": return "Sua máquina está pronta. Abrindo…";
  }
}
