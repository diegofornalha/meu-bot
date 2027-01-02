---
name: novo-modulo
description: Cria um módulo novo do meu-bot pelo caminho mais leve que resolve. O padrão é o módulo simples (o repositório de um módulo só, criado do molde e importado pelo link ou pela pasta, sem app e sem add-on); módulo do app quando precisa mexer na janela; produto com app próprio (repositório de módulos, add-on, app derivado, release e as páginas de download no site) só quando o usuário disser que é um produto. Use quando o usuário disser "cria um módulo", "módulo novo", "módulo simples", "módulo independente", "módulo igual ao vídeo", "quero um produto novo", "app dedicado novo", "novo add-on", ou pedir um meu-bot-<alguma coisa> que ainda não existe.
---

# Novo módulo: do pedido ao módulo ligado

Esta skill é a **ordem única**. Os detalhes de cada peça continuam nos guias que ela aponta; se um guia e a skill
discordarem, o guia da peça vale e a skill é corrigida na mesma PR. O que é módulo, os dois tipos, o catálogo e o
contrato do `modulos.json` estão em `docs/guia/modulos.md`.

## Qual dos três caminhos

O padrão é o mais leve que resolve (decisão do usuário em 29 dez 2026). App próprio é exceção, só para o que ele disser
que é um **produto**, como o Vídeos (`docs/PRODUTO.md` › "Os apps que existem").

| Pedido | Caminho | O que muda no core |
|---|---|---|
| "cria um módulo" | **A. Módulo simples**: o repositório de um módulo só, criado do molde e importado pelo link ou pela pasta em Módulos › Meus módulos | nada, se ele é um serviço com página; uma PR pequena, se põe algo no turno do agente |
| precisa mexer na janela do app | **B. Adicional com repositório**: o repositório dele com o módulo que o cartão instala e o código da janela, que entra no app como recurso (o que é grátis ou acompanha outro pode ficar com o código no core, como módulo do app que se instala) | uma PR e o repositório do módulo |
| "é um produto", "app dedicado" | **C. Produto com app próprio**: repositório de módulos, add-on, app derivado, release e site | uma PR, o repositório do app e o site |

Na dúvida entre A e C, é A: um módulo simples entra depois num produto sem ser refeito (uma entrada `repo` no
`modulos.json` do produto).

**Chegar ao agente depende da licença.** Importar é grátis: o app instala, liga e abre a página de qualquer módulo de
"Meus módulos". Mas o que o módulo põe no turno do agente (o `turno.json`, com MCP e regras, e o `provedores.json`, com
um motor de IA) só entra quando a licença da máquina libera o `produto` dele (`moduloOk`, `backend-colima/licenca.js`):
um add-on na licença, ou o produto em `MODULOS_LIVRES` (vale em qualquer plano) ou `MODULOS_DO_PRO` (vem com o Pro).
Fora disso o módulo liga, a página abre, o agente não recebe nada e o app não avisa. É o passo A5.

## Passo 0: perguntar antes de criar qualquer coisa

Pergunte de uma vez (AskUserQuestion) só o que o usuário sabe, mostre o resumo e espere o OK:

1. **Nome**: `meu-bot-<nome>` (minúsculas, dígitos, hífen) e o rótulo curto ("Vídeos", "Finanças").
2. **A frase**: para quem é e o que a pessoa ganha (vira `descricao` na ficha e, se for vendido, no catálogo e no site).
3. **O que ele faz**: tem página própria? Dá ferramentas ou regras ao agente, ou traz um motor de IA? Precisa mexer na
   janela do app (aí é o caminho B)? Num produto: quais são os módulos.
4. **Quem libera**, só se ele fala com o agente ou vai ser vendido: vale em qualquer plano, vem com o Pro, ou é um
   add-on vendido à parte (vai à venda no site agora?). Num produto de repositório privado pode ser `semLicenca`: a
   trava é só o acesso git.
