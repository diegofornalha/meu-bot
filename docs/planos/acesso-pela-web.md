# "Acesso pela web": usar o meu-bot pelo celular, sem app de loja

> Aprovado pelo dono em 29 dez 2026.
> **Etapa 1 (PR 848, no `main`):** servidor, criptografia, ponta do computador e envio sem depender da janela, tudo testado. Nada
> ligava isto no app.
> **Etapa 2:** a página do celular, o cartão em Módulos com a chave de ligar, a pergunta e a lista de navegadores.
> A pergunta "Permitir este navegador?" é uma caixa do sistema, e não uma tela do app: o controle externo (MCP) clica no
> que é da janela, e um agente não pode aprovar um navegador no lugar da pessoa.
> **Passou para a etapa 2**, junto da chave de ligar: guardar a chave do computador e os navegadores aprovados, abrir a
> conexão no app, a auditoria de aprovar e remover, a bolha da mensagem que veio do celular e a recusa no
> Claude Code Compartilhado e no app de gestão.

> **Cuidados que a etapa 2 precisa cumprir** (revisão de segurança de 29 dez 2026): a página não religa sozinha antes de
> aprovada, porque cada religação daria um código novo a quem estivesse no meio; e sair da conta apaga os navegadores
> aprovados naquele computador.

## Context

O Conductor deixa controlar o Mac pelo iPhone, com um app próprio. A pessoa quer o mesmo no meu-bot, mas **pela web**: abre um endereço no celular, entra com o Google e usa. Sem app na Apple nem no Android.

Decisões já tomadas:
- **Nativo do app, vendido à parte.** Aparece em Módulos, a R$ 97/mês.
- **O Pro não inclui.** Quem é Pro também compra. Super admin tem sempre.

## Como fica para a pessoa

1. Em Módulos, assina "Acesso pela web" e liga **"Permitir acesso pela web"** (vem desligado).
2. No celular, abre a página e entra com a mesma conta Google.
3. Na primeira vez, o computador mostra **"Permitir este navegador?"** com um código de 6 números, igual ao do celular. Vale 5 minutos.
4. Depois é só abrir a página. No app fica a lista de navegadores, com último acesso e "Remover acesso".

| Situação | O que acontece |
|---|---|
| Não assinou | Só o cartão em Módulos. Nada roda nem se conecta |
| Assinou e não ligou | Nada se conecta |
| Assinatura venceu | O acesso cai; os navegadores ficam guardados para quando voltar |
| Computador desligado, dormindo ou sem internet | A página diz "Computador fora do ar" e quando foi visto |

**O celular pode:** ver as conversas, ler, responder, criar e apagar conversa e parar o agente.
**Endereço:** cada conversa abre em `/remoto/<id do .jsonl>` (a sessão do Claude Code na máquina). O link não dá acesso a ninguém: continua exigindo o login e o navegador aprovado.
**Não pode nesta versão:** terminal, tela do Mac, arquivos, configurações, contas e módulos.

## Como funciona

O app abre uma conexão **de saída** com o nosso servidor na Cloudflare, e o celular também. O servidor só repassa. Nenhuma porta é aberta no computador.

**Segurança, em três camadas:**
1. Login da conta, já existente. Só alcança computadores da própria conta.
2. Aprovação no computador. Sem ela, quem tomasse a conta Google daria ordens ao agente, que roda comandos.
3. Mensagens criptografadas entre o navegador e o app (ECDH P-256, HKDF e AES-GCM, nativos do navegador e do Node). A chave do navegador não pode ser exportada. O servidor não guarda conversa.

**Limite a declarar:** a página vem do nosso servidor. A criptografia protege as mensagens no caminho, mas não contra alguém que troque a própria página. O texto da tela não promete mais do que isso.

## Etapa 1: a base, sem tela e sem venda (PR 1)

**Servidor (`conta-api`)**
- `src/remoto/sala.ts`: um Durable Object por conta e computador, com hibernação de WebSocket, para não cobrar conexão parada. É o primeiro do projeto: exige binding e migração no `wrangler.toml`, no staging e na produção.
- `src/remoto/remoto-core.ts` (puro): formato, tamanho máximo, limite por minuto e quantidade de navegadores.
- `src/rotas/remoto.ts`: passe de uso único, de 60 s, para abrir o WebSocket, porque o navegador não manda cabeçalho nele. Confere login (`autenticar`), dono do computador (`devicePor`) e assinatura. Reconfere a assinatura enquanto conectado.
- Remover o computador da conta derruba a conexão. Ligar, aprovar e remover vão para `auditar`, sem conteúdo.

