#!/usr/bin/env node
'use strict';
/**
 * Provisionador (root): atende os pedidos de acesso à máquina compartilhada, sem ninguém aprovar à mão. A cada minuto
 * (timer do systemd) lê as tarefas na conta-api (`GET /provisionador/pendentes`), age e devolve o resultado
 * (`POST /provisionador/acessos/<id>`). Quem tem direito é a conta-api que decide (staging: só super admin; produção:
 * quem pagou); aqui só chega tarefa de quem tem.
 *
 * - criar: uma box por conta (`box-c<N>`, usuário comum, sem sudo), as chaves do cliente no authorized_keys, os tetos
 *   de RAM e CPU, o "sempre ligado" e o Claude Code Global (a conta do administrador). Máquina cheia: `sem-vaga`.
 * - chaves: regrava as linhas do cliente (a chave trocada sai, a nova entra).
 * - suspender: a conta expira (`usermod --expiredate 1`), as sessões caem e o Claude Code Global é desligado. Tirar a
 *   linha da chave não bastaria: o authorized_keys é do cliente. Nada é apagado.
 * - reativar: desfaz a suspensão.
 *
 * Os tetos, o linger e o Claude Code Global são as mesmas receitas do meu-bot-admin (usuarios-core, claude-global-core),
 * gravadas em receitas.json pelo instalador com um nome de modelo no lugar do usuário. Nada que vem da rede entra em
 * comando sem passar pelas réguas abaixo (nome, conta, device, chave).
 *
 * Arquivos: /etc/meu-bot/provisionador/config.json (0600: api, token, maquina, endereco, porta, vagas),
 * /var/lib/meu-bot-provisionador/boxes.json (qual box e qual porta do backend é de qual acesso).
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ETC = '/etc/meu-bot/provisionador';
const VAR = '/var/lib/meu-bot-provisionador';
const SENTINELA = 'box-zzmodelozz';
const NOME_RE = /^box-c[1-9][0-9]{0,5}$/;
const CONTA_RE = /^[0-9a-f]{8}$/;
const DEVICE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UUID_RE = DEVICE_RE;
const CHAVE_RE = /^ssh-ed25519 [A-Za-z0-9+/]{68}$/;
const PORTAS = { de: 19100, ate: 19999 };
const MARCA = 'meu-bot-cliente:';
const OPCOES = 'no-agent-forwarding,no-X11-forwarding';
const RECEITAS = ['recursos', 'linger', 'cgLigar', 'cgDesligar'];

/** A configuração lida do disco; null se faltar algo (o serviço não age pela metade). */
function lerConfig(raw) {
  const c = raw !== null && typeof raw === 'object' ? raw : {};
  const api = typeof c.api === 'string' && /^https:\/\/[a-z0-9.-]+$/.test(c.api) ? c.api : null;
  const token = typeof c.token === 'string' && /^[\x21-\x7e]{24,200}$/.test(c.token) ? c.token : null;
  const maquina = typeof c.maquina === 'string' && /^[a-z0-9-]{1,60}$/.test(c.maquina) ? c.maquina : null;
  const endereco = typeof c.endereco === 'string' && /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(c.endereco) ? c.endereco : null;
  const porta = Number.isInteger(c.porta) && c.porta >= 1 && c.porta <= 65535 ? c.porta : null;
  const vagas = Number.isInteger(c.vagas) && c.vagas >= 0 && c.vagas <= 500 ? c.vagas : null;
  if (api === null || token === null || maquina === null || endereco === null || porta === null || vagas === null) return null;
  return { api, token, maquina, endereco, porta, vagas };
}
/** As receitas gravadas pelo instalador: todas presentes e com o nome de modelo, ou null. */
function lerReceitas(raw) {
  const r = raw !== null && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const k of RECEITAS) { if (typeof r[k] !== 'string' || !r[k].includes(SENTINELA)) return null; out[k] = r[k]; }
  return out;
}
/** A receita com o nome da box no lugar do nome de modelo. O nome já passou pela régua: não tem aspas nem espaço. */
function aplicar(receita, nome) {
  if (!NOME_RE.test(nome)) throw new Error('nome de box fora do formato');
  return receita.split(SENTINELA).join(nome);
}
/** O registro local (boxes.json): { <acesso>: { usuario, portaBackend, conta } }. Entrada fora do formato cai fora. */
function lerRegistro(raw) {
  const out = {};
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (!UUID_RE.test(id) || v === null || typeof v !== 'object') continue;
    if (!NOME_RE.test(v.usuario) || !Number.isInteger(v.portaBackend) || !CONTA_RE.test(v.conta)) continue;
    out[id] = { usuario: v.usuario, portaBackend: v.portaBackend, conta: v.conta };
  }
  return out;
}
/** O próximo nome livre (`box-c<N>`): nem no registro, nem entre os usuários que a máquina já tem. */
function proximoNome(registro, existentes) {
  const usados = new Set([...Object.values(registro).map((b) => b.usuario), ...existentes]);
  for (let n = 1; n <= 999999; n++) if (!usados.has(`box-c${n}`)) return `box-c${n}`;
  return null;
}
/** A próxima porta do backend: fora do registro e fora das que já escutam na máquina. */
function proximaPorta(registro, ocupadas) {
  const usadas = new Set([...Object.values(registro).map((b) => b.portaBackend), ...ocupadas]);
  for (let p = PORTAS.de; p <= PORTAS.ate; p++) if (!usadas.has(p)) return p;
  return null;
}
/** As chaves da tarefa que passam pela régua; null se alguma não passa (a tarefa inteira é recusada). */
function chavesDaTarefa(t) {
  if (!Array.isArray(t.chaves) || t.chaves.length > 5) return null;
  const out = [];
  for (const c of t.chaves) {
    if (c === null || typeof c !== 'object' || !DEVICE_RE.test(c.device) || !CHAVE_RE.test(c.chave)) return null;
    out.push({ device: c.device, chave: c.chave });
  }
  return out;
}
/** A linha do cliente no authorized_keys: sem agente nem X11, com a marca da conta e do device. */
const linhaDoCliente = (conta, c) => `${OPCOES} ${c.chave} ${MARCA}${conta}:${c.device}`;

