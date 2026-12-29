# conta-api

Um Worker só para a conta meu-bot: a API (`conta.agentesgrok.com`), a página de login (`auth.agentesgrok.com`) e o
console da conta (`console.agentesgrok.com/account/…`). O `wrangler.toml` descreve os dois ambientes (produção e
`--env staging`), os secrets e as vars; os comandos estão no `package.json` (`npm test`, `npm run dev`, `migrar`).

Publicar é pelo `scripts/site-publicar.mjs` da raiz (skill `publicar-site`), na ordem main → staging → produção: o
staging recebe a main sozinho (agente da release) e a produção só recebe o commit que está no staging e foi aprovado
(`--aprovar <sha>`, depois `--producao`). O `/health` de cada ambiente diz o `commit` publicado. `npm run deploy` e
`deploy:staging` recusam de propósito: um `wrangler deploy` à mão sobe sem o commit e fura essa ordem. As vars dos dois
ambientes têm de ser iguais, fora as exceções escritas (com motivo) em `tests/paridade-ambientes.test.mjs`.

## Chave Web do Firebase (projeto `meu-bot-conta`)

A chave em `FIREBASE_API_KEY` (a "Browser key (auto created by Firebase)" do Google Cloud) é **pública por desenho**:
ela vai para o navegador em `/config.js` e a página de login a usa para falar com o Firebase Auth. O que a protege
não é o segredo, e sim a restrição no Google Cloud (APIs e serviços › Credenciais), aplicada em 7 nov 2026:

- **Referers aceitos:** `auth.agentesgrok.com`, `auth-staging.agentesgrok.com`, `meu-bot-conta.firebaseapp.com`,
  `meu-bot-conta.web.app` e `localhost`.
- **APIs aceitas:** só Identity Toolkit e Token Service (antes aceitava 27 APIs de qualquer origem).

Com isso, a chave sem referer ou com referer de outro site recebe 403; da página de login, 200. O app desktop nunca
chama o Firebase: o login acontece na página do navegador e volta ao app por deep link, então a restrição não muda
nada do fluxo da conta.

O que isso exige de quem mexer aqui:

- **Domínio de login novo** (outra variante, outro ambiente): acrescente o referer na restrição *antes* de publicar;
  sem ele, a página abre, mas o login responde 403.
- **Chave recriada ou "renovada" no console do Firebase:** ela nasce sem restrição; aplique a mesma lista de novo e
  troque o valor nas vars dos dois ambientes.
- **Alerta de "secret exposto" do GitHub apontando para esta chave:** é falso positivo (chave Web, restrita); feche
  com essa justificativa, como foi feito no fork `box-grok/meu-bot`.
- Se o Google recusar a mudança alegando "uso de outra API nos últimos 7 dias", confira se foi um teste seu (um
  `curl` de geocoding, por exemplo) e aplique com o override.
- **O Worker também usa a chave**, em `POST /conta/senha` (`accounts:sendOobCode`, o e-mail de criar/redefinir senha):
  como a restrição é por referer, esse `fetch` manda `Referer: https://<FIREBASE_AUTH_DOMAIN>/`. Se a lista de referers
  mudar, esse host precisa continuar nela.
- **Senha** (console › Perfil › Login e segurança › "Criar senha") exige o provedor **E-mail/senha** ativado em
  Authentication › Sign-in method do projeto; sem ele o Firebase responde `OPERATION_NOT_ALLOWED` e o console avisa.
- **O super admin define a senha de alguém** (console › Plano › Mudar › Senha) pela conta de serviço do projeto
  (`firebase-adminsdk-fbsvc@meu-bot-conta.iam.gserviceaccount.com`): o JSON da chave fica no secret
  `FIREBASE_ADMIN_SA` (staging e produção), nunca no repositório. A organização agentesgrok.com proíbe criar chaves
  de conta de serviço; no projeto `meu-bot-conta` as duas restrições (`iam.disableServiceAccountKeyCreation` e
  `iam.managed.disableServiceAccountKeyCreation`) foram sobrescritas para "não aplicada" em 7 nov 2026, só para
  esse projeto. Para trocar a chave: IAM › Contas de serviço › firebase-adminsdk › Chaves › Adicionar chave (JSON),
  `wrangler secret put FIREBASE_ADMIN_SA [--env staging] < arquivo.json`, apagar o arquivo e a chave antiga.
