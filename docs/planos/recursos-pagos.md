# Recursos pagos: o que o agente faz a mais, vendido por cima do Free

Plano em andamento (19 dez 2026). O primeiro item, o **Navegador do agente**, foi decidido pelo dono e está feito: veja
"Navegador do agente: o que foi feito". Os outros candidatos seguem em discussão. Este arquivo é o registro do desenho e das decisões;
o que entrar no código aponta para cá. O procedimento de venda é o de `docs/MARKETPLACE.md`, seção "Quando o item é um
adicional de outro app".

## De onde veio

O pedido foi deixar o meu-bot tão enxuto quanto o meu-bot-compartilhado. O compartilhado não tem código próprio: é o
meu-bot com a ficha `produto.json` (`semPaginas`, `tutoriais`, `maquinaFixa`). O caminho escolhido não foi copiar a
ficha, e sim transformar em adicional pago o que o agente faz a mais, deixando a tela de quem não paga mais limpa.

## O que já é pago hoje

O Pro (R$ 97/mês, `ABACATEPAY_PRECO_CENTAVOS` em `conta-api/wrangler.toml`) já trava quatro módulos
(`ProModule` em `src/renderer/lib/pro.ts`, pela `browserAccess`):

- Navegador (a aba e o agente navegando)
- CRM
- Conta Google (e, por ela, o E-mail)
- Computador (a tela da máquina ao vivo)

Catálogo de referência, nos dois ambientes: Modelo mais avançado R$ 97; Máquina extra R$ 97; Device extra e Usuário de
organização R$ 97 (era R$ 47 até 29 dez 2026); Claude Code Compartilhado R$ 249; Finanças, Vídeos e Módulos do Diego R$ 997.

## Candidatos

| Recurso | O que vira pago | Situação hoje |
|---|---|---|
| Navegador do agente | o agente navegando no chat (`agenteNavegador`) e no WhatsApp (`navegador-whatsapp*.ts`); a aba fica como está | no Pro, travado no app e na máquina |
| Computador | a tela da máquina ao vivo (ver e mexer, pelo noVNC) | no Pro, e avulso (`meu-bot-computador`, 19 dez 2026) |
| Google + E-mail | Conta Google e E-mail; Gmail, Agenda, planilhas e backup pelo agente | no Pro; saem juntas pelo `semPaginas` |
| Voz | voz "sempre" e escolha de voz | só nas máquinas OpenClaw (`docs/PRODUTO.md`, camada Evolução) |
| Grupos do WhatsApp | o agente respondendo em grupos | só nas máquinas OpenClaw |
| CRM | o CRM ligado às conversas | no Pro |

O Navegador não é só uma página: o login da Conta Google, o E-mail, a extensão do Gmail, o controle remoto e o agente
do WhatsApp dependem do motor de `src/main/navegador/` (perto de 2 mil linhas), e as skills `agendar-shorts` e
`pictory-mp3` também. O que se cobra é **o agente usar o navegador**, não a aba.

## Fica de fora, sempre

- A conversa, as Configurações, o Terminal e os guias de tutorial: o login do Claude Code passa por eles.
- O WhatsApp básico e o modo grátis: são a porta de entrada sem custo.
- A trava por remetente e o anti-loop: são proteção contra ban e abuso, e o `docs/PRODUTO.md` os põe como pré-requisito
  para abrir a camada Essencial a clientes.

## Achados que mudam o desenho

1. **A trava do Navegador do agente já mora na máquina.** No turno, `backend-colima/server.js` só liga o navegador
   (pelo chat e pelo WhatsApp), o Gmail e as Ferramentas com `licenca.proOk` em vigor; sem o Pro, registra no log e
   segue sem. Um adicional solto entra nesse mesmo ponto: `proOk(lic) || produtoOk(lic, '<add-on>')`.
2. **O `semPaginas` não esconde por assinatura.** Ele é da ficha, decidido quando o app é montado; no meu-bot é fixo e
   vazio (`CLIENT` em `src/main/app/variant-core.ts`). Sumir da lateral para quem não assinou pede código novo: a
   lateral perguntando à licença, com `paginaDoApp` (`src/shared/sem-paginas.ts`) como modelo.
   **Feito (19 dez 2026):** `src/shared/paginas-de-adicional.ts`. No meu-bot, Acervo, Conta Google, E-mail,
   Computador e Navegador só existem na janela de quem tem o adicional da página ou o Pro; o super admin vê as cinco;
   os derivados seguem a ficha. A diretriz está em `docs/PRODUTO.md`, "O que somos, o que não somos…".
3. **Voz e Grupos não existem na camada Essencial (Hermes).** Antes de virar adicional, precisam ser feitos lá; até
   então, "pagar por voz" é trocar de máquina.

## Preço (recomendação, a decidir)

