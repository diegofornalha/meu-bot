# Apps derivados

> Parte do diário técnico do meu-bot. Índice: [../GUIA.md](../GUIA.md).

## A regra

O repositório `meu-bot` é o **core**: o que está aqui serve a todo mundo. Um **derivado** é um meu-bot com nome, ícone,
dados e portas próprios, feito para uma pessoa ou um nicho. Ele mora no **repositório dele** e consome o core; não
acrescenta linha na tabela `PRODUTOS`, membro em `AppVariant` nem ícone em `assets/` (decisão do dono em 25 nov 2026).

- O derivado nunca altera o core por dentro. Se precisar de algo que o core não oferece, a melhoria entra no core
  primeiro, para todos.
- O que nascer num derivado e servir a todos sobe para o core, e o derivado passa a usar o do core.

Os derivados de hoje são o `meu-bot-compartilhado` e o `meu-bot-video` (cada um com o `-staging` dele). O
`meu-bot-diego-staging` foi o primeiro a sair do core (`github.com/diegofornalha/meu-bot-diego-app`) e foi aposentado em
29 dez 2026: os módulos dele entram pela licença, em qualquer app ([meu-bot-diego.md](meu-bot-diego.md)). O mapa dos apps
que existem está em [../PRODUTO.md](../PRODUTO.md). O `meu-bot-inspector-staging`
saiu da tabela no mesmo dia: o Inspector virou módulo do app (cartão na página Módulos › Adicionais, em todo app da pessoa com
lateral, derivado incluído). Derivado novo nasce do modelo `github.com/diegofornalha/meu-bot-derivado-modelo`.

## O que o repositório de um derivado tem

```
produto.json        a ficha do app
assets/icon.icns    o ícone (com o .svg de origem ao lado)
codigo/main.ts      só se o app tem página própria: a parte do processo principal
codigo/pagina.ts    só se o app tem página própria: a parte da janela
codigo/…            os arquivos que esses dois importam (opcional)
```

## A ficha (`produto.json`)

