import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const p = createRequire(import.meta.url)("../../dist/main/navegador/nav-permissoes-core.js");

test("origem e tipos: só http(s); vídeo = câmera, áudio = microfone, pedido genérico = os dois", () => {
  assert.equal(p.origemDe("https://accounts.google.com/v3/signin?x=1"), "https://accounts.google.com");
  assert.equal(p.origemDe("file:///etc/passwd"), null); assert.equal(p.origemDe("lixo"), null);
  assert.deepEqual(p.tiposDe(["video"]), ["camera"]); assert.deepEqual(p.tiposDe(["audio", "video"]), ["camera", "microfone"]); assert.deepEqual(p.tiposDe([]), ["camera", "microfone"]);
  assert.equal(p.nomeTipos(["camera", "microfone"]), "a câmera e o microfone"); assert.equal(p.nomeTipos(["microfone"]), "o microfone");
});

test("decisão por origem: sempre libera, nunca bloqueia, desta vez não fica guardado; esquecer volta a perguntar", () => {
  const o = "https://accounts.google.com";
  let g = {};
  assert.equal(p.decisaoGuardada(g, o, ["camera"]), "perguntar");
  assert.deepEqual(p.guardar(g, o, ["camera"], "agora"), {});
  g = p.guardar(g, o, ["camera"], "sempre");
  assert.equal(p.decisaoGuardada(g, o, ["camera"]), "permitir");
  assert.equal(p.decisaoGuardada(g, o, ["camera", "microfone"]), "perguntar", "microfone ainda não");
  g = p.guardar(g, o, ["microfone"], "nunca");
  assert.equal(p.decisaoGuardada(g, o, ["camera", "microfone"]), "negar");
  assert.equal(p.decisaoGuardada(p.esquecer(g, o), o, ["camera"]), "perguntar");
  assert.deepEqual(p.parsePermissoes({ [o]: { camera: true, x: 1 }, "file:///a": { camera: true }, ruim: 3 }), { [o]: { camera: true } });
});

test("consulta da página: microphone, camera e geolocation viram os tipos daqui; o resto não é nosso", () => {
  assert.equal(p.tipoDaConsulta("microphone"), "microfone"); assert.equal(p.tipoDaConsulta("camera"), "camera");
  assert.equal(p.tipoDaConsulta("geolocation"), "localizacao"); assert.equal(p.tipoDaConsulta("notifications"), null); assert.equal(p.tipoDaConsulta(undefined), null);
});

test("estado da consulta: sem escolha pergunta; sempre, nunca e desta vez valem; origem ou tipo de fora nega", () => {
  const o = "https://claude.ai", url = `${o}/chat/1`, nao = () => false;
  assert.equal(p.estadoDaConsulta({}, url, "microphone", nao), "perguntar");
  assert.equal(p.estadoDaConsulta({ [o]: { microfone: true } }, url, "microphone", nao), "permitir");
  assert.equal(p.estadoDaConsulta({ [o]: { microfone: true } }, url, "camera", nao), "perguntar", "a escolha do microfone não vale para a câmera");
  assert.equal(p.estadoDaConsulta({ [o]: { microfone: false } }, url, "microphone", nao), "negar");
  assert.equal(p.estadoDaConsulta({}, url, "microphone", (origem, tipo) => origem === o && tipo === "microfone"), "permitir");
  assert.equal(p.estadoDaConsulta({}, "file:///etc/passwd", "microphone", () => true), "negar");
  assert.equal(p.estadoDaConsulta({}, url, "notifications", () => true), "negar");
});

test("localização: pergunta por site, não herda a escolha do microfone e diz onde ligar no macOS", () => {
  const o = "https://github.com", nao = () => false;
  assert.equal(p.estadoDaConsulta({}, `${o}/settings`, "geolocation", nao), "perguntar");
  assert.equal(p.estadoDaConsulta({ [o]: { microfone: true, camera: true } }, o, "geolocation", nao), "perguntar");
  const g = p.guardar({}, o, ["localizacao"], "sempre");
  assert.equal(p.estadoDaConsulta(g, o, "geolocation", nao), "permitir"); assert.equal(p.estadoDaConsulta(g, "https://outro.com", "geolocation", nao), "perguntar");
  assert.deepEqual(p.parsePermissoes(g), g); assert.equal(p.nomeTipos(["localizacao"]), "a sua localização");
  assert.match(p.avisoDoMac(["localizacao"], "meu-bot"), /bloqueando a localização do meu-bot.*Serviços de Localização/); assert.match(p.avisoDoMac(["camera"], "meu-bot"), /a câmera do meu-bot.*› Câmera/);
});

test("captura do app: passa uma vez, só na aba pedida e sem tipo; o pedido do site segue para o balão", () => {
  const c = p.criarCapturasDoApp();
  assert.equal(c.consumir(7, [], 0), false, "ninguém pediu");
  c.esperar(7, 0);
  assert.equal(c.consumir(7, ["audio"], 1), false, "pedido do site"); assert.equal(c.consumir(8, [], 1), false, "outra aba");
  assert.equal(c.consumir(7, undefined, 1), false);
  assert.equal(c.consumir(7, [], 1), true); assert.equal(c.consumir(7, [], 2), false, "uma vez só");
  c.esperar(7, 0); assert.equal(c.consumir(7, [], p.PRAZO_DA_CAPTURA_MS + 1), false, "venceu");
});
