# Máquinas, backend e seletor

> Parte do diário técnico do meu-bot, dividido por assunto em 27 out 2026. Índice: [../GUIA.md](../GUIA.md). Mapa do código: [../ARQUITETURA.md](../ARQUITETURA.md).

## Backend local no Colima (`backend-colima/`)

Quando a `grokbot-1` fica inacessível, o meu-bot usa a VM do Colima (host `colima` do
`~/.ssh/config`, incluído pelo Lima) com um backend próprio, sem dependências npm:

- `backend-colima/server.js`: `node:http` puro. Mesmo contrato do backend da grokbot-1
  (`/v1/models`, `/v1/chat/completions`, Bearer, SSE legado, `X-Stream-Mode: live`,
  `X-Conversation-Id`/`X-Conversation-Seen` → `X-Session-Resumed`). Modelos: `claudecode` (chat,
  8 turnos, `--permission-mode default`) e `agente` (30 turnos, `--dangerously-skip-permissions`,
  cwd `~/agent-workspace`: edita arquivos e roda comandos na VM do Colima sem perguntar).
  Spawna `~/.local/bin/claude -p --output-format stream-json --include-partial-messages` em
  `~/chat-workspace`; `res.on('close')` aborta a CLI.
- `backend-colima/session-map.js`: cópia do mapa de sessões da VM remota.
- `backend-colima/meu-bot-backend.service`: unidade systemd de usuário (linger já ativo na VM).
- `backend-colima/install.sh`: baixa Node 20 (`.tar.gz`; a VM não tem `xz`) em `~/.local/node`,
  copia os arquivos para `~/.hermes/agente-rene/backend-sdk-claude` (mesmo caminho que o app
  procura o `.env`), gera `OPENAI_COMPAT_KEY` se não existir e sobe o serviço.

Atualizar: `scp backend-colima/* colima:~/backend-colima/ && ssh colima bash ~/backend-colima/install.sh`.
Logs: `ssh colima journalctl --user -u meu-bot-backend -f`. A VM do Colima tem 4 GB; cada CLI do
Claude usa ~250 MB. Se faltar memória: `colima stop && colima start --cpu 4 --memory 8`.
O Claude Code dentro da VM precisa estar logado (`claude /login` lá) — o backend devolve 401
`claude_auth` quando a CLI responde "Not logged in".

## Máquinas (hosts) por conversa

- Cada conversa guarda `host` (alias do `~/.ssh/config`) desde a criação; o seletor de modelo troca
  só o modelo. "Máquina padrão" nas Configurações vale apenas para conversas novas. Para usar outra
  máquina, mude o padrão e abra uma aba nova; as antigas continuam na máquina em que nasceram.
- `src/main/tunnel.ts` mantém um túnel por host (`Map<host, HostTunnel>`: master, forward, estado,
  suspeita pós-sleep). `backend:status` leva `host`; o renderer guarda o último estado por host e
  mostra o da aba ativa. Com abas em máquinas diferentes, o badge da aba vira "máquina · modelo".
- Trocar a porta fecha todos os túneis (recusado com resposta em andamento). Trocar o host padrão
  não mexe em túnel nenhum.
- Host sem backend: `fetchBackendKey` lança `TunnelFatalError` (sem retry) com a instrução de
  instalar pelas Configurações.
- `src/main/hostProbe.ts`: `probeHost` roda um script por ssh avulso (ControlMaster=no) e devolve
  usuário, SO, arquitetura, backend instalado/ouvindo, caminho do `claude`, login (procura
  `oauthAccount` em `~/.claude.json`), Node e systemd. `installBackend` copia `backend-colima/`
  (em `Contents/Resources/backend-colima` no .app, via `extraResource`) para `~/.meu-bot-install`
  no host e roda `install.sh`, com progresso por `backend:install-progress`.
- `install.sh` é idempotente: usa Node existente (>= 18) ou baixa o 20 em `~/.local/node`; unidade
  systemd de usuário (com linger) ou, como root, unidade do sistema em `/etc/systemd/system`;
  grava `CLAUDE_BIN` no `.env`; termina com um GET em `/v1/models`.
- Estado das Configurações por host: "✓ backend instalado e ouvindo", "⚠ Claude logado, sem backend"
  (botão Instalar), "✗ Claude não logado" (instruções `ssh -t host claude` + `/login`), "✗ inacessível".

## Máquina "local" (este Mac, sem SSH)

- Host especial `local`, primeiro do seletor ("este Mac (sem SSH)"). `src/main/localBackend.ts` copia
  `server.js` e `session-map.js` do bundle para `userData/backend-local`, gera `.env` (chave própria,
  porta fixa 8790 porque o Lima do Colima costuma encaminhar a 8080 para o Mac) e sobe o Node como
  processo filho; log em `userData/backend-local.log`. Workspaces em `~/meu-bot-workspace/{chat,agente}`.
- Apps de GUI no macOS têm PATH mínimo: `findNode`/`findClaude` procuram em Homebrew, /usr/local,
  `~/.local/bin`, `~/.local/node`, nvm e, por fim, num `zsh -lc`. Login = `oauthAccount` em `~/.claude.json`.
- O managed settings deste Mac já põe `bypassPermissions` como padrão, então até o `claudecode` roda
  sem pedir permissão aqui; o `agente` é explícito com `--dangerously-skip-permissions`.
- O processo morre com o app (`will-quit` → `closeTunnel()` → `stopLocalBackend`); se morrer sozinho,
  o host fica `degraded` e a próxima mensagem sobe de novo.

## Modelo `agente` na grokbot-1

- `backend-vm/services/openai-compat.js` ganhou o modelo `agente` (bypassPermissions, 30 turnos, cwd
  `~/agent-workspace`, sem bridge-rene nem MCP dedicado). `backend-vm/deploy-agente.sh` faz backup,
  copia, roda os testes, `pm2 restart hermes-mythos-lucas` e um smoke que cria um arquivo.

## Mapa das máquinas (14 out 2026)

| Alias ssh | Endereço | Usuário | O que é | Backend do meu-bot | Modelos |
|---|---|---|---|---|---|
| `local` | este Mac, sem SSH | box | macOS, Node 26 (Homebrew), Claude Code 2.1.300 logado (m6), bypass global por managed settings | processo filho do app, porta 8790 | claudecode, agente |
| `colima` | 127.0.0.1:53314 (VM Lima) | box (home `/home/box.guest`) | Ubuntu 24.04 arm64, 3 CPU / 4 GB, Node 20 em `~/.local/node`, Claude Code 2.1.299 logado (m5) | systemd user `meu-bot-backend`, 8080 | claudecode, agente |
| `agente-box` | 187.127.41.175 (público, sem NAT) · Tailscale 100.65.117.27 · IPv6 2a02:4780:6e:8383::1 | box (uid 1002, sudo sem senha) | Debian 13 x86_64, 2 CPU / 8 GB, hostname `agente`, Node 24 em `/opt/node`, Claude Code 2.1.300 nativo em `~/.local/bin`, logado | systemd user `meu-bot-backend` com linger, 8080 | claudecode, agente |
| `agente-root` | mesma máquina acima | root | Claude Code global 2.1.296 (`/usr/local/bin/claude` → `/opt/node`), não logado; root não roda bypass | nenhum | — |
| `grokbot-1` | Tailscale 100.69.163.93 (hostname grok-bot-vm-153046289) | box | Linux x86_64, 8 vCPU / 16 GB, sem systemd; Tailscale SSH servido por `tailscaled` sob PM2; daemon do Grok Bot, Hermes do WhatsApp, backend original (`hermes-mythos-lucas`) | pm2 `hermes-mythos-lucas`, 8080 | claudecode, rene, rene-dm, rene-buffer (+ agente após o deploy) |

Outros nós do Tailscale: `agente-br` (= agente-box/root), `grokbot-2` (este Mac), `grokbot` (antigo, offline).
O sshd da `agente-br` aceita senha (`PasswordAuthentication yes` em `/etc/ssh/sshd_config.d/50-cloud-init.conf`); vale desligar.

## v3: uma janela por máquina

- Abertura: `showPicker()` (`src/main/picker.ts`) sempre; Enter abre a última máquina (`lastHost` nas
  settings). Segunda instância (`requestSingleInstanceLock` + `second-instance`), clique no Dock sem
  janelas, Cmd+Shift+N (`src/main/menu.ts`), e a ação da paleta abrem o mesmo seletor.
- `src/main/windows.ts`: registro `host → BrowserWindow` (uma por host), última focada, `sendToHost` /
  `broadcast` / `sendWhenLoaded`, bounds por máquina, pré-aquecimento do túnel ao abrir e carência de
  5 min antes de derrubar o túnel de uma máquina sem janela (adiada se houver turno/resumo).
- O renderer descobre a máquina por `window:info`; todo handler resolve o host pela janela remetente
  (`hostFromEvent`) e a propriedade da conversa é `conv.host === host`. `windowId` sumiu.
- `Sender` do backend é por host e resolve a janela a cada evento: fechar a janela no meio da resposta
  não perde a resposta. `memory:changed` e `settings:changed` são broadcast.
- Entrada rápida vai para a última janela focada (ou abre a do último host); o ack é validado pelo
  id do webContents que recebeu o pedido.
- Settings v3: `sshHost` → `lastHost` (migração em `settings-normalize.ts`), `defaultModelByHost`,
  `windowBounds`. "Modelo padrão nesta máquina" grava por host.
- Seletor: lista imediata, sondagens em paralelo com cache de 60 s (`picker.ts`), `describeProbe`
  (`src/renderer/lib/probe-text.ts`) decide texto/botão, `hostAccent` (`lib/host-color.ts`) dá a cor
  da faixa e da bolinha. Instalação do backend acontece ali, com progresso.
- Menu próprio: inclui `editMenu` (senão Cmd+C/V somem) e `windowMenu` (lista as janelas por título).
- Testes novos: `order`, `host-color`, `probe-text`, `settings-normalize`.

## Atalhos na área de trabalho (`src/main/shortcuts.ts`)

- "meu-bot <host>.app" é um applet AppleScript (`osacompile`) que roda o binário do app com
  `--host=<host>`. Com o app aberto, isso vira
  `second-instance` na instância principal, que abre a janela da máquina direto (`openFromArgs`).
  `open -a` não serviria: num app em execução o macOS descarta os `--args`.
- Ícone: janela offscreen do Electron renderiza um quadrado arredondado com cor e emoji sorteados
  (`randomLook`), `capturePage` → PNG 1024² → `iconutil` monta o `.icns`. O applet traz um
  `Assets.car` com o ícone padrão, que o Finder prefere: é removido junto com `CFBundleIconName`.
- Marcador `Contents/Resources/meu-bot-host.txt` (linha 1 `meu-bot-shortcut-v1 <host>`, linha 2 o
  emoji): só o que tem marcador é removido pelo botão; o emoji aparece no botão do seletor.
- `LSUIElement` no applet evita o ícone piscar no Dock. Se o Finder mostrar o ícone antigo, `touch`
  no bundle resolve (o Finder cacheia por data).

## Botão "aliviar grokbot-1" (`scripts/alivio/`)

- `alivio-pod.sh` vive no pod em `~/bin/` (cópia versionada aqui): encerra CLIs do Claude do backend
  presas há mais de 30 min (`LIMITE_S`), Chrome headless, e com `--tailscale` agenda `pm2 restart
  tailscaled` em 2 s via nohup (a sessão ssh cai e volta). Log em `~/alivio.log` no pod.
- `aliviar-grokbot1.sh` roda no Mac num Terminal: ssh com ConnectTimeout 90 s, mostra antes/depois e
  oferece abrir `~/Desktop/grokbot-1.app` (atalho do meu-bot) 8 s depois. Se o ssh não entrar, diz que
  o pod está congelado pelo host e que o caminho é reiniciar pelo app do Grok Bot.
- `~/Desktop/aliviar grokbot-1.app`: applet osacompile que faz `open -a Terminal aliviar-grokbot1.command`
  (cópia executável do .sh). Não usar `tell application "Terminal"`: isso pede permissão de Automação na
  primeira vez e, sem resposta, o clique não faz nada. Ícone 🧯 sobre vermelho pelo mesmo método dos
  atalhos (Assets.car removido, LSUIElement).
- A `grokbot-1` é um contêiner (pod) da infraestrutura do Grok Bot: PID 1 `tini`/`pod-daemon`, overlay em
  `/var/lib/isod`, IP 172.30.0.2 atrás de NAT, sem systemd nem sudo, `virtio_balloon` do host pausa a
  máquina. O alívio só alcança processos nossos e o PM2.

## Sincronizar SSH e alívio pelo seletor (14 out 2026)

