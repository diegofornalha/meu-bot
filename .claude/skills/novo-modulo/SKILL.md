---
name: novo-modulo
description: Cria um produto de módulos novo do meu-bot do jeito padrão, igual ao meu-bot-video — repositório de módulos (meu-bot-<nome>), app derivado próprio (meu-bot-<nome>-app) com versão de teste e estável, Mac e Windows, add-on no catálogo, release automática e as duas páginas de download no site. Use quando o usuário disser "cria um módulo independente", "módulo novo igual ao vídeo", "quero um produto novo", "app dedicado novo", "novo add-on com app próprio", ou pedir um meu-bot-<alguma coisa> que ainda não existe.
---

# Novo módulo: um produto de módulos, do pedido ao app instalado

Esta skill é a **ordem única**. Os detalhes de cada peça continuam nos guias que ela aponta; se um guia e a skill
discordarem, o guia da peça vale e a skill é corrigida na mesma PR.

**Antes de tudo: é produto ou é módulo?** Desde 29 dez 2026 (decisão do usuário, `docs/PRODUTO.md`) app próprio é
exceção, só para o que o usuário disser que é um **produto**, como o Vídeos. Um módulo comum não ganha app, ícone nem
página de download: é o repositório de módulos mais o add-on com `modulos: true` no catálogo (aparece na página Módulos
de qualquer app, pela licença), ou um repositório de um módulo só, importado pelo link em Módulos › Meus módulos. Na
dúvida, pergunte no Passo 0 e, se for módulo, pule tudo o que fala de app derivado, release e site.

Para um produto, o padrão (decisão do usuário em 6 dez 2026) é **igual ao meu-bot**:

| peça | onde | o que é |
|---|---|---|
| Repositório de módulos | `diegofornalha/meu-bot-<nome>` | `modulos.json` + uma pasta por módulo (instalar, desinstalar, testar, página) |
| App derivado | `diegofornalha/meu-bot-<nome>-app` | só a ficha e os ícones; o código é o do core |
| Dois apps | `meu-bot-<nome>-staging` e `meu-bot-<nome>` | teste e estável, instalados lado a lado |
| Duas plataformas | Mac (arm64) e Windows (x64) | os dois saem para as duas (o estável precisa do `assets/icon-estavel.ico` ao lado do `.icns`) |
| Duas páginas no site | `agentesgrok.com/meu-bot-<nome>-staging` e `/meu-bot-<nome>` | em cada uma a pessoa escolhe Mac ou Windows |
| Add-on | `meu-bot-<nome>` no catálogo | a licença que libera os módulos |

Nunca é linha em `PRODUTOS` nem id em `AppVariant`: isso é só para app que muda o próprio core.

## Passo 0: perguntar antes de criar qualquer coisa

Pergunte de uma vez (AskUserQuestion) só o que o usuário sabe, mostre o resumo e espere o OK:

1. **Nome**: `meu-bot-<nome>` (minúsculas, dígitos, hífen) e o rótulo curto ("Vídeos", "Finanças").
2. **A frase**: para quem é e o que a pessoa ganha (vira `descricao` na ficha, no catálogo e no site).
3. **Os módulos**: quais são e se cada um tem página própria.
4. **Repositório de módulos**: público ou privado (privado = só quem tem acesso git baixa).
5. **Licença**: precisa do add-on liberado, ou é `semLicenca` (a trava é só o acesso git)? Vai à venda no site agora?
6. **Exceção**: dispensa o app próprio (os módulos aparecem só na página Módulos do meu-bot)? O padrão é ter o app.

Crie o cartão no quadro (skill `quadro`, rascunho em "Claude trabalhando").

## Passo 1: portas

Um **bloco de dez por produto**, o mesmo N nos três papéis:

| | portaLocal | portaWsl | portaMcp |
|---|---|---|---|
| app de teste | `88N0` | `23N0` | `78N0` |
| app estável | `88N1` | `23N1` | `78N1` |
| páginas dos módulos | `88N5`, `88N6`… (ou o bloco seguinte, se forem muitas) | | |

