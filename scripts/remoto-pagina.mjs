// Gera o que a página do "Acesso pela web" (conta-api/public/remoto) usa e não é escrito lá: a criptografia, que é a
// mesma do app (src/shared/acesso-web-cripto.ts, só sem os tipos), e o marked e o DOMPurify, servidos por nós.
// Rode depois de mudar a criptografia ou de atualizar os dois: node scripts/remoto-pagina.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pagina = path.join(raiz, "conta-api", "public", "remoto");
export const criptoDaPagina = () => "// Gerado por scripts/remoto-pagina.mjs a partir de src/shared/acesso-web-cripto.ts: não edite aqui.\n"
  + stripTypeScriptTypes(readFileSync(path.join(raiz, "src", "shared", "acesso-web-cripto.ts"), "utf8")).replace(/[^\S\n]+$/gm, "").replace(/(\S)[^\S\n]{2,}/g, "$1 ").replace(/\n{3,}/g, "\n\n");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(path.join(pagina, "vendor"), { recursive: true });
  writeFileSync(path.join(pagina, "cripto.js"), criptoDaPagina());
  for (const [de, para] of [["marked/lib/marked.esm.js", "marked.js"], ["marked/LICENSE", "marked-LICENSE.txt"], ["dompurify/dist/purify.es.mjs", "purify.js"], ["dompurify/LICENSE", "purify-LICENSE.txt"]]) {
    const texto = readFileSync(path.join(raiz, "node_modules", de), "utf8").replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n");
    writeFileSync(path.join(pagina, "vendor", para), texto);
  }
  console.log("remoto-pagina: cripto.js e vendor/ gerados");
}
