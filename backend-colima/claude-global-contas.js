/**
 * claude-global-contas.js — as contas que os usuários entregam ao rodízio do Claude Code Global, e quem precisa ter uma.
 *
 * No Claude Code Compartilhado cada participante entra com uma conta do Claude dele e ela passa a atender todos os
 * usuários da máquina, junto com as do root. Aqui ficam as regras, sem rede e sem disco próprios:
 * - `lerCredenciais` e `lerPerfil`: o que vem de fora (o login que o usuário acabou de fazer, o perfil que a Anthropic
 *   devolve) só entra depois de passar pela régua.
 * - `situacaoDe`: se a máquina aceita contas de usuários, se este usuário precisa ter uma e se está em dia.
 * - `receber`: a entrega. Recebe as dependências (perfil, renovação, gravação), então o teste encena tudo.
 * - `tirar`: o super admin tira uma conta do rodízio pelo número dela, do app dele, sem passar pelo meu-bot-admin.
 * - `conferirTudo`: o super admin manda reler agora o uso de todas as contas do rodízio ("Conferir tudo" do app dele).
 *
 * Quem liga e desliga é o admin, em /etc/meu-bot/claude-global/config.json: `contribuicao` (aceita contas de usuários) e
 * `exigirConta` (aplica a exigência). Quem precisa de conta vem da conta-api pelo provisionador, em exigencia.json:
 * módulo pago exige, módulo por cortesia dispensa. Usuário que não está nesse arquivo nunca é exigido. É no mesmo
 * arquivo que a conta-api marca o super admin (`tiraContas`): só ele tira uma conta do rodízio por aqui.
 */
'use strict';

const zlib = require('node:zlib');
const modeloClaude = require('./modelo-claude');

/** Onde o backend de cada usuário entrega a conta que ele acabou de logar. */
const ROTA_CONTAS = '/meu-bot/rodizio/contas';
/** Por onde o super admin tira uma conta do rodízio (DELETE), pelo número que a tela mostra ("Conta 3"). */
const ROTA_TIRAR_RE = /^\/meu-bot\/rodizio\/contas\/([1-9]\d{0,2})$/;
/** Por onde o super admin manda reler o uso de todas as contas do rodízio (POST), o "Conferir tudo" da tela dele. */
const ROTA_CONFERIR = '/meu-bot/rodizio/conferir';
/** Um "Conferir tudo" a cada 30 s na máquina; até 6 contas lidas juntas, 12 s cada, 40 s ao todo. */
const CONFERIR_INTERVALO_MS = 30_000;
const CONFERIR_JUNTAS = 6;
const CONFERIR_PRAZO_DA_CONTA_MS = 12_000;
const CONFERIR_PRAZO_MS = 40_000;
/**
 * Os planos que rodam o Claude Code (`organization.organization_type` do perfil). O gratuito não entra. O perfil também
 * marca `account.has_claude_pro` e `has_claude_max`: qualquer um dos dois vale como pago, para um nome de plano que
 * ainda não esteja nesta lista não barrar quem assina.
 */
const PLANOS_PAGOS = ['claude_pro', 'claude_max', 'claude_team', 'claude_enterprise'];
const TOKEN_RE = /^[A-Za-z0-9._~+/=-]{20,4096}$/;
const USUARIO_RE = /^[a-z_][a-z0-9_-]{0,31}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^@\s]{1,64}@[^@\s]{1,190}$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/;
/** O texto da recusa a quem precisa de conta e não tem: o backend do usuário reconhece por ele (analisarErroGlobal). */
const MSG_SEM_CONTA = 'falta a sua conta do Claude no rodízio: entre com ela no app para usar o Claude Code Compartilhado';
/**
 * A recusa do modelo mais avançado a quem não tem o adicional. O backend do usuário reconhece pelo texto
 * (`analisarErroGlobal`, contas-claude.js) e refaz o turno no modelo de baixo; no terminal, é o que a pessoa lê.
 */
const MSG_SEM_MODELO = 'o modelo mais avançado do Claude é um adicional do Claude Code Compartilhado: contrate no Marketplace do meu-bot ou escolha outro modelo (por exemplo, claude --model opus)';

