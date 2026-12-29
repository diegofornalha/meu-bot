'use strict';
/**
 * Pergunta ao lado (backend 1.18.43): a pessoa pergunta algo sobre uma conversa sem parar o trabalho dela. O turno sai no
 * perfil `lateral`, só com ferramentas de leitura, e bifurca a sessão da conversa (`--resume <sessão> --fork-session`): a CLI
 * copia o contexto para uma sessão nova e não escreve na de origem, que pode estar no meio de um turno (prova de 28 dez
 * 2026). A cópia é apagada no fim. O app diz a conversa em X-Meu-Bot-Lateral-De e manda, numa mensagem de sistema com
 * MARCA, a conversa em texto: ela só é usada quando a sessão não existe mais (ou a resposta veio de outro provedor).
 */
const fs = require('node:fs');
const path = require('node:path');

const MARCA = '[conversa em texto]';
const REGRA = 'Esta é uma pergunta ao lado: a pessoa quer saber algo sobre a conversa, sem parar o trabalho dela. Responda só à pergunta, direto e curto. Não continue a tarefa da conversa nem diga que vai fazê-la: o trabalho segue lá. Você só tem ferramentas de leitura: se pedirem para fazer algo, diga para pedir na própria conversa.';
/** Vai junto da pergunta: na cópia, o comando que ainda roda aparece como "interrompido", e a resposta saía dizendo que o trabalho parou. */
const EM_ANDAMENTO = '(Aviso do meu-bot: a conversa está trabalhando neste momento. O último passo dela ainda está rodando lá. Se ele aparecer aqui como interrompido ou sem resultado, isso é só efeito da cópia: diga que está em andamento.)';
const PARADA = '(Aviso do meu-bot: a conversa não está trabalhando agora.)';
const MAX_VIVAS = 500;
const PERFIS = ['agente', 'claudecode'];

/** As sessões em uso, pela conversa: a do turno em andamento só vai ao disco quando ele termina. `sessions` é o session-map. */
function criar({ sessions, log = () => {} }) {
  const vivas = new Map();
  const trabalhando = new Map(); // conversa → quantos turnos em andamento
  return {
    anotar(convId, sessionId, cwd) {
      vivas.delete(convId); vivas.set(convId, { sessionId, cwd });
      if (vivas.size > MAX_VIVAS) vivas.delete(vivas.keys().next().value);
    },
    comecou(convId) { trabalhando.set(convId, (trabalhando.get(convId) || 0) + 1); },
    terminou(convId) { const n = (trabalhando.get(convId) || 0) - 1; if (n > 0) trabalhando.set(convId, n); else trabalhando.delete(convId); },
    aviso: (convId) => (trabalhando.has(convId) ? EM_ANDAMENTO : PARADA),
    /** A sessão de onde bifurcar: a do turno mais recente; null quando nenhuma existe mais no disco. */
    achar(convId) {
      const guardadas = PERFIS.map((p) => sessions.get(`${p}:${convId}`)).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
      return [vivas.get(convId), ...guardadas].find((s) => s && sessions.sessionFileExists(s.cwd, s.sessionId)) || null;
    },
    /** Apaga as cópias que a pergunta deixou, nunca a sessão de origem. De novo pouco depois: parada no meio, a CLI ainda grava ao fechar. */
    limpar(copias, cwd, origem) {
      const apagar = () => {
        for (const id of copias) {
          if ((origem !== null && id === origem.sessionId) || !sessions.sessionFileExists(cwd, id)) continue;
          try { fs.unlinkSync(path.join(sessions.projectDir(cwd), `${id}.jsonl`)); } catch (e) { log(`ao lado: a cópia da sessão ficou (${e.code || e.message})`); }
        }
      };
      apagar(); setTimeout(apagar, 5000).unref();
    },
  };
}
/** Com a sessão à mão, a conversa em texto sai; sem ela, entra sem a marca. */
const preparar = (messages, temSessao) => messages.flatMap((m) => {
  if (m.role !== 'system' || typeof m.content !== 'string' || !m.content.startsWith(MARCA)) return [m];
  return temSessao ? [] : [{ ...m, content: `A conversa até aqui, em texto:\n\n${m.content.slice(MARCA.length).trim()}` }];
});

module.exports = { MARCA, REGRA, criar, preparar };