5. **Onde o repositório fica**: só neste Mac por enquanto, público na organização `meu-bot-modulos`, ou privado (só
   quem tem acesso git baixa).
6. **É um produto?** Só quando o pedido falar em produto ou em app dedicado: confirme antes de seguir o caminho C.

Crie o cartão no quadro (skill `quadro`, rascunho em "Claude trabalhando").

## Caminho A: módulo simples

### A1: a porta da página

Só para o módulo com página. A porta é a próxima acima da maior em uso: o app recusa o módulo cuja porta já é de outro
módulo da máquina. Liste as que estão em uso nos repositórios clonados em `~/Desktop` e nas fichas dos apps:

```bash
node -e '
const fs = require("fs"), os = require("os"), path = require("path");
const ler = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
const mesa = path.join(os.homedir(), "Desktop"), usadas = new Map();
const por = (porta, quem) => { if (Number.isInteger(porta)) usadas.set(porta, new Set([...(usadas.get(porta) ?? []), quem])); };
for (const d of fs.readdirSync(mesa).filter((n) => n.startsWith("meu-bot-")))
  for (const m of ler(path.join(mesa, d, "modulos.json"))?.modulos ?? []) por(m?.pagina?.porta, `página ${d}/${m.id}`);
for (const x of ler(path.join(os.homedir(), "Library/Application Support/meu-bot-release/derivados.json")) ?? []) {
  const f = ler(path.join(x.pasta, "produto.json")) ?? {};
  for (const [k, v] of [...Object.entries(f), ...Object.entries(f.estavel ?? {})]) if (k.startsWith("porta")) por(v, `app ${f.nome}`);
}
for (const p of [...usadas.keys()].sort((a, b) => a - b)) console.log(p, [...usadas.get(p)].join(", "));
console.log("próxima porta de página:", Math.max(...[...usadas].filter(([, q]) => [...q][0].startsWith("página")).map(([p]) => p)) + 1);
'
```

Módulo publicado que você não tem clonado: `gh repo list meu-bot-modulos` e o `modulos.json` de cada um.

### A2: o repositório, do molde

```bash
mkdir ~/Desktop/meu-bot-<nome> && cd ~/Desktop/meu-bot-<nome>
gh api repos/meu-bot-modulos/meu-bot-modulos-modelo/tarball | tar -xz --strip-components 1
git init -b main
```

Siga o README do molde, na ordem dele, do passo do `modulos.json` até o de provar (o repositório você acabou de criar):
`produto` do `modulos.json` = `meu-bot-<nome>`; renomeie a pasta `exemplo/` para o `id` do módulo; a porta do A1 no
`modulos.json` e no `config.sh`; `EXIGE_LICENCA` fica desligado em `servico/servidor.mjs` (módulo simples não confere
licença). Regras que não mudam: a
página só escuta em `127.0.0.1` e recusa pedido sem o token; tem tema claro e escuro por `prefers-color-scheme`; os
dados ficam em `~/.local/share/<produto>/` e o `desinstalar.sh` nunca os apaga; os scripts rodam em `sh`, no macOS e no
Linux, quantas vezes for preciso; chave e senha entram por `credenciais` na ficha, nunca no repositório.

O contrato que o módulo segue tem nome: **MBP 1** (meu-bot-protocol, `github.com/meu-bot-modulos/meu-bot-protocol`). O
`modulos.json` diz `"mbp": 1` no começo. Para quem escreve o módulo, o `MBP.md` de lá é a regra (o que **tem de**, o
que **deveria**, a segurança da página, o que Desligar e Remover preservam), o `GUIA.md` é o passo a passo e o
`ERROS.md` explica cada frase do validador.

### A3: provar