Um item solto a R$ 97 custaria o mesmo que o Pro, que dá quatro deles juntos; um pacote de R$ 297 cobraria o triplo
do Pro pelo que ele já inclui. A recomendação:

- **O Pro continua sendo o pacote com tudo**, a R$ 97, e ganha Voz e Grupos quando existirem na camada Essencial.
- **Item solto a R$ 47** ("de R$ 97 por R$ 47", como o Device extra), para quem está no Free e quer só uma parte.
- **Ninguém perde nada**: nada sai do Pro. Se o dono decidir tirar algo do Pro, quem já assinava mantém para sempre.

## Decisões pendentes do dono

- [ ] Os recursos continuam no Pro (com venda solta a R$ 47 no Free) ou saem do Pro?
- [ ] Preço do item solto: R$ 47 em todos, ou R$ 97 nos maiores?
- [ ] Quem não assinou: cadeado na lateral (como o Fable) ou o item some e aparece só no Marketplace?
- [ ] Qual candidato vai primeiro (a sugestão é o Navegador do agente).

## Ordem, depois das decisões

1. Se houver adicional novo: `ADDONS` em `variant-core.ts` e `backend-colima/licenca.js`; a trava do turno em
   `server.js` e a do app (`browserAccess`, `src/renderer/lib/pro.ts`) passam a aceitar o Pro **ou** o adicional, com
   teste; ficha em `conta-api/src/marketplace-core.ts`; preço em `ABACATEPAY_ADDONS` do staging (o produto do Modo
   Teste da AbacatePay é o dono quem cria).
2. Atualizar as máquinas para o backend com a trava nova antes de pôr o item no catálogo.
3. Compra de teste no staging (`docs/MARKETPLACE.md`, passo 5).
4. Produção do site só com o "aprovado" do dono: o catálogo do ambiente é o que liga a trava, então nada some para
   ninguém antes disso.

## Navegador do agente: o que foi feito (19 dez 2026)

Decisão do dono: deixar o meu-bot tão enxuto quanto o Compartilhado, e a pessoa compra cada módulo conforme a
necessidade. O primeiro é o **Navegador do agente**, vendido avulso no Marketplace, R$ 97/mês, no meu-bot e no
Claude Code Compartilhado. Até o dono decidir se quem já paga o Pro continua com ele, vale **Pro OU o adicional OU
admin** (o super admin recebe o catálogo inteiro).

- **Nome do add-on:** `meu-bot-navegador` (`ADDON_NAVEGADOR`, `src/shared/sem-paginas.ts`), em `ADDONS` do app
  (`variant-core.ts`) e do backend (`licenca.js`).
- **Máquina (backend 1.18.27):** `licenca.navegadorOk` = Pro em vigor **ou** o add-on; o turno do chat e o do WhatsApp
  usam essa regra. Gmail, Ferramentas e CRM continuam só com o Pro.
- **App, main:** `assertNavegador` (`licenca/acesso.ts`) no abrir do Navegador e no 📱 do WhatsApp. Ligar o 🤖 numa
  máquina sem o lado do agente instala o MCP (`installNavegador`): o Compartilhado não tem o tutorial do Navegador.
- **App, janela:** `navegadorAccess` (`lib/pro.ts`) no lugar de `browserAccess` nas telas do Navegador. A ficha do
  Compartilhado continua com `"navegador"` em `semPaginas`; a cada licença lida, `paginasDaLicenca` (`renderer.ts`)
  tira a página do `semPaginas` da janela quando o add-on está liberado (`semPaginasComAddons`), e a linha volta à
  lateral. O controle externo e o `pagina_abrir` (main) ainda seguem só a ficha.
- **Site:** ficha `navegador-do-agente` no Marketplace e o produto em `ABACATEPAY_ADDONS` **só do staging**
  (`prod_LPpR3DYPwE1FSqsMDjHTBxF0`, `centavos: 9700`; exceção em `TEMPORARIAS_DO_REPO` até 31 jan 2027). A produção
  (`prod_XaWHjLg6GBs2GcJdggHQBGLZ`) vai numa PR à parte, depois da compra de teste e das máquinas no backend 1.18.27.
  Não é `ADICIONAIS`: compra-se sem nenhum outro add-on. Fica também em `ADDONS_SO_CORTESIA`: o super admin sempre o
  tem, mesmo com o catálogo do ambiente vazio.
- **Este Mac:** a licença é a da conta; o adicional vale lá também (`acessoModulos` no main e na janela).
- **Oferta:** o bloqueio do Navegador vende o Navegador do agente (ou o Pro) e o "Assinar pelo site" abre a página dele
  no Marketplace (`CAMINHO_NAVEGADOR_DO_AGENTE`).
- **Módulo do Compartilhado:** o `regras.md` do Claude Code deixa de mandar ignorar o navegador, e o módulo
  `navegador` (repositório meu-bot-compartilhado) dá as regras a quem tem o add-on e testa a máquina.

