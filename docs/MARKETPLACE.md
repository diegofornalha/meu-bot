# Levar um módulo dedicado ao Marketplace

O procedimento padrão para pôr à venda um app dedicado (um derivado com add-on próprio, como o Vídeos ou o Claude Code
Compartilhado): no Marketplace do site (`/marketplace`) e do console (`/account/marketplace`), primeiro no staging,
depois na produção. Siga na ordem; cada passo diz quem faz, onde e como se prova. Não pule a compra de teste: é ela
que prova que quem paga recebe.

**Como o Marketplace decide o que mostra.** O texto de cada item é a ficha em `conta-api/src/marketplace-core.ts`; o
preço e o que está à venda vêm do catálogo do ambiente (`ABACATEPAY_ADDONS`, em `conta-api/wrangler.toml`). Item com
ficha e sem produto no catálogo do ambiente não aparece, e `/marketplace/<slug>` responde 404 ali.

**No celular.** Até 760 px o console mostra a vitrine compacta: a faixa sem os ícones, a busca, os filtros numa linha
que rola de lado e cartões curtos (ícone, nome, categoria, selo, resumo, preço e ›, sem os benefícios nem o botão).
Os benefícios e o "Contratar" ficam na página do item. A navegação do console no celular (abas embaixo e a folha
"Mais") sai de `conta-api/public/console/nav-core.js`; confira um item novo também em 360 px.

## O checklist

| # | Passo | Quem | Onde | Prova |
|---|---|---|---|---|
| 0 | Pré-requisitos | Claude confere | abaixo, "Antes de começar" | todos os itens marcados |
| 1 | Ficha de texto do item | Claude, por PR | `FICHAS` em `conta-api/src/marketplace-core.ts` (slug, tipo `app`, nome, resumo, descrição, inclui, exige); mexeu em texto: `REVISAO_MARKETPLACE` em `marketplace-pagina.ts` | `npm test` do `conta-api` (`marketplace-core.test.mjs` recusa item de catálogo sem ficha) |
| 2 | Produto no **Modo Teste** da AbacatePay | dono, no painel | assinatura mensal, nome "meu-bot <Nome> mensal", o preço decidido | o id `prod_…` do Modo Teste |
| 3 | PR do staging | Claude | `ABACATEPAY_ADDONS` de `[env.staging.vars]`: `"<add-on>":{"produto":"prod_…","centavos":<preço × 100>,"rotulo":"<Nome>"}`; exceção com validade em `TEMPORARIAS` (`conta-api/tests/paridade-ambientes.test.mjs`); linha em "7. Diferenças conscientes" do `docs/STAGING.md` | `npm test` do `conta-api` |
| 4 | Staging no ar | sozinho (agente da release, até 10 min depois do merge) | `site-staging.agentesgrok.com` | `/marketplace/<slug>` responde 200 com o preço; o item está na grade de `/marketplace`, no `sitemap.xml` e no `llms.txt`; `node scripts/site-publicar.mjs --conferir` |
| 5 | Compra de teste | dono paga no navegador; Claude confere o resto | `docs/STAGING.md`, seção 4, linhas "Add-on"; contas de `node scripts/staging-contas.mjs --help` | abaixo, "A compra de teste" |
| 6 | Produto na loja de **produção** da AbacatePay | dono, no painel | mesmo nome e mesmo preço do passo 2 | o id `prod_…` de produção |
| 7 | PR da produção | Claude | a entrada em `ABACATEPAY_ADDONS` de `[vars]` (só o `produto` difere do staging); sai a exceção de `TEMPORARIAS` e a linha do `docs/STAGING.md`; sai da página do app o aviso de assinatura "em fase de teste" (`conta-api/src/apps-pagina.ts`); item em `docs/changelog/<branch>.md` | `npm test` do `conta-api` (a paridade passa sem exceção) |
| 8 | Produção do site | Claude, com o "aprovado" do dono para o commit | skill `publicar-site`: `--conferir`, registro da conferência, `--aprovar <sha> --roteiro <arquivo>`, `--producao` | `/marketplace/<slug>` 200 em `agentesgrok.com`, com o preço |
| 9 | Depois | Claude | página do app, console, quadro | abaixo, "Depois de publicar" |