**App**
- `src/shared/acesso-web.ts` e `src/main/acesso-web/`: conexão, criptografia, navegadores aprovados e comandos aceitos.
- Chave do computador guardada com `safeStorage`.
- **Lista fechada de comandos:** listar, ler, enviar, criar, parar, apagar. Qualquer outro é recusado. Não passa pelo controle externo (MCP), que alcança terminal e tela.
- Reusar `conversasDaMaquina` e `lerConversa` (`controle-remoto/estado.ts`) e `semSegredos` (`estado-core.ts`).
- **Enviar sem depender da janela:** hoje o `chat:send` (`src/main/ipc/client.ts`) mistura regra e janela. Extrair a regra para uma função única, usada pela janela e pela web, com as mesmas travas de ocupada, modelo e assinatura.
- Resposta ao vivo: a web recebe os mesmos sinais que a janela (`chat:delta` e os outros).

## Etapa 2: página do celular e tela do app (PR 2)

- **Página** em `conta-api/public/remoto/`, no endereço `/remoto` do console, com o login que ele já usa (`esquema=web`). Feita para 360 px: computadores, conversas e conversa aberta com Enviar e Parar.
- Texto do agente passa por limpeza antes de aparecer (`marked` e `dompurify`, já no projeto, servidos por nós). CSP própria, sem Google Analytics.
- **App:** cartão em Módulos › Adicionais, a chave de ligar, o pedido de aprovação e a lista de navegadores. Um sinal discreto mostra quando há alguém conectado.
- Mensagem vinda do celular aparece na conversa com a marca "pela web".

## Etapa 3: ficar disponível (PR 3)

- **"Manter este Mac acordado"**, marcado por padrão, só na tomada e com o acesso ligado (`powerSaveBlocker`). Não vale com a tampa fechada.
- **Ao encerrar o app:** Continuar em segundo plano (padrão), Perguntar ou Encerrar tudo. Em segundo plano, a janela fecha e o app segue com ícone na barra de menus. É mais simples que o processo separado do Conductor.
- Com o Mac desligando ou saindo da conta, nada pergunta nem segura a saída.
- Atualização automática espera o agente terminar e o acesso volta sozinho.
- Windows: a mesma escolha, com ícone perto do relógio.

## Etapa 4: vender (PR 4)

- Adicional `meu-bot-acesso-web`, página `/acesso-pela-web`. Molde: os arquivos `statusline-adicional*.ts` de então, **sem** a linha que libera pelo Pro (eles saíram em 30 dez 2026, quando a Status line virou adicional da tabela, `src/shared/adicionais.ts`).
- Registro: `ADDONS` em `variant-core.ts` e a cópia em `backend-colima/licenca.js` (sobe `VERSION`); `marketplace-core.ts`, `pagamento-core.ts` e `vitrine-core.js`.
- **Você** cria o produto de R$ 97/mês na AbacatePay, primeiro no Modo Teste, e me passa o `prod_…`.
- Produção só depois do seu teste no celular e do seu "aprovado".

Até a etapa 4, só super admin usa, no staging.

## Fora desta versão

- Avisos no celular e anexos. No iPhone, avisos exigem pôr a página na Tela de Início.
- App nas lojas, espelho da tela e terminal pelo celular.
- Claude Code Compartilhado: fica desligado lá até decidirmos a regra.

## Custo e riscos

- **Cloudflare:** o plano grátis dá 100 mil requisições por dia; o pago inclui 1 milhão por mês. Na etapa 1, conferir qual é o plano da conta e medir uma conversa real. Texto ao vivo vai em blocos, não letra a letra. Se for preciso pagar, pergunto antes.
- **Safari** pode apagar a chave depois de uns dias sem uso; aí é só aprovar de novo.
- **Mesma origem do console:** a página usa o login do console, então um script malicioso no console (ele carrega o Google Analytics) poderia usar a chave deste navegador, sem copiá-la. A página `/remoto` não carrega nada de fora. Separar num subdomínio próprio fica para antes de vender em produção.
- **PR 845** (Mais contas do Claude) mexe nas mesmas listas de adicionais. Espero ele entrar antes da etapa 4.

## Verificação

- **Regra:** sem assinatura, vencida, Pro sem o adicional e super admin.
- **Segurança:** outra conta, computador de outra pessoa, navegador não aprovado ou removido, passe vencido ou repetido, código errado, mensagem adulterada ou repetida e comando fora da lista. Tudo recusado.
- **Servidor cego:** teste de que o texto da conversa não aparece no que passa por ele nem nos logs.
- **Envio:** os testes atuais do `chat:send` seguem valendo; e enviar pela web com a janela fechada.
- **Suíte:** typecheck, build, testes do app em 6 partes paralelas e `npm test` do `conta-api`. `/security-review` antes dos PRs 1 e 2.
- **Telas:** 360 e 1280 px, claro e escuro.
- **De verdade, no staging:** celular fora do Wi-Fi, mandar mensagem, ver a resposta ao vivo, parar, remover o acesso e ver cair na hora.
