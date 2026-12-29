// Limpeza do out/ da release: ficam só as últimas versões de cada app (VERSOES_NO_OUT e instaladoresAntigos,
// release-core.mjs). Cada staging deixa ali cerca de 1,1 GB de instaladores, e nada os lê depois de publicados: o
// atualizador e o --instalar baixam do GitHub, e a promoção e os derivados empacotam de novo. Só sai o arquivo que está
// igual no GitHub (o sha256 do asset); sem cópia, com qualquer diferença ou sem resposta do GitHub, ele fica.
// A release automática (release-auto.mjs) chama a cada rodada. À mão, no out/ do checkout em que se está:
//   node scripts/release-limpar.mjs              diz o que sairia, sem apagar nada
//   node scripts/release-limpar.mjs --apagar     apaga
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { instaladoresAntigos, parseDerivados, VERSOES_NO_OUT } from "./release-core.mjs";

const LISTA = process.env.MEU_BOT_DERIVADOS ?? join(homedir(), "Library", "Application Support", "meu-bot-release", "derivados.json");
// Em blocos: cada instalador tem até uns 130 MB, e ler um por um inteiro levava a limpeza a quase 1 GB de memória.
const sha256 = (arquivo) => {
  const h = createHash("sha256"), buf = Buffer.allocUnsafe(1 << 20), fd = openSync(arquivo, "r");
  try { for (let n; (n = readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n)); } finally { closeSync(fd); }
  return h.digest("hex");
};
export const emGB = (bytes) => `${(bytes / 1e9).toFixed(1).replace(".", ",")} GB`;

/** Onde as releases saem: o repositório do core (null: o gh tira do origin) e o de cada derivado deste Mac. */
function repositorios() {
  let crua = null; try { crua = JSON.parse(readFileSync(LISTA, "utf8")); } catch { /* sem lista: só o core */ }
  return [null, ...(parseDerivados(crua).itens ?? []).map((d) => d.repo)];
}

/** Os assets ({ name, digest }) da release da `versao` em `repo`; vazio se ela não está publicada lá ou se o GitHub não respondeu em 30 s. */
function assetsNoGitHub(versao, repo, raiz) {
  const args = ["release", "view", `v${versao}`, ...(repo === null ? [] : ["-R", repo]), "--json", "assets,isDraft", "-q", "select(.isDraft | not) | .assets"];
  try { return JSON.parse(execFileSync("gh", args, { cwd: raiz, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30_000 })); } catch { return []; }
}

/**
 * Tira de `raiz`/out os instaladores antigos que estão no GitHub; com `apagar: false`, só confere. Devolve os nomes que
 * saem, os antigos que ficam por não terem cópia igual lá, e quantos bytes os primeiros ocupam. Confere todos antes de
 * apagar o primeiro; sem nada antigo, o GitHub nem é consultado. `repos` e `assets` são trocados nos testes.
 */
export function limparOut(raiz, { apagar = false, repos = repositorios(), assets = assetsNoGitHub } = {}) {
  const out = join(raiz, "out");
  const nomes = existsSync(out) ? readdirSync(out, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name) : [];
  const publicados = new Map(), saem = [], ficam = [];
  let bytes = 0;
  for (const { nome, versao } of instaladoresAntigos(nomes)) {
    if (!publicados.has(versao)) publicados.set(versao, repos.flatMap((repo) => assets(versao, repo, raiz)));
    const arquivo = join(out, nome);
    if (!publicados.get(versao).some((a) => a.name === nome && a.digest === `sha256:${sha256(arquivo)}`)) { ficam.push(nome); continue; }
    bytes += statSync(arquivo).size;
    saem.push(nome);
  }
  if (apagar) for (const nome of saem) rmSync(join(out, nome));
  return { saem, ficam, bytes };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2), apagar = args.includes("--apagar");
  if (args.some((a) => a !== "--apagar")) { console.error("uso: node scripts/release-limpar.mjs [--apagar]"); process.exit(64); }
  const { saem, ficam, bytes } = limparOut(process.cwd(), { apagar });
  for (const n of saem) console.log(`${apagar ? "saiu" : "sairia"}  ${n}`);
  for (const n of ficam) console.log(`fica (sem cópia igual no GitHub)  ${n}`);
  console.log(`${saem.length} arquivo(s) de versões antigas, ${emGB(bytes)}${apagar || saem.length === 0 ? "" : " (para apagar: --apagar)"}; ficam as ${VERSOES_NO_OUT} últimas versões de cada app`);
}