## Antes de começar

- O app derivado existe e tem release de teste no repositório dele (`gh release list -R <repo do app>`).
- A ficha do app (`produto.json`) tem `addon` (o nome do add-on) e o bloco `estavel`.
- O nome do add-on está em `ADDONS` de `backend-colima/licenca.js` (sem isso a máquina não reconhece a licença).
- O app tem página de download no site: entrada em `APPS_DO_SITE` (`conta-api/src/release-github.ts`) e texto em
  `conta-api/src/apps-pagina.ts`.
- O dono decidiu o preço mensal. Sem preço, pare aqui.

## Quando o item é um adicional de outro app

O "Modelo mais avançado" (`meu-bot-modelo-avancado`, 17 dez 2026; à venda nos dois ambientes) não é um app: é um
adicional do Claude Code Compartilhado, que libera o modelo do topo (hoje o Fable) nas contas do Claude da máquina
compartilhada. Um adicional
entra em `ADICIONAIS` (`conta-api/src/pagamento-core.ts`) com o add-on `base`, e o checklist muda nisto:

- **Pré-requisitos:** não há app derivado, `produto.json` nem página de download. O nome entra em `ADDONS` de
  `backend-colima/licenca.js` e de `src/main/app/variant-core.ts` como os outros.
- **Quem compra:** só quem tem o add-on base valendo (pago, de cortesia ou concedido). O checkout recusa sem ele, e o
  console mostra "Precisa do <app base>" no lugar do botão (`adicionalDe` do item, `estadoDoItem`).
- **Não existe "Liberar na máquina":** a primeira cobrança não abre o pedido para o suporte. Quem aplica é a máquina
  do add-on base: o site diz, em `GET /provisionador/regras`, quem tem o adicional (`modeloAvancado` na regra de cada
  usuário), o provisionador repassa a cada 5 min e o Claude Code Global da máquina obedece.
- **O catálogo do ambiente é o interruptor.** Com o adicional fora de `ABACATEPAY_ADDONS` (ou com os pagamentos
  desligados), a regra não leva o campo e a máquina não barra ninguém. No passo 3 (staging) e no passo 7 (produção), pôr
  o produto no catálogo **liga a trava para todos os participantes daquele ambiente**: quem não tem o adicional passa a
  conversar do Opus para baixo em até 5 minutos depois de o site ser publicado. Antes do passo 8, dê a cortesia do
  adicional a quem deve manter o modelo sem pagar (o super admin sempre tem).
- **Antes de ligar um ambiente, a máquina tem de estar pronta**, nesta ordem: o provisionador (as duas instâncias) e
  o Claude Code Global na versão que conhece o adicional; **toda box daquele ambiente no backend 1.18.24 ou mais
  novo** (o anterior não entende a recusa do Claude Code Global e mostraria o erro cru a cada turno; confira
  `~/.local/share/meu-bot/backend/VERSION` de cada box); e, para a pessoa ver o cadeado e o "Contratar", o app na
  versão que tem o botão de modelo (1.14.0). Atualizar as peças da máquina não muda nada enquanto o site do ambiente
  não manda o campo.
- **A compra de teste** troca o passo 4 da lista abaixo por: o botão de modelo do app passa a oferecer o modelo do
  topo sem cadeado e a conversa responde por ele (o modelo fica na transcrição do Claude Code da box).

## Quando o item vale pela licença da conta

Os "Anexos na conversa" (`meu-bot-anexos`, 19 dez 2026), a "Fila de mensagens" (`meu-bot-fila`, 19 dez 2026) e a
"Status line" (`meu-bot-statusline`, 19 dez 2026) e o "Controle externo (MCP)" (`meu-bot-controle-externo`, 20 dez 2026) são add-ons que o próprio app aplica: não há módulos, app derivado nem nada a gravar na máquina, e não dependem de outro
app. O checklist muda nisto:

