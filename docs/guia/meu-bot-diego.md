# meu-bot-diego: o produto de módulos do Diego

> Parte do diário técnico do meu-bot. Índice: [../GUIA.md](../GUIA.md).

**O que é um módulo, o catálogo e o contrato do `modulos.json` saíram daqui em 29 dez 2026: estão em
[modulos.md](modulos.md).** Este arquivo ficou só com o que é do produto do Diego, o primeiro produto de módulos.

O produto `meu-bot-diego` nasceu com um app, o `meu-bot-diego-staging`, um **derivado** com a ficha e o ícone em
`github.com/diegofornalha/meu-bot-diego-app`. O app foi **aposentado em 29 dez 2026** (decisão do dono: app próprio só
para o que é produto, [../PRODUTO.md](../PRODUTO.md)); ele deixou de ser publicado e o repositório dele fica arquivado.
Os módulos continuam no `meu-bot-diego` (privado).

O produto não depende mais desse app: o add-on `meu-bot-diego` está com `modulos: true` no catálogo
(`ADDONS`, `src/main/app/variant-core.ts`), e com ele na licença da máquina o cartão "Módulos do Diego" aparece na
página Módulos de qualquer app de cliente (meu-bot, meu-bot-staging e, depois do produto fixo, o Claude Code
Compartilhado). O "Meus módulos" não serve para ele: o repositório tem dois módulos, e importar pelo link aceita um só.
Quem vê o cartão sem acesso git ao repositório privado lê "sem acesso aos módulos". Ligar os módulos dele não pede
licença (`semLicenca`, com a cópia `MODULOS_SEM_LICENCA` em `backend-colima/licenca.js`): a trava é o acesso git.
