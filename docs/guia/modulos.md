# Módulos: o que são, o catálogo e o contrato

> Parte do diário técnico do meu-bot. Índice: [../GUIA.md](../GUIA.md).

## O que é um módulo

**Módulo é o que a pessoa liga e desliga na página Módulos.** O que foge do básico do meu-bot entra assim, e não como
tela fixa do app ([../PRODUTO.md](../PRODUTO.md) › "Customizar é pelos módulos"). São dois tipos, e o que os separa é
onde o código mora (decisão do dono, 29 dez 2026):

- **Módulo de repositório.** Um repositório git próprio, com o `modulos.json` na raiz e a pasta do módulo com os
  scripts `instalar.sh` e `desinstalar.sh` (e o `testar.sh`, do botão Testar conexão, que é opcional). O app baixa o
  repositório com git e roda os scripts **na máquina do agente**; é lá que o módulo liga o que faz: um MCP, regras do turno, um motor de IA, um serviço com página
  própria. Não há código dele neste repositório, então criar, mudar ou publicar um módulo assim não é PR aqui. É o que
  a pessoa lê no app, em Módulos › Como criar um módulo: "Um módulo é um repositório do GitHub com uma ficha e os
  scripts que ligam e desligam o que ele faz na máquina. Ele entra no meu-bot pelo link, sem passar por ninguém."
  (`GUIA_DE_CRIAR.resumo`, `src/renderer/modulos/modulos-vitrine-core.ts`).
- **Módulo do app.** O código faz parte do app e a página Módulos mostra só o cartão dele: o jogo da cobrinha e os
  cartões do bloco "Adicionais" (Anexos, Fila, Esforço, Mais contas, Status line, Controle externo e Acesso pela
  web). O Inspector também é módulo do app, sem cartão: entra pelo link. O código mora neste repositório ou, no
  adicional que já ganhou o repositório dele (a Fila, os Anexos), lá, de onde entra no empacotamento como
  [recurso](recursos.md); o repositório da Status line e o do Esforço do Claude levam o módulo e o cartão, e o desenho
  da linha e o do medidor ficaram aqui. É
  o caminho do que precisa mexer na janela do app, que um módulo de repositório não
  alcança: a página dele roda num `<webview>` isolado e só fala com o app pelas ações da seção "Contrato do
  `modulos.json`".

