#!/usr/bin/env node
'use strict';
/**
 * Provisionador (root): atende os pedidos de acesso à máquina compartilhada, sem ninguém aprovar à mão. A cada minuto
 * (timer do systemd) lê as tarefas na conta-api (`GET /provisionador/pendentes`), age e devolve o resultado
 * (`POST /provisionador/acessos/<id>`). Quem tem direito é a conta-api que decide (o super admin e quem tem o add-on,
 * pago ou de cortesia, igual no staging e na produção); aqui só chega tarefa de quem tem.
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
 * Uso das contas do Claude: a cada 10 minutos, manda à conta-api (`POST /provisionador/uso`) os totais dos dias que
 * mudaram no uso-diario.json do Claude Code Global (quanto cada usuário da máquina gastou das contas do root). Só
 * quantidades (tokens, pedidos, vezes no limite) por usuário, dia, conta e modelo: nenhum conteúdo, nenhuma chave e
 * nenhum e-mail. É por aí que o super admin vê quem pesa mais no limite.
 *
 * Conta própria no rodízio: a cada 5 minutos, lê na conta-api (`GET /provisionador/regras`) quem precisa ter uma conta
 * do Claude própria no rodízio (quem pagou precisa; quem está em cortesia, não) e grava em
 * /etc/meu-bot/claude-global/exigencia.json, que o Claude Code Global relê sozinho. Só entram as boxes desta máquina.
 * Sem resposta, fica a regra anterior.
 *
 * Claude Code Global de cada box: a cada volta, confere que toda box ativa tem a chave do global nos dois lados (a do
 * root e a da pasta dela) e religa só a que não tem. Um participante em dia nunca fica sem o rodízio; por isso, numa
 * box daqui, desligar o global à mão não dura: quem deve sair sai pela suspensão.
 *
 * Arquivos: /etc/meu-bot/provisionador/config.json (0600: api, token, maquina, endereco, porta, vagas),
 * /var/lib/meu-bot-provisionador/boxes.json (qual box e qual porta do backend é de qual acesso) e
 * /var/lib/meu-bot-provisionador/uso-enviado.json (quando foi o último envio de uso e o carimbo de cada dia mandado).
 *
 * Duas instâncias na mesma máquina (15 dez 2026): a de produção (a de sempre) e, ao lado, a de staging
 * (`MEU_BOT_PROVISIONADOR_INSTANCIA=staging`, com /etc/meu-bot/provisionador-staging e
 * /var/lib/meu-bot-provisionador-staging), que atende a conta de staging para a compra de teste chegar a uma box de
 * verdade. As duas rodam uma de cada vez (o `flock` do serviço), nenhuma escolhe nome nem porta que a outra registrou,
 * cada uma regrava no exigencia.json só as boxes dela, e a de staging não manda uso (o uso da máquina é da produção).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

/** As instâncias que podem rodar na mesma máquina e as pastas de cada uma. */
const INSTANCIAS = ['producao', 'staging'];
const instanciaDe = (x) => (x === 'staging' ? 'staging' : 'producao');
const pastasDe = (instancia) => {
  const sufixo = instanciaDe(instancia) === 'staging' ? '-staging' : '';
  return { etc: `/etc/meu-bot/provisionador${sufixo}`, var: `/var/lib/meu-bot-provisionador${sufixo}` };
};
const INSTANCIA = instanciaDe(process.env.MEU_BOT_PROVISIONADOR_INSTANCIA);
const ETC = pastasDe(INSTANCIA).etc;
const VAR = pastasDe(INSTANCIA).var;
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
/** Uso das contas do Claude: de onde lê, de quanto em quanto tempo manda, quantos dias olha e quanto cabe num envio. */
const CG_ETC = '/etc/meu-bot/claude-global';
const CG_DIR = '/opt/meu-bot-claude-global';
const USO_CADA_MS = 10 * 60_000;
const USO_DIAS = 35;
const USO_LINHAS_POR_ENVIO = 300;
const USO_LINHAS_MAX = 600;
const USUARIO_RE = /^[a-z_][a-z0-9_-]{0,31}$/;
const REGRAS_CADA_MS = 5 * 60_000;
const DATA_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONTA_CLAUDE_RE = /^(?:padrao|sem-conta|c-[a-f0-9]{8})$/;
const MODELO_RE = /^[a-z0-9._[\]-]{1,64}$/;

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
/**
 * O que as outras instâncias desta máquina já registraram (nomes e portas), para esta não escolher o mesmo: uma box
 * registrada pela outra pode ainda não ter usuário criado nem backend escutando.
 */
