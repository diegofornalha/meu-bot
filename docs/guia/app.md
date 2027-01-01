# App: variantes, canais, atualização, produtos, onboarding e tutoriais

> Parte do diário técnico do meu-bot, dividido por assunto em 27 out 2026. Índice: [../GUIA.md](../GUIA.md). Mapa do código: [../ARQUITETURA.md](../ARQUITETURA.md).

## Tema personalizado, do módulo "Tema pelo chat" (29 dez 2026)

Adicional pago à parte (`meu-bot-tema`, R$ 97/mês; o Pro não o inclui, o super admin sempre tem). Só no meu-bot: o
Claude Code Compartilhado, os apps de admin e os de página única ficam com o tema do app (`temTema`,
`src/shared/tema.ts`).

- **O tema** é um nome, quatro cores (`destaque`, `fundo`, `texto`, `lateral`), o `contraste` (0 a 1) e a `fonte`
  (`padrao`, `serifa`, `mono`). `derivarTema` tira disso as 18 propriedades de `tokens.css` (`TOKENS_DO_TEMA`), em
  OKLab, com os degraus medidos nas cores do próprio app: o tema inicial com contraste 0,5 fica praticamente igual ao
  que já era. O fundo escolhido nunca muda. Texto, destaque e barra lateral andam só o quanto precisam para se ler (4,5
  no texto, 3 no destaque e nos estados), e a tela conta o que o app ajustou (`fraseDosAjustes`). Cor nova em
  `tokens.css` que deva seguir o tema entra em `TOKENS_DO_TEMA`.
- **Nas janelas** (`src/main/tema/tema.ts`, o único lugar que decide o `nativeTheme.themeSource`): cada janela do app
  recebe a paleta por `webContents.insertCSS`. O Chromium põe essa folha **antes** das folhas da página, então o seletor
  é `:root:root`: um `:root` simples perderia para o `tokens.css` (medido no Electron 44). A folha morre com o documento e
  volta a cada página que a janela carrega. O claro ou escuro sai do fundo do tema, e é só isso que as páginas de módulo
  e o Navegador seguem.
- **O que fica guardado:** um tema só, para todas as máquinas, em `temaPersonalizado` no `settings.json` do app, com o
  estado anterior para o Desfazer. Voltar ao tema do app, ou escolher claro ou escuro, não apaga o da pessoa.
- **Quem pode mudar** (`src/main/tema/tema-adicional.ts`): a janela com o adicional (na conta ou na licença da máquina)
  **e** o módulo `tema` ligado na máquina dela (`temaHosts`, anotado quando o app lê, liga ou desliga os módulos). É por
  isso que o cartão de Configurações nasce ao instalar, sem reiniciar. Voltar ao tema do app vale sempre. Sem o
  adicional, lido com certeza em todas as janelas abertas, o app volta ao tema dele e guarda o da pessoa (`suspenso`);
  uma falha de leitura não muda nada.
- **A tela** é `configuracoes/tema-personalizado.ts` (o que mostrar em cada caso: `lib/tema-personalizado-core.ts`), e o
  cartão de Módulos, `modulos/modulos-tema-core.ts`. Arrastar o seletor de cor manda dezenas de mudanças com o mesmo
  `gesto`, que contam como uma só para o Desfazer.
- **O módulo** mora no repositório dele (`meu-bot-modulos/meu-bot-tema`) e só grava, na máquina, as regras de como o
  agente propõe um tema. Quem muda a tela é sempre o app.
- **Pela conversa:** o agente pede o tema num bloco ` ```tema ` da resposta, e o app conta a ele o tema em uso numa
  nota da mensagem. Está em [agente.md](agente.md), "O tema do app pela conversa".
- **Testes:** `tema-core` (cores, leitura e uma grade de combinações em que tudo tem de se ler), `tema-estado` (Desfazer,
  suspenso, direito), `tema-tela`, `modulos-tema`, `tema-nativo` e `tema-chat` (a conversa), em `scripts/tests/`.

## Tutoriais pelo plano e "Módulos gratuitos" (29 dez 2026)

- **Tutoriais:** o campo `pagina` da ficha do tutorial (`lib/tutoriais.ts`) diz sem qual página ele não se faz: o 9
  (Navegador) e o 11 (Conectar contas, porque o retorno do Cloudflare só chega pelo Navegador) pedem `navegador`; o 14
  pede `gmail`. `visibleTutorials` os tira quando a página está em `caps.semPaginas`, então a lista, a contagem, o
  próximo e a paleta acompanham a licença. O que a pessoa já fez continua gravado e volta com a página. Uma ficha que
  pede o tutorial pelo nome (`tutoriais`) vence. O 7 (objetivo) funciona sem o Acervo e fica.
- **Módulos gratuitos:** o primeiro bloco da página Módulos, só no meu-bot (`gratuitos: soComAdicional(caps)`), com um
  cartão por agente de IA e o jogo da cobrinha, que saiu do "Já incluído" (nos derivados ela continua lá). Os dados
  estão em `modulos/modulos-gratis-core.ts`: `publicado: false` mostra "Em breve"; ao publicar o repositório, troque
  para `true` e o cartão passa a "Instalar", pela mesma prévia de "Meus módulos". O que já está na máquina mostra o
  estado e "Abrir".
- **CRM só onde funciona:** em "Este Mac" o cartão do CRM não aparece (`cartaoCrm` devolve null), nem o "Já incluído"
  quando não sobra nada nele. Numa máquina por SSH, nada muda.

## Importar um módulo de uma pasta deste computador (29 dez 2026)

O campo do link em "Meus módulos" aceita também uma pasta (`/Users/…`, `~/…` ou `file:///…`), para instalar um módulo
antes de publicá-lo. Ela precisa ser um repositório git: o que se instala é o último commit, com a mesma prévia. A
origem fica como `file:///…` no origem.json (`pastaLocal`, `modulos-importar-core.ts`). `repoValido` não mudou: a
entrada `repo` de um agregador, as fontes e as skills continuam sem pasta local.

## Ferramentas do agente num cartão "Usou N ferramentas", ao vivo numa linha (19 dez 2026)

Antes, cada ferramenta que o agente usava virava uma linha solta na conversa ("rodou …", ou o nome cru com o JSON da
entrada). Agora as ferramentas de uma resposta ficam juntas num cartão só, **recolhido por padrão**:

- **Enquanto o agente trabalha**, o cartão é uma linha única e animada com o que está sendo feito agora, trocando a
  cada ferramenta: "Lendo um arquivo  /…/package.json", "Conectando por SSH  usuario@host", "Rodando comandos  pwd".
- **Quando a resposta acaba**, vira "Usou 7 ferramentas · leu 1 arquivo · conectou por SSH · rodou 3 lotes de
  comandos" (até três partes). O ponto fica verde, ou vermelho se alguma ferramenta falhou.
- **Aberto**, uma linha por ferramenta: ícone, verbo em português, o alvo em letra de código e o ponto de estado. Cada
  uma abre o detalhe: o nome técnico (`mcp__computador__ssh_exec_batch`), a sessão, os comandos com `$`, o resultado e
  o botão Copiar.

Os rótulos saem do resumo que o backend já mandava (`backend-colima/tool-events.js` não mudou); as ferramentas do MCP
chegam com a entrada em JSON cortado em 240 caracteres, e a leitura tolera o corte. A parte pura está em
`src/renderer/conversa/ferramentas-core.ts` (testada em `scripts/tests/ferramentas-agrupadas.test.mjs`) e o desenho em
`src/renderer/conversa/atividade.ts`. A aba "Agente · atividade" segue igual. As ferramentas continuam sem ficar no
histórico: ao reabrir a conversa, só o texto das respostas volta.

## Jogo da cobrinha vira módulo; a tela sem abas é a página Módulos (19 dez 2026)

Decisão do dono: a cobrinha deixou de ser a tela vazia de todo mundo. Ela é um módulo do bloco "Já incluído" da página
Módulos, desligado por padrão, e a tela de quando todas as abas fecham passou a ser a própria página Módulos.

- **A escolha** é do app, não da máquina (o jogo roda neste computador): `settings.cobrinha` (`settings-normalize.ts`,
  nasce `false`), gravada por `setSettings({ cobrinha })` e levada às outras janelas pelo `settings:changed`.
- **A regra** (`src/renderer/modulos/modulos-cobrinha.ts`, pura, testada em `modulos.test.mjs`): `telaVazia({ cobrinha,
  temModulos })` devolve `"modulos"` (o padrão), `"cobrinha"` (módulo ligado, ou app sem a página Módulos, onde não há
  como escolher e nada muda) ou `"nada"` (a janela ainda está abrindo: `aberturaPronta` falso ou configurações não lidas).
- **Quem aplica:** `syncRest` (`inicio/inicio.ts`). Sem aba nenhuma e com `"modulos"`, chama `ctx.abrirModulos()` (a aba
  Módulos entra e fica na frente; fechá-la quando é a única a traz de volta, como a página de nova aba de um navegador).
  Com `"cobrinha"`, o `#rest` aparece e o jogo começa. No Duo fechado (até 760 px) a lista de conversas continua sendo a
  tela ao fechar a última conversa, e Módulos fica atrás dela (o ‹ leva a Módulos).
- **O cartão** (`modulos-page.ts`, `cartaoDaCobrinha`): selo Ligado/Desligado, a linha "Ao fechar todas as abas: …",
  "Ligar"/"Desligar" e "Como funciona" (abre o tutorial 22). O bloco "Já incluído" passou a aparecer também sem o CRM
  (`deps.crm` nulo), e a página Módulos existe em todo app com abas, até em "Este Mac" sem produto (`paginaModulos`
  ganhou `cobrinha`); só o app de página única sem produto fica sem ela.
- **Coluna vazia da tela dividida** (`paginas.ts`, `novaVazia`): só tem a cobrinha com `telaVazia() === "cobrinha"`;
  senão fica a dica. `pintarVazias()` troca as colunas à vista quando a pessoa liga ou desliga.
- **A página de um módulo no lugar** (26 dez 2026): a ficha de todo módulo com `pagina` tem "Abrir ao fechar todas as
  abas". A escolha é uma por máquina, neste computador (localStorage `modulos:tela-vazia:<host>`), vem antes da cobrinha
  (`telaVazia` devolve `"modulo"`) e `syncRest` abre a aba do módulo em vez de Módulos. Na primeira vez da janela o
  `#rest` mostra "Abrindo …" enquanto `prepararTelaVazia` lê os módulos da máquina. Se a página não pode abrir, vai para
  a ficha ou para a lista, como a linha da lateral. Desligar ou remover o módulo, ou ligar a cobrinha, desfaz a escolha.
  O módulo com página ligado pela primeira vez já entra marcado (28 dez 2026, `telaVaziaPadrao`; os que já passaram por
  isso ficam em `modulos:tela-vazia-vistos:<host>`). O padrão não troca a escolha da pessoa nem a cobrinha ligada.
  Enquanto a escolha vale, a página não recarrega: fechada no × e aberta de novo (`abrirPagina`), ela volta como estava,
  porque o `<webview>` fica vivo no painel escondido. Só recarrega se o módulo mudou de versão ou commit, ou se deu erro.
- **Tutorial 22 "Jogo da cobrinha"** (`cobrinha`, fonte `cobrinha`, `needsCobrinha`: some onde não há a página Módulos):
  passo 1 "Ligar o módulo" (`cobrinha-ligar`; segue o estado, `lembrar` e `refazer`), passo 2 "Fechar todas as abas e
  jogar" (a flag `cobrinhaJogou` é gravada por `cobrinhaApareceu()`, em `modulos/cobrinha-guia.ts`, quando o jogo
  aparece com o módulo ligado), passo 3 "Tirar o módulo e voltar ao padrão" (`cobrinha-tirar`; "Entendi"). Tirar o
  módulo não reabre o tutorial.

## Linha de uso limpa, em grupos de duas linhas (29 dez 2026)

O usuário achou a barra de status do Conductor mais limpa que a nossa, que era colorida (pílula do modo tingida,
barras ciano e magenta, percentuais em negrito colorido). O desenho abaixo veio da leitura do bundle do Conductor
0.107.2; o código é nosso. Substitui o item "Linha de uso" da seção de 18 dez, logo abaixo.

- **Grupos** (`gruposDaLinha`, `lib/status-line.ts`): Modelo | Contexto | Uso | MCPs | Limites | Conta | Espaço, nesta
  ordem. Cada um é um bloco de duas linhas: rótulo de 10 px apagado em cima (`.grp-rot`) e o valor embaixo (`.grp-val`,
  12 px, `--fg-2`, números tabulares). Entre os grupos, um traço de 1 px (`.grp::before`). A linha fica uns 14 px
  mais alta que a de antes (38 px), também no Duo fechado.
- **Sem cor própria**: o modelo é texto neutro (a cor do modo continua na aba, `.tab-model`, e no ponto do menu). A
  cor só entra como aviso: limite âmbar a partir de 80% e vermelho a partir de 95% (`nivel`, `nivelDoPct`), e o
  Espaço (`tone`, que é também o que faz a vista simples mostrar a linha). Os tokens `--seg-model`, `--seg-ctx` e
  `--seg-weekly` saíram.
- **O contexto nunca vira aviso**: o app resume a conversa sozinho quando o orçamento enche (`planContext`), então
  98% é o normal de uma conversa longa. O medidor dele fica sempre na cor do texto.
- **Medidor pontilhado** (`.seg-medidor`): quadradinhos de 1,5 px a cada 3 px, em quatro linhas, recortados por uma
  máscara (`conic-gradient`); 20 colunas no Contexto e 10 em cada limite (`COLUNAS_DO_MEDIDOR`). Enche ponto a ponto
  (`pontosDoMedidor`): colunas cheias e depois os pontos da seguinte; o que falta fica a 15% da cor. O renderer só
  passa números (`--m-col`, `--m-cheias`, `--m-resto`); o desenho é todo do CSS.
- **Uso** é novo na linha: a soma de tokens da conversa (a mesma do cartão dela, `UsoDaConversa`) e, onde a ficha
  liga `custoNaConversa`, o custo estimado ao lado. Não entra na escolha de segmentos.
- **MCPs** também é novo, só nos modos do Claude: uma tomada e quantos servidores estão ligados. O grupo é um botão, que
  abre a lista deles (seção seguinte). Se algum falhou, diz quantos, em âmbar ("3 · 1 falhou"). A dica traz os nomes, do
  que pede atenção para o que está bem: Falhou, Pede login, Não ligou, Ligados e, no fim, Desligados (os que a pessoa
  desligou naquela pasta). Pedir login não acende o aviso: é o normal de um conector da conta que a pessoa nunca ligou.
  O número é o da última resposta ou o da última vez que a lista foi aberta. O da resposta vem da própria CLI ("Dados",
  em [agente.md](agente.md)) e chega à janela por `chat:mcps` (`src/shared/mcps.ts`); com backend anterior ao 1.18.55,
  que não o manda, fica o traço. Quando outro provedor assume a resposta, a lista sai (`chat:done`): ela era de uma
  resposta anterior. Não entra na escolha de segmentos.
- **Sem escolha gravada** (`segmentosPadrao`), a linha mostra tudo. O app cuja ficha liga `semSessaoNaLinha` começa sem a
  Sessão, só com o Semanal: pedido do usuário em 29 dez para o Claude Code Compartilhado ("apenas o do compartilhado").
  O guia "Escolher o que aparece" parte do mesmo padrão, e o que a pessoa grava ali vale mais. A barra do Claude Code
  no terminal (`statusline.sh`) não lê a ficha: até a pessoa escolher, ela mostra a Sessão nesse app também.
- **Acessório do rótulo**: a última resposta ("Uso · 6,3 s · 41 t/s") e a idade da leitura dos limites
  ("Limites · há 12 min") ficam na linha de cima, apagados (`.grp-extra`), em vez de serem segmentos soltos.
- **Conta sem e-mail**: a linha mostra o plano ("Premium", "Padrão", "Claude" quando não se sabe, "Chave de API",
  "Claude Code Global · Conta 2"); o e-mail fica só na dica. A linha aparece em captura de tela e em vídeo.
- **Traço no lugar do vazio**: Contexto, Uso e MCPs antes da primeira mensagem, e Limites sem leitura, mostram "—" com
  o motivo na dica (`vazio`), para a linha não mudar de forma quando o dado chega. O traço dos MCPs também abre a lista.
  Chave de API não tem o grupo Limites (não há limite de assinatura para chegar).
- **Dicas**: todo segmento tem `title`. A do Contexto junta os tokens e como ele foi montado (`describeContext`,
  que antes era a dica da linha inteira); a do Uso abre entrada, saída e cache.
- **Aperto em oito degraus** (`APERTO_MAX`, `.ctx-line.aperto-1` a `aperto-8`), medido na linha como antes: 1 última
  resposta e detalhe do contexto, 2 conta, 3 idade e prazos, 4 uso, 5 medidores, 6 folga menor (`--grp-folga`) entre
  grupos e entre os dois limites, Espaço sem aviso e o "1 falhou" dos MCPs (ficam o número e a tomada, âmbar se há
  falha), 7 MCPs, 8 contexto. O sexto existe para o percentual do contexto caber em 360 px, onde a linha tem 296: um
  limite em aviso fica em negrito e pede 1 px a mais, e sem a folga menor também entre Sessão e Semanal o contexto sumia
  justo aí. Com um limite em 100% não cabe, e ele sai. Os MCPs duram mais que o uso e os medidores, porque são o caminho
  para a lista, mas saem antes do contexto, que muda a cada resposta. Com a Sessão e o Semanal na linha, o contador
  aparece a partir de uns 405 px de janela; só com o Semanal (o Compartilhado), também em 360. O traço entre grupos
  mora na folga à esquerda de cada grupo e a linha tem `overflow: hidden`: o do primeiro grupo visível cai fora e é
  cortado, qualquer que seja o grupo que o aperto escondeu (sem `:first-child`, que erraria com um grupo escondido).
- **Arquivos**: `lib/status-line.ts` (o que entra em cada grupo, puro), `conversa/linha-de-uso.ts` (os nós),
  `renderer.ts` (`paintContext`, `apertarLinhaDeUso`), `style.css` (`.ctx-line`). O zoom da janela, quando aparece
  ao lado dos grupos, vira um grupo "Zoom"; sozinho continua uma linha só.
- **Conferir sem empacotar**: a linha não depende do resto do app. Uma página que carrega `tokens.css`,
  `style.css`, `lib/status-line.js` e `conversa/linha-de-uso.js` do `dist/` mostra todos os casos em várias larguras.

## A lista dos MCPs, no contador da linha de uso (29 dez 2026)

O contador dizia "MCPs 2", e nada na tela dizia quais. O clique nele abre a lista, com a lógica da do Conductor (lida do
bundle do 0.107.2; o código é nosso). No Duo fechado é uma folha de baixo para cima; aberto ou no Mac largo, um popover
em cima do contador.

- **O que cada linha diz**: o nome, de onde o MCP é (um módulo, este app, um plugin do Claude Code, a conta do Claude, a
  pasta de trabalho ou a configuração da máquina) e como está: quantas ferramentas, ou Falhou, Pede login, Não ligou,
  Desligado. A ordem é a da dica do contador (`SITUACOES`). A linha abre e mostra as ferramentas ou o motivo, com o
  caminho para resolver: "Abrir o módulo" ou, nos que não são de módulo, o `claude /mcp` num terminal novo, onde o app tem
  terminal.
- **Uma consulta por abertura**, e outra a cada Atualizar. A lista de antes fica à vista enquanto a máquina responde, e
  continua se ela não responder, com o porquê embaixo. A consulta não manda mensagem ao modelo ("Dados", em
  [agente.md](agente.md)). O que ela traz fica na aba (`tab.mcps`) e nas outras abas do mesmo modo; a resposta seguinte,
  que só traz nome e estado, não apaga as ferramentas (`juntarMcps`, `src/shared/mcps.ts`).
- **A sugestão do Conexões**, no rodapé (pedido do usuário): esse módulo tem uma lista de serviços para a pessoa escolher.
  O botão é o passo que falta naquela máquina: "Instalar" (a prévia em "Meus módulos", como nos cartões que instalam),
  "Ligar" ou "Abrir". Sem o Pro, o texto avisa antes que instalar é grátis e que o agente só usa com o Pro. Se a máquina
  não respondeu, não há sugestão: não dá para dizer o que falta. Também não há onde a página Módulos não abre.
- **Sem o contador à vista** (janela estreita, linha recolhida), a paleta abre a mesma lista: "MCPs do agente". Os dois
  caminhos são da linha de uso, e só existem com a Status line ligada naquela máquina: o adicional ou o Pro, e o
  módulo dela instalado.
- **Arquivos**: `lib/mcps-core.ts` (as linhas, os avisos e a sugestão, puro), `conversa/mcps.ts` (o desenho),
  `renderer.ts` (`abrirMcps`), `style.css` (`.cartao-mcps`, `.mcp-*`) e o canal `chat:mcps-agora`.

## Janela de conversa: caixa em cartão, linha de uso em barras e depuração no rodapé (18 dez 2026)

Primeira de duas PRs do desenho novo da janela de conversa (a partir de uma imagem do usuário; a segunda cuida da
barra do topo, da aba e da conversa vazia). Vale para o meu-bot e para os derivados, que usam o mesmo `src/renderer`.

- **Caixa de escrever** (`<footer class="composer">`): um cartão só (`.composer-caixa`). O campo em cima, sem borda
  própria, crescendo de duas a oito linhas (`field-sizing: content`); embaixo (`.composer-barra`), à esquerda o
  trilho segmentado `.composer-modos` (modo, modelo do Claude, esforço, atalho da lista) e à direita "+ Novo" e "Enviar →".
  Os menus de modo e de modelo se ancoram no trilho, e não em cada botão: em 360 px o do modelo não passa da borda.
  O cartão não pode ganhar `overflow: hidden` (cortaria os menus, que abrem para cima).
