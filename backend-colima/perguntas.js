'use strict';
/**
 * Perguntas com opções para clicar (módulo Sugestões, produto `meu-bot-sugestoes`; backend 1.18.56). A ferramenta
 * AskUserQuestion do Claude Code só existe quando a CLI roda em duas vias: o stdin fica aberto, a pergunta sai pelo
 * stdout como `control_request` e a resposta entra pelo stdin como `control_response`. Em uma via (o prompt no stdin e
 * fim), que é como os outros turnos rodam, a ferramenta nem é oferecida ao agente, e ele pergunta em texto.
 *
 * Um turno só vai em duas vias quando o app pediu no cabeçalho X-Meu-Bot-Perguntas (ele sabe desenhar o cartão e já
 * conferiu o direito da conta: em Este Mac a licença da conta não chega ao backend, como no Esforço do Claude), o
 * perfil é de conversa no app, a CLI aceita o modo e o módulo está ligado nesta máquina (modulos.perguntasLigadas). A
 * pergunta viaja no stream como `x_meu_bot.pergunta` e a resposta volta por POST /v1/meu-bot/pergunta.
 *
 * Provado na CLI 2.1.358 (29 dez 2026), sem SDK: com e sem --dangerously-skip-permissions, no Planejar (a ferramenta
 * somada a --tools), retomando uma sessão criada em uma via e depois de a CLI morrer com a pergunta esperando.
 * Aqui fica a parte pura, com teste (scripts/tests/perguntas.test.mjs); quem abre a CLI é o runClaude do server.js.
 */
const crypto = require('node:crypto');

/** O produto do módulo: o `turno.json` que liga as perguntas tem de ser dele (modulos.perguntasLigadas). */
const PRODUTO = 'meu-bot-sugestoes';
const FERRAMENTA = 'AskUserQuestion';
/** Só as conversas do app: tarefa agendada, pergunta ao lado, WhatsApp e escritor não têm quem clique no cartão. */
const PERFIS = ['agente', 'planejar'];
/** A primeira versão da CLI em que o modo foi provado. Só baixa com prova numa versão mais antiga. */
const CLI_MIN = [2, 1, 358];
/** O que a CLI recebe a mais: a entrada em linhas JSON e os pedidos de permissão pelo próprio stdout. */
const ARGS = ['--input-format', 'stream-json', '--permission-prompt-tool', 'stdio'];
/** Em duas vias a CLI oferece também o modo de plano dela; o do meu-bot é o perfil Planejar. */
const BLOQUEADAS = ['EnterPlanMode', 'ExitPlanMode'];

const REGRA = 'Perguntas com opções: neste turno a ferramenta AskUserQuestion mostra à pessoa, na tela dela, um cartão com opções para clicar. Quando faltar uma decisão que só ela pode tomar e houver de 2 a 4 caminhos claros, pergunte por essa ferramenta em vez de perguntar em texto: uma pergunta por decisão, rótulos curtos e a opção que você recomenda primeiro, com "(Recomendado)" no rótulo. Não pergunte o que você consegue descobrir sozinho nem peça confirmação do óbvio. Se a pessoa fechar o cartão sem responder, siga pelo caminho mais seguro e diga o que assumiu.';

/** Para o agente. */
const MSG_PULOU = 'A pessoa fechou a pergunta sem responder. Não pergunte de novo agora: siga pelo caminho mais seguro e diga, na resposta, o que você assumiu.';
const MSG_INVALIDA = 'A tela da pessoa não conseguiu mostrar essa pergunta. Pergunte em texto, na própria resposta.';
const MSG_SEM_PERMISSAO = 'Esta ferramenta precisa de uma permissão que este modo da conversa não dá. Siga sem ela.';
/** Para a pessoa (o app mostra). */
const MSG_JA_NAO_ESPERA = 'essa pergunta já não espera resposta';
const MSG_RESPOSTA_INVALIDA = 'não entendi a resposta: escolha uma opção em cada pergunta';

const MAX_PERGUNTAS = 6;
const MAX_OPCOES = 8;
const MAX_PERGUNTA = 2000;
const MAX_ROTULO = 300;
const MAX_DESCRICAO = 1000;
const MAX_CABECALHO = 60;
const MAX_RESPOSTA = 2000;
const MAX_ESCOLHAS = 12;