/** As credenciais de um login do Claude Code (`claudeAiOauth` do .credentials.json); null se não têm a forma certa. */
function lerCredenciais(bruto) {
  const o = bruto && typeof bruto === 'object' ? bruto : null;
  if (o === null || typeof o.accessToken !== 'string' || !TOKEN_RE.test(o.accessToken) || typeof o.refreshToken !== 'string' || !TOKEN_RE.test(o.refreshToken)) return null;
  const numero = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null);
  const curto = (v) => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(v) ? v : null);
  const scopes = Array.isArray(o.scopes) ? o.scopes.filter((s) => typeof s === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(s)).slice(0, 16) : [];
  const out = { accessToken: o.accessToken, refreshToken: o.refreshToken, expiresAt: numero(o.expiresAt) ?? 0, scopes };
  const validade = numero(o.refreshTokenExpiresAt); if (validade !== null) out.refreshTokenExpiresAt = validade;
  for (const k of ['subscriptionType', 'subscriptionTypeSource', 'rateLimitTier']) { const v = curto(o[k]); if (v !== null) out[k] = v; }
  return out;
}

/** De quem é a conta e qual o plano, do perfil que a Anthropic devolve para o token; null se não dá para saber. */
function lerPerfil(j) {
  const conta = j && typeof j === 'object' && j.account && typeof j.account === 'object' ? j.account : null;
  const org = j && typeof j === 'object' && j.organization && typeof j.organization === 'object' ? j.organization : null;
  if (conta === null || typeof conta.uuid !== 'string' || !UUID_RE.test(conta.uuid)) return null;
  const email = typeof conta.email === 'string' && EMAIL_RE.test(conta.email) ? conta.email.toLowerCase() : null;
  const plano = org !== null && typeof org.organization_type === 'string' && /^[a-z_]{1,40}$/.test(org.organization_type) ? org.organization_type : null;
  const pago = (plano !== null && PLANOS_PAGOS.includes(plano)) || conta.has_claude_pro === true || conta.has_claude_max === true;
  return { uuid: conta.uuid.toLowerCase(), email, plano, pago, organizacao: org !== null && typeof org.uuid === 'string' && UUID_RE.test(org.uuid) ? org.uuid.toLowerCase() : null };
}

/** Quantos usuários o admin pode marcar, na máquina, para tirar contas do rodízio pelo app. */
const MAX_TIRAM_CONTAS = 16;
/**
 * O config.json do intermediário: os dois interruptores da máquina (só `true` liga) e `tiramContas`, os usuários
 * desta máquina que o admin (root) marcou para tirar contas do rodízio pelo app. É para a box que o provisionador não
 * criou (a do dono, feita à mão): a conta-api não a conhece, então a marca do super admin nunca chega a ela pelo
 * exigencia.json. Nome fora do formato cai fora.
 */
function lerConfig(j) {
  const o = j && typeof j === 'object' ? j : {};
  const tiram = Array.isArray(o.tiramContas) ? [...new Set(o.tiramContas.filter((n) => typeof n === 'string' && USUARIO_RE.test(n)))].slice(0, MAX_TIRAM_CONTAS) : [];
  return { contribuicao: o.contribuicao === true, exigirConta: o.exigirConta === true, tiramContas: tiram };
}

/**
 * Quem precisa ter conta no rodízio (exigencia.json, que o provisionador grava com o que a conta-api diz):
 * { usuarios: { "box-c3": { exige: true, cortesiaAte: null } } }. Entrada fora do formato cai fora. A box do super
 * admin traz `tiraContas: true`; só `true` vale. `modeloAvancado` (true ou false) só existe quando o adicional do
 * modelo mais avançado está à venda no ambiente da conta; sem o campo, modelo nenhum é barrado.
 */
function lerExigencia(j) {
  const out = new Map();
  const us = j && typeof j === 'object' && j.usuarios && typeof j.usuarios === 'object' ? j.usuarios : {};
  for (const [nome, v] of Object.entries(us)) {
    if (!USUARIO_RE.test(nome) || v === null || typeof v !== 'object') continue;
    out.set(nome, { exige: v.exige === true, cortesiaAte: typeof v.cortesiaAte === 'string' && DATA_RE.test(v.cortesiaAte) ? v.cortesiaAte : null, ...(v.tiraContas === true ? { tiraContas: true } : {}), ...(typeof v.modeloAvancado === 'boolean' ? { modeloAvancado: v.modeloAvancado } : {}) });
  }
  return out;
}

