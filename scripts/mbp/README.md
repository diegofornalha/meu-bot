# scripts/mbp: a cópia do validador do MBP

`validar.mjs` é o validador do **MBP (meu-bot-protocol)**, copiado sem mudar uma letra de
[meu-bot-modulos/meu-bot-protocol](https://github.com/meu-bot-modulos/meu-bot-protocol). `ORIGEM.json` diz de que
commit ele veio e o hash do arquivo.

- **Não edite a cópia aqui.** `scripts/tests/mbp-validador.test.mjs` confere o hash, e confere que o validador
  responde igual ao leitor do app (`src/main/modulos/modulos-core.ts`).
- **Mudou o leitor do app?** O teste cai. A mesma mudança entra no repositório do protocolo (com os testes de lá);
  depois copie o `validar.mjs` de lá para cá e acerte `commit` e `sha256` no `ORIGEM.json`
  (`shasum -a 256 scripts/mbp/validar.mjs`).
- Quem usa a cópia: o teste e o empacotamento dos adicionais (`scripts/recursos.mjs`).