Ocupados em 6 dez 2026: `879x` (core e meu-bot-diego), `884x` (os modelos), `885x` e `886x` (vídeo), `887x` (meu-bot-compartilhado). Próximo livre:
`888x`. **Confira de novo**, porque o core não acusa colisão entre derivados: leia o `produto.json` de cada pasta de
`~/Library/Application Support/meu-bot-release/derivados.json` e o `modulos.json` dos produtos deles.

## Passo 2: repositório de módulos

```bash
gh repo create diegofornalha/meu-bot-<nome> --template diegofornalha/meu-bot-modulos-modelo --private --clone   # ou --public
```

Siga o README do modelo, na ordem dele: `produto` do `modulos.json` = o nome do add-on; renomeie a pasta `exemplo/`;
portas do passo 1 em `modulos.json` e `config.sh`; `EXIGE_LICENCA` em `servico/licenca.mjs` conforme a resposta 5.
O contrato do manifesto está em `docs/guia/meu-bot-diego.md`. Regras que não mudam: a página só escuta em `127.0.0.1`
e recusa pedido sem o token; os dados ficam em `~/.local/share/<produto>/` e o `desinstalar.sh` nunca os apaga.

Prove: `sh ferramentas/checar.sh` termina em `erros: 0` e `node --test tests/` passa. Primeira versão no
`modulos.json` e no `CHANGELOG.md` do módulo, commit e a marca `<módulo>-v0.1.0`.

## Passo 3: PR no core (skill `contribuir`, worktree próprio)

| arquivo | o que entra |
|---|---|
| `src/main/app/variant-core.ts` › `ADDONS` | a linha do add-on (`modulos: true`, `semLicenca` conforme a resposta 5) |
| `backend-colima/licenca.js` › `ADDONS` | a cópia (o teste `produtos-alinhados` acusa a diferença); é componente da máquina: **sobe a versão** |
| `scripts/tests/derivado-core.test.mjs` | a ficha do app novo, se usar campo que nenhuma ficha guardada usa |
| `scripts/tests/modulos.test.mjs`, `scripts/tests/produtos-core.test.mjs` | o nome novo nas listas de add-ons com módulos e de nomes reservados |
| `conta-api/src/release-github.ts` › `APPS_DO_SITE` | duas linhas: `app("meu-bot-<nome>", "<repo do app>", "estavel")` e `app("meu-bot-<nome>-staging", "<repo do app>", "staging", true)` |
| `conta-api/src/apps-pagina.ts` › `TEXTOS_DOS_APPS` | o texto das duas páginas; `foraDoGoogle: true` no estável enquanto o app não é para o público |
| `conta-api/src/marketplace-core.ts` › `FICHAS` | só se for à venda: o texto do item |
| `conta-api/wrangler.toml` › `ABACATEPAY_ADDONS` | só se for à venda, e **só no ambiente de staging**; produção é decisão do usuário |
| `docs/changelog/<branch>.md` | o item visível |

`npm test` na raiz e em `conta-api/`. A PR entra sozinha; resolva as conversas da revisão.

Add-ons no catálogo em 6 dez 2026: `meu-bot-finance`, `meu-bot-diego` (sem licença), `meu-bot-grok`, `meu-bot-video` e
`meu-bot-compartilhado`. **O nome do add-on é reservado**: o app estável só pode se chamar `meu-bot-<nome>` se a ficha
declarar `"addon": "meu-bot-<nome>"`. Produto que já tinha app publicado sem o campo (foi o caso do
meu-bot-compartilhado) precisa ganhar o `addon` na ficha logo depois do merge desta PR: o core novo recusa a ficha
antiga (`estavel: nome … já é de um add-on`) e o core antigo recusa a nova (`addon: null ou um destes`), então a
ficha muda entre o merge e a staging seguinte, e o estável do derivado só volta a sair com a estável do core que
conhece o add-on.

## Passo 4: app derivado

```bash
gh repo create diegofornalha/meu-bot-<nome>-app --template diegofornalha/meu-bot-derivado-modelo --public --clone
```

