// "Permitir acesso remoto" pela conversa (acesso-web.ts › permitirAcessoWeb), com um Electron de mentira: quem pergunta e quando liga.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url), M = path.join(import.meta.dirname, "../../dist/main");

/** `modulo`: o módulo do Acesso pela web está ligado em alguma máquina deste app (o que o cartão da página Módulos instala). */
function montar(t, { semPrazo = true, modulo = true } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "acesso-web-")), perguntas = [], responder = [], maquinas = { modulo };
  const falsos = {
    electron: { app: { getPath: () => pasta, focus() {} }, dialog: { showMessageBox: (_w, o) => { perguntas.push(o); return new Promise((r) => { responder.push((response) => r({ response })); }); } }, Notification: { isSupported: () => false }, powerMonitor: Object.assign(new EventEmitter(), { isOnBatteryPower: () => true }), powerSaveBlocker: { start: () => 1, stop() {} }, safeStorage: { isEncryptionAvailable: () => true, encryptString: (x) => Buffer.from(x), decryptString: String } },
    "../app/settings": { getLastHost: () => null, getModulosDoAppHosts: () => (maquinas.modulo ? { "acesso-web": ["local"] } : {}) }, "../app/variant": { caps: () => ({ chat: true, maquinaFixa: null, paginaUnica: null }), produto: () => ({ nome: "meu-bot" }) }, "../app/windows": { broadcast() {}, ouvirHost() {}, lastFocusedWindow: () => null, getLastFocusedHost: () => null },
    "../conta/conta": { aoEntrar() {}, aoSair() {}, contaView: () => ({ conta: { id: "u1", licenca: { semPrazo } } }), enderecoDoAcessoWeb: () => ({ pagina: "https://x/remoto", ws: "ws://x" }), passeDoAcessoWeb: async () => null, registrarAcessoWeb: async () => {} },
    "../conta/device": { deviceIdentidade: () => ({ id: "d" }) }, "../google/comum": { gravar: (f, d) => fs.writeFileSync(f, d) }, "../licenca/licenca": { acessoAddonNaLicenca: () => "ausente" }, "../licenca/licenca-maquina": { licencaDaConta: () => null },
    "../maquina/localBackend": { LOCAL_HOST: "local" }, "../maquina/tunnel": { log() {} }, "../modulos/modulos-assinar": { ofertaDoProduto: async () => null }, "./atender": { atenderPedido() {} },
  };
  const alvo = path.join(M, "acesso-web/acesso-web.js"), carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo]; const a = require(alvo);
  t.after(async () => { a.encerrarAcessoWeb(); Module._load = carregar; delete require.cache[alvo]; await new Promise((r) => setTimeout(r, 80)); fs.rmSync(pasta, { recursive: true, force: true }); });
  return { a, perguntas, responder, maquinas, perguntou: async () => { for (let i = 0; i < 400 && responder.length === 0; i++) await new Promise((r) => setTimeout(r, 5)); assert.equal(responder.length, 1); } };
}
test("cancelar não liga; confirmar liga; já ligado não pergunta de novo", async (t) => {
  const m = montar(t); let p = m.a.permitirAcessoWeb({}); await m.perguntou(); m.responder.shift()(1); assert.equal((await p).ligado, false);
  p = m.a.permitirAcessoWeb({}); await m.perguntou(); m.responder.shift()(0); assert.equal((await p).ligado, true);
  assert.equal((await m.a.permitirAcessoWeb({})).ligado, true); assert.equal(m.perguntas.length, 2);
});
test("com a confirmação aberta, a ordem repetida diz isso, sem outra caixa", async (t) => {
  const m = montar(t), p = m.a.permitirAcessoWeb({}); await m.perguntou();
  await assert.rejects(m.a.permitirAcessoWeb({}), /a confirmação já está aberta/); assert.equal(m.perguntas.length, 1); m.responder.shift()(1); await p;
});
test("sem o adicional, nem pergunta", async (t) => { const m = montar(t, { semPrazo: false }); await assert.rejects(m.a.permitirAcessoWeb({}), /não está liberado/); assert.equal(m.perguntas.length, 0); });
test("sem o módulo instalado, nem pergunta: diz onde instalar, na caixa e no canal de ligar", async (t) => {
  const m = montar(t, { modulo: false });
  await assert.rejects(m.a.permitirAcessoWeb({}), /falta instalar o módulo dele: na página Módulos, clique em Instalar no cartão Acesso pela web/); assert.equal(m.perguntas.length, 0);
  await assert.rejects(m.a.mudarAcessoWeb(true), /falta instalar o módulo/); assert.equal((await m.a.estadoDoAcessoWeb()).ligado, false);
  m.maquinas.modulo = true; const p = m.a.permitirAcessoWeb({}); await m.perguntou(); m.responder.shift()(0); assert.equal((await p).ligado, true, "instalado, o caminho de sempre");
});
test("o módulo saiu de todas as máquinas: o acesso desliga; o que já estava ligado sem módulo nenhum continua até lá", async (t) => {
  const m = montar(t); const p = m.a.permitirAcessoWeb({}); await m.perguntou(); m.responder.shift()(0); assert.equal((await p).ligado, true);
  // O app atualizou e ainda não viu módulo nenhum (quem ligou antes de o módulo existir): nada desliga sozinho, e pedir de novo não abre caixa.
  m.maquinas.modulo = false; assert.equal((await m.a.estadoDoAcessoWeb()).ligado, true); assert.equal((await m.a.permitirAcessoWeb({})).ligado, true); assert.equal(m.perguntas.length, 1);
  // Removido ou desligado na última máquina (modulos-do-app.ts avisa): desliga, e religar pede o módulo de volta.
  await m.a.acessoWebSemModulo(); assert.equal((await m.a.estadoDoAcessoWeb()).ligado, false);
  await assert.rejects(m.a.permitirAcessoWeb({}), /falta instalar o módulo/);
  await m.a.acessoWebSemModulo(); assert.equal((await m.a.estadoDoAcessoWeb()).ligado, false, "já desligado: não faz nada");
});