function ocupadosPorOutras(registros) {
  const usuarios = [], portas = [];
  for (const r of registros) for (const b of Object.values(lerRegistro(r))) { usuarios.push(b.usuario); portas.push(b.portaBackend); }
  return { usuarios, portas };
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
  // O que a outra instância desta máquina já registrou não é escolhido nem adotado aqui.
  const outras = m.outras ?? { usuarios: [], portas: [] };
  try {
    let box = m.registro[t.id] ?? null;
    if (box !== null && box.conta !== t.conta) return falha('o registro local diz que esta box é de outra conta');
    // Registro perdido (disco novo): a box que a conta-api conhece é adotada só se o authorized_keys dela tiver a marca da conta.
    if (box === null && typeof t.usuario === 'string' && NOME_RE.test(t.usuario) && !Object.values(m.registro).some((b) => b.usuario === t.usuario) && !outras.usuarios.includes(t.usuario)) {
      if (/^DONO=1$/m.test(await m.sh(donoSh(t.usuario, t.conta)))) {
        const est = lerEstado(await m.sh(ESTADO_SH)), porta = est.ok ? proximaPorta(m.registro, [...est.portas, ...outras.portas]) : null;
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
      const usuario = proximoNome(m.registro, [...est.usuarios, ...outras.usuarios]), portaBackend = proximaPorta(m.registro, [...est.portas, ...outras.portas]);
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

// ---- Uso das contas do Claude (o que o Claude Code Global mediu) rumo à conta-api.
const FMT_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
/** O dia (AAAA-MM-DD) de um instante no fuso de São Paulo: o mesmo corte de dia do claude-global-uso.js. */
const diaDe = (ms) => FMT_DIA.format(new Date(ms));
const diaMenos = (dia, n) => { const [a, m, d] = dia.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d - n)).toISOString().slice(0, 10); };
const contador = (v) => (Number.isInteger(v) && v >= 0 && v <= 1e14 ? v : 0);
const objeto = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null);

/**
 * Um dia do uso-diario.json na forma do envio: `linhas` (usuário, conta do root, modelo e os contadores) e `usuarios`
 * (vezes no limite, conversas sem leitura, última atividade). O que não passa na régua da conta-api fica de fora aqui
 * mesmo, para um nome estranho não derrubar o envio do dia inteiro.
 */
function diaDoUso(dia, doDia) {
  const linhas = [], usuarios = [];
  for (const [usuario, u] of Object.entries(objeto(doDia) || {})) {
    if (!USUARIO_RE.test(usuario) || objeto(u) === null) continue;
    usuarios.push({ dia, usuario, limites: contador(u.limites), semLeitura: contador(u.semLeitura), ultima: Number.isInteger(u.ultima) && u.ultima > 0 ? u.ultima : null });
    for (const [conta, modelos] of Object.entries(objeto(u.contas) || {})) {
      if (!CONTA_CLAUDE_RE.test(conta)) continue;
      for (const [modelo, b] of Object.entries(objeto(modelos) || {})) {
        if (!MODELO_RE.test(modelo) || objeto(b) === null) continue;
        linhas.push({ dia, usuario, conta, modelo, pedidos: contador(b.pedidos), entrada: contador(b.entrada), cacheEscrita: contador(b.cacheEscrita), cacheLeitura: contador(b.cacheLeitura), saida: contador(b.saida), peso: contador(b.peso) });
      }
    }
  }
  // Um dia que não cabe num envio (nunca visto): ficam as linhas mais pesadas.
  if (linhas.length > USO_LINHAS_MAX) { linhas.sort((a, b) => b.peso - a.peso); linhas.length = USO_LINHAS_MAX; }
  if (usuarios.length > USO_LINHAS_MAX) usuarios.length = USO_LINHAS_MAX;
  return { dia, linhas, usuarios };
}
/** O estado dos envios lido do disco: `em` (quando foi a última tentativa) e o carimbo de cada dia já mandado. */
function lerEnviado(raw) {
  const r = objeto(raw) || {};
  const dias = {};
  for (const [dia, c] of Object.entries(objeto(r.dias) || {})) if (DIA_RE.test(dia) && typeof c === 'string' && /^[0-9a-f]{16}$/.test(c)) dias[dia] = c;
  return { em: Number.isFinite(r.em) && r.em > 0 ? r.em : 0, dias };
}
/**
 * O que mandar agora: os dias dos últimos 35 cujo conteúdo mudou desde o último envio que deu certo, do mais antigo
 * para o mais novo, em pacotes de até 300 linhas (um dia nunca é partido: o envio de um dia substitui o dia inteiro).
 * Devolve os pacotes e o carimbo de cada dia, para gravar quando o envio der certo.
 */
function usoAEnviar(doc, enviado, hoje) {
  const desde = diaMenos(hoje, USO_DIAS - 1);
  const dias = objeto(objeto(doc) && doc.dias) || {};
  const pacotes = [], carimbos = {};
  let atual = null;
  for (const dia of Object.keys(dias).filter((d) => DIA_RE.test(d) && d >= desde && d <= hoje).sort()) {
    const d = diaDoUso(dia, dias[dia]);
    if (d.usuarios.length === 0) continue;
    const carimbo = crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex').slice(0, 16);
    if (enviado.dias[dia] === carimbo) continue;
    carimbos[dia] = carimbo;
    if (atual === null || atual.linhas.length + d.linhas.length > USO_LINHAS_POR_ENVIO || atual.usuarios.length + d.usuarios.length > USO_LINHAS_POR_ENVIO) { atual = { dias: [], linhas: [], usuarios: [] }; pacotes.push(atual); }
    atual.dias.push(dia); atual.linhas.push(...d.linhas); atual.usuarios.push(...d.usuarios);
  }
  return { pacotes, carimbos };
}
/**
 * O teto de contas num envio: o mesmo do rodízio do root (`maxContas: 40`, em claude-global.js), então a lista nunca
 * passa dele. O corte existe só para um registro fora da régua não fazer a conta-api recusar o envio inteiro.
 */
const USO_CONTAS_POR_ENVIO = 40;
/** Um e-mail que cabe numa linha da tela; o que não tem essa forma não sai da máquina. */
const EMAIL_DA_CONTA_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,120}$/;
/**
 * As contas do root como o rodízio as vê agora: id, rótulo, os percentuais, o número fixo ("Conta 4", o mesmo que o
 * app mostra), se está ligada no rodízio e o e-mail da conta. O e-mail vai porque a tela que o mostra é só do super
 * admin, que administra o rodízio (decisão do dono em 16 dez 2026; antes não saía da máquina). O rótulo segue sem
 * e-mail: é texto livre. null se não deu para ler.
 */