- **Passkey** (console › Perfil › Login e segurança › "Criar passkey"; página de login › "Entrar com passkey") não passa
  pelo Firebase, que não tem passkey: é WebAuthn conferido no próprio Worker (`src/passkey-core.ts`,
  `src/rotas/passkeys.ts`, tabelas `passkeys` e `passkey_desafios`). A pessoa cria a passkey já logada; no login, o
  aparelho assina um desafio de uso único (5 min) e a API confere origem, RP, verificação da pessoa, assinatura e
  contador, e devolve o mesmo código de uso único do `POST /sessao`. `PASSKEY_RP_ID` (`wrangler.toml`) é o domínio
  de que login e console são subdomínios; vazio desliga (rotas 503, botões escondidos). Não há atestado: a chave vale
  pela sessão de quem a cadastrou. Remover a passkey no console só a invalida na conta; no aparelho, a pessoa apaga
  no gerenciador de senhas.

## Organizações (molde Rambox Enterprise)

`console.agentesgrok.com/organizations/<slug>/members` e `/settings`. Cria uma organização quem tem o Pro valendo (o teste grátis não cria), uma por conta; o admin sobe esse número no editor de licença (`licencas.org_limit`) e o super admin não tem limite (`podeCriarOrg`, `sessao-core.ts`). `GET /conta` entrega `orgCriar` com o motivo quando não dá. Quem pode, cria uma organização (`POST /orgs`
`{nome, slug}`) e vira a **dona**; convida por e-mail (`POST /orgs/:slug/membros` `{email, papel: admin|membro}`). Não há
envio de e-mail: o convite é o e-mail cadastrado, e o console dá o link para a pessoa; quando aquele e-mail entra (Google
ou link por e-mail), `aceitarConvites` no `POST /sessao` liga a conta e o membro vira ativo. Papéis: dona (tudo, inclusive
apagar e promover), admin (convida, remove e muda entre admin↔membro), membro (vê). A organização precisa de pelo menos
uma dona; uma dona não apaga a própria conta (`DELETE /conta` → 403) sem passar o bastão. **Usuários** (assentos: ativos +
convidados) começam em 1, a dona. Cada usuário a mais é uma unidade extra paga (`extra-assento`: `extras_pagos` com o
`org_id` da organização; quem paga é a conta de quem comprou, dona ou admin), e o super admin dá cortesias na coluna
`assentos` (`PATCH /admin/orgs/:slug` `{assentos}`). O número em vigor é `assentosDaOrg` (inclusos + pagos em dia); o usuário
coberto por uma vaga recebe o Pro pela organização enquanto a dona tiver o Pro valendo (`coberturaDaOrg`,
`licencaComProDaOrg`: só o plano, até o prazo da dona; cobertos são os que entraram primeiro), e `GET /conta` diz de
onde ele vem em `proPelaOrg`; `dominio_email` restringe os
convites a um domínio. Quem não é membro recebe 404 em tudo (a organização não existe para quem está fora); o super admin
vê todas (`GET /admin/visao` → `orgs`; console › Todas as organizações). Slugs seguem `SLUG_RE` e a lista
`SLUGS_RESERVADOS` (hosts nossos, `www`, `api`…), porque na próxima versão `<slug>.agentesgrok.com` abre o console da
organização (`slugDoHost` já existe; falta o registro `*` no DNS e a rota curinga). Apagar é soft delete: o slug vira
`apagada:<id>:<slug>` e continua reservado. Depois: times com permissões por área, login com a cara da empresa, plano
Enterprise com assentos cobrados.

## Analytics (Google Analytics 4 no site, na página de login e no console)

`GA_ID` (`wrangler.toml`, por ambiente) é o ID de métricas do fluxo Web (`G-…`). Uma propriedade por ambiente:
produção = **meu-bot-conta** (propriedade 563124986, `G-12CJ787RGJ`, criada pelo Firebase, conta box@agentesgrok.com); staging =
a propriedade **485491921** da conta "AgentesGrokStaging" (`G-FCKW62SB1K`, fluxo "agentesgrok-site-staging"). Vazio desliga tudo. A var
aceita vários IDs separados por vírgula, mas dois containers do Google na mesma página duplicam o `page_view` (o segundo
ignora `send_page_view: false`): deixe um por ambiente. O Worker põe a lista no `/config.js` de cada host
(`ga`) e libera na CSP de cada host os domínios da tag (`googletagmanager.com`, `google-analytics.com`,
`analytics.google.com`) **só** quando há ID (`src/analytics-core.ts`). No site, a CSP libera também a medição de
conversão do Google Ads (`CSP_ADS`: `/ccm/` e o cookie de atribuição) e continua bloqueando os envios de remarketing. As páginas carregam `public/analytics.js` logo
depois de `/config.js`; ele expõe `window.meuBotGa = { pagina, evento }` e, sem ID, as duas funções não fazem nada.

