// Release automática depois do merge (skill publicar): um agente do launchd neste Mac roda isto a cada 10 min.
// GitHub Actions não serve: a chave da release está no Chaveiro deste Mac, e build/suporte e config/google-*.json
// ficam fora do git. Cada rodada olha só para o origin/main e faz no máximo uma coisa (regras em decideRodada,
// release-core.mjs):
//   staging     → 10 min depois do último merge: npm test + npm run release:staging (a chave da release sai do Chaveiro)
//   promover    → staging no ar há 24 h e confirmado no meu-bot-staging deste Mac (release-saude.mjs): npm run release
//   subir-base  → depois da estável: PR "Versão: base sobe" (package.json + CHANGELOG datado), mergeado sozinho
//   aguardar    → nada; se o staging ainda não foi confirmado, abre o meu-bot-staging escondido para ele se atualizar
//                 e confere os derivados: o app de teste na staging do HEAD e o estável na estável mais nova do core
//                 (este vai ao commit da tag vX.Y.Z só quando falta, e volta: a estável promovida à mão também chega)
// Antes disso, toda rodada cuida do site (Worker conta-api), na ordem main → staging → produção:
//   staging do site  → acompanha a main: conta-api/ mudou entre o commit que está no staging (o /health dele) e o
//                      origin/main → scripts/site-publicar.mjs --so-staging (desfaz se a conferência falhar)
//   produção do site → NUNCA sai daqui. Quando sai estável nova com conta-api/ diferente, o agente só avisa que há o
//                      que aprovar no staging; quem publica é o dono (site-publicar.mjs --aprovar <sha>, depois --producao)
// E limpa o out/ do worktree (release-limpar.mjs): ficam as 2 últimas versões de cada app, e só sai o instalador que está
// igual no GitHub. Cada staging deixa ali cerca de 1,1 GB.
// Tudo roda no worktree fixo ../meu-bot-release (detached no commit da vez); o log fica em
// ~/Library/Logs/meu-bot-release.log e o Mac avisa por notificação.
//
//   node scripts/release-auto.mjs --check        mostra a decisão da rodada, sem fazer nada
//   node scripts/release-auto.mjs --run          uma rodada (o que o launchd chama)
//   node scripts/release-auto.mjs --instalar     instala o agente do launchd e troca os staging locais pelos da release
//                                                (staging aberto e em uso não é fechado nem trocado; --forcar fecha)
//   node scripts/release-auto.mjs --religar      regrava o plist e recarrega o agente, sem mexer nos apps staging
//   node scripts/release-auto.mjs --desinstalar  tira o agente
//   node scripts/release-auto.mjs --segurar "motivo"  o agente não promove a estável (staging e base seguem) até --soltar
//   MEU_BOT_RELEASE_QUIETUDE_MIN=25 … --instalar   segundo Mac: espera 25 min (o principal espera 10) e só publica se ele não publicou
//   node scripts/release-auto.mjs --soltar       tira a trava; a promoção volta na rodada seguinte, se ainda couber
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { commitNoAr, dataPorExtenso, decideRodada, decideSite, decideSiteStaging, dirDoEstado, estavelMaisNova, fecharChangelog, plistDoAgente, QUIETUDE_MS, quietudeMinDoAmbiente, proximaBase, SITE_NO_AR, stagingMaisNovo, travaOrfa, versaoDasTags, decideAvisoDerivado, decideDerivadosEstavel, derivadosQueFaltam, motivoDaFalhaDerivados, VERSOES_NO_OUT } from "./release-core.mjs";
import { emGB, limparOut } from "./release-limpar.mjs";
import { bundleDoStaging, saudeDesteMac } from "./release-saude.mjs";
import { arquivosDeFragmento, lerFragmentos } from "./changelog-fragmentos.mjs";

const AQUI = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const HOME = homedir();
const ESTADO = dirDoEstado({ env: process.env, home: HOME });
/** Trava da promoção (ex.: esperando o certificado Developer ID para a estável sair notarizada): o arquivo guarda o motivo. */
const SEGURAR = join(ESTADO, "segurar-estavel");
const motivoSegurar = () => { try { return readFileSync(SEGURAR, "utf8").trim() || "sem motivo escrito"; } catch { return null; } };
const LOG = process.env.MEU_BOT_RELEASE_LOG ?? join(HOME, "Library", "Logs", "meu-bot-release.log");
const ROTULO = "com.meu-bot.release-auto";
// Segundo Mac que publica: MEU_BOT_RELEASE_QUIETUDE_MIN=25 no --instalar (vai para o plist) faz este esperar mais que o principal.
const ESPERA_MIN = quietudeMinDoAmbiente(process.env);
const PLIST = join(HOME, "Library", "LaunchAgents", `${ROTULO}.plist`);
const STAGING_APPS = ["meu-bot-staging"];
/** Uma ação que falhou (testes, chave negada…) só é tentada de novo no mesmo commit depois disto. */
const ESPERA_FALHA_MS = 60 * 60 * 1000;