/** Até onde um corpo comprimido é aberto para se ler o modelo: acima disso, o pedido é tratado como ilegível. */
const MAX_CORPO_ABERTO = 64 * 1024 * 1024;
/**
 * A conversa deste pedido pode seguir? null = segue; `{ modelo }` = nomeia o modelo mais avançado e o usuário não tem o
 * adicional; `{ ilegivel: true }` = não deu para ler o modelo. Só olha o pedido de quem a regra diz, com todas as
 * letras, que não tem o adicional (`modeloAvancado: false`): usuário sem regra, regra sem o campo ou com `true` seguem
 * sem o corpo nem ser lido. O corpo é o JSON da conversa como o Claude Code o manda (`model` na raiz; com
 * `content-encoding` gzip, br ou deflate, é aberto antes). Para quem não tem o adicional, corpo que não se lê não
 * segue: o `content-encoding` é repassado à Anthropic, e um corpo numa codificação que este arquivo não abre passaria
 * com o modelo que fosse. Só o degrau do topo é barrado (`ehDoTopo`): modelo de outra família, ou de família nenhuma,
 * segue, e JSON sem `model` também (a Anthropic o recusa).
 */
function modeloBarrado(regra, corpo, codificacao) {
  if (!regra || regra.modeloAvancado !== false) return null;
  let j = null;
  try {
    let b = Buffer.isBuffer(corpo) ? corpo : Buffer.from(String(corpo));
    const enc = String(codificacao || '').trim().toLowerCase();
    const teto = { maxOutputLength: MAX_CORPO_ABERTO };
    if (enc === 'gzip') b = zlib.gunzipSync(b, teto); else if (enc === 'br') b = zlib.brotliDecompressSync(b, teto); else if (enc === 'deflate') b = zlib.inflateSync(b, teto);
    else if (enc !== '' && enc !== 'identity') return { ilegivel: true };
    j = JSON.parse(b.toString('utf8'));
  } catch (_) { return { ilegivel: true }; }
  if (j === null || typeof j !== 'object' || Array.isArray(j)) return { ilegivel: true };
  return typeof j.model === 'string' && modeloClaude.ehDoTopo(j.model) ? { modelo: j.model.slice(0, 80) } : null;
}
/** O que a tela do usuário precisa saber do modelo mais avançado: true/false quando a regra dele diz; null sem regra. */
const modeloAvancadoDe = (usuario, exigencia) => { const r = exigencia.get(usuario); return r && typeof r.modeloAvancado === 'boolean' ? r.modeloAvancado : null; };

/** A conta (como o registro a lista) serve como "a conta dele": ligada, logada e não bloqueada. No limite, serve. */
const contaValida = (c) => !!c && c.ativa !== false && c.logada === true && (c.uso || {}).estado !== 'bloqueada';

/**
 * A situação de um usuário: a máquina aceita contas de usuários, ele precisa ter uma, quantas dele estão no rodízio e
 * se está em dia. Sem a exigência ligada na máquina, ou sem regra para ele, ninguém é exigido.
 */
function situacaoDe(usuario, contas, config, exigencia) {
  const regra = exigencia.get(usuario) || null;
  const exige = config.exigirConta && regra !== null && regra.exige;
  const dele = (Array.isArray(contas) ? contas : []).filter((c) => c && c.dono === usuario);
  const validas = dele.filter(contaValida).length;
  return { aceitaContas: config.contribuicao, exige, emDia: !exige || validas > 0, suas: dele.length, validas, cortesiaAte: regra !== null ? regra.cortesiaAte : null };
}

const resposta = (status, corpo) => ({ status, corpo });
const recusa = (status, codigo, mensagem) => resposta(status, { erro: { codigo, mensagem } });

/**
 * A entrega de uma conta ao rodízio. `dep`:
 * - `perfil(accessToken)` → o JSON do perfil na Anthropic, ou lança (`e.login` quando o token foi recusado);
 * - `renovar(cred)` → as credenciais novas (o refreshToken gira: a cópia que ficou com o usuário deixa de valer);
 * - `gravar(home, cred, perfil)` → grava o login na pasta da conta, só para o root.
 * `cs` é o registro das contas do root. A ordem protege o login do usuário: o plano e o dono são conferidos e o lugar
 * da conta é reservado antes de o refreshToken girar; depois disso só uma falha ao gravar perde o login, e a recusa diz
 * isso. Devolve {status, corpo}; nunca lança por causa do que o usuário mandou.
 */