/**
 * Cria a box (se `criar`) e regrava as linhas do cliente: as marcadas saem todas e entram as de agora. As linhas que o
 * cliente pôs por conta própria ficam. Quem grava dentro do home é o usuário, nunca o root (um link plantado ali não
 * leva o root a outro arquivo). Saída `BOX=criada|ok` ou `ERRO=<motivo>`.
 */
function boxSh(nome, conta, chaves, criar) {
  if (!NOME_RE.test(nome) || !CONTA_RE.test(conta)) throw new Error('box fora do formato');
  const linhas = chaves.map((c) => linhaDoCliente(conta, c)).join('\n');
  const b64 = Buffer.from(linhas === '' ? '' : `${linhas}\n`, 'utf8').toString('base64');
  return `set -e
[ "$(id -u)" = 0 ] || { echo "ERRO=o provisionador não roda como root"; exit 0; }
N='${nome}'
if id "$N" >/dev/null 2>&1; then
  if [ "$(id -u "$N")" -lt 1000 ] || id -nG "$N" | tr ' ' '\\n' | grep -qxE 'sudo|wheel|admin'; then echo "ERRO=o usuário $N é do sistema ou tem sudo"; exit 0; fi
  ACAO=ok
else
  ${criar ? 'useradd -m -s /bin/bash "$N"; ACAO=criada' : 'echo "ERRO=não existe o usuário $N"; exit 0'}
fi
H=$(getent passwd "$N" | cut -d: -f6); [ -n "$H" ] && [ -d "$H" ] || { echo "ERRO=não achei a pasta de $N"; exit 0; }
# O runuser sem -l mantém o HOME do root: a pasta vai como argumento.
printf '%s' '${b64}' | base64 -d | runuser -u "$N" -- sh -c '
umask 077; mkdir -p "$1/.ssh"; A="$1/.ssh/authorized_keys"; touch "$A"
{ grep -v " ${MARCA}" "$A" || true; cat; } > "$A.novo" && mv -f "$A.novo" "$A"; chmod 600 "$A"' sh "$H"
echo "BOX=$ACAO"`;
}
/** A box é desta conta? (o authorized_keys dela tem uma linha com a marca da conta). Saída `DONO=1|0`. */
function donoSh(nome, conta) {
  if (!NOME_RE.test(nome) || !CONTA_RE.test(conta)) throw new Error('box fora do formato');
  return `H=$(getent passwd '${nome}' | cut -d: -f6); [ -n "$H" ] && grep -q ' ${MARCA}${conta}:' "$H/.ssh/authorized_keys" 2>/dev/null && echo DONO=1 || echo DONO=0`;
}
/** Suspende: a conta expira (o sshd recusa mesmo com a chave certa) e as sessões abertas caem. Saída `SUSPENSO=ok`. */
function suspenderSh(nome) {
  if (!NOME_RE.test(nome)) throw new Error('box fora do formato');
  return `id '${nome}' >/dev/null 2>&1 || { echo "SUSPENSO=ok"; exit 0; }
usermod --expiredate 1 '${nome}' || { echo "ERRO=não consegui expirar ${nome}"; exit 0; }
loginctl terminate-user '${nome}' >/dev/null 2>&1 || true
pkill -KILL -u '${nome}' >/dev/null 2>&1 || true
echo "SUSPENSO=ok"`;
}
/** Reativa: a conta deixa de estar expirada. Saída `REATIVADO=ok`. */
function reativarSh(nome) {
  if (!NOME_RE.test(nome)) throw new Error('box fora do formato');
  return `id '${nome}' >/dev/null 2>&1 || { echo "ERRO=não existe o usuário ${nome}"; exit 0; }
usermod --expiredate '' '${nome}' && echo "REATIVADO=ok" || echo "ERRO=não consegui reativar ${nome}"`;
}
/** Os usuários `box-*` que a máquina já tem e as portas TCP que já escutam. */
const ESTADO_SH = `getent passwd | cut -d: -f1 | grep '^box-' | sed 's/^/U=/' || true
ss -ltnH 2>/dev/null | awk '{print $4}' | sed 's/.*://' | grep -E '^[0-9]+$' | sort -un | sed 's/^/P=/' || true
echo FIM=1`;
function lerEstado(out) {
  const usuarios = [], portas = [];
  for (const l of String(out).split('\n')) {
    const u = /^U=(\S+)$/.exec(l), p = /^P=(\d+)$/.exec(l);
    if (u !== null) usuarios.push(u[1]); else if (p !== null) portas.push(Number(p[1]));
  }
  return { ok: /^FIM=1$/m.test(String(out)), usuarios, portas };
}
/** A chave pública do host (tipo e corpo, sem o comentário), para o app fixar no known_hosts dele. */
function chaveDoHost(texto) {
  const m = /^(ssh-ed25519 [A-Za-z0-9+/]{68})(?:\s|$)/.exec(String(texto).trim());
  return m === null ? null : m[1];
}
const erroDe = (out) => { const m = /^ERRO=(.*)$/m.exec(String(out)); return m === null ? null : m[1].slice(0, 180); };