function contasDoRoot(listar) {
  try {
    const l = listar();
    const out = [];
    for (const c of Array.isArray(l && l.contas) ? l.contas : []) {
      if (objeto(c) === null || !CONTA_CLAUDE_RE.test(String(c.id))) continue;
      const uso = objeto(c.uso) || {};
      const pct = (j) => (objeto(j) !== null && Number.isFinite(j.pct) ? Math.round(j.pct) : null);
      const rotulo = typeof c.rotulo === 'string' && !c.rotulo.includes('@') ? c.rotulo.slice(0, 60) : null;
      const numero = Number.isInteger(c.numero) && c.numero >= 1 && c.numero <= 999 ? c.numero : null;
      const email = typeof c.email === 'string' && EMAIL_DA_CONTA_RE.test(c.email) ? c.email : null;
      out.push({ id: c.id, rotulo, sessaoPct: pct(uso.sessao), semanalPct: pct(uso.semanal), estado: typeof uso.estado === 'string' ? uso.estado : null, numero, email, ativa: c.ativa !== false });
      if (out.length >= USO_CONTAS_POR_ENVIO) break;
    }
    return out;
  } catch { return null; }
}
/**
 * Manda o uso que mudou, se já passaram 10 minutos da última tentativa. `m`: `lerUso()` (o uso-diario.json ou null),
 * `enviado` (objeto vivo), `gravarEnviado()`, `postar(corpo)` (devolve o status HTTP), `contas()` e `agoraMs`.
 * Devolve uma frase para o log, ou null quando não era hora ou não havia o que mandar.
 */
