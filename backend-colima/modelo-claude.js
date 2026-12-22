'use strict';
/**
 * Qual modelo do Claude um turno usa (parte pura, com teste): a escada Fable → Opus → Sonnet → Haiku, o modelo que a
 * pessoa escolheu no app (cabeçalho X-Meu-Bot-Claude-Model) e a descida quando um degrau bate o limite de uso.
 *
 * Três fontes, nesta ordem: o pedido do app; sem pedido, o modelo da conta (o `model` do settings.json dela); e, com
 * o degrau no limite, o primeiro abaixo que não está. O degrau da própria conta sai sem `--model` quando ela fixa um
 * nome inteiro: vale o que o settings.json diz, com o sufixo dele (`[1m]`). Quando ela diz só o apelido ("opus"), o
 * turno leva o `--model` da escada: quem decide a versão é este arquivo, não o Claude Code instalado na máquina (o do
 * Compartilhado, de outubro, ainda resolvia "opus" para o 5.5 em 22 dez 2026). Limite de uso não é o
 * `--fallback-model` da CLI, que só cobre modelo ocupado ou fora do ar: quem desce aqui é o server.js, refazendo o
 * turno com `--model`.
 *
 * O degrau do topo é um adicional pago no Claude Code Compartilhado (17 dez 2026): quem não o contratou não parte dele
 * nem do padrão desconhecido da conta (`semTopo`), e o Claude Code Global da máquina recusa o pedido que o nomeia
 * (`ehDoTopo`, usado em claude-global-contas.js). Quando sair um modelo acima do Fable, ele entra no começo da ESCADA
 * e o adicional passa a valer para ele.
 */

/**
 * Do mais capaz para o mais barato. `id` é o que vai em `--model`; `re` reconhece a família num nome qualquer.
 * Saiu versão nova de uma família: troque o `id` aqui e suba a versão do backend. É a única linha: o menu do app, o
 * rodapé e os avisos tiram o nome daqui (ou de quem respondeu de fato, ver `pedidoDe`).
 */
const ESCADA = [
  { chave: 'fable', nome: 'Fable', id: 'claude-fable-5-2', re: /\b(fable|mythos)\b/ },
  { chave: 'opus', nome: 'Opus', id: 'claude-opus-5-6', re: /\bopus\b/ },
  { chave: 'sonnet', nome: 'Sonnet', id: 'claude-sonnet-5-6', re: /\bsonnet\b/ },
  { chave: 'haiku', nome: 'Haiku', id: 'claude-haiku-5-5', re: /\bhaiku\b/ },
];
/** Conta sem modelo fixo, ou com um nome que não é de nenhuma família: o degrau dela é este, e abaixo dele vem o Opus. */
const PADRAO = 'padrao';

/** O degrau do topo: o modelo mais avançado, o que o adicional do Compartilhado libera. */
const TOPO = ESCADA[0].chave;

const limpo = (v) => String(v == null ? '' : v).trim().toLowerCase().replace(/\[[^\]]*\]$/, '');
/** A família (chave da escada) de um nome de modelo: apelido ("opus"), nome inteiro ou com sufixo ("…[1m]"); null = nenhuma. */
function familia(modelo) {
  const m = limpo(modelo);
  if (m === '') return null;
  const d = ESCADA.find((x) => x.re.test(m));
  return d ? d.chave : null;
}

/**
 * O modelo da conta é só o apelido de um degrau ("opus", "Sonnet")? Aí a versão é a da escada. Nome inteiro
 * ("claude-opus-4-8") ou apelido com sufixo ("opus[1m]") é escolha de quem configurou a conta e fica como está.
 */
const ehApelido = (modelo) => { const m = String(modelo == null ? '' : modelo).trim().toLowerCase(); return ESCADA.some((x) => x.chave === m); };

/**
 * O que identifica um pedido à CLI, para lembrar quem respondeu a ele: o `--model`, ou o modelo da conta quando o
 * turno vai sem (`conta:opus[1m]`, `conta:` = a conta não fixa nenhum). Trocar a versão na escada troca a chave: o
 * que foi visto com a versão antiga não vale para a nova.
 */
const pedidoDe = (model, daConta) => (model ? String(model).trim().toLowerCase() : `conta:${String(daConta == null ? '' : daConta).trim().toLowerCase().slice(0, 80)}`);
/** Um nome de modelo como a Anthropic devolve na resposta (o "<synthetic>" dos avisos da CLI não é). */
const ehNomeReal = (v) => typeof v === 'string' && /^claude-[a-z0-9][a-z0-9.-]{2,60}$/.test(v);
/** O modelo que respondeu a este pedido da última vez (`vistos`: pedido → nome real); null = ainda ninguém. */
const vistoDe = (vistos, model, daConta) => { const v = vistos && typeof vistos === 'object' ? vistos[pedidoDe(model, daConta)] : null; return ehNomeReal(v) ? v : null; };

/** O nome é de um modelo do degrau do topo? (apelido, nome inteiro ou com sufixo; nome de família nenhuma não é.) */
const ehDoTopo = (modelo) => familia(modelo) === TOPO;

