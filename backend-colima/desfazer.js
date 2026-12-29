'use strict';
/**
 * Desfazer o que o agente mexeu (backend 1.18.45): uma foto da pasta de trabalho antes e outra depois de cada resposta, num
 * repositório git só do meu-bot (pasta 0700, fora da pasta de trabalho). Regras:
 * - Nunca escreve nos repositórios da pessoa: os `.git` dela não entram na foto, e tudo roda com GIT_DIR próprio, sem a
 *   configuração, os ganchos nem os filtros de ninguém.
 * - Desfazer só mexe no arquivo que está como a resposta deixou. Mexido depois, grande demais ou fora da foto: fica como
 *   está, e volta na lista `ficaram`.
 * - Antes de desfazer sai outra foto, então dá para refazer.
 * - Dois turnos ao mesmo tempo na pasta: a mudança pode ser de qualquer um, e nada é oferecido.
 * - Sem git, pasta grande demais ou qualquer erro: o turno segue igual, só não há o que desfazer.
 */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const TURNO_RE = /^[A-Za-z0-9_-]{8,64}$/;
const DIA = 24 * 3600_000;
const PADRAO = { maxArquivos: 20_000, maxBytes: 300 * 1024 * 1024, maxPorArquivo: 10 * 1024 * 1024, maxRepo: 500 * 1024 * 1024, prazoFoto: 60_000, esperaAntes: 8_000, dias: 7, maxMudancas: 2_000, maxDiff: 100_000 };
/** Pastas que se refazem sozinhas ou são de programas: fora da foto, e por isso fora do desfazer. */
const PULAR = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.cache', '.npm', '.pytest_cache', '.mypy_cache', '.next', '.turbo', '.gradle', '.Trash']);
const VAZIA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

const falha = (code, message) => Object.assign(new Error(message), { code });

