import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const contasClaude = require("../../backend-colima/contas-claude.js");

/** HOME descartável com ~/.claude (settings, CLAUDE.md, projects) e ~/.claude.json logado. */
function ambiente({ logado = true } = {}) {
  const home = mkdtempSync(path.join(tmpdir(), "meu-bot-cc-"));
  const claudeHome = path.join(home, ".claude");
  mkdirSync(path.join(claudeHome, "projects", "-tmp-x"), { recursive: true });
  mkdirSync(path.join(claudeHome, "sessions"), { recursive: true });
  writeFileSync(path.join(claudeHome, "settings.json"), JSON.stringify({ model: "opus" }));
  writeFileSync(path.join(claudeHome, "CLAUDE.md"), "# regras\n");
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ userID: "u1", hasCompletedOnboarding: true, projects: { "/tmp/x": { hasTrustDialogAccepted: true } }, ...(logado ? { oauthAccount: { emailAddress: "a@b.c" } } : {}) }));
  let agora = 1_800_000_000;
  const reg = contasClaude.abrir({ base: path.join(home, ".local", "share", "meu-bot"), claudeHome, claudeJson: path.join(home, ".claude.json"), agora: () => agora, temCredencial: () => false });
  return { home, claudeHome, reg, avancar: (s) => { agora += s; }, agoraS: () => agora };
}
const logar = (c, email = "x@y.z") => { const f = path.join(c.home, ".claude.json"); const j = JSON.parse(readFileSync(f, "utf8")); writeFileSync(f, JSON.stringify({ ...j, oauthAccount: { emailAddress: email } })); };

test("analisarRateLimit: acha o objeto em qualquer nível, normaliza utilização e reset", () => {
  const ev = { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_800_003_600, rateLimitType: "five_hour", utilization: 1 } };
  assert.deepEqual(contasClaude.analisarRateLimit(ev), { janelas: { sessao: { pct: 100, resets: 1_800_003_600 } }, rejeitado: true, resets: 1_800_003_600, tipo: "five_hour" });
  const semanal = contasClaude.analisarRateLimit({ rateLimitType: "seven_day", status: "allowed_warning", utilization: 0.934, resetsAt: 1_800_000_000_000 });
  assert.deepEqual(semanal.janelas, { semanal: { pct: 93, resets: 1_800_000_000 } }); assert.equal(semanal.rejeitado, false);
  const porModelo = contasClaude.analisarRateLimit({ rate_limit_info: { rateLimitType: "seven_day_opus", status: "rejected", utilization: 42 } });
  assert.deepEqual(porModelo.janelas, {}); assert.equal(porModelo.rejeitado, true); assert.equal(porModelo.tipo, "seven_day_opus");
  assert.equal(contasClaude.analisarRateLimit({ type: "assistant", message: { content: "rateLimitType no texto" } }), null);
  assert.equal(contasClaude.analisarRateLimit(null), null);
});

test("servicoKeychain: padrão sem sufixo; pasta isolada ganha 8 hex do sha256 (NFC)", () => {
  assert.equal(contasClaude.servicoKeychain(null), "Claude Code-credentials");
  const s = contasClaude.servicoKeychain("/Users/x/.local/share/meu-bot/contas-claude/c-1/home");
  assert.match(s, /^Claude Code-credentials-[a-f0-9]{8}$/);
  assert.equal(contasClaude.servicoKeychain("/tmp/café"), contasClaude.servicoKeychain("/tmp/café"), "NFC e NFD dão o mesmo serviço");
});

test("registro: a conta padrão existe sozinha e é escolhida quando logada", () => {
  const a = ambiente();
  try {
    const v = a.reg.listar();
    assert.deepEqual(v.contas.map((c) => [c.id, c.padrao, c.logada, c.uso.estado]), [["padrao", true, true, "desconhecida"]]);
    assert.equal(v.atual, "padrao");
    assert.deepEqual(a.reg.ambiente(a.reg.conta("padrao")), {});
  } finally { rmSync(a.home, { recursive: true, force: true }); }
  const b = ambiente({ logado: false });
  try { assert.equal(b.reg.escolher({ permitirAviso: true }), null); assert.equal(b.reg.listar().atual, null); }
  finally { rmSync(b.home, { recursive: true, force: true }); }
});