- **Ícone por modo** (`iconeDoModo`, `lib/casca.ts`): Conversa é o balão, Agente o robô, o modo grátis o processador,
  modo de módulo a faísca. O mascote saiu do botão, do menu e do aviso de troca (continua na abertura e no
  onboarding). A cor do modo (`matizDoModelo`) fica na pílula da linha de uso e num ponto (`.ponto-modo`) ao lado
  do nome, no menu e no aviso.
- **Rótulo com ícone** (`rotular`, `lib/dom.ts`): o texto de Novo e Enviar vive num `span.rot`. Quem troca o texto
  (Parar, "Enviando em 3") chama `rotular`; escrever no `textContent` do botão apagaria o ícone.
- **Linha de uso** (`.ctx-row` embrulha `#ctx-line`; o desenho deste item foi trocado em 29 dez, seção acima): sem
  os `|`. O modo numa pílula tingida, a conta em fonte fixa,
  e sessão e semanal com rótulo, barra e percentual em negrito. `Segment` (`lib/status-line.ts`) ganhou `rotulo`,
  `pct`, `resto` e `nivel` (a barra fica âmbar a partir de 80% e vermelha a partir de 95%, `nivelDoPct`); `text`
  continua igual, para a prévia de Tutoriais e os testes. `nivel` não é `tone`: a vista simples só mostra a linha
  com `tone` (`.seg-warn`, `.seg-bad`), e isso não mudou. A linha nunca quebra nem corta um segmento no
  meio: quem cede largura primeiro é o e-mail (até 12 caracteres); se ainda não cabe, a tela mede e sobe um degrau
  de aperto de cada vez (`apertarLinhaDeUso` no renderer, `apertoQueCabe` em `lib/status-line.ts`, regras
  `.ctx-line.aperto-1` a `aperto-6`): turno e detalhe do contexto, conta, idade e prazos, contexto, barras; no
  fim ficam a pílula e os percentuais. É medido na linha e não por `@media` porque ela tem a largura da conversa:
  no Duo aberto, a janela menos a lista.
- **"agora" no lugar de "now"** (`timeUntil`, constante `AGORA`): `lib/contas-claude.ts` e o aviso de limite da
  sessão comparavam com o texto antigo e mudaram junto (senão sairia "volta em agora").
- **Recolher a caixa**: a seta mora no fim da linha de uso (`#composer-toggle`), fora do cartão. Recolhida a caixa,
  a mesma seta vira para cima e ganha o nome "Escrever"; a faixa `#composer-mini` deixou de existir (com uma página
  na frente e a caixa recolhida a seta some, como a faixa sumia: `body.pagina-na-frente.composer-hidden`). Quem escondia
  a linha de uso (Duo fechado com a lista na tela, portão do add-on) passou a tratar a `.ctx-row`; página única e
  admin escondem a seta junto com a caixa.
- **Movimento sóbrio**: saíram o brilho correndo no Enviar e no Novo e os mascotes que saltavam do Novo. Ficaram o
  retorno do clique (Enviar → ponto pulsando → Parar → ✓; o Novo afunda e volta) e a contagem "Enviando em 3…". Sem
  nenhuma aba, o Novo fica cheio no destaque, parado (`.btn-new.vez`).
- **Faixa de depuração no rodapé**: é a última linha da grade do `body` (`.depuracao-bar { grid-row: 9 }`), no macOS
  e no Windows (a regra de `.botoes-na-barra` que a punha abaixo da barra saiu). A lista das últimas ações abre para
  cima. As seções de 1 nov 2026, abaixo, descrevem a faixa "no topo": o conteúdo é o mesmo, só o lugar mudou.

## Guia dos tutoriais e tutorial 2 "Mais contas do Claude" no desenho novo (19 dez 2026)

A partir de uma imagem do dono (o tutorial 2 no meu-bot do Claude Code Compartilhado, visto pelo super admin). Duas
partes: a moldura do guia, que é um código só e vale nos 20 tutoriais, e a lista de contas do tutorial 2.

**Moldura do guia** (`tutoriais/tutoriais.ts` `renderGuide`, CSS no bloco "O guia no desenho de 19 dez 2026" do
`style.css`, tudo sob `.guide-panel`):

- Cabeçalho sem a linha embaixo. No iPhone Duo fechado o ícone encolhe e fica ao lado do selo.
- Cada passo (`ol.tut-steps > li`) é um cartão: `done` com ✓ e a linha `p.tut-feito` ("concluído · <resumo>"),
  `current` com a borda verde, `pending` apagado.
- O passo com `refazer` ganha um botão à direita (`.tut-refazer`), não mais um link no meio do texto. O nome dele é
  `GuideStep.rotuloRefazer`; sem isso, "Trocar" (os passos que guardam uma escolha: WhatsApp, grupos, ponte, UAZAPI).
- Só `p.tut-feito` é verde. Antes todo `p` de um passo concluído saía verde, inclusive o texto do passo reaberto.
- Passo reaberto (`li.reaberto`): o `li` vira grade e o `.tut-step` fica `display: contents`, para o botão "Pronto"
  ocupar só a altura do título e o texto usar a largura toda embaixo (em 360 px o texto ficava espremido ao lado dele).
- O cartão tem respiro por dentro, então o que tinha largura fixa no corpo de um passo precisa encolher: o campo do
  código do tutorial 1 (`.guide-login .row input`, antes `min-width: 220px`) agora encolhe e o botão quebra de linha.

**Tutorial 2** (`lib/tutoriais.ts`, `agente/contas-agente.ts` `renderContasClaude`, regras em `lib/contas-claude.ts`):

- O resumo é uma frase. O detalhe de cada modo está nos cartões de `explicacoesDoRodizio(view)`, que só mostram o que
  vale para a máquina: a troca automática sempre, "Claude Code Global" com a conta global na lista, "Claude Code
  Compartilhado" com `aceitaContas`.
- A lista deixou de ser corpo do passo (`body: "contas-claude"` saiu): o guia a desenha logo abaixo do passo, em
  andamento ou concluído. Por isso "Refazer" só reabre a explicação e não desenha a lista duas vezes. Concluído, a
  lista pede `caps.install`, como os outros painéis de gerência.
- `cartoesDeConta(view, { superAdmin, tiraDoRodizio, travada })` devolve o modelo da tela: `rodizio` (as contas atrás
  do Claude Code Global), `dica` (a frase de quem cuida delas) e `proprias` (as contas da pessoa nesta máquina). Cada
  cartão traz iniciais, título, selos, as duas medidas (`MedidaDeUso`: percentual, cor a partir de 80% e 95%, prazo) e
  `acoes`, a lista dos botões na ordem. Quem decide qual botão existe é esta função, com teste; `botaoDaAcao`, na
  tela, só liga cada nome à ação de sempre (mesmos textos de dica, mesmos dois cliques).
- Privacidade igual à de antes, porque o modelo passa por `linhasDoRodizio` e `rodizioParaQuem`: o e-mail só vira
  título quando a máquina o mandou (contas da própria pessoa; todas para o super admin) e o participante do
  Compartilhado só recebe as contas dele. Sem e-mail, o título é "Conta 3" e o avatar, "C3".
- "pronta" sai sem cor, para o verde ficar com a conta em uso (borda, avatar e selo). `contagemDasContas` não mostra
  total a quem não vê o rodízio inteiro, nem "suas" quando todas são da pessoa.
- A frase "N contas suas estão no rodízio" (`situacaoNoRodizio` com tom ok) não aparece mais na lista: o passo
  concluído, a contagem e o selo «sua» já dizem. O que pede ação (falta a conta, a conta caiu) vai em faixa de aviso.
- "Últimas trocas" e os limiares ficam no cartão recolhido "Ajustes e histórico". O aberto/fechado mora em
  `ajustesAbertos` (variável do módulo), porque o guia repinta a cada leitura da máquina. Quem grava é o `aoMudar` do
  `cartaoRecolhido`, no próprio clique: só com o evento `toggle`, que chega depois, uma repintura no mesmo instante
  fazia o cartão recém-fechado reabrir.
- Selo, faixa, cartão recolhido e botão com ícone são as peças de `admin/pecas.ts` (o `admin.css` é carregado nas duas
  variantes). O que é só do guia está no `style.css`: `.guia-explica*`, `.contas-*`, `.conta-cartao`, `.conta-avatar`,
  `.conta-medida*`, `.conta-barra`, `.conta-acoes`, `.conta-adicionar`.
- Largura: o cartão da conta quebra sozinho (`flex-wrap`), sem depender de `body.duo-fechado`; os cartões de
  explicação usam `@container` no `.guia-contas`. A largura que conta é a do painel: com a lista de conversas ao lado
  (Duo aberto), o painel é estreito numa janela larga.

Como ver sem o app: o módulo `agente/contas-agente.js` carrega num HTML de bancada com os `#cl-*` do `index.html`,
um `window.meuBot` falso e o `ctx` preenchido à mão (`caps`, `account`, `paintGuide`, `armConfirm`); a moldura entra
como DOM igual ao do `renderGuide`. Foi assim que os estados abaixo foram conferidos em 360, 760, 900 e 1200 px:
super admin e participante do Compartilhado (com e sem conta, em cortesia), Global sem Compartilhado, intermediário
de antes, máquina pessoal, todas no limite, lista indisponível, passo reaberto, aviso "Antes de entrar", recolhido
aberto, ação que falha e a confirmação do "Remover".

## Janela de conversa: barra do topo, aba e conversa vazia (19 dez 2026)

Segunda parte do desenho novo da janela (a primeira é a seção acima).

- **Barra do topo**: `#conta-btn` vem depois de `#btn-settings` (na barra recolhida, `#conta-btn-mini` depois de
  `#mini-dep`). Versão, PRO, DEPURAÇÃO e "verificando atualizações" continuam antes do Buscar. Os ids não mudaram:
  o menu da conta (`conta/conta.ts`) acha os dois botões por eles. `.topbar-host` em `--t-3` (14 px). Os degraus de
  largura (700 e 560 px; 840, 700 e 460 px com os botões da janela no Windows) escondem as mesmas peças de antes.
- **Aba**: `.tab-model` é uma pílula tingida com `--hue` de `matizDoModelo` (`src/shared/modelos.ts`), posta em
  `buildTab` e em `refreshTabBadges`. Até 29 dez a linha de uso repetia a mesma pílula (`.ctx-line .seg-model`);
  hoje a cor do modo fica só na aba. O modo gravação e a vista simples continuam achando a aba de conversa por
  `.tab-model`.
- **Conversa vazia**: `partesNovaConversa(bot, neste)` (`lib/casca.ts`) devolve a frase e o nome do bot;
  `textoNovaConversa` é montada a partir dela. `addNoticeNova` desenha `.notice.notice-nova` (ícone
  `message-square-more` + frase + o bot num `<code>`). O CSS só o centra e mostra o ícone enquanto ele é o único
  filho de `.messages` (`:only-child`): com a primeira mensagem, ou com um aviso de limite logo na abertura, volta
  a ser a linha discreta. Na janela do próprio computador (`bot === null`) não há etiqueta.

## Barra lateral nova: desenho (19 dez 2026)

Primeira de três PRs da lateral (as outras: gaveta no Duo fechado e trilho de ícones). Vale no meu-bot e nos
derivados; o admin e o app de página única ficam com a de antes.

- **Quem liga**: o `<body>` nasce com a classe `lateral-nova` (para a janela não trocar de desenho no meio da
  abertura) e o arranque do `renderer.ts` a tira quando `caps.supportAdmin` ou `caps.paginaUnica`. Todo o CSS novo
  fica sob `body.lateral-nova`, no fim do `style.css`.
- **HTML em três andares**: `.sidebar-head` (`.lateral-topo` com o cartão `#lateral-maquina` e o `×` da gaveta), `.lateral-rola` (`.lateral-agente` com
  `#agente-grupo`, `#atalhos-toggle`, `#atalhos`, `.lateral-lista-topo` com `#list-mode` e a busca em
  `.lateral-busca`, e `#sidebar-list`, que rolam juntos) e o pé (`.sidebar-foot`, o interruptor das arquivadas). A
  `.lateral-lista-topo` é `position: sticky`: o seletor de lista e a busca grudam no alto quando as conversas rolam.
- **O admin como era**: sem `lateral-nova`, `.sidebar-head`, `.lateral-topo`, `.lateral-rola`, `.lateral-lista-topo`,
  `.lateral-busca` e `.agente-cartao` viram `display: contents` e cada peça ganha `order` e margem que repetem a ordem e o espaçamento de antes (seção
  "Lateral de antes" do `style.css`). Conferido por captura antes/depois, pixel a pixel. Quem mexer na lateral
  precisa olhar os dois lados.
- **Grade da janela**: sob `lateral-nova` o `body` tem duas colunas (`auto minmax(0, 1fr)`); `body > *` atravessa
  as duas, `.body` vira `display: contents`, a lateral ocupa a coluna 1 nas linhas 6 a 8 (ao lado da conversa, da
  linha de uso e da caixa) e `.content`, `.ctx-row` e `.composer` ficam na coluna 2. O cartão que embrulhava lista
  e conversa some; quem tem borda e canto é `.content > .panels`. Faixa nova na janela não precisa de nada: já
  atravessa as duas colunas pelo `> *`.
- **Cartão da máquina**: `#lateral-maquina` chama `openPicker()`. Com `caps.maquinaFixa` o arranque troca o botão
  por um `<div class="lateral-maquina fixa">` (rótulo, sem clique nem setas). O nome é pintado por
  `paintTopbarHost`, junto com o da barra e o `#atalhos-host` (que só o admin mostra).
- **Páginas**: o `#atalhos-toggle` mostra o rótulo "Páginas" e recolhe a seção. A preferência da lateral nova é a
  chave `paginasAbertas` do localStorage e nasce aberta; a de antes segue em `atalhosAbertos`, recolhida
  (`paginasAbertas` e `CHAVE_PAGINAS`, `lib/casca.ts`). A chave antiga não foi aproveitada porque o app a gravava
  sozinho em toda abertura; agora o arranque aplica a preferência sem gravar.
