/**
 * A prova do Navegador do agente num Windows de verdade (o workflow "Windows", `-f navegador=true`): com
 * `MEU_BOT_FUMACA_NAVEGADOR=1` a fumaça prepara o "Este Windows" (a máquina Linux que o runner pode ter por SSH), sobe
 * o serviço do Navegador numa porta local e confere a porta (sem senha, senha errada, pedido de página, host de
 * fora), abre o túnel de volta com o mesmo código do app, leva a senha da sessão à máquina e chama o serviço de lá:
 * primeiro direto, depois pelo `navegador-mcp.mjs` instalado pelo instalador de verdade, que é quem o Claude usa.
 * Sem janela de máquina aberta, a resposta certa de `abas` é a lista vazia: o que a prova mede é o caminho.
 */
import http from "node:http";
import type { WslNaFumaca } from "../app/fumaca-core";
import { installNavegador } from "../maquina/hostProbe";
import { abrirReversoDeProva } from "../maquina/tunnel";
import { aliasWsl, prepararWsl } from "../maquina/wsl";
import { runSsh } from "../whatsapp/whatsapp-ssh";
import { navAtender, navSenha, startNavApi, stopNavApi } from "./nav-api";
import { arquivoDaSenha, CABECALHO_DA_SENHA, ROTA_VIVO } from "./porta-do-agente-core";
import { entregarSenha, recolherSenha } from "./porta-do-agente";

/** Um pedido à porta local, com os cabeçalhos escolhidos (inclusive o Host, que o `fetch` não deixa trocar). */
const pedir = (porta: number, rota: string, cabecalhos: Record<string, string>): Promise<{ status: number; corpo: string }> => new Promise((resolve) => {
  const r = http.request({ host: "127.0.0.1", port: porta, path: rota, method: "GET", agent: false, timeout: 15_000, headers: { host: `127.0.0.1:${porta}`, ...cabecalhos } }, (res) => {
    const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c));
    res.on("end", () => resolve({ status: res.statusCode ?? 0, corpo: Buffer.concat(cs).toString("utf8") }));
  });
  r.on("error", (e) => resolve({ status: 0, corpo: e.message }));
  r.on("timeout", () => r.destroy(new Error("sem resposta em 15 s")));
  r.end();
});

const CHAMADA_ABAS = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "abas", arguments: {} } });

