#!/usr/bin/env node
// Instala ou atualiza o provisionador (backend-colima/provisionador.js) numa máquina, entrando como root pelo alias.
// Enquanto o meu-bot-admin não tem o botão, é por aqui. O token vem do ambiente e nunca vai para a linha de comando.
//
//   npm run build:main
//   PROVISIONADOR_TOKEN=... node scripts/provisionador-instalar.mjs --host <alias do root> --api https://conta-staging.agentesgrok.com \
//     --endereco <host ou IP público> --vagas 5 [--porta 22] [--maquina meu-box-compartilhado]
//   node scripts/provisionador-instalar.mjs --host <alias do root>          (só atualiza o programa e as receitas)
//   --instancia staging: a instância que atende a conta de staging, ao lado da de produção, na mesma máquina (com
//   --api https://conta-staging.agentesgrok.com e o PROVISIONADOR_TOKEN do staging na primeira vez).
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const { receitasDoProvisionador, configDoProvisionador } = createRequire(import.meta.url)(join(raiz, "dist/main/admin/provisionador-core.js"));
const arg = (nome) => { const i = process.argv.indexOf(`--${nome}`); return i === -1 ? undefined : process.argv[i + 1]; };
const host = arg("host");
if (host === undefined || !/^[A-Za-z0-9._-]{1,80}$/.test(host)) { console.error("uso: --host <alias do root> [--instancia staging] [--api … --endereco … --vagas N]"); process.exit(2); }
const instancia = arg("instancia") ?? "producao";
if (instancia !== "producao" && instancia !== "staging") { console.error("--instancia: producao ou staging"); process.exit(2); }

const tmp = mkdtempSync(join(tmpdir(), "provisionador-"));
try {
  const arquivos = [join(raiz, "backend-colima/provisionador.js"), join(raiz, "backend-colima/install-provisionador.sh"), join(tmp, "receitas.json")];
  writeFileSync(join(tmp, "receitas.json"), JSON.stringify(receitasDoProvisionador()), { mode: 0o600 });
  if (arg("api") !== undefined) {
    const c = configDoProvisionador({ api: arg("api"), token: process.env.PROVISIONADOR_TOKEN, maquina: arg("maquina") ?? "meu-box-compartilhado", endereco: arg("endereco"), porta: Number(arg("porta") ?? "22"), vagas: Number(arg("vagas")) });
    if ("erro" in c) { console.error(c.erro); process.exit(2); }
    writeFileSync(join(tmp, "config.json"), JSON.stringify(c), { mode: 0o600 });
    arquivos.push(join(tmp, "config.json"));
  }
  const stage = "/root/.cache/meu-bot-provisionador-envio";
  execFileSync("ssh", ["--", host, `rm -rf ${stage}; umask 077; mkdir -p ${stage}`], { stdio: "inherit" });
  execFileSync("scp", ["-q", "--", ...arquivos, `${host}:${stage}/`], { stdio: "inherit" });
  const out = execFileSync("ssh", ["--", host, `INSTANCIA=${instancia} bash ${stage}/install-provisionador.sh 2>&1; rm -rf ${stage}`], { encoding: "utf8" });
  process.stdout.write(out);
  process.exit(/^PROVISIONADOR=ok /m.test(out) ? 0 : 1);
} finally { rmSync(tmp, { recursive: true, force: true }); }