/** `raiz`: a pasta de trabalho. `casa`: onde ficam as fotos. */
function criar({ raiz, casa, log = () => {}, limites = {}, git: programa = 'git' }) {
  const lim = { ...PADRAO, ...limites };
  const repo = path.join(casa, 'fotos.git'), registro = path.join(casa, 'turnos.json');
  const abertos = new Map(); // turnos em andamento na pasta: chave → { junto }
  const fechando = new Map(); // turno → promessa da foto de depois
  let fila = Promise.resolve(), seq = 0, pronto = null;
  /** Uma operação por vez no repositório das fotos. */
  const naVez = (f) => { const p = fila.then(f, f); fila = p.catch(() => {}); return p; };

  const ENV = () => {
    const e = {}; for (const [k, v] of Object.entries(process.env)) if (!k.startsWith('GIT_')) e[k] = v;
    return { ...e, GIT_DIR: repo, GIT_WORK_TREE: raiz, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'meu-bot', GIT_AUTHOR_EMAIL: 'meu-bot@localhost', GIT_COMMITTER_NAME: 'meu-bot', GIT_COMMITTER_EMAIL: 'meu-bot@localhost', LC_ALL: 'C' };
  };
  /** Roda o git; devolve o stdout em Buffer. `teto`: corta a saída (para o diff). */
  const git = (args, { entrada = null, prazo = lim.prazoFoto, teto = 64 * 1024 * 1024 } = {}) => new Promise((ok, erro) => {
    const p = spawn(programa, args, { cwd: raiz, env: ENV(), stdio: ['pipe', 'pipe', 'pipe'] });
    const partes = []; let n = 0, err = '', cortado = false;
    const t = setTimeout(() => { p.kill('SIGKILL'); erro(falha('demorou', `git ${args[0]} demorou demais`)); }, prazo);
    p.stdout.on('data', (d) => { if (cortado) return; n += d.length; partes.push(d); if (n > teto) { cortado = true; p.kill('SIGKILL'); } });
    p.stderr.on('data', (d) => { if (err.length < 2000) err += d; });
    p.on('error', (e) => { clearTimeout(t); erro(falha('sem_git', e.message)); });
    p.on('close', (c) => { clearTimeout(t); if (c === 0 || cortado) ok(Buffer.concat(partes).subarray(0, teto)); else erro(falha('git', `git ${args[0]}: ${err.trim().slice(0, 300)}`)); });
    p.stdin.on('error', () => {}); p.stdin.end(entrada === null ? undefined : entrada);
  });

  const preparar = () => { pronto = pronto || (async () => {
    await fsp.mkdir(casa, { recursive: true, mode: 0o700 }); await fsp.chmod(casa, 0o700);
    if (!fs.existsSync(path.join(repo, 'HEAD'))) await git(['init', '-q', '--template=']);
    for (const [k, v] of [['core.compression', '1'], ['core.precomposeunicode', 'false'], ['core.protectHFS', 'false'], ['core.protectNTFS', 'false'], ['core.autocrlf', 'false'], ['gc.auto', '0']]) await git(['config', k, v]);
    // O arquivo entra byte a byte, mesmo que um .gitattributes da pessoa peça conversão ou filtro.
    await fsp.mkdir(path.join(repo, 'info'), { recursive: true }); await fsp.writeFile(path.join(repo, 'info', 'attributes'), '* -text !eol !filter !ident !working-tree-encoding\n');
    await fsp.rm(path.join(repo, 'index.lock'), { force: true }); // sobra de um serviço reiniciado no meio de uma foto
  })().catch((e) => { pronto = null; throw e; }); return pronto; };

  /** Os arquivos da pasta (caminhos relativos) e os que ficaram fora da foto. */
  async function varrer() {
    const arquivos = [], fora = new Set(); let bytes = 0;
    const andar = async (rel) => {
      let itens; try { itens = await fsp.readdir(path.join(raiz, rel), { withFileTypes: true }); } catch (_) { fora.add(rel); return; }
      for (const d of itens) {
        if (PULAR.has(d.name) || d.name.toLowerCase() === '.git') continue;
        const p = rel === '' ? d.name : `${rel}/${d.name}`;
        if (d.isDirectory()) { await andar(p); continue; }
        if (!d.isFile() && !d.isSymbolicLink()) continue;
        let st; try { st = await fsp.lstat(path.join(raiz, p)); if (d.isFile()) await fsp.access(path.join(raiz, p), fs.constants.R_OK); } catch (_) { fora.add(p); continue; }
        if (st.size > lim.maxPorArquivo) { fora.add(p); continue; }
        arquivos.push(p); bytes += st.size;
        if (arquivos.length > lim.maxArquivos || bytes > lim.maxBytes) throw falha('grande', 'a pasta de trabalho é grande demais para o Desfazer');
      }
    };
    await andar(''); return { arquivos, fora };
  }

  /** Foto da pasta agora → { arvore, fora }. O índice do git guarda data e tamanho: só o que mudou é lido de novo. */
  async function foto() {
    await preparar();
    const { arquivos, fora } = await varrer();
    const antes = (await git(['ls-files', '-z'])).toString('utf8').split('\0').filter(Boolean), agora = new Set(arquivos), sairam = antes.filter((p) => !agora.has(p));
    if (sairam.length > 0) await git(['update-index', '--force-remove', '-z', '--stdin'], { entrada: `${sairam.join('\0')}\0` });
    if (arquivos.length > 0) await git(['update-index', '--add', '--remove', '--replace', '-z', '--stdin'], { entrada: `${arquivos.join('\0')}\0` });
    return { arvore: (await git(['write-tree'])).toString().trim(), fora };
  }

  /** O que mudou entre duas árvores: [{ caminho, tipo, de: {modo, blob}|null, para: {modo, blob}|null }]. */
  async function mudancas(a, b) {
    const t = (await git(['diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev', a, b])).toString('utf8').split('\0'), lista = [];
    for (let i = 0; i + 1 < t.length; i += 2) {
      const m = /^:(\d+) (\d+) ([0-9a-f]+) ([0-9a-f]+) [A-Z]/.exec(t[i]); if (!m) continue;
      const lado = (modo, blob) => (modo === '000000' ? null : { modo, blob }), de = lado(m[1], m[3]), para = lado(m[2], m[4]);
      lista.push({ caminho: t[i + 1], tipo: de === null ? 'criado' : para === null ? 'apagado' : 'mudado', de, para });
    }
    return lista;
  }

  const ler = () => { try { const v = JSON.parse(fs.readFileSync(registro, 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (_) { return {}; } };
  const gravar = (v) => { const tmp = `${registro}.tmp`; fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 }); fs.renameSync(tmp, registro); };
  /** Prende as árvores a uma ref, para a limpeza do git não levar o que ainda se pode desfazer. */
  const prender = async (nome, arvores) => { let pai = null; for (const a of arvores) pai = (await git(['commit-tree', a, ...(pai === null ? [] : ['-p', pai]), '-m', nome])).toString().trim(); await git(['update-ref', `refs/meu-bot/${nome}`, pai]); };

  /** Começo de um turno que pode mexer na pasta. `turno` null: só conta como "ao mesmo tempo" (WhatsApp, tarefa, app antigo). */
  async function comecar(turno) {
    const chave = ++seq, t = { junto: abertos.size > 0, antes: null, turno: typeof turno === 'string' && TURNO_RE.test(turno) ? turno : null };
    for (const o of abertos.values()) o.junto = true;
    abertos.set(chave, t);
    if (t.turno !== null) {
      // A primeira foto de uma pasta cheia demora: passado o prazo o turno começa sem ela, e ela deixa a próxima rápida.
      const f = naVez(foto).then((x) => x, (e) => { if (e.code !== 'grande' && e.code !== 'sem_git') log(`desfazer: ${e.message}`); return null; });
      let relogio; t.antes = await Promise.race([f, new Promise((r) => { relogio = setTimeout(() => r(null), lim.esperaAntes); })]); clearTimeout(relogio);
    }
    let fim = false;
    /** Fim do turno, de qualquer jeito. Não espera: a foto de depois sai em seguida, e `ver` aguarda por ela. */
    return () => {
      if (fim) return; fim = true;
      if (t.turno === null) { abertos.delete(chave); return; }
      const p = naVez(async () => {
        try {
          if (t.antes === null) return;
          const d = await foto();
          const lista = (await mudancas(t.antes.arvore, d.arvore)).filter((m) => !t.antes.fora.has(m.caminho) && !d.fora.has(m.caminho));
          if (lista.length === 0 || lista.length > lim.maxMudancas) return;
          if (t.junto) { salvar(t.turno, { estado: 'junto' }); return; }
          await prender(t.turno, [t.antes.arvore, d.arvore]);
          salvar(t.turno, { estado: 'pronto', antes: t.antes.arvore, depois: d.arvore, fora: [...t.antes.fora, ...d.fora].slice(0, 5000) });
        } catch (e) { if (e.code !== 'grande') log(`desfazer: ${e.message}`); } finally { abertos.delete(chave); }
      }).finally(() => fechando.delete(t.turno));
      fechando.set(t.turno, p);
    };
  }
  function salvar(turno, dados) { const r = ler(); r[turno] = { ...dados, em: Date.now() }; gravar(r); }

  const arquivosDe = async (r) => { const fora = new Set(r.fora || []); return (await mudancas(r.antes, r.depois)).filter((m) => !fora.has(m.caminho)); };
  const publico = async (turno, r) => {
    if (!r || r.estado !== 'pronto') return { turno, estado: r ? r.estado : 'nada', arquivos: [], total: 0, desfeito: false };
    const l = await arquivosDe(r); return { turno, estado: 'pronto', arquivos: l.slice(0, 200).map(({ caminho, tipo }) => ({ caminho, tipo })), total: l.length, desfeito: r.desfeito != null };
  };

  /** O que o turno mudou. Espera a foto de depois; `estado`: pronto, nada, junto, ou aguarde (a foto ainda não saiu). */
  async function ver(turno, espera = 5_000) {
    if (!TURNO_RE.test(String(turno))) throw falha('pedido', 'turno inválido');
    const p = fechando.get(turno);
    if (p !== undefined) { let relogio; const saiu = await Promise.race([p.then(() => true), new Promise((r) => { relogio = setTimeout(() => r(false), espera); })]); clearTimeout(relogio); if (!saiu) return { turno, estado: 'aguarde', arquivos: [], total: 0, desfeito: false }; }
    else if ([...abertos.values()].some((t) => t.turno === turno)) return { turno, estado: 'aguarde', arquivos: [], total: 0, desfeito: false };
    return publico(turno, ler()[turno]);
  }

  /** A diferença de um arquivo do turno, em texto (cortada). */
  async function diferenca(turno, caminho) {
    const r = TURNO_RE.test(String(turno)) ? ler()[turno] : null; if (!r || r.estado !== 'pronto') throw falha('sumiu', 'não há mais o que mostrar desta resposta');
    if (!(await arquivosDe(r)).some((m) => m.caminho === caminho)) throw falha('pedido', 'este arquivo não mudou nesta resposta');
    const b = await git(['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', r.antes, r.depois, '--', `:(literal,top)${caminho}`], { teto: lim.maxDiff, prazo: 15_000 });
    const texto = b.toString('utf8'), corpo = texto.indexOf('\n@@');
    return { texto: corpo === -1 ? '' : texto.slice(corpo + 1), cortado: b.length >= lim.maxDiff };
  }

  /** O caminho existe por dentro da pasta, sem passar por um link: senão a escrita sairia dela. */
  function paisDePasta(caminho) {
    let p = raiz; for (const parte of caminho.split('/').slice(0, -1)) { p = path.join(p, parte); let st; try { st = fs.lstatSync(p); } catch (_) { return true; } if (!st.isDirectory()) return false; } return true;
  }
  async function escrever(caminho, lado) {
    const alvo = path.join(raiz, caminho);
    if (lado === null) {
      fs.unlinkSync(alvo);
      for (let d = path.dirname(alvo); d !== raiz && d.startsWith(raiz + path.sep); d = path.dirname(d)) { try { fs.rmdirSync(d); } catch (_) { break; } } // só sai pasta vazia
      return;
    }
    const conteudo = await git(['cat-file', 'blob', lado.blob]); fs.mkdirSync(path.dirname(alvo), { recursive: true });
    const tmp = `${alvo}.meu-bot-${process.pid}.tmp`;
    try {
      if (lado.modo === '120000') fs.symlinkSync(conteudo.toString('utf8'), tmp);
      else {
        let modo = lado.modo === '100755' ? 0o755 : 0o644; try { const st = fs.lstatSync(alvo); if (st.isFile()) modo = (st.mode & 0o666) | (lado.modo === '100755' ? 0o100 : 0); } catch (_) { /* arquivo apagado: modo padrão */ }
        fs.writeFileSync(tmp, conteudo, { mode: modo, flag: 'wx' }); fs.chmodSync(tmp, modo);
      }
      fs.renameSync(tmp, alvo);
    } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
  }
  const igual = (a, b) => (a === null || b === null ? a === b : a.blob === b.blob && a.modo === b.modo);

  /** Leva cada arquivo de `de` (como o turno deixou) para `para`, só se ele ainda está como em `de`. */
  async function levar(lista, agora) {
    const hoje = new Map((await mudancas(VAZIA, agora.arvore)).map((m) => [m.caminho, m.para])), feitos = [], ficaram = [];
    // Primeiro o que sai, depois o que entra: um arquivo pode ter dado lugar a uma pasta de mesmo nome.
    for (const m of [...lista].sort((a, b) => (a.alvo === null ? 0 : 1) - (b.alvo === null ? 0 : 1))) {
      const atual = hoje.get(m.caminho) ?? null; let existe = false; try { fs.lstatSync(path.join(raiz, m.caminho)); existe = true; } catch (_) { /* não existe */ }
      if (igual(atual, m.alvo) && (atual !== null || !existe)) { feitos.push(m.caminho); continue; }
      if (agora.fora.has(m.caminho) || !paisDePasta(m.caminho) || !igual(atual, m.como) || (atual === null && existe && fs.lstatSync(path.join(raiz, m.caminho)).isDirectory() === false)) { ficaram.push({ caminho: m.caminho, motivo: 'mudou' }); continue; }
      try { await escrever(m.caminho, m.alvo); feitos.push(m.caminho); } catch (e) { log(`desfazer: ${m.caminho}: ${e.message}`); ficaram.push({ caminho: m.caminho, motivo: 'erro' }); }
    }
    return { feitos, ficaram };
  }

  /** `refazer` false: devolve os arquivos ao que eram antes da resposta. true: volta atrás no desfazer. */
  function aplicar(turno, refazer = false) {
    if (!TURNO_RE.test(String(turno))) return Promise.reject(falha('pedido', 'turno inválido'));
    if (abertos.size > 0) return Promise.reject(falha('ocupado', 'o agente está trabalhando nesta pasta agora; espere ele terminar'));
    const chave = ++seq; abertos.set(chave, { junto: false, antes: null, turno: null }); // um turno que comece agora sabe que não está sozinho
    return naVez(async () => {
      await preparar();
      const r = ler()[turno]; if (!r || r.estado !== 'pronto') throw falha('sumiu', 'não dá mais para desfazer esta resposta');
      if (refazer ? r.desfeito == null : r.desfeito != null) return { ...(await publico(turno, r)), feitos: [], ficaram: [] };
      const agora = await foto();
      const lista = refazer ? (await mudancas(r.desfeito.depois, r.desfeito.antes)).map((m) => ({ caminho: m.caminho, como: m.de, alvo: m.para })) : (await arquivosDe(r)).map((m) => ({ caminho: m.caminho, como: m.para, alvo: m.de }));
      const { feitos, ficaram } = await levar(lista, agora);
      if (feitos.length > 0 || refazer) {
        const depois = await foto(); const novo = { ...r };
        if (refazer) delete novo.desfeito; else { novo.desfeito = { antes: agora.arvore, depois: depois.arvore }; await prender(`${turno}-desfeito`, [agora.arvore, depois.arvore]); }
        const todos = ler(); todos[turno] = novo; gravar(todos);
        return { ...(await publico(turno, novo)), feitos, ficaram };
      }
      return { ...(await publico(turno, r)), feitos, ficaram };
    }).finally(() => abertos.delete(chave));
  }

  const tamanho = async (d) => { let n = 0; for (const e of await fsp.readdir(d, { withFileTypes: true }).catch(() => [])) { const p = path.join(d, e.name); n += e.isDirectory() ? await tamanho(p) : (await fsp.lstat(p).catch(() => ({ size: 0 }))).size; } return n; };
  /** Uma vez por dia: sai o que passou de 7 dias. Acima do teto, saem todas as fotos (nunca os arquivos da pessoa). */
  const limpar = (agora = Date.now()) => naVez(async () => {
    if (!fs.existsSync(repo)) return null;
    await preparar(); const r = ler(), velhos = Object.keys(r).filter((k) => !(agora - r[k].em < lim.dias * DIA));
    const soltar = async (ids) => { for (const k of ids) { for (const n of [k, `${k}-desfeito`]) await git(['update-ref', '-d', `refs/meu-bot/${n}`]); delete r[k]; } gravar(r); await git(['gc', '-q', '--prune=now'], { prazo: 10 * 60_000 }); };
    await soltar(velhos);
    if (await tamanho(repo) > lim.maxRepo) { await git(['read-tree', '--empty']); await soltar(Object.keys(r)); return `fotos do Desfazer passaram do teto: todas removidas`; }
    return velhos.length > 0 ? `fotos do Desfazer: ${velhos.length} respostas antigas removidas` : null;
  });

  return { comecar, ver, diferenca, aplicar, limpar };
}

module.exports = { criar, TURNO_RE };