Regras: `send_page_view: false` em todo `config` e `page_view` à mão com `page_location = origem + caminho` (sem query
nem fragmento: o console recebe `#code&verifier`, o login tem `?state&challenge`); o caminho de uma organização vai
anonimizado (`/organizations/_/members`); nenhum parâmetro leva e-mail, nome, slug, código, token ou id de conta; sem
sinais de anúncios (`allow_google_signals: false`); todo evento leva `ambiente` (`staging` | `producao`) e, em staging,
o `config` tem `debug_mode` (os eventos aparecem no DebugView do Analytics na hora). O evento sai sempre **antes** da
linha que navega (deep link, `location.replace` para o console, redirecionamento do download). Não há aviso de cookies
nesta versão: o rodapé do site diz que medimos visitas sem anúncios e sem dados pessoais.

| Página | Evento | Parâmetros (listas fechadas) |
|---|---|---|
| site | `page_view` | `page_location` limpo |
| site | `baixar_mac` | `origem`: qual botão levou à /obrigado (`hero`, `teste`, `final`, `fixo`, `baixar`, `perguntas`, `grok-whatsapp-topo`…; staging: `beta`). Não é evento principal: o download é o `download_iniciado` |
| site | `plano_interesse` | `plano`: `chip-coflow` (R$ 97/mês), `proprio-chip` (cotação), `promo-primeiro-mes` (página /promocao); os botões levam ao console da conta |
| site | `link_celular` | `via`: `whatsapp`, `email` (no celular, o download vira "mandar o link para o meu Mac") |
| site | `lista_windows` | visitante de Windows pediu para ser avisado: `via`: `whatsapp` (abriu a conversa com a Coflow), `formulario` (gravou o contato em `lista_espera`); `origem`: `hero`, `final`, `fixo`, `obrigado` |
| site | `windows_sem_download` | a /obrigado foi aberta no Windows: mostrou a versão de teste e o convite da lista em vez de baixar o `.dmg` |
| site | `pagina_windows` | visitante de Windows clicou em "Baixar para Windows" e foi à /baixar-windows; `origem`: `hero`, `topo`, `final`, `fixo`, `obrigado`. O download em si é o `baixar_windows`, na página |
| site | `falar_whatsapp` | `origem`: `flutuante`… (botão "Falar no WhatsApp") |
| site | `download_iniciado` | `versao` (da release) |
| site | `download_repetido` | `versao`: clique em "use este link" na /obrigado (não conta como conversão) |
| login | `page_view` | `tipo`: `app`, `console`, `sem-app`, `org-pergunta`, `org-nao-achada`, `org-redirect` |
| login | `login_iniciado`, `login_concluido` | `metodo`: `google`, `lembrado`, `senha`, `link`, `passkey`; `destino`: `app`, `console`; `org: true` na página da organização |
| login | `login_falhou` | `motivo`: `popup-fechado`, `google`, `senha`, `muitas-tentativas`, `sem-conta`, `link-invalido`, `passkey`, `passkey-cancelada`, `api`, `sessao-vencida`, `outro`; `metodo`; `destino` |
| login | `link_enviado`, `senha_recuperar` | `destino` |
| login | `app_aberto` | `repeticao`: `false` (automático), `true` (botão "Abrir o meu-bot") |
| login | `sem_app_visto` | `acao`: `visto`, `baixar`, `console`, `signup` |
| login | `login_org_visto`, `login_org_perguntado` | `com_slug`, `achada` |
| cadastro | `cadastro_iniciado`, `cadastro_concluido`, `cadastro_conta_existente`, `cadastro_falhou` | `cadastro_concluido` sai no /signup e também no login, quando a conta Firebase nasce ali (`via: login`, `metodo`: `google`, `link`); no /signup com Google, conta que já existia sai como `cadastro_conta_existente` (não conta como conversão); `metodo`: `senha`, `google`; `motivo`: `senha-curta`, `email-em-uso`, `senha-fraca`, `email-invalido`, `popup-fechado`, `google`, `outro` |
| site, console | `view_item_list`, `select_item`, `view_item` | Marketplace: a vitrine vista (`item_list_id: marketplace`, `items`), o clique num cartão e a página de um item vista (`value`, `currency: BRL`). `items[].item_id` é `<id>-mensal` (`pro-mensal`, `meu-bot-finance-mensal`, `extra-maquina-mensal`), o mesmo do `purchase` |
| site | `marketplace_contratar` | clique em "Contratar pelo console" na página pública de um item (`items`) |
| console | `checkout_iniciado` | `plano`: `chip-coflow` (o Pro), ou o nome técnico do add-on ou da unidade extra (`meu-bot-finance`, `extra-maquina`); `promo: primeiro-mes` na promoção. Clique em "Assinar", antes de ir à AbacatePay |
| console | `checkout_iniciado` com `plano: extra-assento` | a dona ou um admin tocou em "Adicionar um usuário" na página de membros da organização; o `purchase` sai com `item_id: extra-assento-mensal` |
| servidor | `purchase`, `assinatura_renovada` | Measurement Protocol, no client_id/session_id do console guardado no checkout: `transaction_id` (id do pagamento), `value`, `currency: BRL`, `items`. `purchase` só na primeira cobrança (é o que o Google Ads importa); renovações vão como `assinatura_renovada` |
| console | `page_view` | `secao` (`overview`, `plan`, `org`, `entrada`…), caminho anonimizado |
| console | `console_entrada`, `console_saida` | `via`: `app`, `login`; `admin` |
| console | `org_criada`, `org_apagada`, `convite_enviado`, `membro_removido` | `papel`, `status`, `eu` |
| console | `plano_alterado`, `perfil_salvo`, `dados_uso_alterado`, `senha_pedida`, `passkey_criada`, `passkey_removida`, `conta_apagada` | `plan`, `status`, `ligado` |
| todas | `click`, `scroll`, `file_download`, `form_start`, `form_submit` | medição otimizada do GA4 (automática) |