async function enviarUso(m) {
  if (m.agoraMs - m.enviado.em < USO_CADA_MS) return null;
  const doc = m.lerUso();
  if (doc === null) return null; // o Claude Code Global desta máquina ainda não mede (ou não está instalado)
  const hoje = diaDe(m.agoraMs);
  const { pacotes, carimbos } = usoAEnviar(doc, m.enviado, hoje);
  m.enviado.em = m.agoraMs;
  // Os carimbos de dias que saíram da janela não servem mais.
  const desde = diaMenos(hoje, USO_DIAS - 1);
  for (const dia of Object.keys(m.enviado.dias)) if (dia < desde) delete m.enviado.dias[dia];
  if (pacotes.length === 0) { await m.gravarEnviado(); return null; }
  const contas = m.contas();
  let mandados = 0, linhas = 0, status = 200;
  for (const p of pacotes) {
    // As contas do root vão só no primeiro pacote: é um retrato de agora, não de cada dia.
    status = await m.postar({ maquina: m.maquina, dias: p.dias, linhas: p.linhas, usuarios: p.usuarios, contas: mandados === 0 ? contas : null });
    if (status !== 200) break;
    for (const dia of p.dias) m.enviado.dias[dia] = carimbos[dia];
    mandados += p.dias.length; linhas += p.linhas.length;
  }
  await m.gravarEnviado();
  return `uso → ${mandados} dia(s), ${linhas} linha(s)${status === 200 ? '' : ` · a conta-api respondeu ${status}; o resto fica para a próxima`}`;
}

// ---- Quem precisa ter uma conta do Claude própria no rodízio (o que a conta-api diz) rumo ao Claude Code Global.
/**
 * As regras que a conta-api mandou, só para as boxes desta máquina (as do registro): { <box>: { exige, cortesiaAte } }.
 * null quando a resposta não tem a forma esperada. Box sem regra fica de fora, e o Claude Code Global não a exige.
 * A box do super admin vem com `tiraContas: true` (ele tira contas do rodízio pelo app); só `true` passa, e nas outras
 * o campo nem é gravado. `modeloAvancado` (a conta tem o adicional do modelo mais avançado?) só passa quando a
 * conta-api o manda como `true` ou `false`: sem o campo, o Claude Code Global não barra modelo nenhum.
 */
