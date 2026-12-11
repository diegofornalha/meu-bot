#!/usr/bin/env node
// "Permitir suporte" do lado de quem dá suporte: acha o acesso que o app da pessoa gravou na conta (máquina, porta do
// `-R` e token da sessão, src/main/suporte-remoto), abre o `ssh -L` até a máquina e imprime a configuração do MCP para
// o Claude Code deste Mac falar com o controle do app dela.
//
//   MEU_BOT_ADMIN_TOKEN=… node scripts/suporte-conectar.mjs --email pessoa@exemplo.com --ssh meu-root-root
//   node scripts/suporte-conectar.mjs --email pessoa@exemplo.com --ssh meu-root-root --d1 [--staging]
//
// Pela API de admin (GET /admin/visao e GET /admin/contas/:id/devices/:device/suporte-remoto), cada leitura fica na
// auditoria da conta. Com --d1 lê direto do banco pelo wrangler (logado neste Mac): use só quando a API não serve, e
// diga à pessoa. O token do admin vem só da variável de ambiente, nunca por argumento.
//
//   --ssh    o host do ~/.ssh/config DESTE Mac que chega à máquina dela (a porta do -R escuta no 127.0.0.1 de lá)
//   --local  a porta deste Mac para o túnel (padrão: a mesma porta de lá)
// O ssh -L fica em primeiro plano: Ctrl+C encerra. O acesso vence sozinho em até 2 h, ou quando ela desliga.
import { spawn, spawnSync } from "node:child_process";

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const tem = (n) => process.argv.includes(n);
const staging = tem("--staging");
const API = staging ? "https://conta-staging.agentesgrok.com" : "https://conta.agentesgrok.com";
const email = (arg("--email") ?? "").trim().toLowerCase();
const ssh = arg("--ssh");
const falhar = (m) => { console.error(`✗ ${m}`); process.exit(1); };
if (!/^[^@\s]+@[^@\s]+$/.test(email) || ssh === undefined || !/^[A-Za-z0-9][A-Za-z0-9._@-]*$/.test(ssh)) falhar("uso: --email <e-mail da pessoa> --ssh <host do ~/.ssh/config> [--d1] [--staging] [--local <porta>]");

async function pelaApi() {
  const token = process.env.MEU_BOT_ADMIN_TOKEN;
  if (!token) falhar("sem MEU_BOT_ADMIN_TOKEN (o token de acesso de uma conta admin); ou use --d1");
  const get = async (rota) => { const r = await fetch(API + rota, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } }); if (r.status !== 200) falhar(`${rota}: HTTP ${r.status}`); return r.json(); };
  const visao = await get("/admin/visao");
  const conta = (visao.contas ?? []).find((c) => String(c.email).toLowerCase() === email);
  if (!conta) falhar(`nenhuma conta com o e-mail ${email}`);
  const acessos = [];
  for (const d of conta.devices ?? []) {
    const r = await get(`/admin/contas/${conta.id}/devices/${d.id}/suporte-remoto`);
    for (const a of r.acessos ?? []) acessos.push({ ...a, device: d.name ?? d.id });
  }
  return acessos;
}

function peloBanco() {
  const banco = staging ? ["conta-staging", "--env", "staging"] : ["conta"];
  const sql = `SELECT s.app, s.maquina, s.porta, s.token, s.aberto_em AS abertoEm, s.expira_em AS expiraEm, COALESCE(d.name, s.device_id) AS device FROM devices_suporte_remoto s JOIN contas c ON c.id = s.conta_id LEFT JOIN devices d ON d.conta_id = s.conta_id AND d.id = s.device_id WHERE lower(c.email) = '${email.replace(/'/g, "''")}' AND s.expira_em > strftime('%Y-%m-%dT%H:%M:%fZ','now') ORDER BY s.aberto_em DESC`;
  const r = spawnSync("npx", ["wrangler", "d1", "execute", banco[0], ...banco.slice(1), "--remote", "--json", "--command", sql], { cwd: new URL("../conta-api/", import.meta.url).pathname, encoding: "utf8" });
  if (r.status !== 0) falhar(`wrangler: ${(r.stderr || r.stdout).trim().split("\n").pop()}`);
  return JSON.parse(r.stdout)[0]?.results ?? [];
}

const acessos = tem("--d1") ? peloBanco() : await pelaApi();
if (acessos.length === 0) falhar(`${email} não está com o "Permitir suporte" ligado (ou ele já venceu). Peça para escrever "permitir suporte" no chat e confirmar.`);
const a = acessos[0];
const local = Number(arg("--local") ?? a.porta);
console.log(`✓ ${email} · ${a.app} no computador "${a.device}" · pela máquina "${a.maquina}", porta ${a.porta} · vale até ${a.expiraEm}`);
console.log(`\nMCP (Claude Code deste Mac):\n  claude mcp add --transport http suporte-${a.app} http://127.0.0.1:${local}/mcp --header "Authorization: Bearer ${a.token}"\n`);
console.log(`▸ túnel: ssh -N -L 127.0.0.1:${local}:127.0.0.1:${a.porta} ${ssh}   (Ctrl+C encerra)`);
const t = spawn("ssh", ["-N", "-o", "ExitOnForwardFailure=yes", "-L", `127.0.0.1:${local}:127.0.0.1:${a.porta}`, ssh], { stdio: "inherit" });
t.on("exit", (c) => process.exit(c ?? 0));
