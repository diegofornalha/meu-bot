// Compila scripts/nativo/localizacao.m (a autorização de localização do macOS) com o clang das Command Line Tools.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function compilarLocalizacao(destino, arch) {
  const fonte = fileURLToPath(new URL("./localizacao.m", import.meta.url));
  try {
    execFileSync("clang", ["-arch", arch === "x64" ? "x86_64" : arch, "-mmacosx-version-min=12.0", "-Os", "-fobjc-arc", "-fvisibility=hidden", "-Wall", "-Werror",
      "-bundle", "-undefined", "dynamic_lookup", "-framework", "Foundation", "-framework", "CoreLocation", fonte, "-o", destino], { stdio: "inherit" });
  } catch (e) {
    // Sem o clang (Mac sem as Command Line Tools) o erro cru é "spawnSync clang ENOENT", que não diz o que fazer.
    throw new Error(`não compilei o módulo de localização do macOS (${fonte}): ${e instanceof Error ? e.message.split("\n")[0] : String(e)}. Este passo precisa do clang das Command Line Tools: rode "xcode-select --install" e empacote de novo.`);
  }
}