/** A CLI aceita o modo de duas vias com perguntas? Sem a versão lida (ainda não respondeu, ou falhou), não. */
function cliTemPerguntas(versao) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(versao || ''));
  if (!m) return false;
  const v = [Number(m[1]), Number(m[2]), Number(m[3])];
  for (let i = 0; i < 3; i++) if (v[i] !== CLI_MIN[i]) return v[i] > CLI_MIN[i];
  return true;
}

/**
 * O turno pede duas vias? O app avisou ("1"), o pedido é ao vivo (a pergunta viaja no SSE), o perfil é de conversa no
 * app e a CLI aceita. Falta ainda o módulo estar ligado na máquina: isso quem diz é o modulos.perguntasLigadas.
 */
const pedido = ({ nome, cabecalho, live, versao }) => live === true && cabecalho === '1' && PERFIS.includes(nome) && cliTemPerguntas(versao);

/** A mensagem da pessoa como a CLI a espera em duas vias: uma linha JSON. */
const linhaDoUsuario = (texto) => `${JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: String(texto) }] }, parent_tool_use_id: null, session_id: '' })}\n`;

const texto = (v, max) => (typeof v === 'string' && v.trim() !== '' && v.length <= max ? v : null);
const cortar = (v, max) => (typeof v === 'string' ? (v.length > max ? `${v.slice(0, max - 1)}…` : v) : '');

/**
 * A entrada da ferramenta virada no que o app desenha: { perguntas: [{ pergunta, cabecalho, opcoes: [{ rotulo,
 * descricao }], multipla }] }. O texto da pergunta e os rótulos seguem inteiros (a resposta é devolvida à CLI pelo
 * texto da pergunta e pelo rótulo); cabeçalho e descrição são cortados. null = não é uma pergunta que dê para mostrar
 * (aí o agente é avisado para perguntar em texto).
 */
function normalizar(input) {
  const qs = input !== null && typeof input === 'object' ? input.questions : null;
  if (!Array.isArray(qs) || qs.length < 1 || qs.length > MAX_PERGUNTAS) return null;
  const perguntas = [];
  for (const q of qs) {
    if (q === null || typeof q !== 'object') return null;
    const pergunta = texto(q.question, MAX_PERGUNTA);
    if (pergunta === null || perguntas.some((p) => p.pergunta === pergunta)) return null;
    if (!Array.isArray(q.options) || q.options.length < 1 || q.options.length > MAX_OPCOES) return null;
    const opcoes = [];
    for (const o of q.options) {
      if (o === null || typeof o !== 'object') return null;
      const rotulo = texto(o.label, MAX_ROTULO);
      if (rotulo === null || opcoes.some((x) => x.rotulo === rotulo)) return null;
      opcoes.push({ rotulo, descricao: cortar(o.description, MAX_DESCRICAO) });
    }
    perguntas.push({ pergunta, cabecalho: cortar(q.header, MAX_CABECALHO), opcoes, multipla: q.multiSelect === true });
  }
  return { perguntas };
}

const umaResposta = (v) => (typeof v === 'string' && v.trim() !== '' && v.trim().length <= MAX_RESPOSTA ? v.trim() : null);

/**
 * As respostas do app (uma por pergunta, na ordem: texto, ou lista de textos na múltipla escolha) no formato da CLI:
 * { "<texto da pergunta>": "<rótulo ou texto livre>" | ["…", "…"] }. O texto livre do "Outro" entra como veio: a CLI
 * avisa o agente de que a pessoa escreveu fora das opções. null = falta resposta ou o formato não bate.
 */
function montar(perguntas, respostas) {
  if (!Array.isArray(respostas) || respostas.length !== perguntas.length) return null;
  const answers = {};
  for (let i = 0; i < perguntas.length; i++) {
    const p = perguntas[i];
    const r = respostas[i];
    if (p.multipla) {
      const lista = Array.isArray(r) ? r : [r];
      if (lista.length < 1 || lista.length > MAX_ESCOLHAS) return null;
      const escolhas = [];
      for (const x of lista) { const t = umaResposta(x); if (t === null) return null; if (!escolhas.includes(t)) escolhas.push(t); }
      answers[p.pergunta] = escolhas;
    } else {
      const t = umaResposta(Array.isArray(r) && r.length === 1 ? r[0] : r);
      if (t === null) return null;
      answers[p.pergunta] = t;
    }
  }
  return answers;
}