Os dois tipos se somam no **módulo do app que se instala** (decisão do dono, 29 dez 2026: "ao invés de ligar deveria
ser instalar", "eles devem aparecer em Meus módulos para atualizar ou remover"). O que a pessoa instala é um módulo de
repositório pequeno, sem página nem serviço, que diz em que máquina o recurso vale. O cartão começa em **Instalar** (a
prévia de "Meus módulos"); instalado, o módulo aparece em "Meus módulos", com Atualizar e Remover, e só então o cartão
mostra o botão do recurso. Quando o que se instala é um adicional, ele é um **adicional com repositório**, o padrão do
Tema pelo chat (o dono, no mesmo dia: "todos os outros devem seguir esse padrão"): o repositório dele fica em
`meu-bot-modulos` e, além do módulo, pode levar o código da janela. São nove:

- O **Tema pelo chat** é código do app (o tema personalizado, em Configurações › Aparência) mais um módulo de
  repositório (`meu-bot-tema`), que só grava na máquina as regras de como o agente propõe um tema.
- As **Sugestões** são código do app (o cartão de pergunta, em cima da caixa de escrever) e do backend (a CLI do
  Claude em duas vias) mais um módulo de repositório (`meu-bot-sugestoes`), que só liga o recurso naquela máquina.
- A **Fila de mensagens** é código da janela mais um módulo de repositório (`meu-bot-fila`), que não grava nada na
  máquina: ligado nela, ele liga a fila nas conversas dela. É o primeiro em que o código da janela também saiu deste
  repositório: mora no mesmo repositório do módulo e entra no app no empacotamento, por um commit aprovado, como
  [recurso](recursos.md#recurso-que-é-um-adicional-29-dez-2026). Os outros adicionais seguem um por PR.
- Os **Anexos na conversa** são o segundo assim (`meu-bot-anexos`): o módulo também não grava nada na máquina e,
  ligado nela, põe o clipe nas conversas dela. No repositório ficam a lista de arquivos de cada conversa e as
  etiquetas acima da caixa; o clipe, o arrastar, a cópia do arquivo até a máquina do agente e o portão do envio são
  de todos e ficaram aqui.
- A **Status line** é a terceira com repositório (`meu-bot-statusline`) e a primeira sem código de janela para
  levar: o módulo não grava nada na máquina e, ligado nela, mostra a linha de uso embaixo das conversas dela. No
  repositório ficam o módulo e o cartão; o desenho da linha, que divide o lugar com o Zoom e a lista dos MCPs, e a
  coleta na máquina são de todos e ficaram aqui
  ([recursos.md](recursos.md#adicional-sem-código-de-janela-a-status-line-30-dez-2026)). É também a primeira que o
  Pro inclui e que a licença da máquina libera.
- O **Esforço do Claude** é o quarto (`meu-bot-esforco`), também sem código de janela: o módulo não grava nada na
  máquina e, ligado nela, põe o medidor ao lado do modelo e faz valer o nível escolhido nas conversas dela. No
  repositório ficam o módulo e o cartão; o medidor, a escolha guardada e o nível de cada turno são do app. Sem o
  módulo ligado, a máquina responde no esforço Baixo, como para quem não tem o adicional
  ([recursos.md](recursos.md#o-segundo-assim-o-esforço-do-claude-e-a-pergunta-de-cada-turno)).
- O **Jogo da cobrinha**, o **Inspector** e o **Acesso pela web** (a lista `MODULOS_DO_APP`,
  `src/shared/modulos-do-app.ts`): o módulo de repositório de cada um não grava nada para o agente. O app anota em que
  máquina ele está ligado (`settings.modulosDoAppHosts`), a cada leitura dos módulos e a cada ligar, desligar ou
  remover, e o recurso vale na janela dessa máquina. O cartão da cobrinha fica em "Módulos gratuitos"; o do Acesso
  pela web, em "Adicionais", e só com o módulo ligado ele mostra "Permitir acesso pela web" (o par é "Bloquear acesso
  pela web"; "Desligar", ali como em todo cartão, é o módulo); o Inspector não tem
  cartão: a pessoa cola o link do repositório dele em "Meus módulos", e a página só aparece para quem tem o Controle
  externo (MCP).

O cartão do Tema, o das Sugestões, o da Fila, o dos Anexos, o da Status line e o do Esforço do Claude ficam no bloco
"Adicionais" e instalam o módulo de cada um.

Um módulo de repositório chega à máquina por um de dois caminhos:

1. **Pelo link ou pela pasta**, em Módulos › Meus módulos: o repositório de **um** módulo só, de qualquer dono. Importar
   é grátis e não registra nada aqui (seção "Importar um módulo pelo link ou pela pasta").
2. **Por um produto de módulos**: o repositório `meu-bot-<nome>` com um ou mais módulos, que aparece na página Módulos
   de quem tem o add-on de mesmo nome na licença da máquina (`ADDONS` com `modulos: true`; seção "Produto de módulos").

## Vocabulário

**Add-on, adicional, Pro e grátis dizem quem libera, nunca o que a coisa é.** Um módulo do app pode ser um adicional
pago (a Status line) ou grátis (a cobrinha); um módulo de repositório pode vir de um add-on (Finanças), com o Pro (a Agenda)
ou valer em qualquer plano (o Claude Code).

| Termo | O que é | Como se reconhece |
|---|---|---|
| **Módulo de repositório** | Repositório próprio, que roda na máquina do agente e não muda este repositório | `modulos.json` na raiz e a pasta com `instalar.sh` e `desinstalar.sh` (o `testar.sh` é opcional) |
| **Módulo do app** | Código do app; a página Módulos mostra só o cartão dele (o Inspector não tem cartão: entra pelo link). O que se instala começa em "Instalar" e aparece em "Meus módulos" | A cobrinha, o Inspector e o bloco "Adicionais"; os que se instalam com o código aqui estão em `MODULOS_DO_APP` (`src/shared/modulos-do-app.ts`) |
| **Adicional com repositório** | O adicional no padrão do Tema: o cartão instala na máquina o módulo do repositório dele, e o módulo aparece em "Meus módulos". O código da janela é do app: mora aqui ou, como recurso, no mesmo repositório do módulo | O Tema pelo chat, as Sugestões, o Acesso pela web e os de `ADICIONAIS_DO_APP` (`src/shared/adicionais.ts`) |
| **Produto de módulos** | O repositório `meu-bot-<nome>` com os módulos de um add-on | `ADDONS` com `modulos: true` |
| **Add-on** | Um nome `meu-bot-<nome>` na licença: a chave, não a coisa. No changelog e nos textos para quem usa, "complemento" | `ADDONS` (`src/main/app/variant-core.ts`), com a cópia dos nomes em `backend-colima/licenca.js` |
| **Adicional** | O add-on que a pessoa assina à parte, por cima do plano | O bloco "Adicionais" da página Módulos e as páginas de adicional |
| **Página de adicional** | Página nativa do app que só aparece com o Pro ou o adicional dela. Não é módulo: na página Módulos ela não se liga nem desliga, só a linha dela na lateral | `PAGINAS_DE_ADICIONAL` (`src/shared/paginas-de-adicional.ts`) |
| **Pro** | O plano pago. Libera as páginas de adicional, parte dos adicionais e os módulos de `MODULOS_DO_PRO` | `proOk` (`backend-colima/licenca.js`) |
| **Grátis** | Vale em qualquer plano: os módulos de `MODULOS_LIVRES` e a cobrinha | `moduloOk` (`backend-colima/licenca.js`) |

O que parece módulo e é outro mecanismo, cada um com o guia dele:

- **Recurso** (`recurso.json`): função opcional que mora num repositório próprio e entra no empacotamento do app
  ([recursos.md](recursos.md)). É o mecanismo, não o que a pessoa vê: o recurso comum liga em Configurações › Recursos
  e não é módulo; o que é um adicional (a Fila de mensagens) é o código da janela desse adicional, e quem o liga é o
  módulo do mesmo repositório, instalado pelo cartão dele na página Módulos.
- **App derivado** (`produto.json`): outro app feito do mesmo código, com a ficha e os ícones num repositório próprio
  ([derivados.md](derivados.md)). App novo só quando o dono disser que é um produto: o mapa dos apps está em
  [../PRODUTO.md](../PRODUTO.md) › "Os apps que existem".
- **Skill** (`SKILL.md`): o que o agente sabe fazer; aparece no Acervo, não na página Módulos.
- **Ferramenta**: a conexão do agente com um app (Gmail, Notion…) por um conector já integrado, vendida uma a uma no
  Marketplace (`conta-api/src/ferramentas-catalogo.ts`, [../planos/ferramentas.md](../planos/ferramentas.md)).
- **Extensão** e **plugin**: peças internas, que ninguém liga na página Módulos. "Extensão" é a do Chrome no
  Navegador, a embutida no app (`extensao-crm`) ou a página própria de um derivado ([recursos.md](recursos.md) separa
  os três sentidos); "plugin" é o que o backend instala no motor do WhatsApp (o `meu-bot-crm` no OpenClaw, o
  `meu-bot-pausa` no Hermes).

A palavra aparece no repositório com outros alcances, e é o contexto que diz qual:

- **No Marketplace** (o console da conta), a prateleira "Módulos" é a do que se vende avulso para ligar no app
  (direção do dono, 19 dez 2026: o meu-bot fica enxuto e vende módulos avulsos). Entram nela os módulos do app que
  são adicionais e também as páginas de adicional e o CRM (`IDS_DE_MODULO`,
  `conta-api/public/console/vitrine-core.js`). É o nome de venda; aqui, o que decide se algo é módulo é a página
  Módulos do app.
- **"Módulo Pro"**, nos comentários do backend da máquina (`backend-colima/`) e nos diários dos outros guias, quer
  dizer página ou função que o Pro libera (o Navegador, o CRM), não um módulo. No código do app, nos scripts e no
  Worker o termo saiu em 29 dez 2026, e o teste `vocabulario-modulos` não o deixa voltar: lá se escreve o que a coisa
  é e quem libera ("página de adicional: Pro ou o adicional dela", "o que é do Pro").
- **"Produto completo, com regras e fluxo próprios"** é a definição dos planos de antes dos dois tipos
  (`docs/planos/ferramentas.md`, `docs/planos/marketplace-skills.md`): serve ao módulo de repositório de um produto, e
  não cobre a cobrinha nem os Anexos.
- **O sentido técnico de sempre** (arquivo de código, módulo ES, módulos do Node, módulo nativo) aparece no código e
  nos diários dos outros guias. Neste guia e no `docs/ARQUITETURA.md`, "módulo" é só o da página Módulos, e arquivo de
  código é "arquivo".

## Catálogo

O que existe hoje e quem libera cada coisa. O teste `scripts/tests/vocabulario-modulos.test.mjs` reprova o nome que
entrar numa lista do código sem ganhar a linha dele aqui.

### Módulos de repositório

| Produto | O que a pessoa vê | Quem libera | Onde aparece |
|---|---|---|---|
| `meu-bot-claude` | Claude Code | Livre, em qualquer plano (`MODULOS_LIVRES`) | Bloco "Módulos gratuitos" do meu-bot |
| `meu-bot-codex` | Codex | Livre, em qualquer plano (`MODULOS_LIVRES`) | Bloco "Módulos gratuitos" do meu-bot |
| `meu-bot-muse` | Muse Code | Livre, em qualquer plano (`MODULOS_LIVRES`) | Bloco "Módulos gratuitos" do meu-bot |
| `meu-bot-mcp` | MCP: os servidores que a pessoa cadastra para o agente | O Pro (`MODULOS_DO_PRO`): instalar é livre, mas sem o Pro em vigor nada dele chega ao agente | "Meus módulos", importado pelo link |
| `meu-bot-agenda` | Agenda: o agente trabalha na hora marcada | O Pro (`MODULOS_DO_PRO`) | "Meus módulos", importado pelo link |
| `meu-bot-conexoes` | Conexões: um catálogo de serviços por MCP, com login pelo navegador | O Pro (`MODULOS_DO_PRO`) | "Meus módulos", importado pelo link; a lista dos MCPs, na linha de uso, o sugere |
| `meu-bot-tema` | Tema pelo chat (módulo `tema`): o agente propõe as cores, o contraste e a fonte do app | O adicional, pela licença da conta ou da máquina; nem o Pro nem o teste grátis o incluem. O `produto` do repositório é o próprio add-on, e é por ele que as regras do módulo chegam ao agente | O cartão no bloco "Adicionais", que instala o módulo do repositório dele (`REPO_TEMA`, `src/shared/tema.ts`); instalado, também em "Meus módulos" |
| `meu-bot-sugestoes` | Sugestões (módulo `sugestoes`): quando falta uma decisão da pessoa, o agente pergunta com opções para clicar | O adicional, pela licença da conta ou da máquina; nem o Pro nem o teste grátis o incluem. Quem confere o direito é o app, a cada mensagem (`X-Meu-Bot-Perguntas`): o módulo só liga o recurso na máquina | O cartão no bloco "Adicionais", que instala o módulo do repositório dele (`REPO_SUGESTOES`, `src/shared/perguntas.ts`); instalado, também em "Meus módulos" |
| `meu-bot-fila` | Fila de mensagens (módulo `fila`): o que se manda durante a resposta espera acima da caixa de escrever | O adicional, pela licença da conta; o Pro não o inclui, e o teste grátis inclui (`ADICIONAIS_DO_APP`). Quem confere o direito é o app: o módulo não grava nada, só liga a fila nas conversas daquela máquina | O cartão no bloco "Adicionais", que instala o módulo do repositório dele ([meu-bot-fila](https://github.com/meu-bot-modulos/meu-bot-fila)); instalado, também em "Meus módulos". O código da janela mora no mesmo repositório e entra como recurso |
| `meu-bot-acesso-web` | Acesso pela web (módulo `acesso-web`): o módulo só diz em que máquina o adicional foi instalado; quem abre o acesso é o app | O adicional, pela licença da conta; o Pro não o inclui. O `produto` do repositório é o próprio add-on, e o módulo não põe nada no turno do agente | O cartão no bloco "Adicionais", que instala o módulo do repositório dele (`REPO_ACESSO_WEB`, `src/shared/modulos-do-app.ts`); instalado, também em "Meus módulos" |
| `meu-bot-controle-externo` | Controle externo (MCP) (módulo `controle-externo`): o módulo só diz em que máquina o adicional foi instalado; o servidor é do app, e quem liga o controle é a seção de Configurações | O adicional ou o Pro, pela licença da conta. O módulo não põe nada no turno do agente | O cartão no bloco "Adicionais", que instala o módulo do repositório dele (`REPO_CONTROLE_EXTERNO`, `src/shared/modulos-do-app.ts`); instalado, também em "Meus módulos". O app de administração não pede o módulo (`pedeModuloDoControle`) |
| `meu-bot-contas-claude` | Mais contas do Claude (módulo `contas-claude`): o módulo só diz que o adicional foi instalado nesta máquina; as contas, a ordem e a troca são do app e do backend | O adicional ou o Pro, pela licença da conta ou da máquina. O módulo não põe nada no turno do agente | O cartão no bloco "Adicionais", que instala o módulo do repositório dele (`REPO_CONTAS_CLAUDE`, `src/shared/modulos-do-app.ts`); instalado, também em "Meus módulos". Vale por máquina: sem ele ligado, as contas a mais dali ficam pausadas. O Compartilhado, o app de administração e a máquina do root não pedem o módulo (`pedeModuloDasContas`, `pausaPeloModulo`) |
| o repositório `meu-bot-modulos/meu-bot-cobrinha` | Jogo da cobrinha (módulo `cobrinha`): a cobrinha na tela sem abas da máquina em que ele está ligado | Grátis. O módulo não põe nada no turno do agente, e por isso o produto dele não entra em lista nenhuma da máquina | O cartão em "Módulos gratuitos", que instala o módulo (`REPO_COBRINHA`, `src/shared/modulos-do-app.ts`); instalado, também em "Meus módulos" |
| o repositório `meu-bot-modulos/meu-bot-inspector` | Inspector (módulo `inspector`): a linha Inspector em Páginas | Importar é livre, mas a página só existe para quem tem o Controle externo (MCP) | Só "Meus módulos": não tem cartão, entra pelo link (`REPO_INSPECTOR`, `src/shared/modulos-do-app.ts`) |
| `meu-bot-finance` | Finanças | O add-on, na licença da máquina | O cartão do produto |
| `meu-bot-grok` | Grok (xAI): um motor de IA a mais | O add-on, na licença da máquina | O cartão do produto |
| `meu-bot-diego` | Módulos do Diego | O cartão aparece com o add-on na licença; ligar não pede licença (`semLicenca`, `MODULOS_SEM_LICENCA`): a trava é o acesso git ao repositório privado | O cartão do produto ([meu-bot-diego.md](meu-bot-diego.md)) |
| `meu-bot-video` | Vídeos | O add-on | O app Vídeos, que abre direto na página dele; nos outros apps, o cartão do produto |
| `meu-bot-compartilhado` | Claude Code Compartilhado (módulo `claude-code`) | O add-on, assinado dentro do app | O app Claude Code Compartilhado; nos outros apps, o cartão do produto |
| qualquer outro `meu-bot-<nome>` | O módulo que a pessoa importar | Importar é grátis; o que ele põe no turno do agente depende da licença (seção "Qual caminho para criar um") | "Meus módulos" |

### Módulos do app

| Módulo | Add-on | Quem libera | Onde aparece |
|---|---|---|---|
| Jogo da cobrinha | nenhum | Grátis | "Módulos gratuitos", em todo app com tela sem abas: o cartão instala o módulo de repositório dele |
| Inspector | nenhum | Quem tem o Controle externo (MCP) | Sem cartão (saiu de "Adicionais" em 29 dez 2026): entra pelo link do repositório dele, em "Meus módulos"; ligado, a linha Inspector aparece em Páginas |
| Anexos na conversa | `meu-bot-anexos` | O adicional, pela licença da conta; o Pro não o inclui | "Adicionais": o cartão instala o módulo de repositório dele e, com ele ligado, o clipe aparece nas conversas daquela máquina |
| Esforço do Claude | `meu-bot-esforco` | O adicional, pela licença da conta ou da máquina da janela (`ADICIONAIS_DO_APP`); nem o Pro nem o teste grátis o incluem | "Adicionais", só para quem o tem ou com ele à venda: o cartão instala o módulo de repositório dele ([meu-bot-esforco](https://github.com/meu-bot-modulos/meu-bot-esforco)) e, com ele ligado, o medidor aparece nas conversas daquela máquina. Sem o módulo ligado, ela responde no esforço Baixo. O desenho do medidor é do app |
| Mais contas do Claude | `meu-bot-contas-claude` | O adicional ou o Pro | "Adicionais": o cartão instala o módulo de repositório dele nesta máquina; desligá-lo pausa as contas a mais dela, e a da pessoa continua respondendo |
| Status line | `meu-bot-statusline` | O adicional ou o Pro, pela licença da conta ou da máquina da janela (`ADICIONAIS_DO_APP`) | "Adicionais": o cartão instala o módulo de repositório dela ([meu-bot-statusline](https://github.com/meu-bot-modulos/meu-bot-statusline)) e, com ele ligado, a linha de uso aparece nas conversas daquela máquina. O desenho da linha é do app |
| Controle externo (MCP) | `meu-bot-controle-externo` | O adicional ou o Pro | "Adicionais": o cartão instala o módulo de repositório dele; com o módulo ligado em alguma máquina do app dá para ligar o controle em Configurações, e desligá-lo na última desliga o controle |
| Acesso pela web | `meu-bot-acesso-web` | O adicional; o Pro não o inclui | "Adicionais": o cartão instala o módulo de repositório dele e, com ele ligado, mostra "Permitir acesso pela web" |

O teste grátis do Pro conta como Pro e, enquanto dura, libera também os Anexos e a Fila (`testeOk`,
`src/main/licenca/licenca.ts`).

### O que tem add-on e não é módulo

| Nome | Add-on | O que é | Quem libera | Onde aparece |
|---|---|---|---|---|
| Navegador | `meu-bot-navegador` | Página de adicional (`navegador`) | O adicional ou o Pro | A linha na lateral; na página Módulos, só a caixa de "Páginas na lateral" |
| Conta Google e E-mail | `meu-bot-google` | Páginas de adicional (`conta-google` e `gmail`) | O adicional ou o Pro | Idem |
| Computador | `meu-bot-computador` | Página de adicional (`computador`) | O adicional ou o Pro | Idem |
| Acervo | `meu-bot-acervo` | Página de adicional (`acervo`) | O adicional ou o Pro | Idem |
| CRM | `meu-bot-crm-avulso` | O CRM próprio da máquina. O cartão dele não liga nem desliga: instala, abre e configura (`modulos-crm.ts`) | O adicional ou o Pro | O cartão em "Já incluído", numa máquina por SSH |
| Modelo mais avançado | `meu-bot-modelo-avancado` | Adicional do Claude Code Compartilhado: quem aplica é a máquina compartilhada | O adicional, que só se contrata com o `meu-bot-compartilhado` na conta (`ADICIONAIS`) | O botão de modelo do Compartilhado |

Dois nomes aparecem em licenças e não são add-on: `meu-bot-admin` e `meu-bot-crm` (`NAO_ADDON`).

No Marketplace as prateleiras são outras (`categoriaDoItem`, `conta-api/public/console/vitrine-core.js`): em **Módulos**
ficam os adicionais avulsos de `IDS_DE_MODULO` (os módulos do app do bloco "Adicionais", o Tema pelo chat, as Sugestões, a Fila de mensagens,
os add-ons das páginas de adicional e o CRM); em **Apps**, os produtos com assinatura própria (Finanças, Vídeos, Claude
Code Compartilhado); em **Adicionais**, só o que soma a um app que a pessoa já tem (o Modelo mais avançado).

## Onde mora cada lista

Cada lista decide uma coisa só. Lista nova cujo nome começa por `ADDONS`, `ADICIONA`, `MODULOS_`, `NAO_ADDON`,
`PAGINAS_DE_ADICIONAL` ou `PAGINAS_DO_ADDON` precisa de uma linha aqui, com o arquivo onde ela é declarada: o teste
`vocabulario-modulos` reprova sem a linha, e também quando a lista muda de arquivo e a linha fica para trás. Ele lê
`src/`, `backend-colima/`, `conta-api/src/` e os `*-core.js` de `conta-api/public/`.

| Lista | Arquivo | O que decide |
|---|---|---|
| `ADDONS` | `src/main/app/variant-core.ts`; os nomes têm cópia em `backend-colima/licenca.js` (o teste `produtos-alinhados` confere) | Os add-ons que existem: nome, rótulo, descrição, se chega como produto de módulos (`modulos`) e se dispensa a licença (`semLicenca`). Licença, admin e nomes reservados saem daqui |
| `NAO_ADDON` | `src/main/app/variant-core.ts`, com cópia em `backend-colima/licenca.js` | Nomes que aparecem em licenças e não são add-on |
| `ADDONS_DO_PERSONALIZADO` | `src/main/app/variant-core.ts`, com cópia em `backend-colima/licenca.js` | Os add-ons que o plano "personalizado" dava (removido em 22 out): quem o tinha vira Pro com eles |
| `APPS_APOSENTADOS` | `src/main/app/variant-core.ts` | Nomes de app que saíram da tabela mas já foram instalados: não voltam para um app novo |
| `PLANOS_ADDON` | `src/renderer/lib/conta-resumo.ts` | Os add-ons que valem como plano à parte no menu da conta, com a sigla que ele mostra (hoje, o Claude Code Compartilhado: "CCC") |
| `MODULOS_SEM_LICENCA` | `backend-colima/licenca.js` | Produtos de módulos que a máquina aceita sem o add-on (cópia de `Addon.semLicenca`) |
| `MODULOS_DO_PRO` | `backend-colima/licenca.js` | Módulos de repositório que só chegam ao agente com o Pro em vigor. Não são add-ons |
| `MODULOS_LIVRES` | `backend-colima/licenca.js` | Módulos de repositório que valem em qualquer plano (um por agente de IA). Não são add-ons |
| `MODULOS_GRATIS` | `src/renderer/modulos/modulos-gratis-core.ts` | Os cartões do bloco "Módulos gratuitos": rótulo, repositório e se já está publicado. Os produtos deles são os de `MODULOS_LIVRES` |
| `MODULOS_DO_APP` | `src/shared/modulos-do-app.ts` | Os módulos do app que se instalam sem pôr nada no turno do agente (a cobrinha, o Inspector e o Acesso pela web): o `id` do módulo de repositório de cada um e o link que o "Instalar" importa. O app anota em que máquina cada um está ligado (`settings.modulosDoAppHosts`) |
| `ADICIONAL_DA_PAGINA`, `PAGINAS_DE_ADICIONAL` | `src/shared/paginas-de-adicional.ts` | Qual add-on libera cada página de adicional no meu-bot (o Pro libera todas) |
| `PAGINAS_DO_ADDON` | `src/shared/sem-paginas.ts` | A página que a ficha de um app tirou e que volta com o add-on dela (o Navegador e o Acervo no Compartilhado) |
| `ADICIONAIS_DO_APP` | `src/shared/adicionais.ts` | Os adicionais com repositório que já entram como recurso (a Fila de mensagens, os Anexos na conversa, a Status line e o Esforço do Claude): o add-on, o recurso que traz o código (ou só o cartão), o módulo e o repositório que o cartão instala, a página no Marketplace, se o teste grátis o inclui, se o Pro o inclui (`pro`) e se a licença da máquina da janela também libera (`maquina`). Quem libera é esta tabela, nunca o repositório do adicional |
| `ADDONS_DA_CONTA` | `conta-api/src/pagamento-core.ts` | Add-ons que valem pela licença da conta, sem o passo "Liberar na máquina" |
| `ADDONS_SO_CORTESIA` | `conta-api/src/pagamento-core.ts` | Add-ons que o dono libera à mão mesmo sem estarem à venda no ambiente |
| `ADICIONAIS` | `conta-api/src/pagamento-core.ts` | O add-on que só se contrata com outro (o `base`) valendo na conta: hoje, o Modelo mais avançado. É mais estreito que a palavra "adicional" da tela |
| `FICHAS` | `conta-api/src/marketplace-core.ts` | O texto de cada item do Marketplace |
| `IDS_DE_MODULO`, `MODULOS_PREVISTOS` | `conta-api/public/console/vitrine-core.js` | O que a vitrine do Marketplace põe na prateleira "Módulos", e os que aparecem lá como "Em breve" enquanto o ambiente não os vende |
| `ABACATEPAY_ADDONS` | `conta-api/wrangler.toml`, um por ambiente | O que está à venda e por quanto |
| `APPS_DO_SITE`, `TEXTOS_DOS_APPS` | `conta-api/src/release-github.ts` e `conta-api/src/apps-pagina.ts` | As páginas de download. São de app, não de módulo |

O nome de cada add-on fica também numa constante `ADDON_<X>` ao lado da regra dele (`src/shared/sem-paginas.ts`,
`src/shared/anexos.ts`…); o do adicional que virou recurso fica na linha dele em `ADICIONAIS_DO_APP`.

## Qual caminho para criar um

A ordem inteira, com as perguntas a fazer antes, está na skill `novo-modulo` (`.claude/skills/novo-modulo/SKILL.md`).
O padrão é o caminho mais leve que resolve (decisão do dono, 29 dez 2026):

| Pedido | Caminho | O que muda neste repositório |
|---|---|---|
| "Cria um módulo" | **Módulo simples**: o repositório de um módulo só, criado do molde [meu-bot-modulos-modelo](https://github.com/diegofornalha/meu-bot-modulos-modelo) e importado pelo link ou pela pasta | Nada, se ele é um serviço com página. Se põe algo no turno do agente, o produto dele entra numa lista da máquina (abaixo) |
| Precisa mexer na janela do app | **Módulo do app que se instala**: um cartão na página Módulos, que começa em "Instalar": o que se instala é um módulo de repositório pequeno, e ele aparece em "Meus módulos" (seção "Instalar antes do recurso"). O que se assina à parte é um **adicional com repositório**: o repositório dele traz o módulo e também o código da janela, que entra como recurso ([recursos.md](recursos.md#recurso-que-é-um-adicional-29-dez-2026)); o que é grátis ou acompanha outro, como a cobrinha e o Inspector, fica com o código aqui | Uma PR aqui e o repositório do módulo: a linha em `ADICIONAIS_DO_APP` e o commit em `recursos.json`, ou a linha em `MODULOS_DO_APP` |
| "É um produto", "app dedicado" | **Produto com app próprio**: repositório de módulos, add-on e app derivado ([derivados.md](derivados.md)) | Uma PR aqui, o repositório do app e o site |

**Chegar ao agente depende da licença.** Importar é grátis: o app instala, liga e abre a página de qualquer módulo de
"Meus módulos", sem licença. Mas o que o módulo põe no turno do agente (o `turno.json`, com MCP, regras e ferramentas
bloqueadas, e o `provedores.json`, com um motor de IA) só entra quando a licença da máquina libera o `produto` dele
(`moduloOk`, `backend-colima/licenca.js`): o add-on na licença, ou o produto numa das listas `MODULOS_LIVRES`,
`MODULOS_DO_PRO` e `MODULOS_SEM_LICENCA`. Fora delas o módulo liga, a página abre, o agente não recebe nada e o app não
avisa (a página do módulo pode perguntar em `GET /v1/meu-bot/modulo-acesso`). Por isso o módulo simples que dá
ferramenta ao agente pede uma PR pequena aqui, que põe o produto na lista certa e sobe a versão do backend (ou, se ele
é vendido, o add-on com o mesmo nome do `produto`, como no Tema pelo chat). O módulo
que é só um serviço com página, e fala com a conversa pelas ações da página, não depende de nada disso. A exceção é o
campo `perguntas` das Sugestões: ele não olha a licença da máquina, porque o direito é conferido pelo app a cada
mensagem (o motivo está em "Como o app pega os módulos", abaixo).

Vender o módulo (um add-on em `ADDONS`, o texto em `FICHAS` e o preço em `ABACATEPAY_ADDONS`) e dar a ele um cartão em
"Módulos gratuitos" (`MODULOS_GRATIS`) também são PRs aqui, e só quando o dono pedir.

## Produto de módulos

Um **produto** é um meu-bot para uma pessoa ou um nicho (`meu-bot-<nome>`, o add-on na licença). Cada produto tem um
**repositório de módulos** (`https://github.com/diegofornalha/<produto>.git`, ou a URL de Configurações; os que já
mudaram de conta, como o `meu-bot-finance`, ficam em `meu-bot-modulos/<produto>`: lista `MIGRADOS` em
`src/main/modulos/modulos-fonte-core.ts`, e o produto entra nela antes de o repositório antigo ser apagado). Cada módulo traz
o que liga o serviço no agente da máquina (MCP, regras do turno) e a **ficha** que a página Módulos mostra. O app não leva
módulo nenhum dentro: baixa o repositório com git. Um nicho novo é um repositório de módulos novo e, só quando o dono
disser que é um produto, um app derivado no repositório dele ([derivados.md](derivados.md)); nada disso entra na tabela
do core. O primeiro produto foi o do Diego: o que é só dele está em [meu-bot-diego.md](meu-bot-diego.md).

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
  E `perguntas` (backend 1.18.56), `true` só no `turno.json` do produto `meu-bot-sugestoes` (repositório
  meu-bot-sugestoes, módulo sem página): nos `perfis` citados (`agente`, `planejar`) o turno abre a CLI do Claude em
  duas vias, e aí o agente ganha a ferramenta `AskUserQuestion`, que o app mostra como um cartão com opções para clicar
  (`backend-colima/perguntas.js`; no app, `src/shared/perguntas.ts`). São duas travas, e o módulo é só uma: o direito
  (add-on `meu-bot-sugestoes`, que o Pro não inclui) é conferido pelo app a cada mensagem e viaja no cabeçalho
  `X-Meu-Bot-Perguntas: 1`, porque em Este Mac a licença da conta não chega ao backend local. Por isso este campo, ao
  contrário de `mcp` e `regras`, não olha a licença da máquina. Noutro produto o campo não faz nada. Sem o cabeçalho,
  sem o módulo ligado, com a CLI abaixo da 2.1.358, pelo celular, no WhatsApp ou numa tarefa agendada, o turno segue em
  uma via e o agente pergunta em texto. Uma pergunta sem resposta segura a CLI daquela conversa até a pessoa responder,
  fechar o cartão ou parar a resposta; o teto é o do turno (2 h).
- **Módulo Conexões (backend 1.18.48):** o `conexoes` (repositório meu-bot-conexoes, porta 8893) guarda um catálogo de
  serviços recomendados por MCP (Notion, Linear, Sentry…), faz o login de cada um pelo navegador e importa o que a
  pessoa já tem no Claude Code, no Claude Desktop, no Cursor, no Codex e no OpenCode. Também vem com o Pro
  (`MODULOS_DO_PRO`). A lista dos MCPs do agente (o contador da linha de uso) o sugere no rodapé, com o passo que falta
  na máquina: instalar, ligar ou abrir (`sugestaoDoConexoes`, `src/renderer/lib/mcps-core.ts`).
  São três coisas com "MCP" no nome, e nenhuma é a outra: no **Controle externo (MCP)** o app é o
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

**O contrato tem nome e versão: MBP 1, o meu-bot-protocol** (decisão do dono em 31 dez 2026, "igual MCP"). A
especificação pública, o validador e os esquemas moram em
[meu-bot-modulos/meu-bot-protocol](https://github.com/meu-bot-modulos/meu-bot-protocol): é para lá que se manda quem
escreve um módulo de fora, e `node validar.mjs <pasta>` diz em frases o que falta. Lá também estão o `GUIA.md` (o
primeiro módulo, do repositório vazio ao Importar pelo link), o `ERROS.md` (cada frase do validador, com a causa e o
conserto), o `ciclo.mjs` (roda os scripts como o app roda e prova que o módulo instala, testa, desliga e liga de novo)
e as seções de segurança e de dados. Todo repositório de `meu-bot-modulos` leva o selo "MBP 1" no README, `"mbp": 1`
no `modulos.json` e o workflow `mbp.yml`, que chama o validador do protocolo a cada commit. Este guia segue valendo como a
explicação de dentro (onde cada coisa mora no código). Três regras seguram os dois juntos:

- **Quem manda é o leitor do app** (`parseManifesto`, `src/main/modulos/modulos-core.ts`). O validador é uma cópia
  das regras dele, e a cópia publicada fica em `scripts/mbp/validar.mjs`, com o commit e o hash em
  `scripts/mbp/ORIGEM.json`. `scripts/tests/mbp-validador.test.mjs` cobra que a cópia seja a publicada e que ela
  responda igual ao leitor do app, com a mesma frase, num corpo de manifestos escritos à mão e em 6000 estragados ao
  acaso. Mudou o leitor? O teste cai; a mudança entra no repositório do protocolo, e a cópia e o hash vêm de lá.
- **O campo `mbp`** do `modulos.json` diz a versão do protocolo que o repositório segue (`"mbp": 1`). É opcional:
  sem ele vale 1. O app recusa a versão que não conhece ("este módulo pede o MBP 2 e este app conhece o MBP 1;
  atualize o app"), e a prévia de Meus módulos mostra "Protocolo: MBP 1". O app de antes deste campo o ignora.
- **O empacotamento roda o validador** no repositório de cada adicional (`conferirModuloDoAdicional`,
  `scripts/recursos.mjs`): o que a prévia do importar recusaria na pasta (atalho que sai dela, `testar` sem o
  script) não chega ao pacote.

`{ mbp: 1, produto: "meu-bot-<nome>", modulos: [ … ] }`. Cada módulo:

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
| `pagina` | página própria (opcional): `{ rotulo, porta, caminho }`. O instalador sobe um serviço web **só em `127.0.0.1:<porta>`** (1024–65535); o app abre um forward SSH até ela e mostra `<caminho>?token=<token>` num `<webview>` isolado (sem preload, sem IPC, só a origem do forward). Ao ligar, o app cria o token uma vez (0600) e passa o caminho do arquivo em `MODULO_PAGINA_TOKEN`; **o serviço recusa pedido sem o token** (pode guardá-lo num cookie `HttpOnly` depois do primeiro). Serviço que parou (a máquina reiniciou) volta quando a pessoa abre a página: o app roda o `instalar.sh` de novo, então ele precisa funcionar com o módulo já ligado |
| quando o script falha | o que ele escreve, na saída comum ou na de erro, chega à tela. A aba da página só tem lugar para uma frase: a última linha antes de sair, então diga o motivo nela (`echo "falta o Node 20" >&2; exit 1`). Ligar, testar e desligar o mesmo módulo rodam um de cada vez na máquina |
| tema da página | a página tem **tema claro e escuro por `prefers-color-scheme`**: claro como padrão e as cores do escuro em `@media (prefers-color-scheme: dark)` (com `color-scheme: light`/`dark` no `:root`, para os controles nativos acompanharem). O app faz esse valor seguir o tema escolhido nele (Configurações › tema: claro, escuro ou o do sistema) pelo `nativeTheme.themeSource`, que vale em todo `<webview>`, inclusive neste, e troca ao vivo, sem recarregar. Página com cores fixas (só escura, ou só clara) fica destoando do app; não há outro sinal do tema: a página não lê `data-theme`, parâmetro na URL nem mensagem do app |
| ação da página | a página não fala com o app (sem preload nem IPC), exceto por `window.open("/__meu-bot/acao?acao=chat&texto=…")` na própria origem: o app só **preenche** a caixa do chat (até 4000 caracteres, `TEXTO_DO_CHAT_MAX`) e quem envia é a pessoa. Também `acao=planilha&link=…&aba=…&tipo=<a-z>`: o app mostra um cartão acima da página e **só com o clique da pessoa** lê a planilha com a Conta Google e entrega as células ao módulo em `POST /__meu-bot/planilha` (`Authorization: Bearer <token>`, corpo `{valores, fonte, tipo, simular}`); o módulo responde `{mensagem, linhas?, podeImportar}` (prévia com `simular`, e importa sem). Lista fechada (`lerAcao`, `modulos-pagina-core.ts`); outra ação é recusada. Também `acao=pasta&caminho=~/<pasta>`: o app abre no Finder (ou no Explorer) uma pasta que existe dentro da pasta pessoal deste computador, sem devolver nada à página (`pastaParaAbrir`). E `acao=audio&caminho=~/<arquivo>.mp3&titulo=…&texto=…&ref=…`: o app toca o mp3 numa caixa dele (`audioParaTocar`); o botão "Aprovado" da caixa põe o `texto` no chat e devolve só o `ref` à página, a única resposta que uma página recebe. Também `acao=aba&caminho=/<tela>&titulo=<nome>`: o app abre outra tela da mesma página numa **aba nova** (ex.: o detalhe de uma etapa ao lado do painel), com o ID dela ao clicar na aba. O caminho é da própria página (começa com `/`; só letras, números e `-_./`, sem query), o nome tem até 40 caracteres e a aba se chama "<nome> · <rótulo da página>"; o mesmo caminho pedido de novo traz a aba para a frente; no máximo 6 abas por módulo e uma abertura por segundo. A página sabe que o app tem esta ação pela marca `MeuBotAbas/1` no fim do `navigator.userAgent`; sem a marca (app antigo), ela navega na própria aba. |
| `avisos` | `true` = o módulo pode avisar com a página fechada (opcional; só com `pagina`). O serviço responde `GET /__meu-bot/avisos`, com o token da instalação em `Authorization: Bearer`, com `{ "avisos": [{ "id", "texto" }] }`: **o que está valendo agora**, o mais importante primeiro. O `id` (até 80 letras, números e `. _ : -`) é o que faz o app não repetir: aviso com o mesmo `id` só notifica uma vez. O texto é puro, até 120 caracteres, e o app olha só os três primeiros. Nada acontece até a pessoa marcar **Avisar neste computador** na ficha; aí o app pergunta a cada 15 min, com a janela da máquina aberta e conectada, e aviso novo vira um ponto na linha do módulo e uma notificação sem som (que respeita a chave geral de notificações). O clique abre a página. Serviço parado não é religado para isso, e a resposta tem 10 s e 16 KB. Não ponha no texto o que não pode aparecer numa tela bloqueada |

Tudo da ficha é texto puro, cortado nos limites: o repositório é de fora, então a página nunca o trata como HTML.

### Importar um módulo pelo link ou pela pasta (Módulos › Meus módulos)

O repositório de um módulo é este mesmo `modulos.json` com **um** módulo só, mais a pasta dele. Em Módulos › Meus
módulos, cola-se o link (de qualquer dono: o fork de outra pessoa vale igual; também "dono/repo" e outros servidores
git) ou o caminho de uma pasta deste computador. Este computador baixa o repositório e mostra a prévia (nome,
descrição, requisitos, porta, versão, arquivos e commit); "Instalar" grava
`~/.local/share/meu-bot/modulos/<id>/origem.json` (`url`, `commit`, `em`, `origem: "link"`) na máquina e liga o módulo
pelo caminho de sempre, com as mesmas variáveis `MODULO_*`. Importar é grátis, sem licença; o que o módulo põe no turno
do agente depende dela (seção "Qual caminho para criar um").

- **Atualizar:** baixa de novo e mostra o commit novo antes de trocar.
- **Remover:** roda o `desinstalar.sh`, apaga o `origem.json` e a cópia; opções, credenciais e os dados do produto
  (`~/.local/share/<produto>`) ficam.
- **Importado por outro computador:** a ficha é montada da cópia do repositório neste computador, no commit do
  `origem.json`, e a listagem baixa a que falta. Quando não dá para mostrar (este computador sem o git ou sem rede até
  o GitHub, a pasta de onde ele foi importado só existe no outro computador, ou a cópia traz outro módulo), o módulo
  fica fora de "Meus módulos", o motivo vira um aviso do bloco, e a listagem o devolve em `naoMostrados`
  (`ModulosLista`: o id, se a máquina o tem ligado e, quando um produto deste app traz um módulo com o mesmo id e
  página própria, a porta dela). Não aparecer na lista não é ter saído da máquina (`src/shared/modulos-listagem.ts`):
  - quem lê a listagem para saber onde um módulo está ligado (o Tema, os módulos do app, os adicionais) conta com o
    que a máquina disse dele;
  - o cartão dele na página diz o mesmo, "Ligado" ou "Desligado" (`moduloNaJanela` devolve `ligado-sem-ficha` ou
    `desligado-sem-ficha`), sem "Instalar", "Ligar", "Desligar" nem "Abrir o módulo". Fica o que é escolha deste computador: o
    Acesso pela web, com o módulo ligado na máquina, segue oferecendo "Permitir acesso pela web", e a cobrinha, com
    outro módulo na tela sem abas, "Usar a cobrinha";
  - o agente de IA que o app já tinha visto ligado continua no menu de modos, também na leitura em que a máquina não
    responde (`agentesDepoisDaListagem`, `src/renderer/modulos/modulos-lateral-core.ts`);
  - ele continua no lugar do módulo de produto com o mesmo `id`, que sai da lista do produto com um aviso: o seletor
    não atualiza o do produto por cima dele;
  - toda ação nele pede a cópia: ligar, desligar, testar, abrir a página e salvar chaves ou opções falham com o motivo
    (o mesmo do aviso), e os roteiros do produto não rodam por cima do fork. Ligar um módulo que o requer serve
    quando ele está ligado na máquina; desligado, a recusa vem antes de qualquer requerido ser ligado. Enquanto ele
    não aparece, a página não tem os botões dele (Atualizar, Remover);
  - remover e trocar seguem a mesma regra. O "Remover" pode ainda estar na tela (a página foi lida antes de outro
    computador atualizar o módulo), e o Instalar no lugar de outro módulo (a prévia que diz "substitui") vale por 30
    minutos depois dela: os dois listam a máquina antes. Ligado nela, o `desinstalar.sh` dele roda primeiro, e sem a
    cópia de onde rodá-lo (ou sem resposta da máquina) nada é removido nem trocado; desligado, ele sai sem roteiro;
  - a ficha chega sozinha: cada listagem tenta baixar de novo a cópia que falta (a página lista ao abrir pela
    primeira vez, em "Atualizar módulos" e depois de uma ação nela).

  A leitura que o app tem em mãos pode estar velha: outro computador importou, atualizou ou removeu um módulo depois
  dela. Por isso o que roda um roteiro do módulo ou grava na máquina lê os `origem.json` de novo antes de agir:
  desligar, testar e salvar as chaves num comando só (`localizarLendo` com `deNovo`; das cópias que faltam, baixa só
  a do módulo da ação), e ligar, salvar as opções, remover e trocar pela listagem que já fazem (no ligar ela vem
  antes de tudo: o `requer` é o do módulo que está na máquina agora). Sem conseguir ler, a ação falha com o motivo.

  Duas leituras podem estar a caminho ao mesmo tempo: a listagem espera o git das cópias que faltam (minutos, sem
  rede) entre ler a máquina e guardar o que leu. Fica guardada a que foi pedida por último, e não a que voltou por
  último (`guardarImportados`); a ação segue até o fim pela leitura que pegou, também se outra chegar no meio ou se
  um importar ou um remover mandar esquecer a guardada.

  Abrir a página do módulo segue pelo que o app leu por último. Com o serviço no ar, ela só lê a máquina. Com ele
  parado e o módulo ligado, ela religa o módulo, e o religar lista a máquina antes: roda o instalador do que está
  nela agora, ou recusa com o motivo. A porta conferida ainda é a da leitura antiga: se o fork que outro computador
  importou mudou a porta, essa abertura religa, espera 10 s e falha com "Tente abrir de novo em instantes"; a
  seguinte abre, pela leitura que o religar fez.

  O que ainda não avisa: importar pelo link outro repositório com o mesmo `id` de um módulo que não aparece entra
  por cima dele sem a confirmação de "substitui" e sem rodar o `desinstalar.sh` do que estava (não há cópia de onde
  rodá-lo). Vale para o módulo que já não aparecia quando a prévia foi pedida e para o que outro computador pôs na
  máquina depois de uma prévia sem "substitui" (a de um módulo novo ou de uma atualização): o Instalar só lista a
  máquina de novo quando a prévia dizia "substitui". É por aí que se tira, deste computador, um módulo ligado cuja
  cópia não vem mais (o repositório saiu do ar, ou a pasta era de outro computador): importar outro por cima e
  remover o que entrou. E a porta de um módulo que não aparece só entra na recusa da prévia quando um produto deste
  app traz um módulo com o mesmo `id`: a de um importado sem esse gêmeo não se conhece daqui.
- **Fork no lugar do original:** o mesmo `id` de um módulo que a máquina já tem (importado de outro repositório ou de um
  produto) aparece como "substitui o módulo X"; com a confirmação, o `desinstalar.sh` do antigo roda, os dados ficam e o
  `instalar.sh` do fork roda. O importado passa a valer no lugar do módulo do produto com o mesmo id.
- **Recusa:** a porta da página de **outro** módulo da máquina (o motivo aparece na prévia), repositório com mais de um
  módulo, sem o instalador, ou acima de 20000 arquivos ou 500 MB, sem contar a `.git` (`MODULO_MAX_ARQUIVOS` e
  `MODULO_MAX_BYTES`, `modulos-importar-core.ts`).
- **Atalhos (symlinks):** os internos passam, como `modelo/lib -> ../lib` ou `historias/001/vendor -> ../../vendor` (o
  `meu-bot-video-biblia` tem 100 assim). Interno é relativo e, resolvido a partir da pasta do próprio atalho (passando
  pelos outros atalhos do caminho), continua dentro da raiz do repositório e fora da `.git`. Recusados, com o nome do
  atalho na frase: absoluto (`-> /Users/x/.ssh`), que escapa da raiz (`-> ../../..`, direto ou por outro atalho), em
  círculo (inclusive para a pasta que o contém: a cópia por SSH segue atalhos e não terminaria) e quebrado. A regra é
  `conferirAtalhos` (`modulos-importar-core.ts`) e roda no download (`garantirRepo`), então vale também para a entrada
  `repo` de um agregador e para a cópia refeita de um módulo já importado. No download, repositório com mais de 20000
  arquivos é recusado (`conferirCopia`): a lista para no limite e nenhum atalho pode ficar sem conferir. Neste Mac o
  instalador roda na própria cópia (os atalhos ficam); por SSH o `scp -r` copia o conteúdo do alvo no lugar do atalho.
  A importação de skill pelo link continua só com arquivos comuns (a conferência roda na máquina, em `find -type l`).
- **Pasta local** (`/Users/…`, `~/…` ou `file:///…`): desde 29 dez 2026 o campo do link aceita também uma pasta deste
  computador, para instalar um módulo antes de publicá-lo. Ela precisa ser um repositório git: o que se instala é o
  último commit, com a mesma prévia, e a origem fica como `file:///…` no `origem.json` (`pastaLocal`,
  `modulos-importar-core.ts`). A regra das fontes (`repoValido`) não mudou: a entrada `repo` de um agregador, a fonte
  de um produto e as skills continuam sem pasta local nem transporte que o git executa.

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

Add-on `meu-bot-grok` (com licença; em `ADDONS`, `src/main/app/variant-core.ts`, com `modulos: true`, #516),
repositório privado `diegofornalha/meu-bot-grok`, módulo `grok`. No meu-bot-admin o add-on é liberado por máquina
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

A lista tem estes blocos, nesta ordem (`src/renderer/modulos/modulos-page.ts`):

1. a faixa **Para quem cria**, que abre o guia "Como criar um módulo";
2. **Módulos gratuitos**: no meu-bot, um cartão por agente de IA (`MODULOS_GRATIS`); em todo app com tela sem abas,
   o jogo da cobrinha, cujo cartão instala o módulo dele;
3. **Já incluído**: o cartão do CRM, numa máquina por SSH;
4. **Adicionais**: os módulos do app que se assinam à parte. Os cartões do Tema pelo chat, das Sugestões, do Acesso
   pela web, dos Anexos na conversa e da Fila de mensagens instalam o módulo de repositório de cada um. Os Anexos e
   a Fila ficam no lugar que sempre tiveram, no começo do bloco, e o cartão de cada um sai do `recurso.json` do
   repositório dele (as frases) e da tabela do core (o módulo e o repositório que o Instalar importa): o app que não
   leva o recurso não mostra o cartão, e sem o direito e fora de venda ele também não aparece. O Inspector não tem
   cartão (entra pelo link, em "Meus módulos");
5. **Páginas na lateral**: as páginas de adicional que a pessoa tem. A caixa só tira ou põe a linha na lateral: não
   liga nem desliga nada, e por isso página de adicional não é módulo;
6. um cartão por **produto de módulos** da máquina, com o repositório de onde vieram e um cartão por módulo;
7. **Meus módulos**: o campo de importar pelo link ou pela pasta, e os importados.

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

## Vocabulário, catálogo e o nome deste guia (29 dez 2026)

- **Por quê:** duas sessões novas do Claude, perguntadas a frio ("o que é um módulo do meu-bot?" e "cria um módulo
  simples com página própria"), acertaram, mas gastaram 11 e 17 chamadas de ferramenta. A definição não estava em
  nenhum lugar que se lê primeiro; o contrato morava num guia com o nome de um produto; a skill `novo-modulo` e o
  `docs/ARQUITETURA.md` ainda davam o app próprio como padrão; e o guia contradizia o código em três pontos.
- **O que mudou:** este arquivo era o `meu-bot-diego.md`. Ganhou as seções do topo (o que é, vocabulário, catálogo,
  onde mora cada lista e qual caminho para criar) e o nome novo; o do Diego ficou só com o que é do produto dele. O
  `CLAUDE.md` ganhou o item "Módulo tem dois tipos", e a skill `novo-modulo` passou a começar pelo módulo simples.
- **Corrigido contra o código:** a pasta local (o guia dizia que não era aceita), o limite da importação (dizia 5000
  arquivos e 300 MB) e o texto que a página manda ao chat (dizia 500 caracteres).
- **A regra que não estava escrita:** importar é grátis, mas o que o módulo põe no turno do agente só vale com o
  `produto` dele liberado na máquina (`moduloOk`). Está em "Qual caminho para criar um".
- **O que impede de envelhecer:** `scripts/tests/vocabulario-modulos.test.mjs` confere que os guias citados existem e
  que os links com âncora apontam títulos que existem, que o `CLAUDE.md`, o índice e a skill apontam para cá, que todo
  nome das listas tem linha no Catálogo, que toda lista está em "Onde mora cada lista" com o arquivo certo e que os
  números daqui batem com as constantes do código.
- **Os comentários do código (mesmo dia, na PR seguinte):** "módulo Pro" saiu de 31 linhas de `src/` e dos testes, e
  "módulos pagos" das 7 que diziam a mesma coisa; cada uma passou a dizer o que a coisa é (página de adicional, o CRM
  ou "o que é do Pro"). Os cabeçalhos de `modulos-core.ts`, `modulos-page.ts`, `shared/ipc/modulos.ts`,
  `paginas-de-adicional.ts` e o da lista `ADDONS` apontam para cá. O teste ganhou duas regras: o termo não volta ao
  código do app, aos scripts nem ao Worker, e o passo da skill `novo-modulo` que o código cita tem de existir na skill
  (o checklist de Produtos, no admin, mandava para um "passo 5" que tinha virado C5). No `backend-colima/` os
  comentários ficam como estão até a próxima subida de versão dele.

## Instalar antes do recurso (29 dez 2026)

- **O pedido do dono:** "ao invés de ligar deveria ser instalar", "para o jogo da cobrinha mesma coisa", "antes de ter
  o botão Permitir acesso pela web ter o botão de instalar para ser importado", "eles devem aparecer em Meus módulos
  para atualizar ou remover", "vamos manter esse padrão". E, sobre o Inspector: "pode remover ele da lista Adicionais;
  se ele for adicionado vai ser pelo link".
- **O padrão**, que já era o do Tema pelo chat e o das Sugestões: o código do recurso fica no app; o que a pessoa
  instala é um módulo de repositório sem página nem serviço. O cartão começa em "Instalar" (`instalarDe`, a prévia de
  "Meus módulos"); instalado, o módulo aparece em "Meus módulos", com Desligar (ou Ligar), Atualizar e Remover, os
  mesmos Desligar e Ligar da ficha dele (`acoesDoItem`, `src/renderer/modulos/modulos-ficha.ts`, desde 1 jan
  2027); e só com o módulo ligado o cartão mostra o botão do recurso.
- **A cobrinha, o Inspector e o Acesso pela web** entraram nele com uma tabela só, `MODULOS_DO_APP`
  (`src/shared/modulos-do-app.ts`). O main anota em que máquina cada módulo está ligado
  (`src/main/modulos/modulos-do-app.ts`: `anotarModulosDoApp` a cada listagem, `moduloDoAppMudou` a cada ligar,
  desligar e remover, e também na leitura de quando a janela da máquina abre, seção abaixo) em
  `settings.modulosDoAppHosts`, e avisa as janelas pelo `settings:changed`. A janela lê a
  máquina dela (`moduloDoAppNaMaquina`): a cobrinha na tela sem abas e a linha Inspector em Páginas. Onde não há
  janela vale "alguma máquina" (`moduloDoAppEmAlguma`): a interface do Inspector, que sobe neste computador, e o
  servidor do Acesso pela web. Máquina que não respondeu não muda nada: fica o que se sabia. O importado que este
  computador não conseguiu mostrar conta pelo que a máquina disse dele (`src/shared/modulos-listagem.ts`).
- **As escolhas antigas saíram** das configurações (`cobrinha` e `inspector`, e os dois campos do `settings:set`).
  Quem tinha a cobrinha ligada instala o módulo uma vez; quem tinha o Inspector ligado importa pelo link.
- **O Acesso pela web não desliga na atualização.** Ligar (o cartão, o canal e a ordem escrita na conversa) exige o
  módulo em alguma máquina (`ERRO_SEM_MODULO`, `src/main/acesso-web/acesso-web.ts`); o que já estava ligado antes de
  o módulo existir continua, porque a pessoa pode estar longe do computador. O acesso desliga quando o módulo é
  desligado ou removido da última máquina (`acessoWebSemModulo`). O Inspector para do mesmo jeito (`pararInspector`).
- **Os três repositórios** ficam em `meu-bot-modulos`: `meu-bot-cobrinha`, `meu-bot-inspector` e
  `meu-bot-acesso-web`, cada um com um módulo só (`cobrinha`, `inspector`, `acesso-web`), sem `turno.json` e sem
  `testar.sh`. Como não põem nada no turno do agente, não entram em lista nenhuma de `backend-colima/licenca.js`.
- **Testes:** `modulos-do-app.test.mjs` (a tabela, o mapa por máquina, quem anota no main com o resto de mentira, e
  onde a página e a janela leem), `modulos.test.mjs` (o cartão da cobrinha), `acesso-web-pagina.test.mjs` e
  `acesso-web-permitir.test.mjs` (o cartão, a ordem na conversa e a trava de ligar), `inspector-modulo.test.mjs` (sem
  cartão, pelo link) e `tutoriais.test.mjs` (o tutorial 22 manda instalar).

## Os adicionais ganham repositório próprio (29 dez 2026)

- **Por quê:** o dono perguntou quais adicionais tinham repositório dedicado (só o Tema pelo chat, e só com as regras
  do agente) e pediu um para cada, para o app ficar o mais enxuto possível sem perder função. Os nove que moravam aqui
  somavam 6.688 linhas de 87.924 do app, e cada um repetia a mesma tubulação de "quem tem o adicional" (estado, oferta,
  assinar, conferir): 24 canais para 8 adicionais.
- **O padrão é o do Tema pelo chat.** No mesmo dia o dono disse que o cartão do Tema é o certo ("quando clico em
  instalar, ele leva para importar") e que "todos os outros devem seguir esse padrão"; perguntado sobre a Fila, que é
  só da janela, escolheu o mesmo: o repositório dela leva também o módulo, o cartão mostra "Desligado" e a Fila
  passa a valer por máquina.
- **O caminho:** o repositório do adicional, público, na organização `meu-bot-modulos`, com o nome do add-on, leva
  duas partes ([recursos.md](recursos.md#recurso-que-é-um-adicional-29-dez-2026)). O **módulo** é o que o cartão
  instala na máquina e o que aparece em Meus módulos. O **código da janela** é um recurso: entra no empacotamento pelo
  commit aprovado em `recursos.json` e só roda com o direito na conta e o módulo ligado naquela máquina. Plugin solto
  não é opção (os fuses), e módulo de repositório não alcança a janela.
- **O que mudou no vocabulário:** entrou o "adicional com repositório", ao lado dos dois tipos. O Tema, as Sugestões
  e o Acesso pela web (seção acima) já eram assim, com o código da janela ainda aqui; a Fila é o primeiro em que esse
  código também saiu.
- **O que mudou para quem usa a Fila:** o cartão passou de Ligar e Desligar a Instalar, e a Fila vale na máquina em
  que o módulo está ligado. Quem já usava instala uma vez em cada máquina.
- **O que mudou para quem usa os Anexos** (o segundo, no mesmo dia): o mesmo, e o clipe só aparece na máquina que
  tem o módulo. O arquivo solto na caixa sem o adicional (ou sem o módulo) passou a mostrar o aviso que leva à página
  Módulos; ele estava escrito e não aparecia ([recursos.md](recursos.md#o-que-mudou-para-quem-usa-os-anexos-29-dez-2026)).
- **O que mudou para quem usa a Status line** (a terceira, em 30 dez): o cartão passou a instalar, e a linha de uso
  só aparece na máquina que tem o módulo, **também para quem tem o Pro** e para quem a recebe pela licença da
  máquina. No app de um produto com máquina fixa (o Claude Code Compartilhado), cada pessoa instala na box dela
  ([recursos.md](recursos.md#o-que-mudou-para-quem-usa-a-status-line-30-dez-2026)).
- **O que mudou para quem usa o Esforço do Claude** (o quarto, em 30 dez): o cartão passou a instalar, e o medidor só
  vale na máquina que tem o módulo. Sem ele, a máquina responde no esforço Baixo, **também para o super admin**, que
  antes começava no Máximo em toda máquina; a escolha guardada volta quando o módulo liga
  ([recursos.md](recursos.md#o-que-mudou-para-quem-usa-o-esforço-do-claude-30-dez-2026)).
- **Quem libera continua aqui:** a tabela `ADICIONAIS_DO_APP` (`src/shared/adicionais.ts`) e um portão só
  (`src/main/licenca/adicional.ts`, canais `adicional:*`) no lugar dos três canais por adicional. Em que máquina o
  módulo de cada um está ligado fica em `settings.adicionaisHosts`, anotado a cada listagem dos módulos e numa leitura
  só disso quando a janela da máquina abre (quem abre direto na conversa não passa pela página Módulos). A mesma
  leitura traz o módulo do Tema e os de `MODULOS_DO_APP`: um comando na máquina para todos os que se instalam.
  Desde a Status line, a tabela diz também se o Pro inclui o adicional (`pro`) e se a licença da máquina da janela o
  libera (`maquina`); essa licença o processo principal só lê quando a conta não dá o direito.
- **O piloto foi a Fila de mensagens** ([meu-bot-fila](https://github.com/meu-bot-modulos/meu-bot-fila)), a menor. O
  segundo foram os Anexos na conversa ([meu-bot-anexos](https://github.com/meu-bot-modulos/meu-bot-anexos)), que
  pediram ao encaixe os arquivos das mensagens (o contrato 3). A terceira foi a Status line
  ([meu-bot-statusline](https://github.com/meu-bot-modulos/meu-bot-statusline)), que levou só o módulo e o cartão e
  trouxe à tabela o Pro e a licença da máquina. O quarto foi o Esforço do Claude
  ([meu-bot-esforco](https://github.com/meu-bot-modulos/meu-bot-esforco)), também só com o módulo e o cartão, e o
  primeiro que o core consulta a cada turno. A ordem dos próximos, um por PR:
  Tema pelo chat (o motor vai para o repositório que já tem as regras), Sugestões e, depois, o Inspector e
  o Acesso pela web, que já têm o módulo de cada um (seção acima) e ainda guardam o código aqui. O Controle externo
  (MCP) ganhou o módulo dele em jan 2027, também com o código aqui (o servidor usa quase o app inteiro), e o
  Mais contas do Claude também: é só uma regra sobre o painel de contas, que é de todos.
- **Sem linha própria em Páginas:** ligado, o módulo de um adicional da tabela não entra sozinho na lateral, como os
  módulos do app que se instalam (`ganhaLinhaSozinho`, `src/renderer/modulos/modulos-lateral-core.ts`): ele não tem
  página, e o recurso aparece em outro lugar (a Fila e os Anexos, na caixa de escrever; a Status line, embaixo da
  conversa; o Esforço do Claude, ao lado do modelo). "Mostrar na lateral", na ficha,
  segue valendo. O Tema pelo chat e as Sugestões ainda ganham a linha deles, como antes.
- **O que o empacotamento passou a cobrar:** o repositório de um adicional sem o `modulos.json`, com mais de um
  módulo, com outro `produto` ou com outro id de módulo é recusado com a frase do que falta
  (`conferirModuloDoAdicional`, `scripts/recursos.mjs`).