async function receber({ usuario, corpo, cs, config, dep }) {
  if (!config.contribuicao) return recusa(403, 'desligado', 'esta máquina não aceita contas de usuários no rodízio');
  const cred = lerCredenciais(corpo && typeof corpo === 'object' ? corpo.claudeAiOauth : null);
  if (cred === null) return recusa(400, 'formato', 'o login não veio no formato esperado: entre de novo na conta');
  let atual = cred;
  let perfil = null;
  // O perfil vem com o token como chegou; vencido, renova uma vez e pergunta de novo.
  for (let volta = 0; volta < 2 && perfil === null; volta++) {
    try { perfil = lerPerfil(await dep.perfil(atual.accessToken)); if (perfil === null) return recusa(502, 'perfil', 'não consegui confirmar de quem é a conta; tente de novo'); }
    catch (e) {
      if (!(e && e.login) || volta === 1) return e && e.login ? recusa(422, 'login', 'a Anthropic recusou este login: entre de novo na conta') : recusa(502, 'rede', 'não consegui falar com a Anthropic; tente de novo');
      try { atual = await dep.renovar(atual); } catch (e2) { return e2 && e2.login ? recusa(422, 'login', 'a Anthropic recusou este login: entre de novo na conta') : recusa(502, 'rede', 'não consegui falar com a Anthropic; tente de novo'); }
    }
  }
  if (!perfil.pago) return recusa(422, 'plano', 'esta conta não tem um plano pago do Claude, que é o que roda o Claude Code: entre com uma conta Pro, Max ou Team');
  // A mesma conta do Claude já no rodízio (pelo uuid ou pelo e-mail). Não há limite de contas por usuário.
  const conferir = () => {
    const contas = cs.listar().contas.filter((c) => !c.global);
    const mesma = contas.find((c) => (typeof c.contaUuid === 'string' && c.contaUuid === perfil.uuid) || (perfil.email !== null && typeof c.email === 'string' && c.email.toLowerCase() === perfil.email)) || null;
    if (mesma !== null && mesma.dono !== usuario) return { mesma, recusa: recusa(409, 'repetida', 'esta conta já está no rodízio desta máquina: entre com outra') };
    return { mesma, recusa: null };
  };
  const { mesma, recusa: repetida } = conferir();
  if (repetida !== null) return repetida;
  // Conta nova: o lugar dela é reservado antes de girar o login. Sem login ela ainda não responde a ninguém, e outro
  // usuário que entregue a mesma conta nesse meio tempo já a encontra aqui e é recusado sem perder o login dele.
  let c = mesma;
  const desfazer = () => { if (mesma === null && c !== null) { try { cs.remover(c.id); } catch (_) { /* fica para o admin */ } } };
  if (c === null) {
    try { c = cs.criar('', { dono: usuario, contaUuid: perfil.uuid }); }
    catch (e) { return recusa(500, 'registro', `não consegui guardar a conta no rodízio (${e instanceof Error ? e.message : 'erro'}); o seu login continua valendo`); }
  }
  // Só agora o refreshToken gira: daqui em diante quem renova é o intermediário, e a cópia do usuário não vale mais.
  let nova;
  try { nova = await dep.renovar(atual); }
  catch (e) { desfazer(); return e && e.login ? recusa(422, 'login', 'a Anthropic recusou este login: entre de novo na conta') : recusa(502, 'rede', 'não consegui falar com a Anthropic; tente de novo'); }
  try {
    dep.gravar(c.home, nova, perfil);
    // Entrou de novo na mesma conta: sai do "bloqueada" e relê o e-mail e o login.
    cs.conferir(c.id);
  } catch (e) {
    // O login já girou e não deu para guardar: a cópia do usuário não vale mais, e ele precisa saber disso.
    desfazer();
    return recusa(500, 'registro', `não consegui guardar a conta no rodízio (${e instanceof Error ? e.message : 'erro'}); o login que você fez deixou de valer: entre de novo na conta e tente outra vez`);
  }
  const vista = cs.listar().contas.find((x) => x.id === c.id) || {};
  return resposta(200, { n: Number.isInteger(vista.numero) ? vista.numero : null, de_novo: mesma !== null });
}

