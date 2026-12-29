'use strict';
/**
 * Gráficos e diagramas na resposta (backend 1.18.44): o app que sabe desenhar os blocos ```grafico e ```mermaid avisa em
 * X-Meu-Bot-Desenhos, e só então o agente fica sabendo que pode usá-los. Sem o aviso (app antigo, WhatsApp, terminal) o
 * bloco sairia como código na tela da pessoa. O formato é conferido no app por src/renderer/lib/grafico-core.ts.
 */
const REGRA = `A tela da pessoa desenha dois blocos de código na sua resposta. Use quando um desenho explicar melhor do que o texto (comparar números, ver uma evolução, mostrar um fluxo), nunca por enfeite, e só com dados reais.
- Gráfico: bloco \`\`\`grafico com um JSON válido, por exemplo {"tipo":"barras","titulo":"Vendas por mês","unidade":"R$","rotulos":["Jan","Fev"],"series":[{"nome":"Loja","valores":[1200,1500]}]}. "tipo" é barras (comparar), linhas (evolução no tempo) ou pizza (partes de um todo, uma série só). Até 6 séries, todas na mesma unidade; cada uma com um valor por rótulo (null se faltar).
- Diagrama: bloco \`\`\`mermaid, com rótulos curtos.
Em arquivos que você criar, isso não vale: lá, use o formato do arquivo.`;

/** A regra do turno: só quando o app avisou e o perfil é de conversa no app (os do WhatsApp têm nível; o sem ferramentas é de módulo). */
const regraDoTurno = (profile, pedido) => (pedido === '1' && !profile.nivel && !profile.semFerramentas ? REGRA : '');

module.exports = { REGRA, regraDoTurno };
