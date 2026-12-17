'use strict';
/**
 * Qual modelo do Claude um turno usa (parte pura, com teste): a escada Fable → Opus → Sonnet → Haiku, o modelo que a
 * pessoa escolheu no app (cabeçalho X-Meu-Bot-Claude-Model) e a descida quando um degrau bate o limite de uso.
 *
 * Três fontes, nesta ordem: o pedido do app; sem pedido, o modelo da conta (o `model` do settings.json dela); e, com
 * o degrau no limite, o primeiro abaixo que não está. O degrau da própria conta sai sem `--model`: vale o que o
 * settings.json diz, com o sufixo dele (`[1m]`). Limite de uso não é o `--fallback-model` da CLI, que só cobre modelo
 * ocupado ou fora do ar: quem desce aqui é o server.js, refazendo o turno com `--model`.
 *
 * O degrau do topo é um adicional pago no Claude Code Compartilhado (17 dez 2026): quem não o contratou não parte dele
 * nem do padrão desconhecido da conta (`semTopo`), e o Claude Code Global da máquina recusa o pedido que o nomeia
 * (`ehDoTopo`, usado em claude-global-contas.js). Quando sair um modelo acima do Fable, ele entra no começo da ESCADA
 * e o adicional passa a valer para ele.
 */

/** Do mais capaz para o mais barato. `id` é o que vai em `--model`; `re` reconhece a família num nome qualquer. */
const ESCADA = [
  { chave: 'fable', nome: 'Fable', id: 'claude-fable-5-2', re: /\b(fable|mythos)\b/ },
  { chave: 'opus', nome: 'Opus', id: 'claude-opus-5-5', re: /\bopus\b/ },
  { chave: 'sonnet', nome: 'Sonnet', id: 'claude-sonnet-5-5', re: /\bsonnet\b/ },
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
   * Devolve `{ chave, model, desceu, semSaida, barrado, porRegra }`: `chave` é o degrau que responde ('padrao' = o da conta,
   * desconhecido), `model` o que vai em `--model` (undefined = o da conta), `desceu` quando o limite tirou o turno do
   * degrau de partida, `semSaida` quando o de partida e todos os de baixo estão no limite (o turno tenta o de partida
   * assim mesmo), `barrado` quando o turno queria o topo (pedido, ou o da conta) e partiu de baixo por falta do adicional,
   * `porRegra` quando foi a falta do adicional que escolheu a partida (o topo pedido, ou o padrão desconhecido).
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
    // O degrau da própria conta não leva --model: vale o settings.json dela, com o sufixo que tiver.
    const model = chave === PADRAO || chave === daFamilia ? undefined : idDe(chave);
    return { chave, model, desceu: chave !== partida, semSaida, barrado: fora && queria === TOPO, porRegra: fora };
  }

  /** O nome do modelo de um plano, para a status line e os avisos: o `--model`, ou o da conta. */
  const rotuloDoPlano = (p, daConta) => (p.model ? rotulo(p.model) : rotulo(daConta) || (p.chave !== PADRAO ? rotulo(idDe(p.chave)) : null));

  /** A lista que o app mostra no botão: um item por degrau, com o nome do modelo que ele usa. */
  const lista = (daConta) => degraus.map((d) => ({ chave: d.chave, rotulo: (familia(daConta) === d.chave ? rotulo(daConta) : null) || rotulo(d.id) }));

  return { degraus, idDe, abaixo, plano, rotuloDoPlano, lista };
}

module.exports = { ESCADA, PADRAO, TOPO, familia, ehDoTopo, rotulo, lerPedido, criar };