- **Pré-requisitos:** o nome entra em `ADDONS` (`backend-colima/licenca.js` e `src/main/app/variant-core.ts`) e em
  `ADDONS_DA_CONTA` (`conta-api/src/pagamento-core.ts`). Sem página de download.
- **Não existe "Liberar na máquina":** a primeira cobrança não abre o pedido para o suporte (`semLiberarNaMaquina`).
  O app relê a conta e libera o recurso (licença da conta, `licencaDaConta`). O console diz o mesmo: o item leva
  `semLiberar` em `addons` do `config.js`, e com ele o painel "Contratar" e a mensagem da volta do pagamento mandam
  olhar a página Módulos do app ("Já assinei: conferir"), sem falar em suporte (`situacaoDoApp` e `avisoAddonPago`,
  `conta-api/public/console/plano-core.js`).
- **Cortesia antes da venda:** está em `ADDONS_SO_CORTESIA`, então o dono pode liberá-lo por cortesia (e o super admin
  já o tem) antes de o produto existir na AbacatePay.
- **A compra de teste** troca o passo 4 da lista abaixo por: o cartão "Anexos na conversa" da página Módulos passa de
  "Assinar · R$ 97/mês" para "Falta instalar", com o botão Instalar, sem reiniciar o app; com o módulo dele instalado
  na máquina, o clipe aparece ao lado do Novo. Na fila, o cartão "Fila de mensagens" faz o mesmo e, com o módulo
  ligado, a caixa de escrever segue livre durante a resposta (Enter põe na fila). Os dois são adicionais com
  repositório desde 29 dez 2026 (`docs/guia/recursos.md`): o direito é da conta, e o módulo liga em cada máquina.
- **Super admin:** tem o direito aos dois sem pagar e instala o módulo de cada um, como todo mundo; a fila não depende
  nem do catálogo (o app a dá a toda conta sem prazo), então um ambiente sem o produto não a tira dele.
- **Status line:** diferente dos dois, o Pro também a inclui. Vale pela conta (super admin, Pro ou o adicional) ou
  pela licença da máquina da janela (o Pro ou o adicional aplicado nela): é a linha dela em `ADICIONAIS_DO_APP`, com
  `pro` e `maquina` (`src/shared/adicionais.ts`). É adicional com repositório desde 30 dez 2026
  (`docs/guia/recursos.md`, "Adicional sem código de janela"): o cartão instala o módulo dela, e a linha de uso
  aparece embaixo das conversas da máquina em que ele está ligado. O que se vende é a linha e o tutorial Status
  line; a coleta na máquina (`statusline.sh`, o cache de limites, `/v1/meu-bot/status`) continua de todos, porque as
  Contas Claude e os avisos de limite dependem dela. Na compra de teste, o cartão "Status line" de Módulos passa de
  "Assinar · R$ 97/mês" para "Falta instalar", com o botão Instalar, sem reiniciar o app; com o módulo instalado na
  máquina, a linha aparece embaixo da conversa.
- **Mais contas do Claude** (`meu-bot-contas-claude`, 29 dez 2026): também do Pro (o teste grátis conta) e da licença da
  máquina, sem Ligar. A trava só existe onde ele está à venda no catálogo do canal: antes disso, tudo como era. No plano
  gratuito a pessoa usa só a conta dela. As que ela adiciona com o direito ficam marcadas (`doPlano`) e, quando o teste ou
  a assinatura acaba, são **pausadas** (saem do rodízio, com o login guardado); assinando, voltam sozinhas. As de antes da
  venda nunca são pausadas, e sempre sobra uma conta respondendo. Quem ajusta é o app, ao ler a lista
  (`agente/contas-claude-adicional.ts › ajustarAoPlano`): com o app fechado, a máquina segue como estava. O Claude Code
  Compartilhado não depende dele. Falta criar o produto na AbacatePay: até lá, "Em breve" no Marketplace. Na compra de
  teste: com uma conta gratuita, a segunda conta do Claude mostra a oferta e, paga, libera sem reiniciar o app.
