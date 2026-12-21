'use strict';
/**
 * Saúde da máquina (puro, testado): memória, swap, disco, atraso do backend e a própria box (o cgroup da fatia do
 * usuário: memória anônima perto do MemoryHigh, pressão de memória/CPU, teto batido, OOM), lidos a cada 30 s pelo
 * server.js e expostos no /health (`maquina`), que a página Suporte do admin mostra. Avisa o dono (alertas.json:
 * WhatsApp) quando a box dele está no limite em 3 leituras seguidas (OOM: na hora), a memória livre fica abaixo de
 * 10% em 3 leituras seguidas, o disco abaixo de 5% ou o backend trava (atraso > 2 s) em 3 leituras seguidas; no
 * máximo 1 aviso por tipo a cada 6 h. Só avisa: não reinicia nada. Numa VM com várias contas, cada backend avisa o seu dono.
 */
const PADRAO = Object.freeze({ memMinPct: 10, discoMinPct: 5, lagMaxMs: 2000, seguidas: 3, intervaloAvisoMs: 6 * 3600_000, boxPct: 95 });

/** /proc/self/cgroup → "/user.slice/user-<uid>.slice" (a fatia do usuário dono deste backend); null fora dela (root, sistema, fora do Linux). */
function caminhoDaBox(texto) {
  const m = /^0::(\/user\.slice\/user-\d+\.slice)(\/|$)/m.exec(String(texto || ''));
  return m ? m[1] : null;
}

/**
 * Textos dos arquivos do cgroup da fatia → leitura: memória total (com cache) e só a anônima (a que o kernel não solta),
 * MemoryHigh/Max (MB; null = sem teto), swap, eventos (high/max/oom_kill, cumulativos), PSI "some" avg60 de memória e
 * CPU (% do tempo parada esperando) e a cota de CPU. null sem memory.current ou anon (sem cgroup v2).
 */
function lerBox(t) {
  const n = (s) => { const v = Number(String(s == null ? '' : s).trim()); return Number.isFinite(v) && String(s).trim() !== '' ? v : null; };
  const mb = (b) => Math.round(b / 1048576);
  const cur = n(t.current);
  const am = /^anon (\d+)/m.exec(String(t.stat || ''));
  if (cur === null || am === null) return null;
  const teto = n(t.max), alto = n(t.high);
  const ev = {}; for (const m of String(t.events || '').matchAll(/^(\w+) (\d+)/gm)) ev[m[1]] = Number(m[2]);
  const psi = (txt) => { const m = /^some .*avg60=([\d.]+)/m.exec(String(txt || '')); return m ? Number(m[1]) : 0; };
  const cs = {}; for (const m of String(t.cpuStat || '').matchAll(/^(\w+) (\d+)/gm)) cs[m[1]] = Number(m[2]);
  return {
    usoMB: mb(cur), anonMB: mb(Number(am[1])), altoMB: alto === null ? null : mb(alto), tetoMB: teto === null ? null : mb(teto), swapMB: mb(n(t.swapCurrent) || 0),
    eventos: { high: ev.high || 0, max: ev.max || 0, oomKill: ev.oom_kill || 0 }, psiMem60: psi(t.pressure), psiCpu60: psi(t.cpuPressure),
    periodos: cs.nr_periods || 0, estranguladoUsec: cs.throttled_usec || 0,
  };
}

/** /proc/meminfo → {memTotalMB, memLivreMB, swapTotalMB, swapLivreMB}; null quando falta MemTotal/MemAvailable. */
function lerMeminfo(texto) {
  const kb = {};
  for (const linha of String(texto || '').split('\n')) {
    const m = /^(\w+):\s+(\d+)\s*kB/.exec(linha);
    if (m) kb[m[1]] = Number(m[2]);
  }
  if (!(kb.MemTotal > 0) || kb.MemAvailable === undefined) return null;
  const mb = (k) => Math.round((kb[k] || 0) / 1024);
  return { memTotalMB: mb('MemTotal'), memLivreMB: mb('MemAvailable'), swapTotalMB: mb('SwapTotal'), swapLivreMB: mb('SwapFree') };
}

/** statfs do HOME → % livre para usuários comuns (bavail), uma casa decimal; null sem dado. */
function discoLivrePct(st) {
  if (!st || !(st.blocks > 0)) return null;
  return Math.round((st.bavail / st.blocks) * 1000) / 10;
}