function lerRegras(corpo, registro) {
  const us = corpo !== null && typeof corpo === 'object' && corpo.usuarios !== null && typeof corpo.usuarios === 'object' && !Array.isArray(corpo.usuarios) ? corpo.usuarios : null;
  if (us === null) return null;
  const out = {};
  for (const nome of [...new Set(Object.values(registro).map((b) => b.usuario))].sort()) {
    const v = Object.hasOwn(us, nome) ? us[nome] : null;
    if (v === null || typeof v !== 'object') continue;
    out[nome] = { exige: v.exige === true, cortesiaAte: typeof v.cortesiaAte === 'string' && DATA_ISO_RE.test(v.cortesiaAte) ? v.cortesiaAte : null, ...(v.tiraContas === true ? { tiraContas: true } : {}), ...(typeof v.modeloAvancado === 'boolean' ? { modeloAvancado: v.modeloAvancado } : {}) };
  }
  return out;
}
/**
 * Atualiza o exigencia.json do Claude Code Global, se já passaram 5 minutos da última leitura. `m`: `agoraMs`,
 * `instancia`, `outras` (o que a outra instância registrou, de `ocupadosPorOutras`), `registro`, `atual` (o arquivo como está, ou null), `temGlobal` (o Claude Code Global está instalado), `buscar()`
 * (devolve {status, corpo}) e `gravar(doc)`. Sem resposta boa (a conta-api caiu, recusou ou respondeu torto), vale a
 * regra anterior: só a hora da tentativa é regravada, para a próxima ser daqui a 5 minutos e não a cada volta. Devolve
 * uma frase para o log, ou null quando não era hora ou nada mudou.
 */
async function atualizarRegras(m) {
  if (!m.temGlobal) return null;
  const instancia = instanciaDe(m.instancia);
  const antes = m.atual !== null && typeof m.atual === 'object' ? m.atual : {};
  const ems = objeto(antes.ems) || {};
  // A hora da última leitura é por instância (`ems`); a de produção, num arquivo de antes das duas, ainda está em `em`.
  // Só nesse arquivo (sem `ems`): depois que uma instância grava, o `em` é a hora da última gravação de qualquer uma, e
  // a produção que o lesse como dela ficaria sempre a menos de 5 minutos da leitura do staging, sem nunca perguntar.
  const ultima = Number.isFinite(ems[instancia]) ? ems[instancia] : instancia === 'producao' && objeto(antes.ems) === null ? antes.em : NaN;
  const em = Number.isFinite(ultima) && ultima <= m.agoraMs ? ultima : 0;
  if (m.agoraMs - em < REGRAS_CADA_MS) return null;
  let r;
  try { r = await m.buscar(); } catch (e) { r = { status: 0, corpo: null, erro: e instanceof Error ? e.message : String(e) }; }
  const minhas = r.status === 200 ? lerRegras(r.corpo, m.registro) : null;
  const anteriores = objeto(antes.usuarios) || {};
  // Ficam só as entradas das boxes que a outra instância registrou (`outras`); o resto é desta, e é regravado. Com uma
  // instância só, o arquivo inteiro é desta, como sempre foi.
  const deOutras = new Set((m.outras && m.outras.usuarios) || []);
  const dasOutras = {}, minhasAntes = {};
  for (const [nome, v] of Object.entries(anteriores)) (deOutras.has(nome) ? dasOutras : minhasAntes)[nome] = v;
  const doc = (usuarios) => ({ em: m.agoraMs, ems: { ...Object.fromEntries(Object.entries(ems).filter(([k, v]) => INSTANCIAS.includes(k) && Number.isFinite(v))), [instancia]: m.agoraMs }, usuarios });
  if (minhas === null) {
    await m.gravar(doc(anteriores));
    return `regras: ${r.status === 0 ? `a conta-api não respondeu (${String(r.erro).slice(0, 80)})` : `a conta-api respondeu ${r.status}${r.status === 200 ? ' fora do formato' : ''}`}; fica a regra anterior`;
  }
  const mudou = JSON.stringify(minhas) !== JSON.stringify(minhasAntes);
  await m.gravar(doc({ ...dasOutras, ...minhas }));
  const exigidos = Object.values(minhas).filter((u) => u.exige).length;
  // O adicional do modelo mais avançado só aparece no log quando a conta-api o manda (está à venda neste ambiente).
  const comRegraDoModelo = Object.values(minhas).some((u) => typeof u.modeloAvancado === 'boolean');
  const semModelo = Object.values(minhas).filter((u) => u.modeloAvancado === false).length;
  return mudou ? `regras → ${Object.keys(minhas).length} box(es), ${exigidos} com conta própria exigida${comRegraDoModelo ? `, ${semModelo} sem o modelo mais avançado` : ''}` : null;
}