mkdirSync(ESTADO, { recursive: true }); mkdirSync(dirname(LOG), { recursive: true });
const log = (s) => appendFileSync(LOG, `${new Date().toISOString()} ${s}\n`);
const avisar = (sub, msg) => { try { execFileSync("osascript", ["-e", `display notification ${JSON.stringify(msg)} with title "meu-bot · release" subtitle ${JSON.stringify(sub)}`], { stdio: "ignore" }); } catch { /* sem GUI */ } };
const sh = (cmd, args, cwd = PRINCIPAL) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const shOu = (cmd, args, cwd) => { try { return sh(cmd, args, cwd); } catch { return null; } };
/** Roda com a saída no log; true = saiu 0. */
const rodar = (cmd, args, cwd) => {
  log(`$ ${cmd} ${args.join(" ")}  (em ${cwd})`);
  const r = spawnSync(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  appendFileSync(LOG, `${r.stdout ?? ""}${r.stderr ?? ""}`);
  return r.status === 0;
};

// Checkout principal (dono do .git) e, ao lado dele, o worktree fixo da release.
const PRINCIPAL = resolve(sh("git", ["rev-parse", "--git-common-dir"], AQUI).replace(/^(?!\/)/, `${AQUI}/`), "..");
const WT = process.env.MEU_BOT_RELEASE_WT ?? join(dirname(PRINCIPAL), "meu-bot-release");

const lerEstado = () => { try { return JSON.parse(readFileSync(join(ESTADO, "estado.json"), "utf8")); } catch { return {}; } };
const gravarEstado = (e) => writeFileSync(join(ESTADO, "estado.json"), `${JSON.stringify(e, null, 2)}\n`);

/** O que a rodada vê no origin/main, e a decisão. */
function olhar() {
  shOu("git", ["fetch", "-q", "--tags", "--force", "origin", "main"]);
  const sha = sh("git", ["rev-parse", "origin/main"]);
  const base = JSON.parse(sh("git", ["show", "origin/main:package.json"])).version;
  const tagsTodas = sh("git", ["tag", "-l", "v*"]).split("\n").filter(Boolean);
  const tagsNoHead = sh("git", ["tag", "--points-at", sha]).split("\n").filter(Boolean);
  const commitEm = Date.parse(sh("git", ["log", "-1", "--format=%cI", sha]));
  const tag = stagingMaisNovo(base, tagsNoHead);
  let stagingEm = null, saude = null;
  if (tag !== null) {
    const pub = shOu("gh", ["release", "view", tag, "--json", "publishedAt", "-q", ".publishedAt"]);
    stagingEm = pub ? Date.parse(pub) : null;
    saude = saudeDesteMac(tag.slice(1));
  }
  const ultima = shOu("git", ["describe", "--tags", "--abbrev=0", "--match", "v*", sha]);
  const mudouDesdeRelease = ultima ? (shOu("git", ["diff", "--name-only", `${ultima}..${sha}`]) ?? "").split("\n").filter(Boolean) : null;
  return { sha, base, tag, decisao: decideRodada({ base, tagsTodas, tagsNoHead, commitEm, stagingEm, saude, agora: Date.now(), mudouDesdeRelease, quietudeMs: ESPERA_MIN === null ? QUIETUDE_MS : ESPERA_MIN * 60_000 }) };
}

/** O worktree da release no commit da vez, com o que o git não guarda (como o meu-bot-build-main do hook de rebuild). */
/** `npm ci` no worktree quando o package-lock mudou desde a última instalação (marca em node_modules/.lock-da-release). */
function depsDoLock(dir) {
  const nm = join(dir, "node_modules");
  try { if (lstatSync(nm).isSymbolicLink()) rmSync(nm); } catch { /* não existe */ }
  const lock = readFileSync(join(dir, "package-lock.json"), "utf8");
  const hash = createHash("sha256").update(lock).digest("hex");
  const marca = join(nm, ".lock-da-release");
  if (existsSync(marca) && readFileSync(marca, "utf8").trim() === hash) return true;
  log(`package-lock mudou: npm ci em ${dir}`);
  if (!rodar("npm", ["ci", "--no-audit", "--no-fund"], dir)) return false;
  // O Electron 44 não baixa o binário no npm ci (sem postinstall): baixa no primeiro require("electron"). Com os testes
  // em paralelo, dois arquivos baixavam juntos e um caía em "File exists (os error 17)"; a staging.6 falhou assim.
  if (!rodar("node", [join(nm, "electron", "install.js")], dir)) return false;
  writeFileSync(marca, `${hash}\n`);
  return true;
}
function prepararWorktree(sha) {
  if (existsSync(join(WT, ".git"))) { if (!rodar("git", ["checkout", "-q", "--detach", "-f", sha], WT)) return false; }
  // prune antes: se a pasta foi apagada à mão, o git ainda a tem registrada e o `add` recusaria.
  else if (!(rodar("git", ["worktree", "prune"], PRINCIPAL) && rodar("git", ["worktree", "add", "-q", "--detach", WT, sha], PRINCIPAL))) return false;
  // node_modules próprio, instalado pelo package-lock do commit da release (npm ci só quando o lock muda). Antes era um
  // symlink para o do checkout principal, que fica no branch dele: a 0.83.0-staging.2 saiu com o Electron velho.
  if (!depsDoLock(WT)) return false;
  for (const nm of ["extensao-crm/node_modules"]) if (!existsSync(join(WT, nm)) && existsSync(join(PRINCIPAL, nm))) symlinkSync(join(PRINCIPAL, nm), join(WT, nm));
  // build/ inteiro (extensão do autenticador, suporte do admin, venv do .dmg…) e os clients do Google: fora do git.
  // Apaga a cópia da rodada anterior antes: o cpSync por cima de um venv já copiado quebra com EEXIST.
  rmSync(join(WT, "build"), { recursive: true, force: true });
  if (existsSync(join(PRINCIPAL, "build"))) cpSync(join(PRINCIPAL, "build"), join(WT, "build"), { recursive: true, force: true, verbatimSymlinks: true });
  for (const f of ["google-oauth.json", "google-conta-oauth.json"]) if (existsSync(join(PRINCIPAL, "config", f))) cpSync(join(PRINCIPAL, "config", f), join(WT, "config", f));
  const sujo = shOu("git", ["status", "--porcelain"], WT);
  if (sujo) { log(`worktree ${WT} com mudanças depois de preparar:\n${sujo}`); return false; }
  return true;
}

function fazerStaging(sha) {
  if (!prepararWorktree(sha)) return "não preparei o worktree da release";
  if (!rodar("npm", ["test"], WT)) return "testes falharam no origin/main";
  if (!rodar("npm", ["run", "release:staging"], WT)) return "release:staging falhou (veja o log)";
  publicarDerivados();
  return null;
}

/**
 * Os apps derivados deste Mac (lista fora do repositório, scripts/release-derivados.mjs), empacotados contra a
 * staging do commit em que o worktree está. Passo à parte: a staging do core já está publicada, e a falha de um
 * derivado só avisa. Chamado logo depois da staging e de novo a cada rodada em que não há o que fazer no core: um
 * derivado que falhou (ou que entrou na lista depois) alcança o core sem esperar a próxima staging. Com tudo em dia o
 * script só confere as tags (não empacota nem pede a chave).
 */
function publicarDerivados() {
  if (!existsSync(join(WT, "scripts", "release-derivados.mjs"))) return;
  // Só com o worktree no commit da staging: a versão do derivado é a da tag que aponta para ele. De propósito: quando
  // um merge novo entra no main o worktree anda, e a staging que vem em seguida (10 min) refaz os derivados com ela;
  // empacotar um derivado numa versão que o core já vai trocar seria trabalho jogado fora.
  const versao = versaoDasTags((shOu("git", ["tag", "--points-at", "HEAD"], WT) ?? "").split("\n"));
  if (versao === null) return;
  log(`$ node scripts/release-derivados.mjs  (em ${WT})`);
  const r = spawnSync("node", ["scripts/release-derivados.mjs"], { cwd: WT, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const saida = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  appendFileSync(LOG, saida);
  const estado = lerEstado();
  const acao = decideAvisoDerivado({ versao, falhouAntes: estado.derivadosFalhou, ok: r.status === 0 });
  if (acao === "limpar") { log(`derivados em dia na ${versao}`); gravarEstado({ ...lerEstado(), derivadosFalhou: null }); }
  if (acao !== "avisar") return;
  // Avisa uma vez por versão, dizendo a causa; a tentativa se repete a cada rodada até o derivado alcançar o core.
  const motivo = motivoDaFalhaDerivados(saida) ?? "o script parou sem dizer por quê";
  log(`release dos derivados falhou na ${versao} (${motivo}); tento de novo a cada rodada`);
  gravarEstado({ ...lerEstado(), derivadosFalhou: versao });
  avisar("derivado ficou para trás", `${versao}: ${motivo}. Tento de novo a cada 10 min (log: ~/Library/Logs/meu-bot-release.log)`);
}

function promover(sha, base) {
  if (!prepararWorktree(sha)) return "não preparei o worktree da release";
  if (!rodar("npm", ["run", "release"], WT)) return "npm run release falhou (veja o log)";
  publicarDerivadosEstavel(sha);
  return null;
}

/**
 * O app ESTÁVEL dos derivados que têm um (bloco "estavel" na ficha), na estável mais nova do core: sai junto com ela,
 * do mesmo commit (decisão do dono em 6 dez 2026: um produto de módulos tem teste e estável como o meu-bot). Passo à
 * parte, como o dos de teste: a estável do core já está publicada, e a falha de um derivado só avisa.
 *
 * Quem manda é o que falta no repositório de cada derivado, não onde o worktree está: a conferência (barata, sem chave)
 * roda de onde ele estiver, e só quando ela diz que falta alguém o worktree vai ao commit da tag vX.Y.Z, empacota e
 * volta para `sha` (o commit da rodada). Assim a estável promovida à mão também chega aos derivados: antes, o passo só
 * rodava com o worktree parado na tag, e o PR da base já tinha levado o main adiante na rodada seguinte.
 */
function publicarDerivadosEstavel(sha) {
  if (!existsSync(join(WT, "scripts", "release-derivados.mjs"))) return;
  const tag = estavelMaisNova((shOu("git", ["tag", "-l", "v*"]) ?? "").split("\n"));
  if (tag === null) return;
  const versao = tag.slice(1);
  const opts = { cwd: WT, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", maxBuffer: 256 * 1024 * 1024 };
  const c = spawnSync("node", ["scripts/release-derivados.mjs", "--estavel", "--conferir", "--versao", versao], opts);
  const conferencia = `${c.stdout ?? ""}${c.stderr ?? ""}`;
  const antes = lerEstado();
  const d = decideDerivadosEstavel({ versao, conferiu: c.status === 0, faltam: derivadosQueFaltam(conferencia).length, falhouNa: antes.derivadosEstavelFalhou ?? null, falhouEm: antes.derivadosEstavelFalhouEm ?? null, agora: Date.now(), esperaMs: ESPERA_FALHA_MS });
  if (d.acao === "esperar") return;
  let ok = d.acao === "nada", saida = conferencia;
  if (d.acao === "publicar") {
    log(`=== derivados estáveis (${d.motivo}) no commit da ${tag}`);
    appendFileSync(LOG, conferencia);
    const shaDaTag = shOu("git", ["rev-list", "-n", "1", tag]);
    if (shaDaTag === null || !prepararWorktree(shaDaTag)) saida = `✗ não preparei o worktree da release no commit da ${tag}`;
    else {
      log(`$ node scripts/release-derivados.mjs --estavel  (em ${WT})`);
      const r = spawnSync("node", ["scripts/release-derivados.mjs", "--estavel"], opts);
      saida = `${r.stdout ?? ""}${r.stderr ?? ""}`;
      appendFileSync(LOG, saida);
      ok = r.status === 0;
    }
    // De volta ao commit da rodada, com as dependências dele: é de lá que o agente roda e que saem os derivados de teste.
    // Se nem o checkout simples volta, avisa: a publicação em si não falhou (o `ok` é dela), mas o worktree parado na
    // tag é de onde a próxima rodada partiria. Ela tenta o checkout de novo ao começar.
    if (shaDaTag !== sha && !prepararWorktree(sha) && !rodar("git", ["checkout", "-q", "--detach", "-f", sha], WT)) {
      log(`worktree ${WT} não voltou para ${sha.slice(0, 12)} depois dos derivados estáveis: ficou no commit da ${tag}`);
      avisar("worktree da release fora do lugar", `Ficou no commit da ${tag} depois dos derivados estáveis; não voltou para ${sha.slice(0, 12)}. A próxima rodada tenta de novo (log: ~/Library/Logs/meu-bot-release.log)`);
    }
    log(`=== derivados estáveis ${ok ? "ok" : "FALHOU"}`);
    if (ok) avisar("derivados na estável", `v${versao}: o app estável de cada derivado saiu junto com a do core.`);
  } else if (d.acao === "falhou") appendFileSync(LOG, conferencia);
  const acao = decideAvisoDerivado({ versao, falhouAntes: antes.derivadosEstavelFalhou, ok });
  if (acao === "limpar") { log(`derivados estáveis em dia na ${versao}`); gravarEstado({ ...lerEstado(), derivadosEstavelFalhou: null, derivadosEstavelFalhouEm: null }); }
  if (ok) return;
  // A hora da falha segura a próxima tentativa por 1 h; o aviso sai uma vez por versão, dizendo a causa.
  gravarEstado({ ...lerEstado(), derivadosEstavelFalhou: versao, derivadosEstavelFalhouEm: Date.now() });
  if (acao !== "avisar") return;
  const motivo = motivoDaFalhaDerivados(saida) ?? "o script parou sem dizer por quê";
  log(`release estável dos derivados falhou na ${versao} (${motivo})`);
  avisar("derivado estável não saiu", `${versao}: ${motivo}. Tento de novo em 1 h. À mão, do commit da v${versao}: node scripts/release-derivados.mjs --estavel (log: ~/Library/Logs/meu-bot-release.log)`);
}

function subirBase(sha, base) {
  const nova = proximaBase(base), branch = `versao-${nova}`;
  if (shOu("gh", ["pr", "list", "--head", branch, "--state", "open", "--json", "number", "-q", ".[0].number"])) return tentarMerge(branch, nova);
  if (!prepararWorktree(sha)) return "não preparei o worktree da release";
  if (!rodar("git", ["checkout", "-q", "-B", branch, sha], WT)) return "não criei o branch da versão";
  if (!rodar("npm", ["version", nova, "--no-git-tag-version"], WT)) return "npm version falhou";
  const cl = join(WT, "docs", "CHANGELOG.md");
  // Os itens de docs/changelog/ (um por PR) entram na seção datada e saem da pasta no mesmo commit.
  const fragmentos = arquivosDeFragmento(WT);
  if (existsSync(cl)) { const novo = fecharChangelog(readFileSync(cl, "utf8"), base, dataPorExtenso(new Date()), lerFragmentos(WT)); if (novo !== null) writeFileSync(cl, novo); }
  if (fragmentos.length > 0 && !rodar("git", ["rm", "-q", ...fragmentos], WT)) return "não tirei os itens de docs/changelog/";
  const msg = `Versão: base sobe para ${nova} depois da estável ${base}\n\nFeito pela release automática (scripts/release-auto.mjs): "Ainda não lançado" do CHANGELOG vira a seção da v${base}.`;
  const ok = rodar("git", ["add", "package.json", "package-lock.json", "docs/CHANGELOG.md"], WT) && rodar("git", ["commit", "-q", "-m", msg], WT)
    && rodar("git", ["push", "-q", "-f", "-u", "origin", branch], WT)
    && rodar("gh", ["pr", "create", "--head", branch, "--base", "main", "--title", `Versão: base sobe para ${nova}`, "--body", `A v${base} saiu como estável. A base do main sobe para ${nova} (os próximos staging saem dela) e "Ainda não lançado" vira a seção datada da v${base}.\n\nAberto e mergeado pela release automática (\`scripts/release-auto.mjs\`).`], WT);
  rodar("git", ["checkout", "-q", "--detach", sha], WT);
  return ok ? tentarMerge(branch, nova) : "não abri o PR da versão";
}
function tentarMerge(branch, nova) {
  if (rodar("gh", ["pr", "merge", branch, "--merge", "--delete-branch"], WT) || rodar("gh", ["pr", "merge", branch, "--merge", "--auto"], WT)) { log(`base ${nova} no main`); return null; }
  return `PR ${branch} aberto, mas não consegui mergear`;
}

/** O /health de um ambiente do site, lido agora: o corpo JSON, ou null se não respondeu. */
function healthDoSite(canal) {
  const t = shOu("curl", ["-s", "-m", "15", `${SITE_NO_AR[canal].conta}/health`]);
  try { const h = JSON.parse(t ?? ""); return h !== null && typeof h === "object" ? h : null; } catch { return null; }
}
/** O commit no staging do site: o /health dele é a verdade quando responde; sem resposta, vale o que o agente anotou. */
function commitDoStaging() {
  const h = healthDoSite("staging");
  return h !== null ? commitNoAr(h) : (lerEstado().siteStagingDe ?? null);
}

/** O staging do site acompanha a main: conta-api mudou desde o commit que está lá → publica o staging (só ele). */
function siteStagingAcompanhaMain(sha) {
  const e = lerEstado();
  const stagingDe = commitDoStaging();
  let mudouSite = null;
  if (stagingDe !== null && stagingDe !== sha) { const diff = shOu("git", ["diff", "--name-only", `${stagingDe}..${sha}`, "--", "conta-api"]); mudouSite = diff === null ? null : diff !== ""; }
  const d = decideSiteStaging({ main: sha, stagingDe, mudouSite, falhouEm: e.siteFalhouEm ?? null, falhouNo: e.siteFalhouNo ?? null, agora: Date.now(), esperaMs: ESPERA_FALHA_MS });
  if (d.acao === "nada") { if (stagingDe !== null && e.siteStagingDe !== stagingDe) gravarEstado({ ...e, siteStagingDe: stagingDe }); return; }
  log(`=== site staging (${d.motivo}) no origin/main ${sha.slice(0, 12)}`);
  if (rodar("node", ["scripts/site-publicar.mjs", "--so-staging"], WT)) {
    log("=== site staging ok");
    gravarEstado({ ...lerEstado(), siteStagingDe: sha, siteFalhouEm: null, siteFalhouNo: null });
    avisar("site no staging", `site-staging.agentesgrok.com está no commit ${sha.slice(0, 12)}. A produção espera a aprovação.`);
  } else {
    log("=== site staging FALHOU");
    gravarEstado({ ...lerEstado(), siteFalhouEm: Date.now(), siteFalhouNo: sha });
    avisar("site não publicado no staging", "Os testes, a conferência ou o deploy falharam; o staging ficou como estava. Tento de novo em 1 h, ou assim que a main andar (log: ~/Library/Logs/meu-bot-release.log)");
  }
}

/** Saiu estável nova (por este agente ou à mão) e conta-api mudou: avisa, uma vez, que há o que aprovar. Não publica. */
function siteAcompanhaEstavel(sha) {
  const e = lerEstado();
  const ultimaEstavel = estavelMaisNova(sh("git", ["tag", "-l", "v*"]).split("\n"));
  const siteDe = e.siteDe ?? null;
  let mudouSite = false;
  if (siteDe !== null && ultimaEstavel !== null && ultimaEstavel !== siteDe) {
    // Não consegui comparar (tag fora deste clone?): não sei se o site mudou, então não aviso às cegas.
    const diff = shOu("git", ["diff", "--name-only", `${siteDe}..${sha}`, "--", "conta-api"]);
    if (diff === null) { const aviso = `site: não consegui comparar conta-api com a ${siteDe}; nada avisado`; if (e.siteAviso !== aviso) { log(aviso); gravarEstado({ ...e, siteAviso: aviso }); } return; }
    mudouSite = diff !== "";
  }
  const d = decideSite({ ultimaEstavel, siteDe, mudouSite });
  if (d.acao === "nada") return;
  if (d.acao === "avisar") {
    const noStaging = commitDoStaging() ?? sha;
    log(`site pronto para aprovar no staging (commit ${noStaging}): ${d.motivo}. Produção só com: node scripts/site-publicar.mjs --aprovar ${noStaging} && node scripts/site-publicar.mjs --producao`);
    avisar("site pronto para aprovar", `site pronto para aprovar no staging (commit ${noStaging.slice(0, 12)}). A produção só sai com --aprovar e --producao.`);
  } else log(`site: ${d.motivo}`);
  gravarEstado({ ...lerEstado(), siteDe: ultimaEstavel, siteAviso: null });
}

/** Tira do out/ do worktree os instaladores antigos já publicados. Falha aqui não derruba a rodada: vai para o log, uma vez por motivo. */
function limparInstaladores() {
  let aviso = null;
  try {
    const { saem, ficam, bytes } = limparOut(WT, { apagar: true });
    if (saem.length > 0) log(`limpeza do out/: ${saem.length} arquivo(s) de versões antigas saíram (${emGB(bytes)}); ficam as ${VERSOES_NO_OUT} últimas versões de cada app`);
    if (ficam.length > 0) aviso = `limpeza do out/: ${ficam.length} arquivo(s) de versões antigas ficaram, sem cópia igual no GitHub ou sem resposta dele: ${ficam.slice(0, 3).join(", ")}${ficam.length > 3 ? ` e mais ${ficam.length - 3}` : ""}`;
  } catch (e) { aviso = `limpeza do out/ falhou: ${e?.message ?? e}`; }
  const estado = lerEstado();
  if ((estado.limpezaAviso ?? null) === aviso) return;
  if (aviso !== null) log(aviso);
  gravarEstado({ ...estado, limpezaAviso: aviso });
}

const aberto = (app) => spawnSync("pgrep", ["-f", `/${app}.app/Contents/MacOS/`]).status === 0;

const processoVivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e?.code === "EPERM"; } };

/** Pega a trava da rodada (pasta com o PID dentro); assume a de um processo que já morreu. */
function pegarTrava(lock) {
  try { mkdirSync(lock); } catch {
    let pid = null; try { pid = Number(readFileSync(join(lock, "pid"), "utf8").trim()); } catch { /* sem PID: versão antiga */ }
    let idadeMs = 0; try { idadeMs = Date.now() - statSync(lock).mtimeMs; } catch { /* sumiu agora */ }
    if (!travaOrfa({ pid, idadeMs, vivo: processoVivo })) return false;
    log(`trava órfã (o processo ${pid || "sem PID"} não existe mais): assumindo a rodada`);
    rmSync(lock, { recursive: true, force: true });
    try { mkdirSync(lock); } catch { return false; }
  }
  writeFileSync(join(lock, "pid"), String(process.pid));
  return true;
}

function rodada() {
  const lock = join(ESTADO, "lock");
  if (!pegarTrava(lock)) { log("já há uma rodada em andamento; esta sai"); return; }
  try {
    const { sha, base, tag, decisao } = olhar();
    // O agente roda deste worktree: mantê-lo no origin/main é o que atualiza o próprio agente na rodada seguinte.
    if (existsSync(join(WT, ".git")) && shOu("git", ["rev-parse", "HEAD"], WT) !== sha) rodar("git", ["checkout", "-q", "--detach", "-f", sha], WT);
    // No começo: vale para toda rodada, também a que só aguarda, e abre espaço antes de empacotar.
    limparInstaladores();
    // O staging antes do aviso: quando a estável sai, o aviso já diz o commit que está lá para conferir.
    if (existsSync(join(WT, "scripts", "site-publicar.mjs"))) { siteStagingAcompanhaMain(sha); siteAcompanhaEstavel(sha); }
    const estado = lerEstado();
    const chave = `${decisao.acao}@${sha}`;
    if (decisao.acao === "aguardar") {
      if (estado.ultimoMotivo !== decisao.motivo) { log(`aguardando: ${decisao.motivo}`); gravarEstado({ ...estado, ultimoMotivo: decisao.motivo }); }
      // O staging só se atualiza aberto: abre escondido (ele troca sozinho com o Mac ocioso e confirma em 30 s).
      if (decisao.abrirStaging && existsSync(bundleDoStaging(HOME)) && !aberto("meu-bot-staging") && !/voltou para a anterior/.test(decisao.motivo)) {
        log(`abrindo o meu-bot-staging escondido para ele receber a ${tag}`);
        spawnSync("open", ["-g", "-j", bundleDoStaging(HOME)]);
      }
      if (/voltou para a anterior/.test(decisao.motivo) && estado.avisadoVolta !== tag) { avisar("staging não ficou de pé", decisao.motivo); gravarEstado({ ...lerEstado(), avisadoVolta: tag }); }
      publicarDerivados();
      publicarDerivadosEstavel(sha);
      return;
    }
    const segurada = decisao.acao === "promover" ? motivoSegurar() : null;
    if (segurada !== null) {
      const motivo = `estável segurada (${segurada}); solte com --soltar`;
      if (estado.ultimoMotivo !== motivo) { log(`aguardando: ${motivo}`); gravarEstado({ ...estado, ultimoMotivo: motivo }); }
      return;
    }
    if (estado.falhou?.chave === chave && Date.now() - estado.falhou.em < ESPERA_FALHA_MS) return;
    log(`=== ${decisao.acao} (${decisao.motivo}) no origin/main ${sha.slice(0, 12)}`);
    const erro = decisao.acao === "staging" ? fazerStaging(sha) : decisao.acao === "promover" ? promover(sha, base) : subirBase(sha, base);
    if (erro === null) {
      log(`=== ${decisao.acao} ok`);
      gravarEstado({ ...lerEstado(), falhou: null, ultimoMotivo: null });
      avisar(decisao.acao === "staging" ? "staging publicado" : decisao.acao === "promover" ? `v${base} estável` : "base do main subiu", decisao.acao === "staging" ? "Os staging deste Mac se atualizam sozinhos; vira estável em 24 h se ficar de pé." : decisao.acao === "promover" ? "Os apps das pessoas baixam a versão nova sozinhos." : `main agora em ${proximaBase(base)}.`);
    } else {
      log(`=== ${decisao.acao} FALHOU: ${erro}`);
      gravarEstado({ ...lerEstado(), falhou: { chave, em: Date.now(), erro } });
      avisar(`${decisao.acao} falhou`, `${erro}. Tento de novo em 1 h (log: ~/Library/Logs/meu-bot-release.log)`);
    }
  } catch (e) {
    log(`rodada quebrou: ${e?.stack ?? e}`);
  } finally { rmSync(lock, { recursive: true, force: true }); }
}

/** Troca os apps staging locais (build do main, versão sem sufixo) pelos da última release staging: daí em diante, eles se atualizam pelo atualizador. */
function instalarStagingDaRelease() {
  const tag = sh("gh", ["release", "list", "--limit", "30", "--json", "tagName,isPrerelease", "-q", '[.[] | select(.isPrerelease) | .tagName][0]']);
  if (!tag) { console.log("sem release staging no GitHub: nada a instalar"); return; }
  const tmp = mkdtempSync(join(tmpdir(), "meu-bot-staging-"));
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  for (const app of STAGING_APPS) {
    const zip = `${app}-${tag.slice(1)}-${arch}.zip`;
    if (spawnSync("gh", ["release", "download", tag, "-p", zip, "-D", tmp], { cwd: PRINCIPAL, stdio: "inherit" }).status !== 0) { console.log(`✗ não baixei ${zip}`); continue; }
    // Só fecha o app parado (scripts/app-fechar.mjs pergunta ao próprio app); em uso, este fica como está.
    if (spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), "app-fechar.mjs"), app, ...(process.argv.includes("--forcar") ? ["--forcar"] : [])], { stdio: "inherit" }).status !== 0) { console.log(`✗ ${app} não foi trocado: está em uso (rode de novo quando a pessoa parar; --forcar só se ela mandou)`); continue; }
    const destino = join(HOME, "Applications", `${app}.app`);
    rmSync(destino, { recursive: true, force: true });
    execFileSync("ditto", ["-x", "-k", join(tmp, zip), join(HOME, "Applications")]);
    console.log(`✓ ${app} ${tag} da release em ${destino}`);
  }
  rmSync(tmp, { recursive: true, force: true });
}