const controle = (requestId, response) => ({ type: 'control_response', response: { subtype: 'success', request_id: requestId, response } });
/** A resposta aceita: a entrada original da ferramenta mais as respostas. */
const permitida = (requestId, input, answers) => controle(requestId, { behavior: 'allow', updatedInput: { ...input, answers } });
/** A recusa, com a frase que o agente lê no lugar do resultado. */
const recusa = (requestId, mensagem) => controle(requestId, { behavior: 'deny', message: mensagem });
/** Pedido de controle que este backend não conhece: a CLI não fica esperando calada. */
const erroDeControle = (requestId, mensagem) => ({ type: 'control_response', response: { subtype: 'error', request_id: requestId, error: mensagem } });

/**
 * As perguntas que esperam a pessoa, de todos os turnos em andamento. `registrar` guarda a pergunta com a função que
 * entrega a linha de resposta à CLI daquele turno e devolve o que vai para o app (o id é sorteado: a rota da resposta
 * só o aceita de quem o recebeu no stream); `responder` é a rota; `soltar` é do turno que acabou sem resposta.
 */
function criarEspera() {
  const pendentes = new Map();
  return {
    registrar(requestId, input, entregar) {
      const n = typeof requestId === 'string' && requestId !== '' ? normalizar(input) : null;
      if (n === null) return null;
      const id = crypto.randomBytes(12).toString('hex');
      pendentes.set(id, { requestId, input, perguntas: n.perguntas, entregar });
      return { id, perguntas: n.perguntas };
    },
    /** { ok: true } ou { erro }, sempre para um 200: o app só lê o corpo de um 200, e a frase é para a pessoa. */
    responder(id, corpo) {
      const p = typeof id === 'string' ? pendentes.get(id) : undefined;
      if (p === undefined) return { erro: MSG_JA_NAO_ESPERA };
      const c = corpo !== null && typeof corpo === 'object' ? corpo : {};
      let linha;
      if (c.pular === true) linha = recusa(p.requestId, MSG_PULOU);
      else {
        const answers = montar(p.perguntas, c.respostas);
        if (answers === null) return { erro: MSG_RESPOSTA_INVALIDA };
        linha = permitida(p.requestId, p.input, answers);
      }
      pendentes.delete(id);
      try { p.entregar(linha, c.pular === true); } catch (_) { return { erro: MSG_JA_NAO_ESPERA }; }
      return { ok: true };
    },
    soltar(id) { return pendentes.delete(id); },
    get esperando() { return pendentes.size; },
  };
}

/**
 * O resultado de uma pergunta que voltou como recusa, como a pessoa o lê na linha da ferramenta (tool-events.js): a
 * frase da recusa é uma instrução para o agente, e fechar o cartão não é um erro. null = outra recusa: segue o texto da CLI.
 */
function recusaParaAPessoa(conteudo) {
  const t = String(conteudo || '');
  if (t.includes(MSG_PULOU)) return { ok: true, text: 'Fechada sem resposta.' };
  if (t.includes(MSG_INVALIDA)) return { ok: false, text: 'Não deu para mostrar esta pergunta na tela: o agente pergunta em texto.' };
  return null;
}

/** O pedaço do SSE que leva a pergunta ({ id, perguntas }) ou o fim dela ({ id, fim: true }) ao app. */
function chunk(id, created, model, pergunta) {
  return { id, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta: {}, finish_reason: null }], x_meu_bot: { pergunta } };
}

/** A CLI recusou as opções de duas vias (versão que as renomeou ou tirou)? Aí o turno é refeito em uma via. */
const recusouAsOpcoes = (e) => Boolean(e) && e.code === 'cli_failed' && /unknown option|permission-prompt-tool|input-format/i.test(`${e.stderr || ''}\n${e.message || ''}`);

module.exports = {
  PRODUTO, FERRAMENTA, PERFIS, CLI_MIN, ARGS, BLOQUEADAS, REGRA, MSG_PULOU, MSG_INVALIDA, MSG_SEM_PERMISSAO, MSG_JA_NAO_ESPERA, MSG_RESPOSTA_INVALIDA,
  cliTemPerguntas, pedido, linhaDoUsuario, normalizar, montar, permitida, recusa, erroDeControle, criarEspera, recusaParaAPessoa, chunk, recusouAsOpcoes,
};
