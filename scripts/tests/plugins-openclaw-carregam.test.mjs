// O OpenClaw carrega os plugins locais pelo jiti, que compila cada arquivo como função: `await` no nível do módulo
// vira "SyntaxError: await is only valid in async functions…" e o plugin inteiro não carrega (a guarda 1.7.0 ficou
// assim, desligada sem avisar). O Node puro aceita, então `node --check` e os testes que importam o arquivo não veem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

/** Compila o fonte como script (onde `await` solto é erro), sem os `import`/`export` e o `import.meta` de módulo. */
export function compilaSemAwaitDeModulo(fonte) {
  const corpo = fonte.replace(/^import\s[^;]*;/gm, "").replace(/^export\s+default\s+/gm, "void ").replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, "").replace(/^export\s*\{[^}]*\};?/gm, "").replace(/\bimport\.meta\b/g, "({})");
  new vm.Script(corpo);
}

test("o verificador pega await no nível do módulo e deixa passar o await dentro de função", () => {
  assert.throws(() => compilaSemAwaitDeModulo(`import fs from "node:fs";\nif (x()) await cli();\n`), /await is only valid/);
  compilaSemAwaitDeModulo(`import fs from "node:fs";\nexport async function f() { await g(); }\nexport const a = import.meta.url;\nexport default { id: "x" };\n`);
});

for (const plugin of ["guarda", "crm"]) {
  test(`plugin ${plugin}: nenhum arquivo tem await no nível do módulo (o jiti do OpenClaw recusa)`, () => {
    const dir = join(import.meta.dirname, "..", "..", "backend-colima", plugin);
    const arquivos = readdirSync(dir).filter((f) => /\.(js|mjs)$/.test(f));
    assert.ok(arquivos.includes("index.js"));
    for (const f of arquivos) assert.doesNotThrow(() => compilaSemAwaitDeModulo(readFileSync(join(dir, f), "utf8")), `${plugin}/${f}`);
  });
}