- **Acesso pela web** (`meu-bot-acesso-web`, R$ 97, 29 dez 2026): vale só pela licença da **conta** e **o Pro não o inclui**
  (decisão do dono); o teste grátis também não. O super admin sempre tem. Depois de assinar, a pessoa liga em Módulos ›
  Acesso pela web. Quem confere é o app e, a cada conexão e a cada 10 min, o servidor (`remoto/acesso.ts › contaPodeUsar`):
  venceu, a página para. Falta criar o produto na AbacatePay: até lá, "Em breve" no Marketplace, e o cartão só aparece no
  app para o super admin. Na compra de teste: o cartão passa de "Assinar · R$ 97/mês" para "Permitir acesso pela web", sem
  reiniciar o app; com uma conta Pro sem o adicional, continua em "Assinar". Antes de vender em produção: separar a página
  num subdomínio (`docs/planos/acesso-pela-web.md` › Custo e riscos).
- **Esforço do Claude** (`meu-bot-esforco`, R$ 97, 29 dez 2026): o medidor de esforço da conversa (quanto o Claude pensa
  antes de responder). Vale pela licença da conta ou da máquina da janela, **o Pro não o inclui** e o teste grátis também
  não (decisão do dono: esforço alto gasta mais o limite de uso); o super admin sempre tem. É a linha dele em
  `ADICIONAIS_DO_APP`, com `maquina` e sem `pro` (`src/shared/adicionais.ts`), e adicional com repositório desde 30 dez
  2026 (`docs/guia/recursos.md`, "Adicional sem código de janela"): o cartão instala o módulo dele, e o medidor vale
  nas conversas da máquina em que ele está ligado. **A trava não espera a venda** (decisão do dono, 29 dez 2026): onde
  o adicional não vale (sem o direito, ou sem o módulo ligado na máquina) não há medidor (sem cadeado) e todo turno do
  app vai no esforço Baixo, esteja o produto no catálogo do canal ou não. O cartão de Módulos só aparece para quem o
  tem ("Falta instalar", Ligado ou Desligado) ou, com o produto à venda, como oferta; fora de venda, quem não o tem não
  vê cartão nenhum. Quem o tem e ainda não escolheu um nível numa máquina começa no Baixo, e o super admin no Máximo
  (`esforcoInicial`, em `src/shared/esforco-claude.ts`). Falta criar o produto na AbacatePay: até lá, "Em breve" no
  Marketplace, e quem deve ter o medidor sem pagar recebe a cortesia. Na compra de teste: com uma conta sem o
  adicional, a conversa não tem o medidor e o cartão mostra "Assinar · R$ 97/mês"; paga, o cartão passa a "Falta
  instalar", com o botão Instalar, sem reiniciar o app; com o módulo instalado na máquina, o medidor aparece no nível
  que a pessoa tinha escolhido (ou no Baixo, se nunca escolheu).
- **Tema pelo chat** (`meu-bot-tema`, R$ 97, 29 dez 2026): as cores, o contraste e a fonte do app, em Configurações ›
  Aparência. Vale pela licença da conta ou da máquina da janela, **o Pro não o inclui** e o teste grátis também não; o
  super admin sempre tem. Como os outros adicionais com repositório, **traz um módulo**, que mora no repositório dele
  (`meu-bot-modulos/meu-bot-tema`) e se instala pelo cartão: a seção de Configurações só aparece com ele ligado na
  máquina da janela. Ele não entra em `ADDONS_DA_CONTA`, porque a licença da máquina também precisa levá-lo: é por ela
  que o backend junta as regras do módulo às conversas. Publique o repositório antes do produto, senão "Instalar" não acha
  nada. Falta criar o produto na AbacatePay: até lá, "Em breve" no Marketplace, e o cartão de Módulos só aparece para
  quem já tem o adicional. Na compra de teste: o cartão passa de "Assinar · R$ 97/mês" para "Instalar"; instalado,
  Configurações › Aparência ganha o "Tema personalizado" sem reiniciar o app; com uma conta Pro sem o adicional, continua
  em "Assinar"; cancelada, o app volta ao tema dele e guarda o da pessoa.