### Falta

1. Ver na tela: o Navegador voltar à lateral do app compartilhado com o add-on, e o agente navegar.
2. Compra de teste no staging (`docs/MARKETPLACE.md`, passo 5), depois a produção do site com o "aprovado" do dono.
3. Máquinas no backend 1.18.27 e app com esta versão.
4. Decisão do dono: quem já paga o Pro continua com o Navegador?

## Computador: o que foi feito (19 dez 2026)

- **Adicional `meu-bot-computador`** ("Computador", R$ 97/mês, `modulos: false`): libera a página Computador como o
  Pro. A regra é **Pro OU o adicional** (`computadorAccess` no renderer, `assertComputador` no main); quem paga o Pro
  não perde nada.
- **Sem trava no backend:** a tela vai do app à máquina pelo SSH (comando, scp e o forward do noVNC), sem passar pelo
  `server.js`. A máquina guarda o adicional na licença como qualquer `meu-bot-*` (`parseProdutos`); o backend
  (1.18.29) só o soma à cópia de `ADDONS`, que o teste `produtos-alinhados` compara com a do app.
- **Lateral:** a linha Computador só aparece com o acesso; o bloqueio vende o Computador e o botão leva a
  `/account/marketplace/computador`, não ao plano.
- **Compartilhado:** o Computador **não** volta pela licença (fora de `PAGINAS_DO_ADDON`): a máquina de lá é de todos, e
  mostrar a tela dela a cada participante é outra decisão.
- **Fora deste adicional:** o controle remoto do app (o MCP de Configurações) e a tela que o agente usa sozinho
  (`tela-agente.sh`) não eram do Pro e continuam como estão: travá-los tiraria algo de quem não paga.
- **Site:** ficha `computador`, produto do Modo Teste só no staging; a produção vai numa PR à parte, depois da compra de
  teste (exceção em `TEMPORARIAS_DO_REPO` até 31 jan 2027). Na vitrine, o Computador continua em `MODULOS_PREVISTOS`:
  o `comPrevistos` o tira sozinho onde o catálogo vende (o staging) e ele segue "Em breve" na produção.

## Google e E-mail: o que foi feito (19 dez 2026)

- **Adicional `meu-bot-google`** ("Google e E-mail", R$ 97/mês, `modulos: false`): libera, como o Pro, as páginas Conta
  Google e E-mail e o Gmail do agente. Regra **Pro OU o adicional** nas três camadas: `googleAccess` (renderer),
  `assertGoogle` (main: conectar, adotar a conta, os canais `gmail:*`, o 🤖 do Gmail e a ponte do agente em
  `gmail-api.ts`) e `licenca.googleOk` (backend 1.18.30, o Gmail do agente no turno). As Ferramentas e o CRM seguem só
  com o Pro.
- **Lateral:** as linhas Conta Google e E-mail passam a sumir sem acesso (antes ficavam à vista com a oferta); o
  bloqueio vende o Google e E-mail e leva a `/account/marketplace/google-e-email`.
- **Compartilhado:** fora de `PAGINAS_DO_ADDON`, como o Computador: a ficha de lá continua tirando as duas páginas.
- **Fora deste adicional, como antes:** Agenda e planilhas pelos canais `google-conta:agenda*`/`planilha*` e a cópia dos
  dados no Drive não tinham trava de plano; seguem iguais.
- **Site:** ficha `google-e-email`, produto do Modo Teste só no staging; a produção numa PR à parte (exceção em
  `TEMPORARIAS_DO_REPO` até 31 jan 2027). Na vitrine, segue em `MODULOS_PREVISTOS`, como o Computador: o `comPrevistos`
  o tira onde o catálogo vende.

## CRM: o que foi feito (19 dez 2026)

- **Adicional `meu-bot-crm-avulso`** ("CRM", R$ 97/mês, `modulos: false`). Não é `meu-bot-crm`: esse nome é do app
  antigo (que o meu-bot sucedeu, `SUCEDE`) e do add-on de antes de 22 out; está em `NAO_ADDON`, a máquina o descarta
  (`parseProdutos`) e só o usa para migrar licenças velhas (`legadoCrmContratado`).
- **Regra Pro OU o adicional:** `crmAccess`/`crmProprioOk` (renderer), `crmProprioOk`/`assertCrm` (main: `crm:*` e a
  configuração em `crm.ts`; `assertCrmProprio` segue pelo `crmProprioOk`), `crmOk` (API `/v1/crm/*` da máquina) e
  `crmProprio` em `crm/licenca-crm.mjs` (o job do WhatsApp). Backend 1.18.31.
