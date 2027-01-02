# Arquitetura do meu-bot (mapa para manutenção)

O app é organizado por **domínio**: cada pasta é dona de um assunto, com as regras puras (`*-core.ts`, testadas com
`node --test`) separadas do IO (SSH, Electron, rede). Ao mexer num assunto, comece pela pasta dele.

Neste mapa, "módulo" é sempre o da página Módulos (o que é, os dois tipos e o catálogo: `docs/guia/modulos.md`).
Arquivo de código é "arquivo".

## Processo principal (`src/main/`)

| Pasta | Do que é dona |
|---|---|
| `main.ts` | Arranque: instância única, menu, seletor, túneis, registro dos IPC (raiz de composição) |
| `app/` | Janelas, menu, settings, variantes do produto, userData, zoom, atalhos, entrada rápida, internet, processos filhos |
| `maquina/` | Máquinas por SSH: túnel, backend (sondagem, instalação, pasta), backend local, seletor, ~/.ssh/config, Tailscale |
| `atualizacao/` | Atualização automática do app (release, download, troca) |
| `conversa/` | Conversas com o meu-bot: histórico, contexto, memória, exportação, ordem das abas, conversas vistas pelo admin |
| `terminal/` | Abas de terminal (PTY remoto via `pty-broker.py`) e controle externo do terminal |
| `navegador/` | Aba Navegador: webviews, permissões, abas por conversa, API do agente, Navegador do agente do WhatsApp; `nav-ganchos.ts` é o dono da escuta das respostas de cada sessão e a reparte entre os inscritos |
| `recursos/` | Recursos do app (`docs/guia/recursos.md`): carrega os que vieram no pacote, ativa os que a pessoa ligou, despacha o `recurso:invoke` |
| `whatsapp/` | WhatsApp do agente: a fachada `whatsapp.ts` monta os scripts por motor e despacha pelo contrato `MotorWhatsapp` (`whatsapp-motor.ts`); adaptadores `whatsapp-openclaw(-core)`, `whatsapp-hermes`, `whatsapp-picoclaw`; pareamento (`whatsapp-pair`), conversas, grupos, marcas, pausa, capacidades, áudio |
| `crm/` | CRM pelo WhatsApp e CRM próprio (pelo túnel), guardar conversa no CRM |
| `google/` | Conta Google por máquina (OAuth), Gmail/Agenda/Planilhas, Contatos do CRM, backup no Drive |
| `licenca/` | Licença da máquina e os portões do Pro e dos add-ons |
| `agente/` | Contas e ferramentas do agente na máquina: login do Claude Code, CLIs, modo grátis (Ollama), objetivo do WhatsApp, status line |
| `auditoria/` | Registro de quem fez o quê em cada máquina |
| `suporte/`, `client/`, `admin/` | Suporte: código de suporte; lado da pessoa; lado do meu-bot-admin |
| `ipc/` | Registro dos canais (shared/client/admin) e a política de variante de cada canal |
| `extensao-gmail/` | Extensões embutidas no Navegador (CRM no Gmail, autenticador) |
| `tema/` | Tema do app: o único lugar que decide o claro ou escuro (`nativeTheme`), a paleta de cada janela e o adicional Tema pelo chat (`docs/guia/app.md`) |

Regras:
- **Dependência de fora para dentro:** `ipc/` e `main.ts` chamam os domínios; um domínio não importa `ipc/`.
- **Regra pura em `*-core.ts`**, sem Electron: é ela que leva teste. O arquivo sem `-core` só faz IO.
- **Um dono por formato:** quem lê/grava um arquivo na máquina é um só arquivo de código (ex.: `whatsapp/whatsapp-marks.ts` para
  `whatsapp-lista.json`); os outros usam as funções dele.
- Caminho de arquivo compilado: `path.join(__dirname, "..", "..", <preload|renderer>, …)` a partir de um domínio.

## Outras partes
- `src/preload/` — pontes de IPC por janela. `src/shared/ipc/` — contrato entre main e telas, só tipos, um arquivo por
  domínio (app, agente, maquina, whatsapp, crm, google, navegador, conversa, suporte, licenca, atualizacao,
  seletor) e `api.ts` com a superfície `window.meuBot` e os eventos do main; `src/shared/ipc.ts` só reexporta.