test("criar: pasta isolada com histórico compartilhado por symlink, sessions fora, settings copiado e .claude.json sem login", () => {
  const a = ambiente();
  try {
    const c = a.reg.criar("Conta 2");
    assert.match(c.id, /^c-[a-f0-9]{8}$/);
    assert.equal(c.home, path.join(a.home, ".local", "share", "meu-bot", "contas-claude", c.id, "home"));
    for (const d of ["projects", "todos", "plans", "tasks", "transcripts", "file-history"]) {
      assert.ok(lstatSync(path.join(c.home, d)).isSymbolicLink(), `${d} é link`);
      assert.equal(readlinkSync(path.join(c.home, d)), path.join(a.claudeHome, d));
    }
    assert.ok(!existsSync(path.join(c.home, "sessions")), "sessions não é compartilhado");
    assert.ok(!existsSync(path.join(c.home, "skills")), "pasta que não existe em ~/.claude não vira link");
    assert.deepEqual(JSON.parse(readFileSync(path.join(c.home, "settings.json"), "utf8")), { model: "opus" });
    assert.equal(readFileSync(path.join(c.home, "CLAUDE.md"), "utf8"), `@${path.join(a.claudeHome, "CLAUDE.md")}\n`);
    const j = JSON.parse(readFileSync(path.join(c.home, ".claude.json"), "utf8"));
    assert.equal(j.oauthAccount, undefined); assert.equal(j.userID, undefined);
    assert.equal(j.hasCompletedOnboarding, true); assert.equal(j.projects["/tmp/x"].hasTrustDialogAccepted, true, "pasta confiável vem junto");
    assert.deepEqual(a.reg.ambiente(c), { CLAUDE_CONFIG_DIR: c.home, ANTHROPIC_API_KEY: "", ANTHROPIC_AUTH_TOKEN: "", ANTHROPIC_BASE_URL: "" });
    // Sem login a conta não entra no ranking; com login, vai na frente da padrão (ordem 1 < 1000).
    assert.equal(a.reg.escolher({ permitirAviso: true }).id, "padrao");
    logar(c, "dois@x.y");
    assert.equal(a.reg.escolher({ permitirAviso: true }).id, c.id);
    assert.equal(a.reg.conferir(c.id).email, "dois@x.y");
    // O registro sobrevive a reabrir.
    const reaberto = contasClaude.abrir({ base: path.join(a.home, ".local", "share", "meu-bot"), claudeHome: a.claudeHome, claudeJson: path.join(a.home, ".claude.json"), temCredencial: () => false });
    assert.deepEqual(reaberto.listar().contas.map((x) => [x.id, x.rotulo, x.email]), [[c.id, "Conta 2", "dois@x.y"], ["padrao", "Login padrão", "a@b.c"]], "o e-mail da padrão vem do login real (~/.claude.json)");
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("remover: desfaz os links antes do rm (o histórico fica), recusa a padrão e pastas de fora", () => {
  const a = ambiente();
  try {
    const c = a.reg.criar("");
    writeFileSync(path.join(a.claudeHome, "projects", "-tmp-x", "s1.jsonl"), "{}\n");
    assert.equal(a.reg.remover(c.id), true);
    assert.ok(!existsSync(path.dirname(c.home)));
    assert.ok(existsSync(path.join(a.claudeHome, "projects", "-tmp-x", "s1.jsonl")), "o histórico real não some");
    assert.throws(() => a.reg.remover("padrao"), /padrão/);
    assert.equal(a.reg.remover("c-00000000"), false);
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("uso: aviso é derivado dos limiares, esgotada expira em ate+60 s e um relato atrasado não ressuscita a conta", () => {
  const a = ambiente();
  try {
    const c = a.reg.criar("B"); logar(c);
    assert.equal(a.reg.registrarUso(c.id, { sessao: { pct: 91, resets: a.agoraS() + 3600 } }).estado, "aviso");
    assert.equal(a.reg.escolher({}), a.reg.conta("padrao"), "em aviso só serve se não houver outra");
    assert.equal(a.reg.escolher({ excluir: ["padrao"] }), null);
    assert.equal(a.reg.escolher({ excluir: ["padrao"], permitirAviso: true }).id, c.id);
    a.reg.definirLimiares({ sessao: 95 });
    assert.equal(a.reg.usoEfetivo(c.id).estado, "ok", "subir o limiar tira o aviso");
    a.reg.marcar(c.id, "esgotada", "limite", a.agoraS() + 600);
    assert.equal(a.reg.usoEfetivo(c.id).estado, "esgotada");
    assert.equal(a.reg.registrarUso(c.id, { sessao: { pct: 10, resets: null } }).estado, "esgotada", "relato de outra conversa não zera o ate");
    assert.equal(a.reg.proximaDisponivelEm(), a.agoraS() + 600);
    a.avancar(700);
    assert.equal(a.reg.usoEfetivo(c.id).estado, "desconhecida");
    a.reg.marcar(c.id, "esgotada", "sem hora");
    assert.equal(a.reg.usoEfetivo(c.id).ate, a.agoraS() + contasClaude.ESGOTADA_PADRAO_S);
    assert.equal(a.reg.usarAgora(c.id).estado, "desconhecida");
    a.reg.marcar(c.id, "bloqueada", "login vencido");
    assert.equal(a.reg.escolher({ permitirAviso: true }).id, "padrao");
    assert.equal(a.reg.registrarUso(c.id, { semanal: { pct: 1 } }).estado, "ok", "uso novo limpa bloqueio de login");
    a.reg.marcar(c.id, "bloqueada", "conta suspensa");
    assert.equal(a.reg.registrarUso(c.id, { semanal: { pct: 1 } }).estado, "bloqueada", "bloqueio que não é login fica");
    assert.equal(a.reg.resumo(c.id).esgotadas, 1);
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("quem responde: sempre a conta com mais folga; sem leitura fica por último; a que vinha respondendo fica enquanto a diferença é pequena", () => {
  const a = ambiente();
  try {
    const b = a.reg.criar("B"); logar(b);
    const c = a.reg.criar("C"); logar(c);
    assert.equal(a.reg.escolher({}).id, b.id, "sem leitura de nenhuma, a mais antiga");
    assert.equal(typeof a.reg.reordenar, "undefined", "a ordem manual acabou");
    a.reg.registrarUso(c.id, { sessao: { pct: 70 }, semanal: { pct: 20 } });
    assert.equal(a.reg.escolher({}).id, c.id, "quem tem leitura vem antes de quem não tem");
    a.reg.registrarUso(b.id, { sessao: { pct: 20 }, semanal: { pct: 30 } });
    assert.equal(a.reg.escolher({}).id, b.id, "30% usado ganha de 70%");
    a.reg.registrarUso("padrao", { sessao: { pct: 5 } });
    assert.equal(a.reg.escolher({}).id, "padrao", "5% ganha de todos");
    assert.equal(a.reg.escolher({ excluir: ["padrao", b.id] }).id, c.id);
    // Estratégia gravada por uma versão de antes é ignorada e some do registro.
    assert.deepEqual(a.reg.definirLimiares({ estrategia: "ordem", sessao: 80 }), { sessao: 80, semanal: 95 });
    assert.deepEqual(a.reg.listar().limiares, { sessao: 80, semanal: 95 });
    assert.equal(JSON.parse(readFileSync(a.reg.REGISTRO, "utf8")).limiares.estrategia, undefined);
    assert.deepEqual(a.reg.listar().contas.map((x) => x.id), [b.id, c.id, "padrao"], "a tela segue a ordem de criação, não a da folga");
    // Trocar de conta no meio da conversa perde o cache: quem vinha respondendo fica até a diferença chegar à margem.
    a.reg.registrarUso("padrao", { sessao: { pct: 25 } });
    assert.equal(a.reg.escolher({}).id, "padrao", "sem preferência, a de mais folga (25%)");
    assert.equal(a.reg.escolher({ preferir: b.id }).id, b.id, "b (30%) vinha respondendo e está a menos de 10 pontos da melhor: fica");
    assert.equal(a.reg.escolher({ preferir: c.id }).id, "padrao", "c (70%) está longe demais da melhor: troca");
    assert.equal(a.reg.escolher({ preferir: b.id, excluir: [b.id] }).id, "padrao", "a preferida já tentada neste pedido não volta");
    assert.equal(a.reg.escolher({ preferir: "c-naoexiste" }).id, "padrao");
    a.reg.registrarUso(b.id, { sessao: { pct: 35 } });
    assert.equal(a.reg.escolher({ preferir: b.id }).id, "padrao", "10 pontos de diferença: troca");
    a.reg.marcar(b.id, "esgotada", "limite", a.agoraS() + 600);
    assert.equal(a.reg.escolher({ preferir: b.id }).id, "padrao", "preferida no limite não fica");
    assert.equal(contasClaude.MARGEM_FOLGA, 10);
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("número fixo: cada conta recebe o seu uma vez, e ele não muda quando outra sai", () => {
  const a = ambiente();
  try {
    const b = a.reg.criar("B"); const c = a.reg.criar("C"); const d = a.reg.criar("D");
    const numeros = () => Object.fromEntries(a.reg.listar().contas.map((x) => [x.id, x.numero]));
    assert.deepEqual(numeros(), { padrao: 1, [b.id]: 2, [c.id]: 3, [d.id]: 4 }, "a padrão já existia; as novas seguem a criação");
    a.reg.remover(c.id);
    assert.deepEqual(numeros(), { padrao: 1, [b.id]: 2, [d.id]: 4 }, "a Conta 4 continua sendo a 4");
    const e = a.reg.criar("E");
    assert.equal(numeros()[e.id], 5, "número de conta removida não volta enquanto houver maior");
    // Outro processo (ou o backend depois de reiniciar) lê os mesmos números do registro.
    const outro = contasClaude.abrir({ base: path.join(a.home, ".local", "share", "meu-bot"), claudeHome: a.claudeHome, claudeJson: path.join(a.home, ".claude.json"), agora: a.agoraS, temCredencial: () => false });
    assert.deepEqual(Object.fromEntries(outro.listar().contas.map((x) => [x.id, x.numero])), numeros());
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("número fixo: o da conta que saiu não volta, nem quando ela era a de número mais alto", () => {
  const a = ambiente();
  try {
    const abrir = () => contasClaude.abrir({ base: path.join(a.home, ".local", "share", "meu-bot"), claudeHome: a.claudeHome, claudeJson: path.join(a.home, ".claude.json"), agora: a.agoraS, temCredencial: () => false });
    const b = a.reg.criar("B"); const c = a.reg.criar("C");
    assert.equal(c.numero, 3);
    a.reg.remover(c.id);
    const d = a.reg.criar("D");
    assert.equal(d.numero, 4, "a Conta 3 saiu: quem entra é a Conta 4, não outra Conta 3");
    a.reg.remover(d.id);
    // O maior número já dado mora no registro: outro processo continua de onde este parou.
    assert.equal(JSON.parse(readFileSync(a.reg.REGISTRO, "utf8")).ultimoNumero, 4);
    assert.equal(abrir().criar("E").numero, 5);
    assert.equal(a.reg.listar().contas.find((x) => x.id === b.id).numero, 2);
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("número fixo: no teto, a conta nova pega o menor número livre em vez de passar de 999", () => {
  const a = ambiente();
  try {
    const base = path.join(a.home, ".local", "share", "meu-bot");
    mkdirSync(path.join(base, "contas-claude", "c-aaaaaaaa", "home"), { recursive: true });
    writeFileSync(a.reg.REGISTRO, JSON.stringify({ versao: 1, ultimoNumero: contasClaude.MAX_NUMERO, contas: [
      { id: "padrao", rotulo: "Login padrão", home: null, ordem: 1000, ativa: true, numero: 1 },
      { id: "c-aaaaaaaa", rotulo: "A", home: path.join(base, "contas-claude", "c-aaaaaaaa", "home"), ordem: 1, ativa: true, numero: contasClaude.MAX_NUMERO },
    ] }));
    const reg = contasClaude.abrir({ base, claudeHome: a.claudeHome, claudeJson: path.join(a.home, ".claude.json"), agora: a.agoraS, temCredencial: () => false });
    const nova = reg.criar("B");
    assert.equal(nova.numero, 2);
    assert.deepEqual(reg.listar().contas.map((x) => x.numero).sort((x, y) => x - y), [1, 2, contasClaude.MAX_NUMERO], "nenhum número passa do teto nem se repete");
    // Contador gravado fora da régua não vale: parte do maior que existe.
    writeFileSync(reg.REGISTRO, JSON.stringify({ versao: 1, ultimoNumero: 5000, contas: [{ id: "padrao", rotulo: "Login padrão", home: null, ordem: 1000, ativa: true, numero: 7 }] }));
    const outro = contasClaude.abrir({ base, claudeHome: a.claudeHome, claudeJson: path.join(a.home, ".claude.json"), agora: a.agoraS, temCredencial: () => false });
    assert.equal(outro.criar("C").numero, 8);
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("número fixo: registro de antes (sem número) recebe pela posição que tinha, com a base por último", () => {
  const a = ambiente();
  try {
    const base = path.join(a.home, ".local", "share", "meu-bot");
    mkdirSync(path.join(base, "contas-claude", "c-aaaaaaaa", "home"), { recursive: true }); mkdirSync(path.join(base, "contas-claude", "c-bbbbbbbb", "home"), { recursive: true });
    writeFileSync(a.reg.REGISTRO, JSON.stringify({ versao: 1, limiares: { sessao: 90, semanal: 95, estrategia: "ordem" }, contas: [
      { id: "c-bbbbbbbb", rotulo: "B", home: path.join(base, "contas-claude", "c-bbbbbbbb", "home"), ordem: 2, ativa: true },
      { id: "c-aaaaaaaa", rotulo: "A", home: path.join(base, "contas-claude", "c-aaaaaaaa", "home"), ordem: 1, ativa: true },
    ] }));
    const reg = contasClaude.abrir({ base, claudeHome: a.claudeHome, claudeJson: path.join(a.home, ".claude.json"), agora: a.agoraS, temCredencial: () => false });
    assert.deepEqual(reg.listar().contas.map((x) => [x.id, x.numero]), [["c-aaaaaaaa", 1], ["c-bbbbbbbb", 2], ["padrao", 3]], "como o usuário já via: Conta 1, Conta 2 e o login da máquina por último");
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("contas: nome repetido é recusado; desligada sai da escolha", () => {
  const a = ambiente();
  try {
    const b = a.reg.criar("B"); logar(b);
    const c = a.reg.criar("C"); logar(c);
    a.reg.registrarUso("padrao", { sessao: { pct: 5 } }); a.reg.registrarUso(b.id, { sessao: { pct: 20 } }); a.reg.registrarUso(c.id, { sessao: { pct: 70 } });
    assert.throws(() => a.reg.atualizar(c.id, { rotulo: "b" }), /já existe/);
    assert.equal(a.reg.atualizar(c.id, { ativa: false }).ativa, false);
    assert.equal(a.reg.escolher({ excluir: ["padrao", b.id] }), null);
  } finally { rmSync(a.home, { recursive: true, force: true }); }
});

test("backend-colima e backend-vm têm o mesmo contas-claude.js (copiar, não editar só um)", () => {
  const a = readFileSync(new URL("../../backend-colima/contas-claude.js", import.meta.url), "utf8");
  const b = readFileSync(new URL("../../backend-vm/services/contas-claude.js", import.meta.url), "utf8");
  assert.equal(a, b);
});

test("dois processos no mesmo registro: um relê o que o outro gravou e gravar não apaga a marca alheia", () => {
  const a = ambiente();
  const base = path.join(a.home, ".local", "share", "meu-bot");
  const c1 = a.reg.criar("Segunda"); logar({ home: path.join(c1.home) }, "s@y.z");
  // Instância B = outro processo (o porteiro do claude) sobre os mesmos arquivos, com relógio próprio.
  const b = contasClaude.abrir({ base, claudeHome: a.claudeHome, claudeJson: path.join(a.home, ".claude.json"), agora: a.agoraS, temCredencial: () => false });
  assert.ok(b.conta(c1.id), "B enxerga a conta criada por A sem reiniciar");
  // A marca a Segunda esgotada; B, que já tinha carregado, precisa ver isso ao escolher.
  a.reg.marcar(c1.id, "esgotada", "limite", a.agoraS() + 3600);
  assert.equal(b.usoEfetivo(c1.id).estado, "esgotada");
  assert.equal(b.escolher({ permitirAviso: true }).id, "padrao");
  // B grava uso da padrão: a marca da Segunda feita por A continua no disco (mescla, não sobrescreve).
  b.registrarUso("padrao", { sessao: { pct: 10, resets: a.agoraS() + 100 } });
  const disco = JSON.parse(readFileSync(path.join(base, "contas-claude-uso.json"), "utf8"));
  assert.equal(disco[c1.id].estado, "esgotada");
  assert.equal(disco.padrao.sessao.pct, 10);
  assert.equal(a.reg.usoEfetivo("padrao").sessao.pct, 10, "A relê o que B gravou");
  rmSync(a.home, { recursive: true, force: true });
});

test("conta global (Claude Code Global do admin): primeira da fila, travada, sem pasta própria e sem token do root", () => {
  const { home, reg } = ambiente();
  const arq = path.join(home, ".local", "share", "meu-bot", "claude-global.json");
  assert.equal(reg.conta("global"), null, "sem o arquivo do admin, não existe");
  const extra = reg.criar("Minha"); logar(extra);
  mkdirSync(path.dirname(arq), { recursive: true });
  const chave = "A".repeat(40);
  writeFileSync(arq, JSON.stringify({ url: "http://127.0.0.1:18765", chave, email: "admin@x.com" }));
  const g = reg.conta("global");
  assert.ok(g && g.global, "o arquivo do admin cria a conta");
  assert.equal(reg.logada(g), true);
  // A conta é do admin: o e-mail dela (que um arquivo de antes trazia) não chega ao usuário, e sai do arquivo.
  assert.equal(reg.emailDe(g), null);
  assert.deepEqual(JSON.parse(readFileSync(arq, "utf8")), { url: "http://127.0.0.1:18765", chave }, "o arquivo de antes é regravado sem o e-mail");
  assert.equal(lstatSync(arq).mode & 0o777, 0o600);
  assert.equal(reg.listar().contas[0].email, null);
  assert.equal(reg.listar().contas[0].rodizio, null, "sem leitura do intermediário, sem lista");
  assert.deepEqual(reg.ambiente(g), { CLAUDE_CODE_OAUTH_TOKEN: chave, ANTHROPIC_BASE_URL: "http://127.0.0.1:18765", ANTHROPIC_API_KEY: "", ANTHROPIC_AUTH_TOKEN: "" }, "sem CLAUDE_CONFIG_DIR: o ~/.claude do usuário (histórico e --resume)");
  assert.equal(reg.escolher().id, "global", "o global vem primeiro");
  reg.registrarUso("global", { sessao: { pct: 80, resets: null } }); reg.registrarUso(extra.id, { sessao: { pct: 5, resets: null } });
  assert.equal(reg.escolher().id, "global", "nem com folga a própria passa na frente");
  reg.marcar("global", "esgotada", "limite", null);
  assert.equal(reg.escolher().id, extra.id, "esgotado o global, a conta própria é a reserva");
  assert.throws(() => reg.remover("global"), /gerida pelo admin/);
  assert.throws(() => reg.atualizar("global", { ativa: false }), /gerida pelo admin/);
  const l = reg.listar();
  assert.equal(l.contas[0].id, "global"); assert.equal(l.contas[0].global, true); assert.equal(l.contas[0].padrao, false);
  assert.ok(!JSON.parse(readFileSync(reg.REGISTRO, "utf8")).contas.some((c) => c.id === "global"), "a global não é gravada no registro do usuário");
  writeFileSync(arq, JSON.stringify({ url: "http://exemplo.com:80", chave }));
  assert.equal(reg.conta("global"), null, "URL fora desta máquina: não vale");
  rmSync(arq);
  assert.equal(reg.conta("global"), null, "o admin desligou: some");
  assert.equal(reg.escolher().id, extra.id);
});

test("pareceDeslogado: login vencido que não renovou tira a conta da fila (10 nov 2026)", () => {
  const { pareceDeslogado } = contasClaude;
  assert.equal(pareceDeslogado("Failed to authenticate: OAuth session expired and could not be refreshed"), true);
  assert.equal(pareceDeslogado("Not logged in · Please run /login"), true);
  assert.equal(pareceDeslogado('API Error: 401 {"type":"authentication_failed"}'), true);
  assert.equal(pareceDeslogado("OAuth token has expired"), true);
  assert.equal(pareceDeslogado("Claro, aqui está o resumo da reunião."), false);
  assert.equal(pareceDeslogado(""), false);
  assert.equal(pareceDeslogado(undefined), false);
});

test("lerRodizio: só número, estado conhecido e percentual entram; o rótulo é refeito, nunca o texto que veio", () => {
  // O rótulo que veio nunca passa (pode ter nome ou e-mail). O campo `email` tem o teste dele, abaixo.
  const r = contasClaude.lerRodizio([
    { n: 1, rotulo: "dono@empresa.com", estado: "esgotada", sessao: { pct: 12.6, resets: 1_800_003_600 }, semanal: { pct: 250, resets: "amanhã" }, ate: 1_800_090_000, vistoEm: 1_800_000_000, atual: "sim", sua: "sim" },
    { n: 2, estado: "inventado", sessao: null, semanal: { pct: -3 }, atual: true, sua: true, dono: "box-c3" },
    { n: 2, estado: "ok" }, { n: 0 }, { n: 1.5 }, { n: "3" }, null, "texto",
  ]);
  assert.deepEqual(r, [
    { n: 1, rotulo: "Conta 1", estado: "esgotada", sessao: { pct: 13, resets: 1_800_003_600 }, semanal: { pct: 100, resets: null }, ate: 1_800_090_000, vistoEm: 1_800_000_000, atual: false, sua: false },
    { n: 2, rotulo: "Conta 2", estado: "desconhecida", sessao: null, semanal: { pct: 0, resets: null }, ate: null, vistoEm: null, atual: true, sua: true },
    { n: 3, rotulo: "Conta 3", estado: "desconhecida", sessao: null, semanal: null, ate: null, vistoEm: null, atual: false, sua: false },
  ]);
  assert.doesNotMatch(JSON.stringify(r), /@/);
  assert.deepEqual(contasClaude.lerRodizio([]), []);
  for (const fora of [null, undefined, {}, "x", 3]) assert.equal(contasClaude.lerRodizio(fora), null);
  assert.equal(contasClaude.lerRodizio(Array.from({ length: 80 }, (_, i) => ({ n: i + 1 }))).length, 40, "o rodízio do root tem as contas do admin e as dos usuários");
});

test("lerRodizio: o e-mail que o intermediário mandou passa só com forma de e-mail, numa linha", () => {
  const r = contasClaude.lerRodizio([
    { n: 1, estado: "ok", sua: true, email: "ana@exemplo.com" },
    { n: 2, estado: "ok", email: "Claude · dono@empresa.com" },
    { n: 3, estado: "ok", email: "a@b.com\n<script>" },
    { n: 4, estado: "ok", email: 7 },
    { n: 5, estado: "ok" },
  ]);
  assert.deepEqual(r.map((c) => c.email), ["ana@exemplo.com", undefined, undefined, undefined, undefined]);
  assert.equal("email" in r[4], false, "sem e-mail o campo nem existe (a tela de antes não muda)");
});

test("atualizarRodizio: lê do intermediário com a chave do usuário, no máximo uma vez por minuto, e a falha não derruba nada", async () => {
  const { home, reg } = ambiente();
  const arq = path.join(home, ".local", "share", "meu-bot", "claude-global.json");
  let agoraMs = 1_800_000_000_000; const pedidos = [];
  let responder = async () => ({ status: 200, json: async () => ({ contas: [{ n: 1, estado: "ok", semanal: { pct: 98, resets: null }, atual: true }, { n: 2, estado: "ok", semanal: { pct: 53, resets: null } }] }) });
  const dep = { agoraMs: () => agoraMs, fetch: async (url, opts) => { pedidos.push({ url, auth: opts.headers.authorization }); return responder(); } };
  assert.equal(await reg.atualizarRodizio(dep), null, "sem o global do admin não há o que perguntar");
  assert.equal(pedidos.length, 0);
  mkdirSync(path.dirname(arq), { recursive: true });
  const chave = "B".repeat(40);
  writeFileSync(arq, JSON.stringify({ url: "http://127.0.0.1:18780", chave }));
  // Dois pedidos juntos viram uma leitura só.
  const [a, b] = await Promise.all([reg.atualizarRodizio(dep), reg.atualizarRodizio(dep)]);
  assert.deepEqual(pedidos, [{ url: "http://127.0.0.1:18780/meu-bot/rodizio", auth: `Bearer ${chave}` }]);
  assert.deepEqual(a.map((c) => [c.rotulo, c.semanal.pct, c.atual]), [["Conta 1", 98, true], ["Conta 2", 53, false]]); assert.equal(b, a);
  const g = reg.listar().contas[0];
  assert.equal(g.id, "global"); assert.equal(g.email, null); assert.deepEqual(g.rodizio, a, "a lista viaja na conta global");
  assert.equal(reg.listar().contas.find((c) => c.id === "padrao").rodizio, undefined);
  agoraMs += 30_000; await reg.atualizarRodizio(dep);
  assert.equal(pedidos.length, 1, "antes de 1 min vale a leitura guardada");
  // Intermediário de antes (403), fora do ar ou resposta estranha: a lista fica como estava…
  agoraMs += 31_000; responder = async () => ({ status: 403, json: async () => ({}) });
  assert.deepEqual(await reg.atualizarRodizio(dep), a); assert.equal(pedidos.length, 2);
  agoraMs += 61_000; responder = async () => { throw new Error("ECONNREFUSED"); };
  assert.deepEqual(await reg.atualizarRodizio(dep), a);
  agoraMs += 61_000; responder = async () => ({ status: 200, json: async () => ({ contas: "não é lista" }) });
  assert.deepEqual(await reg.atualizarRodizio(dep), a);
  // …e depois de 10 min sem conseguir, some (a tela volta a mostrar só "Claude Code Global").
  agoraMs += 10 * 60_000;
  assert.equal(await reg.atualizarRodizio(dep), null);
  assert.equal(reg.listar().contas[0].rodizio, null);
  // O admin desligou o global: sem lista e sem pedido.
  const n = pedidos.length; rmSync(arq);
  assert.equal(await reg.atualizarRodizio(dep), null); assert.equal(pedidos.length, n);
  rmSync(home, { recursive: true, force: true });
});

test("limites do Global: rótulo e números são sempre da mesma conta, a do rodízio que respondeu por último", () => {
  const { limitesDeQuemRespondeu } = contasClaude; const t = 1_800_000_000;
  const conta = (n, mais = {}) => ({ n, rotulo: `Conta ${n}`, estado: "ok", sessao: { pct: 8, resets: t + 3600 }, semanal: { pct: 42, resets: t + 86_400 }, vistoEm: t - 9000, atual: false, ...mais });
  const nada = { conta: null, sessao: null, semanal: null, vistoEm: null };
  // O caso de 29 dez 2026: o registro local parou no último aviso da CLI, com as duas janelas já viradas.
  const parado = { estado: "ok", sessao: { pct: 97, resets: t - 500_000 }, semanal: { pct: 36, resets: t - 30_000 }, vistoEm: t - 520_000 };
  const valido = { estado: "ok", sessao: { pct: 55, resets: t + 60 }, semanal: { pct: 66, resets: t + 60 }, vistoEm: t - 60 };
  const daConta19 = { conta: "Conta 19", sessao: { pct: 8, resets: t + 3600 }, semanal: { pct: 42, resets: t + 86_400 }, vistoEm: t - 9000 };
  const lista = [conta(7, { sessao: { pct: 61, resets: t + 60 } }), conta(19, { atual: true })];
  assert.deepEqual(limitesDeQuemRespondeu(lista, parado, t), daConta19);
  assert.deepEqual(limitesDeQuemRespondeu(lista, valido, t), daConta19, "com a lista, o registro local não entra nem quando ainda vale");

  // A lista não diz quem respondeu (o intermediário reiniciou, ou a conta saiu do rodízio): ninguém empresta o número.
  assert.deepEqual(limitesDeQuemRespondeu([conta(7), conta(19)], valido, t), nada);
  assert.deepEqual(limitesDeQuemRespondeu([], valido, t), nada);
  // Quem respondeu ainda não teve o uso lido: o rótulo vai sozinho, sem número de outra conta.
  assert.deepEqual(limitesDeQuemRespondeu([conta(7), conta(3, { sessao: null, semanal: null, vistoEm: null, atual: true })], valido, t), { ...nada, conta: "Conta 3" });

  // Sem a lista (intermediário de antes), o registro local serve enquanto a janela dele não virou.
  assert.deepEqual(limitesDeQuemRespondeu(null, valido, t), { conta: null, sessao: valido.sessao, semanal: valido.semanal, vistoEm: t - 60 });
  assert.deepEqual(limitesDeQuemRespondeu(null, parado, t), nada, "é o 97% e 36% que a linha mostrava");
  for (const vazio of [null, undefined, { estado: "desconhecida" }]) assert.deepEqual(limitesDeQuemRespondeu(null, vazio, t), nada);

  // Cada janela vira na hora dela: a sessão some e a semana fica, com a hora da leitura.
  const meia = limitesDeQuemRespondeu([conta(19, { atual: true, sessao: { pct: 97, resets: t } })], null, t);
  assert.deepEqual(meia, { conta: "Conta 19", sessao: null, semanal: { pct: 42, resets: t + 86_400 }, vistoEm: t - 9000 });
  // Leitura sem a hora da virada: vale pela duração da janela (5 h e 7 dias) desde que foi lida.
  const semHora = (idade) => { const r = limitesDeQuemRespondeu([conta(19, { atual: true, sessao: { pct: 0, resets: null }, semanal: { pct: 15, resets: null }, vistoEm: t - idade })], null, t); return [r.sessao?.pct, r.semanal?.pct, r.vistoEm]; };
  assert.deepEqual(semHora(5 * 3600 - 1), [0, 15, t - 5 * 3600 + 1]);
  assert.deepEqual(semHora(5 * 3600), [undefined, 15, t - 5 * 3600]);
  assert.deepEqual(semHora(7 * 86_400), [undefined, undefined, null]);
});

test("limites do Global: o cartão da conta diz o mesmo que a linha, e a leitura depois de uma resposta não espera o minuto", async () => {
  const { home, reg, agoraS } = ambiente();
  try {
    const arq = path.join(home, ".local", "share", "meu-bot", "claude-global.json"); mkdirSync(path.dirname(arq), { recursive: true });
    writeFileSync(arq, JSON.stringify({ url: "http://127.0.0.1:18780", chave: "D".repeat(40) }));
    const t = agoraS(); let pedidos = 0;
    let contas = [{ n: 7, estado: "ok", sessao: { pct: 61, resets: t + 600 }, semanal: { pct: 88, resets: t + 6000 }, vistoEm: t - 5 }, { n: 19, estado: "ok", sessao: { pct: 8, resets: t + 600 }, semanal: { pct: 42, resets: t + 6000 }, vistoEm: t - 50, atual: true }];
    const dep = { agoraMs: () => t * 1000, fetch: async () => { pedidos += 1; return { status: 200, json: async () => ({ contas }) }; } };
    reg.registrarUso("global", { sessao: { pct: 97, resets: t + 600 }, semanal: { pct: 36, resets: t + 6000 } });
    const naTela = () => { const { uso } = reg.listar().contas[0]; return [reg.limitesDoGlobal().conta, uso.sessao.pct, uso.semanal.pct, uso.vistoEm]; };
    assert.deepEqual(naTela(), [null, 97, 36, t], "sem a lista, o registro local, que ainda vale");
    assert.equal(reg.listar().contas[0].uso.estado, "aviso", "o estado da conta segue o do registro local");
    await reg.atualizarRodizio(dep);
    assert.deepEqual(naTela(), ["Conta 19", 8, 42, t - 50]);
    const { conta, ...janelas } = reg.limitesDoGlobal(); const { sessao, semanal, vistoEm } = reg.listar().contas[0].uso;
    assert.deepEqual({ sessao, semanal, vistoEm }, janelas); assert.equal(conta, "Conta 19");

    // Outra conta respondeu: a lista guardada vale por um minuto, menos quando o turno que acabou diz que ela mudou.
    contas = contas.map((c) => ({ ...c, atual: c.n === 7 }));
    await reg.atualizarRodizio(dep); assert.equal(pedidos, 1); assert.equal(naTela()[0], "Conta 19");
    reg.rodizioMudou(); assert.equal(pedidos, 1, "só marca: quem relê é quem pergunta");
    await reg.atualizarRodizio(dep); assert.equal(pedidos, 2);
    assert.deepEqual(naTela(), ["Conta 7", 61, 88, t - 5]);
    await reg.atualizarRodizio(dep); assert.equal(pedidos, 2, "e o minuto volta a valer");
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("regras do rodízio: vêm com a lista e viajam na conta global; sem leitura, ninguém é exigido", async () => {
  assert.deepEqual(contasClaude.lerRegrasDoRodizio(null), { aceitaContas: false, exige: false, emDia: true, suas: 0, cortesiaAte: null });
  assert.deepEqual(contasClaude.lerRegrasDoRodizio({ aceitaContas: true, exige: true, emDia: false, suas: 1, cortesiaAte: "2026-12-18" }), { aceitaContas: true, exige: true, emDia: false, suas: 1, cortesiaAte: "2026-12-18" });
  assert.deepEqual(contasClaude.lerRegrasDoRodizio({ aceitaContas: "sim", exige: 1, emDia: false, suas: -2, cortesiaAte: "<b>amanhã</b>" }), { aceitaContas: false, exige: false, emDia: true, suas: 0, cortesiaAte: null }, "só `true` liga; sem exigência, está em dia");
  // O adicional do modelo mais avançado: só true ou false entram; intermediário de antes não manda o campo e nada é trancado.
  assert.equal(contasClaude.lerRegrasDoRodizio({ modeloAvancado: false }).modeloAvancado, false);
  assert.equal(contasClaude.lerRegrasDoRodizio({ modeloAvancado: true }).modeloAvancado, true);
  for (const torto of ["false", 0, null, undefined]) assert.equal("modeloAvancado" in contasClaude.lerRegrasDoRodizio({ modeloAvancado: torto }), false, String(torto));
  // A recusa do intermediário, como a CLI a mostra, é reconhecida pelo texto; as outras recusas continuam o que eram.
  assert.deepEqual(contasClaude.analisarErroGlobal('API Error: 403 {"type":"error","error":{"type":"permission_error","message":"o modelo mais avançado do Claude é um adicional do Claude Code Compartilhado: contrate no Marketplace do meu-bot ou escolha outro modelo (por exemplo, claude --model opus)"}}'), { tipo: "sem_modelo", resets: null });
  assert.equal(contasClaude.analisarErroGlobal("API Error: 403 permission_error: outra coisa"), null);
  const { home, reg } = ambiente();
  try {
    const arq = path.join(home, ".local", "share", "meu-bot", "claude-global.json");
    mkdirSync(path.dirname(arq), { recursive: true }); writeFileSync(arq, JSON.stringify({ url: "http://127.0.0.1:18780", chave: "B".repeat(40) }));
    let agoraMs = 1_800_000_000_000;
    let corpo = { contas: [{ n: 1, estado: "ok" }, { n: 2, estado: "bloqueada", sua: true }], aceitaContas: true, exige: true, emDia: false, suas: 1, cortesiaAte: null };
    let pedidos = 0;
    const dep = { agoraMs: () => agoraMs, fetch: async () => { pedidos++; if (corpo === null) throw new Error("ECONNREFUSED"); return { status: 200, json: async () => corpo }; } };
    assert.equal(reg.regrasDoRodizio().exige, false, "antes da primeira leitura ninguém é barrado");
    await reg.atualizarRodizio(dep);
    assert.deepEqual(reg.regrasDoRodizio(), { aceitaContas: true, exige: true, emDia: false, suas: 1, cortesiaAte: null });
    const g = reg.listar().contas[0];
    assert.deepEqual(g.regras, reg.regrasDoRodizio()); assert.deepEqual(g.rodizio.map((c) => c.sua), [false, true]);
    assert.equal(reg.listar().contas.find((c) => c.id === "padrao").regras, undefined);
    // `forcar` relê na hora (depois de entregar a conta), sem esperar o minuto.
    corpo = { ...corpo, contas: [{ n: 1, estado: "ok" }, { n: 2, estado: "ok", sua: true }], emDia: true };
    await reg.atualizarRodizio(dep); assert.equal(pedidos, 1);
    await reg.atualizarRodizio({ ...dep, forcar: true }); assert.equal(pedidos, 2);
    assert.equal(reg.regrasDoRodizio().emDia, true);
    // Sem conseguir ler por muito tempo, a exigência daqui some junto com a lista: quem barra de verdade é o intermediário.
    corpo = { ...corpo, emDia: false }; agoraMs += 61_000; await reg.atualizarRodizio(dep);
    assert.equal(reg.regrasDoRodizio().emDia, false);
    corpo = null; agoraMs += 11 * 60_000; await reg.atualizarRodizio(dep);
    assert.deepEqual(reg.regrasDoRodizio(), contasClaude.lerRegrasDoRodizio(null));
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("entregar: manda o login da conta ao intermediário com a chave do usuário e, aceita, a conta sai daqui", async () => {
  const { home, reg } = ambiente();
  try {
    const arq = path.join(home, ".local", "share", "meu-bot", "claude-global.json");
    const nova = reg.criar("Minha conta");
    const cred = { accessToken: "sk-ant-" + "a".repeat(40), refreshToken: "sk-ant-" + "b".repeat(40), expiresAt: 1, scopes: ["user:inference"] };
    const pedidos = [];
    let responder = async () => ({ status: 200, json: async () => ({ n: 7, de_novo: false }) });
    const dep = { fetch: async (url, opts = {}) => { pedidos.push({ url, method: opts.method || "GET", auth: opts.headers.authorization, body: opts.body ? JSON.parse(opts.body) : null }); if (url.endsWith("/meu-bot/rodizio")) return { status: 200, json: async () => ({ contas: [{ n: 7, estado: "ok", sua: true }], aceitaContas: true, exige: true, emDia: true, suas: 1 }) }; return responder(); } };
    const codigo = async (id) => { const r = await reg.entregar(id, dep); return r.ok ? "ok" : `${r.status} ${r.codigo}`; };
    assert.equal(await codigo("c-00000000"), "404 conta");
    assert.equal(await codigo("padrao"), "404 conta", "o login da máquina não vai para o rodízio por aqui");
    assert.equal(await codigo(nova.id), "409 sem_global");
    mkdirSync(path.dirname(arq), { recursive: true }); writeFileSync(arq, JSON.stringify({ url: "http://127.0.0.1:18780", chave: "B".repeat(40) }));
    assert.equal(await codigo("global"), "404 conta");
    assert.equal(await codigo(nova.id), "409 sem_login");
    assert.equal(pedidos.length, 0, "sem login não há o que mandar");
    writeFileSync(path.join(nova.home, ".credentials.json"), JSON.stringify({ claudeAiOauth: cred }));
    // Recusada: o motivo do intermediário chega inteiro e a conta fica como estava.
    responder = async () => ({ status: 422, json: async () => ({ erro: { codigo: "plano", mensagem: "esta conta não tem um plano pago" } }) });
    assert.deepEqual(await reg.entregar(nova.id, dep), { ok: false, status: 422, codigo: "plano", mensagem: "esta conta não tem um plano pago" });
    assert.ok(reg.conta(nova.id));
    // Com `descartar` (a conta foi criada só para entrar no rodízio), a recusa que não muda tentando de novo apaga a
    // conta daqui; rede fora, login que caiu e intermediário antigo não apagam nada.
    const soParaIsto = reg.criar("Para o rodízio");
    writeFileSync(path.join(soParaIsto.home, ".credentials.json"), JSON.stringify({ claudeAiOauth: cred }));
    const comDescarte = { ...dep, descartar: true };
    responder = async () => ({ status: 422, json: async () => ({ erro: { codigo: "login", mensagem: "o login não vale mais" } }) });
    assert.equal((await reg.entregar(soParaIsto.id, comDescarte)).descartada, undefined);
    responder = async () => { throw new Error("ECONNREFUSED"); };
    assert.equal((await reg.entregar(soParaIsto.id, comDescarte)).descartada, undefined);
    assert.ok(reg.conta(soParaIsto.id), "o que pode dar certo de novo não descarta o login");
    responder = async () => ({ status: 409, json: async () => ({ erro: { codigo: "repetida", mensagem: "esta conta já está no rodízio" } }) });
    assert.deepEqual(await reg.entregar(soParaIsto.id, comDescarte), { ok: false, status: 409, codigo: "repetida", mensagem: "esta conta já está no rodízio", descartada: true });
    assert.equal(reg.conta(soParaIsto.id), null);
    assert.equal(existsSync(path.join(soParaIsto.home, ".credentials.json")), false, "o login recusado não fica como conta só da pessoa");
    // Intermediário de antes disto responde 403 no formato da Anthropic: vira um aviso para o admin atualizar.
    responder = async () => ({ status: 403, json: async () => ({ type: "error", error: { type: "permission_error", message: "o Claude Code Global só atende conversas" } }) });
    assert.equal(await codigo(nova.id), "403 antigo");
    responder = async () => { throw new Error("ECONNREFUSED"); };
    assert.equal(await codigo(nova.id), "502 rede");
    assert.ok(reg.conta(nova.id), "sem resposta a conta não sai daqui");
    // Aceita: só o login viaja (nunca um caminho), a conta sai daqui e a lista do rodízio é relida na hora.
    responder = async () => ({ status: 200, json: async () => ({ n: 7, de_novo: false }) });
    pedidos.length = 0;
    assert.deepEqual(await reg.entregar(nova.id, dep), { ok: true, n: 7 });
    assert.deepEqual(pedidos[0], { url: "http://127.0.0.1:18780/meu-bot/rodizio/contas", method: "POST", auth: `Bearer ${"B".repeat(40)}`, body: { claudeAiOauth: cred } });
    assert.equal(pedidos[1].url, "http://127.0.0.1:18780/meu-bot/rodizio");
    assert.equal(reg.conta(nova.id), null);
    assert.equal(existsSync(path.join(nova.home, ".credentials.json")), false, "o login não fica na pasta do usuário");
    assert.deepEqual(reg.regrasDoRodizio(), { aceitaContas: true, exige: true, emDia: true, suas: 1, cortesiaAte: null });
    // Entrou no rodízio mas não saiu daqui (a pasta não é a que o registro cuida): é sucesso com aviso, não silêncio.
    const presa = reg.criar("Outra");
    const fora = path.join(home, "fora-da-pasta"); mkdirSync(fora, { recursive: true });
    writeFileSync(path.join(fora, ".credentials.json"), JSON.stringify({ claudeAiOauth: cred }));
    const doc = JSON.parse(readFileSync(reg.REGISTRO, "utf8"));
    doc.contas.find((x) => x.id === presa.id).home = fora;
    writeFileSync(reg.REGISTRO, JSON.stringify(doc));
    const r = await reg.entregar(presa.id, dep);
    assert.equal(r.ok, true); assert.equal(r.n, 7);
    assert.match(r.aviso, /entrou no rodízio, mas não consegui tirá-la desta lista/);
    assert.ok(reg.conta(presa.id), "a conta continua na lista, e a pessoa foi avisada");
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("tirar do rodízio: o pedido vai ao intermediário com a chave do usuário e o número; a recusa volta com o motivo", async () => {
  const { home, reg } = ambiente();
  try {
    assert.deepEqual(contasClaude.lerRodizio([{ n: 1, estado: "ok", tira: false }, { n: 2, estado: "bloqueada", tira: true }, { n: 3, estado: "ok", tira: "sim" }]).map((c) => [c.n, c.tira === true, "tira" in c]), [[1, false, false], [2, true, true], [3, false, false]], "a marca só passa como `true`");
    const pedidos = [];
    let responder = async () => ({ status: 200, json: async () => ({ n: 3 }) });
    let rodizio = [{ n: 1, estado: "ok" }, { n: 3, estado: "bloqueada", tira: true }];
    const dep = { fetch: async (url, opts = {}) => { pedidos.push({ url, method: opts.method || "GET", auth: opts.headers.authorization, body: opts.body ?? null }); if (url.endsWith("/meu-bot/rodizio")) return { status: 200, json: async () => ({ contas: rodizio }) }; return responder(); } };
    const codigo = async (n) => { const r = await reg.tirarDoRodizio(n, dep); return r.ok ? `ok ${r.n}` : `${r.status} ${r.codigo}`; };
    for (const ruim of [0, -3, 1.5, 1000, "3", null, undefined]) assert.equal(await codigo(ruim), "400 conta");
    assert.equal(await codigo(3), "409 sem_global");
    assert.deepEqual(pedidos, [], "sem número válido ou sem o global, nada sai daqui");
    const arq = path.join(home, ".local", "share", "meu-bot", "claude-global.json");
    mkdirSync(path.dirname(arq), { recursive: true }); writeFileSync(arq, JSON.stringify({ url: "http://127.0.0.1:18780", chave: "B".repeat(40) }));
    await reg.atualizarRodizio({ ...dep, forcar: true }); pedidos.length = 0;
    // Aceita: o DELETE leva só o número e a chave; a lista é relida na hora e a conta já não está lá.
    rodizio = [{ n: 1, estado: "ok" }];
    assert.equal(await codigo(3), "ok 3");
    assert.deepEqual(pedidos[0], { url: "http://127.0.0.1:18780/meu-bot/rodizio/contas/3", method: "DELETE", auth: `Bearer ${"B".repeat(40)}`, body: null });
    assert.equal(pedidos[1].url, "http://127.0.0.1:18780/meu-bot/rodizio");
    assert.deepEqual(reg.rodizio().map((c) => c.n), [1]);
    // Recusas: a do intermediário (com o motivo dele), a de um intermediário de antes (403 sem o nosso corpo) e a queda.
    responder = async () => ({ status: 403, json: async () => ({ erro: { codigo: "so_super", mensagem: "só um super admin tira uma conta do rodízio desta máquina" } }) });
    assert.deepEqual(await reg.tirarDoRodizio(1, dep), { ok: false, status: 403, codigo: "so_super", mensagem: "só um super admin tira uma conta do rodízio desta máquina" });
    responder = async () => ({ status: 403, json: async () => ({ type: "error", error: { type: "permission_error", message: "o Claude Code Global só atende conversas" } }) });
    const antigo = await reg.tirarDoRodizio(1, dep);
    assert.equal(antigo.codigo, "antigo"); assert.match(antigo.mensagem, /o admin precisa atualizá-lo/);
    responder = async () => ({ status: 500, json: async () => { throw new Error("não é json"); } });
    assert.deepEqual(await reg.tirarDoRodizio(1, dep), { ok: false, status: 500, codigo: "erro", mensagem: "o Claude Code Global respondeu 500" });
    responder = async () => { throw new Error("ECONNREFUSED"); };
    assert.equal(await codigo(1), "502 rede");
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("conferir o rodízio: o pedido vai ao intermediário com a chave do usuário, a lista é relida e a recusa volta com o motivo", async () => {
  const { home, reg } = ambiente();
  try {
    assert.deepEqual([contasClaude.lerRegrasDoRodizio({ confere: true }).confere, "confere" in contasClaude.lerRegrasDoRodizio({ confere: "sim" }), "confere" in contasClaude.lerRegrasDoRodizio(null)], [true, false, false], "a marca só passa como `true`");
    const pedidos = [];
    let responder = async () => ({ status: 200, json: async () => ({ conferidas: 9, falhas: 1 }) });
    let rodizio = [{ n: 1, estado: "ok", sessao: { pct: 0, resets: null } }];
    const dep = { fetch: async (url, opts = {}) => { pedidos.push({ url, method: opts.method || "GET", auth: opts.headers.authorization, body: opts.body ?? null }); if (url.endsWith("/meu-bot/rodizio")) return { status: 200, json: async () => ({ contas: rodizio, confere: true }) }; return responder(); } };
    assert.deepEqual(await reg.conferirRodizio(dep), { ok: false, status: 409, codigo: "sem_global", mensagem: "esta máquina não tem o Claude Code Global ligado para você" });
    assert.deepEqual(pedidos, [], "sem o global, nada sai daqui");
    const arq = path.join(home, ".local", "share", "meu-bot", "claude-global.json");
    mkdirSync(path.dirname(arq), { recursive: true }); writeFileSync(arq, JSON.stringify({ url: "http://127.0.0.1:18780", chave: "B".repeat(40) }));
    await reg.atualizarRodizio({ ...dep, forcar: true }); pedidos.length = 0;
    assert.equal(reg.regrasDoRodizio().confere, true);
    // Aceito: o POST leva só a chave; a lista é relida na hora (sem esperar o minuto do cache) com os números novos.
    rodizio = [{ n: 1, estado: "ok", sessao: { pct: 26, resets: null } }];
    assert.deepEqual(await reg.conferirRodizio(dep), { ok: true, conferidas: 9, falhas: 1 });
    assert.deepEqual(pedidos[0], { url: "http://127.0.0.1:18780/meu-bot/rodizio/conferir", method: "POST", auth: `Bearer ${"B".repeat(40)}`, body: null });
    assert.equal(pedidos[1].url, "http://127.0.0.1:18780/meu-bot/rodizio");
    assert.equal(reg.rodizio()[0].sessao.pct, 26);
    // Contagem fora da régua não vai para a tela.
    responder = async () => ({ status: 200, json: async () => ({ conferidas: "muitas", falhas: -1 }) });
    assert.deepEqual(await reg.conferirRodizio(dep), { ok: true, conferidas: 0, falhas: 0 });
    // Recusas: a do intermediário (com o motivo dele), a de um intermediário de antes (403 sem o nosso corpo) e a queda.
    responder = async () => ({ status: 403, json: async () => ({ erro: { codigo: "so_super", mensagem: "só um super admin confere as contas do rodízio desta máquina" } }) });
    assert.deepEqual(await reg.conferirRodizio(dep), { ok: false, status: 403, codigo: "so_super", mensagem: "só um super admin confere as contas do rodízio desta máquina" });
    responder = async () => ({ status: 429, json: async () => ({ erro: { codigo: "cedo", mensagem: "as contas acabaram de ser conferidas; tente de novo em 12 s" } }) });
    assert.equal((await reg.conferirRodizio(dep)).codigo, "cedo");
    responder = async () => ({ status: 403, json: async () => ({ type: "error", error: { type: "permission_error", message: "o Claude Code Global só atende conversas" } }) });
    const antigo = await reg.conferirRodizio(dep);
    assert.equal(antigo.codigo, "antigo"); assert.match(antigo.mensagem, /o admin precisa atualizá-lo/);
    responder = async () => { throw new Error("ECONNREFUSED"); };
    assert.deepEqual([(await reg.conferirRodizio(dep)).status, (await reg.conferirRodizio(dep)).codigo], [502, "rede"]);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