/**
 * Atende uma tarefa e devolve o resultado para a conta-api. `m` é a máquina: `sh(script)` (roda como root, devolve a
 * saída), `registro` (objeto vivo), `gravar()` (persiste o registro), `config`, `receitas`, `chaveHost`.
 */
async function atender(t, m) {
  const falha = (motivo) => ({ resultado: 'erro', motivo: String(motivo).slice(0, 180) });
  if (t === null || typeof t !== 'object' || !UUID_RE.test(t.id) || !CONTA_RE.test(t.conta)) return falha('tarefa fora do formato');
  const chaves = chavesDaTarefa(t);
  if (chaves === null) return falha('chave fora do formato');
  const roda = async (script, marca) => {
    const out = await m.sh(script);
    const e = erroDe(out);
    if (e !== null) throw new Error(e);
    if (!marca.test(out)) throw new Error('o comando não respondeu como esperado');
  };
  const pronto = (b) => ({ resultado: 'pronto', usuario: b.usuario, endereco: m.config.endereco, porta: m.config.porta, portaBackend: b.portaBackend, chaveHost: m.chaveHost, chaves });
  try {
    let box = m.registro[t.id] ?? null;
    if (box !== null && box.conta !== t.conta) return falha('o registro local diz que esta box é de outra conta');
    // Registro perdido (disco novo): a box que a conta-api conhece é adotada só se o authorized_keys dela tiver a marca da conta.
    if (box === null && typeof t.usuario === 'string' && NOME_RE.test(t.usuario) && !Object.values(m.registro).some((b) => b.usuario === t.usuario)) {
      if (/^DONO=1$/m.test(await m.sh(donoSh(t.usuario, t.conta)))) {
        const est = lerEstado(await m.sh(ESTADO_SH)), porta = est.ok ? proximaPorta(m.registro, est.portas) : null;
        if (porta === null) return falha('não consegui escolher a porta do backend');
        box = m.registro[t.id] = { usuario: t.usuario, portaBackend: porta, conta: t.conta };
        await m.gravar();
      }
    }
    if (t.acao === 'suspender') {
      if (box !== null) { await roda(suspenderSh(box.usuario), /^SUSPENSO=ok$/m); await m.sh(aplicar(m.receitas.cgDesligar, box.usuario)); return { resultado: 'suspenso' }; }
      // Sem registro e sem a marca da conta: se o usuário existe, ninguém aqui prova de quem ele é. Fica para o admin ver.
      if (typeof t.usuario === 'string' && NOME_RE.test(t.usuario) && /^EXISTE=1$/m.test(await m.sh(`id '${t.usuario}' >/dev/null 2>&1 && echo EXISTE=1 || echo EXISTE=0`))) return falha(`o usuário ${t.usuario} existe, mas não está no registro desta máquina`);
      return { resultado: 'suspenso' };
    }
    if (t.acao === 'chaves') {
      if (box === null) return falha('não há box desta conta nesta máquina');
      await roda(boxSh(box.usuario, t.conta, chaves, false), /^BOX=ok$/m);
      return { resultado: 'chaves', chaves };
    }
    if (t.acao !== 'criar' && t.acao !== 'reativar') return falha('ação desconhecida');
    if (m.chaveHost === null) return falha('não li a chave ed25519 do host');
    if (box === null) {
      if (t.acao === 'reativar') return falha('não há box desta conta nesta máquina');
      if (Object.keys(m.registro).length >= m.config.vagas) return { resultado: 'sem-vaga' };
      const est = lerEstado(await m.sh(ESTADO_SH));
      if (!est.ok) return falha('não consegui ler os usuários da máquina');
      const usuario = proximoNome(m.registro, est.usuarios), portaBackend = proximaPorta(m.registro, est.portas);
      if (usuario === null || portaBackend === null) return { resultado: 'sem-vaga' };
      // O registro vem antes do useradd: se o serviço cair no meio, a próxima volta retoma a mesma box.
      box = m.registro[t.id] = { usuario, portaBackend, conta: t.conta };
      await m.gravar();
    }
    if (t.acao === 'reativar') await roda(reativarSh(box.usuario), /^REATIVADO=ok$/m);
    await roda(boxSh(box.usuario, t.conta, chaves, t.acao === 'criar'), /^BOX=(criada|ok)$/m);
    await roda(aplicar(m.receitas.recursos, box.usuario), /^RECURSOS=ok$/m);
    await roda(aplicar(m.receitas.linger, box.usuario), /^LINGER=ok$/m);
    await roda(aplicar(m.receitas.cgLigar, box.usuario), /^GLOBAL=ok$/m);
    return pronto(box);
  } catch (e) {
    return falha(e instanceof Error ? e.message : 'falhou');
  }
}