const TEXTOS = {
  box: (l) => l.boxMotivo === 'cpu'
    ? `seu meu-bot está sem fôlego de processador na sua box (${l.box.psiCpu60}% do tempo esperando): respostas e áudios demoram. Avise o admin em Configurações › Suporte para aumentar o processador da sua box.`
    : `seu meu-bot está no limite de memória da sua box (${l.box.anonMB} MB de ${l.box.tetoMB === null ? 'sem teto' : `${l.box.tetoMB} MB`}): ele fica lento e pode cair. Avise o admin em Configurações › Suporte para aumentar a memória da sua box.`,
  memoria: (l) => `a memória da sua máquina está quase no fim: ${l.memLivreMB} MB livres de ${l.memTotalMB} MB${l.swapTotalMB === 0 ? ' e ela não tem swap' : ''}. Se acabar, o sistema derruba programas (o agente do WhatsApp pode cair). Feche o que não usa ou peça ajuda ao admin em Configurações › Suporte.`,
  disco: (l) => `o disco da sua máquina está quase cheio: ${l.discoLivrePct}% livre. Sem espaço, o agente para de gravar conversas e pode cair. Peça ajuda ao admin em Configurações › Suporte.`,
  lag: (l) => `o backend da sua máquina está travando (respostas atrasadas ${(l.lagMs / 1000).toFixed(1)} s). Se continuar, peça ajuda ao admin em Configurações › Suporte.`,
};

/**
 * Acompanha as leituras e decide os avisos. `registrar(leitura, agora)` devolve `{ alerta, avisar }`: `alerta` é o
 * tipo em vigor ('box' | 'memoria' | 'disco' | 'lag' | null, nessa prioridade) e `avisar` a lista de {tipo, texto} a
 * enviar agora. `avisadoEm` vem de fora (persistido pelo server.js) para o intervalo de 6 h valer depois de reiniciar.
 * A box (leitura.box, de lerBox) conta como ruim quando a memória anônima passa de boxPct% do MemoryHigh, a PSI de
 * memória passa de 10%, a de CPU de 50%, ou bateu no teto desde a leitura anterior; 3 seguidas avisam, OOM avisa na hora.
 */
class Vigia {
  constructor(opts = {}, avisadoEm = {}) {
    this.o = { ...PADRAO, ...opts };
    this.seguidas = { box: 0, memoria: 0, lag: 0 };
    this.avisadoEm = { ...avisadoEm };
    this.ultima = null;
    this.boxAntes = null;
  }
  registrar(l, agora = Date.now()) {
    const b = l.box || null;
    const dMax = b && this.boxAntes ? b.eventos.max - this.boxAntes.eventos.max : 0;
    const dOom = b && this.boxAntes ? b.eventos.oomKill - this.boxAntes.eventos.oomKill : 0;
    const boxCpu = b !== null && b.psiCpu60 >= 50;
    const boxMem = b !== null && ((b.altoMB !== null && b.anonMB >= (b.altoMB * this.o.boxPct) / 100) || b.psiMem60 >= 10 || dMax > 0);
    const ruim = {
      box: boxMem || boxCpu,
      memoria: l.memTotalMB > 0 && l.memLivreMB !== null && (l.memLivreMB / l.memTotalMB) * 100 < this.o.memMinPct,
      disco: l.discoLivrePct !== null && l.discoLivrePct !== undefined && l.discoLivrePct < this.o.discoMinPct,
      lag: typeof l.lagMs === 'number' && l.lagMs > this.o.lagMaxMs,
    };
    for (const t of ['box', 'memoria', 'lag']) this.seguidas[t] = ruim[t] ? this.seguidas[t] + 1 : 0;
    const ativo = { box: this.seguidas.box >= this.o.seguidas || dOom > 0, memoria: this.seguidas.memoria >= this.o.seguidas, disco: ruim.disco, lag: this.seguidas.lag >= this.o.seguidas };
    const leitura = { ...l, boxMotivo: boxCpu && !boxMem ? 'cpu' : 'memoria' };
    const avisar = [];
    for (const t of ['box', 'memoria', 'disco', 'lag']) {
      if (!ativo[t]) continue;
      const antes = this.avisadoEm[t];
      if (typeof antes === 'number' && agora - antes < this.o.intervaloAvisoMs) continue;
      this.avisadoEm[t] = agora;
      avisar.push({ tipo: t, texto: TEXTOS[t](leitura) });
    }
    const alerta = ['box', 'memoria', 'disco', 'lag'].find((t) => ativo[t]) || null;
    this.boxAntes = b;
    this.ultima = { ...l, alerta };
    return { alerta, avisar };
  }
}

/**
 * Freio de conversas: quando a box não tem folga de memória, a conversa nova espera a vez em vez de começar e travar
 * as que já rodam (21 dez 2026: uma box com teto de 3 GB travou inteira com 9 a 10 conversas, espera por memória a
 * 99%, nem o SSH respondia). Desenho em docs/planos/memoria-elastica.md, fase 2.
 * - boxPct: sem folga com a memória própria (anônima) a partir deste % do aperto (MemoryHigh);
 * - psiMem: ou com a espera por memória do último minuto a partir deste %;
 * - mbPorConversa e recenteMs: a conversa que acabou de começar ainda não ocupou a memória dela, então cada largada do
 *   último minuto conta como este tanto (medido: de 250 a 440 MB por conversa);
 * - esperaMaxMs: depois disso a conversa desiste com erro claro; conferirMs: de quanto em quanto a fila é olhada.
 */