- **Agente** (desenho de 19 dez 2026, `lateral-cartao`): logo abaixo da máquina, o título da seção (`#agente-titulo`,
  "Agente" ou "Claude Code") e um cartão (`.agente-cartao`) com as linhas separadas por fio: o resumo ("2 de 2
  prontos", só a contagem), depois cada linha de estado. O texto das linhas quebra em vez de cortar o estado com
  reticências. "Claude Code · global" vira nome e etiqueta: `paintClaudeLine` monta `#cl-line-text` com
  `.linha-sep` e `.linha-etiqueta`, o texto corrido continua o mesmo (o admin e o MCP leem igual) e a lateral nova
  esconde o separador e desenha a pílula. `#sidebar [data-sem-pagina]` esconde as linhas que a ficha tirou.
- **Este computador**: com pasta, a linha tem um interruptor (`.chave`, `button role="switch"`) cuja posição é o
  `aria-checked` que vem do estado (`chaveDaPonte`, `shared/ponte-local.ts`): o clique pede ligar ou desligar e ele
  só muda quando o main responde. Sem pasta, "Escolher pasta" numa linha própria (`#ponte-escolher`). Abaixo, o
  rótulo "Acesso" e o seletor `.segmentos` (botões com `aria-pressed`; `SEGMENTOS_DE_ACESSO`): "Só a pasta" vale no
  clique e "Acesso completo" passa pela confirmação do sistema em `ponteDefinirAcesso` (main, Cancelar de padrão),
  a mesma do tutorial 20 e do link do chat. Em "Só a pasta" o nome da pasta e "Escolher pasta" ficam logo abaixo.
  `.segmentos` é a mesma peça visual do `#list-mode` (o nome `.seg` já é dos pedaços da linha de uso).
- **Página na frente**: `aria-current="page"` pinta a linha com `--accent-suave`, nome em negrito e ícone na cor.
- **Botão da lista**: `#btn-sidebar-topo` (barra do topo) e `#btn-sidebar-mini` (barra recolhida), os dois com a
  classe `bt-lista`; `#btn-sidebar` continua na linha das abas, só para o admin. `botoesDaLista` no `renderer.ts`
  liga os três. Até 420 px a barra recolhida esconde a versão para o botão caber.
- **O que não mudou nesta PR** (veio depois, nas seções da gaveta e do trilho): no Duo fechado a lista ainda era uma
  tela inteira (o botão vira ‹) e recolher ainda escondia a lateral. O fundo do painel da conversa continua `--bg`, não branco como na imagem de referência: as
  páginas desenham cartões brancos sobre ele.

## Barra lateral nova: gaveta no Duo fechado (19 dez 2026)

Segunda das três PRs da lateral. Até 760 px (`LIMITE_DUO_FECHADO`) a lista deixou de ser uma tela inteira no lugar
da conversa e virou uma gaveta por cima dela. Vale onde vale a lateral nova; no admin a lista segue em tela inteira.

- **Quem decide**: `gaveta()` no `renderer.ts` (`duoFechado() && lateralNova()`). A regra pura é
  `listaNaTelaDoDuo(pedido, listaVisivel, nadaNaFrente, gaveta)` em `lib/dobra.ts`: sem gaveta, com nada na frente
  a lista não sai da tela (não há outra tela para mostrar); com gaveta ela pode fechar, e atrás fica a tela de início.
  Sem nada na frente a gaveta ainda abre sozinha ao estreitar a janela.
- **Desenho**: a lateral continua na grade do `body` (linhas 6 a 8, da conversa à caixa), agora atravessando as duas
  colunas com `justify-self: start` e `width: min(86vw, 320px)`; `#lateral-veu` cobre as mesmas linhas por baixo
  dela. A barra do topo e a faixa de depuração ficam de fora, e por isso o botão da lista continua clicável com a
  gaveta aberta. O `×` (`#lateral-fechar`, em `.lateral-topo`, ao lado do cartão da máquina) só aparece na gaveta.
- **Abrir e fechar**: `alternarLista()` (botão da barra e `Cmd+B`), `fecharGaveta()` (`×`, véu e `Esc`) e
  `fecharListaNoDuo()` (abrir conversa ou página). O `Esc` só fecha a gaveta com a paleta, a busca e os diálogos
  fechados. `pintarGaveta()` mostra o véu e põe `inert` em `.content`, `.ctx-row` e `.composer`; ela guarda em
  `inertesDaGaveta` só o que ela mesma travou, porque o portão do add-on também usa `inert` nas mesmas peças.
- **Foco**: ao abrir, vai para o `×`; ao fechar, volta para o botão da lista que estiver na tela
  (`botaoDaListaNaTela()`). Os botões levam `aria-controls="sidebar"` e `aria-expanded`
  (`pintarBotoesDaLista()`), e o rótulo "Voltar para a lista" ficou só para o admin.
- **A caixa não some mais**: `lista-na-tela` só esconde `.composer` e `.ctx-row` sem `lateral-nova`. Na gaveta elas
  ficam atrás do véu.
- **Recolher tudo**: `setInterfaceRecolhida(false)` não reabre a lista quando ela é gaveta (voltaria por cima da
  conversa que a pessoa quis ver).
- **Faixa de depuração**: até 460 px cada parte fica numa linha (build, saúde e última ação), e o build e a saúde
  quebram em vez de cortar com reticências. Essa vale em todo app, admin incluído.
- **Tour**: no Duo fechado o tour já começava com a lista fechada. Ao abrir a gaveta no passo da lista, o cartão do
  tour fica atrás do véu até a pessoa fechá-la (antes ficava atrás da lista inteira).
- **Para ver sem abrir o app**: `scripts/tests/lateral-gaveta.test.mjs` amarra o HTML, o CSS e as funções; a prova
  do Windows (`moldura-360-lista.png`) fotografa a gaveta aberta em 360 px.

## Barra lateral nova: trilho de ícones (19 dez 2026)

Terceira e última PR da lateral. No Duo aberto, recolher a lista não a esconde mais: fica um trilho de 64 px com os
ícones. O admin e a página única não mudam (lá a lista só aparece ou some, `sidebarShown`).

- **Três estados e quem decide**: `lib/dobra.ts` tem as regras puras, `preferenciaDaLateral` (a chave `lateral`,
  "aberta" ou "trilho"; sem ela, a antiga `sidebarShown`: "1" segue aberta, o resto vira trilho), `estadoDaLateral`
  (no Duo fechado só gaveta ou escondida; no aberto a preferência, ou escondida com o "recolher tudo") e
  `proximaLateral` (o botão alterna aberta ↔ trilho). Testes em `scripts/tests/lateral-trilho.test.mjs`.
- **Renderer**: `pintarLateral()` aplica o lembrado sem gravar; `definirLateral()` é o gesto (grava `lateral` e
  `lateralEscondida`). O botão da lista e `toggleSidebar()` passam por ela; `setInterfaceRecolhida` (Cmd+B) esconde a
  lateral inteira e a devolve como estava. `applyNarrow` tira o trilho ao entrar no Duo fechado e repinta o lembrado
  ao sair; a gaveta não muda a preferência. Quem fora do renderer perguntava "a lista está à mostra?" usa agora
  `ctx.listaAberta()` (o trilho não é a lista): o modo dividido (`paginas.ts`) e o atalho de lista do WhatsApp.
- **Mesmo DOM**: o trilho é `#sidebar.trilho`. O CSS esconde o que é texto (busca, título "Páginas", conversas,
  arquivadas, cartão do Agente) e tira da vista, sem tirar de quem ouve a tela, o nome da máquina e o das páginas.
  As páginas aparecem mesmo com a seção "Páginas" recolhida na lateral aberta; da contagem só fica o selo de
  tutoriais por fazer. Três botões só do trilho (`.trilho-bt`): `#trilho-busca` (abre com o cursor na busca),
  `#trilho-historico` (abre a lista) e `#trilho-agente` (abre com o cartão do Agente aberto e o foco nele; ponto âmbar
  com o mesmo tom do resumo, nome pintado por `pintarAgente`). O `#trilho-agente` mora em `.lateral-agente`, logo
  abaixo da máquina e da lupa, como o cartão na lateral aberta (PR #769).
- **Barra do topo**: com o trilho, o nome da máquina volta para a barra (`:not(.trilho)` na regra do `:has`).
- **Prova do Windows**: a moldura também mede e fotografa o trilho (`moldura-trilho.png`); o "lista à mostra" dela
  conta o trilho como fechado.

## Controle externo (MCP) embutido no app (6 nov 2026)

Desenho do Remote Control do Rambox (lido do `app.asar` dele; os textos da tela são nossos): um servidor MCP
**dentro do processo principal**, para um cliente MCP deste Mac (Claude Code, Cursor) usar o app sem precisar do
repositório clonado nem de `node` instalado. O `scripts/app-mcp.mjs` continua como caminho stdio (Claude Desktop,
ou quando o app está fechado: `apps`/`app_abrir`) e tem as mesmas ferramentas. A configuração ainda é feita no
cliente (um `claude mcp add` ou um trecho de `mcp.json`); o app só gera o texto certo, com variante, porta e chave.

- **Rotas do app no `term.sock`** (`term-api.ts`): `GET /app`, `POST /janela`, `/pagina` (evento novo `ui:abrir-pagina`),
  `/tema`, `/print` (`capturePage`, ≤ 1280 px); e `POST /fechar {id}` encerra um terminal (`terminal_fechar`, destrutiva).
  `/nota` devolve `visivel: false` com o modo de depuração desligado (foi só ao log). Servem ao `app-mcp.mjs` e ao servidor embutido, que repassa **tudo**
  pelos sockets (`term.sock`, `nav-<máquina>.sock`) com `X-Meu-Bot-Dono`; o cliente diz o nome em `X-Meu-Bot-Cliente`
  e o selo fica "Cursor (MCP) · digitou". Posse de abas e registro de depuração continuam os mesmos.
- **Servidor** (`src/main/controle-remoto/controle-remoto.ts`): HTTP em `127.0.0.1:<porta>`, só `POST /mcp` (GET,
  DELETE e OPTIONS → 405: sem SSE, sem sessão, sem CORS), `Authorization: Bearer <token>`, `Host` e `Origin` só no
  loopback (anti DNS rebinding), corpo ≤ 1 MB. **Nenhum cabeçalho CORS**: o `corsHeaders` do CRM fica fora de
  propósito (de nada adiantaria checar Origin e depois liberar `*`). Porta ocupada vira `erro` no estado.
- **Protocolo** (`controle-remoto-core.ts`, puro e testado): revisão 2025-06-18 do MCP; anuncia a do cliente se a
  conhece (2024-11-05, 2025-03-26, 2025-06-18), senão a nossa mais nova. Sem lote JSON-RPC (saiu do MCP nessa
  revisão: array → -32600). Sem `structuredContent` (não declaramos `outputSchema`; o resultado é texto JSON, e
  `png_base64` vira `content` de imagem). `initialize`, `ping`, `tools/list`, `tools/call`, notificações → 202.
- **Dois interruptores**: ligar/desligar o servidor, e "Executar comandos e código", que libera `terminal_digitar`,
  `nav_js` e, desde 25 nov, `ui_clicar`, `ui_digitar` e `ui_tecla` (execução arbitrária em sessões já logadas; o
  Rambox deixa o equivalente fora do build de produção).
  Desligado, elas nem aparecem em `tools/list` e a chamada volta `isError`. A chave **fica guardada ao desligar**
  (religar não obriga a reconfigurar os clientes); "Gerar outra" é o que invalida.
- **A interface do próprio app (25 nov)**: `ui_ler`, `ui_clicar`, `ui_digitar`, `ui_tecla` e `print_janela` com
  `marcas` fazem na janela do app o que as `nav_*` fazem nas páginas da web, com os mesmos trechos
  (`src/main/navegador/nav-scripts.ts`, por `webContents.executeJavaScript` no processo principal). As rotas (`/ui/…`)
  ficam **só no `term.sock`**, que não vai pelo túnel: o agente da máquina não alcança a interface, como o `nav-api.ts`
  já garantia. A leitura pula `webview` e `.xterm` (têm as ferramentas deles). Ler é livre; agir é execução, porque
  um clique no app desconecta o WhatsApp ou sai da conta. O que o DOM não tem (menus nativos, o "Salvar como", a tela
  do Computador, que é imagem) ainda não é alcançável por aqui.
- **Comandos e conversa pelo nome (25 nov)**: `comando_listar` e `comando_rodar` usam a paleta de comandos inteira
  (sem o corte de 30 da tela), e `conversa_enviar` manda a mensagem pela caixa e pelo botão Enviar, como a pessoa. A
  paleta mora em variáveis de módulo do renderer: ele ouve dois eventos do DOM (`meu-bot:comandos`, `meu-bot:comando`)
  que o processo principal dispara por `executeJavaScript` (`src/main/terminal/ui-acoes-core.ts`). Sem canal de IPC novo.
- **O que não está no DOM (25 nov)**: os menus nativos (aba da conversa, contato e grupo do WhatsApp) abrem por
  `abrirMenu` (`src/main/app/menu-aberto.ts`), que lembra os itens; `ui_clicar direito=true` abre, `menu_ler` lê e
  `menu_escolher` escolhe. `conversa_exportar` devolve o texto sem o "Salvar como". `alvo: "pagina"` nas `ui_*` mira a
  página embutida à vista (Inspector, página de módulo); as abas do Navegador ficam com as `nav_*`, que respeitam a
  posse de cada aba.
- **Cobertura do controle externo (25 nov)**: cada área do app e a ferramenta que a alcança.

  | Área | Ver | Agir |
  |---|---|---|
  | Qualquer tela do app (páginas, Configurações, lateral, abas) | `ui_ler`, `print_janela` | `ui_clicar`, `ui_digitar`, `ui_tecla` |
  | Paleta de comandos (ações, conversas, tutoriais, modelos) | `comando_listar` | `comando_rodar` |
  | Conversa com o agente | `conversas_listar`, `conversa_ler`, `conversa_exportar` | `conversa_enviar` |
  | Menus nativos (aba, WhatsApp, grupos) | `menu_ler` | `ui_clicar direito`, `menu_escolher` |
  | WhatsApp, contas, licença, Google, backup, módulos | `estado` e as páginas por `ui_ler` | as páginas por `ui_*` |
  | Navegador | `nav_abas`, `nav_ler`, `nav_print`, `nav_midia` (lista) | `nav_abrir`, `nav_clicar`, `nav_digitar`, `nav_tecla`, `nav_js`, `nav_midia` (salva)… |
  | Terminais | `terminais`, `terminal_ler` | `terminal_abrir`, `terminal_digitar`, `terminal_fechar` |
  | Páginas embutidas (Inspector, módulos) | `ui_ler alvo=pagina` | `ui_* alvo=pagina` |
  | Janelas, layout, tema; se a pessoa está usando o app | `app`, `uso` | `janela_abrir`, `pagina_abrir`, `tela_dividir`, `tela_juntar`, `tema` |
  | Erros e registro | `erros_ler`, `log_ler` | (leitura) |

  **Fora do alcance, de propósito ou por limite**: a tela do Computador (é imagem transmitida: só `print_janela`); a
  janela "Salvar como" e os avisos nativos do sistema; o seletor de máquinas e as janelas menores (entrada rápida,
  produtos), que não são janela de máquina; e o menu da barra do macOS. No Windows o controle externo existe desde a
  1.11.0; as do Navegador (`nav_*`) entraram em 13 dez 2026, quando o Navegador do agente chegou ao Windows. O
  controle externo fala com o Navegador no próprio processo (`navAtender`, em `nav-api.ts`), nas duas plataformas, e
  não mais por um socket.
- **A lista segue o app (13 dez)**: o catálogo (`FERRAMENTAS`) é um só, mas cada app anuncia só o que tem
  (`ferramentasDoApp`, em `controle-remoto-core.ts`). A regra é uma (`motivoDaFalta`) e lê só `caps()`: o produto, a
  ficha do derivado e a plataforma; nenhum app é citado pelo nome. Sem o Navegador (ficha com `"navegador"` em
  `semPaginas`, ou app de página única) saem as `nav_*`; app de uma
  página só perde o terminal, a tela dividida e a conversa nova; sem conversas saem as `conversa*`; sem o "Este
  computador" sai o `ponte_estado`; e o `tela_print` só aparece na sessão do "Permitir suporte". O `pagina_abrir`, o
  `tela_dividir` e o `tela_juntar` oferecem só as páginas do app (`paginasDoControle`, `paginasDeDividir`); num app de
  uma máquina só (`maquinaFixa` ou `soEsteMac`) o `janela_abrir` não tem argumento e o `app` lista só essa máquina; o
  `estado` deixa de fora o WhatsApp, o Ollama e a Conta Google que a ficha tirou (`partesDoEstado`). Chamar uma
  ferramenta que o app não tem responde na hora com o motivo ("não está disponível: este app não tem o Navegador"),
  sem tocar o app. A explicação da seção em Configurações segue a mesma conta (`renderer/lib/controle-texto.ts`).
- **Configuração** (`settings.json`: `mcpLigado`, `mcpExecucao`, `mcpPorta` null = padrão da variante, `mcpToken`) e
  porta por produto (`Produto.portaMcp`: 7830 meu-bot, 7831 staging, 7833 admin, 7834 admin-mac;
  fora da 7822 do Rambox). IPC `controle-remoto:status|ligar|execucao|porta|regenerar` (shared);
  `controle-remoto:changed` repinta as outras janelas.
- **Tela** (`renderer/configuracoes/controle-remoto.ts`, grupo `#mcp-group`): os dois interruptores, status, chave
  mascarada (Mostrar/Copiar/Gerar outra), porta (aplica no change) e os botões que copiam o `claude mcp add
  --transport http …` e o trecho do `mcp.json` do Cursor. Claude Desktop ficou de fora (o conector remoto dele não
  aceita cabeçalho fixo; para ele é o `app-mcp.mjs`).
- **Botão Instalar** (`controle-remoto/clientes-mcp.ts`, 12 nov 2026; desenho do "Install" do Perssua, lido com o REA):
  no Claude Code roda o próprio CLI, `claude mcp add-json --scope user <nome> {type:"http",url,headers}` (o CLI é o
  dono do `~/.claude.json`; o app não o escreve), e no Cursor abre `cursor://anysphere.cursor-deeplink/mcp/install`
  (a pessoa confirma lá; o app não escreve o `mcp.json` dele). O estado vem de `estadoCliente` (puro), que compara url
  e chave, e não só o nome: "Gerar outra" ou trocar a porta vira **desatualizado**, e Atualizar faz `remove` + `add-json`
  (o `add-json` recusa nome existente). A entrada leva `X-Meu-Bot-Cliente`, então o selo diz "Claude Code (MCP)". O
  `claude` vem do `findClaude` (achado fica em cache; "não achei" vale 1 min) e roda com a pasta dele no PATH (o
  instalado pelo npm é `#!/usr/bin/env node`). Sem `claude`, o "Copiar comando" (agora com `--scope user`) é o plano B; ele leva um `claude mcp remove` na frente, porque o `claude mcp add` recusa um nome já registrado (no Windows os dois vão ligados por `;`, que vale no PowerShell e não no `cmd.exe`).
  **Entradas locais** (`estadoClaudeCode`): o comando antigo, sem `--scope`, criava `projects[pasta].mcpServers[nome]`,
  e a local vence a user naquela pasta. Uma local com chave ou porta velhas deixa o cliente "desatualizado"; Atualizar
  roda `claude mcp remove --scope local` com o `cwd` na pasta dela (o `claude` só a tira de lá dentro), e Remover tira
  todas. Pasta que não existe mais não conta.
- **Fumaça com cliente real** (`scripts/mcp-fumaca.sh [app]`): com o app aberto e o controle ligado, lê porta e chave
  do `settings.json`, confere por `curl` (initialize anuncia 2025-06-18, `tools/list` com ≥ 20 ferramentas, GET → 405,
  sem chave → 401), registra `<app>-fumaca` no Claude Code em escopo local e exige `✔ Connected`; remove o registro ao
  sair, mesmo em falha. É o que roda quem mexer no protocolo ou no `term.sock`; o teste unitário cobre só o núcleo puro.

## Modo de depuração: selo ao lado do PRO, ferramenta `nota` e a skill (1 nov 2026, fase 3)

- **Selo "DEPURAÇÃO"** ao lado do PRO nas duas barras (`#dep-badge`, `#mini-dep`): apagado em cinza com o modo
  desligado, aceso com ele ligado; o clique alterna para todas as janelas (o mesmo `depuracaoLigar` da paleta) e um
  toast curto diz o que a faixa mostra. No staging nasce aceso. Some em janela estreita junto com o PRO.
- **app-mcp**: ferramentas `nota {texto}` (→ `POST /nota`) e `depuracao {on}` (→ `POST /depuracao`): o Claude Code
  anuncia na faixa o que vai fazer e liga o modo de fora.
- **Skill `testar-no-app`**: passo 0, ligar o modo e anunciar cada passo com `nota`; faixa vermelha = main preso.

## Modo de depuração: o fluxo de ações e a `nota` (1 nov 2026, fase 2)

- **O que entra no fluxo:** cada pedido que chega pelos sockets de controle, com sucesso ou erro, no `handle()` de
  `nav-api.ts`, `gmail-api.ts` e `term-api.ts`: `registrarAcao({ origem, dono, rota, corpo, t0, resultado | erro })`
  (`app/depuracao.ts`). O resumo por rota é puro (`app/depuracao-core.ts`, testado): "`https://… → aba 5 (nova)`",
  "`fechou a aba 5 → recarregou [4]`", "`busca "from:ana" → 3 mensagens`", "`digitou 6 caracteres no t1 + Enter`". O
  detalhe (JSON na faixa) é o pedido com textos cortados em 200 caracteres e sem payload de `/ler` e `/print`.
  Sondas (`/abas`, `/terminais`, `/status`, `/diag`) entram uma vez a cada 30 s por rota; as outras só no log. As
  linhas dos instaladores (`navegador:progress`, `crm:progress`…, `client.ts`) entram como origem `hook`.
- **Rotas novas no `term.sock`:** `POST /nota {texto}` (quem dirige o app de fora anuncia o que vai fazer; aparece
  destacada na faixa) e `POST /depuracao {on: true|false|null}` (liga/desliga; sem `on`, só consulta).
- **Na faixa:** o centro mostra a última ação; clicar abre a lista das últimas 6 (mais nova primeiro), cada uma com o
  JSON do pedido; erro em vermelho, nota em destaque. `--depuracao-travar` passou a valer só no canal staging:
  produção não tem botão de travar.

## Modo de depuração: faixa no topo com build, batimento do main e túnel (1 nov 2026, fase 1)

- **Por quê:** em 31 out, depurando o app de fora, fiquei cego duas vezes: o build instalado não era o meu, e o
  processo principal travou num diálogo do Chaveiro ("meu-bot Safe Storage") sem que a tela dissesse nada. A
  informação existia no app e não estava visível.
- **O que é:** `#depuracao-bar` (`src/renderer/depuracao/faixa.ts`, molde da faixa OFFLINE): esquerda o build
  ("v0.4.0 · branch · commit", de `Resources/build.json`, que o `package.mjs` grava com `git rev-parse`/`branch`;
  em dev, "dev"); centro a última ação que chegou de fora (a fase 2 traz o fluxo inteiro); direita a saúde: "main ok"
  ou, em vermelho, "main sem responder há N s · última marca: …", mais o túnel e os reversos (`nav :porta ·
  gmail :porta`). Regra pura e testada em `lib/depuracao-core.ts`.
- **Batimento:** `src/main/app/depuracao.ts` faz `broadcast("depuracao:batimento")` a cada 1 s. Uma chamada síncrona
  (safeStorage com o diálogo do Chaveiro na tela, spawn do ssh) prende o fio de JS do main e o tique para junto; a
  janela acusa com mais de 3 s sem tique. `marcar(texto)` anuncia a próxima chamada síncrona (antes de
  `safeStorage.decryptString` em conta-google, senha-backup e secrets; antes dos `spawn` do ssh em tunnel.ts), então a
  última marca já está na janela quando o main trava. `--depuracao-travar=<ms>` (só com o modo ligado) prende o
  main de propósito 10 s depois de subir, para conferir que a faixa acusa e volta.
- **Ligado onde:** `--depuracao` força neste processo; senão o gravado (`settings.depuracao: true|false|null`,
  paleta "Modo de depuração: ligar/desligar", vale para todas as janelas); senão o padrão da variante: ligado no
  staging (`caps().canal === "staging"`). IPC: `window:info` traz `depuracao` e `compilacao`; canais
  `depuracao:estado`/`depuracao:ligar`; eventos `depuracao:batimento`, `depuracao:estado`, `depuracao:evento`.
- **A trava do Chaveiro, corrigida na raiz:** `conta-google.ts` decifra cada arquivo de token uma vez e lembra em
  memória (`decifrados`; gravar/apagar invalida; falha ao decifrar não entra no cache). Antes, `contaStatus(host)`
  decifrava a cada sonda do socket do Gmail e a cada religamento, e cada build ad-hoc novo reabria o pedido de senha.
  **Preparar máquina de desenvolvimento:** rodar uma vez `node scripts/assinatura.mjs --criar` (certificado local
  "meu-bot local"); sem ele a assinatura muda a cada build e o macOS pede a senha de novo.

## Fluxo: worktree por PR, conferência pelo DevTools remoto, rebuild enxuto e lembrete de PR (31 out 2026)

- **O que aconteceu nas PRs #48 a #54:** duas sessões (Claude e Cursor) no mesmo checkout trocavam de branch uma
  debaixo da outra, e o hook de rebuild de qualquer uma reempacotava os quatro apps a partir do branch em que o checkout
  estivesse, sobrescrevendo o build da outra em `~/Applications`. Uma conferência na tela foi feita contra o build
  errado. A skill `testar-no-app` não conseguia clicar (Acessibilidade negada ao `osascript`, erro -25211). E cada fase
  de refatoração empacotava quatro variantes para ser sobrescrita minutos depois.
- **Worktree por PR** (`CLAUDE.md`, skill `contribuir`): mudança que vira PR nasce em `../meu-bot-<nome>` a partir de
  `origin/main`; o checkout principal não troca de branch. O que o worktree precisa para empacotar: symlink de
  `node_modules` e `extensao-crm/node_modules`, cópia de `build/suporte` (o `suporte.json` do admin) e de `build/extensao-autenticador` (o `build:extensao` recusa
  symlink) e dos `config/google-*oauth.json`.
- **Conferência pelo DevTools remoto** (skill `testar-no-app`, `scripts/devtools.mjs`): lançar o binário instalado com
  `--remote-debugging-port` e dirigir o renderer (`paginas`, `eval`, `console`); antes, `grep -a` no `app.asar` para ter
  certeza de que o instalado é o seu build. Seletores úteis estão na skill.
- **Rebuild enxuto** (skill `rebuildar`): mudança sem efeito visível empacota só a variante que vai ser conferida.
- **Lembrete de PR** (`scripts/hooks/pr-lembrete.sh`, segundo hook `Stop` em `.claude/settings.json`): ao fim de cada
  resposta, varre o checkout e os worktrees; branch ≠ `main`, árvore limpa, commits à frente de `origin/main`, último
  commit com menos de 1 h e sem PR aberta → devolve `decision: block` com a razão, e a sessão abre a PR pela skill
  `contribuir`, com o corpo certo. Não publica nada por conta própria; lembra uma vez por (branch, commit)
  (`.claude/.pr-check-*`, fora do git); `stop_hook_active` evita o loop; `--check` mostra o que faria. Ficam de fora os
  branches de `.claude/pr-lembrete-ignorar` (ex.: `local-teste`) e os que terminam num merge (integração local).
- **Fora desta mudança, em issue para o Diego:** fazer o hook de rebuild empacotar só a partir do `main` atualizado,
  num worktree fixo, em vez do branch em que o checkout estiver.

## Tutorial 16 "Gmail (Pro)" pela receita nova (31 out 2026, fase 5 da reorganização)

- **O que é:** o primeiro tutorial feito pela receita "Como adicionar um tutorial" do `ARQUITETURA.md`: três arquivos
  (`lib/tutoriais.ts`, `gmail/gmail-guia.ts`, uma linha no `renderer.ts`) e o teste. Cinco passos: ter o Pro (pela
  licença, com "Pedir o Pro ao admin"), conectar a Conta Google (abre a página dela), ler uma mensagem, buscar na
  sintaxe do Gmail, mandar para a lixeira e desfazer. Os três últimos são fatos que a própria página Gmail conta ao
  guia (`GmailDeps.aoUsar` → `gmailGuiaFato`) e ficam lembrados (`lembrar`); cada um tem também o botão manual dos outros
  tutoriais ("Li uma mensagem", "Fiz uma busca", "Testei, funcionou": flags `gmailLido`, `gmailBuscou`, `gmailLixeira`),
  para quem fez no Gmail de fora ou quando o fato não chega ao guia (5 nov 2026). Conta de antes da lixeira
  (`gmailEscreve === false`) vê no passo 5 o aviso para reconectar uma vez.
- **Renumeração:** o Gmail entra como **16**, depois de 15 Entrada rápida (trilha: `after: "claude-login"`); os
  ocultos passam a 17 (status line) e 18 (CRM, nas duas versões); em 3 nov, com o "Ouvir áudios" fora (o Gmail
  virou 15), o 16 "Digitando… no WhatsApp" entrou depois do 3 e os ocultos foram para 17 e 18 (docs/guia/whatsapp.md). O mapa antigo → novo da seção de 31 out continua
  valendo para os 15 primeiros.
- **Fonte `google`:** `known` = a Conta Google da máquina já respondeu (`googleContaStatus`, mais o evento
  `google-conta:changed`); `access` pela licença como o Navegador. `refreshGmailGuia` roda no boot e ao abrir o guia.
- O passo do tutorial 18 (CRM no Gmail) que abre o Gmail web no Navegador foi renomeado para não confundir com a
  página Gmail: "Abrir o Gmail web no Navegador (com a barra do CRM)".

## Guia: `GuideContext` fatiado por fonte (31 out 2026, fase 4 da reorganização)

- **Problema:** `guideCtx()` em `guia-secoes.ts` montava o contexto inteiro do guia (15 fontes) lendo estado de três
  donos diferentes, e era remontado várias vezes por pintura (uma por guia aberto, mais uma em `lembrarFeitos`).
  Adicionar uma fonte exigia mexer lá, além do módulo dono.
- **Agora:** `tutoriais/fontes.ts` é um registro fonte → fatia (`registrarFonte`, `montarGuideCtx`,
  `conferirFontes`), sem import de domínio. Cada módulo registra a própria fatia no `ligar…()` dele, ao lado do
  `refresh…` que a preenche: `{ known, dados }`, com a condição de "conhecida" que antes estava em `guideCtx`.
  `CAMPOS_POR_FONTE` diz que campos cada fonte preenche (teste puro: cada campo tem exatamente uma dona; `produto`
  ficou com o CRM). `ehRemoto()` em `app/ctx.ts` substitui o `remote` que oito fontes recalculavam.
- **Onde cada fatia mora:** claude e fallback em `agente/contas-agente.ts` (com `firstReplyOnHost`, que saiu do
  guia-secoes); whatsapp em `agente-whatsapp.ts` (só `known`: o status vai ao guia por fora); objective, guarda,
  navegador, crm (+ produto), grupos, contas, linkpublico, quickentry e finance nos `*-guia.ts` e módulos de domínio
  respectivos; statusline e support ficam em `guia-secoes.ts` (269 linhas agora).
- **Pintura:** `paintGuide()` monta o contexto uma vez e passa para `lembrarFeitos` e para o título de cada guia aberto.
- **Guarda:** no fim do `renderer.ts`, `conferirFontes()` acusa no console fonte sem registro, como `conferirPassos`.
  Receita completa de "Como adicionar um tutorial" entrou no `ARQUITETURA.md`.

## Guia: um dono por peça (31 out 2026, fase 3 da reorganização)

- **Problema:** `tutoriais/guia-secoes.ts` tinha 790 linhas com os passos de sete assuntos diferentes (objetivo,
  fallback, Navegador, link público, contas CLI, guarda, entrada rápida), o estado do objetivo e o catálogo da página
  Tutoriais moravam no `renderer.ts`, e `refreshObjective` estava no Acervo. Não havia critério de onde pôr uma peça.
- **Critério (agora no `ARQUITETURA.md`):** a tela de um passo mora em `<domínio>/<x>-guia.ts`, junto do estado e do
  `refresh…` que ela lê, e o módulo registra os seus bodies no próprio `ligar<X>Guia()`. Em `tutoriais/` fica só o
  motor; em `renderer.ts`, só a chamada `ligar<X>Guia()`.
- **Movimentos:** `navegador/navegador-guia.ts` (Navegador ×3, `navInstState`, `refreshNavInst`, `abrirLinkDoChat`,
  evento `navegador:progress`), `agente/objetivo-guia.ts` (objetivo ×3 + `objectiveState/Msg/Draft` com setters +
  `refreshObjective`/`objectiveDo`, antes no renderer e no Acervo), `agente/link-publico-guia.ts`,
  `agente/contas-cli-guia.ts` (contas + evento `contas:evento` + "Entrar no Cloudflare"), `whatsapp/guarda-guia.ts`
  (+ `guardaMsg`, antes no renderer), `configuracoes/entrada-rapida-guia.ts`, `fallback-order` para
  `agente/contas-agente.ts`, e o catálogo da página Tutoriais (`tutoriaisPage`, `tutNext`) para
  `tutoriais/catalogo.ts` com `ligarCatalogo()`. `guia-secoes.ts` ficou com `guideCtx()`, suporte e status line
  (319 linhas) e importa dos donos o estado que o contexto lê (`navInstState`, `guardaState`, `contasState`,
  `linkPublico*`). O `crm-guia` importa `renderNavOpen`/`navInstState` direto do Navegador, sem passar pelo `ctx`.
- **Regra do ARQUITETURA respeitada:** estado que outro arquivo grava ganhou função (`setObjectiveState`,
  `setGuardaMsg`, `setTutNext`); os getters/setters do `ctx` apontam para elas, então `ctx.objectiveState = …`
  continua valendo onde já era usado. Nada novo entrou no `ctx`; saíram `renderNavOpen` e `navInstState`.
- Comportamento igual na tela; `npm test` segue verde (841).

## Guia: registro de passos no lugar da cadeia de `if/else` (31 out 2026, fase 2 da reorganização)

- **Problema:** `tutoriais/tutoriais.ts` desenhava o corpo de cada passo com 44 ramos `else if (step.body === …)`,
  quase todos chamando um `ctx.renderXxx` definido em outro módulo e exposto no `ctx` só para fugir do import
  circular. Para entender o passo do CRM eram quatro arquivos (definição, cadeia, `crm-guia.ts`, `ctx`).
- **Agora:** `tutoriais/passos.ts` é um registro `body → renderizador` (`registrarPassos`, `renderPasso`,
  `conferirPassos`), sem import de módulo de domínio (não há ciclo). Cada módulo registra os seus bodies dentro do
  próprio `ligar…()`: `contas-agente` (login do Claude, contas), `agente-whatsapp` (agente, quem responde, áudio),
  `grupos` (novo `ligarGrupos`), `crm-guia`, `financeiro-guia` (novo `ligarFinanceiroGuia`) e `guia-secoes` (o resto).
  Os ramos que eram código solto na cadeia viraram funções nomeadas no módulo dono (`renderClaudeLoginPasso`,
  `renderReplyChoicePasso`, `renderCloudflareEntrar`).
- **O que não mudou:** um renderizador pode devolver `false` ("não desenhei") e o guia cai para o botão de ação do
  alvo, como a cadeia fazia quando o `reply-choice` ainda não tinha o status do WhatsApp; o QR inline do pareamento
  e o botão de ação continuam em `renderGuide`. O painel do tutorial concluído (cadeia por `t.id`) fica para depois.
- **Guarda:** no fim do `renderer.ts`, depois do último `ligar…()`, `conferirPassos(TUTORIAIS)` acusa no console
  qualquer body sem renderizador; um body sem registro mostra "Este passo ainda não tem tela nesta versão do app".
  Saíram 27 getters `render*`/`clGuide`/`xaiGuide`/`paintXaiLogin`… do `ctx` que só a cadeia usava.
- Teste: `tutoriais.test.mjs` registra stubs para todos os bodies e confere `conferirPassos`, o erro ao repetir e o
  `false`.

## `lib/tutoriais.ts` fica só com o motor dos tutoriais (31 out 2026, fase 1 da reorganização)

- **Problema:** o arquivo puro dos tutoriais carregava 20 exports que não são tutorial, só porque o guia foi o
  primeiro a precisar deles: política de resposta do WhatsApp (cartões, `replyChoiceOf`, `listedNumbers`,
  `parseWaNumbers`), grupos (`grupoAlvo`, `quemResumo`…), fallback de modelos (`FALLBACK_PRIMARIES`,
  `fallbackOrderText`) e objetivo (`OBJECTIVE_OPTIONS`, `LEVEL_OPTIONS`). Quem mexia na regra do WhatsApp abria o
  arquivo dos tutoriais.
- **Agora:** cada regra tem o próprio arquivo puro em `src/renderer/lib/`: `whatsapp-resposta.ts`,
  `whatsapp-grupos.ts`, `fallback.ts` e `objetivo.ts`, com teste próprio em `scripts/tests/` (`whatsapp-resposta`,
  `whatsapp-grupos`, `fallback`, `objetivo`). `lib/tutoriais.ts` importa de volta só o que os passos usam
  (`grupoAlvo`/`nomeDoGrupo`/`quemResumo`/`quemEscolhido`, `FALLBACK_PRIMARIES`, o tipo `FallbackProvider`) e não
  reexporta nada: quem precisa da regra importa do arquivo dela. Comportamento igual; só mudou o endereço.
- **Plano completo da reorganização** (fases 2 a 5: registro de passos no lugar da cadeia de `if/else`, um dono por
  peça de guia, `GuideContext` fatiado por fonte, tutorial do Gmail pela receita nova): seção "Como adicionar um
  tutorial" do `ARQUITETURA.md` quando as fases entrarem; até lá, o critério está nas PRs de cada fase.

## Tutoriais renumerados na ordem da trilha (31 out 2026)

- **Problema:** a lista de Tutoriais sai na ordem do array `TUTORIAIS`, mas os números eram fixos de quando cada um
  nasceu (os desmembrados ganharam 15 e 16 e ficaram logo depois do 1 e do 2). Na tela saía 1, 15, 2, 16, 5, 7, 9,
  12…, e os dois tutoriais de CRM dividiam o 10 sem haver 11. Confuso, principalmente nos arquivados do root.
- **Agora:** número = posição na trilha. Os que podem aparecer na lista são 1..15 sem buraco (o que some numa máquina
  é só o que ela não oferece: suporte, guarda, financeiro, link público). Os `oculto` por decisão de produto foram
  para o fim do array e da numeração: 16 (status line) e 17 (CRM, nas duas versões excludentes, Gmail e Streak).
  O teste "trilha numerada" trava a ordem, a contiguidade dos visíveis e o array ordenado.
- **Mapa antigo → novo** (o diário abaixo desta seção já usa os números novos; commits, issues e PRs anteriores a
  31 out usam os antigos): 1→1 Entrar no Claude · 15→2 Mais contas do Claude · 2→3 WhatsApp · 16→4 Ouvir áudios ·
  4→5 xAI · 5→6 Fallback · 6→7 Suporte · 7→8 Objetivo do WhatsApp · 8→9 Guarda · 9→10 Navegador · 12→11 Grupos ·
  13→12 Contas na máquina · 14→13 Financeiro · 17→14 Link público · 18→15 Entrada rápida · 3→16 Status line (oculto) ·
  10→17 CRM no Gmail e CRM pelo WhatsApp (ocultos). O 11 antigo ("Extensões no Navegador") já tinha sido removido.
- Toda menção "tutorial N" em `src/`, `scripts/`, `docs/` e nos textos da tela foi trocada pelo mapa; o `number` é
  usado só como rótulo (`tutorialBadge`, `guideTabTitle`, `tutorialNumber`), o progresso para o admin vai por id.

## Tutorial 4 "Ouvir áudios" sai: o áudio é da máquina (3 nov 2026)

- **Problema:** clicar em "Responder em áudio" numa box sem ffmpeg dava "ffmpeg não encontrado … (apt install
  ffmpeg)", um apt que a pessoa não consegue rodar (sem root), e o painel mandava para o "Tutorial 4 · 0 de 2", que
  pararia no mesmo ffmpeg. O `ensureTranscription` já ligava a transcrição sozinho depois de parear, mas no OpenClaw
  ele criava um venv por usuário (~500 MB) que exige ffmpeg; a falha ficava numa linha de log que ninguém via.
- **Agora, a máquina:** o transcritor compartilhado do root (`/opt/transcriber`, `transcritorSh`) ganha o
  `bin/transcrever-texto` (imprime o texto; é o `cli` de `tools.media.models` do OpenClaw) ao lado do `bin/transcrever`
  do Hermes; decodifica pelo PyAV, sem ffmpeg. O item "Transcritor de áudio" de Preparar máquina deixa de depender do
  Hermes global (`TRANSCRITOR_ESTADO_SH`; máquina preparada antes acusa "aplicar de novo"). O
  `install-transcricao.sh` prefere o compartilhado (nada baixado; o venv antigo do usuário sai) e só cai no caminho por
  usuário quando ele não existe; sem ffmpeg e sem sudo sai com **3** (como o `install-tela.sh`), e o `install-voz.sh` idem.
- **Agora, o app:** o status do WhatsApp traz `audioMaquina` (a máquina tem o transcritor do root ou o ffmpeg;
  `transcritor-core.ts`, sonda nos dois motores), `audioDesligado` (marca `~/.local/share/meu-bot/audio-desligado`,
  criada ao desligar e apagada ao ligar: o app não religa o que alguém desligou de propósito), `audioLigando` e
  `audioErro`. O cliente registra um observador do `whatsapp:status` (`setObservadorStatus` em `ipc/shared.ts`): a
  cada leitura, se conectado, com a capacidade `audio`, `audioIn` false, a máquina pronta e sem a marca, chama o
  mesmo `ensureTranscription` (uma vez por máquina por sessão quando falha). Quando o admin prepara a máquina, a leitura
  seguinte liga sozinha. O admin não registra observador: ele lê a máquina da pessoa, não instala nela.
- **Tela:** a linha "Ouvir áudios" mora no painel de gerência do tutorial 3, antes de "Responder em áudio", e decide por
  `estadoOuvir` (`lib/audio-ouvir-core.ts`, molde do Computador): ✓ ativo · ligando sozinho · "A transcrição precisa do
  admin para ligar" (com "Conferir de novo") · o botão "Ativar transcrição" de reserva, com o motivo da falha
  automática. No admin, "Ativar transcrição" some quando a máquina não tem o necessário e a nota aponta Preparar máquina.
- **Tutorial 4 sai e a trilha é renumerada** (número = posição; nada persiste por número, tudo por id):
  1→1 Claude · 2→2 Mais contas · 3→3 WhatsApp · 4 (Ouvir áudios) sai · 5→4 xAI · 6→5 Fallback · 7→6 Suporte ·
  8→7 Objetivo · 9→8 Guarda · 10→9 Navegador · 11→10 Grupos · 12→11 Contas na máquina · 13→12 Financeiro ·
  14→13 Link público · 15→14 Entrada rápida · 16→15 Gmail · 17→16 Status line (oculto) · 18→17 CRM (ocultos).
  Toda menção "tutorial N" em `src/`, `backend-colima/` e `scripts/tests/` foi trocada pelo mapa (e as que já
  estavam desatualizadas, acertadas); o diário abaixo mantém os números da época.

## Configurações enxutas e tutorial 15 "Entrada rápida" (30 out 2026)

- **Saíram das Configurações** (pedido do produto: a pessoa leiga não deve mexer nisso): Conexão (modelo padrão e porta
  do backend), Aparência e avisos (tema, zoom, notificações), Entrada rápida (interruptor e atalho) e Inicialização
  (abrir ao entrar no Mac). Ficaram só Segurança, Sobre e atualização, Suporte e Sua conta. O `Salvar` manda um
  `setSettings({})` e fecha; os campos removidos continuam no `settings.json` e nos tipos (`SettingsView`/`SettingsUpdate`),
  só a tela não os oferece mais.
- **Onde cada coisa ficou:** o modelo de cada conversa continua no seletor da caixa de texto; a porta do backend é
  ajustada pelo seletor de máquinas; a paleta (Cmd+K) ganhou "Backend desta máquina" (modelo padrão · porta), que mostra
  um toast com a informação, acessível pelo chat; o zoom segue no menu Visualizar, na paleta e no segmento do rodapé;
  o tema fica no valor gravado (`system` por padrão). O tutorial 6 (fallback) lia o `<select>` do modelo das
  Configurações e agora lê `ctx.settings.backendModelForHost`.
- **Entrada rápida sempre ativa:** `getQuickEntry()` devolve `enabled: true` ignorando um `false` gravado por versões
  antigas. O gravador de atalho virou o tutorial 15 (`entrada-rapida`, after 1, fonte `quickentry` = as configurações
  chegaram): passo 1 "Escolher o atalho" (`quick-atalho`: o campo salva a combinação na hora e mostra ativo / em uso /
  inválido; concluído com `quickEntryStatus === "registered"`), passo 2 "Mandar uma mensagem pela janela flutuante"
  (`quick-testar`: botão "Mostrar a janela flutuante"; a flag `quickUsado` é gravada quando `ui:quick-submit` chega,
  com "Funcionou" de fallback; `lembrar`).
- **Interruptores travados por enquanto:** "Avisar pelo meu WhatsApp" (Segurança) e "Atualizar sozinho quando o Mac
  estiver ocioso" (Sobre) aparecem ligados e desabilitados. O main devolve `atualizarOcioso: true` sempre
  (`getAtualizarOcioso`); ao abrir as Configurações, uma máquina com o aviso desligado é religada (`setAlertPrefs`).

## Onboarding guiado (15 out 2026)

- Quando a janela abre sem nenhuma conversa na máquina e `settings.onboarding === "pending"`, em vez
  de criar a conversa automática aparece um cartão flutuante no alto da área de conversa
  (`#onboard`). Cinco passos, cada um é uma ação da pessoa que o renderer detecta: abrir a lista (☰/Cmd+B),
  abrir e fechar a paleta (⌘K, Esc), abrir e fechar as Configurações, criar a conversa (Novo/Cmd+T) e
  enviar a mensagem de exemplo, que já nasce na caixa de texto (`EXAMPLE_MESSAGE`).
- "Pular" em qualquer passo marca `skipped` e cria a conversa normal. Enviar a mensagem marca `done`.
  A flag vive em `settings.json` (`settings-normalize.ts`, `settings:set` só aceita done/skipped), nunca
  em `conversations.json`, porque não é dado de conversa.
- Feedback de cada passo é sorteado em `lib/onboarding.ts` (`pickFeedback`): 40 % frase curta, 30 % ícone,
  30 % nada; nunca repete o anterior e dois "nada" seguidos viram ícone. Máquina de estados pura
  (`advanceOnboard`), testada em `onboarding.test.mjs`.
- Para ver de novo: `"onboarding": "pending"` no `settings.json` e abrir uma máquina sem conversas.
- Abertura (`#intro`, `playIntro`): só na primeira vez (`localStorage.introSeen`; respeita
  prefers-reduced-motion). "meu-bot" discreto no centro → pill da máquina se materializa abaixo →
  backend e túnel lado a lado, mais rápido → o túnel acende verde com um pulso curto e segura. Espera o
  túnel real ficar pronto por no máximo 500 ms; se não, mostra o estado real (amarelo) e some. ~1,5 s,
  2 s no pior caso. Roda antes do onboarding, cobrindo a janela enquanto as abas voltam.
- Onboarding reduzido a 4 passos: criar a conversa pelo botão Novo já envia a primeira mensagem sozinho
  (`sendText(tab, EXAMPLE_MESSAGE)`) e o cartão vira a transição final (`FINAL_MESSAGE`, 3,2 s).
  Cmd+K agora fecha a paleta também (o `stopPropagation` do input engolia o atalho global); Cmd+, abre e
  fecha as Configurações (`openSettings`, `dialog.open`).
- Paleta: "Rever onboarding e abertura" limpa `introSeen`, grava `onboarding: pending` (o `settings:set`
  passou a aceitar "pending") e inicia o onboarding na janela atual, mesmo com conversas. A abertura
  toca na próxima janela que abrir.
- Cmd+, saiu do keydown do renderer (não funcionou para o usuário) e virou item de menu nativo
  "meu-bot › Configurações…" (`menu.ts`, acelerador tratado pelo Electron) → `ui:toggle-settings` na
  janela de máquina focada → abre ou fecha o `<dialog>`. Seletor e alívio ignoram.
- Onboarding, passo "Primeira conversa": o botão Novo recebe `.attention` (pulso na cor de destaque)
  até ser clicado; sem movimento, vira um anel fixo.
- Atalho de conversa nova: Cmd+T virou Cmd+N (Cmd+Shift+N continua sendo a janela nova, pelo menu).
- Abertura animada virou opção: caixinha "abrir direto" no rodapé do seletor (`settings.openDirect`,
  padrão true = sem abertura). Desmarcada, a abertura toca toda vez que uma janela abre. O `introSeen`
  do localStorage saiu; a ação da paleta virou só "Rever onboarding".
- Caixinha "onboarding feito" no rodapé do seletor (`settings.onboarding`): marcada = done, respeita;
  desmarcada = pending, força o onboarding na próxima janela de máquina, mesmo com conversas (as abas
  voltam por baixo do cartão). O renderer começa o onboarding sempre que a flag está pendente.
- "onboarding sempre" foi removido no mesmo dia (o usuário não gostou). Rodapé do seletor ficou com
  três controles curtos: ⇅ sincronizar ssh e dois interruptores (15 out, mesmo `.switch` da lista):
  "Intro" (ligado = abertura animada; grava `openDirect` invertido) e "Onboarding" (ligado = guia na
  próxima janela; grava `onboarding` pending/done invertido). Ligado = tem. O `label.switch` precisa de
  `-webkit-app-region: no-drag`: o seletor inteiro é região de arrasto e o clique no rótulo virava arrasto.
- Desenho novo do seletor (18 dez 2026, a partir de duas imagens do usuário): cabeçalho com o ícone num quadrado
  tingido da cor do app, título curto ("Escolha" / "Suporte") e a versão numa pílula; teclas em `kbd`; abas com o
  contador numa pílula; busca com lupa; rodapé em faixa, com avatar, nome e prazo. "Sincronizar ssh", "Intro" e
  "Onboarding" saíram do rodapé para uma linha própria (`#pk-ferramentas`), fora do detalhe da máquina, porque valem
  também com a lista vazia; no admin essa linha some e o sync mora na barra de ações. A cor identifica o app nos dois
  temas: `body.admin` e `body.admin-mode` trocam `--accent` no `tokens.css` (admin verde, meu-bot azul); os tingidos
  (`--accent-suave` e afins) são declarados no `body`, e não no `:root`, para acompanhar essa troca. Saíram o brilho
  atrás do cabeçalho e o brilho correndo no "Abrir"; ficaram a chegada, o "Abrindo… ✓" e o piscar do "Instalar
  backend". Acima de 760 px a coluna do seletor para em 720 px e fica centrada (`--pk-margem`, só em `body.seletor`:
  Produtos e Contas usam a mesma folha e querem a largura toda).