export async function provaDoNavegador(): Promise<WslNaFumaca> {
  const t0 = Date.now();
  const log: string[] = [];
  const fim = (ok: boolean, estado: string, erro: string | null): WslNaFumaca => ({ ok, estado: ok ? "pronto" : estado, alias: "navegador", erro, log, ms: Date.now() - t0 });
  const host = aliasWsl();
  if (host === null) return fim(false, "sem-suporte", "este app não tem o Este Windows (caps.hostWsl): a prova precisa de uma máquina por SSH");
  let fechar: (() => void) | null = null;
  try {
    const prep = await prepararWsl();
    log.push(`este Windows: ${prep.ok ? "pronto" : `parou em ${prep.estado}`} em ${Math.round(prep.ms / 1000)} s`);
    if (!prep.ok) return fim(false, "preparo", `o Este Windows não ficou pronto: ${prep.erro ?? prep.estado}`);

    // 1. O serviço numa porta local, com a senha da sessão.
    const alvo = await startNavApi(host);
    const senha = navSenha(host);
    if (typeof alvo === "string" || senha === null) return fim(false, "servico", `o serviço subiu num socket (${String(alvo)}), não numa porta local com senha`);
    const { porta } = alvo;
    log.push(`serviço: 127.0.0.1:${porta}, senha de ${senha.length} caracteres`);
    const esperado: [string, string, Record<string, string>, number][] = [
      ["sonda do túnel, sem senha", ROTA_VIVO, {}, 200],
      ["sem senha", "/abas", {}, 401],
      ["senha errada", "/abas", { [CABECALHO_DA_SENHA]: "x".repeat(senha.length) }, 401],
      ["pedido de página (Origin), com a senha", "/abas", { [CABECALHO_DA_SENHA]: senha, origin: "https://exemplo.com" }, 403],
      ["host de fora, com a senha", "/abas", { [CABECALHO_DA_SENHA]: senha, host: "exemplo.com" }, 421],
      ["com a senha", "/abas", { [CABECALHO_DA_SENHA]: senha }, 200],
    ];
    for (const [nome, rota, cab, status] of esperado) {
      const r = await pedir(porta, rota, cab);
      log.push(`porta local, ${nome}: HTTP ${r.status}`);
      if (r.status !== status) return fim(false, "porta", `${nome}: veio HTTP ${r.status} (${r.corpo.slice(0, 120)}), esperava ${status}`);
      if (nome === "com a senha" && !/"abas"\s*:\s*\[/.test(r.corpo)) return fim(false, "porta", `com a senha, a resposta não é a lista de abas: ${r.corpo.slice(0, 160)}`);
    }

    // 2. O controle externo do próprio app: a mesma ação, no mesmo processo.
    const dentro = await navAtender(host, "abas", undefined, { id: "mcp:prova", rotulo: "Prova", origem: "claude-code" });
    log.push(`no próprio processo (controle externo): ${dentro.status}`);
    if (dentro.status !== 200) return fim(false, "processo", `navAtender respondeu ${dentro.status}: ${JSON.stringify(dentro.corpo).slice(0, 160)}`);

    // 3. O túnel de volta, com o código do app (ssh -R para a porta local; pronto quando a máquina alcança a rota de vida).
    const rev = await abrirReversoDeProva(host, alvo, { tipo: "http", rota: ROTA_VIVO });
    fechar = rev.fechar;
    const remota = rev.porta;
    log.push(`túnel de volta: a máquina alcança o app em 127.0.0.1:${remota}`);

    // 4. A senha vai para a máquina (arquivo 0600) e o serviço atende de lá só com ela.
    if (!await entregarSenha(host, "navegador", remota, senha)) return fim(false, "senha", "a senha da sessão não foi gravada na máquina");
    const arq = `$HOME/${arquivoDaSenha("navegador", remota)}`;
    const direto = await runSsh(host, `echo "modo=$(stat -c %a "${arq}")"
python3 - <<'PY'
import os, urllib.request, urllib.error
u = "http://127.0.0.1:${remota}/abas"
def pedir(h):
    try: return urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=20).status
    except urllib.error.HTTPError as e: return e.code
s = open(os.path.expanduser("~/${arquivoDaSenha("navegador", remota)}")).read().strip()
print("sem=%s" % pedir({}))
print("com=%s" % pedir({"X-Meu-Bot-Senha": s}))
print("pagina=%s" % pedir({"X-Meu-Bot-Senha": s, "Origin": "https://exemplo.com"}))
PY
`, 60_000);
    const linha = direto.stdout.trim().replace(/\n/g, " ");
    log.push(`da máquina, direto: ${linha || `(sem saída; ${direto.stderr.trim().slice(-160)})`}`);
    if (!/modo=600/.test(linha) || !/sem=401/.test(linha) || !/com=200/.test(linha) || !/pagina=403/.test(linha)) return fim(false, "maquina", `da máquina esperava modo=600 sem=401 com=200 pagina=403, veio: ${linha || direto.stderr.trim().slice(-200)}`);

    // 5. O servidor MCP que o Claude usa na máquina, instalado pelo instalador de verdade. A máquina da prova não tem
    // o backend, que é quem leva o node: ele entra antes pelo apt (o instalador do Navegador o exige).
    const node = await runSsh(host, `command -v node >/dev/null 2>&1 || { sudo -n apt-get update -qq >/dev/null 2>&1; sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs >/dev/null 2>&1; }\nnode --version\n`, 5 * 60_000);
    log.push(`node na máquina: ${node.stdout.trim() || `não instalou (${node.stderr.trim().slice(-160)})`}`);
    if (!/^v\d+/.test(node.stdout.trim())) return fim(false, "node", "a máquina ficou sem node para rodar o navegador-mcp.mjs");
    const inst = await installNavegador(host, (l) => { log.push(`instalar: ${l}`); });
    if (!inst.ok) return fim(false, "instalar", `o instalador do Navegador falhou: ${inst.log.slice(-3).join(" | ")}`);
    const mcp = (): Promise<{ code: number | null; stdout: string; stderr: string }> => runSsh(host, `( printf '%s\\n' '${CHAMADA_ABAS}'; sleep 8 ) | node "$HOME/.local/share/meu-bot/navegador-mcp.mjs" --port ${remota}\n`, 60_000);
    const comSenha = await mcp();
    log.push(`navegador-mcp.mjs, com a senha na máquina: ${comSenha.stdout.trim().replace(/\s+/g, " ").slice(0, 200)}`);
    if (!comSenha.stdout.includes("abas") || /"isError":\s*true/.test(comSenha.stdout)) return fim(false, "mcp", `o navegador-mcp.mjs não trouxe as abas: ${comSenha.stdout.trim().slice(0, 240) || comSenha.stderr.trim().slice(-200)}`);
    await recolherSenha(host, "navegador", remota);
    const semSenha = await mcp();
    log.push(`navegador-mcp.mjs, sem a senha na máquina: ${semSenha.stdout.trim().replace(/\s+/g, " ").slice(0, 200)}`);
    if (!/"isError":\s*true/.test(semSenha.stdout) || !/senha/.test(semSenha.stdout)) return fim(false, "mcp", `sem a senha o navegador-mcp.mjs devia responder o erro da senha: ${semSenha.stdout.trim().slice(0, 240)}`);
    return fim(true, "pronto", null);
  } catch (e) {
    return fim(false, "falhou", e instanceof Error ? e.message : String(e));
  } finally {
    fechar?.();
    stopNavApi(host);
  }
}