const FREIO = Object.freeze({ boxPct: 80, psiMem: 10, mbPorConversa: 350, recenteMs: 60_000, esperaMaxMs: 15 * 60_000, conferirMs: 5000 });
const MOTIVO_FILA = 'limite de memória: esta conversa começa quando outra terminar';

/**
 * Há folga para mais uma conversa? `box` é a leitura do lerBox (null = sem cgroup: fora do Linux, root, máquina antiga).
 * Sem leitura ou sem teto não há o que proteger: sempre há folga. `recentes` = largadas do último minuto.
 * Devolve { ok: true } ou { ok: false, motivo }.
 */
function folgaParaConversa(box, o = {}) {
  const c = { ...FREIO, ...o };
  if (!box || box.altoMB === null || box.altoMB === undefined || !(box.altoMB > 0)) return { ok: true };
  const previsto = box.anonMB + (c.recentes || 0) * c.mbPorConversa;
  if (previsto >= (box.altoMB * c.boxPct) / 100) return { ok: false, motivo: `memória própria em ${box.anonMB} MB${c.recentes ? ` (mais ${c.recentes} conversa${c.recentes === 1 ? '' : 's'} começando)` : ''} de ${box.altoMB} MB` };
  if (box.psiMem60 >= c.psiMem) return { ok: false, motivo: `${box.psiMem60}% do último minuto esperando memória` };
  return { ok: true };
}

/**
 * A fila do freio. `entrar(agora)` deixa passar na hora (havendo folga e ninguém na frente) ou devolve a promessa da
 * vez; `passo(agora)` (chamado de conferirMs em conferirMs) solta UMA conversa por vez, a mais antiga, quando a folga
 * volta, e encerra com erro quem esperou esperaMaxMs. Conversa em andamento nunca é tocada: o freio só segura largadas.
 * Quem passa recebe `fim`, a chamar quando a conversa termina: com nenhuma em andamento o freio não segura ninguém
 * (a box pode estar cheia por outro motivo, e não haveria "outra terminar" para esperar).
 */
class FilaDeFolga {
  constructor(ler, opts = {}) { this.ler = ler; this.o = { ...FREIO, ...opts }; this.fila = []; this.largadas = []; this.emCurso = 0; }
  get esperando() { return this.fila.length; }
  folga(agora) {
    this.largadas = this.largadas.filter((t) => agora - t < this.o.recenteMs);
    if (this.emCurso === 0) return { ok: true };
    let box = null; try { box = this.ler(); } catch (_) { box = null; }
    return folgaParaConversa(box, { ...this.o, recentes: this.largadas.length });
  }
  /** Marca a largada e devolve o `fim` dela (chamar duas vezes não desconta duas). */
  largar(agora) {
    this.largadas.push(agora); this.emCurso += 1;
    let feito = false;
    return () => { if (!feito) { feito = true; this.emCurso -= 1; } };
  }
  entrar(agora = Date.now()) {
    if (this.fila.length === 0 && this.folga(agora).ok) return { espera: false, fim: this.largar(agora) };
    const item = { desde: agora };
    const promessa = new Promise((resolver, rejeitar) => { item.resolver = resolver; item.rejeitar = rejeitar; });
    this.fila.push(item);
    return { espera: true, motivo: MOTIVO_FILA, promessa, sair: (erro) => { const i = this.fila.indexOf(item); if (i >= 0) { this.fila.splice(i, 1); item.rejeitar(erro); } } };
  }
  passo(agora = Date.now()) {
    for (const item of [...this.fila]) {
      if (agora - item.desde < this.o.esperaMaxMs) continue;
      this.fila.splice(this.fila.indexOf(item), 1);
      item.rejeitar(Object.assign(new Error(`a sua box ficou ${Math.round(this.o.esperaMaxMs / 60_000)} min sem memória livre para começar esta conversa: espere as outras terminarem ou peça ao admin mais memória para a box`), { code: 'box_sem_folga' }));
    }
    if (this.fila.length === 0 || !this.folga(agora).ok) return;
    const item = this.fila.shift();
    item.resolver({ esperouMs: agora - item.desde, fim: this.largar(agora) });
  }
}

module.exports = { lerMeminfo, discoLivrePct, caminhoDaBox, lerBox, Vigia, PADRAO, FREIO, MOTIVO_FILA, folgaParaConversa, FilaDeFolga };
