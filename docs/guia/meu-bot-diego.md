# meu-bot-diego: produtos de módulos (whitelabel)

> Parte do diário técnico do meu-bot. Índice: [../GUIA.md](../GUIA.md).

## A ideia

Um **produto** é um meu-bot para uma pessoa ou um nicho (`meu-bot-<nome>`, o add-on na licença). Cada produto tem um
**repositório de módulos** (`https://github.com/diegofornalha/<produto>.git`, ou a URL de Configurações). Cada módulo traz
o que liga o serviço no agente da máquina (MCP, regras do turno) e a **ficha** que a página Módulos mostra. O app não leva
módulo nenhum dentro: baixa o repositório com git. Um nicho novo é um repositório de módulos novo e, se tiver app
próprio, um app derivado no repositório dele ([derivados.md](derivados.md)); nada disso entra na tabela do core.

O produto `meu-bot-diego` nasceu com um app, o `meu-bot-diego-staging`, um **derivado** com a ficha e o ícone em
`github.com/diegofornalha/meu-bot-diego-app`. O app foi **aposentado em 29 dez 2026** (decisão do dono: app próprio só
para o que é produto, [../PRODUTO.md](../PRODUTO.md)); ele deixou de ser publicado e o repositório dele fica arquivado.
Os módulos continuam no `meu-bot-diego` (privado). O que este arquivo conta do app, daqui para baixo, é história.

O produto não depende mais desse app: o add-on `meu-bot-diego` está com `modulos: true` no catálogo
(`ADDONS`, `src/main/app/variant-core.ts`), e com ele na licença da máquina o cartão "Módulos do Diego" aparece na
página Módulos de qualquer app de cliente (meu-bot, meu-bot-staging e, depois do produto fixo, o Claude Code
Compartilhado). O "Meus módulos" não serve para ele: o repositório tem dois módulos, e importar pelo link aceita um só.
Quem vê o cartão sem acesso git ao repositório privado lê "sem acesso aos módulos".

## Como o app pega os módulos (`src/main/modulos/`)

