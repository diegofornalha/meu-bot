/**
 * claude-global-contas.js — as contas que os usuários entregam ao rodízio do Claude Code Global, e quem precisa ter uma.
 *
 * No Claude Code Compartilhado cada participante entra com uma conta do Claude dele e ela passa a atender todos os
 * usuários da máquina, junto com as do root. Aqui ficam as regras, sem rede e sem disco próprios:
 * - `lerCredenciais` e `lerPerfil`: o que vem de fora (o login que o usuário acabou de fazer, o perfil que a Anthropic
 *   devolve) só entra depois de passar pela régua.
 * - `situacaoDe`: se a máquina aceita contas de usuários, se este usuário precisa ter uma e se está em dia.
 * - `receber`: a entrega. Recebe as dependências (perfil, renovação, gravação), então o teste encena tudo.
 *
 * Quem liga e desliga é o admin, em /etc/meu-bot/claude-global/config.json: `contribuicao` (aceita contas de usuários) e
 * `exigirConta` (aplica a exigência). Quem precisa de conta vem da conta-api pelo provisionador, em exigencia.json:
 * módulo pago exige, módulo por cortesia dispensa. Usuário que não está nesse arquivo nunca é exigido.
 */
'use strict';

/** Onde o backend de cada usuário entrega a conta que ele acabou de logar. */
const ROTA_CONTAS = '/meu-bot/rodizio/contas';
/** Quantas contas um usuário pode pôr no rodízio. */
const MAX_POR_USUARIO = 3;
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

/** Os dois interruptores da máquina (config.json do intermediário). Só `true` liga. */
function lerConfig(j) {
  const o = j && typeof j === 'object' ? j : {};
  return { contribuicao: o.contribuicao === true, exigirConta: o.exigirConta === true };
}

/**
 * Quem precisa ter conta no rodízio (exigencia.json, que o provisionador grava com o que a conta-api diz):
 * { usuarios: { "box-c3": { exige: true, cortesiaAte: null } } }. Entrada fora do formato cai fora.
 */
function lerExigencia(j) {
  const out = new Map();
  const us = j && typeof j === 'object' && j.usuarios && typeof j.usuarios === 'object' ? j.usuarios : {};
  for (const [nome, v] of Object.entries(us)) {
    if (!USUARIO_RE.test(nome) || v === null || typeof v !== 'object') continue;
    out.set(nome, { exige: v.exige === true, cortesiaAte: typeof v.cortesiaAte === 'string' && DATA_RE.test(v.cortesiaAte) ? v.cortesiaAte : null });
  }
  return out;
}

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
  // A mesma conta do Claude já no rodízio (pelo uuid ou pelo e-mail) e quantas este usuário já tem.
  const conferir = () => {
    const contas = cs.listar().contas.filter((c) => !c.global);
    const mesma = contas.find((c) => (typeof c.contaUuid === 'string' && c.contaUuid === perfil.uuid) || (perfil.email !== null && typeof c.email === 'string' && c.email.toLowerCase() === perfil.email)) || null;
    if (mesma !== null && mesma.dono !== usuario) return { mesma, recusa: recusa(409, 'repetida', 'esta conta já está no rodízio desta máquina: entre com outra') };
    if (mesma === null && contas.filter((c) => c.dono === usuario).length >= MAX_POR_USUARIO) return { mesma, recusa: recusa(409, 'cheio', `você já tem ${MAX_POR_USUARIO} contas no rodízio`) };
    return { mesma, recusa: null };
  };
  const { mesma, recusa: repetidaOuCheio } = conferir();
  if (repetidaOuCheio !== null) return repetidaOuCheio;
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

module.exports = { ROTA_CONTAS, MAX_POR_USUARIO, PLANOS_PAGOS, MSG_SEM_CONTA, lerCredenciais, lerPerfil, lerConfig, lerExigencia, contaValida, situacaoDe, receber };
