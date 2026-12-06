// Pasta temporária própria de UM empacotamento. O @electron/packager monta o app em `<tmpdir>/electron-packager` e
// APAGA essa pasta inteira ao começar (packager.js, ensureTempDir). Sem `tmpdir`, ela é a mesma para todo o Mac
// ($TMPDIR/electron-packager): um empacotamento que começava apagava o molde do Electron que outro (outra sessão do
// Claude, o hook de rebuild, a release automática) ainda estava copiando, e o outro morria com "failed to create
// symlink … Electron Framework" ou ENOENT no Info.plist. Com uma pasta por execução ninguém apaga o que é do outro.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SINAIS = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };

/** Cria a pasta e garante que ela some quando este processo terminar: fim normal, erro, process.exit ou sinal. */
export function tmpDoPacote(base = tmpdir()) {
  const dir = mkdtempSync(join(base, "meu-bot-pacote-"));
  const limpar = () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* o sistema limpa o $TMPDIR */ } };
  process.on("exit", limpar);
  // Um sinal mata o processo sem passar pelo "exit": sair por conta própria é o que faz a limpeza rodar.
  for (const [sinal, codigo] of Object.entries(SINAIS)) process.once(sinal, () => process.exit(codigo));
  return dir;
}
