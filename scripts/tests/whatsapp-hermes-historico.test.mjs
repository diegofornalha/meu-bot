import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

// Histórico do WhatsApp no Hermes: a conversa lê todas as sessões do contato (o Hermes encerra a sessão sozinho por
// inatividade, e ler só a viva mostrava a conversa vazia), e "Limpar histórico" apaga de vez pelas funções do próprio
// Hermes. Os programas rodam de verdade aqui, num HOME de mentira com um state.db de verdade (sqlite) e um
// `hermes_state` de mentira que faz no banco o que o do Hermes faz.
const { HERMES_HISTORICO_PY, HERMES_APAGAR_SH, HERMES_END_SH, HERMES_KEY_RE, parseHermesApagar, threadFromHermes, chatsFromHermes } = createRequire(import.meta.url)("../../dist/main/whatsapp/whatsapp-hermes-core.js");

const ANA = "agent:main:whatsapp:dm:5516999990001";
const BIA = "agent:main:whatsapp:dm:5516999990002";
const GRUPO = "agent:main:whatsapp:group:120363410341886851@g.us:5516999990001";

const HERMES_STATE_PY = `
import os, sqlite3
class SessionDB:
    def __init__(self):
        self.c = sqlite3.connect(os.path.expanduser("~/.hermes/state.db"))
    def end_session(self, sid, reason):
        self.c.execute("update sessions set ended_at = 9999, end_reason = ? where id = ? and ended_at is null", (reason, sid)); self.c.commit()
    def clear_messages(self, sid):
        self.c.execute("delete from messages where session_id = ?", (sid,)); self.c.execute("update sessions set message_count = 0 where id = ?", (sid,)); self.c.commit()
    @staticmethod
    def _remove_session_files(sessions_dir, sid):
        for ext in (".json", ".jsonl"):
            try: os.unlink(os.path.join(str(sessions_dir), sid + ext))
            except OSError: pass
#DELETE#
`;
const DELETE_PY = `    def delete_sessions(self, ids, sessions_dir=None):
        n = 0
        for sid in ids:
            n += self.c.execute("delete from sessions where id = ?", (sid,)).rowcount
            self.c.execute("delete from messages where session_id = ?", (sid,))
            if sessions_dir is not None: self._remove_session_files(sessions_dir, sid)
        self.c.commit(); return n
`;

/**
 * Uma máquina de mentira: state.db com Ana (duas sessões encerradas e uma viva), Bia (uma viva) e um grupo; o Hermes
 * instalado no lugar de sempre, com o Python em `venv` (npm) ou `.venv` (git). `antigo` = sem `delete_sessions`.
 */
function maquina({ venv = "venv", antigo = false, anaViva = true } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hermes-hist-"));
  const hermes = path.join(home, ".hermes"); fs.mkdirSync(path.join(hermes, "sessions"), { recursive: true });
  const r = path.join(home, ".local/lib/node_modules/hermes-agent/runtime/hermes-agent");
  if (venv !== null) {
    fs.mkdirSync(path.join(r, venv, "bin"), { recursive: true });
    fs.writeFileSync(path.join(r, venv, "bin/python3"), '#!/bin/sh\nexec python3 "$@"\n'); fs.chmodSync(path.join(r, venv, "bin/python3"), 0o755);
  } else fs.mkdirSync(r, { recursive: true });
  fs.writeFileSync(path.join(r, "hermes_state.py"), HERMES_STATE_PY.replace("#DELETE#", antigo ? "" : DELETE_PY));
  fs.writeFileSync(path.join(r, "hermes_constants.py"), 'import os\nfrom pathlib import Path\ndef get_hermes_home():\n    return Path(os.path.expanduser("~/.hermes"))\n');
  const sessoes = [
    ["a1", ANA, "dm", 100, 200], ["a2", ANA, "dm", 300, 400], ["a3", ANA, "dm", 500, anaViva ? null : 600],
    ["b1", BIA, "dm", 150, null], ["g1", GRUPO, "group", 120, null],
  ];
  const mensagens = [
    ["a1", "user", "oi, é a Ana", 101], ["a1", "assistant", "olá, Ana", 102], ["a1", "tool", "{}", 103],
    ["b1", "user", "aqui é a Bia", 151], ["g1", "user", "no grupo", 121],
    ["a2", "user", "voltei", 301], ["a2", "assistant", "bem-vinda de volta", 302],
    ["a3", "user", "terceira vez", 501], ["a3", "assistant", "respondendo agora", 502],
  ];
  execFileSync("python3", ["-c", `
import json, sqlite3, sys
c = sqlite3.connect(sys.argv[1])
c.execute("create table sessions (id text primary key, source text, session_key text, chat_type text, started_at real, ended_at real, end_reason text, message_count integer default 0)")
c.execute("create table messages (id integer primary key autoincrement, session_id text, role text, content text, timestamp real, display_kind text)")
for s in json.loads(sys.argv[2]): c.execute("insert into sessions (id, source, session_key, chat_type, started_at, ended_at, end_reason) values (?, ?, ?, ?, ?, ?, ?)", (s[0], "whatsapp", s[1], s[2], s[3], s[4], None if s[4] is None else "session_reset"))
for m in json.loads(sys.argv[3]):
    c.execute("insert into messages (session_id, role, content, timestamp) values (?, ?, ?, ?)", m)
    c.execute("update sessions set message_count = message_count + 1 where id = ?", (m[0],))
c.commit()
`, path.join(hermes, "state.db"), JSON.stringify(sessoes), JSON.stringify(mensagens)]);
  for (const s of sessoes) fs.writeFileSync(path.join(hermes, "sessions", `${s[0]}.jsonl`), "{}\n");
  const env = { HOME: home, PATH: "/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin" };
  const sh = (script) => new Promise((ok) => execFile("bash", ["-c", script], { env, encoding: "utf8" }, (err, stdout, stderr) => ok({ code: err === null ? 0 : (typeof err.code === "number" ? err.code : 1), stdout, stderr })));
  const banco = () => JSON.parse(execFileSync("python3", ["-c", `
import json, sqlite3, sys
c = sqlite3.connect("file:" + sys.argv[1] + "?mode=ro", uri=True)
print(json.dumps({"sessoes": [list(r) for r in c.execute("select id, ended_at is not null, message_count, end_reason from sessions order by id")], "mensagens": [list(r) for r in c.execute("select session_id, content from messages order by id")]}))
`, path.join(hermes, "state.db")], { encoding: "utf8" }));
  return { home, sh, banco, transcricoes: () => fs.readdirSync(path.join(hermes, "sessions")).sort(), fim: () => fs.rmSync(home, { recursive: true, force: true }) };
}