// ---- O Claude Code Global de cada box: a chave nos dois lados, sempre.
/**
 * Confere, para cada box, se o global está ligado: a chave do root (chaves/<box>) e a mesma chave na pasta da box. Uma
 * linha por box: `CG=<box>:ok|falta|suspensa|sem-usuario`, ou `CG=sem-global` quando a máquina não tem o Claude Code
 * Global. O arquivo da box é lido como ela (um link plantado ali só leva aonde ela já lia). `etc` é para o teste.
 */
function cgConferirSh(nomes, etc = CG_ETC) {
  for (const n of nomes) if (!NOME_RE.test(n)) throw new Error('nome de box fora do formato');
  return `[ -f ${etc}/config.json ] || { echo "CG=sem-global"; exit 0; }
for N in ${nomes.join(' ')}; do
  H=$(getent passwd "$N" | cut -d: -f6)
  if [ -z "$H" ] || [ ! -d "$H" ]; then echo "CG=$N:sem-usuario"; continue; fi
  if [ "$(getent shadow "$N" | cut -d: -f8)" = 1 ]; then echo "CG=$N:suspensa"; continue; fi
  K=$(cat ${etc}/chaves/$N 2>/dev/null)
  case "$K" in ''|*[!A-Za-z0-9]*) echo "CG=$N:falta"; continue;; esac
  if runuser -u "$N" -- grep -qF "\\"$K\\"" "$H/.local/share/meu-bot/claude-global.json" 2>/dev/null; then echo "CG=$N:ok"; else echo "CG=$N:falta"; fi
done`;
}
/** A saída do cgConferirSh: { instalado, boxes: { <box>: estado } }. Linha fora do formato cai fora. */
function lerConferencia(out) {
  const texto = String(out);
  const boxes = {};
  for (const m of texto.matchAll(/^CG=(box-c[1-9][0-9]{0,5}):(ok|falta|suspensa|sem-usuario)$/gm)) boxes[m[1]] = m[2];
  return { instalado: !/^CG=sem-global$/m.test(texto), boxes };
}
/**
 * Religa o Claude Code Global das boxes ativas que ficaram sem ele (a chave do root ou o arquivo da box sumiu, ou os
 * dois não batem). Box suspensa fica como está. `m`: `sh`, `registro`, `receitas`. Devolve uma frase para o log, ou
 * null quando estava tudo certo.
 */