`sh ferramentas/checar.sh` termina em `erros: 0`. Primeira versão no `modulos.json` e no `CHANGELOG.md` do módulo, e o
commit: a pasta só se instala pelo último commit. Depois, as duas provas do MBP (a cópia do validador mora neste
repositório, em `scripts/mbp/validar.mjs`; o `ciclo.mjs` vem do repositório do protocolo):

```bash
node ~/Desktop/meu-bot/scripts/mbp/validar.mjs .     # termina em "✓ MBP 1"; leia cada aviso
git clone -q https://github.com/meu-bot-modulos/meu-bot-protocol /tmp/mbp && node /tmp/mbp/ciclo.mjs .
```

O `ciclo.mjs` roda os scripts do módulo numa pasta pessoal de mentira: instalar duas vezes, testar, desinstalar duas
vezes e instalar de novo. Módulo com página sobe o serviço de verdade na porta dele: rode com a porta livre. Todo
módulo que liga também desliga, e desligar não apaga credenciais, opções nem o que a pessoa produziu.

### A4: ver no app

Em Módulos › Meus módulos, cole o caminho da pasta (`~/Desktop/meu-bot-<nome>`), confira a prévia e clique em
**Instalar**. **Testar conexão** termina em `teste=ok` e a página do módulo abre. Mande a captura ao usuário (skill
`testar-no-app`). Mudou o módulo: commit e **Atualizar**.

### A5: só se ele põe algo no turno do agente

PR no core (skill `contribuir`, worktree próprio), pela resposta 4:

| arquivo | o que entra |
|---|---|
| `backend-colima/licenca.js` › `MODULOS_LIVRES` ou `MODULOS_DO_PRO` | o `produto` do módulo; é componente da máquina: **sobe a versão** |
| `docs/guia/modulos.md` › "Catálogo" | a linha do módulo (o teste `vocabulario-modulos` reprova sem ela) |
| `src/renderer/modulos/modulos-gratis-core.ts` › `MODULOS_GRATIS` | só se ele ganha um cartão em "Módulos gratuitos" |
| `docs/changelog/<branch>.md` | o item visível |

Vai ser vendido: é um add-on, e o app procura o repositório do produto em `diegofornalha/meu-bot-<nome>` (`repoPadrao`,
`src/main/modulos/modulos-fonte-core.ts`). Siga o passo C3 sem as linhas do app e das páginas de download.

### A6: publicar, quando o usuário disser

```bash
gh repo create meu-bot-modulos/meu-bot-<nome> --public --source . --remote origin --push   # ou diegofornalha/… --private
```

Antes do push, o selo e o CI do MBP, como em todo repositório de `meu-bot-modulos`: a linha do selo logo abaixo do
título do README e o arquivo `.github/workflows/mbp.yml` (os dois estão no README do `meu-bot-protocol`; com
`with: { ciclo: true }` o CI roda também a prova do ciclo, para módulo cujo instalar não depende de serviço de fora).
A conta cria no máximo 5 repositórios a cada 24 h corridas: confira as vagas antes
(`GH_TOKEN="$(gh auth token --user meu-bot-modulos)" gh repo list meu-bot-modulos --json name,createdAt`).