- Seletor sem a linha das teclas (18 dez 2026, pedido do usuário ao ver o desenho novo): saiu do cabeçalho o
  "↑ ↓ escolhe · Enter abre · Esc fecha" (`<p class="teclas">` e as regras de `.teclas` e `kbd`). As teclas continuam
  valendo (`picker.ts`, o `keydown` do documento); só deixaram de ser anunciadas.
- Linhas e cartão do seletor (18 dez 2026, segunda etapa do desenho novo): cada linha tem duas alturas, o nome em
  cima e, embaixo, em mono, o endereço (no admin: máquina · endereço · conta, de `personMeta`, `lib/admin-view.ts`);
  à direita, "janela aberta" sobre o "visto há…". A máquina pronta sai num cartão em grade (Sistema, Arquitetura, o
  agente ou Backend, Modelos em etiquetas), montado a partir de `fatos` (`describeProbe`, `lib/probe-text.ts`); o
  `text` da sondagem não mudou e continua sendo o que "Copiar erro" e a dica da vista simples usam. Aviso, erro,
  "verificando…" e instalação usam o mesmo cartão no tom do estado, sempre por `pintarStatus` (`picker.ts`): nada
  escreve direto no `#pk-status`. Até 520 px a grade vira uma coluna e o "visto há" desce para uma terceira linha; na vista
  simples a sublinha some e o cartão diz só "Pronto para abrir".
