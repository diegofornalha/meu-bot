// A parte pura de "fechar um app meu-bot instalado neste Mac" (scripts/app-fechar.mjs) e de "posso instalar por cima?"
// (scripts/fuses.mjs, scripts/dist.mjs). Regra única, depois de 5 dez 2026 (uma sessão fechou duas vezes o app que o
// dono usava para reinstalar): ninguém fecha um app sem perguntar a ele, pela rota GET /uso do term.sock, se a pessoa
// está usando; e ninguém apaga o bundle de um app aberto. Sem I/O: testável com node --test.
import path from "node:path";

/** Só apps meu-bot: o nome entra num padrão do pgrep/pkill e num `osascript`. */
export const NOME_RE = /^meu-bot[\w-]*$/;
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Padrão do `pgrep -f`/`pkill -f` para o processo principal de um app pelo nome, onde quer que o .app esteja. */
export const padraoDoApp = (app) => `/${escapar(app)}\\.app/Contents/MacOS/`;
/** O mesmo para UM bundle (caminho do .app): é o que diz se aquele arquivo em disco está em execução. */
export const padraoDoBundle = (bundle) => `${escapar(bundle.replace(/\/+$/, ""))}/Contents/MacOS/`;
/** Onde o app aberto publica o socket de controle (src/main/app/control-dir.ts): /tmp/<app>-<uid>/term.sock. */
export const socketDoApp = (app, uid, base = "/tmp") => path.join(base, `${app}-${uid}`, "term.sock");

/** A resposta do /uso só vale com `emUso` booleano; os motivos viram texto (no máximo 6, 120 caracteres cada). */
export function lerUso(json) {
  if (json === null || typeof json !== "object" || typeof json.emUso !== "boolean") return null;
  const motivos = Array.isArray(json.motivos) ? json.motivos.filter((m) => typeof m === "string" && m.trim() !== "").map((m) => m.trim().slice(0, 120)).slice(0, 6) : [];
  return { emUso: json.emUso, motivos };
}

/**
 * O que fazer com o app. `resposta` é o que a pergunta ao /uso deu:
 *   { tipo: "uso", uso }      o app respondeu (uso = lerUso(json))
 *   { tipo: "sem-socket" }    o processo existe, mas não há term.sock (abrindo, ou travado antes de publicar)
 *   { tipo: "sem-rota" }      o app respondeu 404: versão antiga, sem a rota /uso
 *   { tipo: "erro", erro }    não respondeu a tempo, ou respondeu algo que não dá para ler
 * Na dúvida o app está em uso: só `forcar` (o dono mandou) fecha sem a resposta "parado".
 * Devolve { acao: "nada" | "fechar" | "recusar", codigo, linhas } (codigo = o de saída do script: 0 ou 2).
 */
export function decideFechar({ app, aberto, resposta, forcar = false }) {
  if (!aberto) return { acao: "nada", codigo: 0, linhas: [`${app} não está aberto: nada a fechar`] };
  let emUso = true; let motivos = [];
  if (resposta?.tipo === "uso" && resposta.uso !== null && resposta.uso !== undefined) {
    emUso = resposta.uso.emUso;
    motivos = emUso ? (resposta.uso.motivos.length > 0 ? resposta.uso.motivos : ["o app disse que está em uso, sem dizer o motivo"]) : [];
  } else if (resposta?.tipo === "sem-rota") motivos = ["a versão aberta é antiga e não sabe dizer se está em uso (sem a rota /uso): tratado como em uso"];
  else if (resposta?.tipo === "sem-socket") motivos = ["o app está aberto, mas sem o socket de controle (abrindo agora, ou travado): tratado como em uso"];
  else motivos = [`o app não respondeu se está em uso (${resposta?.erro || "sem resposta"}): tratado como em uso`];
  if (!emUso) return { acao: "fechar", codigo: 0, linhas: [`${app} está parado: fechando`] };
  if (forcar) return { acao: "fechar", codigo: 0, linhas: [`${app} em uso (${motivos.join("; ")}), mas veio --forcar: fechando assim mesmo`] };
  return { acao: "recusar", codigo: 2, linhas: [`${app} está em uso: NÃO foi fechado`, ...motivos.map((m) => `  - ${m}`), "Espere a pessoa parar de usar e tente de novo. --forcar fecha assim mesmo, só quando o dono do Mac mandou."] };
}

/**
 * Instalar por cima apaga o .app e copia o novo. Com o app aberto, o processo vivo fica sem os arquivos dele (janela
 * em branco, queda). `bundles` são os destinos (o de ~/Applications e a cópia da Área de Trabalho); `aberto(bundle)`
 * diz se aquele .app está rodando. Devolve a mensagem da recusa, ou null se pode instalar.
 */
export function recusaInstalar({ app, bundles, aberto }) {
  const vivos = bundles.filter((b) => aberto(b));
  if (vivos.length === 0) return null;
  return `✗ o ${app} está aberto (${vivos.join(", ")}): não vou apagar o app de um processo vivo.\n  Feche antes com: node scripts/app-fechar.mjs ${app}\n  (ele só fecha se a pessoa não estiver usando; em uso, avise o dono e espere)`;
}