- `config/ssh-hosts.conf` é o modelo versionado das máquinas (formato do `~/.ssh/config`). **Desde 22 nov 2026 vai
  vazio**: o repositório é público e o arquivo entra no instalador, então endereço de máquina ali chegava a todo
  mundo que clicasse em sincronizar (um teste trava isso). Com o modelo vazio o botão só avisa que não há o que trazer.
  Botão "Sincronizar ssh" do seletor (na linha de ferramentas, acima de "Mais opções"; até 18 dez 2026 era o ⇅ do
  rodapé) → `picker:sync-ssh` → `sshSync.ts`: lê o modelo
  (`Resources/config/` no .app), planeja com `ssh-sync.ts` (puro, testado: Include normalizado com `~`,
  Host existente nunca alterado, "só neste Mac" relatado), faz backup `config.bak-<data>` e **acrescenta**
  no fim. Pergunta de origem: "num Mac novo, como sincronizar com o Cursor?" Resposta: não há sync; os
  dois leem o mesmo arquivo, o botão só preenche o arquivo.
- Sondagem ganhou `grokPod` (PID 1 `pod-daemon` ou cgroup `pod-`), lembrado em `settings.podHosts`
  (só uma sondagem que entrou atualiza; inacessível não apaga). Linha do pod: botão 🧯 "aliviar agora"
  (`picker:relieve` → `showRelief`, fecha o seletor). Caixa de baixo: "🧯 Botão de alívio na mesa"
  (`picker:relief-shortcut` → `createReliefShortcut`, applet `aliviar <host>.app`, `RELIEF_LOOK` fixo).
- `shortcuts.ts` virou genérico: `createApplet(nome, arg, look)` + marcador `meu-bot-shortcut-v1 <nome>`.
  O `aliviar grokbot-1.app` feito à mão ganhou o marcador para o app reconhecer e poder substituir.
- `relief.ts` não depende mais de `~/bin/alivio-pod.sh` existir: manda o script pelo stdin do ssh
  (`cat > ~/bin/alivio-pod.sh && bash …`). Empacotado em `Resources/alivio/` (extraResource).
- Testes: 33 (novo `ssh-sync.test.mjs`).
- "seletor na mesa" (`seletor.app`, `--picker`) foi removido: o próprio `meu-bot.app` e o Dock já abrem o
  seletor. `--picker` em argv ainda cai no padrão (`showPicker`) por não ser `--host`/`--alivio`.
- Ajustes de interface (14 out, noite): botão "Nova conversa" virou "Novo" (dica com Cmd+T); lista de
  conversas oculta por padrão (`localStorage.sidebarShown`, ☰/Cmd+B); rolagem do chat só acompanha o fim
  da resposta se a pessoa já estava perto do fim (`followBottom`, 48 px; evento scroll decide). Antes,
  cada tick de render puxava para baixo e quem rolava para cima para ler era arrastado de volta.
- Paleta ⌘K: mover o mouse sobre a lista rolada fazia a lista "pular para cima". Causa: `mousemove`
  chamava `paintPalette()`, que reconstrói a lista com `replaceChildren` (zera a rolagem) e dava
  `scrollIntoView`. Agora `selectPalette(i, scroll)` só troca `aria-selected`; a lista é reconstruída só
  ao abrir e ao digitar, e o `scrollIntoView` fica para o teclado.
- Configurações em seções recolhíveis (`<details class="group">`): Conexão, Aparência e avisos, Entrada rápida
  (Memória e contexto existiu até 30 out 2026; ver [navegador.md](navegador.md)). Acordeão: abrir uma recolhe as
  outras; nada é lembrado: toda vez que as Configurações abrem, todas começam recolhidas.

## Grok Bot: Atualizar vs Redefinir, deep link e verificação do Tailscale SSH (15 out 2026)

- `grokbot://app/v1/settings?id=<id>` (esquemas `grokbot` e `sand` no Info.plist do app) abre as
  Configurações do Grok Bot no card pedido; `reset-computer` e `update-computer` estão na seção
  "computer". É navegação: o card "Redefinir" tem o botão vermelho, e só o clique lá redefine.
  Lido do `app.asar` (lista de ids, rota `/v1/settings`, estado `resetComputer`/`recoverComputer`).
- "Atualizar o computador do Bot" = troca a base, "arquivos e logins ficam, aplicativos e pacotes
  instalados são removidos". Não é socorro. Testado em 15 out 02:20: tudo nosso sobreviveu (home
  inteira: Node em ~/.local, PM2 com 16 processos, backend 8080, proxy xAI, gateway, alivio-pod.sh).
  "Redefinir" = "comece do zero se travar", reconstrói do último snapshot; é o socorro para pod congelado.
- App: janela de alívio, quando o ssh não entra, faz contagem de 6 s e abre o Grok Bot no card Reset
  (`src/main/grokbot.ts`, `shell.openExternal`); "Abrir agora" antecipa, Fechar cancela. Seletor: pod
  inacessível ganha o botão "Abrir o reset no app do Grok Bot".
- Pegadinha nova: depois da atualização o Tailscale SSH passou a exigir "check" (aprovação de um link
  `https://login.tailscale.com/a/…` no navegador). Sintoma: `Connection … port 22 timed out` com
  `# Tailscale SSH requires an additional check` no stderr. O link só vale para a sessão ssh que o
  pediu. O app agora detecta (`tailscaleCheckUrl`), e: no seletor mostra "Aprovar verificação do
  Tailscale" (ssh paciente de 4 min + link no navegador + re-sonda); na janela de alívio abre o link e
  espera até 5 min, sem contagem para o reset. O usuário notou: "não era reset, só faltava logar".

## Tailscale SSH: de check para accept pela API, dentro do app (15 out 2026)

- Problema: o "check" do Tailscale SSH pede aprovação de um link no navegador a cada 12 h e depois
  de troca de chave do nó (ex.: "Atualizar o computador" do Grok Bot). O app já abria o link; agora
  resolve de vez editando a política do tailnet: `"ssh"[].action: "check" → "accept"`.
- Módulos (main): `tailscale-policy.ts` (puro: tokenizer + parser mínimo de HuJSON com spans;
  `applySshAction(text, "accept"|"check")` edita por índice, preserva comentários e formatação,
  remove `checkPeriod` ao ir para accept, insere a regra padrão se não há bloco ssh; `stripHujson`
  para os testes), `tailscale-api.ts` (node:https, `baseUrl` injetável: `oauthToken`, `getPolicy`
  com `Accept: application/hujson` + ETag, `validatePolicy`, `setPolicy` com `If-Match`; erros
  tipados auth/conflict/invalid/network/timeout em pt-BR), `secrets.ts` (OAuth client cifrado pelo
  `safeStorage` em `userData/tailscale-oauth.bin`, 0600; renderer só vê `{configured,
  encryptionAvailable}`), `tailscale.ts` (`disableSshCheck`: credencial → token → GET → backup em
  `userData/tailscale-policy-backups/` (10 últimos) → edição → validate → POST If-Match;
  `restoreLastPolicy` desfaz).
- Seletor: com verificação detectada, botão "Desligar a verificação de vez". Sem credencial, abre o
  formulário inline (Client ID + secret, link para Settings › Keys); com credencial, roda e re-sonda
  após 8 s (o tailscaled recarrega e a porta 22 recusa por segundos). Option+clique no botão mostra
  "Esquecer credencial". Enter/setas não vazam do formulário para a lista. Paleta: "Tailscale:
  desligar verificação do SSH" e "…restaurar política do último backup" (guarda `hostFromEvent`).
- Escopo mínimo do OAuth client: Policy File leitura+escrita (`policy_file`). Docs verificados em
  15 out: token `POST /api/v2/oauth/token` (form), `-` = tailnet da credencial, 412 em `If-Match`
  errado, validate não salva, `checkPeriod` 1 min a 168 h, padrão 12 h.
- Testes: `tailscale-policy.test.mjs` (política real do usuário como fixture, iscas em comentários e
  grants, várias regras, inserção) e `tailscale-api.test.mjs` (servidor falso: token, ETag, 412, 400).

## Porta do backend por máquina (18 out 2026)

- **Problema:** a porta era uma só no app (`backendPort`, 8080). Duas contas na mesma máquina (`agente-box` e
  `agente-openclaw` na mesma VPS) não cabem na mesma porta: a segunda conta instalava e o seletor dizia "sem
  backend" ou abria o túnel para o backend da outra conta (401). A porta é propriedade do backend de cada
  máquina (o `PORT=` do `.env` dele), não do app.
- **Settings:** `backendPortByHost` (vence a padrão; igual à padrão tira a exceção), `getBackendPort(host)`,
  `setBackendPortForHost`. Todo `ensureTunnel`/`probeHost` passa a porta da máquina. Na janela de uma máquina o
  campo "Porta do backend" edita só a dela (`backendPortForHost`); na janela deste Mac edita a padrão das demais.
  Trocar derruba só o túnel afetado (todos, se a padrão mudou), com a mesma recusa de resposta em andamento.
- **Sondagem** (`hostProbe.ts`): lê `PORT=` do `.env` do backend (`backendPort`), checa "ouvindo" e `/v1/models`
  **nessa** porta, diz se a porta do app está tomada (`portBusy`) e a primeira livre acima dela até +30
  (`freePort`). `appPort` é a porta com que a sondagem foi feita, para o texto do seletor.
- **Seletor** (`probe-text.ts`, puro e testado): backend instalado em outra porta → "⚠ … está na porta 8081, mas
  o app usa a 8080" e botão **"Usar porta 8081"** (`picker:use-port`, canal compartilhado: grava só para a
  máquina, derruba o túnel dela, invalida a sondagem). É configuração deste Mac, nada escrito na máquina da
  pessoa, por isso o meu-bot-admin também mostra o botão (os outros botões de instalar continuam só no cliente). Sem backend e porta do app ocupada → "⚠ … a porta 8080 já está ocupada nesta
  máquina (outra conta ou outro programa)" e botão **"Instalar backend na porta 8081"**; `picker:install` usa a
  porta que a sondagem decidiu (a do `.env` ao reinstalar, a livre quando ocupada, senão a do app) e, se não
  for a configurada, grava para a máquina ao terminar. Sem porta livre, manda trocar nas Configurações.
- **install.sh:** com `.env`, o `PORT=` dele manda (um `PORT=` diferente pedido só fazia a checagem do fim
  falhar); instalação nova em porta ocupada sai com código 4 e explica, antes de escrever qualquer coisa.
- Verificado na VPS `agente`: sondagem em `agente-openclaw` → `envport=8081 port=1 busy=1 freeport=8082
  models=claudecode,agente`; reinstalar com `PORT=8080` mantém 8081 e responde OK.

## Gateway do OpenClaw em porta própria (18 out 2026)

- **Sintoma:** ao gerar o QR (ou na consulta de estado) em `agente-openclaw`: `gateway connect failed:
  GatewayClientRequestError: unauthorized: gateway token mismatch`. Causa: a segunda conta da mesma VPS não tem
  `gateway.port` autorado; a CLI cai no padrão 18789, que é o gateway da conta `box` (token diferente), e o
  serviço dela, preso à mesma porta, falha com exit 78 ("Another process is listening on this port").
- **Conserto automático** (`whatsapp.ts`, `GATEWAY_FIX_SH`, nos dois scripts remotos): "token mismatch" no
  `channels status` → `gw_fix`: primeira porta livre a partir da configurada (até +30) vira `gateway.port`,
  `openclaw gateway install --force --port N` regrava a unidade systemd de usuário (backup `.bak` do OpenClaw),
  `reset-failed`, e espera o `channels status --json` responder (até ~36 s). Só gateway `mode=local` sob
  systemd; sob supervisord (computador do Grok Bot) ou remoto, não mexe.
  - Estado do WhatsApp: a consulta já conserta e devolve `repaired` ("✓ Consertado sozinho: …" no painel);
    se não deu, `detail` explica com os dois comandos.
  - Pareamento: antes do `channels login`, conserta e emite o passo "ganhou a porta própria N"; se não deu,
    erro claro em vez do texto cru da CLI.
- Verificado na VPS `agente` (conta `openclaw`): porta livre 18790, serviço ativo, `channels status` ok,
  gerenciador de usuário voltou de "degraded" para "running".
- **Bug antigo corrigido junto:** os dois `echo` do evento `connected` no PAIR_SCRIPT tinham `\"` no template
  literal do TS, que vira `"` antes de chegar ao shell; o shell então imprimia `{event:connected,user:{id:…}}`
  (sem aspas), o `JSON.parse` falhava e o app nunca recebia "connected" pelo evento (só pelo refresh do
  estado depois do `done`, com "terminou sem conectar"). Agora é `\\"` (o shell recebe `\"`), como o evento
  `gateway-port`. Conferido avaliando o template do `dist/` e rodando no bash: JSON válido.