/**
 * As contas do rodízio com o número que a tela mostra: o `numero` gravado no registro (`fixo`: não muda quando outra
 * sai) ou, num registro de antes, a posição. A lista do usuário (`rodizioPara`) e a retirada (`tirar`) usam a mesma
 * conta, para o "Conta 3" que ele clicou ser a conta que sai. Número pela posição muda quando outra conta sai: por ele
 * ninguém tira conta.
 */
const numeradas = (contas) => (Array.isArray(contas) ? contas : []).filter((c) => c && !c.global).map((c, i) => { const fixo = Number.isInteger(c.numero) && c.numero >= 1; return { c, n: fixo ? c.numero : i + 1, fixo }; });

/**
 * Este usuário tira contas do rodízio? Quem a conta-api marcou em exigencia.json (a box do super admin) ou quem o
 * admin marcou na própria máquina (`tiramContas` do config.json, para a box feita à mão).
 */
const podeTirar = (usuario, exigencia, config) => {
  const r = exigencia.get(usuario);
  if (!!r && r.tiraContas === true) return true;
  return !!config && Array.isArray(config.tiramContas) && config.tiramContas.includes(usuario);
};

/** A conta do login do root: não sai por aqui (o registro também recusa); o admin troca o login dela no meu-bot-admin. */
const contaFixa = (c) => !!c && c.id === 'padrao';
/** Esta conta (uma entrada de `numeradas`) pode sair pelo app do super admin: tem número fixo e não é a do login do root. */
const saiPeloApp = (x) => !!x && x.fixo === true && !contaFixa(x.c);

/**
 * O super admin tira do rodízio a conta de número `n`. Quem decide se ele pode é o exigencia.json (o que a conta-api
 * disse) ou a marca do admin no config.json, nunca o que o app dele afirma. Sai a conta inteira (o login guardado e o lugar no registro): se era de um
 * participante, ele entra de novo com ela para voltar. Devolve {status, corpo} e, quando saiu, o `id` e o `dono`
 * para o log; nunca lança.
 */
function tirar({ usuario, n, cs, exigencia, config }) {
  if (!podeTirar(usuario, exigencia, config)) return recusa(403, 'so_super', 'só um super admin tira uma conta do rodízio desta máquina');
  if (!Number.isInteger(n) || n < 1) return recusa(400, 'conta', 'conta inválida');
  let achada;
  try { achada = numeradas(cs.listar().contas).find((x) => x.n === n) || null; }
  catch (e) { return recusa(500, 'registro', `não consegui ler as contas do rodízio (${e instanceof Error ? e.message : 'erro'})`); }
  if (achada === null) return recusa(404, 'conta', `a Conta ${n} não está mais no rodízio`);
  if (contaFixa(achada.c)) return recusa(409, 'fixa', `a Conta ${n} é a do login do root: ela não sai por aqui (o admin troca o login dela no meu-bot-admin)`);
  if (!achada.fixo) return recusa(409, 'sem_numero', `a Conta ${n} ainda não tem número fixo nesta máquina: o admin a remove no meu-bot-admin`);
  try { if (cs.remover(achada.c.id) !== true) return recusa(404, 'conta', `a Conta ${n} não está mais no rodízio`); }
  catch (e) { return recusa(500, 'registro', `não consegui tirar a Conta ${n} do rodízio (${e instanceof Error ? e.message : 'erro'})`); }
  return { ...resposta(200, { n }), id: achada.c.id, dono: typeof achada.c.dono === 'string' ? achada.c.dono : null };
}

/** Uma janela de uso que dá para gravar: tem percentual. */
const temJanela = (w) => !!w && typeof w === 'object' && typeof w.pct === 'number' && Number.isFinite(w.pct);
/** A promessa `p` com prazo: passou de `ms`, rejeita (a leitura de uma conta não segura as outras). */
const comPrazo = (p, ms) => new Promise((ok, falha) => {
  const t = setTimeout(() => falha(new Error('prazo')), ms);
  Promise.resolve(p).then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); falha(e); });
});

