#!/usr/bin/env node
/**
 * `claude` de mentira para o teste das perguntas com opções (perguntas.test.mjs). Fala o stream-json da CLI e, quando
 * recebe --input-format stream-json e --permission-prompt-tool stdio, faz como a CLI 2.1.358 em duas vias: lê o pedido
 * numa linha JSON, pergunta pela AskUserQuestion com um control_request, espera o control_response pelo stdin e só sai
 * quando o stdin fecha. Sem essas opções responde em uma via, como o claude-falso.sh.
 *
 * FAKE_DIR guarda: n (contador), log (nº|args), prompt-N (o pedido), entrada-N (cada linha de controle recebida),
 * fim-N (como a chamada acabou: "ok", "SIGTERM" ou "stdin-aberto") e `cena`, que diz o que a próxima chamada faz:
 *   pergunta      (padrão) um texto curto, a pergunta, e depois a resposta que chegou
 *   permissao     antes da pergunta, pede permissão para o Bash
 *   desconhecido  manda um pedido de controle que não é can_use_tool e responde em texto
 *   invalida      uma pergunta sem opções
 *   cancelada     pergunta e, quando aparecer $FAKE_DIR/cancelar, desiste dela (control_cancel_request)
 *   recusa-opcoes sai com "unknown option" se receber as opções de duas vias
 *   texto         só responde em texto
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const args = process.argv.slice(2);
if (args[0] === "--version") { console.log(process.env.FAKE_VERSAO || "2.1.358 (Claude Code)"); process.exit(0); }
const dir = process.env.FAKE_DIR;
if (!dir) { console.error("FAKE_DIR?"); process.exit(2); }
const arq = (f) => path.join(dir, f);
const ler = (f, padrao) => { try { return fs.readFileSync(arq(f), "utf8"); } catch { return padrao; } };
const n = Number(ler("n", "0")) + 1;
fs.writeFileSync(arq("n"), String(n));
fs.appendFileSync(arq("log"), `${n}|${args.join(" ")}\n`);
const cena = ler("cena", "pergunta").trim() || "pergunta";
const duasVias = args.includes("--permission-prompt-tool") && args[args.indexOf("--input-format") + 1] === "stream-json";
const S = "sess-0002-bbbb";
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const emitir = (ev) => process.stdout.write(`${JSON.stringify(ev)}\n`);
const fim = (como) => fs.writeFileSync(arq(`fim-${n}`), como);
process.on("SIGTERM", () => { fim("SIGTERM"); process.exit(143); });

const PERGUNTAS = [
  { question: "Qual cor você prefere?", header: "Cor", options: [{ label: "Azul", description: "O azul de sempre" }, { label: "Verde", description: "O verde novo" }], multiSelect: false },
  { question: "Quais frutas você quer?", header: "Frutas", options: [{ label: "Maçã", description: "" }, { label: "Uva", description: "" }, { label: "Manga", description: "" }], multiSelect: true },
];
function texto(t) {
  emitir({ type: "stream_event", event: { type: "content_block_start", content_block: { type: "text" } } });
  emitir({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: t } } });
  emitir({ type: "stream_event", event: { type: "content_block_stop" } });
}
const resultado = (t) => emitir({ type: "result", subtype: "success", session_id: S, result: t, usage: { input_tokens: 3, output_tokens: 4 } });
function comeco() {
  // A transcrição que o --resume acha: ~/.claude/projects/<cwd com / e . trocados por ->/<S>.jsonl
  const proj = path.join(process.env.HOME || "", ".claude", "projects", process.cwd().replace(/[/.]/g, "-"));
  fs.mkdirSync(proj, { recursive: true }); fs.appendFileSync(path.join(proj, `${S}.jsonl`), '{"type":"user"}\n');
  emitir({ type: "system", subtype: "init", session_id: S });
}

if (duasVias && cena === "recusa-opcoes") { console.error("error: unknown option '--permission-prompt-tool'"); process.exit(1); }

if (!duasVias) {
  let pedido = ""; for await (const d of process.stdin) pedido += d;
  fs.writeFileSync(arq(`prompt-${n}`), pedido);
  comeco(); texto(`resposta em uma via, chamada ${n}`); resultado(`resposta em uma via, chamada ${n}`);
  fim("ok"); process.exit(0);
}

// Duas vias: uma linha JSON por mensagem; as respostas de controle chegam pelo request_id.
const esperas = new Map(); const chegadas = new Map();
let pedido = null; let aoPedido = null; let fechou = false; let aoFechar = null;
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (linha) => {
  let m; try { m = JSON.parse(linha); } catch { return; }
  if (m.type === "user" && pedido === null) { pedido = m; if (aoPedido) aoPedido(); return; }
  fs.appendFileSync(arq(`entrada-${n}`), `${linha}\n`);
  if (m.type !== "control_response" || !m.response) return;
  const id = m.response.request_id;
  if (esperas.has(id)) { esperas.get(id)(m.response); esperas.delete(id); } else chegadas.set(id, m.response);
});
rl.on("close", () => { fechou = true; if (aoFechar) aoFechar(); });
const resposta = (id) => (chegadas.has(id) ? Promise.resolve(chegadas.get(id)) : new Promise((r) => esperas.set(id, r)));
const pedir = (id, request) => { emitir({ type: "control_request", request_id: id, request }); return resposta(id); };

if (pedido === null) await new Promise((r) => { aoPedido = r; });
fs.writeFileSync(arq(`prompt-${n}`), String(pedido.message?.content?.[0]?.text ?? ""));
comeco();

async function perguntar(perguntas) {
  emitir({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: "toolu_1", name: "AskUserQuestion", input: { questions: perguntas } }] }, session_id: S });
  const pronta = pedir("req-1", { subtype: "can_use_tool", tool_name: "AskUserQuestion", display_name: "AskUserQuestion", input: { questions: perguntas }, tool_use_id: "toolu_1", requires_user_interaction: true });
  let r;
  if (cena === "cancelada") {
    while (!fs.existsSync(arq("cancelar"))) await pausa(30);
    emitir({ type: "control_cancel_request", request_id: "req-1" });
    r = { response: { behavior: "deny", message: "cancelada pela CLI" } };
  } else r = await pronta;
  const d = r.response || {};
  if (d.behavior === "allow") {
    const answers = d.updatedInput?.answers ?? {};
    const dito = Object.entries(answers).map(([p, v]) => `"${p}"="${Array.isArray(v) ? v.join(",") : v}"`).join(", ");
    emitir({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content: `Your questions have been answered: ${dito}. You can now continue with these answers in mind.` }] }, tool_use_result: { questions: d.updatedInput?.questions ?? perguntas, answers }, session_id: S });
    texto(`Anotado: ${dito}`);
  } else {
    emitir({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", is_error: true, content: String(d.message ?? r.error ?? "") }] }, tool_use_result: `Error: ${String(d.message ?? r.error ?? "")}`, session_id: S });
    texto("Fiquei sem a resposta: sigo pelo caminho mais seguro.");
  }
}

if (cena === "desconhecido") {
  const r = await pedir("req-0", { subtype: "hook_callback", callback_id: "x" });
  texto(`pedido desconhecido respondido com ${r.subtype}`);
} else if (cena === "texto") {
  texto("só texto, em duas vias");
} else {
  if (cena === "permissao") {
    emitir({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: "toolu_0", name: "Bash", input: { command: "touch x" } }] }, session_id: S });
    const r = await pedir("req-0", { subtype: "can_use_tool", tool_name: "Bash", input: { command: "touch x" }, tool_use_id: "toolu_0" });
    emitir({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_0", is_error: true, content: String(r.response?.message ?? "") }] }, session_id: S });
  }
  texto("Antes de começar, uma dúvida.");
  await perguntar(cena === "invalida" ? [{ question: "Sem opções?", header: "Vazia", options: [], multiSelect: false }] : PERGUNTAS);
}
resultado("fim do turno em duas vias");
// A CLI de verdade só sai quando o stdin fecha: se o backend esquecer de fechar, o teste vê "stdin-aberto".
if (!fechou) await Promise.race([new Promise((r) => { aoFechar = r; }), pausa(5000)]);
fim(fechou ? "ok" : "stdin-aberto");
process.exit(fechou ? 0 : 3);
