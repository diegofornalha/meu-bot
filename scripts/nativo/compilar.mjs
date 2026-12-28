// Compila scripts/nativo/localizacao.m (a autorização de localização do macOS) com o clang das Command Line Tools.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function compilarLocalizacao(destino, arch) {
  const fonte = fileURLToPath(new URL("./localizacao.m", import.meta.url));
  execFileSync("clang", ["-arch", arch === "x64" ? "x86_64" : arch, "-mmacosx-version-min=12.0", "-Os", "-fobjc-arc", "-fvisibility=hidden", "-Wall", "-Werror",
    "-bundle", "-undefined", "dynamic_lookup", "-framework", "Foundation", "-framework", "CoreLocation", fonte, "-o", destino], { stdio: "inherit" });
}