// ---- A máquina de verdade (só quando roda como programa).
const lerJson = (arquivo) => { try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch { return null; } };
const sh = (script) => new Promise((resolve) => {
  execFile('bash', ['-c', script], { timeout: 120_000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
    resolve(err !== null && !/^(ERRO|[A-Z]+)=/m.test(String(stdout)) ? `ERRO=${String(stderr).trim().split('\n').pop() || err.message}` : String(stdout));
  });
});
async function principal() {
  if (typeof process.getuid === 'function' && process.getuid() !== 0) { console.error('o provisionador roda como root'); process.exit(1); }
  const config = lerConfig(lerJson(path.join(ETC, 'config.json')));
  const receitas = lerReceitas(lerJson(path.join(__dirname, 'receitas.json')));
  if (config === null || receitas === null) { console.error('configuração ou receitas incompletas; reinstale pelo meu-bot-admin'); process.exit(1); }
  const arquivo = path.join(VAR, 'boxes.json');
  const registro = lerRegistro(lerJson(arquivo));
  const gravar = async () => { fs.mkdirSync(VAR, { recursive: true, mode: 0o700 }); fs.writeFileSync(`${arquivo}.tmp`, JSON.stringify(registro, null, 1), { mode: 0o600 }); fs.renameSync(`${arquivo}.tmp`, arquivo); };
  let chaveHost = null;
  try { chaveHost = chaveDoHost(fs.readFileSync('/etc/ssh/ssh_host_ed25519_key.pub', 'utf8')); } catch { chaveHost = null; }
  const cab = { authorization: `Bearer ${config.token}`, 'content-type': 'application/json' };
  const r = await fetch(`${config.api}/provisionador/pendentes?maquina=${encodeURIComponent(config.maquina)}`, { headers: cab, signal: AbortSignal.timeout(20_000) });
  if (r.status !== 200) { console.error(`a conta-api respondeu ${r.status} às pendentes`); process.exit(1); }
  const corpo = await r.json();
  const tarefas = Array.isArray(corpo?.tarefas) ? corpo.tarefas : [];
  for (const t of tarefas) {
    const res = await atender(t, { sh, registro, gravar, config, receitas, chaveHost });
    if (t === null || typeof t !== 'object' || !UUID_RE.test(t.id)) continue;
    const p = await fetch(`${config.api}/provisionador/acessos/${t.id}`, { method: 'POST', headers: cab, body: JSON.stringify(res), signal: AbortSignal.timeout(20_000) });
    // Sem e-mail nem chave no log: o id do acesso, a ação e o que saiu.
    console.log(`${t.id} ${String(t.acao)} → ${res.resultado}${res.resultado === 'erro' ? ` (${res.motivo})` : ''} · api ${p.status}`);
  }
}
if (require.main === module) principal().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });

module.exports = { SENTINELA, RECEITAS, PORTAS, NOME_RE, lerConfig, lerReceitas, aplicar, lerRegistro, proximoNome, proximaPorta, chavesDaTarefa, linhaDoCliente, boxSh, donoSh, suspenderSh, reativarSh, ESTADO_SH, lerEstado, chaveDoHost, atender };