| campo | obrigatório | o que é |
|---|---|---|
| `nome` | sim | `meu-bot-<nome>`: minúsculas, dígitos e hífen, até 6 pedaços e 30 caracteres depois de `meu-bot-`. É o nome do `.app`, a pasta de dados, o esquema do deep link e o nome no servidor de contas |
| `bundleId` | sim | `local.meu-bot-<nome>` (ou com `.staging`); não muda depois de alguém instalar |
| `canal` | sim | `"staging"`: a ficha do repositório é sempre a do app de teste. O app estável não tem ficha escrita: sai dela, pelo bloco `estavel` |
| `portaLocal`, `portaWsl`, `portaMcp` | sim | 1024 a 65535, diferentes das dos apps do core e das dos outros derivados instalados no mesmo Mac. A convenção é um bloco de dez por produto (`88N0`/`23N0`/`78N0` no app de teste, `…N1` no estável, `88N5…` nas páginas dos módulos); a tabela do que está ocupado fica na skill `novo-modulo`, e o core não acusa colisão entre derivados |
| `herdaDe` | não | `null`, `"meu-bot"` ou `"meu-bot-staging"`: de onde a primeira abertura copia configurações, conversas e memória, uma vez só |
| `abreEm` | não | a página que fica na frente ao abrir: `"modulos"`, ou `"extensao"` (a página própria; só com o campo `extensao`), ou `null` para as conversas |
| `paginaUnica` | não | o app é **uma página só**: `"modulos"`, `"extensao"` (só com o campo `extensao`) ou `"inspector"` (só com `"inspector": true`). A janela mostra só essa página: sem a lateral (Agente, Páginas, conversas, busca), sem abas de conversa, compositor nem paleta; não cria conversa nem mostra o tour. Com `paginaUnica` e `modulos` juntos, a página Módulos mostra só os módulos desse produto: sem o bloco "Já incluído" (o CRM do meu-bot) e sem os add-ons de outros produtos da licença. Na Módulos, o "Abrir" de um módulo abre a página dele numa aba (a linha de abas volta só para isso, e fechar volta à Módulos). Cmd+N, Cmd+B, Cmd+J, Cmd+K e Cmd+\ não fazem nada; Configurações (Cmd+,), zoom, Localizar, atualização, depuração e o controle externo (MCP) seguem (o `pagina_abrir` de outra página, o terminal e o Navegador do MCP não abrem nada). A entrada rápida não sobe. O `abreEm` passa a ser ela; um `abreEm` diferente é recusado |
| `soEsteMac` | não | `true`: **sem lista de máquinas**. Abrir o app (Dock, Finder, `open`, segunda instância, atalho, menu) vai direto para a janela de Este Mac com a conta entrada; sem ela, o seletor mostra só o cartão de login, e quando o login conclui abre Este Mac e o seletor fecha. O item "Nova janela em outra máquina…" do menu vira "Abrir a janela deste Mac". Onde não há Este Mac (Windows), o seletor de sempre |
| `maquinaFixa` | não | o alias de uma máquina remota no `~/.ssh/config` (ex.: `"meu-box-compartilhado"`): **sem lista de máquinas, numa máquina que não é este computador**. Abrir o app vai direto para a janela dela com a conta entrada, no Mac e no Windows; sem a conta, só o cartão de login, e quando o login conclui a janela dela abre. No computador que ainda não tem esse alias, o seletor abre só para dizer que falta o acesso (nunca mostra as outras máquinas nem Este Mac). O item "Nova janela em outra máquina…" vira "Abrir a janela da máquina". Com `maquinaFixa` e `modulos` juntos, a página Módulos mostra só os módulos desse produto, como no app de página única: sem o bloco "Já incluído" (o CRM do meu-bot) e sem os add-ons de outros produtos da licença. Não combina com `soEsteMac` |
| `tutoriais` | não | a lista dos tutoriais que o app mostra, pelos ids do catálogo (`src/renderer/lib/tutoriais.ts`), ex.: `["claude-login", "contas-claude"]`. Ausente ou `null` = todos, como no meu-bot. Com a lista, a página Tutoriais, a contagem "Você fez x de y", o número da lateral, a paleta e o "Resetar tutoriais" só conhecem esses (o reset nunca desfaz na máquina um tutorial que o app não mostra); a trilha segue valendo dentro da lista (o 2 só depois do 1), e um pré-requisito que ficou de fora não segura quem a ficha pediu. O número de cada tutorial é o do catálogo. O tour fica. A ficha confere o formato (lista não vazia, sem repetir); que cada id existe, quem confere é o teste `scripts/tests/tutoriais.test.mjs`. Não combina com `paginaUnica` |
| `semPaginas` | não | a lista das páginas que o app **não tem**, pelos ids da [tabela abaixo](#páginas-que-podem-sair-sempaginas), ex.: `["computador", "gmail", "conta-google", "acervo", "whatsapp"]`. Ausente ou `null` = todas, como no meu-bot. Cada página da lista some da lateral e da paleta de comandos e não abre por caminho nenhum: clique, aba fixada (📌) ou tela dividida lembradas de antes, atalho, botão de outra tela e controle externo (`pagina_abrir` responde que o app não tem a página). Tirar um item da lateral de um app é mudar esta lista na ficha dele, sem mexer no core. A ficha recusa: id fora da tabela (a conversa, as Configurações e o Terminal ficam sempre), id repetido, lista vazia, `"tutoriais"` junto do campo `tutoriais`, `"modulos"` junto do campo `modulos`, a página do `abreEm`, e `"conta-google"` sem `"gmail"` (a página E-mail depende dela). Não combina com `paginaUnica` |
| `ponteLocal` | não | `true`: o app tem a **ponte local**. O agente roda na máquina remota do app e passa a agir **neste computador**, só dentro de uma pasta que a pessoa escolhe (linha "Este computador" no grupo Agente da lateral: escolher a pasta, ligar e desligar). O app sobe um `sshd` do próprio usuário em `127.0.0.1`, em que todo pedido roda preso à pasta pelo sandbox do macOS, e o leva à máquina pelo túnel SSH que já usa; na máquina ficam, no usuário Linux da janela, a chave do agente e o `~/.local/share/meu-bot/ponte-local/ponte.json`, que diz onde conectar. A ponte tem dois **níveis de acesso** (`acesso` no `ponte.json` daqui e no da máquina): `"pasta"`, o padrão, em que tudo roda preso à pasta (e por isso o agente não abre aplicativos: `open` e `osascript` são barrados); e `"completo"`, que a pessoa liga em "acesso completo…" abaixo da linha, depois de confirmar numa janela do sistema: a sessão e o SFTP passam a rodar **sem sandbox**, com o ambiente e os poderes do usuário (abre aplicativos, lê e altera qualquer arquivo dele), só começando na pasta. Trocar de nível derruba a ponte e sobe de novo; escolher outra pasta volta para `"pasta"`; com acesso completo a linha fica em destaque ("Este computador · acesso completo · ligado") e a faxina mata também pelo registro do que nasceu do `sshd` (`run/vistos`), porque sem sandbox um processo muda o próprio `nice`. **Com acesso completo, quem administra a máquina remota (e quem obtiver a chave do agente nela) alcança o computador inteiro da pessoa: não vender com a opção disponível antes de cada cliente ter o seu usuário Linux.** Pede `maquinaFixa`; não combina com `paginaUnica`. **Só no macOS**: no Windows a ficha é aceita e a ponte fica desligada, com o aviso de que ainda existe só no Mac |
| `custoNaConversa` | não | `true`: o cartão da conversa (clique no título da aba que está na frente) mostra a linha **Custo estimado**, em dólar, com o aviso de que é uma estimativa a preço de API e não a fatura. É o `total_cost_usd` que o Claude Code calcula em cada resposta, somado na conversa pelo app (backend 1.18.50 ou mais novo; conversa antiga só ganha a linha depois da próxima resposta). Os tokens aparecem em todo app, com ou sem o campo. Serve para app em que várias pessoas dividem contas e precisam ver qual conversa pesa mais; no app de quem usa a própria assinatura o número confunde, e por isso o padrão é `false` |
| `semSessaoNaLinha` | não | `true`: a linha de uso embaixo da conversa **começa sem a Sessão** (o limite de 5 horas do Claude); dos limites, mostra só o Semanal. É o padrão do app, para quem nunca escolheu: a escolha gravada na máquina (Módulos › Status line › "Escolher o que aparece", em `~/.claude/statusline-segments.json`) vale mais, e é por ela que a Sessão volta. Os avisos na conversa em 80, 90 e 95% da sessão continuam. A barra do Claude Code no terminal não lê a ficha: só segue a escolha gravada |
| `inspector` | não | `true`: a página **Inspector** (o MCP Inspector oficial ligado ao controle externo do próprio app) existe sempre neste app, sem escolha da pessoa; é o que `paginaUnica` ou `abreEm` em `"inspector"` exigem. Sem o campo, o derivado com lateral oferece o Inspector como todo app da pessoa: módulo desligado, que se liga em Módulos › Adicionais com o Controle externo (MCP) |
| `extensao` | não | o app traz uma página própria: `{ "api": 1, "rotulo": "<texto do botão, até 30 caracteres>" }`, mais `"icone"` (um emoji ou símbolo, para o botão e a aba) e `"dica"` (o texto que aparece ao parar o mouse no botão, até 160 caracteres), os dois opcionais. Exige a pasta `codigo/` (e a pasta exige o campo). Ver [Página própria](#página-própria-extensão) |
| `modulos` | não | o produto de módulos fixo do app (`meu-bot-<nome>`): a página Módulos baixa o repositório dele |
| `addon` | não | o add-on do catálogo que é a razão do app. Junto com `maquinaFixa` (e sendo um add-on pago, com licença), o app tem o **portão do add-on**: enquanto ele não está liberado na máquina, a janela mostra a tela de bloqueio com a oferta ("Assinar · R$ …/mês" pelo preço do catálogo do ambiente, "Liberar nesta máquina" quando a conta já tem o add-on, "Conferir minha conta" quando ele não está à venda pelo app) no lugar da lateral, da conversa e do terminal, e o main recusa a conversa e o terminal por baixo; liberou, a tela some sozinha |
| `releases` | não | `"dono/repositório"` do GitHub, público, onde saem as releases do app; é lá que o atualizador dele procura. Sem o campo, procura no repositório do core |
| `windows` | não | `true`: o app **também sai para Windows** (instalador x64, `<nome>-<versão>-x64-setup.exe`, na mesma release do Mac). Exige o `assets/icon.ico` no repositório do derivado, ao lado do `.icns`. No Windows o app é o cliente de uma máquina remota, como o do core, e instala em `%LOCALAPPDATA%\Programs\<nome>`, ao lado dos outros |
| `estavel` | não | o produto **também tem o app estável**: `{ "portaLocal": …, "portaWsl": …, "portaMcp": … }`, as três portas dele (diferentes das do app de teste, para os dois abrirem juntos). Exige que o app de teste se chame `<nome>-staging` com bundle id `….staging`, e o ícone `assets/icon-estavel.icns` ao lado do `icon.icns`. Ver [App estável](#app-estável) |
| `descricao` | não | uma frase, até 300 caracteres |

Campo que não está na tabela é recusado, para um nome trocado não passar calado. Um derivado é sempre um app da pessoa:
as capacidades são as do meu-bot, e a ficha não liga nada de administração. A validação é `parseFichaExterna`
(`src/main/app/variant-core.ts`); o teste do contrato é `scripts/tests/derivado-core.test.mjs`.

### Páginas que podem sair (`semPaginas`)

A lista mora em `src/shared/sem-paginas.ts` (`PAGINAS_ESCONDIVEIS`); o teste `scripts/tests/sem-paginas.test.mjs` a cruza com a lateral.

| id | Na tela | O que sai com ele |
|---|---|---|
| `tutoriais` | Tutoriais | a linha, a página com a lista e os itens de tutorial da paleta. Os guias que o próprio app abre (o login do Claude Code) seguem abrindo. Só numa ficha sem o campo `tutoriais` |
| `acervo` | Acervo | a linha, a página das skills e o item da paleta |
| `conta-google` | Conta Google | a linha e a página da Conta Google **da máquina** (Gmail, Agenda, planilhas, backup no Drive). O login da conta meu-bot do app não passa por ela e segue igual. Pede `gmail` junto |
| `gmail` | E-mail | a linha, a página dos e-mails e o item da paleta |
| `computador` | Computador | a linha e a página da tela do computador do bot |
| `modulos` | Módulos | a linha, a página e a página de cada módulo. Só numa ficha sem o campo `modulos` |
| `navegador` | Navegador | a linha, a página, os itens da paleta e o Navegador pedido de fora (controle externo, link de outra tela) |
| `whatsapp` | WhatsApp (linha do grupo Agente) | a linha de estado e a contagem dela no resumo "N de N prontos", o diálogo de pareamento, o item da paleta, o alternador meu-bot/WhatsApp da lista e o botão dele ao lado da caixa de mensagem, as conversas e grupos em aba, e a consulta do estado do WhatsApp na máquina (o app não a faz mais) |
| `modo-gratis` | Modo grátis (linha "Ollama" do grupo Agente) | a linha de estado e a contagem dela no resumo "N de N prontos", a opção "Modo grátis" do menu de modos e o item dela na paleta, o tutorial 16 e a oferta da primeira abertura ("Não tenho nenhuma"), o botão "Usar o modo grátis" do seletor e a consulta ao Ollama na máquina (o app não a faz mais). O main recusa o turno de uma conversa que tenha ficado no `ollama-local`. Só numa ficha cujo campo `tutoriais` não peça o `ollama-local` |

Para uma página nova poder sair, acrescente a linha dela em `PAGINAS_ESCONDIVEIS`: quem abre páginas já pergunta a `paginaDoApp` (`openPage`, `activatePage` e `splitOn`, em `src/renderer/app/paginas.ts`).

## App estável


Um produto tem dois apps, como o meu-bot: o de teste (`meu-bot-<nome>-staging`) e o estável (`meu-bot-<nome>`). Os dois
saem **de uma ficha só**, a do app de teste. Com o bloco `estavel`, o core gera a ficha do estável (`fichaEstavelDe`,
em `src/main/app/variant-core.ts`), do mesmo jeito que o meu-bot-staging sai do meu-bot:

| | app de teste | app estável |
|---|---|---|
| nome, pasta de dados, deep link | `meu-bot-<nome>-staging` | `meu-bot-<nome>` |
| bundle id | `local.meu-bot-<nome>.staging` | `local.meu-bot-<nome>` |
| portas | as da ficha | as do bloco `estavel` |
| ícone | `assets/icon.icns` | `assets/icon-estavel.icns` |
| `herdaDe` | o da ficha | `"meu-bot"` se o de teste herda do `meu-bot-staging`; senão `null` |
| conta e licença | servidor de contas de teste | servidor de contas de produção |
| atualização | releases de teste (`vX.Y.Z-staging.N`) | a release estável mais nova (`vX.Y.Z`) |
| Windows | com `"windows": true` | o mesmo da ficha de teste (desde 9 dez 2026; precisa do `assets/icon-estavel.ico`) |

As páginas (`abreEm`, `paginaUnica`, `soEsteMac`, `extensao`, `modulos`, `addon`) e o repositório das releases são os
mesmos. O nome do estável só pode ser o de um add-on do catálogo quando é o add-on **dele** (o campo `addon` da ficha):
o app `meu-bot-video` é o app do add-on `meu-bot-video`.

Empacotar o estável à mão, para ver: `npm run dist -- --produto <pasta> --canal estavel`.

## Empacotar

De dentro de um checkout do core:

```bash
npm run dist -- --produto <pasta do repositório do derivado>
```

Faz o build, valida a ficha, empacota com o nome, o bundle id e o ícone dela, assina e instala em `~/Applications`.
Ficha recusada sai com o motivo e não empacota.

A ficha vai **dentro do asar** (`dist/main/app/produto-embutido.json`), não num arquivo solto em `Resources/`: a
integridade do asar a cobre. Ao abrir, o app a lê, registra o produto e passa a ser a variante `"derivado"`
(`src/main/app/variant.ts`); o `variant.json` de um derivado só diz `{"variant":"derivado"}`.

Em desenvolvimento: `MEU_BOT_PRODUTO=<pasta do derivado> npm start`.

Para Windows (ficha com `"windows": true`): `npm run dist -- --produto <pasta> --plataforma win32` deixa o instalador
em `out/<nome>-<versão>-x64-setup.exe`, feito neste Mac. A prova num Windows de verdade é o workflow "Windows" com
`-f derivado=true` (skill `windows`).

## Página própria (extensão)

Um derivado pode trazer **uma** página dele: um botão na lateral, uma aba, e código que roda no processo principal e
na janela. É o ponto de extensão do core. O contrato tem versão (`DERIVADO_API`, hoje `1`, em
`src/main/app/variant-core.ts`): a ficha diz para qual foi escrita, e o core recusa a que pede outra ("este core fala a
API 1 de extensão; a ficha pede 2"), em vez de abrir um app com a página quebrada.

### Na ficha

```json
"extensao": { "api": 1, "rotulo": "Exemplo", "icone": "🧪", "dica": "Exemplo: o que a página faz, numa frase" },
"abreEm": "extensao"
```

| campo | obrigatório | o que é |
|---|---|---|
| `api` | sim | a versão do contrato para a qual o código foi escrito (hoje `1`) |
| `rotulo` | sim | o texto do botão da lateral: 1 a 30 caracteres, uma linha |
| `icone` | não | o glifo do botão e da aba: um emoji ou símbolo, até 8 caracteres, sem espaço, `<`, `>`, aspas nem barra invertida. Sem ele, o ✦ |
| `dica` | não | o texto que aparece ao parar o mouse no botão (o `title`): 1 a 160 caracteres, uma linha. Sem ela, o próprio rótulo |

O título da aba é o que o código passa ao `definePage`. O ícone e a dica entram na tela como texto (o `textContent` do
botão, a propriedade `title` e uma variável de CSS para a aba), nunca como HTML.

A página tem id fixo, `extensao`: é com ele que o alfinete (📌), o `abreEm` e a ferramenta `pagina_abrir` do controle
externo a abrem. Nas capacidades do app vira `caps.extensao = { rotulo, icone, dica }` (os dois últimos `null` quando a
ficha não os traz); em todo app da tabela `caps.extensao` é `null`.

### Os arquivos

Em `codigo/`, dois arquivos de entrada:

```ts
// codigo/main.ts: processo principal
import type { AtivarExtensao } from "meu-bot/extensao-main";
export const ativar: AtivarExtensao = (api) => {
  api.canal("eco", async (payload) => payload);
  return { encerrar: () => {} };
};
```

```ts
// codigo/pagina.ts: janela
import type { MontarExtensao } from "meu-bot/extensao-pagina";
export const montar: MontarExtensao = (api) => {
  const painel = document.createElement("section");
  painel.hidden = true;
  api.panelsEl.append(painel);
  const page = api.definePage("extensao", "Exemplo", painel, () => { /* pinta o painel */ });
  return { open: () => api.openPage(page) };
};
```

Um exemplo inteiro, que os testes do core compilam e carregam, está em `scripts/tests/fixtures/derivado-exemplo/`.

**Mais arquivos.** Os dois de entrada podem importar outros `.ts` da própria pasta `codigo/` (subpastas inclusive), por
caminho relativo, e esses podem importar outros:

```ts
// codigo/pagina.ts
import { zoomDaPagina } from "./zoom.js";
```

- **Escreva o import com `.js` no fim**, dos dois lados, mesmo o arquivo sendo `zoom.ts` (é como o core escreve os
  dele). Na janela é obrigatório: o compilado é um módulo ES carregado pelo navegador, que não adivinha a extensão, e
  o core recusa o import sem ela. No processo principal (CommonJS) funciona com e sem.
- **Cada lado leva só o que a entrada dele alcança.** Um arquivo importado pelos dois lados é compilado duas vezes,
  uma em cada formato, com os tipos de cada lado: só serve aos dois o que é puro (sem Node e sem DOM). Um arquivo que
  ninguém importa não é compilado e não vai para o app.
- **Ninguém sai de `codigo/`**: um import com `../` que aponte para fora da pasta é recusado.
- No processo principal, `codigo/index.ts` não pode existir e nenhum arquivo importa o `main.ts`: o `main.ts`
  compilado é o `index.js` que o app carrega.

É assim que a lógica pura de uma página ganha arquivo e teste próprios: o teste do derivado chama o `compilarCodigo`
de `scripts/derivado-codigo.mjs` para uma pasta temporária e importa o JavaScript de lá.

**O que `ativar` recebe** (`ExtensaoMainApi`, em `src/shared/ipc/derivado.ts`):

| o quê | para quê |
|---|---|
| `pastaDados` | pasta só da extensão, dentro dos dados do app (`<dados>/extensao`); o core não a cria |
| `log(linha)` | uma linha no log do app |
| `acharNode()` | o caminho do `node` deste computador, ou `null` |
| `controleRemoto.garantir()` | liga o controle externo (MCP) do app se ainda não está de pé; devolve `{ ok: true, porta, token, url }` ou `{ ok: false, erro }` |
| `canal(nome, handler)` | registra um canal que a página chama; nome `^[a-z][a-z0-9-]{0,40}$`, uma vez só, e só durante o `ativar` |
| `webview({ particao, urlPermitida })` | declara o único `<webview>` da página: partição `ext-<nome>` (sempre em memória) e a URL que ele pode carregar |

Devolve `{ encerrar() }`, chamado ao sair do app. O `ativar` não inicia nada (processo, timer, servidor) que o
`encerrar` devolvido não pare: se a ativação falhar depois de ele devolver, o core chama esse `encerrar` na hora; se ele
não devolver `{ encerrar }`, a extensão conta como não carregada e não há por onde parar o que ficou de pé. O que demora
ou pode falhar fica para um canal, chamado quando a página abre.

**O que `montar` recebe** (`ExtensaoPaginaApi`, em `src/renderer/extensao/api.ts`): `panelsEl`, `definePage` (só com o
id `"extensao"`, uma vez), `openPage`, `invocar(nome, payload)` (chama um canal do `ativar`), `zoomFactorNow()` e
`aoMudarZoom(ouvinte)`. Devolve `{ open() }`.

A página não traz CSS: ela usa as classes do app (`acervo-panel` no painel, `btn`, `hint`, as da página Computador
para um `<webview>` que ocupa o painel…). Essas classes não têm versão no contrato; quem muda uma delas no core confere
os derivados que têm página.

A página fala com o processo principal por um canal IPC só, `ext:invoke`, que leva `{ nome, payload }` e despacha para
o handler registrado. Sem extensão no app, ou com um nome que ela não registrou, o canal recusa. O payload chega cru
ao handler: validar é dele.

O `<webview>` declarado tem as proteções do Inspector: sem preload, em sandbox, sem `nodeIntegration`; só anexa na
partição declarada e com URL http(s) que `urlPermitida` aceita; depois de carregar, só navega dentro da origem em que
está; link `https` para fora abre no navegador do sistema.

### O que é proibido

- Importar qualquer coisa do core em tempo de execução. Só `import type` dos dois nomes do contrato
  (`meu-bot/extensao-main`, `meu-bot/extensao-pagina`); o resto chega por argumento. Fora os arquivos da própria
  `codigo/`, no processo principal entram só os módulos do Node, com o prefixo (`node:fs`, `node:child_process`…); na
  janela, mais nada. `import()` dinâmico não é aceito em nenhum dos dois.
- Dependências npm próprias: `package.json` e `node_modules` em `codigo/`, ou em qualquer subpasta dela, recusam o
  empacotamento.
- Preload, canal IPC com nome próprio e mais de uma página ou de um `<webview>`: não existem no contrato.
- Link simbólico em `codigo/` (a pasta, um arquivo ou uma subpasta) e import que sai dela: o que se compila é o que
  está no commit.
- `extensao` na ficha sem `codigo/`, ou `codigo/` sem `extensao`: recusa.

Se a página precisa de algo que a API não dá, a melhoria entra no core, para todos (a regra do começo deste guia).

Essas regras conferem o contrato; **não são uma caixa de areia**. O `codigo/main.ts` roda no processo principal, com
os poderes do app. O que protege quem instala é a leitura do código: **código de derivado só é empacotado para
release no commit que o dono do Mac da release leu e aprovou** (a regra do commit aprovado, `recusaCommitDoDerivado`
em `scripts/release-core.mjs`). Num checkout do core em que essa regra ainda não entrou, o `scripts/package.mjs`
recusa empacotar com `--versao` (uma release) um derivado que tem `codigo/`.

### Como o código chega ao app

Não há plugin solto: os fuses do app só deixam carregar código de dentro do asar, e a integridade do asar o cobre. Por
isso é o **core** que compila o código do derivado, no empacotamento (`scripts/derivado-codigo.mjs`, chamado pelo
`scripts/package.mjs` quando `--produto <pasta>` tem `codigo/`):

- os `.ts` de `codigo/` são copiados para uma pasta temporária e compilados com o `tsc` e o rigor do core, uma vez
  por lado; nada é escrito em `src/` nem no repositório do derivado;
- saem `dist/main/derivado/` (CommonJS; a entrada é `index.js`, o `main.ts` compilado) e `dist/renderer/derivado/`
  (módulos ES; a entrada é `pagina.js`), cada pasta com os arquivos que a entrada dela importa, e vão no asar;
- as duas pastas são apagadas antes de empacotar **qualquer** app e de novo ao terminar, como a ficha embutida: o
  código de um derivado nunca vai no pacote de outro.

Ao abrir, o app com `extensao` na ficha carrega o `index.js` e chama `ativar` (`src/main/extensao/extensao.ts`); a
janela importa o `pagina.js` e chama `montar` (`src/renderer/extensao/extensao.ts`). Código que falta, que lança ao
carregar ou ao ativar fica no log, e **o app abre sem a página**: a extensão não derruba o app.

Em desenvolvimento, depois do `npm run build` (que apaga `dist/`):

```bash
node scripts/derivado-codigo.mjs <pasta do derivado>
MEU_BOT_PRODUTO=<pasta do derivado> npm start
```

O teste do contrato é `scripts/tests/derivado-extensao.test.mjs`.

## Atualização

O atualizador de um derivado consulta as releases do repositório da ficha (`releases`), com as mesmas regras do core:
tag `vX.Y.Z-staging.N`, asset `<nome>-<versão>-<arch>.zip` com o `.sig` ao lado. A confiança não muda com o
repositório: o zip tem de passar pela assinatura Ed25519 do core (`UPDATE_PUBLIC_KEYS`), ter o mesmo bundle id do app
aberto e ser assinado com o Developer ID do time. Publicar num repositório não basta para um app aceitar o que está lá.

## Release

A release de um derivado é automática e roda no Mac que publica o core (a chave da release e o Developer ID estão no
Chaveiro dele). Depois de cada release staging do core, o agente (`scripts/release-auto.mjs`) chama
`scripts/release-derivados.mjs`, que para cada derivado da lista:

1. leva o clone ao ramo padrão do repositório do derivado e valida a ficha;
2. confere que a ficha manda procurar as releases no mesmo repositório onde vai publicar (`releases`);
3. empacota contra o core recém-publicado, com a **mesma versão** dele (`X.Y.Z-staging.N`), assina, notariza, zipa e
   assina o zip com a chave da release;
4. com `"windows": true` na ficha, gera também o instalador do Windows e o assina com a mesma chave; se ele falhar,
   o derivado não sai nessa rodada (Mac e Windows nunca ficam em versões diferentes);
5. monta o instalador do Mac, `<nome>-<versão>-<arch>.dmg` (janela de arrastar para Aplicativos, assinado e
   notarizado como o do meu-bot): é o arquivo que o site entrega em `/download/<nome>`; o atualizador segue no `.zip`;
6. publica com `gh release create -R <repositório do derivado>`: o `.zip`, o `.dmg`, o instalador do Windows quando
   houver, e os `.sig` (do `.zip` e do instalador do Windows).

A lista fica **fora do repositório do core**, em `~/Library/Application Support/meu-bot-release/derivados.json`:

```json
[ { "repo": "dono/meu-bot-x", "pasta": "/caminho/do/clone/do/derivado" } ]
```

- A pasta é um clone só do agente; mudança local nele é recusada.
- O que já foi publicado é pulado: rodar de novo não repete nada.
- A falha de um derivado não impede os outros nem desfaz a staging do core; o Mac avisa uma vez por versão.
- **Um derivado não fica para trás:** enquanto a versão dele não alcança a staging do core, o agente tenta de novo a
  cada rodada (10 min), sem esperar a próxima staging. Com tudo em dia a rodada só confere as tags: não empacota nem
  pede a chave. O aviso de falha diz a causa (a última linha de erro do script). A nova tentativa só roda com o
  worktree da release no commit da staging: se um merge novo entrou no `main`, quem refaz os derivados é a staging
  seguinte, que sai em 10 minutos.
- **Uma mudança no core não quebra a ficha de um derivado calada:** `scripts/tests/derivado-core.test.mjs` guarda as
  fichas já publicadas e falha na PR do core que as recusaria. Ao publicar um derivado novo com um campo que nenhuma
  ficha guardada usa, acrescente a ficha dele a esse teste.
- **Campo novo na ficha são duas PRs, nesta ordem:** a do core, com o campo, e só depois a da ficha. Quem valida a ficha
  é o core compilado no worktree da release, e ele recusa campo que não conhece ("campo desconhecido"): a ficha que entra
  antes deixa o derivado sem sair e avisa o dono. A da ficha espera em rascunho até a staging do core com o campo
  começar (a linha `=== staging` do log, com o commit dele); entrando enquanto o core é empacotado, o derivado já sai
  com o campo na mesma rodada.
- Uma mudança só na ficha do derivado sai na próxima staging do core, ou à mão:
  `node scripts/release-derivados.mjs --versao <versão staging já publicada do core>` não republica a mesma tag, então
  espere a próxima.
- `node scripts/release-derivados.mjs --conferir` diz o que publicaria, sem empacotar, sem pedir a chave e sem publicar.

### Release estável

O app estável de um derivado sai **junto com a estável do core**, pela mesma regra (24 h de staging e a saúde
conferida, ou o "aprovado" do usuário): quando o agente promove o core, chama
`node scripts/release-derivados.mjs --estavel`, que para cada derivado da lista com o bloco `estavel` empacota o app
estável no commit promovido, com a versão `X.Y.Z` do core, assina, notariza e publica a tag `vX.Y.Z` no repositório do
derivado como a release mais nova (`--latest`; as de teste continuam `--prerelease`, e o atualizador de cada app só vê
as do canal dele). Derivado sem o bloco é pulado.

- O script só publica do commit que tem a tag `vX.Y.Z`; fora dele, recusa. Quem leva o worktree até lá é o agente.
- **A estável promovida à mão também chega aos derivados.** A cada rodada sem nada a fazer no core, o agente pergunta
  (`--estavel --conferir --versao X.Y.Z`, sem chave) se o repositório de cada derivado já tem a estável mais nova do
  core. Se falta, leva o worktree ao commit da tag, publica e volta para o `origin/main`. Antes ele só publicava logo
  depois da própria promoção: com o "aprovado" dado à mão o passo era pulado, o PR da base levava o `main` adiante e
  os derivados ficavam na estável anterior, sem aviso (foi assim na 1.12.0, na 1.13.0 e na 1.15.0).
- A falha não desfaz a estável do core: o Mac avisa uma vez por versão, com a causa e o comando para repetir, e o
  agente tenta de novo em 1 h.
- `node scripts/release-derivados.mjs --estavel --conferir --versao X.Y.Z` diz o que publicaria, sem publicar.
- O estável fala com o servidor de contas de produção: o add-on dele precisa estar à venda (ou liberado) lá antes de
  alguém de fora usar.

### Commit aprovado

Quem tem permissão de escrita no repositório de um derivado listado faz o Mac publicar um app assinado com o que está
lá. Para um derivado **só de ficha e ícone** isso é pouco: a ficha escolhe nome, portas e páginas do core, não traz
código. Proteja o ramo padrão do repositório e pronto.

Um derivado que traz **código próprio** (a pasta `codigo/`) é outra coisa: esse código é compilado, assinado com o
Developer ID e distribuído por atualização automática. Por isso ele só sai do commit que o dono do Mac leu e aprovou,
escrito na lista:

```json
[ { "repo": "dono/meu-bot-x", "pasta": "/caminho/do/clone", "commit": "<o hash inteiro do commit aprovado>" } ]
```

- Com `commit`, o agente empacota exatamente esse commit, não o ramo padrão. Código novo no repositório fica esperando.
- Derivado com `codigo/` e sem `commit` na lista é recusado, e a mensagem já traz a linha a escrever.
- Aprovar uma versão nova do código é ler o diff no repositório do derivado e trocar o hash na lista.

## Conferir

- A ferramenta `app` do controle externo devolve o nome do derivado e `variante: "derivado"`.
- A lista de ferramentas do controle externo (MCP) do derivado sai da ficha dele, sem mexer no core: tirar o Navegador
  em `semPaginas` tira as `nav_*`; `maquinaFixa` deixa o `janela_abrir` sem argumento e o `app` só com essa máquina;
  `ponteLocal` traz o `ponte_estado`; `paginaUnica` tira o terminal e a tela dividida; e o `pagina_abrir` oferece só
  as páginas que o app tem. Um app enxuto é uma ficha enxuta (docs/guia/app.md, "A lista segue o app").
- `npx asar list <App>.app/Contents/Resources/app.asar | grep produto-embutido.json` acha a ficha.
- Com página própria: o mesmo `asar list` com `grep /derivado/` mostra `dist/main/derivado/index.js` e
  `dist/renderer/derivado/pagina.js` (e os arquivos que eles importam), e o log do app traz
  `[extensão] ativa: canais …`.