Campanha: o `page_location` leva só as chaves de `CHAVES_CAMPANHA` (`src/analytics-core.ts`: `utm_*`, `gclid`, `gbraid`,
`wbraid`); o resto da query e o fragmento nunca vão. Assim o clique de um anúncio chega ao GA4 com a campanha.

**Marketplace.** O que se contrata além do teste: o Pro, os apps (add-ons) e as unidades extras. O texto de cada item
é a ficha em `src/marketplace-core.ts` (um dono só); o preço e o que está à venda vêm do catálogo do ambiente
(`ABACATEPAY_PRODUTO`, `ABACATEPAY_ADDONS`, `ABACATEPAY_EXTRAS`), então item sem produto no ambiente não aparece. No
console é a seção `/account/marketplace`; no site, `/marketplace` e `/marketplace/<slug>`, montadas no Worker a partir
de `public/site/marketplace.html` (`src/marketplace-pagina.ts`), com `Product` e `Offer` nos dados estruturados, e
presentes no `sitemap.xml` e no `llms.txt`. Item novo: produto na AbacatePay (Modo Teste e produção), entrada no
catálogo dos dois ambientes e ficha; o teste `marketplace-core.test.mjs` recusa item de catálogo sem ficha. O passo a
passo de um app dedicado, do preço à produção, é o checklist de [`docs/MARKETPLACE.md`](../docs/MARKETPLACE.md).