Em Meus módulos, cole o link no lugar da pasta: o `id` é o mesmo, a prévia avisa da troca (e mostra "Protocolo · MBP
1") e os dados ficam. O item aparece com Desligar (ou Ligar), Atualizar e Remover.

## Caminho B: módulo do app

É o caminho do que precisa mexer na janela, desenhado primeiro para o iPhone Duo fechado (`CLAUDE.md`). **O padrão é
instalar antes do recurso** (decisão do usuário em 29 dez 2026; `docs/guia/modulos.md` › "Instalar antes do recurso"):
o que a pessoa instala é um módulo de repositório pequeno, sem página nem serviço (o caminho A, sem `turno.json`
quando ele não ensina nada ao agente). O cartão começa em "Instalar", o módulo aparece em Meus módulos (Atualizar,
Remover) e só então o cartão mostra o botão do recurso. Onde mora o código da janela depende do que ele é: no mesmo
dia o usuário pediu o app o mais enxuto possível, com um repositório para cada adicional
(`docs/guia/modulos.md` › "Os adicionais ganham repositório próprio").

1. **O que se assina à parte** (o caso comum) é um **adicional com repositório**: o repositório dele traz o módulo
   que o cartão instala e também o código da janela; no core ficam o encaixe e o que serve a todos. A regra está em
   `docs/guia/recursos.md` › "Recurso que é um adicional". O molde é a Fila de mensagens,
   [meu-bot-fila](https://github.com/meu-bot-modulos/meu-bot-fila), com duas partes. **O módulo**, que o cartão
   instala em cada máquina e que aparece em Meus módulos: `modulos.json` com um módulo só, de `produto` igual ao
   add-on, e a pasta dele com `instalar.sh` e `desinstalar.sh`. **O código da janela**: `recurso.json` com
   `"api": 2` e o campo `adicional` (as quatro frases do cartão), `codigo/` (`main.ts`, `pagina.ts`,
   `estilo.css`), `contrato/` e `tests/`. O repositório é público, na organização `meu-bot-modulos`, com o nome do
   add-on. No core, uma PR (skill `contribuir`): a linha em `ADICIONAIS_DO_APP` (`src/shared/adicionais.ts`: o
   add-on, o recurso, o módulo, o repositório e quem libera além do add-on: o teste grátis, o Pro, a licença da
   máquina), o hash inteiro do commit em `recursos.json`, o lugar do cartão em
   `blocoAdicionais` (`src/renderer/modulos/modulos-page.ts`) e, se a API do recurso ainda não dá o que ele
   precisa, o que falta no contrato, para todos. Não crie chave de liga-e-desliga em `settings`: quem liga é o
   módulo, por máquina, e o cartão começa em "Falta instalar". Antes de publicar, prove com a pasta local:
   `node scripts/package.mjs --variant client-staging --recurso <pasta>` (skill `ver-agora`) e, no app aberto,
   importe o módulo colando a pasta em Módulos › Meus módulos.
2. **O que é grátis ou acompanha outro** pode ficar com o código no core: a regra, pura e com teste, e a linha do
   módulo em `MODULOS_DO_APP` (`src/shared/modulos-do-app.ts`): o `id` e o repositório. O app anota sozinho em que
   máquina o módulo está ligado (`settings.modulosDoAppHosts`), e o recurso vale na janela dessa máquina
   (`moduloDoAppNaMaquina`). Moldes: o jogo da cobrinha (`src/renderer/modulos/modulos-cobrinha.ts`, grátis, com o
   cartão em "Módulos gratuitos") e o Inspector (`src/shared/inspector-modulo.ts`, que acompanha outro adicional e
   não tem cartão: entra só pelo link). O Acesso pela web (`src/renderer/lib/acesso-web-core.ts`) é um adicional
   que se instala assim e ainda tem o código no core: assinado, Instalar; com o módulo ligado, o botão do recurso.
   Se ele também precisa ensinar o agente, o molde é o Tema pelo chat: o cartão instala um módulo de repositório
   cujo `produto` é o próprio add-on (`src/shared/tema.ts`, `src/renderer/modulos/modulos-tema-core.ts`). Os
   adicionais que já migraram são recursos, pela receita de `docs/guia/recursos.md` › "Recurso que é um adicional":
   com o código da janela (a Fila, os Anexos) ou, quando a função divide o lugar com o que é de todos, só com o
   módulo e o cartão (a Status line e o Esforço do Claude, › "Adicional sem código de janela").
3. **Se é pago**, o add-on: `ADDONS` em `src/main/app/variant-core.ts` (`modulos: false`), a cópia em
   `backend-colima/licenca.js` (sobe a versão do backend) e, no site, `ADDONS_DA_CONTA` quando vale pela conta,
   `FICHAS` e `ABACATEPAY_ADDONS` (só no staging; produção é decisão do usuário).
4. **A linha no Catálogo** de `docs/guia/modulos.md` e o item em `docs/changelog/<branch>.md`. Mostre na tela (skill
   `ver-agora`).

## Caminho C: produto com app próprio

O padrão de um produto (decisão do usuário em 6 dez 2026) é **igual ao meu-bot**:

| peça | onde | o que é |
|---|---|---|
| Repositório de módulos | `diegofornalha/meu-bot-<nome>` | `modulos.json` + uma pasta por módulo (instalar, desinstalar, testar, página) |
| App derivado | `diegofornalha/meu-bot-<nome>-app` | só a ficha e os ícones; o código é o do core |
| Dois apps | `meu-bot-<nome>-staging` e `meu-bot-<nome>` | teste e estável, instalados lado a lado |
| Duas plataformas | Mac (arm64) e Windows (x64) | os dois saem para as duas (o estável precisa do `assets/icon-estavel.ico` ao lado do `.icns`) |
| Duas páginas no site | `agentesgrok.com/meu-bot-<nome>-staging` e `/meu-bot-<nome>` | em cada uma a pessoa escolhe Mac ou Windows |
| Add-on | `meu-bot-<nome>` no catálogo | a licença que libera os módulos |

Nunca é linha em `PRODUTOS` nem id em `AppVariant`: isso é só para app que muda o próprio core.

### C1: portas

Um **bloco de dez por produto**, o mesmo N nos três papéis:

| | portaLocal | portaWsl | portaMcp |
|---|---|---|---|
| app de teste | `88N0` | `23N0` | `78N0` |
| app estável | `88N1` | `23N1` | `78N1` |
| páginas dos módulos | a próxima acima da maior em uso (A1) | | |

O core não acusa colisão entre derivados: rode o comando do A1 e escolha um N cujas seis portas de app estejam livres.

### C2: repositório de módulos

```bash
gh repo create diegofornalha/meu-bot-<nome> --template meu-bot-modulos/meu-bot-modulos-modelo --private --clone   # ou --public
```

O destino é `diegofornalha/` de propósito: é onde o app procura o repositório de um produto (`repoPadrao`,
`src/main/modulos/modulos-fonte-core.ts`). Só o produto escrito em `MIGRADOS`, no mesmo arquivo, é procurado em
`meu-bot-modulos`; para nascer lá, ponha o nome nessa lista na PR do C3. O adicional que mora no app (cartão em
"Adicionais") é outro caso: nasce sempre em `meu-bot-modulos`.

Siga o README do modelo, na ordem dele: `produto` do `modulos.json` = o nome do add-on; renomeie a pasta `exemplo/`;
portas do C1 em `modulos.json` e `config.sh`; `EXIGE_LICENCA` em `servico/servidor.mjs` conforme a resposta 4. O
contrato do manifesto está em `docs/guia/modulos.md`. As regras que não mudam são as do A2.

Prove: `sh ferramentas/checar.sh` termina em `erros: 0` e `node --test tests/` passa. Primeira versão no
`modulos.json` e no `CHANGELOG.md` do módulo, commit e a marca `<módulo>-v0.1.0`.

### C3: PR no core (skill `contribuir`, worktree próprio)

| arquivo | o que entra |
|---|---|
| `src/main/app/variant-core.ts` › `ADDONS` | a linha do add-on (`modulos: true`, `semLicenca` conforme a resposta 4) |
| `backend-colima/licenca.js` › `ADDONS` | a cópia (o teste `produtos-alinhados` acusa a diferença); é componente da máquina: **sobe a versão** |
| `docs/guia/modulos.md` › "Catálogo" | a linha do add-on (o teste `vocabulario-modulos` reprova sem ela) |
| `scripts/tests/derivado-core.test.mjs` | a ficha do app novo, se usar campo que nenhuma ficha guardada usa |
| `scripts/tests/modulos.test.mjs`, `scripts/tests/produtos-core.test.mjs` | o nome novo nas listas de add-ons com módulos e de nomes reservados |
| `conta-api/src/release-github.ts` › `APPS_DO_SITE` | duas linhas: `app("meu-bot-<nome>", "<repo do app>", "estavel")` e `app("meu-bot-<nome>-staging", "<repo do app>", "staging", true)` |
| `conta-api/src/apps-pagina.ts` › `TEXTOS_DOS_APPS` | o texto das duas páginas; `foraDoGoogle: true` no estável enquanto o app não é para o público |
| `conta-api/src/marketplace-core.ts` › `FICHAS` | só se for à venda: o texto do item |
| `conta-api/wrangler.toml` › `ABACATEPAY_ADDONS` | só se for à venda, e **só no ambiente de staging**; produção é decisão do usuário |
| `docs/changelog/<branch>.md` | o item visível |

`npm test` na raiz e em `conta-api/`. A PR entra sozinha; resolva as conversas da revisão.

Os add-ons que já existem estão no Catálogo de `docs/guia/modulos.md`. **O nome do add-on é reservado**: o app estável
só pode se chamar `meu-bot-<nome>` se a ficha declarar `"addon": "meu-bot-<nome>"`. Produto que já tinha app publicado
sem o campo (foi o caso do meu-bot-compartilhado) precisa ganhar o `addon` na ficha logo depois do merge desta PR: o
core novo recusa a ficha antiga (`estavel: nome … já é de um add-on`) e o core antigo recusa a nova (`addon: null ou um
destes`), então a ficha muda entre o merge e a staging seguinte, e o estável do derivado só volta a sair com a estável
do core que conhece o add-on.

### C4: app derivado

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

### C5: release automática

No Mac da release: clone do app em `~/Library/Application Support/meu-bot-release/derivados/meu-bot-<nome>-app` e a
linha em `~/Library/Application Support/meu-bot-release/derivados.json`. Confira sem publicar:

```bash
node scripts/release-derivados.mjs --conferir --so diegofornalha/meu-bot-<nome>-app
node scripts/release-derivados.mjs --estavel --conferir --versao <X.Y.Z> --so diegofornalha/meu-bot-<nome>-app
```

**Ordem que evita aviso de falha:** a ficha só entra na lista depois que a versão de teste do core que a aceita já
saiu (a PR do C3 mesclada e a staging seguinte publicada). O app de teste sai na próxima staging do core; o
estável, junto com a próxima estável do core (24 h de staging saudável, ou o "aprovado" do usuário).

### C6: conferir de ponta a ponta

1. A release do repositório do app tem `<nome>-<versão>-arm64.zip`, o `.dmg` quando houver, o `-x64-setup.exe` e os `.sig`.
2. `site-staging.agentesgrok.com/meu-bot-<nome>-staging` e `/meu-bot-<nome>`: os dois botões e a linha da versão.
3. Instale o app de teste pela página, abra: a página Módulos baixa o repositório, o módulo liga, **Testar conexão**
   termina em `teste=ok`, a página do módulo abre. Mande a captura ao usuário (skill `testar-no-app`).

## O que fica com o usuário (liste no fim, em cartões "Esperando você")

- O segredo `CLAUDE_CODE_OAUTH_TOKEN` no repositório do módulo publicado (a revisão automática das PRs de lá).
- Publicar o módulo simples, quando ele ficou só neste Mac (A6).
- Num add-on: liberar na licença de quem vai usar (admin › Suporte › Conta e licença), ou pôr à venda em produção.
- Num produto: aprovar os ícones e o texto das páginas, aprovar a produção do site (skill `publicar-site`: as páginas
  novas só aparecem em agentesgrok.com depois disso) e tirar o `foraDoGoogle` quando o app estiver pronto para o público.