- Onboarding: "pular" virou texto pequeno em cinza (não se clica por reflexo); pular mostra o cartão
  "Onboarding pulado" por 4,5 s com o caminho para refazer (`SKIPPED_MESSAGE`). A lista de conversas
  entra deslizando com um brilho azul (`.sidebar.reveal`), para quem aperta Cmd+B olhando o teclado.
- Barra de escrever recolhida (19 dez 2026): a faixa "⌃ Escrever" só aparece com uma conversa na frente. Com uma
  página na frente (Usuários, Suporte, Auditoria, Tutoriais…) a caixa fica desligada (`syncComposer`, sem aba ativa),
  e a faixa oferecia trazer de volta o que não dá para usar: `paginas.ts` marca o body com `pagina-na-frente` a cada
  troca e o `style.css` esconde a `.composer-mini`. A barra volta pelo Cmd+B ou ao voltar para a conversa.

## Mapa de variantes: meu-bot e meu-bot-admin (16 out 2026)

Um código, dois apps. O que muda por variante mora em lugares conhecidos; o resto é comum. Pergunta que o
mapa responde ao abrir um arquivo: isto é admin, cliente ou dos dois?

| Onde | Variante | O quê |
|---|---|---|
| `src/main/variant-core.ts` | comum (puro) | `resolveVariant` (variant.json / `MEU_BOT_VARIANT`) e `capsFor` → `Capabilities` (`chat`, `pair`, `login`, `manageWa`, `tunnel`, `install`, `supportClient`, `supportAdmin`). Testado. |
| `src/main/variant.ts` | comum | `appVariant()`, `caps()`, `isAdmin()`, `appTitle()`: só a leitura do arquivo e o cache. `isAdmin()` não aparece em mais nenhum lugar do main. |
| `src/main/ipc-policy.ts` | comum (puro) | `SHARED_CHANNELS`, `CLIENT_CHANNELS`, `ADMIN_CHANNELS`: todo canal IPC está em exatamente uma lista. Testado contra os quatro preloads. |
| `src/main/ipc/registry.ts` | comum | `handleShared` / `handleClient` / `handleAdmin` / `onShared`, tipados pelas listas: canal sem lista não compila. No admin, canal de cliente vira stub que recusa; no cliente, canal de admin recusa. Registro duplicado acusa na subida. |
| `src/main/ipc/{context,shared,client,index}.ts` | comum e cliente | helpers de origem (`hostFromEvent`, `ownedConversation`); handlers comuns (leituras, configurações, memória, menu do WhatsApp, terminal); handlers só do cliente (chat, parear, logins, instalar, suporte lado da pessoa). `registerIpc(deps)` registra os três grupos. |
| `src/main/admin/` | admin | `ipc.ts` (`admin:*`), `picker-source.ts` (seletor de pessoas), `support-admin.ts`, `user-data.ts` (userData próprio: `~/Library/Application Support/meu-bot-admin`; o Electron nomearia a pasta pelo productName, "meu-bot" nos dois apps, e aí os dois dividiriam configurações, conversas e a trava de instância única: abrir um fechava o outro calado. Corrigido em 16 out, com migração do `pessoas.json`). Só `main.ts`, `ipc/index.ts` e `picker.ts` importam daqui. |
| `src/main/client/support.ts` | cliente | suporte do lado da pessoa. |
| `src/main/picker.ts` | comum | `initPicker(source: PickerSource)`; `clientPickerSource` mora aqui; os canais comuns do seletor também. |
| `src/main/wa-menu.ts` | comum (puro) | itens do menu "…" do WhatsApp por capacidade. Testado. |
| `src/main/updater-core.ts`, `src/main/update-download.ts`, `src/main/proc.ts`, `src/main/updater.ts` | comum | atualização automática do próprio app pelo GitHub Releases (ver as seções abaixo; a de 24 out é a vigente). Núcleo puro, download com retomada e processo filho testados. |
| `src/renderer/renderer.ts` | comum | `caps` (de `window:info`) no lugar de "é admin?": `caps.chat`, `caps.login`, `caps.install`, `caps.supportClient`; o arranque do admin chama `mountSuportePage`. |
| `src/renderer/admin/` | admin | `suporte-page.ts` (fábrica com dependências explícitas, como `snake.ts`), `picker-chrome.ts` (seletor de pessoas). |
| `src/renderer/lib/admin-view.ts` | admin (puro) | textos e linhas da página Suporte e do seletor. Testado. |
| `src/renderer/admin.css` | admin | `body.admin-mode`, `body.admin`, `.admin-*`; linkado em `index.html` e `picker.html`, copiado no `build:renderer`. |
| `src/shared/ipc.ts` | tipos | `MeuBotApi = MeuBotSharedApi & MeuBotClientApi & MeuBotAdminApi` (idem `PickerApi`); os preloads expõem `sharedApi`, `clientApi` e `adminApi` num só objeto. |

Regras:

- Arquivo exclusivo de uma variante começa o cabeçalho com `Variante: admin` ou `Variante: cliente`.
- Canal IPC novo: entra numa lista de `ipc-policy.ts`, no grupo certo do preload (`sharedApi`/`clientApi`/
  `adminApi`) e na interface `*Api` correspondente. O teste `scripts/tests/ipc-policy.test.mjs` confere que
  todo canal dos preloads tem política, que cada grupo do preload só usa canais da própria lista e que o que
  escreve na máquina da pessoa é só do cliente.
- `src/shared/` fica só com tipos: o `build:renderer` sobrescreve `dist/shared/ipc.js` com ESM, e o main
  (CJS) quebraria se houvesse valor lá. Lógica pura comum vive em `src/main/*-core.ts` ou
  `src/renderer/lib/`.
- `admin/` pode importar do resto; o resto não importa de `admin/` (só os pontos de composição acima).
- No renderer, decidir por capacidade (`caps.x`), nunca por variante: uma terceira variante um dia não exige
  novos `if`.
- Dev: `npm run dev` (cliente) e `MEU_BOT_VARIANT=admin npm run dev` (admin). Com o app instalado aberto, a
  trava de instância única (pelo userData) faz um dev sair calado; para testar ao lado dele:
  `./node_modules/.bin/electron . --user-data-dir=<pasta> --remote-debugging-port=9333` e
  `node scripts/devtools.mjs --porta=9333 paginas` lista as janelas (o mesmo script dirige o app instalado; ver a
  skill `testar-no-app`).

## Atualização automática do app (16 out 2026)

Como no Grok Bot (que usa a infra do Cursor com app assinado pela Anysphere), mas sem assinatura da Apple: o
meu-bot é assinado ad-hoc, então o `autoUpdater` do Electron (Squirrel) não serve e o app se atualiza sozinho.

- Publicar: `npm run release` (`scripts/release.mjs`): exige árvore limpa e `gh auth login`; empacota as duas
  variantes (`fuses.mjs --no-install`, sem tocar nos apps deste Mac), zipa cada `.app` com `ditto -c -k
  --keepParent` em `out/<app>-<versão>-<arch>.zip`, cria a tag `v<versão>` e a release no GitHub
  (`diegofornalha/meu-bot`, público) com os dois .zip. O .dmg continua sendo o instalador da primeira vez.
- No app (`src/main/updater.ts`, só empacotado; `MEU_BOT_NO_UPDATE=1` desliga): 20 s depois de abrir e a cada
  6 h consulta `/releases/latest` (sem token; 404 = ainda sem release), escolhe o asset desta variante e
  arquitetura (`escolherRelease`, puro, testado), baixa para `userData/update`, extrai, confere a versão e o bundle
  id do Info.plist e tira a quarentena (assinatura e identidade: ver a revisão de 22 out abaixo). Pronta, avisa as janelas (`update:ready`): faixa
  "meu-bot X pronto para instalar · Reiniciar e atualizar" (`update:apply` troca o .app que está rodando e as
  cópias em `~/Applications` e na mesa com o mesmo bundle id, e reabre). Sem clique, a troca acontece calada ao
  sair do app (`will-quit`): a próxima abertura já é a nova. Canais comuns (`update:state`, `update:apply`).
- A versão do meu-bot de cada pessoa aparece para o admin na saúde da máquina (abaixo).

### Release automática depois do merge (10 nov 2026)

`scripts/release-auto.mjs`, um agente do launchd neste Mac (a chave da release está no Chaveiro daqui, e `build/suporte`
e os clients do Google ficam fora do git: GitHub Actions não serve). A cada 10 min ele olha o `origin/main` e decide
uma coisa (`decideRodada`, `scripts/release-core.mjs`): staging 10 min depois do último merge; estável 24 h depois, se
o `meu-bot-staging` deste Mac recebeu a versão pelo atualizador e a confirmou (`saudeStaging`); e o PR da base nova
depois da estável. Os dois staging deste Mac deixaram de ser builds locais (`rebuild-auto.sh` não os empacota mais),
porque um build local sai com a versão sem sufixo e nunca recebe a `-staging.N`. O CI (`scripts/release-checar.mjs`)
recusa já no PR o componente da máquina que mudou sem subir a versão. Detalhes na skill `publicar`.

A cada rodada o agente também limpa o `out/` do worktree dele (`scripts/release-limpar.mjs`), que cresce cerca de 1,1 GB
por staging: ficam os instaladores das 2 últimas versões de cada app (`VERSOES_NO_OUT`), e só sai o arquivo que está
igual no GitHub (o sha256 do asset). Nada os lê depois de publicados: o atualizador baixa do GitHub, e a promoção e os
derivados empacotam de novo.

### Windows (x64, cliente remoto)

Os produtos marcados `windows` em `src/main/app/variant-core.ts` (hoje só o `meu-bot-staging`) saem também para
Windows, do mesmo Mac e na mesma release: `scripts/release.mjs` empacota com `--plataforma win32`, grava os fuses,
monta o instalador (`scripts/instalador-win.mjs`, NSIS por usuário, sem pedir administrador) e o assina com a mesma
chave Ed25519. O asset é `<app>-<versão>-x64-setup.exe` mais o `.sig`; se essa etapa falhar, a release inteira não sai.
À mão: `npm run dist:staging-win`.

No Windows o app é cliente de máquinas por SSH: `capsFor` desliga as capacidades que nasceram só no macOS
(`CAPS_DE_PLATAFORMA`: o host local, o terminal local, os atalhos na mesa, o agente no Navegador, o controle remoto, o
painel Computador, os semáforos na barra e a tecla ⌘), menos as que já foram portadas (`CAPS_JA_NO_WINDOWS`), e o
túnel não usa conexão compartilhada (`ssh-opcoes-core.ts`). Portar uma é pôr o nome nessa lista, com a prova, no mesmo PR.

**Controle externo (MCP) no Windows** (`controleRemoto`, a primeira portada, 1.11.0): o servidor é o mesmo do macOS e
atende as ferramentas no próprio processo (`term-api.ts › atenderNoApp`); o socket Unix do controle local
(`startTermApi`) não sobe lá. O botão Instalar acha o `claude.exe` do instalador nativo ou o `claude.cmd` do npm e o
roda sem shell, pelo alvo do atalho (`src/main/claude-code/cli-core.ts`); sem isso fica o "Copiar comando", para o
PowerShell. Quem já tinha o app no Windows recebe o controle externo **desligado**: toda instalação nova já gravava
`mcpLigado: true` sem a seção existir lá, então na primeira abertura o `settings.ts` desliga uma vez (arquivo sem a
marca `mcpRevisto`, `desligaControleDeAntes`). Instalação nova nasce ligada, como no macOS. Depois de um "Permitir
suporte", o servidor só continua de pé se a pessoa tem o controle externo ligado (`ficaDepoisDoSuporte`). A prova no
runner é a do modo `-f suporte=true`, que depois do suporte liga e desliga o controle da pessoa e confere que a chave
dela entra e deixa de entrar.

**Moldura da janela no Windows** (`caps.botoesNaBarra`, `CAPS_SO_WINDOWS`, 13 dez 2026): a janela principal, o seletor
e o alívio não têm mais a barra de título branca do sistema. A barra do app vai até o topo e os botões da janela
(minimizar, maximizar, fechar), nativos, ficam por cima dela, à direita, como os semáforos do macOS à esquerda
(`molduraDaJanela`, `src/main/app/moldura-core.ts`: `titleBarStyle: "hidden"` com `titleBarOverlay` de fundo
transparente; `moldura.ts` repinta os símbolos quando o tema muda e ajusta a altura dos botões à faixa do topo, que a
página mede e avisa por `window:barra`, zoom incluído). A página recebe a classe `botoes-na-barra`: a faixa do topo é
sempre a barra do app (ou a recolhida) e os avisos (sem conexão, atualização, depuração) descem para baixo dela; a
folga à direita vem do sistema (`env(titlebar-area-*)`, com 138 px de reserva). Com 138 px a menos, os degraus de
largura da barra chegam antes (840 e 700 px) e abaixo de 460 px "Configurações" fica só com o ícone. O menu do Windows
não aparece, mas os atalhos dele continuam valendo (provado com o `Ctrl+,`). A prova é o modo `-f moldura=true` do workflow "Windows" (`MEU_BOT_FUMACA_MOLDURA`,
`src/main/app/moldura-prova.ts`): abre a janela de uma máquina, mede em seis larguras (de 840 a 360 px, com a barra à
mostra e recolhida) se o conteúdo da faixa acaba antes dos botões, se os botões têm a altura dela e se a página não
passa da janela (no Windows isso vira barra de rolagem na janela inteira; no macOS a rolagem é escondida e ninguém
vê: foi assim que a prova achou a faixa de depuração empurrando a página com o erro do túnel), aperta
`Ctrl+,` e fotografa a tela inteira (`moldura-clara.png`, `-lateral`, `-configuracoes`, `-escura`, `-recolhida`,
`-360`, `-360-lista`, `-360-recolhida` e, desde o trilho, `-trilho`, no artefato; desde 19 dez 2026 também mede a janela com a lateral à mostra,
larga e em 360 px). Arrastar a janela pela barra e encaixar (Snap) não são provados lá: são do sistema.
**Textos por plataforma** (13 dez 2026): os textos da tela são escritos para o macOS ("Cmd+K", "⌘K", "Option+clique",
"neste Mac", "no Finder") e passam por uma regra na hora em que são criados. Teclas: `dica(texto)` e `rotulo("⌘⇧B")`
(`src/renderer/lib/teclas.ts`, sobre o `teclas-core.ts`; com `noTerminal`, o atalho apertado dentro do terminal ganha
o Shift no Windows, porque lá a Ctrl sozinha é do shell). Computador: `textoDaPlataforma(texto)` troca "Mac", "macOS",
"Finder" e "Keychain" e deixa em paz a frase que já cita o Windows; `porPlataforma(mac, windows)` serve quando a frase
muda mais que isso (`src/renderer/lib/plataforma.ts`). O HTML fixo passa por `textosDaPagina()` ao abrir a janela: todo
`title` e `placeholder`, e o texto dos elementos marcados com `data-do-mac`. No main, `esteComputador()` e os irmãos
(`src/main/app/computador.ts`). O teste `scripts/tests/textos-por-plataforma.test.mjs` varre o renderer: texto novo
que cita tecla do Mac sem passar pela regra reprova, e texto fixo do HTML que cita o Mac sem `data-do-mac` também.
Ficam de fora, por enquanto, as mensagens de erro do main que só acontecem em caminho do macOS (host local, admin,
usuários do Mac) e as da Conta Google.
**Computador no Windows** (`telaComputador`, a segunda portada, 13 dez 2026): a página não tinha nada do macOS. Ela
pergunta à máquina por SSH (`execNaMaquina`), instala com `ssh` e `scp` (`installTela`) e abre o noVNC por um forward
(`ensureForwardExtra`), os mesmos caminhos da ponte e dos módulos no Windows. Vale para qualquer máquina por SSH,
inclusive o "Este Windows" (o usuário da distro tem sudo sem senha, então o instalador da tela roda sozinho). A prova
no runner é o modo `-f tela=true` (`MEU_BOT_FUMACA_TELA`, `src/main/maquina/tela-prova.ts`): prepara o "Este Windows",
instala a tela nele com o código do botão, liga, pede o endereço e confere que o noVNC responde em `127.0.0.1` pelo
forward. O que a prova não vê: a imagem dentro do `<webview>` e o clique nela.

