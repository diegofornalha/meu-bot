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
// O ssh -L fica em primeiro plano: Ctrl+C encerra. O acesso vale até ela desligar ou fechar o app (o registro na conta
// vale 30 min e o app dela o renova a cada 10; se o app morre, o registro some sozinho).
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** Host do ~/.ssh/config: nada que comece com "-" (viraria opção do ssh). */
export const SSH_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]*$/;
/** Os argumentos, conferidos: o que falta ou está fora do formato vira `erro`. */
export function lerArgumentos(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const email = (arg("--email") ?? "").trim().toLowerCase();
  const ssh = arg("--ssh");
  const local = arg("--local");
  if (!/^[^@\s']+@[^@\s']+$/.test(email) || ssh === undefined || !SSH_RE.test(ssh)) return { erro: "uso: --email <e-mail da pessoa> --ssh <host do ~/.ssh/config> [--d1] [--staging] [--local <porta>]" };
  if (local !== undefined && !(/^\d{4,5}$/.test(local) && Number(local) >= 1024 && Number(local) <= 65535)) return { erro: "--local: porta de 1024 a 65535" };
  return { email, ssh, local: local === undefined ? null : Number(local), d1: argv.includes("--d1"), staging: argv.includes("--staging") };
}
/** O acesso a usar: o aberto por último entre os que ainda valem e estão no formato; null = nenhum. */
export function acessoMaisRecente(acessos, agora = Date.now()) {
  const bons = (Array.isArray(acessos) ? acessos : []).filter((a) => a !== null && typeof a === "object" && Number.isInteger(a.porta) && a.porta >= 1024 && a.porta <= 65535 && typeof a.token === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(a.token) && Date.parse(a.expiraEm) > agora);
  return bons.sort((x, y) => String(y.abertoEm).localeCompare(String(x.abertoEm)))[0] ?? null;
}

const falhar = (m) => { console.error(`✗ ${m}`); process.exit(1); };

async function pelaApi(api, email) {
  const token = process.env.MEU_BOT_ADMIN_TOKEN;
  if (!token) falhar("sem MEU_BOT_ADMIN_TOKEN (o token de acesso de uma conta admin); ou use --d1");
  const get = async (rota) => {
    try {
      const r = await fetch(api + rota, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } });
      if (r.status !== 200) falhar(`${rota}: HTTP ${r.status}`);
      return await r.json();
    } catch (e) { return falhar(`${rota}: ${e instanceof Error ? e.message : String(e)}`); }
  };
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

function peloBanco(staging, email) {
  const banco = staging ? ["conta-staging", "--env", "staging"] : ["conta"];
  const sql = `SELECT s.app, s.maquina, s.porta, s.token, s.aberto_em AS abertoEm, s.expira_em AS expiraEm, COALESCE(d.name, s.device_id) AS device FROM devices_suporte_remoto s JOIN contas c ON c.id = s.conta_id LEFT JOIN devices d ON d.conta_id = s.conta_id AND d.id = s.device_id WHERE lower(c.email) = '${email}' AND s.expira_em > strftime('%Y-%m-%dT%H:%M:%fZ','now') ORDER BY s.aberto_em DESC`;
  const r = spawnSync("npx", ["wrangler", "d1", "execute", banco[0], ...banco.slice(1), "--remote", "--json", "--command", sql], { cwd: new URL("../conta-api/", import.meta.url).pathname, encoding: "utf8" });
  if (r.error !== undefined || r.status !== 0) falhar(`wrangler: ${r.error?.message ?? ((r.stderr || r.stdout || "").trim().split("\n").pop())}`);
  try { return JSON.parse(r.stdout)[0]?.results ?? []; } catch { return falhar(`wrangler respondeu fora do formato: ${String(r.stdout).slice(0, 120)}`); }
}

async function principal() {
  const a0 = lerArgumentos(process.argv.slice(2));
  if ("erro" in a0) falhar(a0.erro);
  const api = a0.staging ? "https://conta-staging.agentesgrok.com" : "https://conta.agentesgrok.com";
  const a = acessoMaisRecente(a0.d1 ? peloBanco(a0.staging, a0.email) : await pelaApi(api, a0.email));
  if (a === null) falhar(`${a0.email} não está com o "Permitir suporte" ligado (ou o app dela fechou). Peça para escrever "permitir suporte" no chat e confirmar.`);
  const local = a0.local ?? a.porta;
  console.log(`✓ ${a0.email} · ${a.app} no computador "${a.device}" · pela máquina "${a.maquina}", porta ${a.porta} · registro renovado até ${a.expiraEm} (vale até a pessoa desligar ou fechar o app)`);
  console.log(`\nMCP (Claude Code deste Mac):\n  claude mcp add --transport http suporte-${a.app} http://127.0.0.1:${local}/mcp --header "Authorization: Bearer ${a.token}"\n`);
  console.log(`▸ túnel: ssh -N -L 127.0.0.1:${local}:127.0.0.1:${a.porta} ${a0.ssh}   (Ctrl+C encerra)`);
  const t = spawn("ssh", ["-N", "-o", "ExitOnForwardFailure=yes", "-L", `127.0.0.1:${local}:127.0.0.1:${a.porta}`, "--", a0.ssh], { stdio: "inherit" });
  t.on("error", (e) => falhar(`ssh: ${e.message}`));
  t.on("exit", (c) => process.exit(c ?? 0));
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