/** Grava o plist e (re)carrega o agente no launchd, sem tocar nos apps staging instalados. */
function instalarAgente() {
  const uid = process.getuid();
  // O agente roda do worktree da release (no origin/main a cada rodada), não do checkout principal, que outras sessões
  // usam e pode estar em outro branch. Quem parte é o checkout principal: se o worktree sumir, a partida o recria.
  shOu("git", ["fetch", "-q", "--tags", "origin", "main"]);
  if (!prepararWorktree(sh("git", ["rev-parse", "origin/main"]))) { console.error(`✗ não preparei o worktree ${WT} (log: ${LOG})`); process.exit(1); }
  if (!existsSync(join(WT, "scripts", "release-auto.mjs"))) { console.error("✗ o origin/main ainda não tem scripts/release-auto.mjs: instale depois do merge"); process.exit(1); }
  // ~/.local/bin: o uv, que acha o Python 3.10+ do instalador .dmg (scripts/dmg.mjs); o do macOS é 3.9.
  const path = ["/opt/homebrew/bin", "/usr/local/bin", join(homedir(), ".local", "bin"), dirname(process.execPath), "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":");
  // Conta nova no macOS não tem ~/Library/LaunchAgents até alguém criar um agente.
  mkdirSync(dirname(PLIST), { recursive: true });
  writeFileSync(PLIST, plistDoAgente({ rotulo: ROTULO, node: process.execPath, principal: PRINCIPAL, wt: WT, path, log: LOG, quietudeMin: ESPERA_MIN }));
  spawnSync("launchctl", ["bootout", `gui/${uid}/${ROTULO}`], { stdio: "ignore" });
  // O bootout é assíncrono: o bootstrap logo em seguida pode dar "Input/output error" enquanto o antigo descarrega.
  let ok = false, ultimoErro = "";
  for (let i = 0; i < 10 && !ok; i++) { if (i > 0) spawnSync("sleep", ["1"]); const r = spawnSync("launchctl", ["bootstrap", `gui/${uid}`, PLIST], { encoding: "utf8" }); ok = r.status === 0; ultimoErro = (r.stderr || "").trim(); }
  if (!ok) { console.error(`✗ o launchd não carregou ${PLIST}${ultimoErro ? `: ${ultimoErro}` : ""}`); process.exit(1); }
  console.log(`✓ agente ${ROTULO} instalado (a cada 10 min; log em ${LOG})`);
}
function instalar() {
  instalarAgente();
  instalarStagingDaRelease();
}

const modo = process.argv[2] ?? "--check";
if (modo === "--run") rodada();
else if (modo === "--instalar") instalar();
else if (modo === "--religar") instalarAgente();
else if (modo === "--desinstalar") { spawnSync("launchctl", ["bootout", `gui/${process.getuid()}/${ROTULO}`], { stdio: "ignore" }); rmSync(PLIST, { force: true }); console.log(`✓ agente ${ROTULO} removido`); }
else if (modo === "--segurar") { mkdirSync(ESTADO, { recursive: true }); writeFileSync(SEGURAR, `${process.argv.slice(3).join(" ") || "sem motivo escrito"}\n`); log(`estável segurada: ${motivoSegurar()}`); console.log(`✓ o agente não promove a estável até --soltar (${motivoSegurar()})`); }
else if (modo === "--soltar") { rmSync(SEGURAR, { force: true }); log("trava da estável solta"); console.log("✓ trava solta: a promoção volta na rodada seguinte, se couber"); }
else if (modo === "--check") {
  const { sha, base, tag, decisao } = olhar();
  const e = lerEstado();
  console.log(`origin/main ${sha.slice(0, 12)} · base ${base} · staging no HEAD: ${tag ?? "nenhum"}`);
  console.log(`decisão: ${decisao.acao} — ${decisao.motivo}`);
  if (motivoSegurar() !== null) console.log(`estável segurada: ${motivoSegurar()} (solte com --soltar)`);
  console.log(`site: staging no commit ${e.siteStagingDe ?? "ainda não anotado"} (acompanha a main)${e.siteFalhouEm ? ` · última publicação do staging falhou em ${new Date(e.siteFalhouEm).toLocaleString("pt-BR")}` : ""} · produção só com aprovação (site-publicar.mjs --aprovar <sha>, depois --producao; --conferir mostra os dois) · ${e.siteDe ? `última estável anotada: ${e.siteDe}` : "ainda não anotou a estável"}`);
  const { saem, ficam, bytes } = limparOut(WT);
  console.log(`out/: ${saem.length === 0 ? "nada a limpar" : `${saem.length} arquivo(s) de versões antigas saem na próxima rodada (${emGB(bytes)})`} · ficam as ${VERSOES_NO_OUT} últimas versões de cada app${ficam.length === 0 ? "" : ` e ${ficam.length} arquivo(s) antigos sem cópia igual no GitHub`}`);
  if (e.falhou) console.log(`última falha: ${e.falhou.chave} em ${new Date(e.falhou.em).toLocaleString("pt-BR")}: ${e.falhou.erro}`);
  console.log(`agente: ${existsSync(PLIST) ? "instalado" : "não instalado"} · worktree: ${WT}${existsSync(WT) ? "" : " (ainda não criado)"} · log: ${LOG}`);
} else { console.error("uso: node scripts/release-auto.mjs --check | --run | --instalar | --religar | --desinstalar | --segurar \"motivo\" | --soltar"); process.exit(64); }
