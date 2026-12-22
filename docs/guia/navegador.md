# Navegador

> Parte do diário técnico do meu-bot, dividido por assunto em 27 out 2026. Índice: [../GUIA.md](../GUIA.md). Mapa do código: [../ARQUITETURA.md](../ARQUITETURA.md).

## ⬇ na barra: baixar o vídeo ou o áudio da página (12 dez 2026)

- **Pedido:** ter no Navegador do app o que uma extensão de download de vídeo faz no Brave. Extensão pronta não
  serve: depende de `chrome.offscreen`, `sidePanel`, `downloads` e `declarativeNetRequest`, que o Electron não tem ou
  que o nosso polyfill só simula.
- **Não mora mais no core.** Nasceu aqui (PR #680, `nav-midia*.ts`) e no mesmo dia virou o primeiro
  [recurso do app](recursos.md): o código, os testes e o diário dele estão em
  [diegofornalha/meu-bot-recurso-baixar-midia](https://github.com/diegofornalha/meu-bot-recurso-baixar-midia), o
  commit que entra no pacote está em `recursos.json`, e a pessoa liga em Configurações › Recursos (vem desligado).
- **O que ficou no core, e serve a qualquer recurso** (`src/main/navegador/nav-ganchos.ts`): a escuta única de
  `webRequest.onResponseStarted` por sessão (só leitura, tipos `media` e `xhr`), o aviso de que a aba navegou ou fechou
  e o pedido pela sessão da aba (`buscarPelaSessao`: `net.request` com `useSessionCookies`, os cookies dela).
- **Referer tem regra** (`refererPara`, `nav-ganchos-core.ts`): o Electron cancela o pedido (`ERR_BLOCKED_BY_CLIENT`,
  "invalid referrer" no log) se o Referer fugir da política padrão do Chromium. Mesma origem leva o endereço inteiro;
  outro site, só a origem; de https para http, nada.
- **Na barra:** o botão de um recurso não é `nav-secundario` (fica à vista na barra compacta) e usa o mesmo `.nav-menu`
  do 🧩 (modo `recurso`, pintado pelo próprio recurso; `nav-recursos.ts`).
- **Limites conhecidos do recurso:** DASH (`.mpd`) e sites que só entregam pedaços por MSE sem lista HLS (YouTube) não
  aparecem; fechar a aba cancela o download dela; a ferramenta `nav_midia` do Claude Code (PR #679) é outro caminho,
  sem a sessão da aba.

## Barra compacta: as ações somem atrás de "⋯" na área estreita (31 out 2026)

- **Sintoma:** com a janela em meia tela, a barra do Navegador (voltar, avançar, recarregar, endereço, favorito, pino,
  zoom, agente, WhatsApp, recortes do site, extensões, abrir fora) não cabia: o campo de endereço encolhia a uma
  bolinha com duas letras e a barra parecia tudo menos um navegador.
- **Agora:** um `ResizeObserver` na barra aplica `.nav-bar.compacta` abaixo de `NAV_BARRA_COMPACTA_PX` (720 px,
  `src/renderer/lib/nav-barra-core.ts`). Compacta, as ações com a classe `nav-secundario` (favorito, pino, zoom,
  WhatsApp do agente, recortes, extensões, abrir fora) somem e aparece o botão "⋯" (`nav-mais`) depois do endereço;
  ficam à vista só navegação, endereço e o 🤖 do agente. Apertar "⋯" (`.aberta`) faz a barra quebrar linha
  (`flex-wrap` + `.nav-quebra` com `order: 5`; as secundárias com `order: 10`) e as ações voltam numa segunda linha,
  sem mexer no DOM. Alargou a janela, a barra volta ao normal e fecha a segunda linha. `[hidden]` continua valendo
  (`:not([hidden])`), então pino e zoom escondidos pela página não reaparecem.

## Gmail estourava pela direita na janela estreita: zoom automático para caber (31 out 2026)

- **Sintoma:** com a janela em meia tela (área do Navegador com uns 640 px), a Caixa de entrada do Gmail saía cortada à
  direita (o "1–1 de 1", a data da mensagem, o rodapé). O Gmail web não encolhe abaixo de uns 760–800 px CSS: abaixo
  disso ele estoura, e no `<webview>` a barra de rolagem horizontal fica no fim da página, fora da vista. O zoom por
  site já existia (botão "%", Cmd+= / Cmd+-), mas nada ajustava sozinho.
- **Agora:** para os sites de largura fixa listados em `CABER_HOSTS` (`src/renderer/lib/nav-caber-core.ts`; hoje só
  `mail.google.com`) o Navegador mede a página depois de cada relayout (`navRefit`: ao mostrar a aba, ao mudar a
  largura, nos recortes e após carregar) com `[scrollWidth, innerWidth]`. Estourou → a largura mínima do site
  (`larguraMinima`, só cresce, com folga de 4 px e ignorando medidas absurdas da página ainda montando) é lembrada na
  sessão (`navMinimos`) e o zoom desce para o maior degrau em que ela cabe (`zoomParaCaber`); cada aplicação dispara
  novo refit, que mede de novo até caber. Alargou a janela → o degrau sobe de volta (até 100%, nunca amplia).
  Mostrar/ocultar um recorte com `resize` zera as medidas (a largura mínima muda).
- **A pessoa manda:** um zoom escolhido (Cmd+= / Cmd+-) fica gravado por host e desliga o automático; nesses sites
  100% escolhido também fica gravado (antes 100% apagava a entrada). Cmd+0 apaga a escolha e volta ao automático. O
  botão "%" nesses sites alterna automático ↔ 100% fixo (nos outros segue 100% ↔ 75%), com sublinhado pontilhado e
  dica explicando quando está no automático. Testes em `scripts/tests/nav-caber-core.test.mjs`.

## Tutorial do Navegador concluía sem o agente ter navegado (18 out 2026)

- **Causa:** o passo "Deixar o agente navegar" marcava `navAgentUsed` em qualquer evento `chat:tool` cujo nome
  começasse com `mcp__navegador__`, inclusive o `use` (a tentativa) e o resultado com erro ("o Navegador da
  pessoa não está ligado para o agente"). Bastava o agente tentar com "agente pode usar" desligado e o
  tutorial "concluía". E "Abrir o Navegador e entrar num site" contava uma aba vazia.
- **Agora:** só um `result` com `ok` de ferramenta do Navegador marca o passo (`showTool` devolve o nome da
  ferramenta, inclusive no resultado sem nome, pela linha que ele fechou); "entrar num site" conta só abas
  com URL carregada. O tutorial ganhou "Refazer do zero" (só apaga a flag; plano, instalação e abas ficam),
  para quem já estava marcado errado.

## Tutorial "Extensões no Navegador" (o 10 da época) removido (19 out 2026)

- Só o tutorial saiu (bloco em `tutoriais.ts`, flag `extSeen`, corpo `navegador-ext`); o recurso de extensões
  (🧩, Web Store na aba, `browser:extensions`) continua. O CRM passa a vir depois do Navegador (9) e vira o
  10 (a trilha exige números contínuos 1..N).

## Notificações do Navegador removidas (30 out 2026)

- A função "Notificações do Navegador viram conversas" (19 out) saiu inteira por decisão de produto: o sino 🔔 da
  barra, o grupo nas Configurações, `navNotify` no settings.json (chave antiga é ignorada), `nav-notify-preload.ts`,
  `lib/nav-notify.ts`, o substituto de `window.Notification` injetado nas abas e o tutorial do CRM pelo WhatsApp, 11 na época (já estava oculto
  desde 27 out; o 12 segue sendo 12). As notificações das páginas voltam a ser negadas pelo Chromium, como antes.
- No mesmo dia saíram das Configurações o campo "Tamanho da fonte" (o zoom da janela cobre) e o grupo "Memória e
  contexto": a memória continua sendo extraída a cada N turnos (padrões 24000 tokens / 10 turnos) e a pessoa a
  ajusta pelo chat; só o editor manual sumiu. Também saíram o grupo "Fallback" (o seletor do primário vive no
  tutorial 6, `renderFallbackOrder`; `configuracoes/fallback.ts` apagado), o botão "Enviar uma notificação de teste"
  (`maybeAskNotificationsOnce` continua) e a dica de texto dos atalhos de zoom.

## Espaços de trabalho do Navegador (19 out 2026) · REA do Rambox

- **No Rambox:** workspaces são "grupos" (`$workspaces.addGroup/editGroup`, `addApp`) com apps fixos num trilho
  (rail), cada app um webview permanente; os dados ficam na conta Rambox (API `customerApps`), não localmente.
  O que se aproveitou: trilho lateral, sites fixos sempre abertos, agrupamento escolhido pela pessoa.
- **No meu-bot:** `NavWorkspaces { ativo, lista: [{ id, nome, servicos: [{ id, nome,
  url, icone }] }] }`, por máquina em `settings.json › navEspacos` (`normalizeNavWorkspaces`, limites 20×30),
  gravado inteiro por `browser:workspaces-set` (o main valida e avisa as outras janelas da máquina, evento
  `browser:workspaces`); `browserOpen` devolve `espacos`; `SettingsView.navEspacos` deixa o tutorial saber antes
  de o Navegador abrir. Trilho (`paintNavRail`): sem "tipo" (o que o espaço representa, cliente ou projeto, é o nome que a pessoa
  dá; a escolha por tipo existiu por umas horas e saiu em 19/10), seletor do espaço (com o grupo "Ocultos": escolher um traz de volta), ＋ (novo), ⋯ (renomear/ocultar/remover; ocultar
  fecha as abas fixas dele e não apaga nada), lista dos sites fixos, "＋ Adicionar site"; 📌 na barra fixa a
  aba aberta. Abas fixas (`NavTab.serviceId`) nascem com o Navegador (`navMountWorkspace`), sem ✕ na tira; as de
  outros espaços ficam vivas mas fora da tira (`navVisibleTabs`).

## Balão "guardar numa skill" depois de o agente navegar (19 out 2026)

- Ao fim de um turno em que o agente usou ferramentas `mcp__navegador__*`, a conversa ganha um balão: "O agente
  usou o Navegador em <sites>. Quer guardar o que ele aprendeu numa skill?" com "Atualizar «skill»" para cada
  skill da máquina que combine (nome/descrição citam o host, um pedaço dele ou palavras do título da aba; até 2),
  "Criar uma skill do zero" e "Agora não". Os botões mandam um pedido pronto na própria conversa: atualizar o
  SKILL.md (seção "Diário" datada, sem apagar) ou criar `~/.claude/skills/<nome>/SKILL.md` com frontmatter.
- Os sites vêm das urls nos resumos das ferramentas (`navHostsIn`) ou, sem url, do host da aba ativa
  (`Tab.navSitesTurn`, zerado a cada turno). As skills vêm de `objectiveState.skills` (as da máquina, menos a do
  objetivo).
- (19/10) O agente da `agente-box` acrescentou ao streak.mjs da máquina `box-find --email`, `threads` e `thread-add`
  (vincular uma conversa do Gmail a um box, `PUT /v1/boxes/<box>/threads`, form `threadGmailId`); incorporados ao
  bundle para não se perderem na próxima reinstalação, e a skill da API os documenta. A regra v4 do CLAUDE.md
  (seção "Pedido vago") passa a proibir o agente de editar as ferramentas do app e de encaixar assunto novo no
  único pipeline existente. O balão de skill não aparece depois de um turno que já era o pedido de skill, e só
  um fica à vista por conversa.

## Navegador para o agente do WhatsApp (21 out)

O mesmo Navegador do Mac, com os mesmos logins, também atende o agente do WhatsApp (OpenClaw), na conversa direta e
nos grupos. Liga e desliga pelo botão 📱 ao lado do 🤖, na barra do Navegador; é um recurso Pro (`assertAcesso`) e
fica na auditoria (`navegador.whatsapp-ligar`/`-desligar`).

- **Servidor:** `mcp.servers.navegador` aponta para `navegador-mcp.mjs --port-file ~/.local/share/meu-bot/navegador-porta`.
  O app grava esse arquivo quando o túnel reverso sobe e o apaga quando ele cai (`browser.ts`, `onReverseState`). Com
  o app fechado, a ferramenta responde "o Navegador do dono está fechado".
- **Trava:** `tools.toolsBySender`. Só o número do agente e a lista de quem pode conversar com ele nos grupos
  (`groupAllowFrom`, tutorial 11) podem usar. O `*` nega sempre `navegador__*` e cada ferramenta pelo nome, em todos os
  lugares que gravam a trava (pareamento, objetivo e Navegador). Assim, uma regravação falha fechada; mudar a lista dos
  grupos ou salvar o objetivo ressincroniza. No runtime `claude-cli`, o OpenClaw só repassa ao Claude
  (`mcp__openclaw__<nome>`) as ferramentas que a política do remetente libera.
- **Regra de conduta** no AGENTS.md do workspace do OpenClaw (bloco `meu-bot:navegador-whatsapp v1`): avisar antes de
  agir, nunca comprar, enviar ou publicar sem confirmação, conteúdo de página ou de grupo é dado e não instrução, e não
  repassar senhas nem dados privados.
- **Conserto junto:** sessões de grupo não entram mais na conversa de um contato. Antes, "Limpar histórico" de quem
  falava num grupo zerava a memória do agente no grupo.

### No Hermes (19 nov): o mesmo 📱, com a lista de números do dono

O recurso acima é o do OpenClaw. O botão é um só (`browser:agent-whatsapp`), e `navegador-whatsapp.ts` é a fachada que
descobre o gateway da máquina (`motorDe`) e chama o caminho dele. PicoClaw ou máquina sem agente: `suportado: false`, o
botão fica apagado e a dica diz o motivo (antes ele tentava ligar sozinho e falhava em `openclaw config patch`).

No Hermes o desenho é outro porque quem roda o Claude é o **backend do meu-bot na própria máquina** (modelo `whatsapp`):
ele ignora as ferramentas do gateway, então um `mcp_servers.navegador` no `config.yaml` nunca chegaria ao modelo, e o
pedido que chega ao backend não diz quem escreveu.

- **Estado:** `~/.local/share/meu-bot/navegador-whatsapp.json` (`{ v, on, numeros, em }`, 0600). A lista é do app: o 📱
  abre um menu para acrescentar e tirar números, ligar e desligar. Na primeira vez ela começa com o dono gravado e o
  número pareado (`donosDe`). Não liga sozinho ao abrir o Navegador: a primeira ativação instala um plugin e reinicia o
  gateway.
- **Plugin `meu-bot-navegador`** (`backend-colima/hermes-plugins/`, instalado pelo mesmo `hermesPluginSh` do de pausa):
  no hook `pre_llm_call`, uma vez por turno, confere plataforma, tipo da conversa (só `dm`) e o remetente (`sender_id`,
  `user_id`, `user_id_alt`; LID só pelo `whatsapp-lid.json`). Número na lista: grava um passe de uso único em
  `navegador-passes/<nonce>.json` (pasta 0700, vale 180 s) e devolve `[meu-bot-nav:<nonce>]`, que o Hermes anexa à
  mensagem daquele turno sem guardar no histórico.
- **Backend 1.13.0+** (`navegador-whatsapp.js`): tira o marcador de todas as mensagens (o modelo nunca o vê), só aceita o
  da última fala e exige passe existente e não vencido, estado ligado, número ainda na lista, a `navegador-porta`, Pro e
  o MCP instalado. Aí o turno segue o caminho das conversas do app (`pontesCliArgs`), com a aba no nome da sessão do
  WhatsApp (`--origem whatsapp`, servidor v5) e a conduta `NAV_WA_RULE` no system prompt. O `não` vai para o log do
  backend com o motivo (`navegador no whatsapp: negado (…)`).
- **Falha fechada:** marcador escrito à mão, dois marcadores, passe vencido, grupo, número fora da lista, plugin sem
  saber quem escreveu, app fechado: turno normal, sem Navegador. O app recusa ligar com backend anterior ao 1.13.0 (o
  marcador iria parar no texto da conversa).
- **Fora desta versão:** grupos no Hermes (a sessão de grupo mistura falas de terceiros). Quando o turno cai para uma
  reserva que não é Claude (o modo grátis, ou o motor de um módulo com `reserva`) não há ferramentas, e o Navegador
  some naquele turno.

## Navegador do agente no Windows (13 dez 2026)

No Windows o serviço de ações escuta numa porta de `127.0.0.1` com uma senha por sessão, no lugar do socket Unix. A
senha vai para a máquina em `~/.local/share/meu-bot/navegador-senha-<porta>` (0600), e o `navegador-mcp.mjs` v6 a manda
no cabeçalho `X-Meu-Bot-Senha`. O agente do WhatsApp (`--port-file`) procura a senha ao lado do arquivo da porta. A
regra inteira, o porquê e a prova estão em [app.md](app.md), "Navegador do agente no Windows".

## Abas do Navegador com dono por conversa (21 out)

Várias conversas usam o mesmo Navegador: as do meu-bot, a DM e cada grupo do WhatsApp. Cada pedido do servidor do
Navegador (`navegador-mcp.mjs` v2) leva `X-Meu-Bot-Dono` (base64 de `{id, rotulo, origem}`):
- **meu-bot:** `--dono meu-bot:<conversa> --rotulo <título>`, vindos do backend (`X-Conversation-Id` mais o
  `X-Meu-Bot-Browser-Rotulo` que o app manda).
- **WhatsApp:** a chave da sessão do OpenClaw (`OPENCLAW_TOOLS_MCP_AGENT_SESSION_KEY`) se vier no ambiente; senão, um
  id por processo.
- **Sem cabeçalho** (servidor antigo do Navegador, ou alguém chamando o canal direto): conta como uma conversa só,
  `meu-bot:sem-identificacao`, e a aba mostra o selo "❔ sem identificação" (até 19 nov era "🤖 legado").

Regras em `src/main/nav-donos-core.ts` (testadas), aplicadas em `nav-api.ts`:
- `abrir` sem aba cria ou reaproveita uma aba da própria conversa, nunca a da frente; no máximo 3 por conversa.
- Ações sem aba vão para a aba da conversa. Ler e print valem em qualquer aba.
- Mexer na aba de outra conversa é recusado ("em uso por outra conversa; use abrir com nova=true").
- A posse expira em 10 min sem uso. Ações na mesma aba entram numa fila.
- Ferramenta nova `fechar`, só para aba da própria conversa.
- Pedido do WhatsApp abre a aba em segundo plano (`browser:ask` com `fundo`): a tela da pessoa não muda.

**Na tela:** cada aba mostra o ID (`aba <n>`, o número que o agente usa) ou o selo da conversa dona: `📱 d585b772`
(os 8 primeiros caracteres da sessão do OpenClaw, o mesmo "ID" da aba da conversa), `🤖 <id da conversa>` ou
`✳️ Claude Code (Mac)` (origem `claude-code`, o Claude Code deste Mac pelo socket). Um clique
copia a referência: máquina, aba, url e dono, com chave e sessão. A máquina com o servidor v1 é atualizada sozinha
(`navegadorInstalled` e `mcpfile` conferem o marcador `NAV_MCP_VERSAO`, hoje `meu-bot-navegador v6`; o arquivo traz também o `v5`, para o app anterior não o trocar de volta).

## O agente fica sabendo o que a pessoa fez na aba dele (22 dez 2026)

- **O que acontecia:** a pessoa ajudava o agente clicando na aba que ele estava usando (adiantava um passo do
  agendamento no YouTube Studio) e ele não ficava sabendo. Nada registrava o que ela fazia dentro da página: o agente
  só via o resultado na leitura seguinte, sem saber que tinha sido ela, e refazia o passo, estranhava a tela ou
  deixava de anotar o que ela adiantou. O jeito era avisar no chat à mão.
- **Agora:** a ação seguinte do agente no Navegador traz um aviso do app: "A pessoa mexeu na sua aba… não refaça estes
  passos", com uma linha por ato: `clicou em [botão] "Programar" (n 14 da sua última leitura; seletor: #agendar)`,
  `digitou em [campo] "Título" (o texto não é registrado)`, `→ a página foi para …`. O nome é o mesmo que a leitura
  dá ao elemento, e o seletor acha só ele: o agente pode repetir o caminho que funcionou e levá-lo para a skill da
  tarefa. No `ler` o aviso abre o texto (o `navegador-mcp.mjs` v6 das máquinas mostra sem ser trocado); nas outras
  respostas vai no campo `pessoa`.
- **Clicar às cegas não acontece:** `clicar`, `digitar` e `tecla` agem sobre o que o agente leu antes. Com ato da
  pessoa pendente, a ação não é feita (409, "Não fiz esta ação: a pessoa mexeu na aba…") e ele lê de novo; a recusa já
  entrega o aviso, então repetir funciona. Evita o "Programar" clicado duas vezes e o número que passou a apontar para
  outra coisa. Página que só mudou sozinha não recusa nada: fica para a leitura seguinte, com um aviso neutro.
- **Regras** (`nav-pessoa-core.ts`, testado):
  - só abas com dono, isto é, as que mostram o selo de uma conversa (`nav-donos-core.ts`), e só para a conversa que era
    a dona quando o ato aconteceu; nas abas da pessoa nada é registrado. Vale enquanto o selo está na aba, mesmo com a
    posse de 10 min vencida (ela só sai do mapa, e o selo da tela, na ação seguinte de alguma conversa): o agente que
    parou para a pessoa conferir e volta 15 min depois é justamente quem mais precisa do aviso;
  - nomes, nunca conteúdo: o texto digitado não é guardado, e campo de senha sai como "um campo de senha", sem nome nem seletor;
  - o que o agente faz não entra: o clique dele é por script e não gera entrada; as teclas dele geram, por isso a
    janela da ação dele (e 300 ms depois) é ignorada inteira. Um clique da pessoa nesse exato instante se perde;
  - mudança de página: se a pessoa clicou até 5 s antes, é efeito do clique ("→ a página foi para"); até 5 s depois de
    uma ação do agente, é dele; fora disso o aviso é neutro ("sem clique dela registrado": barra de endereço, voltar
    ou o próprio site), e se só houve isso o cabeçalho não diz que ela ajudou. Nunca se atribui à pessoa o que não se viu;
  - até 20 atos por aba, 30 min de validade; `print` não consome o aviso (só devolve imagem), `abas` também não.
- **Como:** `webContents.on("input-event")` de cada aba (`browser.ts`), que é a entrada de verdade chegando à página.
  Os webviews continuam sem preload: a página não fala com o app; o nome do elemento sai de um script de leitura
  (`descreverPontoScript`, `nav-scripts.ts`). O ponto do evento vem na medida da janela e é dividido pelo zoom da aba.
- **Na tela:** a faixa de depuração mostra `/pessoa: você clicou em … na aba 6: o agente fica sabendo na próxima ação
  dele`, e a ação que entregou ganha "· avisou N atos na aba". A dica do selo da aba avisa que o que se faz nela é contado à conversa.
- **Prova:** `npx electron scripts/prova-ajuda-da-pessoa.cjs` (depois do `npm run build`): um Electron escondido, o
  nav-api e o nav-pessoa compilados, um webview de verdade e a "pessoa" pelo CDP; 30 conferências, sem tocar no mouse.
- **Fica de fora:** agente parado não é acordado (o aviso chega na próxima ação dele); o WhatsApp e o Hermes recebem o
  campo `pessoa` nas respostas em JSON, sem texto próprio.

## A conversa que a pessoa não acompanha trabalha em silêncio (22 dez 2026)

Sete conversas de vídeo abriam quadros (JPG num endereço local) no Navegador para olhar com `print`, e cada `abrir`
trazia a janela, a página Navegador e a aba para a frente: a pessoa, que usava o Navegador para outra tarefa, perdia a
tela toda hora. E o selo de todas as abas dizia "2026-12-" (os 8 primeiros caracteres do id da conversa, que é a data).

- **Quem abre na frente:** só a conversa que a pessoa **acompanha** nesta janela, a última que ela pôs na frente (uma
  página por cima da conversa não muda isso). O renderer avisa o main a cada troca (`browserConversa`, canal
  `browser:conversa`); a regra é `abreEmSegundoPlano` (`nav-donos-core.ts`, testada). As outras conversas do meu-bot
  e o WhatsApp abrem e carregam em segundo plano: a aba nasce sem ser escolhida e `abrir` numa aba já aberta não a
  ativa. Claude Code deste Mac, pedido sem identidade e janela que ainda não disse a conversa seguem a regra de antes.
- **A aba em segundo plano continua montada.** Escondida com `display:none` a página fica com 0×0: o site se rearruma
  para largura zero e o `print` sai vazio. Medido no Electron 44: atrás de outra aba (`z-index: -1`) ou dentro de um
  painel com `opacity: 0`, a captura funciona; com `visibility: hidden`, fora da tela ou com `clip-path`, dá
  "UnknownVizError". Por isso a aba **com dono** que não está à vista ganha `nav-view-fundo` (montada atrás da aba da
  frente) e, se o Navegador inteiro não é a página à vista, o painel ganha `nav-painel-fundo` (montado no mesmo lugar,
  invisível): `navAplicarFundo`, no renderer, chamado quando os donos mudam, quando a aba ativa muda e quando o painel
  some ou volta. A pessoa não vê nem alcança essas abas (sem ponteiro, `inert`). Aba sem dono segue com `display:none`.
- **Print que não pode sair avisa.** Janela minimizada ou aba sem desenho: o `print` responde "o print não saiu: a aba
  não está desenhada agora…" em vez de imagem vazia ou do erro cru do compositor (e não espera mais de 10 s).
- **O selo** de uma conversa do meu-bot mostra o título dela (`lib/nav-selo.ts`), cortado em 18 caracteres na faixa de
  abas e inteiro na dica; sem título próprio, "conversa das 11:36" (a hora em que ela começou, lida do id).
- **Fora desta mudança:** clicar, digitar e ler nunca traziam a aba para a frente e continuam assim. O servidor do
  Navegador na máquina (`navegador-mcp.mjs`) não muda.
- **Prova:** `scripts/prova-nav-em-silencio.cjs` (Electron de verdade, janela escondida, o `nav-api` compilado e a
  folha de estilo do app; a tela é um painel mínimo com um espelho do `navAplicarFundo`).

## Fechar a aba do agente recarrega a aba da pessoa no mesmo site (31 out)

- **O que acontecia:** a pessoa pedia ao agente para tirar uma frase do site dela (dalefit.cloud). O agente editava,
  publicava, abria uma aba nova em `…/?v=nofooter` para conferir, tirava um print e fechava essa aba. Ao fechar, o
  Navegador voltava para a aba dela, aberta antes e nunca recarregada: a versão antiga. Parecia que a mudança
  "voltava"; na verdade o servidor já estava certo (conferido com `curl`) e só a aba estava velha. Ela atualizava na mão.
- **Agora:** `/fechar` (nav-api.ts) recarrega sem cache (`reloadIgnoringCache`) as abas **da pessoa** (sem posse) que
  estão na mesma origem da aba fechada. Abas de outras conversas não (poderiam estar no meio de uma ação), nem a
  própria, nem `about:blank`. Regra pura em `abasParaRecarregar` (nav-donos-core.ts), testada. A resposta devolve
  `recarregadas`, e a descrição da ferramenta `fechar` no `navegador-mcp.mjs` passa a dizer isso ao agente.
- **Como foi depurado** (sem Acessibilidade): log do app ao vivo; app relançado com `--remote-debugging-port` e um
  fluxo contínuo do console das janelas e webviews; a webview do site vigiada a cada 2 s (data de carga, URL, rodapé)
  mostrou que a aba carregou às 15:32:09 e nunca navegou; `curl` no site separou "servidor" de "aba"; as ações 🌐 do
  agente lidas no DOM da conversa (`abrir ?v=nofooter`, `print`, `fechar`) fecharam o caso. Roteiro na skill
  `testar-no-app` e `scripts/devtools.mjs`.
