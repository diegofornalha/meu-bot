// Gera o instalador Windows (`out/<nome>-<versão>-x64-setup.exe`) da pasta que o package.mjs e o fuses.mjs deixaram
// em out/<nome>-win32-x64. Uso: node scripts/instalador-win.mjs --variant client-staging [--versao 0.2.0-staging.3]
// (ou --produto <pasta>, para um app derivado cuja ficha diz "windows": true)
//
// O instalador é NSIS, feito pelo electron-builder só nesta etapa (`prepackaged`: ele não reempacota nem toca no .exe,
// que já leva os fuses e a integridade do asar). Instala por usuário em %LOCALAPPDATA%\Programs\meu-bot (o nome do
// pacote, não o do produto: conferido no runner Windows, .github/workflows/windows.yml), sem pedir
// administrador; `/S` instala em silêncio e `--updated --force-run` reabre o app depois (o caminho da atualização).
// Roda neste Mac: o conjunto NSIS "1.2.1" do electron-builder é nativo em arm64 (o antigo é x86_64 e pede Rosetta).
// Sem assinatura Authenticode: o SmartScreen avisa na instalação. A atualização é conferida pela assinatura Ed25519.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { Arch, Platform, build } from "electron-builder";
import { empacotado, exigeWindows, icoOf, produtoFromArgv, versaoFromArgv } from "./produtos.mjs";

/** Nome do instalador de um app numa versão: o mesmo que a release publica e o atualizador procura. */
export const nomeDoInstalador = (nome, versao) => `${nome}-${versao}-x64-setup.exe`;

/**
 * O nome da pasta de instalação, quando não é a de sempre ("meu-bot", o nome do pacote): o derivado usa o nome dele, e
 * o meu-bot estável, "meu-bot-estavel", porque a pasta "meu-bot" já é do meu-bot-staging (a primeira a sair para
 * Windows) e dois apps na mesma pasta se apagariam ao desinstalar um. Só muda a pasta: o instalador é feito do app já
 * empacotado (prepackaged), então nome do app, dados (%APPDATA%\meu-bot) e appId continuam os mesmos.
 */
export const pastaDoInstalador = (produto) => (produto.variant === "derivado" ? produto.nome : produto.canal === "estavel" ? `${produto.nome}-estavel` : null);

/** O conjunto NSIS do electron-builder. */
const NSIS = "1.2.1";

/** Configuração do electron-builder para o instalador de um produto; pura, para o teste conferir. */
export function configDoInstalador(produto, versao, saida) {
  const ico = icoOf(produto);
  return {
    appId: produto.bundleId,
    productName: produto.nome,
    // A pasta de instalação (%LOCALAPPDATA%\Programs\<nome>) sai do nome do PACOTE, que é "meu-bot" para todo app da
    // tabela. Um derivado leva o nome dele, para não instalar por cima do app do core nem de outro derivado.
    extraMetadata: { version: versao, ...(pastaDoInstalador(produto) === null ? {} : { name: pastaDoInstalador(produto) }) },
    directories: { output: saida },
    toolsets: { nsis: NSIS },
    publish: null,
    win: { icon: ico, signAndEditExecutable: false, target: [{ target: "nsis", arch: ["x64"] }] },
    nsis: {
      oneClick: true,
      perMachine: false,
      artifactName: nomeDoInstalador(produto.nome, versao),
      installerIcon: ico,
      uninstallerIcon: ico,
      shortcutName: produto.nome,
      uninstallDisplayName: produto.nome,
      runAfterFinish: true,
      // Desinstalar não apaga conversas nem configurações (%APPDATA%\<pasta de dados>).
      deleteAppDataOnUninstall: false,
      // Sem o .blockmap da atualização diferencial do electron-updater: o atualizador é o nosso.
      differentialPackage: false,
    },
  };
}

/**
 * No Windows, o conjunto NSIS abre por um makensis.cmd, e o cross-spawn 7.1 (o que fecha a injeção de comando) dobra as
 * aspas dos argumentos de um .cmd: o makensis lê `unterminated string` e o instalador não sai. Aqui o electron-builder
 * recebe a pasta do makensis.exe do MESMO conjunto, já conferido por ele, e o chama direto (`Bin/makensis.exe`).
 * Recebe o caminho do .cmd; devolve a pasta para ELECTRON_BUILDER_NSIS_DIR.
 */
export const pastaDoMakensisExe = (cmd) => join(dirname(cmd), "windows");

if (import.meta.filename === resolve(process.argv[1] ?? "")) {
  const produto = produtoFromArgv();
  exigeWindows(produto, "win32");
  const versao = versaoFromArgv() ?? JSON.parse(readFileSync("package.json", "utf8")).version;
  const { pasta, app } = empacotado(produto, "win32");
  if (!existsSync(app)) { console.error(`✗ falta ${app}: rode scripts/package.mjs e scripts/fuses.mjs com --plataforma win32 antes`); process.exit(1); }
  const destino = join("out", nomeDoInstalador(produto.nome, versao));
  // Pasta de trabalho própria do produto: o electron-builder deixa nela o .7z intermediário e o builder-debug.yml.
  const saida = join("out", `${produto.nome}-instalador-win`);
  rmSync(saida, { recursive: true, force: true });
  rmSync(destino, { force: true });
  mkdirSync(saida, { recursive: true });
  try {
    if (process.platform === "win32" && !process.env.ELECTRON_BUILDER_NSIS_DIR) {
      const { getMakeNsisPath } = createRequire(import.meta.url)("app-builder-lib/out/toolsets/windows.js");
      const pastaExe = pastaDoMakensisExe((await getMakeNsisPath(NSIS, null)).path);
      if (!existsSync(join(pastaExe, "Bin", "makensis.exe"))) throw new Error(`falta Bin/makensis.exe em ${pastaExe}: o conjunto NSIS ${NSIS} mudou de forma`);
      // O electron-builder procura o elevate.exe na mesma pasta; no conjunto ele fica um nível acima.
      copyFileSync(join(dirname(pastaExe), "elevate.exe"), join(pastaExe, "elevate.exe"));
      process.env.ELECTRON_BUILDER_NSIS_DIR = pastaExe;
    }
    await build({ targets: Platform.WINDOWS.createTarget("nsis", Arch.x64), prepackaged: pasta, publish: "never", config: configDoInstalador(produto, versao, saida) });
  } catch (e) {
    console.error(`✗ o electron-builder não gerou o instalador: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
  renameSync(join(saida, nomeDoInstalador(produto.nome, versao)), destino);
  rmSync(saida, { recursive: true, force: true });
  console.log("Instalador Windows:", destino);
}