**Cortesia paga.** A página de vendas do Claude Code Compartilhado (fora deste repositório) vende "3 dias por R$ 3,00".
O botão dela abre `/cortesia` no site (`public/site/cortesia.html`, montada por `src/cortesia-paga-pagina.ts` com o
preço e os dias de `ABACATEPAY_CORTESIA_PAGA`: `{produto, addon, dias, centavos}` e os opcionais `descontoPix` e
`obrigado`; aceita `?email=` para vir preenchida). A pessoa digita o e-mail da conta Google, e `POST /cortesia/checkout`
(`src/rotas/cortesia-paga.ts`, mesma origem, limite por IP) cria na AbacatePay um checkout só para ela, com o nosso
`externalId`, guardado com o e-mail em `cortesia_paga_pedidos`. Quando o `checkout.completed` volta, o webhook acha o
e-mail pelo `externalId` (`compraDeCortesia`, `src/cortesia-paga-core.ts`) e grava a cortesia do add-on na conta dele
(`src/cortesia-paga-db.ts`, tabela `cortesias_pagas`). Os dias contam da liberação. Quem pagou antes de ter conta
ganha no primeiro login com aquele e-mail (`POST /sessao`), até 30 dias depois; a auditoria `cortesia-paga.pendente`
guarda o e-mail, e é por ela que o admin acha quem digitou um e-mail diferente do da conta (aí a cortesia é dada à
mão, em "Dar cortesia"). Uma por pessoa: quem já usou, quem já pagou e ainda não entrou e quem já assina o add-on são
avisados na página, antes de pagar, com a mesma frase nos três casos (a rota não tem login; o motivo fica no log). Valor abaixo do combinado não libera, vira revisão: pedido `pagamento.revisar` na
conta do e-mail, quando ela existe, e auditoria sempre. **O link de pagamento fixo da AbacatePay não libera
sozinho**: o aviso de cada venda dele chega com `status: "ACTIVE"`, `paidAmount: null` e `customer` vazio (só o nome e
o CPF de quem pagou o Pix), então não há como saber de quem é. A venda por ele vira revisão ("venda pelo link fixo,
que não diz quem pagou") e o admin libera à mão, achando o comprador no painel da AbacatePay. **Avisos do fim**
(`src/cortesia-paga-aviso-core.ts`): quem comprou recebe dois recados no app, criados em `GET /conta/recados` (o site
não tem tarefa agendada: o aviso nasce quando o app da pessoa busca os recados): nas últimas 24 h, "Sua cortesia…
acaba em DD/MM, às HH:MM (horário de Brasília)"; depois do fim, por até 7 dias, "Sua cortesia… acabou". Os dois têm o
botão "Assinar por R$ 249/mês" (o preço do catálogo), que abre a página do item no Marketplace do console. Um aviso
substitui o anterior, o mesmo fim não avisa duas vezes (`cortesias_pagas.avisada_vespera` / `avisada_fim`), quem
assina deixa de ver o aviso, e quem desligou os recados de oferta não recebe.

**A segunda oferta: a primeira semana do meu-bot-video.** O mesmo caminho vende 7 dias do Vídeos por R$ 97,00 (R$ 96,03
no Pix): `ABACATEPAY_CORTESIA_PAGA_VIDEO`, no mesmo formato, e a página `/cortesia/videos`, do mesmo modelo. As ofertas
e as páginas delas estão em `OFERTAS_DE_CORTESIA` (`src/cortesia-paga-core.ts`). A página manda `oferta: "videos"` no
`POST /cortesia/checkout` (sem o campo, vale a do Compartilhado) e o webhook reconhece a oferta pelo produto do
checkout; pedido de um add-on com o checkout de outro vai para a revisão. O "uma por pessoa" e os avisos do fim são por
add-on. Com a variável vazia, `/cortesia/videos` é a 404 do site e `/lp-meu-bot-video` vende só a assinatura.

**Código por visita (lead do WhatsApp).** Na home, todo botão de WhatsApp para o nosso número leva no fim da mensagem
pronta um código de seis símbolos ("cód: ABC234"), um por aba. No clique, o site grava o código por `POST /lead-ref`
(host do site, sem login, limite por IP; `src/rotas/leads.ts`, regras em `src/lead-core.ts`, tabela `lead_ref`,
migração 0014) com o botão, a campanha, o clique do anúncio e o client_id/session_id do GA4. Quem atende usa a API com
`Authorization: Bearer <LEADS_TOKEN>` (secret, 32+ caracteres; sem ele as rotas respondem 503):
`GET /leads/<código>` devolve a campanha, e `POST /leads/<código>/qualificar` marca o lead e manda `qualify_lead` ao
GA4 pelo Measurement Protocol, uma vez por código. A resposta diz o que houve em `analytics`: `enviado`, `em-andamento` (outra chamada está
enviando agora), `sem-visita`
(a pessoa bloqueou o Analytics), `desligado` (sem `GA_ID` ou `GA_MP_SECRET`) ou `recusado`. Depois de um
`recusado`, chamar de novo reenvia; depois de um `enviado`, não conta outra vez. Para o Ads contar,
`qualify_lead` precisa ser evento principal na propriedade e conversão importada na conta do Ads.

**Lista de espera (Windows).** A rede de Pesquisa do Google Ads não separa Mac de Windows no computador. Quem chega de
Windows não recebe o download do Mac: o botão principal leva à /baixar-windows (versão de teste, cliente de máquina
remota; evento `pagina_windows`, desde 25 nov 2026) e, como segunda saída, vê "Avise-me da versão que roda no próprio
Windows" (WhatsApp da Coflow) e um campo de e-mail ou WhatsApp, gravado por `POST /lista-espera` (host do site, sem login, limite por IP; `src/rotas/lista.ts`, regras em
`src/lista-core.ts`, tabela `lista_espera`, migração 0009). O super admin vê e copia os contatos em console ›
Assinaturas › Lista de espera. `lista_windows`, `pagina_windows` e `baixar_windows` **não** devem virar conversão de lance no Ads (o Google
otimizaria para Windows); no GA4 serve só para medir quanto do tráfego pago é Windows.