- `modulos-fonte-core.ts` (puro): URL válida (só https, ssh:// e git@; nunca opção nem `ext::`/`file://`), `git clone
  --depth 1` na primeira vez e `git pull --ff-only` depois, com as credenciais do usuário e sem prompt
  (`ambienteGit`). Sem acesso, a página só diz "sem acesso aos módulos"; sem rede, mostra os já baixados.
- `modulos.ts` (IO): a cópia fica em `<userData>/modulos-fonte/<produto>` e a origem em `<produto>.json`. Liga, desliga,
  grava credenciais e opções na máquina por SSH (contrato abaixo), testa a conexão e guarda o último teste no Mac
  (`<userData>/modulos-testes.json`, 0600). O seletor confere o repositório e reinstala os módulos ligados que
  subiram de versão.
- `backend-colima/modulos.js` (na máquina): monta os MCPs e as regras de cada turno a partir do `turno.json` de cada
  módulo ligado, trocando `${VAR}` pelas credenciais só no arquivo do turno (0600).
  O `turno.json` também aceita `bloqueadas` (backend 1.18.13): uma lista de nomes de ferramenta do Claude Code
  (`"Bash"`, `"Write"`, `"mcp__servidor__ferramenta"`; nome inteiro, sem padrão com parênteses, até 40 por módulo)
  que saem do turno dos perfis do módulo. O backend une as listas dos módulos ligados daquele perfil à do nível do
  WhatsApp e passa tudo em `--disallowedTools`. É para o módulo cujo trabalho acontece fora da máquina (o
  `claude-code` do meu-bot-compartilhado age no computador da pessoa por um MCP de SSH e não pode gravar na VPS).
  E `mcpPorPerfil` (backend 1.18.40), `{ "agente": { … }, "whatsapp": { … } }`: cada MCP só entra no turno do lugar
  dele; os do WhatsApp, só com o agente no nível "age". É o que o módulo `mcp` (repositório meu-bot-mcp) usa para os
  servidores que a pessoa adiciona. Esse módulo vem com o Pro (`MODULOS_DO_PRO`, `licenca.js`): instalar é livre, mas
  sem o Pro em vigor, período de teste incluído, nada dele chega ao agente. A página dele pergunta isso em
  `GET /v1/meu-bot/modulo-acesso?produto=…`, com a chave do `modulos/backend.json`:
  `{ liberado, teste, ate, nivelWhatsapp }`.
- **Módulo Conexões (backend 1.18.48):** o `conexoes` (repositório meu-bot-conexoes, porta 8893) guarda um catálogo de
  serviços recomendados por MCP (Notion, Linear, Sentry…), faz o login de cada um pelo navegador e importa o que a
  pessoa já tem no Claude Code, no Claude Desktop, no Cursor, no Codex e no OpenCode. Também vem com o Pro
  (`MODULOS_DO_PRO`). São três coisas com "MCP" no nome, e nenhuma é a outra: no **Controle externo (MCP)** o app é o
  servidor e o Claude Code da pessoa é o cliente; no **módulo MCP** a pessoa cadastra à mão um servidor, por comando ou
  URL, para o chat ou o WhatsApp; no **Conexões** o agente é o cliente de serviços de terceiros, só por URL e só no chat
  (`perfis: ["agente"]`, `mcp` simples). O login OAuth é feito pelo módulo (descoberta, registro do cliente, PKCE e
  renovação, `conexoes/oauth.mjs`), e não pelo `claude mcp login`: a CLI guarda o token por `CLAUDE_CONFIG_DIR`, e no
  rodízio de contas cada conta tem a sua pasta, então o login valeria para uma só. O token fica no
  `modulos/conexoes.env`, o `turno.json` o cita por `${VAR}`, e o módulo o renova antes de vencer; o backend lê os dois
  no começo de cada turno, por isso um turno de mais de uma hora pode ver o token vencer no meio.
- **Tarefa de um módulo (backend 1.18.42):** `POST /v1/meu-bot/tarefa`, com a mesma chave, `{ produto, tarefa, texto }` →
  `{ texto }` (`backend-colima/modulo-tarefa.js`). É o módulo `agenda` (repositório meu-bot-agenda) que a usa: o turno
  sai no perfil oculto `tarefa`, com os poderes e os módulos do agente, menos a própria agenda (`semModulo`), para uma
  tarefa não criar outras. Só vale para o produto da Agenda, com o Pro ou o teste grátis em vigor, conferido a
  cada execução, e uma tarefa por vez na máquina (`429 ocupado`). A resposta só chega no fim, e o turno pode levar até
  2 h: quem chama não pode desistir antes (o `fetch` do Node desiste em 5 min). Fechar a conexão encerra o turno.
- **Um módulo por agente (backend 1.18.46):** Claude Code (`meu-bot-claude`), Codex (`meu-bot-codex`) e Muse Code
  (`meu-bot-muse`) valem em qualquer plano (`MODULOS_LIVRES`, `licenca.js`), com a conta ou a chave de API da própria
  pessoa. Não são add-ons nem servem ao Compartilhado, onde a conta é do admin. O do Claude não tem `turno.json`: ele
  põe a chave no `apiKeyHelper` do `~/.claude/settings.json`, e o backend a reconhece (`contas-claude.js › porChave`,
  ver [agente.md](agente.md)). Os outros dois trazem um motor de IA, abaixo.
- **Motor de IA de um módulo (24 nov):** um módulo pode trazer um modelo a mais para o agente. O contrato, a regra
  da reserva, a chave e o exemplo do Grok estão na seção "Motor de IA trazido por módulo", abaixo.

## Contrato do `modulos.json`

`{ produto: "meu-bot-<nome>", modulos: [ … ] }`. Cada módulo:

| campo | o que é |
|---|---|
| `id`, `rotulo`, `descricao`, `versao` (x.y.z) | identidade; subir a versão faz o seletor reinstalar onde está ligado |
| `pasta`, `instalar`, `desinstalar` | scripts na pasta (padrão `instalar.sh`/`desinstalar.sh`), rodados na máquina com `MODULO_ID`, `MODULO_DIR`, `MODULO_ENV`, `MODULO_OPCOES`, `MODULO_PRODUTO`, `MODULO_VERSAO` |
| `credenciais` | `{chave, rotulo, ajuda}`: coladas no app, gravadas em `~/.config/meu-bot/modulos/<id>.env` (0600), nunca voltam |
| `opcoes` | `{chave, rotulo, tipo: texto|numero|booleano, padrao, ajuda}`: salvar com o módulo ligado roda o instalador de novo |
| `gateways`, `requisitos` | só nesses motores do WhatsApp; avisos do que a máquina precisa |
| `requer` | ids dos módulos que este usa (`["video-generativo"]`, até 10): ao ligar, o app liga antes os que estão desligados, na ordem; requerido que a máquina não tem, ou ciclo, é erro com a frase |
| `repo`, `commit` (agregador) | no lugar de `pasta`: `{ "repo": "<url>", "commit"?: "<40 hex>", "id"?: "<id>" }`. O app baixa o repositório do módulo (o `modulos.json` dele com um módulo só) para `<userData>/modulos-fonte/repos/<dono-nome-commit>`, com o mesmo código do importar pelo link. A URL segue a regra das fontes (`repoValido`: https, ssh:// ou git@host:caminho; nunca `file://` nem pasta local). Sem `commit`, vale o último, conferido a cada "Atualizar módulos". Um produto pode misturar entradas com `pasta` e com `repo` |
| `categoria`, `exemplos` | a ficha: categoria e os pedidos de "O que dá para pedir" (vão ao chat do agente) |
| `guia` | `{ paraQue, cuidados: [], texto: [], completo }`: o link do guia completo só vale https |
| `testar` | script de teste (`testar.sh`): imprime `ferramenta\t<nome>\t<descrição>` por ferramenta e termina com `teste=ok` ou `teste=erro <motivo>` |
| `passos` | primeiros passos: `{ id, titulo, texto, conclui, botao, pergunta }`; `conclui` = `credenciais`, `ligado`, `testado`, `opcao:<chave>` ou `manual` |
| `pagina` | página própria (opcional): `{ rotulo, porta, caminho }`. O instalador sobe um serviço web **só em `127.0.0.1:<porta>`** (1024–65535); o app abre um forward SSH até ela e mostra `<caminho>?token=<token>` num `<webview>` isolado (sem preload, sem IPC, só a origem do forward). Ao ligar, o app cria o token uma vez (0600) e passa o caminho do arquivo em `MODULO_PAGINA_TOKEN`; **o serviço recusa pedido sem o token** (pode guardá-lo num cookie `HttpOnly` depois do primeiro) |
| tema da página | a página tem **tema claro e escuro por `prefers-color-scheme`**: claro como padrão e as cores do escuro em `@media (prefers-color-scheme: dark)` (com `color-scheme: light`/`dark` no `:root`, para os controles nativos acompanharem). O app faz esse valor seguir o tema escolhido nele (Configurações › tema: claro, escuro ou o do sistema) pelo `nativeTheme.themeSource`, que vale em todo `<webview>`, inclusive neste, e troca ao vivo, sem recarregar. Página com cores fixas (só escura, ou só clara) fica destoando do app; não há outro sinal do tema: a página não lê `data-theme`, parâmetro na URL nem mensagem do app |
| ação da página | a página não fala com o app (sem preload nem IPC), exceto por `window.open("/__meu-bot/acao?acao=chat&texto=…")` na própria origem: o app só **preenche** a caixa do chat (até 500 caracteres) e quem envia é a pessoa. Também `acao=planilha&link=…&aba=…&tipo=<a-z>`: o app mostra um cartão acima da página e **só com o clique da pessoa** lê a planilha com a Conta Google e entrega as células ao módulo em `POST /__meu-bot/planilha` (`Authorization: Bearer <token>`, corpo `{valores, fonte, tipo, simular}`); o módulo responde `{mensagem, linhas?, podeImportar}` (prévia com `simular`, e importa sem). Lista fechada (`lerAcao`, `modulos-pagina-core.ts`); outra ação é recusada Também `acao=aba&caminho=/<tela>&titulo=<nome>`: o app abre outra tela da mesma página numa **aba nova** (ex.: o detalhe de uma etapa ao lado do painel), com o ID dela ao clicar na aba. O caminho é da própria página (começa com `/`; só letras, números e `-_./`, sem query), o nome tem até 40 caracteres e a aba se chama "<nome> · <rótulo da página>"; o mesmo caminho pedido de novo traz a aba para a frente; no máximo 6 abas por módulo e uma abertura por segundo. A página sabe que o app tem esta ação pela marca `MeuBotAbas/1` no fim do `navigator.userAgent`; sem a marca (app antigo), ela navega na própria aba. |

Tudo da ficha é texto puro, cortado nos limites: o repositório é de fora, então a página nunca o trata como HTML.

### Importar um módulo pelo link (Módulos › Meus módulos)

O repositório de um módulo é este mesmo `modulos.json` com **um** módulo só, mais a pasta dele. Em Módulos › Meus
módulos, cola-se o link (de qualquer dono: o fork de outra pessoa vale igual; também "dono/repo" e outros servidores
git). Este computador baixa o repositório e mostra a prévia (nome, descrição, requisitos, porta, versão, arquivos e
commit); "Instalar" grava `~/.local/share/meu-bot/modulos/<id>/origem.json` (`url`, `commit`, `em`, `origem: "link"`)
na máquina e liga o módulo pelo caminho de sempre, com as mesmas variáveis `MODULO_*`. Grátis, sem licença.

- **Atualizar:** baixa de novo e mostra o commit novo antes de trocar.
- **Remover:** roda o `desinstalar.sh`, apaga o `origem.json` e a cópia; opções, credenciais e os dados do produto
  (`~/.local/share/<produto>`) ficam.
- **Fork no lugar do original:** o mesmo `id` de um módulo que a máquina já tem (importado de outro repositório ou de um
  produto) aparece como "substitui o módulo X"; com a confirmação, o `desinstalar.sh` do antigo roda, os dados ficam e o
  `instalar.sh` do fork roda. O importado passa a valer no lugar do módulo do produto com o mesmo id.
- **Recusa:** a porta da página de **outro** módulo da máquina (o motivo aparece na prévia), repositório com mais de um
  módulo, sem o instalador, ou acima de 5000 arquivos / 300 MB.
- **Atalhos (symlinks):** os internos passam, como `modelo/lib -> ../lib` ou `historias/001/vendor -> ../../vendor` (o
  `meu-bot-video-biblia` tem 100 assim). Interno é relativo e, resolvido a partir da pasta do próprio atalho (passando
  pelos outros atalhos do caminho), continua dentro da raiz do repositório e fora da `.git`. Recusados, com o nome do
  atalho na frase: absoluto (`-> /Users/x/.ssh`), que escapa da raiz (`-> ../../..`, direto ou por outro atalho), em
  círculo (inclusive para a pasta que o contém: a cópia por SSH segue atalhos e não terminaria) e quebrado. A regra é
  `conferirAtalhos` (`modulos-importar-core.ts`) e roda no download (`garantirRepo`), então vale também para a entrada
  `repo` de um agregador e para a cópia refeita de um módulo já importado. No download, repositório com mais de 20000
  arquivos é recusado (`conferirCopia`): a lista para no limite e nenhum atalho pode ficar sem conferir. Neste Mac o instalador roda na própria cópia
  (os atalhos ficam); por SSH o `scp -r` copia o conteúdo do alvo no lugar do atalho. A importação de skill pelo link
  continua só com arquivos comuns (a conferência roda na máquina, em `find -type l`).
- **Pasta local** (`file://`, `/Users/...`) não é aceita: a regra das fontes (`repoValido`) recusa caminho local e
  transportes que o git executa. Para testar um fork, publique o branch (repositório privado funciona com o GitHub
  conectado neste computador) e cole o link.

## Motor de IA trazido por módulo (24 nov 2026)

No produto base só o Claude responde: a corrente de provedores da máquina (`providers.json`, ao lado do backend) nasce
só com o `agente` (#514, backend 1.18.8). Outro motor de IA entra por um módulo, que a pessoa liga e desliga na página Módulos. É o
lugar único desta regra; o mecanismo da corrente e do fallback está em [agente.md](agente.md).

### Como o motor chega ao agente

1. O instalador do módulo grava `provedores.json` na pasta do módulo na máquina
   (`~/.local/share/meu-bot/modulos/<id>/`), ao lado do `turno.json`.
2. Na subida do backend, `modulos.provedores` (`backend-colima/modulos.js`, backend 1.18.6 em diante) lê o
   `provedores.json` de cada módulo que tem a marca `ligado` e cujo `produto` (do `turno.json`) a licença da máquina
   libera (`licenca.moduloOk`). Até 8 entradas por módulo; cada uma ganha `modulo: <id>`.
3. `providers.load` junta essas entradas às do `providers.json` (parâmetro `extras`). O provedor de módulo não
   substitui um nome que a máquina já tem: o repetido é ignorado, com uma linha no log.
4. O `GET /v1/meu-bot/status` informa a corrente em `providers` (`name`, `type`, `available`, `reserva` e, quando há,
   `rotulo` e `modulo`). O app monta a lista de modelos a partir daí (`src/shared/modelos.ts`, #515): o motor aparece
   no menu de modos e na paleta com o `rotulo` que o módulo deu. Nenhum nome de provedor está escrito no app.
   No menu de modos os modelos ficam agrupados pelo `modulo` (`gruposDeAgentes`). O nome do grupo é o `rotulo` do
   manifesto, e o módulo ligado com página e `categoria: "Agente de IA"` aparece mesmo sem modelo, para a pessoa entrar.
   Com outro agente, o menu também escolhe o modelo das conversas novas da máquina (`padraoNoMenu`).
5. Do backend 1.18.46 em diante os provedores dos módulos são relidos a cada uso (`provedoresAgora`, `server.js`):
   ligar ou desligar um módulo vale na hora, e quem está respondendo termina. Antes disso eram lidos só na subida: por
   isso o instalador do Grok marca `ligado` ele mesmo e reinicia o backend.
   O motor servido em `127.0.0.1` recebe também o cabeçalho `X-Meu-Bot-Conversa` (o id da conversa do app), para
   retomar a sessão dele; um endereço de fora nunca o recebe.
6. Módulo desligado: o modelo some do status. Uma conversa que ainda o pede recebe `model_not_found` e o app refaz o
   turno no modelo padrão da máquina (`recuoDoTurno`).

### Contrato do `provedores.json`

Uma lista no formato do `providers.json` do backend. Cada entrada:

| campo | o que é |
|---|---|
| `name` | nome do modelo na máquina (`a-z`, `0-9` e hífen, até 41 caracteres); é o que a conversa pede e o que volta no `X-Provider` |
| `type` | só `"openai"` (endpoint compatível com OpenAI). Entrada de outro tipo é ignorada: um módulo não redefine os perfis do Claude |
| `base_url` | `http://` ou `https://`. Sem chave, o provedor só fica disponível se o endereço é local (`127.0.0.1`, `localhost`) |
| `model` | id do modelo no endpoint (padrão: o `name`) |
| `priority` | ordem na corrente (menor primeiro; padrão 100). O `agente` é 0 |
| `rotulo` | nome que a pessoa lê, até 60 caracteres (opcional; sem ele vale o `name`) |
| `reserva` | `true` = entra na corrente quando outro modelo falha. Ausente ou `false` = só responde quando escolhido |
| `key_env` | nome de uma credencial do próprio módulo (opcional; ver "De onde vem a chave") |
| `timeout_ms`, `description` | tempo sem resposta até desistir (padrão 120000) e texto livre |

O `turno.json` do módulo precisa existir com o `produto`; `perfis: []` serve para um módulo que só traz o motor e não
mexe no turno do agente.

### A regra da `reserva`

- Escolhido de propósito numa conversa, o motor do módulo responde sempre que está disponível.
- Ele só responde no lugar de OUTRO modelo (o Claude que falhou antes de produzir texto) se a entrada diz
  `reserva: true`. `providers.chain` monta a corrente com o modelo pedido e depois os disponíveis que aceitam ser
  reserva, por prioridade.
- A diferença para o `providers.json` da máquina: uma entrada de lá (o `ollama-local` do modo grátis, por exemplo)
  vale como reserva por padrão, como sempre foi; a de módulo, não.
- Reserva do tipo `openai` não tem as ferramentas do agente: o turno que cai nela é só texto.
- Sem reserva na corrente, uma falha do Claude vai ao cliente como erro. No WhatsApp pelo Hermes o contato não recebe
  o aviso de erro: o backend grava a marca `sem-claude.json`, avisa o dono e o plugin `meu-bot-pausa` (1.4.0) guarda
  as mensagens até o Claude voltar (#512, contorno #8 em [contornos.md](contornos.md)).

### De onde vem a chave

- A chave de um provedor de módulo só vem das credenciais do próprio módulo: `key_env` nomeia uma linha do
  `~/.config/meu-bot/modulos/<id>.env` (0600, gravado pelo app a partir das `credenciais` do `modulos.json`).
- Chave literal (`key`) no `provedores.json` é descartada, e `key_env` nunca é procurado no ambiente da máquina nem no
  `.env` do backend. Motivo: um módulo poderia nomear a variável de outro serviço e mandá-la no `Authorization` para o
  endereço dele (#513).
- Endpoint local dispensa chave. É o caso do Grok.

### O exemplo: o módulo do Grok (xAI)

Complemento `meu-bot-grok` (com licença; em `ADDONS`, `src/main/app/variant-core.ts`, com `modulos: true`, #516),
repositório privado `diegofornalha/meu-bot-grok`, módulo `grok`. No meu-bot-admin o complemento é liberado por máquina
em Suporte › Conta e licença. Com ele na licença, a página Módulos aparece no app e a pessoa liga o "Grok (xAI)".

O `instalar.sh` do módulo:

- confere a máquina: backend do meu-bot que lê `provedores.json`, systemd de usuário e python3. Faltando algo, sai
  com código diferente de zero e uma frase dizendo o quê;
- instala o Hermes 0.22.2 em `~/.local` se a máquina não o tem nessa versão;
- escreve `~/.config/systemd/user/meu-bot-xai-proxy.service` (`hermes proxy start --provider xai`, só em 127.0.0.1),
  na porta que o serviço já usa ou na primeira livre a partir de 8645, e liga o linger da conta;
- só habilita e inicia o serviço **com a xAI já logada** (módulo 1.0.1). Sem login o proxy sai na hora e o
  `Restart=always` viraria um laço de reinícios; o serviço fica parado e fora do boot até o login;
- grava na pasta do módulo o `provedores.json` (uma entrada: `grok-4`, `type: "openai"`, `priority: 1`, `base_url`
  no proxy local, `rotulo: "Grok (xAI)"`, `reserva` conforme a opção), o `turno.json`
  (`{ "produto": "meu-bot-grok", "perfis": [] }`) e uma cópia do `entrar.sh`;
- não reescreve o `providers.json` da máquina. Se houver nele um `grok-4` antigo (do instalador que vinha dentro do
  meu-bot), tira só essa entrada, com cópia em `providers.json.antes-do-modulo-grok`; as outras ficam;
- marca `ligado` e reinicia o backend.

**Login na xAI:** o contrato dos módulos não tem passo interativo, então o login é um comando que a pessoa roda no
terminal do app, na máquina: `bash ~/.local/share/meu-bot/modulos/grok/entrar.sh`. Ele mostra o link da xAI (código de
dispositivo), espera a aprovação no navegador, remove as credenciais antigas da xAI no Hermes (uma vencida na frente
derruba o proxy), anota a nova em `xai-credencial`, habilita o serviço e o liga. Nos primeiros passos do módulo, "Entrar
na sua conta da xAI" é marcado à mão ("Já entrei") e "Testar a conexão" (`testar.sh`) é o que confere: xAI logada e
proxy respondendo em `/v1/models`.

**Reserva do Claude:** a opção `reserva` do módulo ("Usar o Grok como reserva do Claude"), desligada de início. Salvar
a opção com o módulo ligado roda o instalador de novo, que regrava o `provedores.json` com `"reserva": true` e
reinicia o backend. Sem ela, o Grok só responde na conversa em que foi escolhido.

**O que o módulo deixa na máquina:**

| onde | o quê |
|---|---|
| `~/.local/share/meu-bot/modulos/grok/` | `ligado`, `provedores.json`, `turno.json`, `entrar.sh`, `opcoes.json` e, depois do login, `xai-credencial` |
| `~/.config/systemd/user/meu-bot-xai-proxy.service` | o proxy local da xAI (porta 8645 ou a primeira livre) |
| `~/.local` | o Hermes 0.22.2, se não havia |
| ao lado do `providers.json` do backend | `providers.json.antes-do-modulo-grok`, só se havia um `grok-4` antigo |
| `~/.meu-bot-install/modulo-grok/` | o stage: a cópia dos scripts que o app mandou |

**Desinstalar:** desligar o módulo na página Módulos roda o `desinstalar.sh`, que para e remove o serviço do proxy,
apaga `provedores.json`, `turno.json`, `xai-credencial`, `entrar.sh` e o stage, e reinicia o backend (o `grok-4` sai da
lista de modelos). Ficam: o Hermes (pode ser o motor do WhatsApp da conta), as opções do módulo e o `providers.json` da
máquina. O login da xAI só sai quando foi o `entrar.sh` do módulo que o fez; outro login fica, e o script diz como sair
(`hermes auth logout xai-oauth`).

**Máquina que tinha o Grok de antes, sem o módulo (#514, backend 1.18.8):** a cada instalação ou atualização do backend, o
`install.sh` (`tirar_grok_sem_modulo`) tira a entrada `grok-4` do `providers.json` (cópia em
`providers.json.antes-de-tirar-o-grok`, as outras entradas ficam) e para e remove `meu-bot-xai-proxy.service` e a
legada `hermes-xai-proxy.service`. Com `modulos/grok/ligado` na máquina, não toca em nada. O Hermes e a credencial da
xAI não saem. A reserva `grok/<id>` que o app gravou no `openclaw.json` de uma máquina também não é desfeita.

**Este Mac:** o módulo não cobre a máquina "Este Mac" (o `instalar.sh` exige systemd de usuário, numa máquina por
SSH), e o app não sobe mais o proxy da xAI no Mac. O que o app antigo deixou no `providers.json` local sai na subida
do backend local (`limparGrokHerdado`; detalhe em [agente.md](agente.md) › "Grok (xAI): virou módulo").

## A página Módulos

Lista em cartões (inicial, nome, categoria, situação) e, ao abrir um, a ficha: cabeçalho com a situação e **Testar
conexão**; **O que dá para pedir**; abas **Visão geral** (configurar e ligar, a conexão e o guia em resumo),
**Ferramentas** (do último teste), **Guia** e **Primeiros passos** (concluídos pelo estado ou à mão, por máquina); e a
coluna **Detalhes** (situação, categoria, versão, acesso, onde roda, identificador e origem).

Desde 19 dez 2026 (desenho do dono) a lista é uma vitrine: o topo com "Atualizar módulos" e "Ver o Marketplace" ao
lado do título, a faixa **Para quem cria** (o convite, os três passos e o × que a fecha neste app, guardado em
`localStorage`), cada produto e "Meus módulos" num cartão, o repositório e o commit em destaque na linha de origem, e o
guia **Como criar um módulo**, uma vista no mesmo painel. As peças são `src/renderer/modulos/modulos-vitrine.ts`; os
textos e as regras, `modulos-vitrine-core.ts` (o teste confere que o `modulos.json` de exemplo do guia passa no
`moduloDoRepo`). A faixa só promete o que o app faz: publicar no Marketplace e vender suporte (fase 3 de
`docs/planos/marketplace-skills.md`) aparece como "em breve", sem ação. As colunas abrem pela largura do **painel**
(`@container modulos`), não da janela: uma coluna até 620 px, os três passos lado a lado a partir de 700 px e a arte
da faixa a partir de 860 px.