- **Espelho em vigor:** o job do WhatsApp lê `licenca-vigor.json`, que antes só existia com o Pro da conta. Agora o
  espelho sai sempre que a licença da conta vale (o Pro ou só os add-ons dela), com a mesma validade cortada
  (`licencaEmVigor` devolve `exp` também quando a origem é a do admin; a cópia em `licenca-assinada-core.ts` acompanha).
- **Navegador:** o CRM não depende dele. O WhatsApp e o `crm.mjs` do agente rodam na máquina; só a extensão do Gmail
  mora no Navegador (que vem com o Navegador do agente ou o Pro). A ficha diz isso, e a vitrine deixou de mostrar
  "Exige o Navegador do agente".
- **Lateral:** o CRM não tem linha própria; ele mora no tutorial 18, no cartão de Módulos e no Navegador. O bloqueio
  do tutorial vende o CRM e leva a `/account/marketplace/crm`.

## Acervo: o que foi feito (19 dez 2026)

- **Adicional `meu-bot-acervo`** ("Acervo", `modulos: false`): libera, como o Pro, a página Acervo no meu-bot. É só a
  página (`ADICIONAL_DA_PAGINA`, `src/shared/paginas-de-adicional.ts`): as skills são do bot e continuam com ele; por
  isso não há trava no main nem no backend, só a lista de add-ons alinhada (backend 1.18.32).
- **À venda no staging (19 dez 2026):** R$ 97/mês, como os outros módulos. Produto do Modo Teste
  `prod_Qx0PCGaPB0BUt3GMBhFDADR0` só em `[env.staging.vars]` (exceção em `TEMPORARIAS_DO_REPO` até 31 jan 2027); o de
  produção (`prod_ypTC34cTG3ZNaqmjHCTSfhCG`) entra numa PR à parte, depois da compra de teste. Na vitrine é um Módulo e
  está em `MODULOS_PREVISTOS` ("Em breve" onde o catálogo ainda não o vende). Segue em `ADDONS_SO_CORTESIA`: o super
  admin sempre o tem.
- **Compartilhado:** em `PAGINAS_DO_ADDON`, como o Navegador: a ficha de lá tira o Acervo, e ele volta para quem tem o
  adicional ou o Pro (o super admin, pela cortesia). A regra é a da página (`acessoDaPagina`).

## Sugestões: o que foi feito (29 dez 2026)

- **Adicional `meu-bot-sugestoes`** ("Sugestões", `modulos: false`): o agente pergunta com opções para clicar, num
  cartão em cima da caixa de escrever (a ferramenta `AskUserQuestion` do Claude Code). Decisões do dono: módulo de
  repositório à parte, R$ 97/mês, só para quem assina (o Pro e o teste grátis não incluem; o super admin sempre tem), e
  o X do cartão pula a pergunta em vez de parar a resposta.
- **Duas travas.** O direito é da conta ou da licença da máquina e é o app que o confere a cada mensagem
  (`src/main/conversa/perguntas.ts`, no molde do Esforço do Claude); o módulo `sugestoes` (repositório
  meu-bot-sugestoes, importado em Meus módulos) é o que liga o recurso em cada máquina, pelo campo `perguntas` do
  `turno.json` (backend 1.18.56, `backend-colima/perguntas.js`). O contrato está em `docs/guia/modulos.md`.
- **Onde vale:** modos Agente e Planejar do Claude, na conversa do app no computador. Ficam para depois: responder
  pelo celular (Acesso pela web) e pelo WhatsApp, os outros agentes (Hermes, OpenClaw, Codex, Muse), os cartões de
  permissão e de aprovação de plano (o mesmo canal permite) e o Claude Code Compartilhado, onde o turno não pede o cartão.
- **No site:** a ficha (`FICHAS`), o "Em breve" a R$ 97 na prateleira Módulos (`IDS_DE_MODULO`, `MODULOS_PREVISTOS`), a
  cortesia (`ADDONS_SO_CORTESIA`) e `ADDONS_DA_CONTA`: a compra não abre "Liberar na máquina", porque quem confere o
  direito é o app. O passo a passo da venda está em `docs/MARKETPLACE.md`.
- **O módulo:** publicado em 29 dez 2026 em `meu-bot-modulos/meu-bot-sugestoes` (marca `sugestoes-v0.1.0`); o cartão
  de Módulos de quem tem o adicional oferece Instalar, que abre a prévia de Meus módulos com esse repositório.
- **A venda:** no staging desde 29 dez 2026, com o produto do Modo Teste (`ABACATEPAY_ADDONS` de `[env.staging.vars]`,
  exceção com validade em `TEMPORARIAS_DO_REPO`). No canal de teste, o cartão de Módulos de quem não tem o adicional
  passa a ser a oferta ("Assinar · R$ 97/mês").
- **Falta:** a compra de teste no staging e, depois dela, o produto de produção e a PR da produção, com a versão
  estável que tem o cartão de perguntas no ar.