O que o Analytics não faz sozinho, na propriedade (Administrador): eventos principais (`download_iniciado`,
`login_concluido`, `cadastro_concluido`, `org_criada`, depois de aparecerem na lista de eventos; `baixar_mac` não);
dimensões personalizadas de evento para cada parâmetro acima (senão não aparecem nos relatórios); retenção de dados em
14 meses; sinais do Google desligados; encobrir dados com as chaves `code, state, verifier, challenge, retorno, oobCode,
apiKey`; referências indesejadas `accounts.google.com`, `*.firebaseapp.com`; URL do fluxo (`https://agentesgrok.com` na de
produção, `https://site-staging.agentesgrok.com` na de staging); fuso horário de Brasília e moeda BRL. Conferir cada
evento em staging pelo DebugView antes de publicar em produção; a mesma configuração vale nas duas propriedades.

Feito em 9 nov 2026 nas duas propriedades, pelo Navegador do meu-bot: fuso (São Paulo) e moeda, URL do fluxo, medição
otimizada ligada **sem** "alterações de página por histórico do navegador" (o console mede as seções à mão; ligada, a tag
mandaria um page_view duplicado a cada pushState), sinais do Google desligados, retenção de 14 meses, encobrir dados
com as 7 chaves, e as 20 dimensões personalizadas de evento. As **referências indesejadas** (`accounts.google.com`,
`*.firebaseapp.com`) ficam no código: o `analytics.js` manda `ignore_referrer` e não manda `page_referrer` quando a
visita volta do login (`HOSTS_LOGIN`, `veioDoLogin` em `src/analytics-core.ts`), porque a tela do GA4 abre fora do
Navegador. Ficaram à mão, no Analytics, os **eventos principais** (Administrador › Eventos › estrela em
`download_iniciado`, `login_concluido`, `cadastro_concluido`, `org_criada`, sem `baixar_mac` desde 12 nov, que só aparecem na lista até
24 h depois do primeiro disparo).

**page_view duplicado em produção.** A tag da propriedade meu-bot-conta manda um `page_view` automático com a URL real
a cada carregamento, ignorando `send_page_view: false`, o `set` de `page_location` e a troca da URL durante o
carregamento (testado em staging apontado para ela; a de staging não faz isso). O nosso `page_view` leva `manual: true`,
e na propriedade existe a regra Administrador › Fluxo › Modificar eventos "page_view automático da tag vira
page_view_tag" (`event_name` igual a `page_view` e `manual` não é igual a `true` → `event_name = page_view_tag`), que
tira o automático da métrica de visualizações. O fragmento (`#code&verifier`) nunca vai no pedido; as chaves da query
são encobertas. Se um dia a tag passar a respeitar o `send_page_view`, a regra simplesmente deixa de casar.

## Assinatura do Pro (AbacatePay)

O console › Plano mostra "Assinar por R$ 97/mês" quando o Worker tem `ABACATEPAY_KEY`, `ABACATEPAY_WEBHOOK_SECRET` e
`ABACATEPAY_PRODUTO`. O fluxo (código em `src/rotas/pagamentos.ts`, regras testadas em `src/pagamento-core.ts`):

1. `POST /conta/assinatura` cria um checkout de assinatura na AbacatePay com `externalId = mb_<uuid>` e guarda, em
   `pagamento_checkouts`, a conta e o client_id/session_id do GA4. Devolve a `url`; o console vai para lá.