/**
 * O super admin manda reler agora o uso (sessão e semana) de todas as contas do rodízio. Sem isto o uso de uma conta
 * só muda quando uma resposta passa por ela (`anotarUsoDaConta`), e conta parada mostra o percentual de horas atrás.
 * Pode quem tira contas (`podeTirar`): quem decide é o exigencia.json ou a marca do admin, nunca o que o app afirma.
 * `dep`:
 * - `token(c)` → o accessToken da conta (renovado se preciso);
 * - `uso(accessToken)` → as janelas `{sessao, semanal}` da API de uso da Anthropic (ler o uso não gasta limite);
 * - `falhou(c, e)` (opcional) → para o log de quem chama; `agoraMs()` e os prazos (opcionais) → para o teste.
 * `estado` (`{em, rodando}`) é de quem chama e vale para a máquina inteira: um pedido por vez, e outro só 30 s depois.
 * Só as contas ligadas e com login são lidas. A leitura que dá certo vai para o registro (`registrarUso`, com a regra
 * de sempre: esgotada com prazo e recusada pela Anthropic continuam fora). A que falha não muda nada na conta, ninguém
 * sai do rodízio por causa daqui, e só entra na contagem das falhas. Devolve `{status, corpo: {conferidas, falhas}}`,
 * sem nada que identifique conta; nunca lança.
 */
async function conferirTudo({ usuario, cs, exigencia, config, dep, estado }) {
  if (!podeTirar(usuario, exigencia, config)) return recusa(403, 'so_super', 'só um super admin confere as contas do rodízio desta máquina');
  const relogio = dep.agoraMs || Date.now;
  const inicio = relogio();
  if (estado.rodando) return recusa(429, 'ocupado', 'as contas já estão sendo conferidas; aguarde');
  const falta = CONFERIR_INTERVALO_MS - (inicio - estado.em);
  if (estado.em !== 0 && falta > 0) return recusa(429, 'cedo', `as contas acabaram de ser conferidas; tente de novo em ${Math.ceil(falta / 1000)} s`);
  let fila;
  try { fila = numeradas(cs.listar().contas).map((x) => x.c).filter((c) => c.ativa !== false && c.logada === true); }
  catch (e) { return recusa(500, 'registro', `não consegui ler as contas do rodízio (${e instanceof Error ? e.message : 'erro'})`); }
  estado.rodando = true; estado.em = inicio;
  const prazoDaConta = dep.prazoDaContaMs || CONFERIR_PRAZO_DA_CONTA_MS; const prazo = dep.prazoMs || CONFERIR_PRAZO_MS;
  let conferidas = 0; let falhas = 0;
  const falhou = (c, e) => { falhas++; if (typeof dep.falhou === 'function') { try { dep.falhou(c, e); } catch (_) { /* o log é cortesia */ } } };
  const umaPorVez = async () => {
    for (let c = fila.shift(); c !== undefined; c = fila.shift()) {
      // Passou do prazo do pedido: as que faltam ficam como estavam e contam como não lidas.
      if (relogio() - inicio > prazo) { falhou(c, new Error('prazo do pedido')); continue; }
      try {
        const j = await comPrazo(Promise.resolve().then(() => dep.token(c)).then((t) => dep.uso(t)), prazoDaConta);
        if (!j || (!temJanela(j.sessao) && !temJanela(j.semanal))) { falhou(c, new Error('a resposta veio sem as janelas de uso')); continue; }
        cs.registrarUso(c.id, { sessao: temJanela(j.sessao) ? j.sessao : undefined, semanal: temJanela(j.semanal) ? j.semanal : undefined });
        conferidas++;
      } catch (e) { falhou(c, e); }
    }
  };
  try { await Promise.all(Array.from({ length: Math.min(CONFERIR_JUNTAS, fila.length) }, umaPorVez)); }
  finally { estado.rodando = false; }
  return resposta(200, { conferidas, falhas });
}

module.exports = { ROTA_CONTAS, ROTA_TIRAR_RE, ROTA_CONFERIR, conferirTudo, MAX_TIRAM_CONTAS, PLANOS_PAGOS, MSG_SEM_CONTA, MSG_SEM_MODELO, modeloBarrado, modeloAvancadoDe, lerCredenciais, lerPerfil, lerConfig, lerExigencia, contaValida, situacaoDe, receber, numeradas, podeTirar, contaFixa, saiPeloApp, tirar };