- `src/renderer/` — telas (ES modules sem bundler). `renderer.ts` é a raiz de composição: elementos e estado da
  janela (abas de conversa, lateral, paleta, modo, zoom) e a ligação das páginas. Cada assunto tem sua pasta:

| Pasta | Do que é dona |
|---|---|
| `app/` | `ctx.ts` (ponte para o renderer), `paginas.ts` (páginas em aba própria e modo dividido), `rede.ts` (barra offline) |
| `depuracao/` | `faixa.ts`: a faixa do modo de depuração no topo (build, batimento do main, túnel, o fluxo do que chega de fora); regra pura em `lib/depuracao-core.ts`; no main, `app/depuracao.ts` (tique, marcas, `registrarAcao` chamado pelos `handle()` dos sockets) e `app/depuracao-core.ts` (resumos por rota); `POST /nota` e `/depuracao` no `term.sock` |
| `agente/` | Entrar no Claude Code, contas do Claude (rodízio) e o passo do fallback, oferta de skill depois de navegar; guias de domínio: `objetivo-guia.ts` (objetivo do WhatsApp, estado e passos), `contas-cli-guia.ts` (Cloudflare, GitHub), `link-publico-guia.ts` |
| `whatsapp/` | `agente-whatsapp.ts` (linha, pareamento, política, voz), `conversas.ts` (lista e marcas), `grupos.ts` (área Grupos e os passos do tutorial), `guarda-guia.ts`, `chat.ts` |
| `tutoriais/` | Só o motor: `tutoriais.ts` (guia ao vivo), `catalogo.ts` (página Tutoriais, os cartões), `passos.ts` (registro body → quem desenha o passo), `fontes.ts` (registro fonte → fatia do `GuideContext`; `montarGuideCtx()` junta), `guia-secoes.ts` (passos e fontes sem domínio: suporte, status line) |
| `crm/` | Passo do CRM no guia (instalação, chave, pipeline, teste) |
| `conta-google/`, `gmail/`, `admin/` | Conta Google, Gmail (`gmail-page.ts` e `gmail-guia.ts`, o tutorial 15), páginas do meu-bot-admin |
| `navegador/`, `terminal/` | Aba Navegador (abas, espaços, favoritos, notificações, zoom; `navegador-guia.ts` = passos do tutorial e `abrirLinkDoChat`; `nav-recursos.ts` = os botões que os recursos põem na barra) e abas de terminal |
| `recursos/` | Recursos do app na janela: `recursos.ts` monta e desmonta os ligados, `recursos-config.ts` pinta Configurações › Recursos, `api.ts` é o contrato da página |
| `conversa/` | Envio e streaming (`envio.ts`), voltar ao chat (`ponte-chat.ts`), ferramentas em uso (`atividade.ts`) |
| `inicio/`, `acervo/`, `licenca/` | Abertura/onboarding/tour, Acervo de skills e objetivo, plano e licença |
| `configuracoes/`, `atualizacao/` | Diálogo de configurações, alertas e fallback (`entrada-rapida-guia.ts` = passos do atalho global); atualização do app |
| `lib/` | Regras puras com teste (`scripts/tests/`; ferramentas de desenvolvedor em `scripts/*.mjs`, como `devtools.mjs`, e hooks do Claude em `scripts/hooks/`): `tutoriais.ts` é só o motor dos tutoriais; o que é regra de domínio tem arquivo próprio (`whatsapp-resposta.ts`, `whatsapp-grupos.ts`, `fallback.ts`, `objetivo.ts`, `crm-modelos.ts`, `contas-claude.ts`…) |

Regras do renderer:
- **Página não importa `renderer.ts` em tempo de execução.** O que ela usa da raiz vem por `ctx.<nome>` (`app/ctx.ts`):
  o `renderer.ts` registra getters no bloco `ctx:inicio…ctx:fim`. Tipos podem vir por `import type`.
- **Nada de `ctx` no carregamento do arquivo**: o `ctx` só vale depois que o `renderer.ts` começa a rodar. Eventos e
  estado inicial de cada página ficam numa função `ligar…()` que o `renderer.ts` chama.
- Uma variável que outro arquivo grava fica com quem grava (ou ganha uma função para mudar); import não se grava.
- **A tela de um passo de tutorial mora em `<domínio>/<x>-guia.ts`**, junto do estado e do `refresh…` que ela lê, e o
  arquivo registra os seus bodies no próprio `ligar<X>Guia()` (`registrarPassos`, de `tutoriais/passos.ts`). Em
  `tutoriais/` fica só o motor; em `renderer.ts`, só a chamada `ligar<X>Guia()`.