2. A AbacatePay chama `POST /pagamentos/abacatepay` (webhook v2). O Worker confere o secret (`X-Webhook-Secret`) e a
   assinatura HMAC-SHA256 do corpo bruto (`X-Webhook-Signature`), grava o `id` do evento em `webhook_eventos` (repetido
   = 200 sem processar) e decide:
   - `subscription.completed` / `subscription.renewed` pagos e com valor ≥ `ABACATEPAY_PRECO_CENTAVOS`: Pro ativo, mensal,
     até um mês de calendário + 3 dias (nunca encurta). Cada pagamento entra uma vez em `pagamentos`. A compra vai ao
     GA4 se houver `GA_MP_SECRET` e client_id.
   - `checkout.completed` é ignorado (é o mesmo pagamento da assinatura).
   - `subscription.cancelled`: a assinatura vira `CANCELLED`; o Pro segue até o fim do mês pago.
   - Reembolso, disputa, valor abaixo do preço ou externalId estranho: pedido `pagamento.revisar` para o admin
     (console › Suporte). Ninguém perde o Pro automaticamente.
   - Produção ignora eventos do Modo Teste (`devMode: true`), e o staging ignora eventos reais.

**Cancelar pela própria pessoa.** Em console › Plano › Suas assinaturas, cada assinatura ativa tem "Cancelar", com
confirmação na linha. `POST /conta/assinatura/cancelar` (`{id: "subs_…"}`) só aceita assinatura `ACTIVE` da conta logada,
chama `POST /v2/subscriptions/cancel` na AbacatePay e marca `CANCELLED`; o Pro (ou o add-on) segue até o fim do período
pago, igual ao webhook `subscription.cancelled`. **A chave `ABACATEPAY_KEY` precisa também do escopo
`SUBSCRIPTION:DELETE`**; sem ele a rota responde "fale com o suporte" e nada muda.

**Apps vendidos à parte (add-ons).** Cada app com preço próprio (o primeiro é o Finanças, `meu-bot-finance`) é uma
assinatura mensal separada do Pro. O catálogo fica em `ABACATEPAY_ADDONS` (`wrangler.toml`, por ambiente):
`{"meu-bot-finance":{"produto":"prod_...","centavos":99700,"rotulo":"Finanças"}}`. O console › Plano mostra um "Assinar"
por app e `POST /conta/assinatura` recebe `{produto}`. A cobrança paga grava o prazo em `addons_pagos`
(`0007_addons_pagos.sql`); a licença que o app e o console recebem é a gravada mais os add-ons pagos em dia
(`licencaComAddons`), e quem paga um add-on com o Pro ou o teste vencidos recebe o plano grátis com o add-on, não uma
licença vencida. Os add-ons que o admin concede continuam em `licencas.produtos`, sem prazo próprio.

**Quem paga o quê.** O super admin vê em console › Assinaturas cada assinatura (produto, situação, valor, prazo), os
últimos pagamentos e os totais em dia; o `GET /admin/visao` só devolve `vendas` a ele. Cada primeira cobrança paga abre
um pedido "Liberar na máquina" em Suporte, que fecha sozinho quando a pessoa aplica a licença na máquina dela (abaixo).

**A licença da conta numa máquina.** O app da própria pessoa leva a licença da conta a uma máquina por SSH, sem o admin:
`POST /conta/maquinas {id, apelido}` vincula a máquina (`id` é o uuid do `maquina.json` dela) e devolve o
`licenca-conta.json` assinado com Ed25519 (`licenca-core.ts`), que o app grava lá e o backend da máquina confere com a
chave pública que já carrega. Vale 30 dias; `POST /conta/maquinas/:id/licenca` emite de novo (o app renova sozinho).
Cada conta leva a licença a `licencas.maquina_limit` máquinas ao mesmo tempo (1; o admin sobe com `maquinaLimit` no
`PATCH /admin/contas/:id/licenca`), e isso é outro número, não o limite de devices. `DELETE /conta/maquinas/:id` tira:
com `{apagada: true}` (o app apagou o arquivo de lá) a vaga abre na hora, até 3 vezes em 30 dias; sem isso (pelo
console) a vaga só abre quando a última emissão vencer, para uma assinatura não servir várias máquinas alternando o
vínculo. O `licenca.json` que o admin grava continua valendo: a máquina tem Pro se um dos dois der. Liga só com o secret
`LICENCA_PRIVATE_KEY` (`npm run chave-licenca -- --copiar` na raiz, depois `wrangler secret put LICENCA_PRIVATE_KEY`,
por ambiente); sem ele as três rotas respondem 503.

Ligar num ambiente (o staging usa a loja no Modo Teste):

