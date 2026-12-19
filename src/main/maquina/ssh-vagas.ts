/**
 * As vagas de conexão SSH nova do app (ssh-vagas-core.ts), uma fila por endereço. Passam por aqui o `runSsh` de todo
 * o app (whatsapp-ssh.ts), os `ssh`/`scp` da sondagem e das instalações (hostProbe.ts) e a abertura do master do túnel
 * (tunnel.ts). O que pega carona no master não é conexão nova e não entra na fila.
 */
import { chaveDoEndereco, criarVagas } from "./ssh-vagas-core";
import { sshHostInfo } from "./sshConfig";

/**
 * 4 por endereço: o sshd de fábrica começa a descartar na 11ª conexão em autenticação, e nesta conta entram os outros
 * apps do mesmo computador (meu-bot, staging e admin abertos juntos somam 12 no pior caso, que não dura).
 */
const MAX_POR_ENDERECO = 4;
/** Autenticar leva de 1 a 3 s; em 10 s o comando calado já entrou (ou já caiu, e a vaga voltou pelo fim dele). */
const SOLTA_EM_MS = 10_000;

const vagas = criarVagas({ max: MAX_POR_ENDERECO, soltaEmMs: SOLTA_EM_MS });

/** Alias → chave, guardado por pouco tempo: a sondagem do seletor pergunta a mesma coisa dezenas de vezes seguidas. */
const chaves = new Map<string, { chave: string; em: number }>();
const CHAVE_TTL_MS = 5_000;
function chaveDe(host: string): string {
  const agora = Date.now();
  const hit = chaves.get(host);
  if (hit !== undefined && agora - hit.em < CHAVE_TTL_MS) return hit.chave;
  let hostName: string | null = null;
  try { hostName = sshHostInfo(host)?.hostName ?? null; } catch { /* sem config: o alias vale por si */ }
  const chave = chaveDoEndereco(host, hostName);
  chaves.set(host, { chave, em: agora });
  return chave;
}

/**
 * Roda `fn` com uma vaga do endereço de `host`. `fn` recebe `entrou`: chame quando a conexão provar que passou da
 * autenticação (a primeira saída do comando); a vaga também volta quando `fn` termina.
 */
export async function comVagaSsh<T>(host: string, fn: (entrou: () => void) => Promise<T>): Promise<T> {
  const soltar = await vagas.entrar(chaveDe(host));
  try { return await fn(soltar); } finally { soltar(); }
}
