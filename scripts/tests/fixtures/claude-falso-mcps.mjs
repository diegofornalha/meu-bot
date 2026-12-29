/**
 * CLI de mentira para a lista dos MCPs (mcps-agora.js): fala o canal de controle (`initialize`, `mcp_status`) com os
 * servidores que recebeu em `--mcp-config` e os de FAKE_DIR/cena.json, e, num turno comum, os anuncia no evento de
 * abertura. Cada chamada deixa em FAKE_DIR o que recebeu (`chamada-N.json`), o que leu do stdin (`entrada-N`) e como
 * terminou (`fim-N`). A cena: `mcps` ({ nome: resposta }), `pendentes` (quantas consultas um servidor leva para ligar),
 * `modo` ("mudo", "recusa", "sem-lista", "cai", "teimosa").
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2), DIR = process.env.FAKE_DIR, arq = (f) => path.join(DIR, f);
if (args[0] === "--version") { console.log("2.1.358 (Claude Code)"); process.exit(0); }
const n = (existsSync(arq("n")) ? Number(readFileSync(arq("n"), "utf8")) : 0) + 1; writeFileSync(arq("n"), String(n));
const cena = JSON.parse(readFileSync(arq("cena.json"), "utf8"));
const diz = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const valores = (flag) => args.flatMap((a, i) => (a === flag ? [args[i + 1]] : []));
const configs = valores("--mcp-config").map((v) => ({ arquivo: !v.startsWith("{"), servidores: JSON.parse(v.startsWith("{") ? v : readFileSync(v, "utf8")).mcpServers }));
writeFileSync(arq(`chamada-${n}.json`), JSON.stringify({ pid: process.pid, args, configs, cwd: process.cwd(), porteiro: process.env.MEU_BOT_PORTEIRO, casa: process.env.HOME }));
const fim = (como, codigo) => { writeFileSync(arq(`fim-${n}`), como); process.exit(codigo); };
process.on("SIGTERM", () => { if (cena.modo !== "teimosa") fim("SIGTERM", 143); });

const daConfig = Object.assign({}, ...configs.map((c) => c.servidores));
const estrito = args.includes("--strict-mcp-config");
let consultas = 0;
function servidores() {
  consultas += 1;
  const nomes = [...Object.keys(daConfig), ...Object.keys(cena.mcps ?? {}).filter((x) => !(x in daConfig) && !estrito)];
  return nomes.map((name) => {
    const c = cena.mcps?.[name] ?? {}, status = consultas <= (cena.pendentes?.[name] ?? 0) ? "pending" : c.status ?? "connected";
    return { name, status, scope: name in daConfig ? "dynamic" : c.scope ?? "user", config: { type: "stdio" }, ...(status === "failed" ? { error: c.error } : {}), ...(status === "connected" ? { tools: c.tools ?? [{ name: "uma" }] } : {}) };
  });
}

if (!args.includes("--input-format")) {
  for await (const _ of process.stdin) { /* o pedido */ }
  diz({ type: "system", subtype: "init", session_id: "sess-turno", mcp_servers: servidores().map((s) => ({ name: s.name, status: s.status })) });
  diz({ type: "stream_event", session_id: "sess-turno", event: { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } } });
  diz({ type: "stream_event", session_id: "sess-turno", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "oi" } } });
  diz({ type: "result", subtype: "success", is_error: false, session_id: "sess-turno", result: "oi", usage: { input_tokens: 1, output_tokens: 1 } });
  fim("turno", 0);
}
if (cena.modo === "cai") { process.stderr.write("Error: faltou token=abc123456789 no arquivo\n"); process.exitCode = 2; writeFileSync(arq(`fim-${n}`), "caiu"); process.exit(2); }
let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => {
  buf += d;
  for (let i = buf.indexOf("\n"); i >= 0; i = buf.indexOf("\n")) {
    const linha = buf.slice(0, i); buf = buf.slice(i + 1); appendFileSync(arq(`entrada-${n}`), `${linha}\n`);
    if (cena.modo === "mudo" || cena.modo === "teimosa") continue;
    const { request_id, request } = JSON.parse(linha), responde = (r) => diz({ type: "control_response", response: { request_id, ...r } });
    if (request.subtype === "initialize") { diz({ type: "system", subtype: "status" }); responde({ subtype: "success", response: { commands: [], models: [] } }); }
    else if (cena.modo === "recusa") responde({ subtype: "error", error: `Unsupported control request subtype: ${request.subtype}` });
    else if (cena.modo === "sem-lista") responde({ subtype: "success", response: {} });
    else responde({ subtype: "success", response: { mcpServers: servidores() } });
  }
});
process.stdin.on("end", () => { if (cena.modo !== "teimosa") fim("ok", 0); });
if (cena.modo === "teimosa") setInterval(() => {}, 1000);