## Backend em conta secundária da mesma máquina (18 out 2026)

- **Sintoma:** numa segunda conta da mesma máquina (`agente-openclaw`), `Failed to restart meu-bot-backend.service:
  Unit meu-bot-backend.service not found.` Causa: o `install.sh` decidia "serviço de usuário" pelo código de saída de
  `systemctl --user is-system-running`, que é ≠ 0 também em `degraded` (o openclaw-gateway dessa conta estava falho),
  e mandou o backend para `/etc/systemd/system`; todo script que faz `systemctl --user restart meu-bot-backend`
  quebrava.
- **install.sh:** `user_manager()` aceita running/degraded/starting/maintenance. Conta com serviço de sistema
  antigo (`User=` desta conta) é migrada: `sudo -n systemctl disable --now` + remove a unidade + daemon-reload e
  nasce a de usuário; sem sudo, mantém o de sistema e avisa.
- **Proxy do Grok:** o mesmo caso mostrou a porta fixa 8645 do proxy da xAI batendo com a da conta vizinha. O proxy
  virou parte do módulo do Grok (24 nov), e o `instalar.sh` dele guarda as duas lições: reinicia o backend que existe
  (usuário → sistema via `sudo -n` → aviso para "Reinstalar backend") e usa a porta que a unidade desta conta já tem
  ou a primeira livre a partir de 8645. Ver
  [modulos.md › Motor de IA trazido por módulo](modulos.md#motor-de-ia-trazido-por-módulo-24-nov-2026).

## Backend do meu-bot agnóstico de agente (25 out)

Princípio: o app não depende de qual agente roda o WhatsApp na máquina (Hermes, OpenClaw, PicoClaw). O backend do
meu-bot (`backend-colima`) é serviço nosso e tem pasta própria. Até aqui ele vivia numa pasta herdada do Hermes
(`~/.hermes/agente-rene/backend-sdk-claude`, porta 8080) e a sondagem chamava de "backend instalado" qualquer
`server.js` que estivesse lá; na grokbot-1 esse `server.js` é o do Hermes, e daí vinham o "Reinstalar backend" perigoso
(o `install.sh` já recusava, mas o seletor oferecia) e "o backend desta máquina é anterior ao financeiro".

- **`src/main/backend-dir-core.ts`** (puro, testado com bash num HOME de mentira): `BACKEND_DIR_CANONICAL` =
  `~/.local/share/meu-bot/backend` (ao lado da licença e do CRM), `BACKEND_DIR_LEGACY` = a herdada, e `BACKEND_DIR_SH`,
  trecho de shell que deixa em `$BD` a pasta do nosso backend (a própria se existe; a herdada só quando o `server.js` de
  lá tem a rota `meu-bot/hello`, que só o nosso tem) e `$FOREIGN=1` quando a herdada tem outro backend.
- **Quem usa:** a sondagem (`hostProbe.ts`: `env`, `server`, `VERSION`, porta do `.env`, modelos; `backendInstalled`
  agora só para o nosso; campo novo `backendForeign`), o túnel (`tunnel.ts` lê a chave de `$BD/.env`), o log do backend no
  admin (`support-admin.ts`), o `install.sh` (mesma regra em bash; `MEU_BOT_BACKEND_DIR` força) e o backup (os dois
  `.env` na lista de caminhos). O `instalar.sh` do módulo do Grok acha o backend pela mesma regra.
- **Instalações existentes não mudam:** colima e as `agente-*` têm o nosso `server.js` na herdada e continuam lá.
  Instalação nova (ou máquina com outro backend na herdada) vai para a pasta própria; com a 8080 ocupada, o seletor já
  escolhe a primeira porta livre e grava só para a máquina (`portaParaInstalar`), e o texto diz de quem é a 8080.
- **Auto-update do backend:** a trava deixou de ser "gateway é Hermes" e passou a ser estrutural: `backendInstalled`
  falso para backend que não é nosso → `precisaAtualizarBackend` devolve "nao".
- **Licença e CRM numa máquina só com Hermes:** a extensão do CRM, a importação do Google e "Guardar no CRM" exigem a
  licença lida pelo NOSSO backend (`crmDaMaquinaOk`, `lerLicencaDaMaquina` → `{view, viaBackend}`): Pro lido por SSH
  numa máquina sem o nosso backend não carrega nada, para não haver 404 (`assertCrmProprio` explica "instale o
  backend"). O `install.sh` sobe por PM2 onde não há systemd (grokbot-1) e "reinstalar" vira `pm2 restart --update-env`.
- **grokbot-1:** backend do meu-bot instalado em `~/.local/share/meu-bot/backend` na porta 8081, sob PM2
  (`meu-bot-backend`, `pm2 save`); o do Hermes segue na 8080 com o WhatsApp. No app, o chat dessa máquina passa a usar
  `claudecode`/`agente` (os modelos `rene*` são do backend do Hermes); financeiro e licença pela API nossa.
- **Limpar histórico no Hermes (25 out):** `whatsappClearPlan` devolve o id da sessão viva do contato (`sessionIds`; sem
  "principal" compartilhada) e `whatsappClearSessions` encerra pelo `HERMES_END_SH`: `SessionDB.end_session(id,
  "session_reset")` com o Python do runtime do Hermes, exatamente o que o `/reset` do gateway faz; na próxima mensagem o
  gateway vê a rota encerrada e abre sessão nova (auto-cura dele). A lista mantém o contato (sessões encerradas contam
  para presença, não para ler); o fluxo da tela é o mesmo do OpenClaw: guardar no CRM (agora pelo nosso backend na
  8081) e depois limpar. "Pausar" segue fora: o `hermes pause` é parada geral, não por contato.
- **Grupos numa máquina sem OpenClaw (25 out):** a área "Grupos" aparecia na grokbot-1 (a skill whatsapp-grupos da
  época do Hermes ainda lista os grupos) e, sem `openclaw.json`, `gruposDaMaquina` julgava a política com uma
  configuração vazia e acusava "A configuração admite TODOS os grupos": alarme falso. Agora `todosAdmitidos` só é
  calculado com o `channels.whatsapp` em mãos, e o menu "…" de grupo no Hermes tem só "Copiar ID" e "Atualizar lista"
  (`waGroupMenuTemplate(agente, gateway)`).
- **Backup do Drive numa máquina com Hermes (25 out):** o pacote "trabalho" (sem cifra) levava o `.hermes` inteiro:
  na grokbot-1 são 2,5 GB (node_modules do backend do Hermes 1,2 GB, venv do Whisper 433 MB, caches) e o envio parava
  em "passou de 512 MB"; pior, `.hermes/.env` (tokens) e `.hermes/whatsapp/session` (sessão do WhatsApp) iam no pacote
  sem cifra, porque os padrões `.hermes/*/.env` não casam na raiz. Agora `CONJUNTOS_DADOS.trabalho.excluir` tira
  `node_modules`, `venv-whisper`, `cache`, `tmp`, `logs`, `sandboxes`, `audio_cache`, `bin`, `.env*`, `whatsapp/session*`
  e `whatsapp/backups`; `credenciais` (cifrado) ganha `.hermes/.env` e `.hermes/whatsapp/session`. Sem senha de backup
  definida em Conta Google, credenciais continuam não subindo: regra de sempre (credencial nunca vai sem cifra).
- **Grupos no Hermes: Limpar histórico e Excluir (25 out):** pedido do dono: "Limpar" e "Excluir" nos dois menus, grupo e
  conversa, nos dois gateways. No OpenClaw "Excluir da lista" passou a aparecer sempre (não só com o agente desligado).
  No Hermes: `HERMES_GROUPS_PY` lista as sessões de grupo (uma por grupo e por remetente, nome de quem falou no
  `origin_json.user_name`), `hermesGroupSessions`/`hermesGroupOfKey` (puros), `whatsappGroupThread` monta a conversa
  com `autor` por sessão, `whatsappGroupClearPlan` conta as sessões vivas e `whatsappGroupClear` encerra todas pelo
  `HERMES_END_SH`. `hostIsHermes` decide pelo gateway da última consulta ou por `~/.hermes/whatsapp` por SSH.
- **Ouvir áudios e voz no Hermes (25 out):** "Ativar transcrição" na grokbot-1 rodava o `install-transcricao.sh`, que é
  do OpenClaw, e parava em "esta máquina não tem OpenClaw". No Hermes a transcrição já existe (config.yaml: `stt.enabled`,
  provedor `mac-whisper` com faster-whisper local de reserva) e a voz é `voice.auto_tts`. `src/main/hermes-audio.ts`
  lê isso com o Python do runtime do Hermes; o handler `whatsapp:status` completa `audioIn`/`audioOut` quando o
  gateway é Hermes; `installAudio` recusa com a explicação; a tela mostra "✓ ativo: o Hermes transcreve" e a voz só
  como leitura, sem botões de instalar.

## Claude Code Global: a assinatura do root para todos os usuários (29 out)

- **O que é:** o login de assinatura do root (`/root/.claude/.credentials.json`) responde pelos usuários da máquina.
  A gestão é só do admin (aba "Claude Code Global", abaixo de Usuários). Cada usuário vê no meu-bot dele
  "Claude Code · global", sem botão de sair, e embaixo as contas do root pelo número ("Conta 1: semana 98% ·
  sessão 12%"; ver "O rodízio visto pelo usuário"). A fila tem duas fontes: o global primeiro e as contas próprias
  do usuário (tutorial 2) como reserva. Sem nenhuma das duas, o turno segue a corrente de provedores da
  máquina; no produto base ela só tem o `agente`, e o erro vai à conversa.
- **Intermediário do root** (`backend-colima/claude-global.js`, serviço `meu-bot-claude-global`, `127.0.0.1:18780`):
  - O `claude` do usuário fala com ele no modo assinatura: `CLAUDE_CODE_OAUTH_TOKEN=<chave do usuário>` e
    `ANTHROPIC_BASE_URL`. Ele confere a chave e troca a autorização pelo token de uma conta do root. O streaming e os
    `rate_limit_event` voltam intactos. Com `ANTHROPIC_AUTH_TOKEN` o CLI não manda os eventos de limite; com
    `CLAUDE_CODE_OAUTH_TOKEN` manda.
  - Só ele renova o token, contra `https://platform.claude.com/v1/oauth/token` com o client do Claude Code, gravando
    de volta no mesmo arquivo de forma atômica. O `refreshToken` gira a cada renovação: cópias do arquivo por usuário
    quebrariam as outras.
  - Rodízio do root: o mesmo `contas-claude.js`, na pasta do root. Uma conta do root no limite (429) passa para a
    próxima antes de responder ao usuário.
  - **Sem login não é limite (1 dez).** Com todas as contas do root `bloqueada` por login, o intermediário respondia
    "no limite até <agora + 1 h>" e o log dizia "todas as contas do root no limite": de 28 nov a 1 dez ninguém viu que
    era para entrar de novo. Agora a mensagem e o log dizem "sem login" (`respostaSemLogin`, reset de 10 min), e "no
    limite até" só sai com conta esgotada de verdade. Do lado do usuário, o Claude Code 2.1.312 não emite o
    `rate_limit_event` rejeitado para o 429 do intermediário (mostra "Server is temporarily limiting requests (not
    your usage limit) · <mensagem>"), e o turno caía como `cli_failed` no provedor de reserva: o `server.js` lê a
    mensagem (`analisarErroGlobal`, em `contas-claude.js`) e segue na conta própria da pessoa no mesmo turno.
    Para religar: aba "Claude Code Global" › entrar em cada conta do root; conferir tira o `bloqueada`.
  - **Conta recusada pela Anthropic sai do rodízio sozinha (16 dez).** A organização de uma conta do rodízio desligou
    o uso da assinatura no Claude Code; a conta seguia "pronta", era a de mais folga, e todo pedido que caía nela
    voltava ao usuário com a recusa ("Your organization has disabled Claude subscription access for Claude Code"),
    sem tentar as outras: no app, "agente falhou" e a resposta vinha do modelo de reserva. Agora, numa conversa, a
    resposta 4xx é lida antes de seguir (`erroDaAnthropic`): se é recusa da conta (403, ou outro 4xx com
    `permission_error`/`authentication_error`; `ehRecusaDaConta`), a próxima conta tenta. Quando outra conta recebe o
    mesmo pedido e não é recusada (responde, bate o limite ou devolve um erro do pedido), a recusada vira
    `bloqueada` com o motivo "recusada pela Anthropic (403): <mensagem>" e aparece "fora do rodízio" para o admin
    (`bloquearRecusadas`); o log do serviço diz qual conta e por quê. Se todas as contas recusam, ou só há uma, a
    recusa volta como veio e ninguém é marcado (pode ser o pedido). Erro 4xx do pedido (400 de corpo inválido, 404
    de modelo) continua chegando inteiro, sem trocar de conta. Para devolver a conta: resolver na organização dela e
    "Conferir" na aba "Claude Code Global" (o bloqueio por motivo que não é login não sai com relato de uso).
  - Só passam `/v1/messages` e `/v1/models`. A API OAuth aceita criar chave de API com o mesmo token; com isso
    bloqueado, um usuário não consegue tirar uma credencial da conta do root pelo intermediário.
- **Arquivos:**
  - `/opt/meu-bot-claude-global`: código, `755`, sem segredo.
  - `/etc/meu-bot/claude-global`: só o root (700/600). Guarda `config.json` (porta), `chaves/<usuario>`, `uso.json`
    (chamadas acumuladas por usuário) e `uso-diario.json` (tokens e peso por dia).
- **Quem pesa mais no limite (`claude-global-uso.js`, 11 dez):**
  - O intermediário lê o `usage` de uma cópia de cada resposta de conversa (`POST /v1/messages`): modelo e tokens de
    entrada, de cache e de saída. Soma por dia (fuso de São Paulo), usuário, conta do root e modelo em
    `uso-diario.json`, gravado a cada 30 s e ao parar o serviço; guarda 120 dias. Só quantidades: nada do conteúdo.
  - O **peso** estima quanto o pedido gasta do limite da assinatura, que a Anthropic não publica. A régua é a
    proporção dos preços públicos da API: saída 5× a entrada, escrita de cache 1,25× (2× a de 1 h), leitura de cache
    de 0,025× a 0,1× conforme o modelo, tudo vezes o preço de entrada do modelo (tabela `PRECOS`; conferir quando a
    Anthropic mudar preço ou lançar modelo).
  - Medir é cortesia: a resposta segue para o usuário pelo mesmo `pipe`, e um erro na leitura vai só para o log. A
    conversa 2xx que não deu para ler conta em `semLeitura`, e a dica da coluna Tokens avisa.
  - Contar tokens (`count_tokens`), listar modelos e respostas de erro não entram. O 429 que chega ao usuário conta
    como "no limite" do dia.
  - A aba "Claude Code Global" mostra os últimos 7 dias, de quem pesa mais para quem pesa menos. Só o intermediário
    atualizado mede: "Atualizar o intermediário" reinicia o serviço e corta as conversas em andamento de todos.
  - **Da máquina à conta (12 dez):** o provisionador (`provisionador.js`, timer de 1 min) lê o `uso-diario.json` e
    manda à conta, a cada 10 min, os totais dos dias que mudaram (`POST /provisionador/uso`, o mesmo token das
    outras rotas dele). São totais do dia, não diferenças: repetir o envio não duplica. O carimbo do que já foi
    fica em `/var/lib/meu-bot-provisionador/uso-enviado.json`. Vão junto os percentuais de sessão e de semana de
    cada conta do root, pelo id e pelo rótulo. Desde 16 dez vão também o número fixo da conta no rodízio ("Conta 4",
    o mesmo que o app mostra), se ela está ligada e o **e-mail da conta** (decisão do dono: a tela é só do super
    admin, que administra o rodízio; antes o e-mail não saía da máquina). O rótulo segue sem e-mail (texto livre), e
    a conta só guarda e-mail com forma de e-mail (`validarEnvio`; colunas `numero`, `email`, `ativa`, migração 0030).
    Nas duas telas o cartão da conta leva o número como título, o e-mail embaixo e "desligada" quando o admin a
    tirou do rodízio (antes dizia "disponível"). Máquina com o provisionador de antes: os três vêm nulos e o cartão
    segue pelo rótulo. O teto de contas por envio subiu de 20 para 40, o do rodízio.
  - **Na conta:** as tabelas `uso_compartilhado*` (migração 0029) guardam 120 dias. A leitura é
    `GET /admin/uso-compartilhado?dias=1|7|30`, só para o super admin. Cliente é o usuário da máquina que tem linha
    em `acessos`: vem com o nome e o e-mail da conta. Os demais usuários da máquina vêm somados, sem nome.
  - **Onde se vê:** no console, menu "Uso do compartilhado" (`/account/usage`, só super admin); no
    meu-bot-admin-gestao, janela Contas › "Uso do compartilhado". As duas telas mostram o mesmo: as contas do Claude
    que todos dividem, o ranking por fatia do limite, a curva por dia e, em "Detalhe", o dia, a conta e o modelo.
    A montagem é uma só regra em dois portes (`conta-api/public/console/uso-core.js` e
    `src/renderer/lib/uso-compartilhado-view.ts`), com teste de paridade.
  - O provisionador da VPS fala com a conta de **produção**. O staging só mostra uso se alguém mandar dado de teste.
  - Para atualizar o provisionador numa máquina: `node scripts/provisionador-instalar.mjs --host <host>`.
  - **Instância de staging (15 dez):** ao lado da de produção, na mesma máquina, roda um segundo provisionador que
    atende a conta de **staging** (`--instancia staging`: serviço `meu-bot-provisionador-staging`,
    `/etc/meu-bot/provisionador-staging`, `/var/lib/meu-bot-provisionador-staging`, poucas vagas). É o que faz a
    compra de teste do staging (AbacatePay no Modo Teste) chegar a uma box de verdade. O programa é o mesmo; as duas
    rodam uma de cada vez (`flock /run/lock/meu-bot-provisionador.lock`), nenhuma escolhe nome ou porta que a outra
    registrou, cada uma regrava no `exigencia.json` só as boxes dela (com a hora da própria leitura em `ems`), e só a
    de produção manda uso. Instalar: `PROVISIONADOR_TOKEN=<o do staging> node scripts/provisionador-instalar.mjs
    --host <alias do root> --instancia staging --api https://conta-staging.agentesgrok.com --endereco <IP> --vagas 2`.
  - No usuário: `~/.local/share/meu-bot/claude-global.json` (dono ele, 0600), com `{url, chave}`. A conta
    `global` do `contas-claude.js` existe enquanto esse arquivo existe. O token do root nunca chega ao usuário.
- **Quem responde primeiro (12 dez):** sempre a conta com mais folga de limite (o menor entre o que resta da sessão
  e da semana); conta sem leitura de uso fica por último. Não há mais ordem manual nem escolha de estratégia, no root
  e nas contas de cada usuário. A conta que vinha respondendo a um usuário fica enquanto estiver boa e a melhor não
  tiver ao menos 10 pontos a menos de uso (`MARGEM_FOLGA`, `preferir` em `escolher`): o cache da conversa na
  Anthropic é por conta, e trocar a cada pedido faria cada mensagem pesar inteira no limite. O número de cada conta
  (`numero` no registro) é dado na criação, não muda quando outra sai e não é reaproveitado: o registro guarda o
  maior já dado (`ultimoNumero`).
- **O rodízio visto pelo usuário (12 dez):**
  - As contas do root são do admin. O usuário vê cada uma pelo número fixo dela ("Conta 1", "Conta 2"), com o uso da
    sessão e da semana, o estado (pronta, em uso, quase no limite, no limite e quando volta, fora do rodízio) e qual
    respondeu a ele por último. Nunca o id, a pasta ou o rótulo que o admin escreveu.
  - **O e-mail só em dois casos (16 dez):** na conta que o próprio usuário pôs no rodízio (ele sabe com qual entrou,
    e com duas contas «sua» precisa distinguir uma da outra) e, em todas as contas, para quem tira contas do rodízio
    (o super admin ou quem o admin marcou: `rodizioPara(usuario, cs, tira)` manda `email` quando `sua || tira`). Os
    outros participantes seguem vendo só o número. O backend do usuário (`lerRodizio`) e a tela (`linhasDoRodizio`)
    só deixam passar o que tem forma de e-mail, numa linha; ele aparece embaixo da linha da conta
    (`.conta-rodizio-email`). Pede o intermediário e o backend do usuário novos (backend 1.18.21); com um deles
    antigo, a lista segue só com o número.
  - **Adicionar conta não trava com login pendente (16 dez):** um "Entrar" do tutorial 1 esperando o código deixava o
    botão de adicionar conta apagado, sem motivo à vista, e parecia que só dava para pôr uma conta. Agora só o
    trabalho do próprio cartão segura o botão (`botaoDeAdicionar`, em `src/renderer/lib/contas-claude.ts`); com um
    login pendente em outro lugar, a dica avisa e o clique cancela aquele login antes de abrir o da conta nova
    (`soltarLoginPendente`, em `contas-agente.ts`). Não há teto de contas por pessoa (o de 3, `MAX_POR_USUARIO`, saiu em 19 dez).
  - De onde vem: `GET /meu-bot/rodizio` no intermediário, com a chave do usuário (`rodizioPara`, em
    `claude-global.js`). O backend do usuário relê no máximo uma vez por minuto (`atualizarRodizio`, em
    `contas-claude.js`) e entrega a lista na conta `global` de `/v1/meu-bot/contas-claude` (campo `rodizio`) e o
    número de quem respondeu em `/v1/meu-bot/status` (campo `conta`).
  - **Os limites da linha são os de quem respondeu (29 dez):** a conta, a sessão e a semana de `/v1/meu-bot/status`
    saem juntas dessa lista (`limitesDeQuemRespondeu`, em `contas-claude.js`), e o cartão "Claude Code Global" de quem
    não vê a lista usa os mesmos números. Antes a conta vinha da lista e os percentuais vinham do registro local
    (`contas-claude-uso.json`), que anda pelo `rate_limit_event`: a CLI só põe o percentual ali quando avisa que a
    conta está perto do limite (com `allowed` vem só a hora da virada; visto na 2.1.312). A linha guardava então o
    último aviso, e ficou seis dias em 97% da sessão e 36% da semana. O registro local só vale sem a lista
    (intermediário de antes). Janela que já virou não mostra número, e enquanto não se sabe quem respondeu (o
    intermediário acabou de reiniciar) a linha mostra "—", até a próxima resposta. Ao fim de cada turno pela global a
    lista é relida sem esperar o minuto (`rodizioMudou`). Pede só o backend do usuário (1.18.57); o intermediário não
    muda.
  - Onde aparece: no cartão "Contas do Claude nesta máquina" (tutorial "Contas") e na linha embaixo da conversa
    ("Claude Code Global · Conta 2", no lugar do e-mail). Na lateral a lista saiu em 16 dez: repetia o cartão. No
    Claude Code Compartilhado o cartão mostra a lista inteira e os limiares de troca só ao super admin; o
    participante vê só as contas que ele pôs (`rodizioParaQuem`, em `src/renderer/lib/contas-claude.ts`).
  - O e-mail da conta do root não sai mais da pasta do root: "ligar o global" grava só `{url, chave}`, e o backend
    regrava sem o e-mail o arquivo que uma versão anterior deixou.
  - Para valer numa máquina: atualizar o intermediário (aba "Claude Code Global"; reinicia o serviço e corta as
    conversas em andamento de todos) e o backend de cada usuário (1.18.14). Com só um dos dois, a tela mostra
    "Claude Code Global" sem a lista; o e-mail some assim que o app do usuário for desta versão.
- **A conta do usuário no rodízio (Claude Code Compartilhado, 12 dez):**
  - A ideia: cada participante entra com uma conta do Claude dele e ela passa a atender todos os usuários da
    máquina, junto com as do root. Só o admin tira uma conta do rodízio (pelo meu-bot-admin) e, desde 15 dez, o
    super admin pelo próprio app (item "O super admin tira uma conta do rodízio pelo app", abaixo).
  - Dois interruptores por máquina, em `/etc/meu-bot/claude-global/config.json`, relidos sem reiniciar o serviço e
    desligados enquanto não forem escritos: `contribuicao` (aceita contas de usuários) e `exigirConta` (aplica a
    exigência). O instalador não mexe neles.
  - A entrega: `POST /meu-bot/rodizio/contas` no intermediário, com a chave do usuário e o `claudeAiOauth` do login
    que ele acabou de fazer (o root não lê nada na pasta do usuário). O intermediário pergunta à Anthropic de quem é
    a conta e qual o plano (`/api/oauth/profile`), recusa plano sem assinatura, conta que já está no rodízio com outro
    dono e a quarta conta do mesmo usuário, gira o refreshToken (a cópia do usuário deixa de valer) e cria a conta
    no registro do root com `dono` e `contaUuid`. A mesma conta do mesmo dono só troca o login ("entrar de novo").
    As regras estão em `claude-global-contas.js`.
  - No backend do usuário: `POST /v1/meu-bot/contas-claude/<id>/compartilhar` (`entregar`, em `contas-claude.js`)
    manda o login de uma conta isolada e, aceita, apaga a conta local. O login padrão da máquina não vai por aqui.
  - O que o usuário vê: cada conta de `GET /meu-bot/rodizio` ganha `sua`, e a resposta traz `aceitaContas`, `exige`,
    `emDia`, `suas` e `cortesiaAte`, que chegam à tela no campo `regras` da conta `global`. A lista vem pela ordem
    dos números. O dono de uma conta nunca aparece para os outros.
  - A exigência: `/etc/meu-bot/claude-global/exigencia.json` (`{usuarios: {"box-c3": {exige, cortesiaAte}}}`) diz
    quem precisa ter conta. Com `exigirConta` ligada, usuário exigido sem conta válida (ligada, logada e não
    bloqueada; só no limite de uso continua valendo) recebe 403 nas conversas, e o backend dele devolve o erro
    `conta_exigida` sem tentar outro provedor. Usuário fora do arquivo nunca é barrado, e um erro ao ler as regras
    atende em vez de barrar.
  - Quem grava `exigencia.json`: o provisionador, a cada 5 min, com o que a conta diz em
    `GET /provisionador/regras?maquina=` (`regraDoRodizio`, em `conta-api/src/acesso-core.ts`): cortesia válida do
    add-on dispensa, com o prazo; o super admin nunca é exigido; os demais são. Vão só o nome da box, a regra e o
    prazo, e só as boxes do registro do provisionador entram no arquivo. Sem resposta boa da conta, fica a regra
    anterior. O provisionador da VPS fala com a conta de produção: a rota precisa estar publicada lá.
  - O adicional do modelo mais avançado (17 dez): quando o add-on `meu-bot-modelo-avancado` está à venda no ambiente
    da conta (`ABACATEPAY_ADDONS`), cada regra de `GET /provisionador/regras` traz `modeloAvancado: true|false`
    (pago em vigor, cortesia válida ou liberação do admin numa licença em dia; o super admin sempre `true`). O
    provisionador repassa o campo ao `exigencia.json` só quando ele vem como booleano, e diz no log quantas boxes
    ficaram sem o modelo. O intermediário recusa o modelo do topo a quem tem `false` (403, `MSG_SEM_MODELO`) e
    conta o direito à box na resposta de `GET /meu-bot/rodizio`. Não depende de `exigirConta`. Sem o campo (adicional
    fora do catálogo, site ou provisionador de antes), modelo nenhum é barrado; da compra ou do cancelamento até a
    máquina passam até 5 min do provisionador e mais 1 min da leitura da box. O intermediário passa a precisar do
    `modelo-claude.js` ao lado dele (`CLAUDE_GLOBAL_FILES`, `install-claude-global.sh`). O resto está em
    `docs/guia/agente.md`, seção do modelo do Claude.
  - O super admin tira uma conta do rodízio pelo app (15 dez): a conta marca a box dele com `tiraContas: true` na
    regra (`regraDoRodizio`; nos demais o campo nem vai), o provisionador repassa a marca ao `exigencia.json` e o
    intermediário passa a (1) marcar com `tira: true`, na lista dele, cada conta de número fixo que não é a do login
    do root e (2) aceitar `DELETE /meu-bot/rodizio/contas/<n>` com a chave dele (`tirar`, em
    `claude-global-contas.js`). Quem não tem a marca recebe 403 `so_super`, mesmo sendo o dono da conta. Sai a conta
    inteira (o login guardado e o lugar no registro do root): se era de um participante, ele entra de novo com ela
    para voltar, e com `exigirConta` ligada fica sem conversar até lá. No backend do usuário a rota é
    `DELETE /v1/meu-bot/contas-claude/rodizio/<n>` (`tirarDoRodizio`, em `contas-claude.js`; auditoria
    `conta-claude.tirada-do-rodizio`). No app, o "Remover" aparece em cada linha da lista do rodízio quando a conta
    logada é de super admin e a máquina mandou a marca; o main confirma o papel na conta antes de pedir
    (`contas-claude:rodizio-tirar`). Para valer numa máquina: a conta-api publicada com a marca (staging e produção
    falam com a mesma máquina, então o super admin de qualquer um dos dois ambientes tira), o provisionador
    reinstalado (`scripts/provisionador-instalar.mjs`), o intermediário atualizado (aba "Claude Code Global") e o
    backend do usuário na 1.18.20.
  - O super admin confere todas as contas de uma vez (19 dez, "Conferir tudo" ao lado da contagem): o uso de uma
    conta do rodízio só mudava quando uma resposta passava por ela (`anotarUsoDaConta` lê os cabeçalhos de limite),
    então conta parada mostrava o percentual de horas atrás. Quem tira contas (`podeTirar`) recebe `confere: true`
    junto da lista (`GET /meu-bot/rodizio`) e pode chamar `POST /meu-bot/rodizio/conferir` (`conferirTudo`, em
    `claude-global-contas.js`): o intermediário pergunta o uso de cada conta ligada e com login à Anthropic
    (`GET /api/oauth/usage`, a mesma leitura das contas próprias; não gasta limite), até 6 juntas, 12 s cada e 40 s
    ao todo, e grava o que leu (`registrarUso`). Falha de uma conta não muda nada nela (ninguém sai do rodízio por
    aqui) e só entra na contagem. Um pedido por vez e outro só 30 s depois (429 `ocupado`/`cedo`); os demais
    recebem 403 `so_super`. A resposta é só `{conferidas, falhas}`. No backend do usuário a rota é
    `POST /v1/meu-bot/contas-claude/rodizio/conferir` (`conferirRodizio`, em `contas-claude.js`; auditoria
    `conta-claude.rodizio-conferido`), que também relê as contas daquela máquina com login. No app, o botão pede o
    papel de super admin na conta e a marca da máquina (`confereTudo`, em `src/renderer/lib/contas-claude.ts`), e o
    main confirma o papel antes de pedir (`contas-claude:rodizio-conferir`). Para valer numa máquina: o
    intermediário atualizado (aba "Claude Code Global") e o backend do usuário na 1.18.33; sem o intermediário novo
    a marca não vem e o botão não aparece.
  - Box feita à mão (16 dez): a marca da conta só chega às boxes que o provisionador criou (as do `boxes.json` dele).
    A `box-compartilhado`, criada à mão, não está em registro nenhum, e o super admin que entra por ela não via o
    "Remover". Para ela o admin marca o usuário na própria máquina: aba "Claude Code Global" › Claude Code
    Compartilhado › "Quem remove contas do rodízio pelo app" (`cgTiraContasSh`, em `claude-global-core.ts`; auditoria
    `maquina.claude-global-tira-contas`). A marca é a lista `tiramContas` do `config.json` do intermediário (até 16
    nomes; relida sem reiniciar), e `podeTirar` aceita quem está nela ou quem a conta marcou. Marcar exige o global
    ligado para o usuário e o intermediário que conhece a lista (o de antes a ignoraria: o script recusa). No app o
    botão continua só para conta de super admin (`tiraContaDoRodizio`); na máquina, quem está na lista tira mesmo
    chamando a rota à mão: é o root que decide quem entra nela.
  - O global de cada box: a cada volta (1 min) o provisionador confere que toda box ativa do registro dele tem a
    chave do global nos dois lados (`cgConferirSh`) e religa só a que ficou sem. Numa box de cliente, desligar o
    global pela aba do admin não dura um minuto: quem deve sair sai pela suspensão do acesso.
  - No app (cartão "Mais contas do Claude"): com `aceitaContas`, o caminho é um só, "Adicionar a minha conta ao
    rodízio": o aviso (para quem a conta vale, quem a tira, quem vê o e-mail), o login de sempre numa conta isolada
    e a entrega (`contas-claude:compartilhar`, com `descartar`). Recusa que não muda tentando de novo (`plano`,
    `repetida`, `cheio`) apaga a conta recém-criada, e a tela diz que o login foi descartado. Conta isolada que já
    estava na máquina ganha "Pôr no rodízio"; "Remover" e "Desligar" somem delas. O login padrão da máquina, se já
    estava logado, continua como reserva só daquele usuário: ele não vai para o rodízio por este caminho.
  - Sem estar em dia (`exige` e não `emDia`): a lateral diz "Claude Code · falta a sua conta" e leva ao aviso; a
    conversa mostra o cartão "Falta a sua conta do Claude no rodízio" com o botão de entrar, no lugar do erro
    (`conta_exigida`). Configurações, "Permitir suporte" e "Este computador" não passam pela exigência.
  - No admin (aba "Claude Code Global"): cada conta de participante mostra "de box-c3"; o cartão "Claude Code
    Compartilhado" liga e desliga os dois interruptores (`cgInterruptoresSh` grava só eles no `config.json`, recusa
    exigir sem aceitar e intermediário de antes; fica na auditoria como `maquina.claude-global-compartilhado`); a
    tabela de usuários ganha "Conta própria" (em dia, cortesia até a data, sem conta). Remover continua só ali.
  - Ainda faltam as telas do app e do admin. Até lá, nada muda para quem usa.
- **Onboarding:** com o global instalado, "Criar usuário" já liga o global para a conta nova
  (`prepararUsuario` → `ligarClaudeGlobalPara`). O tutorial 1 só confirma a sessão e, com o global, vem concluído.
- **Conferido no servidor (29 out):**
  - O box-2 respondeu pelo intermediário (`apiKeySource: none`, `rate_limit_event` chegando, `--resume` ok).
  - A chave dele não abriu `/api/oauth/claude_cli/create_api_key` nem `/api/oauth/usage` (403).
  - O box-2 não lê `/etc/meu-bot` nem `/root/.claude`.
  - A renovação feita pelo intermediário manteve o `claude` do root funcionando.
- **Uso compartilhado:** experimental. Antes de levar o global a clientes ou à produção, confirme que o acordo com a
  Anthropic cobre o uso; as contas próprias de cada usuário continuam como alternativa.

## Link Público Global: um link por usuário, atrás de um túnel da Cloudflare do root (30 out)

- **O que é:** cada usuário da máquina ganha `https://<nome>.<domínio>/` (hoje `agentesgrok.com`), servido pela pasta
  `~/publico` dele. A gestão é do admin (aba "Link Público Global", abaixo do Claude Code Global): instalar, entrar na
  Cloudflare, subir o túnel e ligar ou desligar o link por usuário. O agente de cada um dá links com o comando
  `publicar` (skill do Hermes `meu-bot-link-publico` e bloco no CLAUDE.md do workspace); o nome do link a pessoa troca
  no meu-bot dela (tutorial 14). Motivo: a Karen da box-2 respondeu "não tenho como gerar um link público" quando o
  Daniel pediu o arquivo do fluxo por link.
- **Por que túnel:** o domínio está na Cloudflare e as portas 80/443 da VM são filtradas. O `cloudflared` do root
  (serviço `cloudflared`, `/etc/cloudflared/config.yml`) leva `*.<domínio>` a um nginx só em `127.0.0.1:8099`; a máquina
  não abre porta e o TLS é da Cloudflare. O login do root (`cloudflared tunnel login`, cert em `/root/.cloudflared`) é
  uma vez; a aba abre o link no navegador do Mac e confirma sozinha quando o cert chega. O túnel `meu-bot-publico` é
  criado uma vez (no `tunnel list -o json` os vivos têm `deleted_at` "0001-01-01", não vazio) e a rota é um CNAME
  curinga, então nome novo de usuário não mexe em DNS.
- **Arquivos:**
  - `/etc/meu-bot-link-publico` (755, à parte do `/etc/meu-bot`, que é 700): `config.json` (domínio, porta), `SKILL.md`
    e `claude.md` (modelos que o ligar copia para o usuário) e `md2html.py` (markdown → página, com o `python3-markdown`
    do Debian que o instalar põe).
  - `/var/www/publico` (root, 1733, sticky): `<nome>/` é a pasta do usuário (dona ele, 755). Ninguém lista as outras; o
    nginx só atravessa. `disable_symlinks if_not_owner`: symlink dentro da pasta só para arquivo do mesmo dono.
  - No usuário: `~/publico` → `/var/www/publico/<nome>`; `~/.local/share/meu-bot/link-publico.json` (`{url, nome, dominio}`,
    o que a tela dele lê); `~/.hermes/skills/meu-bot-link-publico/SKILL.md`; bloco `meu-bot:link-publico v1` no
    `~/agent-workspace/CLAUDE.md`. Tudo isso gravado por ele (`runuser`), nunca pelo root.
  - `/usr/local/bin/publicar <arquivo|pasta> [nome]` (também `--lista`, `--remover`) e `/usr/local/bin/link-publico-nome
    <novo>`: como a pasta é dele numa pasta sticky, trocar o nome é um `mv` sem root. Nomes reservados (www, admin…)
    e nomes de outros usuários são recusados.
  - **Publicar pelo admin** (30 out): "Publicar arquivo…" na linha do usuário abre o diálogo do Mac (no main: o renderer
    nunca manda caminho), faz `scp` para `/tmp/meu-bot-publicar-<token>` (700 do root), `chown root:<usuário>` 750/640 só
    ali, e roda `runuser -u <usuário> -- /usr/local/bin/publicar` (caminho absoluto: o runuser sem `-l` reseta o PATH).
    O arquivo nasce dono do usuário, na cota dele, e a passagem some deu certo ou não (`lpPublicarSh`). Limite de 100 MB
    (o que a Cloudflare entrega por resposta). "Tirar do ar" é sempre `publicar --remover` como ele (`lpRemoverSh`),
    nunca `rm` do root. Canais `admin:link-publico-publicar` / `-remover`; auditoria `usuarios.link-publico-publicar` / `-remover`.
  - **No ar e Agente** (30 out): o `ESTADO=` traz por usuário até 50 itens do primeiro nível (`os.lstat`, sem dotfile, só
    nomes `[A-Za-z0-9][A-Za-z0-9._-]*`; `pagina` = pasta com index.html) e o estado do agente dele (`skill` e `claudeMd`:
    ok / antiga / faltando / sem-hermes ou sem-workspace), comparando com os modelos de `/etc/meu-bot-link-publico`, só
    leitura (`O_NOFOLLOW`, teto 256 KB). A tabela ganhou as colunas Agente e "No ar" (abre a lista com Abrir e "Tirar do
    ar" em dois cliques). Itens com nome fora do padrão contam mas não aparecem (só pelo terminal).
  - **Atualizar alcança os agentes** (30 out): "Atualizar a instalação" roda `lpAtualizarAgentesSh` depois de regravar os
    modelos: para cada usuário com `~/publico` apontando para a pasta dele, refaz skill, bloco do CLAUDE.md e json como
    ele (`LP_AGENTE_SH`, o mesmo corpo do ligar). Antes, quem já estava ligado ficava com a skill velha.
  - **Ligar avisa o que pulou** (30 out): `LINK=ok <nome> [sem-hermes] [sem-workspace]`: a conta sem `~/.hermes` não
    recebe a skill e sem `~/agent-workspace` não recebe o bloco; a aba e o onboarding mostram "ligado, mas … prepare a
    conta na aba Usuários e ligue de novo" em vez de um ok que não gravou nada.
  - **`publicar` endurecido** (30 out): `--remover ..`/`.x`/vazio é recusado e item inexistente dá "não está no ar"; `cp`
    falhando (cota cheia) vira `ERRO: não consegui copiar…` em vez de imprimir uma URL que não existe.
  - **A pessoa também publica pela tela** (tutorial 14, `guia/agente.md`): `link-publico:lista|remover|publicar`, scp para
    `~/.local/share/meu-bot/publicar-tmp/<id>/` (restos de mais de 2 h são varridos a cada uso) e o `publicar` dela.
  - **`.md` vira página** (30 out): `publicar fluxo-atendimento.md` grava `fluxo-atendimento/index.html` (título do 1º
    `#`, CSS claro/escuro, tabelas e código) e o `.md` original ao lado, e imprime `https://<nome>.<domínio>/fluxo-atendimento/`.
    Motivo: o primeiro link do Daniel era o `.md` cru, que o nginx mandava como `application/octet-stream` (com nosniff,
    o navegador baixava em vez de mostrar). O nginx agora também serve `.md` como `text/markdown; charset=utf-8`.
- **Desligar** guarda a pasta em `/var/www/publico/.desligado-<usuário>` (o nginx não serve nome com ponto) e ligar de
  novo a devolve, com o nome que a pessoa tinha escolhido.
- **Onboarding:** com o global instalado, "Criar usuário" já liga o link da conta nova (`prepararUsuario` →
  `ligarLinkPublicoPara`). Desde 30 out o mesmo fluxo instala a status line do Claude (`installStatusLine`, como a
  pessoa, idempotente; o tutorial 16 saiu da lista), também no "Preparar" de uma conta que já tinha backend.
- **Domínio próprio:** fora do alcance deste túnel (um hostname só passa por um túnel da mesma conta Cloudflare). Quem
  quer domínio próprio usa a conta Cloudflare dela (tutorial 12) e pede ao agente para subir a pasta no Pages.
- **Conferido no servidor (30 out):** `https://box-2.agentesgrok.com/teste.html` respondeu 200 pela internet; raiz
  vazia 403; host desconhecido 404; `hermes skills list` da box-2 lista `meu-bot-link-publico` como local/enabled.
  Código: `admin/link-publico-core.ts` (scripts), `admin/link-publico-admin.ts`, `renderer/admin/link-publico-page.ts`,
  `agente/link-publico.ts` (lado da pessoa).

## Capacidade e governança de RAM/CPU (30 out)

- **Linha de base medida na `meu` (8 vCPU, 32 GB, 8 GB de swap com swappiness 10, 2 boxes):** cada box tem ~0,3-0,4 GB
  de memória própria (`anon`: Hermes 240-340 MB, que cresce com as sessões; ponte do WhatsApp 120 MB; backend 70 MB) e
  ~1,3 GB de `memory.current`, 70% disso cache descartável. O transcritor de áudio (`/opt/transcriber`) roda **dentro
  da box** de quem mandou o áudio e chega a 607 MB de pico por áudio: o pior caso de uma box é ~1,15 GB próprios. O
  `user.slice` tinha 21,6 GB, 18,7 GB deles cache das sessões do root. As duas boxes já registravam `events high`
  (393/78, recolhimento de cache no MemoryHigh, não é pressão) e `cpu.stat nr_throttled` (o transcritor usa 4 threads
  numa cota de 2 núcleos: ~3% do tempo segurado; follow-up: ler `cpu.max` do próprio cgroup e usar
  `cpu_threads = min(4, cota)`; `nice` não ajuda com cota).
- **Valores:** `user.slice` MemoryMax = total − max(3 GB, 10%) (28,8 GB aqui), MemoryLow pela metade, CPUWeight 100;
  cada `user-<uid>.slice` mantém MemoryHigh/Max (90% do teto) e CPUQuota (200%) e ganha MemorySwapMax 256M, MemoryLow
  640M e CPUWeight 100. Teto padrão por box: **2 GB desde 5 nov** (14 boxes em 32 GB; ver "Medição do OpenClaw" abaixo). Era 1,25 GB
  (decisão de 30 out: 22 boxes em 32 GB; com 1,5 GB seriam 19 e com 2 GB, 14). A ressalva: o aperto (MemoryHigh 1152 MB) começa na hora do áudio, porque o transcritor
  roda dentro da box; a coluna Pressão mostra e a medição com 10 boxes decide se muda. As duas boxes de antes
  receberam o teto novo à mão em 30 out. O teto é `RECURSOS_PADRAO` (uma constante) e a capacidade acompanha.
- **Como ler:** aba Usuários do admin, linha "boxes: N de M", coluna Pressão (folgada/apertada/estrangulada; título com
  PSI, teto batido, mortes e CPU segurada) e RAM = memória própria. Comandos de conferência:
  `systemctl show user.slice -p MemoryMax -p MemoryLow -p CPUWeight`; `systemctl show user-1001.slice -p MemorySwapMax
  -p MemoryLow -p CPUWeight`; `cat /sys/fs/cgroup/user.slice/user-1001.slice/{memory.current,memory.events,memory.pressure,
  cpu.pressure,cpu.stat}`; `awk '$1=="anon"' .../memory.stat`.
- **Pressão controlada (dentro da fatia; `runuser` do SSH do root cai no `user-0.slice`):**
  `systemd-run --machine=box-2@ --user --collect -u teste-pressao python3 -c 'import time; x=b"\x01"*(1400*1024*1024); time.sleep(600)'`
  → "apertada" e, em 90 s, o aviso `box` no WhatsApp dela; 1900 MB → OOM → "estrangulada"; 4 × `yes` por 2 min → PSI de
  CPU > 50% → "estrangulada" (texto de processador). Limpar: `systemctl --machine=box-2@ --user stop teste-pressao`.
  `max`/`oom_kill` só zeram recriando a fatia (parar `user@1001.service`) ou no reboot; `saude-avisos.json` guarda o
  intervalo de 6 h (apague a chave `box` para repetir).
- **Regra de crescimento:** mais máquinas, não uma maior (o admin já é multi-máquina); vertical só como ponte. Próxima
  medição com 10 boxes (RAM por box com o tempo, swap, CPU de áudio, cota) decide se o teto padrão baixa.

## Padrão de uma máquina nova (30 out)

O que o checklist **Preparar máquina** do meu-bot-admin garante numa máquina em que o admin entra como root (a
ordem é a de dependência; tudo idempotente; nada reinicia o que está no ar). É também o que o implantador roda
numa infraestrutura prioritária nova antes de migrar uma pessoa para lá.

| Item | Onde fica | Conferir |
|---|---|---|
| Swap 8 GB | `/swapfile`, `/etc/fstab`, `/etc/sysctl.d/90-meu-bot-swap.conf` (swappiness 10) | `swapon --show` |
| LLMNR desligado (5 nov) | `/etc/systemd/resolved.conf.d/meu-bot-sem-llmnr.conf` (`LLMNR=no`); não se aplica sem systemd-resolved | `resolvectl status \| grep Protocols` mostra `-LLMNR`; `ss -lntu \| grep 5355` vazio |
| Cota por usuário | `usrquota` no `/` em `/etc/fstab`, `quotaon` | `quotaon -pu /` |
| Governança | `user.slice` (`MemoryMax` = total − max(3 GB, 10%), `MemoryLow` metade, `CPUWeight=100`); por box `MemorySwapMax=256M MemoryLow=640M CPUWeight=100` | `systemctl show user.slice -p MemoryMax -p MemoryLow -p CPUWeight`; `systemctl show user-<uid>.slice -p MemorySwapMax` |
| Pacotes | `jq`, `ffmpeg`, `xvfb x11-utils openbox x11vnc novnc python3-websockify xdotool scrot`; opcional `chromium` | `dpkg-query -W jq ffmpeg xvfb novnc chromium` |
| gh | `/usr/local/bin/gh` (root 755) | `/usr/local/bin/gh --version` |
| Hermes | `/opt/hermes` + `/usr/local/bin/hermes` | `hermes --version` como qualquer usuário |
| Transcritor | `/opt/transcriber` (venv, modelo, `bin/transcrever` do Hermes e `bin/transcrever-texto` do OpenClaw; sem ffmpeg) | `grep meu-bot-transcritor /opt/transcriber/bin/transcrever && test -x /opt/transcriber/bin/transcrever-texto` |
| Voz para todos (opcional) | `/opt/meu-bot-voz` (venv do kokoro-onnx, `kokoro-v1.0.onnx`, `voices-v1.0.bin`, marca `global.json`; `install-voz-global.sh`). O `install-voz.sh` de cada conta acha a marca e troca venv e modelos da pasta dela por links para cá; a instalação aproveita a cópia que alguma conta já tem, se o sha256 conferir | `test -r /opt/meu-bot-voz/global.json && runuser -u nobody -- /opt/meu-bot-voz/venv/bin/python -c "import kokoro_onnx"` |
| Claude Code Global | `/opt/meu-bot-claude-global`, `/etc/meu-bot/claude-global`, unit `meu-bot-claude-global`; login do root em `/root/.claude` (humano) | `systemctl is-active meu-bot-claude-global` |
| Link Público | nginx + cloudflared, `/etc/meu-bot-link-publico/config.json`, `/var/www/publico` (1733), `/root/.cloudflared/cert.pem` (humano), túnel em `/etc/cloudflared/config.yml` | `systemctl is-active nginx cloudflared` |

O script de estado (`PREPARAR_ESTADO_SH`) lê exatamente isso e imprime `KEY=value`; `lerPreparar` decide ok / falta /
humano. "Criar usuário" aplica o que falta antes de criar. Ver `docs/guia/suporte-admin.md › Preparar máquina`.

**Aviso sobre a janela root:** o chat do root (meu-bot comum aberto no host root) é bancada de teste do dono, só em
staging; o agente ali roda como root e hoje tem login do GitHub, da Cloudflare e a tela do bot. Em produção, cada
pessoa conversa pela box dela; o root fica para as abas de admin.

## Backend no ar sem os arquivos no disco (1 nov 2026)

- No root da VM a pasta `/root/.hermes` sumiu inteira (com o backend herdado, `.env`, `providers.json`, sessões e a
  credencial xAI do Hermes) e o `meu-bot-backend` continuou "active" rodando de memória. A sondagem lia `server=0` com a
  porta ocupada e o seletor oferecia instalar na porta seguinte: dois backends na mesma conta.
- Agora a sondagem traz `unitpid`/`unitport` (PID principal da unidade desta conta e a porta dele): `backendSumiu` →
  o seletor explica e "Reinstalar backend" vai para a mesma porta (`portaParaInstalar`, `porta-backend-core.ts`); o
  `install.sh` (1.10.0, junto com o #79) para o serviço próprio antes de reclamar de porta ocupada (`liberar_porta_propria`). Sessões e
  `providers.json` não voltam: o que havia nele além do padrão (o `ollama-local` do modo grátis, por exemplo) precisa
  ser preparado de novo.

## Endereço na lista e "chave SSH mudou" no seletor (2 nov 2026)

- Cada máquina da lista mostra, menor e depois do nome, o `HostName` do bloco dela no `~/.ssh/config` deste Mac (IP ou
  nome DNS, como está lá) e o `User` quando o alias não o diz no próprio nome (`agente-root` já diz `root`; `vps` com
  `User diego` vira `vps · meu.box · diego`). Duas máquinas com o mesmo apelido se distinguem pelo endereço, e os
  aliases de uma mesma VM (um por usuário Linux) ficam visivelmente iguais. A busca também acha pelo endereço.
  Regra pura em `enderecoLabel` (`src/renderer/lib/probe-text.ts`); o endereço vem em `PickerInit.enderecos`
  (`sshEnderecos`, `src/main/maquina/sshConfig.ts`), sem SSH, então aparece mesmo com a máquina fora do ar.
- A sondagem distingue "fora do ar" de **chave da máquina mudou** (`HostProbe.hostKeyChanged`, pelo stderr do ssh:
  `Host key verification failed` ou `REMOTE HOST IDENTIFICATION HAS CHANGED`). O seletor explica que ou o sistema foi
  reinstalado ou outra máquina responde nesse endereço, e dá o comando (`ssh-keygen -R <HostName>`) para quem
  confirmou que é esperado. Antes aparecia só `inacessível por SSH: Host key verification failed`, e foi assim que
  a VM `agente` reinstalada em 1 nov passou despercebida por um dia. `HostProbe.hostName` traz o mesmo HostName para
  o texto da caixa de estado (`box@agente-box (187.127.41.175) · Debian 13`).
- O ⇅ "sincronizar ssh" passa a existir também no seletor do **meu-bot-admin**, na linha de "Adicionar", no lugar
  do antigo botão "Atualizar" (a caixa de entrada continua lida sozinha ao abrir e a cada 60 s, e também antes de
  cada sync). Num Mac novo do suporte ele enche o `~/.ssh/config` com as máquinas do projeto do mesmo jeito e, como
  a lista do admin é de pessoas, segue até o fim: toda máquina que o meu-bot mostraria neste Mac (o `~/.ssh/config`
  inteiro, Includes dentro, mais o que o sync acrescentou; `maquinasParaAdotar` em `lib/admin-view.ts` tira `local`,
  `suporte-*` e quem já é pessoa) entra na lista pelo caminho de "Adicionar pessoa" com o nome SSH
  (`adotarMaquinasDoProjeto`, uma a uma, com progresso na nota). Para isso `picker:sync-ssh` saiu da lista de
  canais de cliente para a compartilhada (`ipc-policy.ts`): no admin o canal de cliente vira o stub "só lê", e o
  primeiro clique no ⇅ falhava com "sincronização falhou: o meu-bot-admin só lê" sem tocar em máquina nenhuma. Quem não entra (máquina fora, sem a chave `~/.ssh/meu-bot-admin`) é relatado e o resto
  segue. Os interruptores Intro/Onboarding seguem só no meu-bot da pessoa.

## OpenClaw para todos (3 nov 2026)

- Motivo: o pedido "preparar" ao agente instalava o OpenClaw em `~/.local` de cada conta; no root ia para `/root/.local`
  (pasta 700), e os outros usuários não alcançavam nem o comando. Cada conta ainda baixava o próprio Node 24 (o
  `openclaw@2026.9.9` exige Node ≥ 24.16; o `MOTOR_NODE` do backend é 20).
- Igual ao Hermes de todos: item "OpenClaw para todos (/opt/openclaw)" em Preparar no meu-bot-admin
  (`openclawGlobalSh`, `usuarios-core.ts`): Node `OPENCLAW_NODE` em `/opt/openclaw/node`, pacote em
  `/opt/openclaw/lib/node_modules/openclaw`, atalho `/usr/local/bin/openclaw` (marca `meu-bot-openclaw-global`),
  conferido como `nobody`. Os dados continuam por usuário (`~/.openclaw`: onboard, token, plugin do WhatsApp, sessão).
- A sondagem diz `OPENCLAW=global|root|nenhum`; "só o root tem" conta como falta. O pedido ao agente no tutorial do
  WhatsApp passa a mandar instalar assim (para todos como root; `~/.local` só sem root).

## Medição do OpenClaw e teto de 2 GB por box (5 nov)

- **Motivo:** o dono quer vários clientes por VM sem comprometer a máquina; um agente na VM `meu` (2 vCPU, 8 GB, swap
  8 GB) viu o gateway do OpenClaw em ~800 MB e propôs (1) um gateway no root com um agente por cliente em container
  Docker e (2) gateways mais leves (plugins desligados, heap limitada). Medido antes de decidir, no gateway do root
  (OpenClaw 2026.9.9), com `memory.stat` do cgroup `user-0.slice/user@0.service/app.slice/openclaw-gateway.service`:

| Cenário | plugins ativos | heap (flag) | RSS | anon (cgroup) | observação |
|---|---|---|---|---|---|
| pesado, processo de dias | 43 de 66 | 3972 | 1,24 GB | 1,37 GB (pico 1,88) | o unit zera `NODE_OPTIONS` e passa o flag no ExecStart |
| pesado, 75 s após restart | 43 | 3972 | 1,31 GB | 1,48 GB | |
| leve (`plugins.allow` whatsapp, meu-bot-guarda, anthropic), 75 s | 4 | 768 (drop-in sobrescrevendo o ExecStart) | 1,02 GB | 1,05 GB | WhatsApp conectado, sem erro |
| leve, ~12 min depois | 4 | 768 | 1,29 GB | 1,63 GB | cresce com o uso |
| leve, durante um turno do agente | 4 | 768 | 1,34-1,43 GB | 1,9-2,6 GB | o cgroup inclui os `claude` filhos |

- **O que se aprendeu:** o "leve" poupa ~430 MB na largada, mas o gateway com WhatsApp vai a 1,5 GB em minutos e o
  cgroup da box soma os processos `claude` que o runtime `claude-cli` sobe a cada turno (300-500 MB cada). Com o teto
  de 1,25 GB uma box de OpenClaw batia no MemoryMax e perdia um agente; por isso o teto padrão subiu para 2 GB
  (14 boxes em 32 GB). Ainda em 5 nov, a voz natural: o Kokoro (dora/alex) precisa de ~550 MB de pico (medido no root,
  1,1 s); numa box de 2 GB com o gateway em 1,0 GB e dois claude a síntese entrava em thrashing no teto (3 min sem
  terminar, 1m27 de sys) e o `openclaw capability tts convert` do install-voz.sh caía mudo. Teto padrão: **3 GB**
  (`RECURSOS_PADRAO`, 9 boxes em 32 GB); o install-voz.sh confere a folga no cgroup antes de baixar o Kokoro e diz o que
  pedir ao admin. Boxes com Hermes seguem em ~0,3-0,4 GB próprios.
- **Portão do agente por cliente (reprovado):** `openclaw agents add teste1 … --bind whatsapp:teste1`,
  `agents.entries.teste1.sandbox {mode:"all", scope:"agent", docker:{memory:"512m", cpus:1, pidsLimit:256}}`,
  `tools.agentToAgent.enabled=false`, `tools.sessions.visibility="self"`; `openclaw sandbox explain --agent teste1`
  diz "runtime: sandboxed, backend: docker". Mas um turno por `openclaw agent --agent teste1 -m "id -un; hostname;
  cat /proc/1/cgroup"` respondeu `root`, `meu`, `0::/init.scope`, mesmo depois de reiniciar o gateway, e `openclaw
  sandbox list` ficou vazio: o journal mostra `[agent/cli-backend] cli exec: provider=claude-cli`, ou seja, o agente
  é o Claude CLI rodando **no host como root** com as ferramentas nativas dele; a sandbox Docker do OpenClaw só envolve
  as ferramentas do próprio OpenClaw (valeria com um provedor por API, pago por token). Decisão de 5 nov: continua um
  gateway por usuário Linux (isolamento pelo usuário); o "leve" entra como higiene no Preparar máquina.
- **Fatos úteis:** o schema do `openclaw.json` tem `agents.*.sandbox.docker.{memory, memorySwap, cpus, pidsLimit, image,
  network, readOnlyRoot, user, …}` e `tools.exec.security` (deny | allowlist | full) por agente; `openclaw agent
  --agent <id> -m <texto> --json` roda um turno sem WhatsApp (bom para testar); `openclaw fleet` (células de tenant)
  é experimental. O agente de teste e as pastas dele foram apagados; na VM `meu` ficaram o drop-in
  `openclaw-gateway.service.d/meu-bot-leve.conf` (heap 768) e o `plugins.allow` (o que o passo "OpenClaw leve" vai
  gravar), `tools.agentToAgent` desligado e `tools.sessions.visibility=self`.

## OpenClaw leve (5 nov)

- **O que é:** o passo "OpenClaw leve" do Preparar máquina e, no pareamento, o gateway já nascendo leve: o drop-in
  `~/.config/systemd/user/openclaw-gateway.service.d/meu-bot-leve.conf` sobrescreve o `ExecStart` do unit que o
  `openclaw gateway install` gera trocando o `--max-old-space-size=<metade da RAM>` por 768 (é por ali, não por
  `NODE_OPTIONS`, que o unit zera), e `plugins.allow` fica só com o WhatsApp, a guarda, os nossos `meu-bot-*` e os
  provedores de modelo em uso (`agents.defaults.model`, `agents.entries.*.model`, `models.providers`); o `memory-core`
  é isento pelo próprio OpenClaw. Lista alheia (sem a guarda) não é tocada. Código: `src/main/admin/openclaw-leve-core.ts`
  (`OC_LEVE_ENSURE_SH`, `OPENCLAW_LEVE_ESTADO_SH`, `openclawLeveSh`), passo `openclaw-leve` em `preparar-core.ts`,
  chamada com `RESTART=0` no `openclawPairSh` (o drop-in vale no próximo início; o allow aplica a quente; nunca para o
  QR). O `install-guarda.sh` acrescenta `meu-bot-guarda` a um allow nosso que não a tenha.
- **Efeito:** ~430 MB a menos na largada do gateway (medição acima); ele continua crescendo com o uso. O passo reinicia
  os gateways de pé (o WhatsApp de cada um volta em ~10 s), por isso fica fora do "Criar usuário" e só roda pelo botão
  da aba. Estado `OCLEVE=<gateways> <leves> <contas que faltam>`; auditoria `maquina.openclaw-leve`.
- **Voltar atrás numa conta:** apagar o drop-in, `systemctl --user daemon-reload`, `openclaw config unset plugins.allow`,
  reiniciar o gateway.

## LLMNR desligado no Preparar máquina (5 nov)

- **Motivo:** auditoria da VM `meu`: o `systemd-resolved` do Debian vem com LLMNR (RFC 4795, o "DNS de vizinhança")
  ligado, escutando UDP/TCP 5355 em todas as interfaces, inclusive a pública. Num servidor na nuvem não tem uso e
  responde a qualquer vizinho do segmento (o "LLMNR poisoning" do Responder). O firewall da Hostinger já segura a
  5355 de fora; o que sobra é higiene.
- **Agora:** item "Rede: LLMNR desligado" no Preparar máquina (`LLMNR_ESTADO_SH`/`LLMNR_DESLIGAR_SH` em
  `preparar-core.ts`): estado `LLMNR=on|off|na` (`na` = sem systemd-resolved: Termux, Colima, outros resolvedores →
  "não se aplica"); aplicar grava `/etc/systemd/resolved.conf.d/meu-bot-sem-llmnr.conf` com `LLMNR=no` e reinicia o
  resolvedor (< 1 s sem DNS; gateway e WhatsApp não sentem), conferindo `-LLMNR` e a 5355 fechada. Entra no "Criar
  usuário" (não reinicia nada do meu-bot) e no "Nova VPS". Auditoria `maquina.llmnr`. O mDNS fica como está (já vem
  desligado). Voltar: apagar o arquivo e `systemctl restart systemd-resolved`.

## Máquina de OpenClaw: o Hermes para todos vira opcional (5 nov)

- **Motivo:** na `meu` o dono usa OpenClaw, e o Preparar máquina ainda pedia "Hermes para todos" como obrigatório: o
  "Aplicar o que falta", o "Criar usuário" e o "Nova VPS" baixariam ~1 GB de um agente que ninguém usa.
- **Agora:** com OpenClaw para todos e nenhum Hermes na máquina (`HERMES=nenhum`), o item fica em "falta" mas
  **opcional** (como o Chromium): fora de `faltam`, só pelo clique no item. Hermes só no root continua obrigatório
  (alguém usa). E o preparo de uma conta criada com "WhatsApp: OpenClaw" garante só o transcritor compartilhado
  (`transcritorParaTodos`, o mesmo /opt/transcriber que o OpenClaw usa), não o Hermes.

## Contexto para os agentes: o que é do meu-bot nesta máquina (5 nov)

- **Motivo:** o Claude Code do root na VM `meu`, pedido para auditar a máquina, apontou o usuário `nova` como "sobra
  de uma primeira tentativa" e sugeriu removê-lo. É o pós-instalação do pacote `novnc` (tela do bot), criado no
  mesmo segundo em que o passo "Pacotes" do Preparar terminou. Sem contexto, tudo que o meu-bot deixa (contas
  `box-*`, `/opt/*`, drop-ins, swap, cota, LLMNR) vira suspeita para um agente.
- **Agora:** item "Contexto para os agentes" no Preparar máquina (`src/main/admin/contexto-core.ts`): um bloco com
  marcadores `<!-- meu-bot:maquina v1 inicio/fim -->` (molde da regra do Navegador) no `agent-workspace/CLAUDE.md`
  do root e de cada box (criado se faltar) e no `AGENTS.md` do workspace do OpenClaw onde ele existe. O texto lista o
  que é nosso e onde está, diz que `nova` é do `novnc` e `auditoria` é a central, e fixa a regra: conferir a lista
  antes de apontar suspeita; nunca remover ou "corrigir" sem o admin pedir; mudar é pelo admin, não pelo shell.
  Estado `CONTEXTO=<arquivos> <com o bloco>`; subir `CONTEXTO_VERSAO` quando o texto mudar faz o item voltar a
  "falta" em toda máquina. Entra no "Criar usuário" e no "Nova VPS"; auditoria `maquina.contexto`.

## Memória elástica: o teto de RAM que acompanha o uso, só nas boxes do super admin (21 dez 2026)

- **Motivo:** o teto de RAM de uma box era fixo e mudado à mão. Em 21 dez 2026 foi preciso subir o de uma box três
  vezes no mesmo dia (3 → 4 → 10 GB) para o trabalho dela voltar. Decisão do dono: o teto muda sozinho numa faixa, e
  **só para o super admin**; os outros usuários seguem com teto fixo (mais adiante poderão comprar).
- **Agora:** o medidor de recursos (versão 2; "Preparar máquina" mostra o item como "falta" até atualizar) olha, depois
  de cada medida, as boxes marcadas em `/etc/meu-bot/memoria-elastica.json` (só do root) e sobe, desce ou cede um
  degrau de 1024 MB dentro da faixa da box. As regras e os números estão em `docs/planos/memoria-elastica.md`, fase 3.
  Box sem a marca nunca tem o teto mexido por ele.
- **Entra em simulação:** o modo padrão só registra o que faria (`/var/lib/meu-bot-medidor/elastico.csv`) e guarda o
  teto que a box teria; nada muda na máquina. O super admin confere a linha da box por alguns dias e então clica em
  "Ligar de verdade". Dá para voltar à simulação ou desligar; a box fica com o teto em que está.
- **Na tela, só para o super admin:** na coluna "RAM máx" de cada usuário comum, a caixa "elástica" com a faixa (de …
  a … MB) e a frase do que o teto fez ("subiu para 5120 MB às 14:02 (memória própria em 3900 MB)"). Acima da tabela,
  quando há box marcada, a linha do modo com a troca. Os canais `admin:elastica-marcar` e `admin:elastica-modo` são
  recusados no processo principal para quem não é o super admin (`medidor-admin.ts`).
- **O campo "RAM máx" continua valendo:** numa box elástica ligada, o valor salvo à mão é de onde a regra segue (se
  ficar fora da faixa, volta para dentro dela no minuto seguinte). Para mudar o piso ou o topo, mude a faixa.
- **Com o freio de conversas:** o teto sobe a 70% do aperto e o freio segura a conversa nova a 80%; numa box elástica
  com folga na máquina, o teto cresce antes de alguém esperar. Quando a máquina nega a subida, vale o freio.
- **Quando a máquina inteira aperta:** a box elástica cede um degrau por minuto até o base, mesmo que esteja usando
  mais que isso. Ela fica apertada (o freio segura as conversas novas dela) para as boxes de teto fixo não pagarem
  pelo extra: o que passa do base é sempre sobra da máquina.
- **Conferir à mão, como root:** `python3 /opt/meu-bot-medidor/medidor.py --elastico` (o modo e as boxes marcadas) e
  `tail /var/lib/meu-bot-medidor/elastico.csv` (quando, box, de, para, tipo, modo, motivo).

## Medidor de recursos: o histórico por usuário e o bloco Gargalo (21 dez 2026)

- **Motivo:** a aba Usuários só mostra o instante da leitura. Uma máquina travou com 9 a 10 conversas de um usuário só
  (teto de 3 GB, espera por memória a 99%), e não havia como ver depois o que aconteceu nem dizer, com mais usuários
  chegando, onde ela aperta primeiro. O desenho inteiro (freio de conversas, teto elástico só do super admin) está em
  `docs/planos/memoria-elastica.md`; esta é a fase 1.
- **Agora:** item "Medidor de recursos" no Preparar máquina (`medidor`, entra no "Aplicar o que falta"). É um
  programa do root (`MEDIDOR_PY`, em `src/main/admin/medidor-core.ts`; vai embutido no app) em
  `/opt/meu-bot-medidor`, rodado a cada minuto pelo timer `meu-bot-medidor`. Ele lê o cgroup de cada usuário de login
  (`user-<uid>.slice`: memória própria e com cache, aperto e teto, espera por memória e processador, contadores de teto
  batido, mortes e processador segurado) e conta as respostas do agente em andamento (processos `claude -p`); grava uma
  linha por usuário e uma da máquina em `/var/lib/meu-bot-medidor/AAAA-MM-DD.csv` (UTC, só do root) e apaga os dias
  com mais de 30. Não mata processo nem fala com a rede, e só muda o teto das boxes marcadas como elásticas (seção acima).
- **Na tela, só para o super admin** (canal `admin:medidor`, recusado no processo principal para os outros): o bloco
  "Gargalo" (`gargaloDe`: o pior momento da memória própria de todos os usuários contra o teto deles, e a carga em 95%
  do tempo contra os núcleos; o recurso mais usado é o gargalo, com aviso a 75% e erro a 90%) e, na coluna RAM, 24 barras
  com o maior valor de cada hora. O resumo é calculado na máquina (`medidor.py --resumo 7`); o painel não baixa o CSV.
- **Conferir à mão, como root:** `python3 /opt/meu-bot-medidor/medidor.py --resumo 1` imprime o resumo de um dia;
  `tail -3 /var/lib/meu-bot-medidor/$(date -u +%F).csv` mostra as últimas linhas. Para tirar:
  `systemctl disable --now meu-bot-medidor.timer` e apagar as duas pastas e as duas unidades.
- Mudou o programa: suba `MEDIDOR_VERSAO` (e o `VERSAO` dentro dele); a máquina com versão menor volta a "falta".
  Auditoria `maquina.medidor`. O texto de "Contexto para os agentes" lista o medidor (`CONTEXTO_VERSAO` 4).

## Freio de conversas: sem memória na box, o turno novo espera a vez (21 dez 2026)

- **Motivo:** uma box com teto de 3 GB travou inteira com 9 a 10 conversas ao mesmo tempo (espera por memória a 99%,
  nem o SSH respondia). Cada conversa do agente é um processo de 250 a 440 MB, e nada segurava a seguinte de começar.
- **Agora** (backend 1.18.37, `FilaDeFolga` e `folgaParaConversa` em `backend-colima/saude-maquina.js`): o turno do app
  que chega com a box sem folga entra numa fila. Sem folga = a memória própria (anônima) a 80% do aperto (`MemoryHigh`),
  contando 350 MB para cada conversa que começou no último minuto e ainda não ocupou a memória dela, ou 10% do último
  minuto esperando memória (PSI). A fila é olhada a cada 5 s e solta **uma** conversa por vez, a mais antiga. Depois de
  15 min sem folga o turno termina com o erro `box_sem_folga`. Conversa em andamento nunca é tocada.
- **Na conversa:** o SSE abre na hora, com o aviso `x_meu_bot.fallback` de `tipo: "espera"`; o app mostra "Sua box está
  no limite de memória: esta conversa começa quando outra terminar" e não marca o backend como degradado nem grava o
  aviso na mensagem. App anterior a esta versão mostra a frase no formato antigo de troca de provedor.
- **Nunca segura a única conversa:** com nenhum turno do app em andamento, o que chega passa mesmo com a box cheia. A
  memória pode estar ocupada por outra coisa (navegador, gateway), e não haveria "outra terminar" para esperar. O
  turno conta como em andamento do momento em que passa pelo freio até a resposta fechar.
- **Fica de fora:** o WhatsApp (um turno por vez, e o contato não vê aviso) e a box sem teto ou sem cgroup v2 (não há
  o que proteger). Quantos turnos esperam vai no `/health` (`esperando`).
- **Teste:** `MEU_BOT_BOX_DIR=<pasta>` troca a fatia do cgroup por uma pasta com os mesmos arquivos e
  `MEU_BOT_FREIO_CONFERIR_MS` encurta o passo da fila (`scripts/tests/freio-conversas.test.mjs` sobe o backend assim,
  com um `claude` de mentira que segura uma chamada enquanto existir `$FAKE_DIR/segura-N`).

## Conexões SSH novas: no máximo 4 por endereço de cada vez (19 dez 2026)

O sshd só deixa um punhado de conexões **em autenticação** ao mesmo tempo (`MaxStartups 10:30:100` de fábrica: a
partir da 10ª ele descarta 30% das que chegam). Quem é descartado lê `Connection closed by … port 22` ou `Connection
reset`, a mesma frase de uma máquina fora do ar. Numa máquina com muitas boxes o app passava disso sozinho: na subida
ele abre o master do túnel de cada box e sonda cada linha do seletor (mais de 25 conexões em 3 s no mesmo endereço), e
o admin lê plano, usuários e acessos de várias boxes juntas. O journal da máquina mostra a causa sem dúvida:
`drop connection #12 from … Maxstartups`.

- **A fila** (`src/main/maquina/ssh-vagas-core.ts`, puro e testado; `ssh-vagas.ts` é a instância do app): 4 conexões
  novas por endereço, as outras esperam na ordem de chegada. A chave é o `HostName` do alias no `~/.ssh/config`, não o
  alias: as boxes de uma máquina são aliases diferentes do mesmo sshd.
- **A vaga vale só durante a apresentação**: volta na primeira saída do comando (a sondagem imprime `user=` logo que
  entra), no fim dele, ou sozinha em 10 s quando o comando é calado. Instalação de minutos não segura a fila.
- **Quem passa por ela**: o `runSsh` e o `scpPara` de todo o app (`whatsapp-ssh.ts`), os `ssh`/`scp` da sondagem e das
  instalações (`run`, em `hostProbe.ts`) e a abertura do master do túnel (`startMaster`, em `tunnel.ts`). O que pega
  carona no master não é conexão nova e não entra. No Windows, que não tem master, o comando do túnel também entra.
- **O prazo de cada comando** (`timeoutMs`) conta do começo dele, não da espera na fila.
- **4 e não 10**: a conta é por app, e o meu-bot, o staging e o admin abertos no mesmo computador somam. A fila não é
  compartilhada entre eles.
- **Rede ruim piora tudo**: com perda de pacotes no caminho até a máquina, cada apresentação leva de 5 a 20 s em vez
  de 1 a 2 s, e as conexões se acumulam do lado de lá. Antes de culpar a máquina, compare `ping` até ela e até
  `1.1.1.1`.