async function conferirGlobal(m) {
  const nomes = [...new Set(Object.values(m.registro).map((b) => b.usuario))].sort();
  if (nomes.length === 0) return null;
  const c = lerConferencia(await m.sh(cgConferirSh(nomes)));
  if (!c.instalado) return null;
  const feitas = [], falhas = [];
  for (const nome of nomes) {
    if (c.boxes[nome] !== 'falta') continue;
    const out = await m.sh(aplicar(m.receitas.cgLigar, nome));
    if (/^GLOBAL=ok$/m.test(out)) feitas.push(nome); else falhas.push(`${nome} (${erroDe(out) ?? 'sem resposta'})`);
  }
  if (feitas.length === 0 && falhas.length === 0) return null;
  return `global religado → ${feitas.length === 0 ? 'nenhuma' : feitas.join(', ')}${falhas.length === 0 ? '' : ` · não consegui: ${falhas.join('; ')}`}`;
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
  const outras = ocupadosPorOutras(INSTANCIAS.filter((i) => i !== INSTANCIA).map((i) => lerJson(path.join(pastasDe(i).var, 'boxes.json'))));
  for (const t of tarefas) {
    const res = await atender(t, { sh, registro, gravar, config, receitas, chaveHost, outras });
    if (t === null || typeof t !== 'object' || !UUID_RE.test(t.id)) continue;
    const p = await fetch(`${config.api}/provisionador/acessos/${t.id}`, { method: 'POST', headers: cab, body: JSON.stringify(res), signal: AbortSignal.timeout(20_000) });
    // Sem e-mail nem chave no log: o id do acesso, a ação e o que saiu.
    console.log(`${t.id} ${String(t.acao)} → ${res.resultado}${res.resultado === 'erro' ? ` (${res.motivo})` : ''} · api ${p.status}`);
  }
  // Depois das tarefas: o uso das contas do Claude. Um erro aqui não desfaz o que as tarefas fizeram, nem as atrasa.
  // Só a instância de produção manda: o uso-diario.json é da máquina inteira, e o staging não recebe o de clientes.
  if (INSTANCIA === 'producao') try {
    const arqEnviado = path.join(VAR, 'uso-enviado.json');
    const enviado = lerEnviado(lerJson(arqEnviado));
    const frase = await enviarUso({
      agoraMs: Date.now(), maquina: config.maquina, enviado,
      lerUso: () => lerJson(path.join(CG_ETC, 'uso-diario.json')),
      gravarEnviado: async () => { fs.mkdirSync(VAR, { recursive: true, mode: 0o700 }); fs.writeFileSync(`${arqEnviado}.tmp`, JSON.stringify(enviado), { mode: 0o600 }); fs.renameSync(`${arqEnviado}.tmp`, arqEnviado); },
      postar: async (corpoUso) => (await fetch(`${config.api}/provisionador/uso`, { method: 'POST', headers: cab, body: JSON.stringify(corpoUso), signal: AbortSignal.timeout(30_000) })).status,
      contas: () => contasDoRoot(() => require(path.join(CG_DIR, 'contas-claude.js')).abrir().listar()),
    });
    if (frase !== null) console.log(frase);
  } catch (e) { console.error(`uso: ${e instanceof Error ? e.message : String(e)}`); }
  // O Claude Code Global de cada box ativa, e quem precisa ter conta própria no rodízio. Cada um com o seu erro.
  try {
    const frase = await conferirGlobal({ sh, registro, receitas });
    if (frase !== null) console.log(frase);
  } catch (e) { console.error(`global: ${e instanceof Error ? e.message : String(e)}`); }
  try {
    const arqRegras = path.join(CG_ETC, 'exigencia.json');
    const frase = await atualizarRegras({
      agoraMs: Date.now(), instancia: INSTANCIA, outras, registro, atual: lerJson(arqRegras), temGlobal: fs.existsSync(path.join(CG_ETC, 'config.json')),
      buscar: async () => { const rr = await fetch(`${config.api}/provisionador/regras?maquina=${encodeURIComponent(config.maquina)}`, { headers: cab, signal: AbortSignal.timeout(20_000) }); return { status: rr.status, corpo: rr.status === 200 ? await rr.json().catch(() => null) : null }; },
      gravar: async (doc) => { fs.writeFileSync(`${arqRegras}.tmp`, JSON.stringify(doc), { mode: 0o600 }); fs.renameSync(`${arqRegras}.tmp`, arqRegras); },
    });
    if (frase !== null) console.log(frase);
  } catch (e) { console.error(`regras: ${e instanceof Error ? e.message : String(e)}`); }
}
if (require.main === module) principal().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });

module.exports = { INSTANCIAS, instanciaDe, pastasDe, ocupadosPorOutras, lerRegras, atualizarRegras, cgConferirSh, lerConferencia, conferirGlobal, REGRAS_CADA_MS, SENTINELA, RECEITAS, PORTAS, NOME_RE, lerConfig, lerReceitas, aplicar, lerRegistro, proximoNome, proximaPorta, chavesDaTarefa, linhaDoCliente, boxSh, donoSh, suspenderSh, reativarSh, ESTADO_SH, lerEstado, chaveDoHost, atender, diaDoUso, lerEnviado, usoAEnviar, contasDoRoot, enviarUso, USO_CADA_MS, USO_DIAS, USO_LINHAS_POR_ENVIO };