```bash
npx wrangler d1 migrations apply conta-staging --env staging --remote   # 0006_pagamentos.sql
npx wrangler secret put ABACATEPAY_KEY --env staging                     # chave com SUBSCRIPTION:CREATE e SUBSCRIPTION:DELETE
npx wrangler secret put ABACATEPAY_WEBHOOK_SECRET --env staging          # o mesmo secret do webhook no dashboard
npx wrangler secret put GA_MP_SECRET --env staging                       # GA4 › fluxo Web › Measurement Protocol
```

No dashboard da AbacatePay: produto de assinatura mensal (o `prod_...` vai em `ABACATEPAY_PRODUTO`, `wrangler.toml`) e
um webhook v2 para `https://conta[-staging].agentesgrok.com/pagamentos/abacatepay` com os eventos
`subscription.completed`, `subscription.renewed`, `subscription.cancelled`, `subscription.payment_failed`,
`checkout.refunded`, `checkout.disputed` e `checkout.lost`.

## Acesso pela web (a sala que liga o celular ao computador)

O plano está em `docs/planos/acesso-pela-web.md`. O servidor só repassa: o conteúdo chega cifrado entre o navegador e o
app (`src/shared/acesso-web-cripto.ts`), e a sala não o lê, não o guarda e não o põe no log.

- `POST /conta/remoto/passe` (Bearer) `{device, app, papel}`: um passe de uso único, de 60 s. Só para computador da
  própria conta, liberado, com o adicional `meu-bot-acesso-web` em dia ou de super admin. O Pro não inclui. O papel
  `computador` só sai para a sessão daquele computador.
- `GET /conta/remoto/computadores` (Bearer): os computadores que já ligaram o acesso e, de cada app, se está no ar ou
  quando foi visto. Sem o adicional, `liberado: false`.
- `POST /conta/remoto/registro` (Bearer do computador): ligar, desligar, aprovar e remover, para a auditoria.
- `GET /remoto/ws`: o WebSocket. O passe vai no subprotocolo (`meu-bot-remoto.v1, passe.<jwt>`), nunca na URL. O papel
  `navegador` só entra vindo do console (`CONSOLE_ORIGIN`).
- A sala (`src/remoto/sala.ts`) é um Durable Object por conta e computador, com hibernação: conexão parada não é cobrada
  por tempo. Limites em `remoto-core.ts`: 5 navegadores, 64 mil caracteres por pacote e um teto de pacotes por minuto.
- A cada 10 min ela confere de novo a conta, o computador e a assinatura. Tirar o computador da conta (ou apagar a
  conta) derruba tudo na hora.
- Fechamentos: 4000 (outra conexão tomou o lugar), 4003 (sem acesso), 4008 (pacotes demais), 4009 (fora do formato).
  Antes de fechar vai um `{"t":"fim","codigo":…}`, porque o evento de fechamento pode demorar a chegar.

A página do celular é `public/remoto/`, servida em `/remoto` no endereço do console, com o login dele e uma CSP mais
dura (sem Analytics e sem imagem de fora). `cripto.js` e `vendor/` são gerados: depois de mudar
`src/shared/acesso-web-cripto.ts` ou atualizar o marked e o DOMPurify, rode `node scripts/remoto-pagina.mjs` na raiz.

A classe entra pela marca `v1` em `[[migrations]]` do `wrangler.toml`. O `wrangler rollback` não volta para uma versão
anterior a uma marca dessas: se a conferência do site falhar justo na primeira publicação com a sala, a correção é
publicar de novo, e não desfazer.

## Contas de teste no staging

Para testar a promoção e o vencimento do teste sem passar pelo login, `scripts/conta-teste-staging.mjs` cria e remove
contas `promo-teste-<8 hex>@example.com` no D1 `conta-staging`:

```sh
node scripts/conta-teste-staging.mjs listar
node scripts/conta-teste-staging.mjs criar [--vence-em-horas N]   # padrão 72; negativo = teste já vencido
node scripts/conta-teste-staging.mjs remover <id | e-mail>
```

- O banco e o ambiente são fixos no script (staging); ele não fala com produção e só toca contas `promo-teste-`.
- Criar e remover gravam em `auditoria` (`conta-teste.criada`, `conta-teste.removida`). Não apague contas com
  `wrangler d1 execute` à mão: some o rastro, e o painel do admin fica mostrando a conta até reler a lista.
- A conta criada assim existe só no banco. O Firebase não a conhece, então ela não entra pela página de login e o
  "definir senha" do super admin responde que o Firebase não conhece a conta. Para testar login e senha, crie a conta
  entrando de verdade pelo `auth-staging.agentesgrok.com`.