- **Sugestões** (`meu-bot-sugestoes`, R$ 97, 29 dez 2026): quando falta uma decisão da pessoa, o agente mostra um cartão
  com opções para clicar, em cima da caixa de escrever (a `AskUserQuestion` do Claude Code, com a CLI em duas vias).
  Vale pela licença da conta ou da máquina da janela, **o Pro não o inclui** e o teste grátis também não; o super admin
  sempre tem. Como o Tema, **traz um módulo**, que mora no repositório dele (`meu-bot-modulos/meu-bot-sugestoes`) e se
  instala pelo cartão: é ele que liga o recurso em cada máquina. Diferente do Tema, entra em `ADDONS_DA_CONTA`: quem
  confere o direito é o app, a cada mensagem (cabeçalho `X-Meu-Bot-Perguntas`), porque em Este Mac a licença da conta
  não chega ao backend local; a compra não abre "Liberar na máquina". O repositório do módulo está no ar desde 29 dez
  2026 (marca `sugestoes-v0.1.0`): o "Instalar" do cartão abre a prévia de Meus módulos com ele. **À venda no staging**
  desde 29 dez 2026, com o produto do Modo Teste ("meu-bot Sugestões mensal"); falta a compra de teste e, depois dela, o
  produto de produção: até lá, em produção, "Em breve" no Marketplace, e o cartão de Módulos só aparece para quem já tem
  o adicional. Na compra de teste: o cartão passa de "Assinar · R$ 97/mês" para "Instalar"; com o módulo ligado, peça ao
  agente "me pergunte com opções qual cor eu prefiro" e o cartão aparece na conversa; com uma conta Pro sem o adicional,
  continua em "Assinar"; cancelada, o agente volta a perguntar em texto. A produção espera também a versão estável que
  tem o cartão de perguntas (o backend 1.18.56 chega às máquinas com ela).

## A compra de teste

No staging a loja está no Modo Teste: nenhum dinheiro de verdade passa. Com uma conta de teste:

1. Console de staging › Marketplace › o item › painel "Contratar" › "Assinar por R$ …/mês": abre a página da AbacatePay
   com o preço certo.
2. Pago, a AbacatePay devolve em `/account/marketplace?assinatura=paga&produto=<add-on>` com "Pagamento confirmado: o
   <Nome> está ativo nesta conta."; o cartão do item passa a "Você tem" ou "Falta liberar na máquina".
3. Console do admin › Suporte mostra o pedido "Liberar na máquina" do add-on. Ele fecha sozinho quando o app leva a
   licença da conta à máquina.
4. No app de teste do produto (`<app>-staging`), com essa conta: a tela de assinar some e o módulo abre.
5. "Sua assinatura" › "Cancelar": o add-on segue até o fim do período pago.

Qualquer passo que não der o esperado: pare, não crie o produto de produção, e corrija no staging primeiro.

## Depois de publicar

- A página do app (`agentesgrok.com/<app>`) não diz mais "fase de teste" e o Marketplace mostra o item com o preço.
- A estável do app sai junto com a estável do meu-bot (skill `aprovar-estavel`); até lá a página entrega o app de teste.
- A primeira compra de verdade: o pedido "Liberar na máquina" aparece em Suporte e fecha.
- O cartão do item no Project #6 vai para Arquivados.

## O que é só do dono

- O preço e a decisão de vender.
- Criar os dois produtos no painel da AbacatePay (o Claude não tem a chave da loja).
- Pagar a compra de teste no navegador.
- O "aprovado" da produção do site, para o commit que está no staging.

## Quando parar e avisar

- `npm test` do `conta-api` reprova a paridade: os dois ambientes diferem em algo além do `produto` (preço e rótulo têm
  de ser iguais) ou a exceção temporária venceu.
- A compra de teste não libera o módulo no app.
- A validade da exceção em `TEMPORARIAS` está chegando e o produto de produção não foi criado: decida com o dono
  (criar, tirar do staging ou renovar a validade com o motivo).