**Atalhos na mesa no Windows** (`atalhosMesa`, a terceira portada, 13 dez 2026): o botão de atalho de cada máquina no
seletor (e o de alívio) cria um `.lnk` na Área de Trabalho que chama o app com `--host=<máquina>` (ou `--alivio=`),
no lugar do applet do macOS (`src/main/app/shortcuts.ts`, com a parte pura em `shortcuts-core.ts`). O ícone é o mesmo
desenho (quadrado arredondado na cor sorteada, com o emoji), num `.ico` de seis tamanhos gravado em
`%APPDATA%\<app>\atalhos\`, com nome novo a cada criação (o Explorador guarda o ícone pelo caminho). A descrição do
`.lnk` leva a marca do app (`meu-bot-shortcut-v1 <nome>`): só atalho com ela é substituído ou removido, e remover
apaga o ícone junto. Com o app aberto, o duplo clique vira `second-instance` na instância principal, como no macOS.
A prova no runner é o modo `-f atalhos=true` (`MEU_BOT_FUMACA_ATALHOS`, `src/main/app/shortcuts-prova.ts`): cria os
dois atalhos, confere alvo, argumento, descrição e o `.ico`, abre o atalho e espera o pedido chegar ao app, recusa um
atalho alheio de mesmo nome e remove. No artefato ficam `atalho-icone.png` (o desenho) e `atalho-na-mesa.png`.

**Navegador do agente no Windows** (`agenteNavegador`, a quarta portada, 13 dez 2026): no macOS o serviço de ações
do Navegador (`nav-api.ts`) e o do Gmail (`gmail-api.ts`) escutam num socket Unix 0600 que o `ssh -R` leva à máquina.
No Windows não há esse socket, e o `-R` só aponta para uma porta de `127.0.0.1`. Uma porta local sem senha atenderia
qualquer programa do PC e qualquer página aberta num navegador dele (o `fetch` para `127.0.0.1` sai mesmo sem a
página ler a resposta, e `/js` roda código numa aba logada). Por isso, na porta
(`src/main/navegador/porta-do-agente-core.ts`, com a parte de efeito em `porta-do-agente.ts`):
- cada sessão do serviço sorteia uma senha (`novaSenha`, 32 bytes). Só entra o pedido com ela no cabeçalho
  `X-Meu-Bot-Senha`; sem ela ou com outra, 401;
- pedido com `Origin` (veio de uma página) é 403, mesmo com a senha; `Host` fora do loopback é 421;
- a sonda do túnel usa `GET /vivo`, que responde 200 sem senha e não faz nada (o `-R` do Windows pede sonda HTTP
  numa porta: `setReverseWanted(host, { porta }, { sonda: { tipo: "http", rota: "/vivo" } })`).
A senha chega à máquina num arquivo 0600 por porta remota, ao lado do arquivo da porta:
`~/.local/share/meu-bot/navegador-senha-<porta>` e `gmail-senha-<porta>` (`entregarSenha`). O script vai pelo stdin
do SSH (`runSsh`), então a senha não aparece em linha de comando nem passa pelo backend. O `navegador-mcp.mjs` (v6) e
o `gmail-mcp.mjs` (v2) leem o arquivo a cada pedido; sem arquivo (app no Mac ou no Linux) não mandam cabeçalho a
mais. A porta do túnel só é dita à janela, ao backend (`X-Meu-Bot-Browser-Port`) e ao arquivo da porta depois de a
senha estar gravada; quando o túnel cai ou o agente é desligado, o arquivo da senha é apagado. Os dois arquivos `.mjs`
trazem também o marcador da versão anterior, para o app antigo (o estável, enquanto o staging já é o novo) não
reinstalar o arquivo velho por cima na mesma máquina.
A prova no runner é o modo `-f navegador=true` (`MEU_BOT_FUMACA_NAVEGADOR`, `src/main/navegador/nav-prova.ts`): sobe
o serviço, confere as seis entradas da porta (sonda, sem senha, senha errada, página, host de fora, com a senha),
chama `navAtender`, abre o `-R` com o `startReverse` do app até o "Este Windows", grava a senha lá e chama o serviço
da máquina, direto e pelo `navegador-mcp.mjs` instalado pelo instalador de verdade, com e sem o arquivo da senha. O
que a prova não vê: uma aba aberta (sem janela de máquina a lista de abas vem vazia), o 🤖 da página Navegador e o
Gmail do agente (mesma porta e mesma regra, sem prova própria).

**Este Windows** (`caps.hostWsl`, `CAPS_SO_WINDOWS`, só no Windows e nos apps que instalam o backend): o equivalente
do "Este Mac". O app prepara uma distro WSL própria e a alcança por SSH em `127.0.0.1`, como uma máquina Linux
qualquer; daí em diante instalar o backend (`backend-colima/install.sh`), o túnel, o terminal e o WhatsApp são os de
sempre. O cartão fica no topo do seletor e não sai da lista; antes de pronto mostra o passo e o botão "Preparar este
Windows", com o progresso. Os passos (`src/main/maquina/wsl-core.ts` decide, `wsl.ts` executa), cada um refazível:
`sem-wsl` (instala o WSL com `wsl --install --no-distribution`, pelo UAC) → `precisa-reiniciar` (o Windows reinicia;
o preparo retoma sozinho na abertura seguinte, pela marca `wsl.json` na pasta de dados) → `sem-distro` (baixa o
Ubuntu 24.04 do cloud-images da arquitetura real do Windows, x64 ou ARM64 mesmo com o app emulado, confere o SHA256
contra o `SHA256SUMS` da mesma pasta e importa como a distro `<app>` em `%LOCALAPPDATA%\<app>\wsl`; WSL2, com recuo
para WSL1 sem virtualização; distro da pessoa não é tocada) → `sem-sshd` (pacotes, usuário comum `meubot` com sudo sem
senha, um sshd próprio só em `127.0.0.1` na porta do produto, `portaWsl` em `variant-core.ts`, com o ssh do Ubuntu
desligado; chave `~/.ssh/<app>-wsl_ed25519`, known_hosts com a chave do sshd lida da distro, e o alias `<app>-wsl`
— `meu-bot-wsl` no estável — num arquivo próprio, `~/.ssh/<app>-wsl.conf`, incluído no topo do `~/.ssh/config`) →
`pronto`. Com o app aberto, um `wsl.exe` filho mantém a distro de pé e o sshd no ar (sem ele o WSL desliga a distro em
segundos); ele sai com o app. Com o app fechado o agente para (no Mac o launchd o mantém; no Windows fica para depois
uma tarefa agendada).
A atualização baixa o instalador novo, confere a assinatura e o roda em silêncio (`aplicarNoWindows`, `updater.ts`).
O instalador ainda não tem Authenticode (o SmartScreen avisa). Desde 9 dez 2026 o Windows sai nos dois canais: o
`meu-bot` estável instala em `%LOCALAPPDATA%\Programs\meu-bot-estavel` (a `Programs\meu-bot` é do `meu-bot-staging`).
A prova de saúde que promove o staging para estável continua sendo a do `meu-bot-staging` deste Mac; o Windows se
prova pelo workflow, no modo de uma release (`-f release=vX.Y.Z`).

Quem confere o Windows é o workflow "Windows" (`.github/workflows/windows.yml`, runner `windows-latest`, x64 de verdade,
sem segredos), em todo PR e push na `main`: empacota com o mesmo `npm run dist:staging-win`, instala em silêncio
(`/S`), confere o `.exe` em `%LOCALAPPDATA%\Programs\meu-bot\` (a pasta leva o nome do pacote, não o do produto:
foi a primeira coisa que a prova mostrou) e abre o app no **modo de fumaça**. Com
`MEU_BOT_FUMACA=<arquivo>` no ambiente (vale em qualquer plataforma; sem a variável nada muda) o app sobe normal, sem
atualizador, espera a primeira janela à vista (o seletor) carregar, grava um relatório JSON (versão, plataforma,
variante, `caps`, janela, erros) e sai com 0 ou 1; prazo de 60 s (`src/main/app/fumaca-core.ts` decide, `fumaca.ts`
ouve o Electron). Na fumaça o app não mexe em nada de fora: não abre o navegador do sistema, não atualiza backend nem
plugins das máquinas e não sobe o controle local nem o MCP. `scripts/fumaca-conferir.mjs` confere o relatório e o **contrato das capacidades**: as `caps` que o
app calculou têm de ser as de `capsFor(variante, versão, "win32")`, então religar uma capacidade no Windows muda a
tabela e a prova no mesmo PR. O mesmo workflow testa o instalador de uma release já publicada
(`gh workflow run windows.yml -f release=<tag>`), que é como se reproduz o relato de quem usa o Windows; release
anterior ao modo de fumaça só instala, abre, tira o print e sobe o log. O artefato `windows-fumaca` traz sempre o
relatório, o `meu-bot.log` (`%APPDATA%\meu-bot-staging\`) e um print da tela com o app aberto. O check é informativo,
não obrigatório; o que precisa de olho (cliques, o túnel com uma máquina) não é coberto. Passo a passo na skill `windows`. O modo
"Este Windows" (`gh workflow run windows.yml --ref <branch> -f wsl=true`) roda, no app instalado, o preparo de verdade
(`MEU_BOT_FUMACA_WSL=1`: o mesmo código do botão, com prazo de 30 min e o resultado no relatório; a conferência com
`--wsl` exige `pronto`) e depois abre o app normal e confere `ssh meu-bot-staging-wsl true` de fora. O runner já tem o
WSL: instalar o WSL e reiniciar só são cobertos pelo teste do núcleo (`scripts/tests/wsl-core.test.mjs`).

### Revisão no molde do Brave/Sparkle (22 out 2026)

REA do Brave 155→156 (Sparkle: `SUPublicEDKey`, delta baixado em `~/Library/Caches/…/PersistentDownloads`) e do
Cursor 3.26.16 (Squirrel + trilhas `dogfood/candidate/stable`, `update.mode` com `silentlyApplyOnQuit`). O que
mudou no meu-bot (o texto acima segue valendo onde não é contradito):

- **Assinatura Ed25519 das releases:** `npm run chave-release` (uma vez) cria a privada em
  `~/.config/meu-bot/release-ed25519.pem` (fora do repo; guarde um backup) e mostra a pública, embutida em
  `UPDATE_PUBLIC_KEY` (`updater-core.ts`). O `release.mjs` publica `<zip>.sig` ao lado de cada zip; `escolherRelease`
  ignora release sem `.sig` e o `stage()` só extrai se `verificaAssinatura` conferir.
- **Nada é reassinado:** o zip do `ditto` preserva a assinatura "meu-bot local" (conferido); o `stage()` exige
  `codesign --verify --deep --strict` e o mesmo designated requirement do app em execução. Assim o chaveiro
  ("Safe Storage", cookies do Navegador) não pede senha a cada atualização.
- **Volta sozinho:** a troca guarda cada anterior como `<app>.antigo` e grava `userData/update-pendente.json`.
  A versão nova que fica 30 s de pé é confirmada (os `.antigo` saem); na 3ª abertura sem confirmar
  (`decideRollback`), os `.antigo` voltam ao lugar e o app reabre na anterior.
- **Staging calado:** os apps do canal staging não mostram a faixa "pronto para instalar"; a versão entra ao
  fechar o app (Configurações › Sobre e atualização continua mostrando e oferecendo o botão). O estável mantém a
  faixa e nunca reinicia sozinho.
- **Backend da máquina se atualiza sozinho:** `backend-colima/VERSION` vai no app; o `install.sh` grava
  `$DEST/VERSION` só depois de o backend responder. A sondagem lê `backendver` e `backendbusy` (`/health` agora
  traz `ativos`, os chats em andamento) e `ensureBackendAtual` (`picker.ts`) reinstala para cima, só ocioso, antes
  dos plugins (o do financeiro chama a API). Decisão pura em `precisaAtualizarBackend`.
- **O release barra versão esquecida:** `componentesSemVersao` (`release-core.mjs`) compara com a última tag `v*`
  cada componente de `COMPONENTES` (`src/main/backend-bundle-core.ts`, a mesma lista que o `hostProbe.ts` instala):
  backend → `VERSION`; financeiro, CRM e guarda → o `package.json` do plugin. Mudou sem subir, sai com 64.

**Fluxo de trabalho:** desenvolver e testar com `dist:staging` (build local, versão do
`package.json` sem sufixo, que vence o staging publicado) → `npm run release:staging` (os staging instalados se
atualizam) → testar → `npm run release` no mesmo commit (os meu-bot dos usuários baixam, verificam e aplicam; na
abertura seguinte o seletor atualiza backend e plugins das máquinas) → subir a versão base no `package.json`.

## Tutoriais: "ainda não consultei" não é "não feito" (19 out 2026)

- **Sintoma:** ao abrir a janela, a lista de Tutoriais e o selo da lateral nasciam com tudo "pendente" e mudavam
  conforme as consultas à máquina chegavam (o selo "3" aparecia tarde; cartões concluídos iam para arquivados
  depois). Causa: cada `done()` de passo devolve `false` para fonte `null`, e a lista tratava isso como pendente.
- **Modelo:** cada tutorial declara `needs` (fontes do contexto: whatsapp, claude, statusline, fallback,
  support, objective, guarda, navegador, crm) e o contexto traz `known` por fonte (consulta respondeu, ou não se
  aplica aqui: este Mac, sem o pacote, máquina sem OpenClaw; consulta que falhou continua desconhecida).
  `tutorialState` é tri-valente: `done` / `todo` pelo estado real quando as fontes chegaram; antes, a lembrança
  por máquina (`tutLembrado:<host>`, gravada sempre que as fontes estão completas); sem lembrança, `unknown`.
- **UI:** `unknown` vira cartão "verificando a máquina…" (sem Começar, fora do selo e do "próximo"); o resumo
  diz "verificando N na máquina…". Com lembrança, a lista nasce como ficou da última vez e só muda se a máquina
  mudou. As consultas que a lista precisa (guarda, licença, Navegador, CRM) agora rodam na abertura, em
  paralelo, e não só ao abrir cada guia. Puro e testado: `tutorialKnown`, `tutorialState`, `parseTutMemory`.

## Produtos: meu-bot, meu-bot-admin e meu-bot-crm (19 out 2026)

Um código, três apps, e a porta aberta para mais (meu-bot-vendas, meu-bot-imobiliaria…). O "Mapa de variantes"
acima continua valendo para admin × cliente; o que mudou é que a variante deixou de ser um `if` e virou uma
linha numa tabela:

| Onde | O quê |
|---|---|
| `src/main/variant-core.ts` | `PRODUTOS`: por produto, `variant`, `nome` (bundle, título, userData, asset da atualização), `bundleId`, `icone`, `userData` (null = pasta padrão), `extensoes` (pastas de build das extensões embutidas), `licenca`, `herdaDe`, `fundeDe`, `portaLocal`, `caps`. O que depende da licença (CRM próprio) não está nas caps: é por máquina (22 out). |
| `scripts/produtos.mjs` | a mesma tabela lida de `dist/main/variant-core.js` para `package.mjs`, `fuses.mjs`, `dmg.mjs`, `release.mjs` e `icons.mjs` (`--variant <id>`; `--admin` segue como alias). `release.mjs` publica um zip por produto. |
| `src/main/user-data.ts` | `useVariantUserData(nome, migrate?)`: userData próprio de qualquer produto que não o meu-bot (o admin só traz o `pessoas.json`). |
| `src/main/acesso.ts` | `assertAcesso(host)`: um só gate no main. Produto free → módulo Pro exige pro/personalizado (`PRO_REQUIRED`); produto por assinatura → plano exigido em vigor (`ASSINATURA_REQUIRED`). |
| `src/main/licenca.ts`, `backend-colima/licenca.js` | três planos: `free | pro | personalizado`. `proOk` (pro ou personalizado), `crmOk` (Pro ou superior em vigor, ou o produto meu-bot-crm contratado), `isActive`, `mergeApps` (apps por device). |
| `src/renderer/lib/pro.ts` | `browserAccess(view, host, exige)`: no produto por assinatura devolve `ok` ou `assinatura` (uma tela só, sem etiqueta Pro); `planoLiberaPro`, `acessoProduto`. |
| `src/main/extensao-gmail/` | `extensao.ts` (copia `Resources/<pasta>` para `userData/Navegador/<host>/<pasta>/` por extensão, refeito pelo carimbo `.origem`; grava `config.json` 0600 com porta+token, aplica o polyfill e carrega descompactada), `extensao-api.ts` (proxy 127.0.0.1:<porta aleatória> → túnel `-L` → `/v1/crm/*` do backend com a chave do backend; CORS só para a extensão e o Gmail; `Host` conferido), `extensao-api-core.ts` (puro, testado). Ligado em `browser.ts`: o Autenticador na cadeia `ready` da sessão; a extensão do CRM em `browserOpen`/`license:get` por `sincronizarExtensaoCrm`, pela licença da máquina (22 out). |
| `extensao-crm/` | a extensão do Gmail (InboxSDK `@inboxsdk/core` 2.2.31 fixo, esbuild, DOM vanilla, pt-BR). `npm run build:extensao` → `build/extensao-crm/` (o app em dev carrega daí); o `package.mjs` copia para `Resources/extensao-crm/`. Id estável pelo `key` do manifesto (`scripts/id-da-extensao.mjs`). Dev: `npm run build:extensao && MEU_BOT_VARIANT=crm npm run dev` (ou `MEU_BOT_EXTENSAO_CRM_DIR=<pasta>` para outra cópia). |
| `backend-colima/crm-modelo.js`, `crm-store.js`, `crm-api.js` | o CRM próprio no host: domínio puro, store em `~/.local/share/meu-bot/crm/db/` (JSON por pipeline, escritor único, feed `mudancas.jsonl`, lixeira, backup diário), rotas `/v1/crm/*` montadas no `server.js` (exige `personalizado`). |
| `backend-colima/crm/crm.mjs`, `backend.mjs`, `importar-streak.mjs` | CLI do agente (mesmos subcomandos do `streak.mjs`, falando HTTP com o backend), helper do `.env`, importador do Streak (preserva as chaves; idempotente). `crm-job.mjs` escolhe a CLI pela licença: personalizado → `crm.mjs`; pro → `streak.mjs`. |
| `src/renderer/lib/tutoriais.ts` | `GuideContext.produto`; tutorial 19 em duas versões excludentes: `crm-gmail` (`needsExtensaoGmail`) e `crm-whatsapp` (`needsCrmStreak`). |
| `src/main/backend.ts`, `backend-colima/server.js` | o `hello` leva `produto`; o backend guarda `apps[produto] = {version, lastSeen}` por device (um Mac pode ter o meu-bot e o meu-bot-crm: mesmo `deviceId`, não gasta `deviceLimit`); o admin vê em `appsText`. |

Regras novas:

- Produto novo = um membro em `AppVariant`, uma linha em `PRODUTOS`, um `assets/icon-<x>.svg` (`npm run icons`)
  e, se tiver extensão do Gmail, a pasta de build. Nada mais; nenhum `if (variant === …)`.
- Planos: `pro` e `personalizado` liberam os módulos Pro (Navegador, CRM pelo WhatsApp) e, desde 22 out, o CRM
  próprio no Gmail (`crmProprioOk`); o produto `meu-bot-crm` contratado por cima do plano gratuito também libera o
  CRM. O admin muda o plano em Suporte › Conta e licença. No mesmo card, "Atribuir a esta conta" liga a máquina a um e-mail: ela aparece no console da pessoa como "Em uso · licença do admin", sem mudar a licença nem ocupar vaga.
- Empacotar o meu-bot: `npm run dist`
  (encadeia `build:extensao`). `./instalar.sh`.
- O `localBackend.ts` passou a copiar todos os módulos que o `server.js` exige (antes só `server.js` e
  `session-map.js`: o backend local quebrava no require).

### meu-bot-crm: o CRM próprio no host

- Escritor único: só o `server.js` toca em `crm/db/`. Extensão (pelo proxy do app), agente (`crm.mjs`), job do
  WhatsApp e importador falam HTTP. A fila em memória serializa; cada mutação grava só os arquivos tocados
  (tmp+rename, 0600), avança `meta.seq` e acrescenta uma linha em `mudancas.jsonl`; `GET /v1/crm/changes?since=`
  (com `wait=` para long-poll) é o que a extensão consulta (5 s com visão CRM aberta, 30 s de resto).
- Formas: pipeline `{key, name, stages[{key,name}], fields[{key,name,type,options[{key,name}]}]}`; box
  `{key, pipelineKey, name, stageKey, notes, fields{fieldKey: valor}, contatos[key], threads[{gid,…}],
  comentarios[{key,at,autor,texto}]}`; contato `{key, nome, emails[], telefones[]}`. Tipos: TEXT, NUMBER, DATE
  (ms UTC), DROPDOWN (chave da opção), TAG (lista de chaves), CHECKBOX. Chaves opacas; as do Streak são
  preservadas na importação (idempotência e `crm/estado.json` continuam válidos).
- Extensão: só o service worker conhece o token (config.json fora dos web-acessíveis); o content script manda
  `{tipo:"crm:fetch"}` por `chrome.runtime.sendMessage`; se o fetch do worker falhar (CORS/rede local), o content
  script cai no fetch direto por 60 s com a config pedida ao worker. Painel por conversa
  (`threadView.addSidebarContentPanel`), rotas `meu-bot-crm/home`, `meu-bot-crm/pipeline/:key` e `meu-bot-crm/caixa/:key` (os antigos `crm/…` redirecionam), rótulos nas linhas
  (`threads/lookup` em lote), botões "Adicionar ao pipeline" e "CRM" na toolbar (sobrevivem aos recortes que
  escondem o menu esquerdo), item no menu, atalho ctrl+shift+c. Tema pelo `Global.gmailTheme` do SDK.
- Pendente de verificação real no Navegador (spike da Fase 0 do plano): `host_permissions` do service worker
  para 127.0.0.1 no Electron, `sendMessage` content ⇄ worker com resposta assíncrona, `key` honrado no
  `loadExtension`. O desenho tem os dois transportes e o CORS no proxy para cobrir os "se não".

### Produtos no meu-bot-admin (MVPs de bots verticais)

Pedido de 19 out: o admin é o lugar de registrar e dar o pontapé inicial em novos bots personalizados
(meu-bot-fit para academias e estúdios, por exemplo). Vista "Produtos" (`src/renderer/admin/produtos-page.ts`,
botão "Novo MVP / Produtos" do seletor; a lateral da janela da pessoa tinha `#produtos-line` até 26 out, quando o
lugar passou a ser do `#suporte-line`, que reabre a aba Suporte): lista os três produtos fixos e os MVPs do admin, com
formulário (nome `meu-bot-<slug>`, vertical, pitch, público, módulos, pipeline modelo, status ideia/mvp/beta/
lançado, notas, próximos passos). "Pontapé inicial (exportar)" mostra a definição (`produto.json`) e o checklist do
que falta para virar variante (linha em `PRODUTOS`, ícone, templates, licença das pessoas, `--variant`). Dados em
`userData/produtos.json` do admin (0600, atômico); o admin não altera o repositório. Main: `src/main/admin/
produtos-core.ts` (puro, testado) e `produtos.ts`; canais `picker:produtos-list|save|remove|export` no seletor e
só `admin:produtos-list` na janela (`adminProdutos`: os nomes para os botões "＋ produto" da licença).
Pendente: anotar em `pessoas.json` qual produto cada pessoa contratou no plano personalizado.

## Assinatura dos apps e o chaveiro do macOS

Os cookies do Navegador (login do Gmail) são cifrados com a chave "<app> Safe Storage" do chaveiro, que o macOS
libera só para a assinatura que a criou. Assinatura ad-hoc muda a cada build, então cada reinstalação pedia a senha
do Mac e, se negada, o Gmail caía deslogado. `npm run assinatura` cria uma vez o certificado autoassinado
"meu-bot local" no chaveiro de login; `fuses.mjs` e `dmg.mjs` passam a assinar com ele (sem ele, continuam ad-hoc).
Na primeira abertura depois da troca o macOS pergunta mais uma vez: clique em **Permitir Sempre**. Daí em diante
os builds seguintes (feitos neste Mac) não perguntam mais.

## Canal staging (20 out), como VS Code e VS Code Insiders

O meu-bot e o meu-bot-crm têm uma cópia **staging** ao lado do estável: `meu-bot-staging` e `meu-bot-crm-staging`.
O meu-bot-admin é só estável.

**Como a cópia staging é definida** (`staging()` em `src/main/variant-core.ts`): ela sai da linha estável. Recebe:
- nome `<app>-staging` e bundle `local.<app>.staging`;
- ícone com a faixa laranja (`assets/icon*-staging.svg`);
- userData próprio, herdado do estável uma vez só;
- porta local própria: meu-bot 8790, meu-bot-staging 8791, crm-staging 8792. O meu-bot-crm ainda divide a 8790 com o
  meu-bot (pendência).

**Licença e título**
- `caps.produto` é a **licença**, a mesma do estável. É por ela que a licença meu-bot-crm libera o crm-staging.
- `caps.nome` é o app. `caps.titulo` mostra a versão no staging ("meu-bot-staging 0.2.0-staging.3").

**Isolamento**
- Pasta de controle por app (`/tmp/<app>-<uid>`): mestre do SSH e socket do Navegador do agente. Os dois apps abertos
  juntos não fecham os túneis um do outro nem trocam o Navegador do agente.
- A cópia inicial não leva o que o chaveiro cifra com o nome do app (`google-contatos.bin`, `tailscale-oauth.bin`).
  O staging pede de novo o login do Google Contatos; o Gmail do Navegador provavelmente também.

**Versões**
- O `package.json` guarda a próxima estável (0.2.0). Os builds staging são `0.2.0-staging.N`.
- `compareVersions` segue o semver: `0.2.0-staging.3 < 0.2.0-staging.10 < 0.2.0`.
- O staging se atualiza pela maior pre-release `v*-staging.*` que tenha o `.zip` dele. O estável continua com
  `/releases/latest`.

**Publicar**
- `npm run release:staging` publica a pre-release `v<versão>-staging.N` com os dois apps staging.
- `npm run release` é a promoção: só roda num commit com a tag `v<versão>-staging.N`; sem ela, sai com 64. A regra
  fica em `scripts/release-core.mjs`.
- Instalar localmente: `./instalar.sh --staging` e `./instalar.sh --crm --staging`.

**Máquina compartilhada**
- O estável e o staging falam com a mesma máquina, e a guarda só sobe de versão (`deveAtualizar`): um app não rebaixa
  a do outro.
- O backend da máquina (server.js, crm-api, auditoria.py, plugins) é um só para os dois canais. O que se instala
  testando no staging vale também para o estável.
- O navegador-mcp da máquina atende um app por vez.

**Auditoria:** o campo `app` grava o nome real, então o registro mostra quando a ação veio de um app staging.

## Um app só: o CRM próprio vira capacidade por licença (22 out)

O meu-bot-crm era o meu-bot com três chaves ligadas na tabela de produtos (`extensaoGmail`, `crmStreak: false`,
`planoExigido: "personalizado"`), mas isso virava binário, ícone, pasta de dados, porta dividida e 5 builds. Agora:

- **Uma regra, por máquina:** `crmProprioOk(view, host)` (`src/main/licenca.ts`, `src/renderer/lib/pro.ts`;
  `crmOk` em `backend-colima/licenca.js`) = Pro ou superior em vigor, **ou** o produto `meu-bot-crm` contratado;
  nunca neste Mac nem sem licença lida (fail closed). `Capabilities` perdeu `extensaoGmail`/`crmStreak`; o renderer
  usa `crmProprio()` (do `license` da janela) onde olhava `caps.extensaoGmail` (limpar histórico guarda no CRM,
  `navHome`, `refreshCrm`, textos); o main usa `assertCrmProprio(host)` (`acesso.ts`, erro `CRM_REQUIRED`) no
  `whatsapp:archive-crm`.
- **Motor explícito na máquina:** `crm.json.motor: "proprio" | "streak"`; sem ele, quem tem a chave do Streak fica no
  Streak (nada muda em silêncio para quem já o usava com Pro), senão a licença decide (`motorCrm` em `crm-job.mjs`,
  `motorEfetivo` em `crm-core.ts`, `CrmInfo.motor`/`streakKey`). O tutorial 19 é `crm-gmail` quando
  `crmProprio && motor === "proprio"`, senão `crm-whatsapp` (Streak); `ctx.produto = { planoExigido, crmProprio, crmStreak }`.
- **Extensões:** o meu-bot traz as duas (`CLIENT.extensoes`). O Autenticador carrega na cadeia `ready` da sessão; a do
  CRM entra por `sincronizarExtensaoCrm` (idempotente: carrega/`removeExtension`) em `browserOpen` (que recebe a
  licença de quem abre) e sempre que `license:get` relê a licença (`browserSincronizarCrm`). No servidor, as rotas
  `/v1/crm/autenticador/*` passam sem `licenseOk` (`crm-api.js handle`): o Autenticador não é CRM.
- **Fusão de dados** (`Produto.fundeDe`; `fundirDe` em `user-data.ts`, regras puras em `user-data-core.ts`,
  testadas): o meu-bot adota `appData/meu-bot-crm` (o staging, `meu-bot-crm-staging`) uma vez (carimbo
  `.fundido-de-<origem>`), sem tocar na origem: conversas unem por id (empate → `updatedAt` maior, transcrições
  junto); `settings.json` mescla (origem prevalece; mapas por máquina e listas unem; favoritos por url; `onboarding`
  done se qualquer); `memory.json` fica a mais recente; `google-whatsapp.json` une `criados`; o resto só se faltar
  (`COPIAR_SE_FALTAR`, `POR_MAQUINA`). Nunca os `.bin` do chaveiro nem o leveldb da sessão. Aviso único na abertura
  (`relatorioFusao`).
- **App removido (22 out):** o produto `crm` saiu da tabela, com o `encerrado.ts` e o campo `encerrado` (nenhuma
  release chegou a ser publicada, então ninguém o recebeu pelo updater). `crm-staging` também saiu. O meu-bot segue
  com `fundeDe: "meu-bot-crm"`: a pasta antiga ainda é fundida na primeira abertura.
  `mergeApps` apaga `meu-bot-crm` quando o `meu-bot` se apresenta (sem fantasma no admin).
- **Build:** `dist` e `dist:staging` encadeiam `build:extensao`; `package.mjs` copia `google-oauth.json` quando o
  produto traz `extensao-crm`. Somem `dist:crm`, `dist:crm-staging`, `dmg:crm`, `instalar.sh --crm`.
- Fica como está: o projeto `extensao-crm/` gera as duas extensões (um build); separar o Autenticador num projeto
  próprio é só organização de pasta, sem efeito na licença.

## Atualização no molde do Grok Bot (24 out)

REA do updater do Grok Bot 0.71.2→0.75.5 (Cursor/Anysphere; `sand-update-service`: feed próprio, download com
retomada, zip retido em `sand-update-kept/`, marcador `sand-update-apply-marker.json`, reinício ocioso e gate de
versão mínima do Statsig que vira a tela "Atualização pronta · Reiniciar para atualizar"). O que mudou no meu-bot (o
texto das seções de 16 e 22 out segue valendo onde não é contradito; a assinatura Ed25519, o mesmo designated
requirement e o rollback pelos `.antigo` ficam, que o Grok Bot não tem):

- **Módulos:** `updater-core.ts` (puro: feed, versões, assinatura, os registros em disco, cadência, reinício ocioso,
  versão mínima), `update-download.ts` (download em fluxo com retomada; testado com servidor `node:http` falso),
  `proc.ts` (`run`/`runText`: processo filho assíncrono com limite de tempo; o updater não usa mais `execFileSync`
  durante a preparação, que congelava a janela no `ditto` e no `codesign`), `updater.ts` (o orquestrador).
- **Verificação:** 10 s depois de abrir, depois a cada hora com até 5 min de jitter (`proximaVerificacaoMs`); também
  ao voltar a internet, ao acordar/desbloquear o Mac se a última ficou velha (`checkIfStale`), em "Verificar agora" e
  quando o backend exige versão mínima. Cada verificação loga o gatilho (`UpdateTrigger`).
- **Download:** `baixarComRetomada` grava em `<zip>.partial` com `<zip>.resume` (URL + ETag/Last-Modified), retoma com
  `Range`/`If-Range`, insiste até 15 vezes com espera dobrando (1 s → 60 s), vigia de 30 s sem bytes, progresso em
  passos de 1 % (`UpdateState.progress`, fase `downloading`), confere o tamanho declarado na release e calcula o sha256.
  Cancelado ao sair, o `.partial` fica e a próxima abertura retoma. O `.sig` é baixado antes do zip (falha barata).
- **Preparada em disco:** `userData/update/app/<app>.app` + `preparada.json` (`parsePreparada`: versão, bundle,
  sha256 do zip, quando). Na abertura seguinte `reaproveitarPreparada` reconfere (`codesign --verify`, mesmo
  requisito) e já fica "pronta", sem baixar. A release deixou de oferecer a versão (ou oferece outra) → descarta.
- **Troca só da versão mostrada:** `update:apply` leva `expectedVersion`; o main recusa se a pronta mudou. Se a última
  verificação tem mais de 60 s (`CONFIRMA_FEED_MS`), reconsulta só a release (`feedAindaOferece`): retirada do ar, nada
  muda; sem internet, a preparada já conferida vale. Com uma resposta em andamento (`anyConversationBusy`), espera até
  20 s (fase `applying`, `aguardando`). Pré-voo de escrita no .app e na pasta: `EROFS`/`EACCES`/`EPERM` vira a fase
  `needs-move` ("arraste para Aplicativos"). Reabre na mesma máquina (`--host=` no `app.relaunch`).
- **Registro da troca** (`update-pendente.json`, `parsePendente` lê o formato antigo): ganha `gatilho` (clique, ocioso,
  saída), `pedidoEm` e `fase` ("pedida" antes de mexer nos .app, "trocada" depois). Na abertura, `decideRollback`:
  `aguardar` (30 s de pé confirma), `voltar` (3.ª abertura sem confirmar), **`nao-pegou`** (reabriu na versão de antes:
  `repararTroca` repõe um .app que tenha ficado faltando entre os dois renames, registra e a próxima verificação
  prepara de novo) ou `descartar` (outra versão).
- **Reinício ocioso** (preferência `atualizarOcioso`, ligada por padrão; chave em Configurações › Sobre e
  atualização): a cada minuto e ao bloquear a tela, com versão pronta, `powerMonitor.getSystemIdleState(600)` em
  `idle`/`locked`, nenhuma resposta em andamento e nenhum terminal aberto (`decideReinicioOcioso`) → troca e reabre.
- **Versão mínima:** o backend responde `appMinima` no hello (`APP_MINIMA` em `server.js`, acompanha o backend; o
  admin força uma maior gravando `~/.local/share/meu-bot/app-minima.json` `{"versao":"x.y.z"}`; também vai no
  `/health`). `backend.ts` entrega a `noteVersaoMinima` (vale a maior entre as máquinas abertas); abaixo dela
  (`abaixoDaMinima`) o `UpdateState` marca e a janela mostra o bloqueador `#update-blocker` ("Atualização necessária",
  progresso, "Reiniciar e atualizar" quando pronta, "Baixar a versão mais recente" se o download não vier), até
  reiniciar na versão nova. Backend antigo não manda o campo = sem exigência. `backend-colima/VERSION` 1.0.3.
- **Tela:** `UpdateState` ganhou `phase` novas (`downloading`, `verifying`, `applying`, `needs-move`), `progress`,
  `errorKind`, `aguardando`, `minima`/`abaixoDaMinima`, `atualizarOcioso`; `update:ready` saiu (o `update:state`
  cobre). O ponto da barra mostra `short` ("baixando 42%"). Corrigidos: a linha "Sobre" usava um `name` inexistente
  (vinha vazio) e o primeiro estado era pintado antes de `window:info` (um staging podia mostrar a faixa).
- Fica igual: faixa só no estável; staging troca calado ao fechar (e agora também ocioso); troca ao sair (`will-quit`)
  é o único caminho ainda síncrono, de propósito (não dá para esperar Promise ali).
- **Trava do Hermes (24 out, ao religar a `grokbot-1`):** `precisaAtualizarBackend` devolve "nao" quando a sondagem
  diz `gateway: "hermes"`: lá o backend é o original do Hermes (`hermes-mythos-lucas`, sem `VERSION`, na mesma pasta
  que o backend-colima usaria), e a atualização automática o reinstalaria por cima na primeira sondagem.



## Espera que não parece erro (26 out)
As telas mostravam "Consultando…" cinza e parado enquanto a máquina respondia por SSH/túnel; com 10–20 s de demora
parecia travado e a pessoa clicava de novo. Agora toda espera de dado da máquina usa `lib/carregando.ts`: ponto
pulsando, o tempo a partir de 3 s ("Lendo os grupos… 7 s") e, a partir de 10 s, "A máquina está respondendo devagar;
continuo buscando. Não precisa clicar de novo." O relógio é por rótulo e não zera quando a tela se redesenha. Vale para
Conta Google, Finanças e Curva ABC, grupos e conversas do WhatsApp, passos do guia, CRM, Navegador e as páginas do
meu-bot-admin. Tela nova que espera a máquina: use `carregando("…")` no lugar de um `<p class="hint">`.

## Produtos em janela própria (27 out)
O registro de MVPs saiu do seletor do meu-bot-admin: o seletor virou uma faixa estreita à direita da tela e o formulário
(pitch, módulos, pipeline, checklist) ficava apertado, misturando "escolher uma pessoa" com "planejar um MVP". Agora o
botão "◆ Produtos ↗" do seletor abre a janela Produtos (`main/admin/produtos-janela.ts`, `renderer/produtos.html`):
uma só, altura toda, largura da janela de uma máquina, colada à esquerda do seletor (ou à direita da tela, sem ele).
- Canais só dela: `produtos:listar|salvar|remover|exportar|catalogo` (origem conferida); o seletor só tem
  `picker:produtos-abrir`. Os antigos `picker:produtos-*` saíram.
- "Já sai deste código" vem do catálogo (`PRODUTOS` com `descricao` e `ADDONS` em `app/variant-core.ts`), não mais de
  uma lista escrita à mão; o teste `produtos-alinhados` cobra a descrição de cada app e que todo `.html` entre no build.


## Janelas nascem no canto, igual ao seletor (27 out)
Toda janela do app (a de cada máquina, o seletor e a Produtos do admin) nasce bem colada à direita da tela onde está o
cursor, de cima até o Dock, na largura mínima confortável (`MIN_WINDOW_WIDTH`, 640). A regra é uma só, pura e testada:
`posicaoNoCanto` em `src/main/app/janela-core.ts`. Com o canto já ocupado por outra janela de máquina, a nova cola à
esquerda dela; a Produtos cola à esquerda do seletor. A memória de posição por máquina (`windowBounds` no
`settings.json`) saiu: cada máquina guardava um tamanho diferente e as janelas abriam cada uma num lugar.

## Pasta de instalação por componente (28 out)
O app manda os instaladores para a máquina por scp antes de rodar. Antes ia tudo solto em `~/.meu-bot-install/` (36
arquivos misturados); agora cada um vai para a própria subpasta, com os arquivos que ele lê da pasta dele:
`backend/` (o install.sh encadeia status line e porteiro), `audio/`, `navegador/`, `crm/` (+ `crm/` do
plugin), `financeiro/` (+ `finance/`), `guarda/` (+ `guarda/` e `skills/whatsapp-grupos/`), `statusline/` e
`modulo-<id>/` (uma por módulo de repositório). A cada envio a subpasta do componente recomeça do zero e o jeito antigo
é varrido (`stageDe`/`limparStage` em src/main/maquina/hostProbe.ts). As desinstalações criam a subpasta se faltar; a do
CRM ainda tenta o caminho antigo.

Como a subpasta recomeça do zero, duas ações do mesmo componente ao mesmo tempo se atropelam: a segunda apaga os
arquivos da primeira, que sai com **código 127** (não achou o script). Por isso o backend e os módulos passam por
`umaPorVez` (src/main/maquina/uma-por-vez.ts): o mesmo pedido acompanha o que está rodando, outro espera a vez. A trava
é de cada app aberto; dois apps na mesma máquina ainda dividem a subpasta.

## Atualização: quatro falhas caladas (4 nov)
Vieram de uma leitura do atualizador ao lado do Grok Bot 0.78.4 (REA do `app.asar` dele mais o changelog público).
Nenhuma aparecia em teste: todas falhavam em silêncio.

- **O app podia parar de atualizar anunciando "tudo em dia".** O `pickUpdate` devolvia `null` em nove situações
  diferentes e quem chamava traduzia todas como `up-to-date`. Uma release publicada com o zip faltando, sem o `.sig`
  ou sem o arquivo desta arquitetura deixava o app parado para sempre, dizendo que estava atualizado. Virou
  `escolherRelease`, que devolve `{tipo:"candidata"|"nada-novo"|"inutilizavel"}` com o motivo; o `errorKind` ganhou
  `release` e a tela diz "há uma versão nova publicada e não consegui instalá-la: …". A distinção entre os canais é
  de propósito: no staging publica-se um produto de cada vez, então pre-release sem o arquivo deste app é normal e
  se pula; no estável a `/releases/latest` tem que trazer todos.
- **Disco cheio não existia.** Caía no balde `outro` e, pior, a limpeza era condicionada a `e instanceof UpdateFalha`,
  então a pasta de preparação e o `.partial` ficavam ocupando o disco que já faltava. O download agora para na
  primeira falha de espaço em vez de insistir quinze vezes (`semEspacoEmDisco`, dono da leitura em
  `update-download.ts`), o `errorKind` ganhou `disco` e o `check` apaga o que baixou. A frase diz quantos GB sobram.
- **Duas sessões do mesmo Mac se atropelavam.** A trava de instância única do Electron é por `userData`, ou seja, por
  usuário: com troca rápida de usuário, duas sessões trocavam a mesma pasta Aplicativos. Agora há uma trava entre
  processos ao lado do `.app` (um `mkdir`, que é atômico; o temporário do sistema não serve porque no macOS é privado
  por usuário), e cada alvo já na versão de destino é filtrado **antes** de gravar o registro pendente, para uma
  sessão nunca reivindicar o `.antigo` que é a volta atrás da outra.
- **Troca interrompida nem sempre era reparada.** O `repararTroca` só rodava no caminho `nao-pegou`. Se o app reabria
  já na versão nova e uma das outras cópias tinha ficado para trás, ninguém repunha e o `.antigo` órfão era apagado
  30 s depois, sumindo com aquela instalação. Agora o reparo roda antes de qualquer decisão, e o descarte usa
  `antigosDescartaveis` (puro, testado): uma cópia anterior só sai quando o `.app` dela voltou ao lugar.

Junto, duas coisas que o Grok Bot tem e faltavam: a preferência "atualizar sozinho com o Mac ocioso" estava
`disabled` no HTML com "por enquanto, sempre ligado" (o resto do caminho já existia), e o menu do aplicativo não
tinha atualização nenhuma. Agora tem "Verificar atualizações" e, com versão pronta, "Reiniciar para atualizar";
como o Electron não tem item de menu reativo, o `refreshAppMenu` refaz o menu a cada mudança de estado.

## Atualização: a fase passa a decidir, e a escolha volta para a pessoa (4 nov)

Duas levas depois das quatro falhas caladas. A primeira fechou dívida de desenho; a segunda é produto.

**O `fase` do `update-pendente.json` era estado morto.** Gravado em dois momentos, validado na leitura, nunca lido
por decisão nenhuma. Ele agora carrega a diferença que importa: `"pedida"` quer dizer que o registro foi gravado e
o processo morreu antes de terminar as renomeações, então `antigos` é o **plano**, não o que foi criado — e um
`<app>.antigo` que esteja lá pode ser de outra sessão deste Mac. Em `"pedida"` o `decideDescarte` não apaga nada;
em `"trocada"` apaga tudo menos a cópia cujo `<app>` não existe.

Para `"pedida"` só sobrar quando o processo morreu mesmo, uma troca que para com o app ainda de pé agora se desfaz
(`desfazerTroca`) e tira o registro do disco, em vez de deixar lá uma afirmação falsa.

**Tudo o que mexe nos `.app` foi para dentro da mesma trava entre processos** que a troca já usava: o reparo, o
descarte dos 30 s e a volta atrás. Era o buraco que sobrou do item "duas sessões se atropelam": a trava cobria a
troca, não a limpeza. Reabrir ficou **fora** da trava, porque `app.exit` não roda o `finally` e a sessão nova
encontraria a trava de pé por cinco minutos.

**As decisões presas ao Electron viraram funções puras** em `updater-core.ts`, cada uma com teste:
`classificarRespostaFeed` (404 sem release, 403/429 de limite com a hora em que libera, e qualquer outro status),
`decideReconfirmacao`, `alvosParaTrocar`, `decideReaproveitar`, `travaAbandonada`, `pastaSoLeitura`,
`decideAlvoAplicacao` e `decideFimDaEspera`.

**A escolha de interromper uma resposta é de quem está usando.** A espera de 20 s continua igual; o que muda é o
fim dela. Antes o app reiniciava por cima da conversa sem avisar. Agora ele volta para `ready` com
`ocupadoAoAplicar`, a tela troca o botão para "Parar e atualizar", e só esse clique (`forcar` no IPC) interrompe o
trabalho. O reinício ocioso nunca chega aqui ocupado, porque `decideReinicioOcioso` já exige nada em andamento.

**Pasta sem escrita agora tem saída.** `moverParaAplicativos` copia o bundle para `/Applications` com `ditto`, tira
a quarentena e reabre de lá. A cópia de origem fica onde está: numa imagem montada não dá para apagá-la, e numa
pasta qualquer apagar o arquivo de alguém não é decisão do app. O botão aparece também no bloqueador de versão
mínima, onde mover é o único caminho para destravar.

**O diálogo acompanha uma versão mais nova.** `decideAlvoAplicacao` segue na pronta quando ela é mais nova que a
pedida (mesma intenção, e a nova já passou pela assinatura e pelo codesign) e só recusa quando andaria para trás.

**O zip da versão preparada deixou de ser apagado.** Ele é a única prova de que o `.app` extraído veio da release
que a assinatura Ed25519 conferiu: entre uma sessão e outra o bundle fica em `userData`, e sem o zip a reabertura
só teria a plist e o `codesign`. `conferirConteudo` refaz o sha256 e compara com o manifesto antes de reaproveitar.
A pasta inteira some na troca, então isto ocupa disco só enquanto há atualização pendente.

**O desfecho virou legível por máquina.** O atualizador passou a usar o barramento `evento()` de `depuracao.ts`,
com as rotas `verificar`, `preparar`, `reaproveitar`, `trocar`, `mover` e `abertura`, cada uma com o motivo.

## A casca do app: localizar, atalhos, corretor e aceleração (4 nov)

Os cinco itens que faltavam fora do atualizador, conferidos contra o changelog público do Grok Bot.

**Localizar na página (⌘F).** Não havia `findInPage` em lugar nenhum. ⌘F já tinha dono, porém: o terminal usa para
a busca dele (`terminal.ts`, no `customKeyEventHandler` do xterm). Então o atalho é resolvido por foco, no `keydown`
da janela: terminal em foco → sai da frente e o terminal trata; Navegador em foco → `findInPage` do `<webview>`
ativo, que é a página que a pessoa está olhando; qualquer outro lugar → `find:start` no `webContents` da janela, com
o resultado voltando por `found-in-page`, ligado uma vez em `windows.ts`.

O item "Localizar…" entrou no menu Editar **sem acelerador no macOS**, pelo mesmo motivo que os itens de zoom: com
acelerador, o menu capturaria ⌘F antes do renderer e o terminal perderia a busca dele. Isso obrigou a trocar
`{ role: "editMenu" }` por um submenu escrito à mão, com os papéis padrão (senão ⌘C/⌘V param de funcionar).

**Folha de atalhos (⌘/).** `ATALHOS` em `busca-core.ts`, escrita à mão de propósito: o app registra atalhos em
quatro lugares que não sabem uns dos outros (menu do aplicativo, `keydown` da janela, terminal, Navegador), então
uma lista "gerada" mentiria por omissão. O teste garante que não há tecla repetida dentro de um grupo e que o ⌘F,
que aparece em três grupos, explica o foco em cada um.

**Corretor ortográfico.** `spellcheck` saiu de `false` fixo para a preferência. No macOS o Electron usa o corretor
do sistema, então não há lista de idiomas para configurar: vale o do Mac. Sem menu de contexto o sublinhado seria
inútil, então entrou um `context-menu` em campo editável com `dictionarySuggestions`, `replaceMisspelling`,
`addWordToSpellCheckerDictionary` e os comandos de edição. Os campos que não querem corretor (endereço, código
colado, chave) continuam com `spellcheck="false"` no HTML, que vence a preferência.

**Aceleração por hardware.** `app.disableHardwareAcceleration()` só vale antes do `ready`, e `loadSettings()` rodava
dentro do `whenReady`. A leitura das configurações subiu para o topo do `main.ts`, logo depois de a pasta de dados
estar decidida; `loadSettings` é idempotente, então a chamada do `whenReady` continua onde estava.

**Ditado.** Não há API no Electron para começar o ditado do macOS: ele é um serviço do sistema, acionado pelo atalho
do próprio Mac. O que dava para fazer foi garantir que o menu Editar existe com os papéis padrão, que é onde o
sistema põe o item dele. Não foi verificado em app empacotado se o macOS de fato acrescenta "Iniciar ditado" a este
menu.

**Defeito achado no caminho.** `getAtualizarOcioso()` devolvia `true` fixo e `settingsView` também, de quando o
interruptor era travado. Como a PR anterior destravou o interruptor na tela, ele salvava e a tela remarcava a caixa
no primeiro repinte. Agora os dois leem o arquivo.

## Inspector: o MCP Inspector dentro do app, como módulo (15 nov 2026; módulo desde 29 dez 2026)

Nasceu num app de teste próprio, o `meu-bot-inspector-staging`. Em 29 dez 2026 o dono decidiu que módulo não tem app:
o app saiu da tabela de produtos e da release, e o Inspector passou a ser um **módulo do app**. Na página Módulos há o
cartão **Inspector**, no bloco Adicionais, logo depois do "Controle externo (MCP)", com Ligar e Desligar; ligado, a
linha **Inspector** aparece em Páginas. Nasce desligado.

- **Onde existe** (`src/shared/inspector-modulo.ts`, pura e testada): em todo app da pessoa com lateral (o meu-bot, o
  meu-bot-staging e os derivados, como o Compartilhado), com o controle externo rodando no próprio app e fora do Windows
  (a interface sobe pelo npx deste computador, e isso só foi provado no macOS). App de uma página só não mostra o
  cartão. A ficha de um derivado com `"inspector": true` tem a página sempre presente, sem cartão, como era no app antigo.
- **Vem com o adicional Controle externo (MCP)** (ou o Pro; o super admin tem): sem ele o cartão explica e não tem
  Ligar. O motivo é a chave da interface, abaixo: ela fica num arquivo da pasta de dados enquanto a interface está de
  pé, e liberada a quem não tem o adicional seria um jeito de usar o controle externo sem ele.
- **A escolha** é do app (`settings.inspector`), não da máquina. Desligar fecha a aba, esconde a linha e encerra a
  interface (o processo, o arquivo de sessão e a chave dela); o main recusa `inspector:abrir` e o `<webview>` com o
  módulo desligado (`inspector/ligado.ts`), e o `pagina_abrir` do controle externo deixa de listar a página.
- **Quando o módulo deixa de valer com a interface de pé** (a conta saiu, ou perdeu o adicional: a licença também
  vence pelo relógio, sem evento nenhum), a interface é encerrada do mesmo jeito: na mudança da conta
  (`conta.ts › aoMudarConta`) e, de todo modo, no primeiro pedido que bate no controle externo, que lê o módulo a cada
  pedido e recusa a chave da interface com 403 (`controle-remoto-core.ts › ERRO_INSPECTOR_DESLIGADO`).

- **O que a página mostra:** a interface oficial do `@modelcontextprotocol/inspector` (linha v2), num `<webview>`,
  já conectada ao controle externo (MCP) do próprio app: lista e chama `app`, `nav_*`, `terminal_*`… O app aparece
  no selo como "Inspector (MCP)".
- **Como sobe** (`src/main/inspector/`): ao abrir a página, o main roda
  `npx -y @modelcontextprotocol/inspector@<versão fixa> --web --config <dados>/inspector/sessao.json` numa porta livre
  de 127.0.0.1, sem abrir o navegador do sistema, com os segredos só em memória e o armazenamento dentro da pasta de
  dados do app (não toca no `~/.mcp-inspector`). O pacote **não** entra no `package.json`. O processo morre com o app
  (`will-quit`), e o arquivo de sessão é apagado.
- **Versão fixa** (`INSPECTOR_VERSAO`, hoje 2.13.0, de 28 out 2026): só uma publicada há mais de duas semanas. Subir a
  versão é uma PR, com a prova na tela.
- **Transporte e autenticação:** na v2 quem fala com o servidor MCP é o backend Node do Inspector (não há mais o proxy
  da v1), por streamable-http. O pedido chega ao app sem `Origin` e com `Host` de loopback: o `pedidoOk` não mudou. O
  `GET /mcp` (SSE) que o transporte tenta depois do `initialize` leva o 405 de sempre e a conexão segue só com `POST`.
  Vale também no app em que a pessoa nunca ligou o controle externo dela: quem traz a chave da interface recebe a
  recusa do próprio pedido (`controle-remoto-core.ts › entradaInterna`), e não o 401 de "desligado", que o Inspector
  lê como falta de autenticação ("Re-authentication required").
  O `Authorization: Bearer` do app vai no campo `headers` do arquivo de sessão (0600), nunca na linha de comando. A
  interface conecta sozinha pelo deep link dela (`?serverUrl=…&transport=http&autoConnect=<token da API>`), que usa a
  linha `deep-link` do arquivo, cabeçalhos inclusive.
- **Controle externo:** abrir a página sobe o servidor do controle externo se ele não estava de pé, com uma chave só
  do Inspector e só desta sessão (`controle-remoto.ts › abrirParaOInspector`): não grava "ligado" nem entrega a chave
  da pessoa. Ela é a única chave que vai para o disco (o arquivo de sessão), e por isso tem vida curta: nasce quando a
  interface sobe, só entra com o módulo valendo (ligado e com o adicional, lido a cada pedido) e deixa de existir
  quando a interface para; o servidor desce junto se só ela o segurava. A página própria de um derivado usa outra
  chave, que nunca sai da memória. Trocar a porta em Configurações faz a próxima abertura da página subir o Inspector
  de novo.
- **Quando não sobe:** a página mostra o que falta, em pt-BR, e "Tentar de novo": sem Node/npx neste Mac, Node mais
  antigo que o 22.19, sem internet na primeira vez (o npx baixa o pacote), porta do controle externo ocupada.
  `MEU_BOT_INSPECTOR_NPX=<caminho>` aponta outro npx.
- **Cuidado (do README do Inspector):** quem consegue abrir a página da interface age por ela. Ela só escuta em
  127.0.0.1, mas outra conta deste mesmo Mac alcança o loopback. É ferramenta de desenvolvimento, e por isso nasce
  desligada; as ferramentas de execução
  (`terminal_digitar`, `nav_js`) seguem atrás do interruptor de Configurações.
- **Testes:** `scripts/tests/inspector-core.test.mjs` (a subida) e `scripts/tests/inspector-modulo.test.mjs` (o módulo).

## Vigia do Grok Bot (22 nov 2026)

- O meu-bot nasceu do Grok Bot e acompanha as versões dele. `scripts/grokbot-vigia.mjs` roda a cada hora no Mac da
  release (agente `com.meu-bot.grokbot-vigia`; `--instalar`): quando o Grok Bot instalado muda de versão, tira a
  "impressão" do pacote (nomes de arquivos sem o hash, textos de tela em inglês e ids das Configurações), compara com a
  da versão anterior e abre uma issue "Grok Bot X: o que mudou desde a Y", com o rótulo `sem-claude`.
- A issue é pauta: quem tria decide, grupo a grupo, o que o meu-bot já tem e o que vale trazer, e abre uma issue própria
  para cada melhoria (essa, sim, o "Claude automático" implementa). Nada do código do Grok Bot é guardado: o pacote
  extraído é apagado depois da impressão, que fica em `~/Library/Application Support/meu-bot-grokbot/`.
- Numeração (`proximaEstavel`, `scripts/grokbot-core.mjs`): a estável do meu-bot leva o número do Grok Bot quando ele
  está à frente da nossa última; senão, o nosso patch seguinte. O número nunca se repete nem anda para trás.
  `--check` mostra a versão instalada, as impressões guardadas e o número que a próxima estável deve levar.
- A versão só conta como relatada (`relatada-<v>.txt`) com a issue no ar: se o `gh` falhar, a rodada seguinte tenta de
  novo e o Mac avisa. A triagem do relatório e a abertura das issues de melhoria são a skill `grokbot-novidades`.
- Sem a impressão da versão anterior não há o que comparar (em 22/11 a da 1.2.0 tinha se perdido): `--impressao
  <app.asar|pasta> <versão>` guarda a de um pacote à mão.

## O Grok saiu do app e virou módulo (24 nov 2026)

- No produto base o app só conhece o Claude. O Grok (xAI) é o módulo `grok` do complemento `meu-bot-grok`, ligado na
  página Módulos; o que ele instala e o login estão em
  [modulos.md › Motor de IA trazido por módulo](modulos.md#motor-de-ia-trazido-por-módulo-24-nov-2026).
- Já no `main`: o complemento em `ADDONS` (`src/main/app/variant-core.ts`, #516) e a lista de modelos vinda da máquina
  (`src/shared/modelos.ts`, #515), sem nome de provedor escrito no app.
- Saiu do app em 24 nov (#518): `src/main/agente/xai*`, os canais `xai-login:*`, a linha "xAI (Grok)" da lateral, o
  modal "Entrar na xAI", a fatia `xai` do contexto dos tutoriais, a opção "Tenho Grok" da primeira abertura
  (`parseAiChoice`: `"ambos"` vira `"claude"`, `"grok"` vira "sem escolha") e o `backend-colima/install-grok-oauth.sh`
  com a subpasta `grok/` do stage.
- Tutoriais: o 4 (`xai-login`) saiu e o número ficou vago, sem renumerar os outros. O 5 (`fallback-contas`) ficou
  como "Fallback: primário e reserva", sem `after` nem `needsXai`: aparece quando a corrente da máquina tem um
  provedor que não é perfil do Claude (`needsOutroModelo`). Os tutoriais 11 (Conectar contas na máquina) e 12 (Seu
  link público) perderam o `needsXai` e só dependem do 1 (`after: "claude-login"`). Detalhe em
  [agente.md](agente.md) › "Grok (xAI): virou módulo".
- "Este Mac": o app não sobe mais o proxy da xAI, e `limparGrokHerdado` (`src/main/maquina/localBackend.ts`) tira do
  `providers.json` local o que o app antigo deixou. O módulo não cobre "Este Mac".
- As seções mais antigas deste guia que citam o tutorial da xAI (os mapas de renumeração da trilha, por exemplo)
  ficam como registro da época.

## Configurações no desenho novo: casca e "Sua conta" (19 dez 2026)

Primeira de quatro PRs que levam o desenho novo (cartão, selo, estado com ponto, faixa de aviso: `admin/pecas.ts`) às
Configurações, a partir de uma imagem do dono. Esta faz a casca do diálogo e o assunto "Sua conta"; os outros assuntos
herdam a casca e ganham os cartões nas PRs seguintes (interruptores; Espaço, Sobre e Suporte; Controle externo).

- **Casca** (`style.css`, bloco `#settings-dialog`): o diálogo cresce para `min(1040px, 94vw)` × `min(760px, 90vh)`,
  com a lateral de 240 px, o título do assunto em 24 px e o "Avançado" da lateral em caixa alta.
- **Duo fechado** (`body.duo-fechado`, no lugar do antigo `@media (max-width: 640px)`): o diálogo vira uma folha que
  toma a janela, 36 px abaixo do topo (a barra do topo e o semáforo ficam à vista). A tela é a lista dos assuntos **ou**
  o assunto: a classe `lista-na-tela` no `#settings-form` diz qual, e o `#settings-voltar` ("‹ Configurações") devolve a
  lista. Abrir pelo botão ou pelo atalho começa na lista; deep link para um assunto que a janela tem vai direto a ele
  (`listaNaTelaAoAbrir`, `lib/config-nav.ts`). Sempre há um assunto aberto por baixo, então alargar a janela mostra os
  dois lados sem passo a mais.
- **Peças das Configurações** (`configuracoes/pecas-config.ts`, classes `.cfg-*`): o que as `.adm-*` não cobrem. Cartão
  de linhas (título em cima, linhas de borda a borda), tabela de campos, medidor, faixa de destaque com botão, avatar
  e a linha de aparelho que abre. O CSS de base é o do Duo fechado; `body:not(.duo-fechado)` alarga.
- **"Sua conta"** (`configuracoes/sua-conta.ts`): `desenharSuaConta(dados, acoes)` recebe tudo por parâmetro (conta,
  licença, janela local ou de máquina, add-ons, o que está aberto) e não lê o `ctx`; `configuracoes.ts` junta os dados e
  repinta (primeiro com a licença que a janela já tem, depois com a leitura nova). O bloco antigo saiu de
  `conta/conta.ts`, que ficou com o estado, os ouvintes, o menu e as ações `entrarNaConta`/`cancelarEntrada`/`sairDaConta`.
  - Cartão da conta: avatar (foto ou inicial, `porFoto` do menu da conta), e-mail, nome, selo "admin" e Sair. A
    identidade e o e-mail do resumo do título levam a classe `conta-quem` e somem no modo gravação.
  - Faixa da máquina, só em janela de máquina: "Usar o meu Pro neste bot" quando a conta tem licença que a máquina não
    usa; "Tirar o Pro deste bot" (dois toques) quando ela já usa, em tom de aviso se a renovação foi recusada. Sem
    nenhum dos dois, a linha "Plano da conta: …" vai apagada no cartão da conta.
  - "Licença deste bot": selo do estado (`seloDaLicenca`: "Expirado" também quando a validade passou) e os campos em
    tabela, com os add-ons em selos e os aparelhos com medidor.
  - "Seus aparelhos": uma linha por aparelho (`aparelhoEmPartes`), que abre para mostrar cada app com a versão. O
    primeiro com apps nasce aberto; o que a pessoa abre ou fecha é guardado enquanto a janela vive, para o repinte não
    mexer.
- **Uma fonte para a licença**: `camposDaLicenca` (`lib/admin-view.ts`) devolve os campos (rótulo, valor, selos, nota,
  tom, medidor); a tela os desenha e o `licenseSummary` do admin passa a sair deles em texto corrido.
- **Testes**: `sua-conta-view.test.mjs` (campos, selo, aparelho, frases) e `config-nav.test.mjs` (lista ou assunto ao
  abrir, e as regras de CSS que alternam os dois).

### Assuntos de ajuste em cartões (PR 2 da série, 19 dez 2026)

Aparência, Notificações, Texto, Segurança, Recursos e Avançado: o HTML fixo do `index.html` foi reagrupado em
`section.cfg-cartao` com uma `.cfg-ajuste` por ajuste (o interruptor `.switch-row` ou `.cfg-ajuste-topo` com título e
controle, e a explicação embaixo), mantendo todos os ids. A lista de Recursos (`recursos/recursos-config.ts`) usa a
mesma peça, `linhaDeAjuste` (`configuracoes/pecas-config.ts`). As classes `config-bloco` e `config-rotulo` saíram.

## Anexos na conversa: o clipe, o arrastar e o cartão em Módulos (19 dez 2026)

Adicional pago à parte (`meu-bot-anexos`, R$ 97/mês, decisão do dono): o direito vale pela **licença da conta** em
qualquer app com conversa (o meu-bot-compartilhado incluído) e não tem o passo "Liberar na máquina".

**Desde 29 dez 2026 é um adicional com repositório**
([recursos.md](recursos.md#o-que-mudou-para-quem-usa-os-anexos-29-dez-2026)): a lista de cada conversa, as
etiquetas acima da caixa e os avisos do que fica de fora moram em
[meu-bot-anexos](https://github.com/meu-bot-modulos/meu-bot-anexos) e entram no app como recurso; o módulo de lá
liga o adicional em cada máquina. Aqui fica o que é de todos: o clipe, o arrastar, o transporte até a máquina do
agente e o portão do envio. Os itens abaixo já estão escritos para esse desenho.

- **O anexo é a referência ao arquivo, como no Claude Code.** O caminho vai no fim do texto da mensagem
  (`blocoDosAnexos`, `src/main/conversa/anexos-core.ts`) e o Claude Code da máquina lê o arquivo com a ferramenta Read.
  O app não guarda o arquivo nem faz prévia; a mensagem guarda `anexos: [{ nome, caminho }]`.
- **Bot neste Mac:** o caminho vai como está. **Bot em outra máquina:** o main copia cada arquivo por scp para
  `~/.local/share/meu-bot/anexos/<conversa>/<lote>/` (nome limpo, `nomeNaMaquina`) e manda o caminho de lá. Lotes com
  mais de 7 dias saem no envio seguinte para a mesma máquina.
- **Modo Conversa:** o Claude Code roda com `--permission-mode default` em `~/chat-workspace` e recusa ler fora dali.
  O app manda os caminhos também à parte (`x_meu_bot_anexos`), e o backend (1.18.26, `backend-colima/anexos.js`) põe
  uma regra `--allowedTools "Read(//<caminho>)"` por arquivo: libera aquele arquivo e nenhum vizinho da pasta (testado
  com o `claude -p`; `--add-dir` liberaria a pasta inteira). Backend antigo ignora o campo: no modo Agente a leitura
  passa igual, no Conversa o Claude Code pede permissão e responde que não conseguiu ler.
- **Limites:** até 10 arquivos por mensagem, até 30 MB cada (`src/shared/anexos.ts`). Pasta não entra como anexo. O
  modo grátis (Ollama) recusa anexo, porque não tem a ferramenta Read.
- **Instalar em Módulos:** a página Módulos tem o bloco "Adicionais" com o cartão "Anexos na conversa", em todo app
  com conversa, também no de um produto só (o Compartilhado, que não mostra o "Já incluído"). O cartão sai da tabela
  `ADICIONAIS_DO_APP` e do `recurso.json` do repositório dele (`vistaDoAdicional`,
  `src/renderer/recursos/adicional-core.ts`), como o da Fila. Sem a compra: "Assinar · R$ 97/mês" (o checkout no
  navegador, canal `adicional:assinar`) e "Já assinei: conferir", com a espera de 5 s por 10 min da própria página.
  Comprado: "Falta instalar" e Instalar, que importa o módulo do repositório; depois disso o Ligar e o Desligar são
  os do módulo, em cada máquina. A chave `anexos` de `settings.json` saiu (até 29 dez o cartão ligava direto, e o
  super admin nascia com os anexos ligados).
- **O clipe só existe com alguém cuidando dos arquivos** (`pintarClipe`, `src/renderer/conversa/anexos.ts`): o
  recurso do adicional montado nesta janela, o que pede o direito na conta e o módulo ligado na máquina dela. Fora
  disso a caixa fica como antes.
- **Três camadas:** a janela (sem o recurso montado não há clipe, e o arquivo solto vira aviso), o main
  (`assertAnexos(host)` no `chat:send` e no seletor de arquivos: o direito na conta e o módulo ligado na máquina da
  conversa, pela tabela) e o checkout do site. A recusa do main é erro do invoke, não `chat:error`: a janela tira a
  bolha, devolve o texto à caixa e os arquivos ao recurso (`voltaram`).
- **Canais:** só `anexos:escolher` (o seletor de arquivos do sistema). O estado, o assinar e o conferir são os
  `adicional:*`, os mesmos de todo adicional da tabela; `anexos:estado`, `anexos:conferir` e `anexos:assinar` saíram.
- **Arrastar é do adicional** (decisão do dono, 19 dez 2026): o "arrastar escreve o caminho" da #549
  (`lib/soltar-caminho.ts`) saiu. Com o recurso montado, o arquivo solto vira etiqueta e a caixa fica com a borda
  tracejada enquanto ele passa; sem o adicional, aparece na conversa o aviso com o preço e "Abrir Módulos"; com o
  adicional e sem o módulo na máquina, o aviso pede para instalar ou ligar o módulo (`avisoDoSoltar`,
  `src/renderer/lib/anexos-core.ts`). A caixa responde ao arrastar sempre com `dropEffect = "copy"`: com `"none"`,
  como era, o Chromium não entrega o `drop`, e o aviso nunca aparecia num arrastar de verdade.
- **No site:** `meu-bot-anexos` está em `ADDONS_SO_CORTESIA` (dá para liberar por cortesia antes de estar à venda) e
  em `ADDONS_DA_CONTA` (`conta-api/src/pagamento-core.ts`): o pagamento não abre o pedido "Liberar na máquina".
- **Fora por enquanto:** anexo pela entrada rápida e pelo MCP `conversa_enviar` (só texto), e o meu-bot-video, que é
  de página única e não tem conversa.
