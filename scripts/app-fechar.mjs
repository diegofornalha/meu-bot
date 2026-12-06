#!/usr/bin/env node
// Fecha um app meu-bot instalado neste Mac SÓ se a pessoa não estiver usando. É o único jeito combinado de fechar um
// app para reinstalar (hook de rebuild, skills rebuildar e testar-no-app, qualquer sessão do Claude):
//
//   node scripts/app-fechar.mjs <app> [--forcar] [--conferir]
//
//   app não está aberto          → sai 0
//   app parado (GET /uso)        → pede para sair (osascript quit), espera, mata o que sobrar; sai 0
//   app em uso                   → NÃO fecha, imprime os motivos, sai 2
//   sem resposta / versão antiga → tratado como em uso (sai 2), a não ser com --forcar
//   --forcar                     → fecha mesmo em uso; só quando o dono do Mac mandou
//   --conferir                   → só responde (0 = pode fechar ou já está fechado, 2 = em uso), sem fechar nada
// A decisão é a de scripts/app-fechar-core.mjs (testada); aqui só o que toca o sistema.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import { processoAberto } from "./app-aberto.mjs";
import { decideFechar, lerUso, NOME_RE, padraoDoApp, socketDoApp } from "./app-fechar-core.mjs";

const args = process.argv.slice(2);
const app = args.find((a) => !a.startsWith("--"));
const forcar = args.includes("--forcar");
const conferir = args.includes("--conferir");
if (app === undefined || !NOME_RE.test(app)) { console.error("uso: node scripts/app-fechar.mjs <app> [--forcar] [--conferir]   (app: meu-bot, meu-bot-staging, meu-bot-admin-gestao…)"); process.exit(64); }

const padrao = padraoDoApp(app);
const aberto = () => processoAberto(padrao);
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
/** Espera o processo sumir, olhando a cada 250 ms. */
async function sumiu(ms) { for (const fim = Date.now() + ms; Date.now() < fim;) { if (!aberto()) return true; await dormir(250); } return !aberto(); }

/** Pergunta ao app aberto; MEU_BOT_CONTROLE_DIR troca o /tmp (só para os testes). */
function perguntarUso() {
  const sock = socketDoApp(app, os.userInfo().uid, process.env.MEU_BOT_CONTROLE_DIR || "/tmp");
  if (!fs.existsSync(sock)) return Promise.resolve({ tipo: "sem-socket" });
  return new Promise((resolve) => {
    const req = http.request({ socketPath: sock, path: "/uso", method: "GET", agent: false, timeout: 5000 }, (res) => {
      const partes = []; res.on("data", (c) => partes.push(c));
      res.on("end", () => {
        if (res.statusCode === 404) return resolve({ tipo: "sem-rota" });
        let uso = null; try { uso = lerUso(JSON.parse(Buffer.concat(partes).toString("utf8"))); } catch { /* fica null */ }
        resolve(res.statusCode === 200 && uso !== null ? { tipo: "uso", uso } : { tipo: "erro", erro: `resposta ${res.statusCode} que não deu para ler` });
      });
    });
    req.on("timeout", () => req.destroy(new Error("não respondeu em 5 s")));
    req.on("error", (e) => resolve({ tipo: "erro", erro: e.message }));
    req.end();
  });
}

const estaAberto = aberto();
const d = decideFechar({ app, aberto: estaAberto, resposta: estaAberto ? await perguntarUso() : null, forcar });
for (const l of d.linhas) (d.acao === "recusar" ? console.error : console.log)(conferir && d.acao === "fechar" ? l.replace(/: fechando.*$/, ": pode fechar") : l);
if (d.acao !== "fechar" || conferir) process.exit(d.codigo);

spawnSync("osascript", ["-e", `quit app "${app}"`], { stdio: "ignore", timeout: 15_000 });
if (!(await sumiu(8000))) {
  console.log(`${app} não saiu em 8 s: encerrando o processo`);
  spawnSync("pkill", ["-f", padrao], { stdio: "ignore" });
  if (!(await sumiu(4000))) { console.error(`✗ ${app} continua aberto depois do pkill`); process.exit(1); }
}
console.log(`${app} fechado`);
