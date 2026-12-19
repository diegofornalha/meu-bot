/**
 * Leituras que se atropelam (a licença relida a cada abertura da página): cada uma ganha um número ao começar, e só a
 * mais nova pinta. A resposta de uma leitura que outra mais nova já passou chega tarde e não pinta por cima.
 */
export function leiturasEmOrdem(): { comecar: () => () => boolean } {
  let ultima = 0;
  return {
    comecar: () => {
      const minha = ++ultima;
      return () => minha === ultima;
    },
  };
}