test("chave de sessão: só o formato exato do contato e do grupo passa para o shell", () => {
  for (const k of [ANA, GRUPO, "agent:buffer:whatsapp:dm:+5521923670743"]) assert.ok(HERMES_KEY_RE.test(k), k);
  for (const k of ["agent:main:whatsapp:direct:+5521923670743", "agent:main:main", "agent:main:whatsapp:dm:55'; rm -rf ~ #", "agent:main:whatsapp:dm:5516999990001 x", "agent:a b:whatsapp:dm:5516999990001", "20261024_175234_c37905b9", ""]) assert.ok(!HERMES_KEY_RE.test(k), k);
});

test("histórico: a conversa traz todas as sessões do contato, vivas e encerradas, em ordem, e só as dele", async () => {
  const m = maquina();
  try {
    const r = await m.sh(`${HERMES_HISTORICO_PY} '${ANA}' 50`);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout.trim().split("\n").length, 1, "uma linha só");
    const msgs = threadFromHermes(JSON.parse(r.stdout));
    assert.deepEqual(msgs.map((x) => `${x.role}: ${x.text}`), ["contact: oi, é a Ana", "agent: olá, Ana", "contact: voltei", "agent: bem-vinda de volta", "contact: terceira vez", "agent: respondendo agora"]);
    // O limite é da conversa inteira, não por sessão: as mais recentes ficam.
    const ultimas = threadFromHermes(JSON.parse((await m.sh(`${HERMES_HISTORICO_PY} '${ANA}' 3`)).stdout));
    assert.deepEqual(ultimas.map((x) => x.text), ["bem-vinda de volta", "terceira vez", "respondendo agora"]);
    assert.deepEqual(JSON.parse((await m.sh(`${HERMES_HISTORICO_PY} 'agent:main:whatsapp:dm:5500000000000' 50`)).stdout), { messages: [] });
    assert.deepEqual(JSON.parse((await m.sh(`${HERMES_HISTORICO_PY} 50`)).stdout), { messages: [] }, "sem chave nenhuma");
  } finally { m.fim(); }
});

test("lista: `historico` diz se há mensagem guardada, mesmo com todas as sessões encerradas; `sessionIds` continua sendo só a viva", () => {
  const list = { sessions: [
    { id: "20261001_000000_aaaaaaaa", key: ANA, name: "Ana", count: 12, started: 1790000000, last: 1790000100, hidden: 0, ended: 1790000200 },
    { id: "20261002_000000_bbbbbbbb", key: ANA, name: "Ana", count: 0, started: 1790100000, last: 1790100100, hidden: 0, ended: 1790100200 },
    { id: "20261003_000000_cccccccc", key: BIA, name: "Bia", count: 0, started: 1790200000, last: 1790200100, hidden: 0, ended: 1790200200 },
  ] };
  const chats = chatsFromHermes(list, null);
  const ana = chats.find((c) => c.number === "5516999990001"); const bia = chats.find((c) => c.number === "5516999990002");
  assert.equal(ana.historico, true); assert.deepEqual(ana.sessionIds, {}); assert.deepEqual(ana.sessionKeys, [ANA]);
  assert.equal(bia.historico, false, "só sessão vazia e encerrada: não há o que ler nem apagar");
});