/** O nome para a pessoa ler: "claude-fable-5-2[1m]" → "Fable 5.2"; apelido → "Opus"; o que não reconhece volta como veio. */
function rotulo(modelo) {
  const m = limpo(modelo);
  if (m === '') return null;
  const v = /^claude-(fable|mythos|opus|sonnet|haiku)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(m);
  if (v) return `${v[1][0].toUpperCase()}${v[1].slice(1)} ${v[2]}${v[3] ? `.${v[3]}` : ''}`;
  const d = ESCADA.find((x) => x.chave === m);
  return d ? d.nome : String(modelo).trim().slice(0, 40);
}

/** O pedido do app (cabeçalho): só uma chave da escada vale; qualquer outra coisa é "sem pedido". */
function lerPedido(v) {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return ESCADA.some((x) => x.chave === s) ? s : null;
}

/**
 * A escada de uma máquina. `reserva` = MODEL_FALLBACK do .env de antes desta escada: se ele é de uma família, é o
 * nome dele que o degrau dela usa (quem fixou "claude-opus-4-8" como reserva continua caindo nele).
 */
function criar({ reserva } = {}) {
  const fr = familia(reserva);
  const degraus = ESCADA.map((d) => ({ chave: d.chave, id: fr === d.chave ? String(reserva).trim() : d.id }));
  const idDe = (chave) => { const d = degraus.find((x) => x.chave === chave); return d ? d.id : null; };
  /** O degrau logo abaixo; do padrão desconhecido desce para o Opus (a reserva de sempre); do Haiku não há para onde. */
  const abaixo = (chave) => {
    if (chave === PADRAO || chave == null) return 'opus';
    const i = degraus.findIndex((x) => x.chave === chave);
    return i >= 0 && i + 1 < degraus.length ? degraus[i + 1].chave : null;
  };

  /**
   * O plano de um turno. `pedido` = chave que o app mandou (ou null); `daConta` = o `model` do settings.json da conta
   * ('' = não tem); `limitado(chave)` = esse degrau desta conta está no limite agora? `semTopo` = a conta não pode usar
   * o modelo mais avançado (o adicional do Compartilhado não foi contratado).
   * Devolve `{ chave, model, desceu, semSaida, barrado, porRegra, apelido }`: `chave` é o degrau que responde ('padrao' = o da conta,
   * desconhecido), `model` o que vai em `--model` (undefined = o da conta), `desceu` quando o limite tirou o turno do
   * degrau de partida, `semSaida` quando o de partida e todos os de baixo estão no limite (o turno tenta o de partida
   * assim mesmo), `barrado` quando o turno queria o topo (pedido, ou o da conta) e partiu de baixo por falta do adicional,
   * `porRegra` quando foi a falta do adicional que escolheu a partida (o topo pedido, ou o padrão desconhecido),
   * `apelido` quando o degrau é o da conta e o `--model` só diz a versão do apelido dela (ninguém escolheu no app).
   * Com `semTopo`, o padrão desconhecido da conta também não serve de partida: sem `--model` a CLI escolhe o modelo, e
   * pode ser o do topo. O turno parte do degrau logo abaixo do topo, com `--model` explícito.
   */
  function plano({ pedido, daConta, limitado, semTopo }) {
    const daFamilia = familia(daConta);
    const queria = pedido || daFamilia || PADRAO;
    const fora = semTopo === true && (queria === TOPO || queria === PADRAO);
    const partida = fora ? abaixo(TOPO) : queria;
    const noLimite = typeof limitado === 'function' ? limitado : () => false;
    let chave = partida;
    while (chave !== null && noLimite(chave)) chave = abaixo(chave);
    const semSaida = chave === null;
    if (semSaida) chave = partida;
    // O degrau da própria conta não leva --model quando ela fixa um nome inteiro: vale o settings.json dela, com o
    // sufixo que tiver. Com apelido ("opus"), a versão é a da escada.
    const apelido = chave === daFamilia && ehApelido(daConta);
    const model = chave === PADRAO || (chave === daFamilia && !apelido) ? undefined : idDe(chave);
    return { chave, model, desceu: chave !== partida, semSaida, barrado: fora && queria === TOPO, porRegra: fora, apelido };
  }

  /**
   * O nome do modelo de um plano, para a status line e os avisos: quem respondeu a esse pedido da última vez
   * (`vistos`), senão o `--model`, senão o da conta.
   */
  const rotuloDoPlano = (p, daConta, vistos) => {
    const visto = vistoDe(vistos, p.model, daConta);
    if (visto) return rotulo(visto);
    return p.model ? rotulo(p.model) : rotulo(daConta) || (p.chave !== PADRAO ? rotulo(idDe(p.chave)) : null);
  };

  /**
   * A lista que o app mostra no botão: um item por degrau, com o nome do modelo que ele usa. Vale o que respondeu de
   * fato ao pedido desse degrau (`vistos`), desde que seja da família dele; senão o nome que o degrau pede.
   */
  const lista = (daConta, vistos) => degraus.map((d) => {
    const daPropria = familia(daConta) === d.chave && !ehApelido(daConta);
    const visto = vistoDe(vistos, daPropria ? undefined : d.id, daConta);
    return { chave: d.chave, rotulo: (visto && familia(visto) === d.chave ? rotulo(visto) : null) || (daPropria ? rotulo(daConta) : null) || rotulo(d.id) };
  });

  return { degraus, idDe, abaixo, plano, rotuloDoPlano, lista };
}

module.exports = { ESCADA, PADRAO, TOPO, familia, ehDoTopo, ehApelido, pedidoDe, ehNomeReal, vistoDe, rotulo, lerPedido, criar };