- `backend-colima/` — o backend que roda em cada máquina (Node puro): `server.js` (rotas), `crm-*`
  (modelo puro + API) e o plugin `crm/`. O Financeiro não mora mais aqui: é o módulo Finanças, no repositório
  `meu-bot-finance` (issue #312). O Grok (xAI) também é um módulo: add-on `meu-bot-grok`, repositório privado
  `diegofornalha/meu-bot-grok`. Os Vídeos também: add-on `meu-bot-video`, repositório privado `diegofornalha/meu-bot-video`,
  que é o produto que o app derivado meu-bot-video-staging abre. E o Claude Code Compartilhado (CCC): add-on pago
  `meu-bot-compartilhado`, repositório `diegofornalha/meu-bot-compartilhado` (módulo `claude-code`), o produto do app
  meu-bot-compartilhado-staging. Como um módulo traz um motor de IA (`provedores.json`, `modulos.js › provedores`):
  `docs/guia/modulos.md` › "Motor de IA trazido por módulo".
- `scripts/tests/` — um teste por arquivo de regra pura (`*-core.ts`), importando de `dist/`.
- `docs/guia/` — o diário técnico por assunto (índice em `docs/GUIA.md`). Mudança nova: uma seção datada no fim do guia
  do assunto dela; `docs/guia/historia.md` é o começo (REA do Grok Bot, 13–14 out) e não recebe coisa nova.

## Como criar um MVP (produto novo derivado do meu-bot)
> **Desde 17/11 (issue #312):** add-on novo chega como **módulos em repositório próprio** (página Módulos; add-on com
> `modulos: true` em `ADDONS`), não como app nem como código neste repositório. O Finanças foi o primeiro a sair
> (21/11). O molde de hoje é o `meu-bot-modulos/meu-bot-modulos-modelo` (`modulos.json`, `instalar.sh`, `desinstalar.sh`,
> `testar.sh`, o serviço na máquina e a página que o app abre num `<webview>`).

**A ordem inteira, com as perguntas a fazer antes, está na skill `novo-modulo`** (`.claude/skills/novo-modulo/SKILL.md`):
peça "cria um módulo" e ela conduz. São três caminhos, e o padrão é o mais leve que resolve (decisão do dono, 29 dez
2026; `docs/guia/modulos.md` › "Qual caminho para criar um"):

- **Módulo simples (o padrão):** o repositório de um módulo só, importado pelo link ou pela pasta em Módulos › Meus
  módulos. Não tem add-on nem app. Só pede PR aqui quando põe algo no turno do agente (o produto dele entra numa lista
  de `backend-colima/licenca.js`).
- **Módulo do app:** quando precisa mexer na janela (a cobrinha, o Inspector, os adicionais). O código faz parte do
  app, com um cartão na página Módulos. Nos que se instalam (a cobrinha, o Acesso pela web, o Tema pelo chat, as
  Sugestões, a Fila de mensagens, os Anexos na conversa), o cartão começa em "Instalar": o que se instala é um módulo de repositório pequeno,
  que aparece em Meus módulos. O Inspector não tem cartão e entra só pelo link (docs/guia/modulos.md › "Instalar antes
  do recurso"). O adicional novo nasce com o repositório dele, que leva também o código da janela: esse código entra
  no empacotamento como recurso; a Fila e os Anexos já são assim (docs/guia/modulos.md › "Os adicionais ganham
  repositório próprio").
- **Produto com app próprio:** só quando o dono disser que é um produto, como o Vídeos. É o roteiro abaixo.

Abaixo, o resumo do terceiro caminho. Nome do exemplo: `meu-bot-fit`.

1. **Registrar a ideia no meu-bot-admin** (janela Produtos: "◆ Produtos ↗" no seletor): pitch, público, módulos. O
   checklist dessa página é este mesmo roteiro (`src/main/admin/produtos-core.ts` › `checklist`).
2. **Add-on no catálogo**: `ADDONS` em `variant-core.ts` (nome, rótulo, descrição, `modulos: true`) e a cópia `ADDONS`
   em `backend-colima/licenca.js`. Rótulo, candidatos no admin e nomes reservados saem do catálogo sozinhos. No site
   (conta-api): as páginas de download em `APPS_DO_SITE` (`release-github.ts`) e `TEXTOS_DOS_APPS` (`apps-pagina.ts`);
   se for à venda, o texto em `FICHAS` (`marketplace-core.ts`) e o preço em `ABACATEPAY_ADDONS` (`wrangler.toml`, por
   ambiente).
3. **Repositório do módulo**, criado do modelo `meu-bot-modulos/meu-bot-modulos-modelo`: o `produto` do `modulos.json` é
   o nome do add-on; o serviço confere a licença perguntando ao backend da máquina (`GET /v1/meu-bot/license`) ou não
   confere (`EXIGE_LICENCA`); os dados ficam em `~/.local/share/<produto>/` e o `desinstalar.sh` nunca os apaga.
4. **Conferir**: `npm test` aqui (o `produtos-alinhados.test.mjs` diz o que faltou no catálogo) e os testes do
   repositório do módulo.
5. **Liberar**: no meu-bot-admin, Suporte › Conta e licença › `＋ <rótulo>` na máquina da pessoa; a página Módulos
   aparece no app dela.

6. **App próprio** (só para o que o dono disser que é um produto): um **app derivado**, em repositório próprio criado do modelo `diegofornalha/meu-bot-derivado-modelo`
   (só a ficha e os ícones; `docs/guia/derivados.md`). Com `"windows": true` sai também para Windows, e com o bloco
   `estavel` tem a versão estável ao lado da de teste.

Linha em `PRODUTOS` e id em `AppVariant` **não** são o caminho de um produto novo: só se justificam quando o app muda
o próprio core. O último a ter linha própria foi o `meu-bot-inspector-staging`, que saiu em 29 dez 2026: o Inspector
virou módulo do app.

## Como adicionar um tutorial

Um tutorial toca três arquivos (quatro com o teste). Molde: `whatsapp/guarda-guia.ts` + a entrada `guarda-whatsapp` em
`lib/tutoriais.ts`.

1. **`src/renderer/lib/tutoriais.ts`** (puro): a entrada em `TUTORIAIS` (número = o próximo da trilha; os `oculto`
   ficam no fim da numeração), os bodies novos no union de `GuideStep.body`, o campo novo em `GuideContext` e em
   `emptyContext()`, e a fonte nova em `GuideSource`, `GUIDE_SOURCES` e `noneKnown`. Cada passo diz como se conclui
   pelo estado real (`done`), e `lembrar: true` quando o fato não se desfaz.
2. **`src/renderer/<domínio>/<x>-guia.ts`**: o estado lido da máquina, o `refresh<X>…()` que o preenche (termina em
   `ctx.paintGuide()`), um renderizador por body e `ligar<X>Guia()`, que chama `registrarPassos({...})`
   (`tutoriais/passos.ts`) e `registrarFonte("<fonte>", () => ({ known, dados }))` (`tutoriais/fontes.ts`); a fonte
   entra também em `CAMPOS_POR_FONTE`. Estado que outro arquivo grava ganha função (`set<X>…`).
3. **`src/renderer/renderer.ts`**: uma linha `ligar<X>Guia();` junto das outras; se o guia precisa ler a máquina ao
   abrir, o `refresh` entra em `openGuide` (`tutoriais/tutoriais.ts`).
4. **Testes**: os passos e a conclusão em `scripts/tests/tutoriais.test.mjs` (o teste "trilha numerada" trava a ordem
   e `fontes.test.mjs` confere o mapa de campos); seção datada no guia do assunto em `docs/guia/`.

O `renderer.ts` acusa no console, ao abrir a janela, body sem renderizador ("passos de tutorial sem tela") e fonte sem
registro ("fontes do guia sem registro").

## Próximas fases da organização
1. ~~Processo principal por domínio~~ (26/10).
2. ~~Telas por domínio~~ (26/10): `renderer.ts` de 7,5 mil para 2 mil linhas. Falta: o núcleo da janela que ficou
   nele (abas de conversa, lateral, paleta) e trazer para as páginas o estado que ainda mora no renderer (`ctx` com setter).
3. ~~Contrato por domínio~~ (27/10): `src/shared/ipc/`. Falta dividir por domínio os métodos de `api.ts`
   (`MeuBotClientApi` como `extends` das interfaces de cada domínio).
4. ~~Guia por assunto~~ (27/10): `docs/guia/<assunto>.md`, com `docs/GUIA.md` como índice.