for (const venv of ["venv", ".venv"]) {
  test(`apagar (${venv}): as sessões antigas somem com as transcrições, a mais recente fica encerrada e vazia, e os outros contatos não são tocados`, async () => {
    const m = maquina({ venv });
    try {
      const r = await m.sh(`${HERMES_APAGAR_SH} '${ANA}'`);
      assert.equal(r.code, 0, r.stderr);
      assert.deepEqual(parseHermesApagar(r), { apagadas: 2, esvaziadas: 1 });
      const b = m.banco();
      assert.deepEqual(b.sessoes, [["a3", 1, 0, "session_reset"], ["b1", 0, 1, null], ["g1", 0, 1, null]], "a3 fica como linha encerrada e vazia: é o que faz o gateway abrir outra");
      assert.deepEqual(b.mensagens, [["b1", "aqui é a Bia"], ["g1", "no grupo"]]);
      assert.deepEqual(m.transcricoes(), ["b1.jsonl", "g1.jsonl"]);
      // De novo: não há mais nada a apagar, e nada quebra.
      const de_novo = await m.sh(`${HERMES_APAGAR_SH} '${ANA}'`);
      assert.deepEqual(parseHermesApagar(de_novo), { apagadas: 0, esvaziadas: 1 });
      assert.deepEqual(m.banco(), b);
    } finally { m.fim(); }
  });
}

test("apagar: contato que o Hermes já tinha encerrado sozinho (nenhuma sessão viva) também é apagado, e várias chaves vão de uma vez", async () => {
  const m = maquina({ anaViva: false });
  try {
    const r = await m.sh(`${HERMES_APAGAR_SH} '${ANA}' '${BIA}' 'agent:main:whatsapp:dm:5500000000000'`);
    assert.deepEqual(parseHermesApagar(r), { apagadas: 2, esvaziadas: 2 });
    const b = m.banco();
    assert.deepEqual(b.sessoes, [["a3", 1, 0, "session_reset"], ["b1", 1, 0, "session_reset"], ["g1", 0, 1, null]], "a viva da Bia foi encerrada antes de esvaziar");
    assert.deepEqual(b.mensagens, [["g1", "no grupo"]]);
  } finally { m.fim(); }
});

test("apagar: Hermes antigo, sem a função de apagar, não toca em nada e diz o que falta", async () => {
  const m = maquina({ antigo: true });
  try {
    const antes = m.banco();
    const r = await m.sh(`${HERMES_APAGAR_SH} '${ANA}'`);
    assert.match(r.stdout, /^falta=delete_sessions$/m);
    assert.throws(() => parseHermesApagar(r), /é antigo e não sabe apagar o histórico \(falta delete_sessions\)/);
    assert.deepEqual(m.banco(), antes, "nem a sessão viva foi encerrada");
    assert.equal(m.transcricoes().length, 5);
  } finally { m.fim(); }
});

test("sem o Python do Hermes (nem venv nem .venv): apagar e encerrar param com o motivo, sem tocar no banco", async () => {
  const m = maquina({ venv: null });
  try {
    const antes = m.banco();
    for (const sh of [`${HERMES_APAGAR_SH} '${ANA}'`, `${HERMES_END_SH} 'a3'`]) {
      const r = await m.sh(sh);
      assert.notEqual(r.code, 0);
      assert.match(r.stderr, /não achei o Python do Hermes em .*hermes-agent \(venv ou \.venv\)/);
    }
    assert.throws(() => parseHermesApagar({ code: 1, stdout: "", stderr: "aviso\nnão achei o Python do Hermes em /x (venv ou .venv)\n" }), /o Hermes não apagou o histórico: não achei o Python do Hermes/);
    assert.deepEqual(m.banco(), antes);
  } finally { m.fim(); }
});

test("encerrar (o Limpar do grupo): roda com o Python do Hermes também na instalação por git (.venv)", async () => {
  const m = maquina({ venv: ".venv" });
  try {
    const r = await m.sh(`${HERMES_END_SH} 'g1'`);
    assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /^ok$/m);
    assert.deepEqual(m.banco().sessoes.find((s) => s[0] === "g1"), ["g1", 1, 1, "session_reset"], "encerrada, com as mensagens no lugar");
  } finally { m.fim(); }
});

test("resposta do apagar: sem `ok` é falha, com o motivo; e nunca se lê número de onde não há", () => {
  assert.deepEqual(parseHermesApagar({ code: 0, stdout: "apagadas=3\nesvaziadas=1\nok\n", stderr: "" }), { apagadas: 3, esvaziadas: 1 });
  assert.throws(() => parseHermesApagar({ code: 0, stdout: "apagadas=3\n", stderr: "" }), /o Hermes não apagou o histórico: sem resposta/);
  assert.throws(() => parseHermesApagar({ code: 1, stdout: "ok\n", stderr: "Traceback\nsqlite3.OperationalError: database is locked\n" }), /database is locked/);
});
