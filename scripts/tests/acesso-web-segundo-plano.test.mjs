// Encerrar o app com o "Acesso pela web" ligado (segundo-plano.ts), com um Electron de mentira: quem pergunta e quem não pode esperar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import Module, { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url), M = path.join(import.meta.dirname, "../../dist/main");

function montar(t) {
  const perguntas = [], janelas = [], app = Object.assign(new EventEmitter(), { quit() {}, focus() {} }), powerMonitor = new EventEmitter();
  const falsos = { electron: { app, powerMonitor, BrowserWindow: { getAllWindows: () => janelas, getFocusedWindow: () => null }, dialog: { showMessageBox: async (o) => { perguntas.push(o); return { response: 2 }; } } },
    "../app/variant": { produto: () => ({ nome: "meu-bot" }) }, "../app/windows": { hostOfWindow: () => "local", lastFocusedWindow: () => null }, "../conta/conta": { aoSair() {} }, "../conversa/conversation": { anyConversationBusy: () => false }, "../maquina/tunnel": { log() {} },
    "./acesso-web": { situacaoDoAcessoWeb: () => ({ noAr: true, conectado: true, aoEncerrar: "perguntar" }) } };
  const alvo = path.join(M, "acesso-web/segundo-plano.js"), carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  t.after(() => { Module._load = carregar; delete require.cache[alvo]; });
  delete require.cache[alvo];
  const janela = () => { const w = Object.assign(new EventEmitter(), { isVisible: () => true }); janelas.push(w); return w; }, antiga = janela();
  require(alvo).iniciarSegundoPlano(() => {});
  return { perguntas, powerMonitor, antiga, nova: () => { const w = janela(); app.emit("browser-window-created", {}, w); return w; }, sair: () => { let segurou = false; app.emit("before-quit", { preventDefault: () => { segurou = true; } }); return segurou; } };
}
test("a pessoa encerrando: segura a saída e pergunta", (t) => { const m = montar(t); assert.equal(m.sair(), true); assert.equal(m.perguntas.length, 1); });
for (const [onde, avisa] of [["macOS e Linux", (m) => m.powerMonitor.emit("shutdown")], ["Windows, janela de antes", (m) => m.antiga.emit("session-end")], ["Windows, janela nova", (m) => m.nova().emit("query-session-end")]])
  test(`o computador desligando nunca espera a pergunta: ${onde}`, (t) => { const m = montar(t); avisa(m); assert.equal(m.sair(), false); assert.equal(m.perguntas.length, 0); });