O repositório é **público** (o site e o atualizador leem as releases sem credencial). A ficha, com a do vídeo de base
(`docs/guia/derivados.md` explica cada campo):

```json
{
  "nome": "meu-bot-<nome>-staging", "bundleId": "local.meu-bot-<nome>.staging", "canal": "staging",
  "portaLocal": 88N0, "portaWsl": 23N0, "portaMcp": 78N0,
  "herdaDe": null, "abreEm": "modulos", "paginaUnica": "modulos", "soEsteMac": true,
  "modulos": "meu-bot-<nome>", "addon": "meu-bot-<nome>", "releases": "diegofornalha/meu-bot-<nome>-app",
  "windows": true,
  "estavel": { "portaLocal": 88N1, "portaWsl": 23N1, "portaMcp": 78N1 },
  "descricao": "<a frase>"
}
```

Ícones, todos do SVG com `node scripts/icon.mjs <svg> <icns> [<ico>]` (num checkout do core):
`assets/icon-estavel.svg` → `icon-estavel.icns` (a arte limpa) e `assets/icon.svg` → `icon.icns` + `icon.ico` (a
mesma arte com a faixa laranja STAGING, como no `meu-bot-video-app`). Mostre os dois ao usuário.

Prove num worktree do core no `origin/main`, **sem instalar por cima de nada**:

```bash
npm run build && npm run build:extensao
node scripts/package.mjs --produto <pasta> --plataforma darwin && node scripts/fuses.mjs --produto <pasta> --plataforma darwin --no-install
node scripts/package.mjs --produto <pasta> --canal estavel --plataforma darwin && node scripts/fuses.mjs --produto <pasta> --canal estavel --plataforma darwin --no-install
```

Abra cada binário de `out/<nome>-darwin-arm64/` direto e confira no log (`~/Library/Application Support/<nome>/meu-bot.log`)
`variante derivado, canal staging|estavel`, sem erro. Windows: workflow `Windows` com o input `derivado` (skill `windows`).

## Passo 5: release automática

No Mac da release: clone do app em `~/Library/Application Support/meu-bot-release/derivados/meu-bot-<nome>-app` e a
linha em `~/Library/Application Support/meu-bot-release/derivados.json`. Confira sem publicar:

```bash
node scripts/release-derivados.mjs --conferir --so diegofornalha/meu-bot-<nome>-app
node scripts/release-derivados.mjs --estavel --conferir --versao <X.Y.Z> --so diegofornalha/meu-bot-<nome>-app
```

**Ordem que evita aviso de falha:** a ficha só entra na lista depois que a versão de teste do core que a aceita já
saiu (a PR do passo 3 mesclada e a staging seguinte publicada). O app de teste sai na próxima staging do core; o
estável, junto com a próxima estável do core (24 h de staging saudável, ou o "aprovado" do usuário).

## Passo 6: conferir de ponta a ponta

1. A release do repositório do app tem `<nome>-<versão>-arm64.zip`, o `.dmg` quando houver, o `-x64-setup.exe` e os `.sig`.
2. `site-staging.agentesgrok.com/meu-bot-<nome>-staging` e `/meu-bot-<nome>`: os dois botões e a linha da versão.
3. Instale o app de teste pela página, abra: a página Módulos baixa o repositório, o módulo liga, **Testar conexão**
   termina em `teste=ok`, a página do módulo abre. Mande a captura ao usuário (skill `testar-no-app`).

## O que fica com o usuário (liste no fim, em cartões "Esperando você")

- O segredo `CLAUDE_CODE_OAUTH_TOKEN` no repositório de módulos (a revisão automática das PRs de lá).
- Liberar o add-on na licença de quem vai usar (admin › Suporte › Conta e licença), ou pôr à venda em produção.
- Aprovar os ícones e o texto das páginas.
- Aprovar a produção do site (skill `publicar-site`): as páginas novas só aparecem em agentesgrok.com depois disso.
- Tirar o `foraDoGoogle` quando o app estiver pronto para o público.
