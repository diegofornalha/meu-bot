# Changelog

O que mudou no meu-bot, em linguagem de quem usa. Cada item é uma frase; detalhe de implementação fica
no [diário técnico](GUIA.md). O que ainda não saiu fica em [`changelog/`](changelog/README.md), um arquivo por PR,
e entra aqui na seção da versão quando ela vira estável.

> **Sobre a numeração.** O meu-bot foi de 0.4.0 direto para 0.78.4. Não houve 77 versões no meio: o salto
> alinha a numeração com a do Grok Bot, de onde este app nasceu, para dar para comparar os dois lado a
> lado. As quatro releases anteriores (v0.1.0 a v0.4.0-staging.3) não têm entrada própria aqui; esta
> primeira entrada descreve o app inteiro como ele está hoje.
> Em 17 de novembro de 2026 a base foi de 0.84.0 para 1.2.0, de novo para acompanhar o Grok Bot, que está na
> 1.2.0. A 0.84.0 não saiu como estável: a próxima estável depois da v0.83.0 é a v1.2.0.
> Regra desde 22 de novembro de 2026: a estável do meu-bot leva o número da estável do Grok Bot quando ele está à
> frente da nossa; entre uma versão e outra dele, a nossa sobe só o último número.

---

## Ainda não lançado

---

## 30 de dezembro de 2026 · v1.17.0

### Acesso pela web: ficar disponível (em teste, só super admin no staging)
#### Novo
- **Manter este computador acordado.** No cartão do Acesso pela web, uma opção que segura o sono enquanto ele está na tomada e o acesso está ligado. Vem desligada, e não vale com a tampa do notebook fechada.
- **Encerrar sem perder o celular.** Com o acesso ligado, encerrar o app pergunta: continuar em segundo plano ou encerrar tudo. Em segundo plano, as janelas somem e fica um ícone na barra de menus (perto do relógio, no Windows). Dá para lembrar a escolha e mudar depois no cartão.

### Acesso pela web: cada conversa com o seu link (em teste, só super admin no staging)
#### Novo
- **O endereço da conversa leva o id do `.jsonl` dela:** `/remoto/<id>`. Dá para recarregar, guardar nos favoritos ou abrir direto naquela conversa. O link sozinho não dá acesso: continua exigindo a sua conta e um navegador aprovado.

### Acesso pela web: apagar conversa pelo celular (em teste, só super admin no staging)
#### Novo
- **Lixeira em cada conversa da lista do celular.** O primeiro toque pergunta, o segundo apaga. A conversa some também do computador, e não tem volta. Precisa do app desta versão: com um app mais antigo, a lixeira não aparece.

### Acesso pela web: ligar escrevendo na conversa (em teste, só super admin no staging)
#### Novo
- **Escreva "permitir acesso remoto" na conversa** e o app pede a sua confirmação, liga o Acesso pela web e mostra o endereço para abrir no celular. "Desligar acesso remoto" desliga na hora.
#### Mudou
- **Ao encerrar o app** com o Acesso pela web ligado, ele agora continua em segundo plano, sem perguntar, e um aviso diz onde fica o ícone. Para encerrar de vez, use "Encerrar tudo" nesse ícone, ou troque a opção no cartão.
- **Manter este computador acordado** já vem marcado com o Acesso pela web ligado. Continua valendo só na tomada, e dá para desmarcar no cartão.

### Acesso pela web (em teste, só super admin no staging)
#### Novo
- **Use o meu-bot pelo celular, sem instalar app.** Em Módulos › Adicionais, ligue "Permitir acesso pela web", abra o endereço no celular e entre com a mesma conta. Dá para ler as conversas, mandar mensagem, começar uma nova e parar o agente.
- Na primeira vez, este computador pergunta "Permitir este navegador?" com um código igual ao do celular, e o celular confirma que era o mesmo. A lista de navegadores aprovados fica no cartão, com "Remover acesso", que derruba na hora.
- A mensagem que veio do celular aparece na conversa com a marca "pela web", e a lateral avisa enquanto alguém está usando.

### Acesso pela web no Marketplace, como "Em breve"
#### Novo
- **Acesso pela web** aparece no Marketplace como "Em breve": o meu-bot pelo celular, sem instalar app, por R$ 97 por mês. É à parte do plano: o Pro não inclui.

### Tarefas agendadas (preparação)
#### Novo
- O meu-bot da máquina já sabe fazer uma tarefa sozinho, na hora marcada, quando o módulo **Agenda** pedir. A Agenda vem com o Pro e com o teste grátis dele.

### Módulos: textos escritos pelo Claude da máquina
#### Novo
- Os módulos instalados na máquina podem pedir um texto ao Claude que já está ligado nela, como título e descrição de um vídeo. O pedido usa a mesma conta das conversas, um de cada vez, e o Claude só escreve: não abre arquivos nem usa ferramentas.

### Conversa: clicar no título da aba abre um cartão com as informações dela
#### Novo
- Clique no título da conversa que está na frente para ver o cartão dela: a máquina, o modo, quando foi criada, a última atividade, quantas mensagens tem e de onde veio (WhatsApp ou outra conversa). No iPhone Duo fechado e em janela estreita, o cartão sobe de baixo, na largura da tela.
- No cartão, clique no nome para renomear, use o "⋯" para as ações da conversa (duplicar, exportar, arquivar, excluir) e o "Copiar ID" para pegar o endereço dela na máquina. A paleta de comandos também abre o cartão, em "Informações da conversa atual".
#### Mudou
- Dois cliques no título da aba não renomeiam mais: abrem o cartão. Renomear fica no nome dentro do cartão e no menu do clique direito.

### Cartão da conversa: o "⋯" abre o menu sem fechar o cartão
#### Corrigido
- Clicar no "⋯" do cartão da conversa fechava o cartão antes de abrir o menu. Agora o cartão continua ali e o menu abre ao lado dele, na altura do "⋯"; "Renomear" põe o nome em edição no próprio cartão e "Copiar ID" confirma no botão dele.
- Fechar, arquivar ou excluir a última aba com o cartão aberto deixava o cartão solto na tela. Agora ele sai junto com a aba.

### Admin: a lista do que falta num produto aponta o passo certo
#### Corrigido
- Em Produtos, no admin, o item "Release automática" da lista do que falta mandava para o "passo 5" da skill novo-modulo. A skill passou a ter três caminhos, e o passo agora é o C5.

### Claude Code Compartilhado: a linha de uso começa só com o limite semanal
#### Mudou
- No Claude Code Compartilhado, a linha de uso embaixo da conversa mostra só o limite Semanal. Para ver também a Sessão, ligue em Módulos › Status line › "Escolher o que aparece". Quem já escolheu o que aparece continua com a sua escolha. A barra do Claude Code no terminal e o meu-bot continuam como estavam.

### Mais contas do Claude vira um adicional
#### Novo
- **Mais contas do Claude** ganhou um cartão em Módulos › Adicionais e a página dele no Marketplace, por enquanto como "Em breve".
#### Mudou
- Quando ele estiver à venda (R$ 97 por mês), o plano gratuito passa a usar só a sua conta do Claude. O Pro e o teste grátis incluem mais de uma.
- As contas adicionadas no teste grátis ficam pausadas quando ele acaba, com o login guardado, e voltam sozinhas se você assinar. Quem já tinha mais de uma conta antes da venda não perde nenhuma.

### Claude Code Compartilhado: o seu Claude Code também usa o Navegador
#### Corrigido
- Com o Navegador do agente liberado, o Controle externo (MCP) do Claude Code Compartilhado não oferecia as ferramentas das abas (ler, abrir, clicar), embora a página estivesse na lateral. Agora oferece.

### Este computador: abrir a pasta no Finder, no Terminal ou no editor, direto do cartão da conversa
#### Novo
- Nos apps com o Este computador (o meu-bot-compartilhado), o cartão da conversa mostra a pasta escolhida e um botão para abri-la: no Finder, no Terminal ou no editor que você tiver instalado (Cursor, VS Code, Zed). O botão lembra o último que você usou; a seta mostra a lista, e com ela aberta as teclas 1 a 9 escolhem. "Copiar caminho" fica no fim da lista.

### Excluir conversa apaga também a transcrição na máquina
#### Corrigido
- **Excluir uma conversa parada há mais de 6 horas deixava o arquivo dela na máquina.** Agora a transcrição sai junto, inclusive as anteriores da mesma conversa. Com a máquina fora do ar, o app apaga quando ela voltar. Vale para o computador e para o celular.
#### Melhorado
- **Acesso pela web:** o link de uma conversa continua valendo quando o Claude Code abre outra sessão para ela.

### Conversa: fixar, marcar como não lida e copiar o link
#### Novo
- Fixe as conversas que você mais usa: no menu da conversa (clique direito na aba, o "…" da linha na lista ou o "⋯" do cartão), "Fixar" leva a conversa para o grupo "Fixadas", no topo da lista. Elas ficam na ordem em que você fixou, e "Desafixar" devolve para a lista por data.
- "Marcar como não lida" deixa o ponto na conversa para você voltar depois; some quando você a abre de novo ou escreve nela. O ponto de resposta nova, que antes se perdia ao fechar o app, agora fica guardado.
- "Copiar link" copia o endereço da conversa (por exemplo `meu-bot://app/v1/conversa?id=…`). Colado em qualquer lugar deste computador, o clique abre o app direto nela.
- As três ações também estão na paleta de comandos, para a conversa atual.

### Perguntar ao lado
#### Novo
- **Perguntar ao lado**: o balão com um + na barra de escrever (ou ⌘⇧L) abre um painel que responde sobre a conversa aberta **sem parar o trabalho dela**. Serve para "o que você está fazendo agora?" ou "por que escolheu isso?" no meio de uma tarefa longa.
- Nada do painel entra na conversa. Se a resposta render, **Continuar como conversa** abre uma nova a partir dali.

### Conversa comprida: a linha "Usou N ferramentas" não vira mais um risco
#### Corrigido
- Numa conversa mais comprida que a janela, a linha que resume as ferramentas usadas pelo agente ficava espremida num risco fino, sem dar para ler nem abrir. Agora ela mantém o tamanho, como o resto da conversa.

### O cartão do CRM só aparece onde o CRM funciona
#### Mudou
- Em Módulos, o cartão do CRM deixou de aparecer em "Este Mac", onde ele não funciona. Nas máquinas por SSH continua igual.

### Dependências atualizadas por segurança
#### Corrigido
- O componente que limpa o texto das conversas antes de mostrar foi atualizado. Se ele não conseguir limpar uma mensagem, ela aparece como texto puro, sem formatação.
- As ferramentas que montam os instaladores e publicam o site também foram atualizadas, para fechar falhas conhecidas.

### Desfazer o que o bot mexeu
#### Novo
- Quando uma resposta muda arquivos da pasta de trabalho do agente, aparece embaixo dela **"3 arquivos mudaram · Ver · Desfazer"**. **Ver** mostra o que mudou em cada um; **Desfazer** devolve os arquivos ao que eram, e dá para **Refazer**.
- Arquivo que você mexeu depois da resposta não é tocado, e a tela diz quais ficaram. Vale por 7 dias e só para essa pasta: e-mails enviados, publicações e programas instalados não voltam.

### Esforço do Claude vira um adicional
#### Novo
- **Esforço do Claude** ganhou um cartão em Módulos › Adicionais e a página dele no Marketplace, por enquanto como "Em breve". É o medidor ao lado do modelo, que escolhe quanto o Claude pensa antes de responder.
#### Mudou
- Quando ele estiver à venda (R$ 97 por mês, à parte do plano: o Pro não inclui), o medidor só aparece para quem assinar. Sem o adicional, as conversas do app respondem no esforço Baixo, o que menos gasta o limite de uso.
- O nível que você já tinha escolhido fica guardado e volta sozinho se você assinar.

### Modo Planejar e medidor de esforço
#### Novo
- Modo **Planejar**, no botão que diz como o bot trabalha: ele estuda o pedido, lê arquivos, pesquisa na web e propõe um plano, sem mudar nada. Gostou? **Executar o plano** passa para o Agente, que continua do mesmo ponto. Quer mudar algo? **Ajustar**.
- **Esforço do Claude**, nas barrinhas ao lado do modelo: escolha quanto ele pensa antes de responder, de Baixo a Máximo. Os níveis mais altos gastam o limite de uso mais rápido.

### Esforço do Claude: só para quem tem o adicional, e cada conta começa no seu nível
#### Mudou
- O medidor de esforço (as barrinhas ao lado do modelo) e o cartão dele em Módulos › Adicionais agora só aparecem para quem tem o adicional. Enquanto a venda não começa, isso é a conta de super admin e quem recebeu a cortesia.
- Sem o adicional, as conversas do app respondem no esforço **Baixo**, o que menos gasta o limite de uso, mesmo antes de a venda começar. O nível que você tinha escolhido fica guardado e volta com o adicional.
- Quem tem o medidor e ainda não escolheu um nível numa máquina começa no **Baixo**; a conta de super admin começa no **Máximo**. A escolha que você já fez continua valendo.
- **Padrão** continua no menu e agora fica guardado como escolha: o Claude usa o que o Claude Code da máquina já usa.

### Fila de mensagens: agora se instala pelo cartão, em cada máquina
#### Mudou
- **A Fila de mensagens passou a se instalar, como o Tema pelo chat.** Em Módulos › Adicionais, o cartão dela mostra "Falta instalar": Instalar traz o módulo do repositório dela (`meu-bot-modulos/meu-bot-fila`), e ele passa a aparecer em Meus módulos, onde se atualiza e se remove. A fila vale nas conversas da máquina em que o módulo está ligado. **Se você já usava a Fila, instale uma vez em cada máquina onde a quer**: até lá, a caixa de escrever espera a resposta acabar.
- **Desligar ou remover a Fila com mensagens esperando não as manda mais.** Elas voltam para a caixa de escrever de cada conversa, e você decide o que fazer com elas. O mesmo acontece quando o adicional deixa de valer na conta. Antes, as que já estavam na fila continuavam saindo.
#### Corrigido
- **O que você instalou vale assim que a janela da máquina abre.** O app só percebia que um módulo estava ligado numa máquina quando você passava pela página Módulos: instalado por outro computador, o Tema pelo chat, a Fila, a cobrinha ou a página Inspector ficavam parados até lá. Agora o app confere isso ao abrir a janela.
- **A fila não fica mais "Pausada" sozinha depois de uma resposta que terminou bem.** Em respostas curtas, o app às vezes soltava a conversa sem saber como a resposta tinha terminado e, na dúvida, pausava a fila: as mensagens ficavam esperando o "Enviar agora". Agora ele espera saber, e a próxima mensagem sai.

### Gráficos e diagramas na resposta
#### Novo
- O bot agora pode responder com **gráficos** (barras, linhas e pizza) e **diagramas** (fluxos e esquemas), desenhados dentro da conversa. Peça "faça um gráfico disso" ou "desenhe esse processo".
- **Ver tabela** mostra os números do gráfico, **Copiar** leva a tabela pronta para colar numa planilha e **Ampliar** abre o desenho grande.

### Botão "+" ao lado da busca de conversas
#### Novo
- Um "+" ao lado de "Buscar conversas" começa uma conversa nova, sem precisar descer até a caixa de escrever.
- Importar do Claude Code (em teste, só para o administrador da casa): o "+" também traz uma conversa do terminal deste computador, com as mensagens e o endereço do projeto no GitHub, para continuar com o seu bot. Senhas e chaves conhecidas são escondidas, e importar não muda o arquivo do terminal. A lixeira ao lado de cada conversa manda o arquivo dela para a Lixeira deste computador.

### Inspector: sai o app à parte, entra o módulo
#### Mudou
- **O Inspector virou módulo do app.** Ele existia só num app de teste à parte, o meu-bot-inspector-staging, que deixou de ser publicado. Agora há o cartão **Inspector** na página Módulos, em Adicionais, logo depois do Controle externo (MCP), no macOS: clique em Ligar e a linha Inspector aparece em Páginas, com a interface oficial do MCP Inspector já conectada ao controle externo do app. Ele vem incluído para quem tem o adicional Controle externo (MCP) ou o Pro, e nasce desligado; Desligar tira a linha e encerra a interface. Quem ainda tem o meu-bot-inspector-staging instalado pode apagá-lo: ele não recebe mais atualização.

### Módulos: a cobrinha, o Acesso pela web e o Inspector passam a ser instalados
#### Mudou
- O cartão **Jogo da cobrinha**, em Módulos › Módulos gratuitos, agora começa em **Instalar**, no lugar de "Ligar". Instalado, o jogo aparece em **Meus módulos**, onde você atualiza e remove. Se a cobrinha já estava ligada, instale uma vez para ela voltar à tela sem abas.
- No cartão **Acesso pela web**, quem tem o adicional encontra primeiro o botão **Instalar**. Só depois de instalado aparece o **Permitir acesso pela web**. O acesso que já estava ligado continua ligado; ao remover o módulo, ele desliga.
- O **Inspector** saiu da lista de Adicionais. Quem tem o Controle externo (MCP) e quer a página Inspector importa o módulo dele pelo link, em Módulos › Meus módulos. Se ele estava ligado, importe uma vez para a linha Inspector voltar a Páginas.
- Nos apps em que a cobrinha ficava em "Já incluído", o cartão dela passou para "Módulos gratuitos".

### Lateral só com o que você usa
#### Novo
- Acervo, Conta Google, E-mail, Computador e Navegador agora têm um × na lateral: clique para tirar a página dali. Para trazer de volta, marque-a em Módulos › Páginas na lateral. Tirar não apaga nada e não muda a sua assinatura.

### meu-bot-video: a primeira semana por R$ 97 está à venda
#### Novo
- A página do meu-bot-video passa a vender 7 dias por R$ 97 (R$ 96,03 no Pix), num pagamento único. A pessoa digita o e-mail da conta Google, paga, e o módulo Vídeos libera sozinho. Nada é cobrado depois.

### Claude Code Global: a linha de uso mostra os limites da conta que respondeu
#### Corrigido
- Nas máquinas com o Claude Code Global (como as do Claude Code Compartilhado), a linha de uso podia ficar dias com o mesmo percentual da sessão e da semana. Agora os números são os da conta que acabou de responder e mudam a cada resposta.
- Um limite que já renovou não aparece mais com o valor de antes: sem leitura nova, a linha mostra "—" até a próxima resposta. O aviso de sessão perto do limite, que usava o mesmo número, também deixa de aparecer sem motivo.

### Site: a página do meu-bot-video sem a legenda embaixo do vídeo do topo
#### Mudado
- Saiu a frase que ficava embaixo do vídeo do topo da página de vendas do meu-bot-video.

### Site: a página do meu-bot-video abre pela primeira semana por R$ 97
#### Mudou
- Com a oferta da primeira semana à venda, a página do meu-bot-video mostra os R$ 97 já no título, e o botão de começar fica logo abaixo do preço. O valor da assinatura continua escrito no mesmo cartão: R$ 997 por mês, só se você assinar.

### Módulos: servidores MCP só no chat, só no WhatsApp ou nos dois
#### Novo
- A máquina passa a aceitar o módulo MCP, que vem com o Pro: cada servidor MCP adicionado pode valer só no chat, só no WhatsApp ou nos dois. No WhatsApp, eles só entram quando o agente está no nível "Age por mim". No teste grátis do Pro o módulo funciona inteiro; quando o teste ou o Pro acaba, os servidores param de chegar ao agente e continuam guardados na máquina.

### Status line: clique em "MCPs" para ver quais são
#### Novo
- Clique no contador "MCPs" da linha de uso e veja a lista: o nome de cada um, de onde ele é e quantas ferramentas tem. Clique num deles para ver as ferramentas ou, se ele falhou, o motivo e o caminho para resolver. No iPhone Duo fechado e em janela estreita, a lista sobe de baixo.
- No fim da lista, a sugestão do módulo Conexões, que traz mais MCPs para você escolher (Notion, Linear, Sentry e outros). O botão instala, liga ou abre o módulo, conforme o que falta na sua máquina.
- A lista é conferida na hora em que você abre e não gasta o limite da sua conta. Em janela muito estreita, o contador pode não caber: abra a mesma lista pela paleta de comandos, em "MCPs do agente".

### Modelos de vários agentes no mesmo menu
#### Novo
- O menu "Como o seu bot trabalha" passa a **agrupar os modelos por agente**. Cada módulo de agente ligado (Claude Code, Codex, Muse Code) tem o seu grupo, com um atalho para a página da conta e dos modelos dele.
- Com outro agente ligado, o menu ganha **"Começar as conversas novas neste modelo"**: a escolha vale para esta máquina.
#### Melhorias
- A aba da conversa mostra o nome do modelo do agente, e não mais o id interno.

### Módulos: Conexões, os serviços recomendados para o agente usar
#### Novo
- A máquina passa a aceitar o módulo Conexões, que vem com o Pro: uma lista de serviços recomendados (Notion, Linear, Sentry, Stripe, Supabase e outros) que o agente passa a usar no chat. Você escolhe o serviço, faz o login no navegador e pronto; quem já tem serviços conectados no Claude Code, no Claude Desktop ou no Cursor pode trazê-los de lá. No teste grátis do Pro o módulo funciona inteiro; quando o teste ou o Pro acaba, as conexões param de chegar ao agente e continuam guardadas na máquina.
- Configurações › Controle externo (MCP) agora diz que ele não serve para isso: lá é o Claude Code ou o Cursor usando o app; para o agente usar serviços de fora, o caminho é o módulo Conexões.

### Importar um módulo de uma pasta deste computador
#### Novo
- Em Módulos › Meus módulos, o campo do link aceita também a pasta do módulo neste computador, sem precisar publicar no GitHub. Vale o último commit dela.

### O módulo novo já abre quando você fecha todas as abas
#### Mudou
- "Abrir ao fechar todas as abas", na ficha do módulo, já vem marcado quando você liga pela primeira vez um módulo com página própria. O que você escolheu antes continua valendo, e quem desmarcar não vê a caixa voltar.

### Um módulo seu no lugar da tela sem abas
#### Novo
- Na ficha de um módulo com página própria (um jogo importado pelo link, por exemplo), marque "Abrir ao fechar todas as abas": é a página dele que aparece quando você fecha tudo, no lugar de Módulos ou do jogo da cobrinha. Fechar a aba não recomeça o jogo: ele volta de onde estava.

### Tema pelo chat: o app com as suas cores
#### Novo
- **Tema personalizado**, em Configurações › Aparência: escolha as cores do app (destaque, fundo, texto e barra lateral), o contraste e a fonte, e dê um nome ao tema. Cada mudança vale na hora, em todas as janelas. Dá para desfazer a última, copiar o tema, colar um que alguém mandou e voltar ao tema do app.
- Se uma cor deixaria o texto difícil de ler, o app a acerta e conta o que ajustou.
- Quem abre a seção é o módulo **Tema pelo chat**, que ganhou um cartão em Módulos › Adicionais e a página dele no Marketplace, por enquanto como "Em breve". Instalou o módulo, o cartão "Tema personalizado" aparece em Configurações, sem reiniciar o app. É um adicional à parte, de R$ 97 por mês (o Pro não inclui).
- Se a assinatura acabar, o app volta ao tema dele e guarda o seu, que volta sozinho com ela.

### Módulos do Diego na página Módulos de qualquer app
#### Mudou
- Quem tem o adicional "Módulos do Diego" passa a ver o Sendfy e o Salvy na página Módulos do meu-bot e do Claude Code Compartilhado. Antes eles só apareciam no app meu-bot-diego-staging.

### Módulos gratuitos para instalar
#### Novo
- Claude Code, Codex e Muse Code já podem ser instalados em **Módulos gratuitos**: clique em Instalar, confira o que vem dentro e entre com a sua conta ou a sua chave de API.

### Módulos gratuitos e tutoriais que combinam com o plano
#### Novo
- A página Módulos ganhou o espaço **Módulos gratuitos**, no alto: Claude Code, Codex e Muse Code (em breve) e o Jogo da cobrinha.
#### Mudou
- Em Módulos, "Publique e venda o seu suporte" deixou de ser "em breve": o clique abre a conversa no WhatsApp.
- Os tutoriais do Navegador, do Gmail e de conectar contas só aparecem para quem tem essas páginas. Com o Pro ou o adicional eles voltam, com o que você já tinha feito.
#### Corrigido
- O X do painel **Ao lado** volta a fechar o painel.

### Um módulo por agente, na conta grátis
#### Novo
- O meu-bot passa a aceitar um módulo para cada agente de IA: **Claude Code**, **Codex** e **Muse Code**. Eles valem em qualquer plano, com a sua conta ou a sua chave de API.
- Com a **sua chave de API do Claude**, o chat funciona mesmo sem uma conta do Claude na máquina ou com ela no limite. O rodapé mostra "Chave de API". O meu-bot nunca troca sozinho entre a conta e a chave.
- Ligar ou desligar um módulo que traz outro modelo vale na hora, sem interromper as respostas em andamento.

### Navegador: sites podem pedir a sua localização
#### Novo
- Quando um site pede a sua localização (mapas, formulários como o do GitHub Education), o Navegador pergunta, como já faz com o microfone e a câmera: permitir sempre neste site, desta vez ou não permitir. Antes ele negava sem perguntar. Na primeira vez, o macOS também pergunta se o meu-bot pode usar a localização.

### Navegador: a voz do Claude e outros sites voltam a pedir o microfone
#### Corrigido
- Sites que conferem a permissão antes de pedir (como a conversa por voz do claude.ai) diziam "O acesso ao microfone não foi concedido" sem o meu-bot perguntar nada. Agora o balão "Permitir sempre neste site" aparece. Vale também para a câmera.

### Sugestões: o agente pergunta com opções para clicar
#### Novo
- **Sugestões** é um adicional novo (R$ 97 por mês, à parte do plano: o Pro não inclui), por enquanto como "Em breve". Com ele, quando falta uma decisão sua, o agente mostra um cartão em cima da caixa de escrever: você clica numa opção, marca mais de uma quando a pergunta deixa, ou escreve em "Outro…".
- Vale nos modos Agente e Planejar do Claude, na máquina em que o módulo Sugestões estiver ligado. As teclas 1 a 9 escolhem, 0 vai para o "Outro…" e Enter envia. Fechar no X avisa o agente de que você não respondeu, e ele segue pelo caminho mais seguro.
- Enquanto a pergunta espera, a aba da conversa ganha um "?" e, se você estiver em outra conversa ou em outra janela, chega a notificação.
#### Mudou
- Sem o adicional, ou com o módulo desligado, nada muda: o agente continua perguntando em texto. Pelo celular (Acesso pela web) e no WhatsApp também.

### Promoção do fim do mês e preço único de R$ 97
#### Novo
- Todo mês, do dia 28 ao dia 3, o que custa R$ 97 sai por **R$ 9,70 no primeiro mês**, no cartão, para quem ainda não assinou aquele item. O console mostra o preço e o cupom PROMO90, e as regras ficam em agentesgrok.com/oferta.

#### Mudou
- O device extra e o usuário de organização passam de R$ 47 para R$ 97 por mês. Quem já assina por R$ 47 continua pagando R$ 47.

#### Interno
- Mais contas do Claude à venda no staging, até a compra de teste.

### Página de módulo que tinha parado: abrir de novo não derruba mais a primeira tentativa
#### Corrigido
- Depois que a máquina reinicia, a página de um módulo (a do Admin dos módulos, por exemplo) leva uns segundos para voltar, e pedi-la outra vez nesse meio-tempo dava "o instalador do módulo saiu com código 127". Agora o segundo pedido acompanha o primeiro e as duas abas abrem.
- Quando ligar um módulo não dá certo, a mensagem traz o motivo que o instalador deu, e não só o código de saída.

### Status line: linha de uso limpa, em grupos
#### Mudou
- A linha de uso embaixo da conversa ficou limpa: cada informação num grupo de duas linhas (o nome pequeno em cima, o valor embaixo), com um traço fino entre os grupos e medidores pontilhados no lugar das barras coloridas. A cor só aparece como aviso, quando um limite passa de 80% (âmbar) ou de 95% (vermelho).
- O modelo aparece como texto simples; a cor do modo continua na aba da conversa.
- A conta mostra o plano (Premium, Padrão, Chave de API) e não mais o e-mail, que fica na dica ao passar o mouse.
- A linha ficou um pouco mais alta, também na janela estreita, e continua tirando o que é menos importante quando falta largura.
#### Novo
- Grupo "Uso": quantos tokens a conversa já gastou, com a duração da última resposta ao lado do nome.
- Antes da primeira mensagem, Contexto e Uso mostram um traço em vez de sumir, e a linha não muda de forma quando os números chegam.

### Status line: contador de MCPs na linha de uso
#### Novo
- Grupo "MCPs" na linha de uso: quantos MCPs estavam ligados na última resposta do Claude, com os nomes na dica ao passar o mouse.
- Quando um MCP falha, a linha avisa em âmbar ("1 falhou"), e a dica diz qual foi e quais estão pedindo login.

### Status line: a barra do terminal sem cores
#### Mudou
- A barra do Claude Code no terminal da máquina sai na cor do próprio terminal, sem uma cor para cada parte. A cor só aparece como aviso: amarelo quando o contexto, a sessão ou a semana passam de 80%, e vermelho a partir de 95%.
- A conta mostra o plano (Premium ou Padrão) e não mais o e-mail.

### Sugestões: o cartão instala o módulo com um clique
#### Mudou
- Quem tem as Sugestões na conta encontra o botão **Instalar** no cartão Sugestões, em Módulos › Adicionais: o módulo vem do repositório dele e já sai ligado. Antes o cartão dizia "Falta instalar", sem botão, e era preciso colar o caminho da pasta em Meus módulos.

### Tema pelo chat: peça na conversa e o app muda
#### Novo
- Com o módulo **Tema pelo chat** ligado, é só pedir ao agente: "deixe o app rosa", "um pouco mais escuro", "volta ao padrão". O app muda na hora, em todas as janelas, assim que a resposta chega.
- A resposta mostra um cartão com a prévia do tema e o botão **Desfazer**. Nos temas mais antigos da conversa o botão é **Usar**: a conversa vira a sua lista de temas.
- O que a conversa definiu aparece em Configurações › Aparência. O que você muda lá, ou desfaz no cartão, o agente fica sabendo na mensagem seguinte: "um pouco mais escuro" parte do tema que está na tela.
- Em Configurações › Aparência, **Pedir na conversa** leva você ao chat com o começo do pedido.

### Conversa: o cartão mostra quantos tokens ela gastou
#### Novo
- O cartão da conversa (clique no título da aba que está na frente) ganhou a linha "Tokens": o total que as respostas dela consumiram, com a divisão entre entrada, saída e cache ao passar o mouse. A contagem começa na primeira resposta depois desta versão; conversa antiga mostra a linha a partir da próxima resposta.
- Nos apps que ligam a opção (o meu-bot-compartilhado), o cartão mostra também o "Custo estimado" da conversa em dólar, com um "ⓘ" que explica: é a conta que o Claude Code faz a preço de API, boa para comparar conversas, e não a fatura.

---

## 25 de dezembro de 2026 · v1.16.0

### Módulos: clicar na aba da página de um módulo copia o ID dela
#### Novo
- Com a página de um módulo aberta, clicar na aba dela copia o ID: uma linha com a máquina, o módulo, a versão, o repositório de onde ele veio e a tela em que você está. É para colar numa conversa com uma IA e ela saber de qual módulo você fala. A aba confirma com "✓ ID copiado".

### Navegador: o agente fica sabendo quando você ajuda na aba dele
#### Novo
- Quando você clica ou digita numa aba que o agente está usando, ele passa a saber na ação seguinte: o que você clicou, em que campo digitou e para onde a página foi. Ele não refaz o passo que você adiantou e pode aprender o caminho que funcionou.
- O texto que você digita nunca é registrado, só o nome do campo; campo de senha não leva nem o nome. Nas suas próprias abas nada é registrado.
- Se você mexeu na página, o agente não clica nem digita às cegas pelo que tinha lido antes: ele lê a página de novo primeiro.
- Com o modo de depuração ligado, a faixa mostra cada ajuda registrada ("você clicou em … o agente fica sabendo").

### Lateral: tirar o atalho de um módulo
#### Novo
- Cada módulo que aparece em Páginas, na lateral, tem um × ao lado que tira o atalho dali. O módulo continua instalado; para o atalho voltar, marque "Mostrar na lateral" na ficha dele.
#### Corrigido
- Remover um módulo tira também o atalho dele da lateral. Antes o atalho ficava lá, sem ter como sair.

### Páginas dos módulos: os botões que levam um pedido ao chat funcionam
#### Corrigido
- O botão de um módulo que põe um pedido na caixa do chat, ou que pede para ler uma planilha, não fazia nada: o app barrava o pedido sem avisar. Agora ele chega.
#### Novo
- A página de um módulo pode ter um botão que abre uma pasta sua no Finder. Só abre pastas da sua pasta pessoal, nunca programas nem pastas ocultas. Se a pasta não existe neste computador, o app avisa em vez de não fazer nada.

### Páginas dos módulos: ouvir um áudio sem sair do app
#### Novo
- A página de um módulo pode ter um botão que toca um mp3 seu numa caixa do próprio app, com o botão Aprovado ali mesmo (ele põe o pedido na caixa do chat, e quem envia é você). Só toca mp3 da sua pasta pessoal, fora de pastas ocultas, e a página não recebe o arquivo.

### Botão "Parar" preso depois de fechar a aba
#### Corrigido
- Fechar a aba de uma conversa enquanto o agente respondia deixava o botão dela preso em "Parar" depois que a resposta terminava. Ao reabrir, a conversa parecia ainda estar respondendo, e quem controla o app de fora (o MCP de controle) não conseguia mandar mensagem nela até o app reiniciar. Agora o botão volta a "Enviar" quando a resposta acaba, com a aba aberta ou não.

### meu-bot-video: a primeira semana por R$ 97
#### Novo
- O site passa a poder vender 7 dias do meu-bot-video por R$ 97 (R$ 96,03 no Pix), num pagamento único: a pessoa digita o e-mail da conta Google, paga, e o módulo Vídeos libera sozinho. Nada é cobrado depois; o app avisa um dia antes do fim e quando acaba, com o botão para assinar.
- Quem tem a cortesia do Vídeos e a do Compartilhado ao mesmo tempo recebe o aviso de cada uma.

### Claude Code Compartilhado: os 3 dias da página de vendas entram sozinhos
#### Novo
- Quem compra os 3 dias de Claude Code Compartilhado não espera mais a liberação à mão. A compra ganha uma página no site: a pessoa digita o e-mail da conta Google, paga no Pix ou no cartão e a cortesia entra nesse e-mail assim que o pagamento é confirmado. Quem paga antes de ter conta ganha os 3 dias no primeiro login com esse e-mail.
- Quem já usou a oferta ou já assina o Compartilhado é avisado na página, antes de pagar.
- Para o administrador: a compra de valor errado não libera sozinha e aparece em Suporte; quem pagou e ainda não entrou aparece na auditoria, com o e-mail informado. A venda feita por um link de pagamento fixo da AbacatePay não libera sozinha (o aviso dele não diz quem pagou): aparece na auditoria, para liberar à mão.

### Claude Code Compartilhado: o app avisa quando a cortesia de 3 dias está acabando
#### Novo
- Quem comprou os 3 dias de Claude Code Compartilhado recebe um aviso no app um dia antes de a cortesia acabar, com a data e a hora do fim, e outro quando ela acaba. Os dois trazem o botão para assinar e continuar com a mesma máquina e os mesmos arquivos. Quem assina deixa de ver o aviso.

### Tela dividida: a divisória não fica mais presa e as páginas ao lado voltam a aceitar clique
#### Corrigido
- Depois de arrastar a divisória entre a conversa e a página ao lado, o app podia ficar como se o arrasto nunca tivesse terminado: a divisória ficava azul e seguia o mouse sem clicar, e nenhuma página embutida (Navegador, Vídeo bíblico, terminal) aceitava clique; clicar nelas só pintava uma sombra azul por cima. Só fechar e abrir o app resolvia. Agora o arrasto termina sempre, mesmo quando o botão é solto fora da divisória, a janela perde o foco ou a tela recolhe no meio do movimento.
- A divisória passa a acompanhar o mouse durante todo o arrasto, mesmo quando ele sai de cima dela.
- O mesmo vale para a divisória do "lado a lado" dentro do Navegador.

### Conversas: quando a box fica sem memória, a conversa nova espera a vez em vez de travar todas
#### Novo
- Se a memória da sua box está no limite, a conversa que você inicia fica na fila com o aviso "Sua box está no limite de memória: esta conversa começa quando outra terminar" e começa sozinha quando há folga. As conversas em andamento não são interrompidas, e a única conversa aberta nunca fica esperando. Antes, abrir muitas conversas ao mesmo tempo podia travar a box inteira.
- Depois de 15 minutos na fila sem a memória voltar, a conversa termina com um erro que diz o que fazer (esperar as outras terminarem ou pedir mais memória ao admin).
#### Corrigido
- Conversa encerrada pelo limite de 2 horas numa mensagem só (ou de 15 minutos sem sinal) no meio do trabalho mostra o aviso para mandar "continua", em vez de ganhar uma resposta do modelo de reserva, que dizia que ia continuar e não fazia nada.

### Conversa: Opus e Sonnet passam à versão 5.6, e o menu de modelos mostra a versão que responde de fato
#### Novo
- O Opus e o Sonnet do seletor de modelo passam à versão 5.6 (o Fable segue no 5.2 e o Haiku no 5.5).
#### Corrigido
- No Claude Code Compartilhado o menu de modelos dizia só "Opus", sem a versão, e as respostas ainda saíam do Opus 5.5: a versão dependia do Claude Code instalado na máquina, que estava antigo. Agora quem decide a versão é o backend, igual em todas as máquinas, e o menu e o rodapé mostram o nome completo ("Opus 5.6").
- O nome do modelo no menu e no rodapé passa a ser conferido com quem respondeu de fato: se a máquina responder com outra versão, é essa que aparece.
#### Fica para depois
- O agente do WhatsApp de uma conta recém-pareada ainda nasce configurado com o Opus 5.5; a troca depende de conferir o OpenClaw das máquinas.

### Módulos: importar pelo link aceita repositório maior
#### Mudou
- Importar um módulo pelo link recusava o repositório com mais de 5000 arquivos ou 300 MB. O limite subiu para 20000 arquivos e 500 MB: agora cabe o repositório que guarda junto o que foi feito com o módulo, como as histórias do Vídeo bíblico.
#### Corrigido
- Quando o repositório passava do tamanho por pouco, a recusa dizia o mesmo número dos dois lados ("tem 300 MB; o limite de um módulo é 300 MB"). Agora o tamanho é arredondado para cima.

### Módulos: a página de um módulo abre outra tela dela numa aba nova
#### Adicionado
- A página de um módulo pode abrir o detalhe de uma etapa numa aba nova do app, ao lado do painel (por exemplo "Temas · Estúdio Flovatar · Curtos"). Clicar nessa aba copia o ID dela, com a tela no fim, como nas outras abas de módulo.

### Navegador: a conversa que você não está acompanhando trabalha em silêncio
#### Corrigido
- Uma conversa que usa o Navegador sem você estar nela não traz mais a janela, a página Navegador nem a aba para a frente a cada página que abre. Só a conversa que você acompanha (a última que você pôs na frente) abre aba na sua frente; as outras abrem e trabalham em segundo plano, e você vê o selo delas na faixa de abas quando quiser olhar.
- O selo da aba mostra o nome da conversa. Antes mostrava o começo do código dela, que era a data ("2026-12-") igual em todas as abas.
- O print que o agente tira de uma aba que não está à vista sai com a página de verdade. Antes podia sair vazio, e o agente abria a página de novo para conseguir ver.
- Quando a aba não pode ser capturada (janela do app minimizada, por exemplo), o agente recebe um aviso claro em vez de uma imagem vazia.

### Página de vendas do meu-bot-video
#### Novo
- agentesgrok.com/lp-meu-bot-video apresenta o meu-bot-video: como um vídeo nasce, o que vem na assinatura, o preço e o que é preciso ter no Mac. O download continua em agentesgrok.com/meu-bot-video.

### Botões dos módulos: o pedido chega inteiro à caixa do chat
#### Corrigido
- O pedido que o botão de um módulo põe na caixa do chat era cortado em 500 caracteres, e os cuidados do fim (o que não fazer, quando parar) se perdiam. Agora ele chega inteiro, até 4.000 caracteres. A página continua só preenchendo a caixa: quem envia é você.

### WhatsApp (OpenClaw): mudar "Quem o agente responde" ficou rápido e não mostra mais "No change" como erro
#### Corrigido
- Escolher "só você", "todo mundo" ou "lista" numa máquina ocupada (instalando a voz, reiniciando o OpenClaw) podia terminar em "não consegui mudar a política: No change", mesmo com a escolha gravada. Agora, quando a máquina passa do prazo, o app confere o que ficou gravado: se é a sua escolha, segue sem erro; se ainda não é, diz que a máquina está ocupada e pede para conferir em um minuto.
#### Melhorado
- A mudança de "Quem o agente responde" é gravada de uma vez só, em vez de seis gravações em fila: leva poucos segundos.

### Admin: histórico de memória e processador por usuário, e onde a máquina aperta primeiro
#### Novo
- Preparar máquina ganhou o item "Medidor de recursos": a máquina passa a guardar, de minuto em minuto e por 30 dias, quanto de memória e de processador cada usuário usou e quantas conversas rodava. A medição sozinha não muda o teto de ninguém: isso só acontece nas boxes que o super admin marcar como elásticas.
- Para o super admin, a aba Usuários mostra o bloco "Gargalo": qual recurso aperta primeiro (memória ou processador), com que folga, quem ficou sem folga no período e quantos usuários como os de hoje ainda cabem. A conta é pelo uso medido, não pela soma dos tetos.
- Para o super admin, a coluna RAM de cada usuário mostra a memória hora a hora das últimas 24 horas contra o aperto dele; passar o mouse mostra o pico, o uso típico, o máximo de conversas ao mesmo tempo e quanto custa cada conversa.

### Admin: memória elástica, o teto de RAM que acompanha o uso (só o super admin)
#### Novo
- O super admin pode marcar uma box como "elástica" na aba Usuários, com uma faixa (de 3072 a 10240 MB, por padrão): o teto de RAM dela sobe um degrau de 1 GB quando a memória aperta e a máquina tem folga, desce quando o uso cai e cede quando a máquina inteira aperta. Nunca fica abaixo do base. Os outros usuários continuam com teto fixo.
- Começa em modo de simulação: nada muda na máquina, e a linha da box mostra o que o teto faria ("simulação: o teto seria 5120 MB"). Depois de conferir, "Ligar de verdade" passa a aplicar; dá para voltar à simulação ou desligar.
- A linha da box mostra a última mudança com o motivo, e avisa quando a máquina negou a subida mais de 3 vezes em 24 horas: é o sinal de que ela ficou pequena para os usuários que tem.
- "Preparar máquina" mostra o Medidor de recursos como "falta" até a máquina receber a versão nova dele.

---

## 22 de dezembro de 2026 · v1.15.0

### Acervo à venda no Marketplace
#### Novo
- O Acervo, a página com tudo o que o seu agente sabe fazer, agora é vendido sozinho no Marketplace, por R$ 97 por mês, entre os Módulos. O plano Pro continua incluindo o Acervo.

### Acervo: adicional do meu-bot
#### Novo
- O Acervo passa a ser um adicional do meu-bot: quem não tem o plano Pro pode ter só a página Acervo. Ele ainda não está à venda no Marketplace: por enquanto é liberado por cortesia.

### Acervo no Claude Code Compartilhado
#### Novo
- No Claude Code Compartilhado, o Acervo aparece na lateral para quem tem o adicional Acervo ou o plano Pro, como já acontece com o Navegador. Sem eles, continua fora.
- No Acervo do Claude Code Compartilhado não aparece mais a seção das skills do agente do WhatsApp, que lá não existe.

### Quem entra: os selos dizem qual chave é cada uma
#### Melhorado
- No cartão "Quem entra", duas chaves do mesmo tipo na mesma conta apareciam como "você você" ou "cliente cliente", e parecia repetição. Agora cada selo diz qual é: "você · app admin" e "você · chave pessoal", "cliente · aparelho 1" e "cliente · aparelho 2", "entrega · caixa" e "entrega · auditoria". Com uma chave só, o rótulo continua curto.

### Vigia de acessos: a máquina registra quem entrou por SSH
#### Novo
- Preparar máquina ganhou o "Vigia de acessos": a própria máquina passa a registrar na auditoria do root quem entrou por SSH (como root, ou um admin numa box), com o nome vindo da chave que o super admin autorizou, e não do que o app de quem entrou diz.
- O vigia avisa quando aparece numa conta uma chave que ninguém autorizou pelo meu-bot, e tira a cópia que um admin autorizado deixar na própria conta para continuar entrando depois de revogado.

### Admin só entra nas boxes que o super admin autorizar
#### Novo
- meu-bot-admin-gestao, aba Usuários: o cartão "Quem entra" mostra as chaves que abrem cada conta da máquina (root incluído) e de quem é cada uma: você, um admin, o cliente ou uma chave desconhecida. Avisa quando alguma chave que não é sua entra como root.
- O super admin autoriza e revoga cada admin por box, tira uma chave desconhecida e copia o código de acesso da box para mandar ao admin autorizado. A autorização fica num arquivo da máquina que a box não consegue mudar; revogar vale para as próximas entradas.
- Preparar máquina ganhou o item opcional "SSH só por chave", que desliga a senha no SSH da máquina.
#### Mudou
- A chave que o meu-bot-admin põe numa conta passa a levar o nome do admin, e o registro de auditoria dessa ação mostra a impressão digital da chave.

### Admin: Auditoria e Preparar máquina no desenho novo
#### Mudou
- A Auditoria do meu-bot-admin segue o desenho das outras páginas: os selos dizem se a central e a cópia da máquina estão íntegras, a tabela fica numa caixa com mais respiro e o texto de cada registro ocupa a largura que sobra. Em janela estreita o registro continua uma lista compacta.
- O Preparar máquina mostra cada item com ✓ ou ✗ na frente e um selo à direita ("ok", "falta" ou "com você"); o resultado de "Aplicar o que falta" aparece numa faixa com ícone.

### Admin: Claude Code Global e Link Público no desenho novo
#### Mudou
- As páginas Claude Code Global e Link Público Global do meu-bot-admin seguem o desenho das outras: o estado de cada conta do rodízio aparece num selo colorido, "ligado" e "desligado" ganham um ponto, as tabelas ficam numa caixa com mais respiro e o resultado de cada ação aparece numa faixa com ícone.
- Em janela estreita (iPhone Duo fechado), cada conta do rodízio, cada usuário e cada item no ar vira um cartão com os mesmos botões, em vez de uma tabela que rolava de lado.

### Admin: a página Suporte no desenho novo
#### Mudou
- A página Suporte do meu-bot-admin segue o desenho da página Usuários: a saúde da máquina, a licença, o uso do app e o progresso nos tutoriais mostram ✓ ou ✗ na frente de cada linha, o cartão "Conta e licença" ficou dividido em partes com título (conta, licença gravada na máquina, devices e ajustes), cada device mostra o estado num selo e os erros e resultados das ações aparecem numa faixa com ícone.
- O cartão de backup e os Registros ganharam o mesmo desenho; os botões e o que cada um faz continuam iguais.

### Admin: a página Usuários no desenho novo
#### Mudou
- A página Usuários do meu-bot-admin ficou mais fácil de ler: disco, RAM, boxes e CPU aparecem em blocos com o número em destaque (a RAM com barra), os avisos ganharam uma faixa com ícone, as chaves de "Quem entra" e a pressão de cada box viraram selos, e a tabela dos usuários tem cabeçalho e linhas com mais respiro.
- Em janela estreita (iPhone Duo fechado), cada usuário vira um cartão com os mesmos campos e botões, em vez de uma tabela que rolava de lado.

### Anexos na conversa: arquivos na conversa, um adicional que se liga na página Módulos
#### Novo
- Anexos na conversa: com o adicional ligado, um clipe ao lado do Novo anexa imagens, PDFs e qualquer arquivo à mensagem, e arrastar arquivos para a caixa de escrever também anexa. Cada arquivo vira uma etiqueta em cima do campo, com o nome, o tamanho e um × para tirar, e a mensagem pode ir só com os anexos.
- O bot lê cada arquivo antes de responder, nos modos Conversa e Agente. Quando o bot roda em outra máquina, o app leva os arquivos até lá antes de mandar a mensagem.
- Os anexos são o adicional "Anexos na conversa", R$ 97 por mês, à parte do plano, no meu-bot e no Claude Code Compartilhado. Ele fica no novo bloco "Adicionais" da página Módulos: sem o adicional, o cartão tem "Assinar", com o pagamento no navegador; depois do pagamento, o cartão passa a "Ligar", sem reiniciar o app. Desligado, o clipe some e a caixa fica como antes.
#### Mudou
- Arrastar um arquivo para a caixa de escrever deixou de escrever o caminho dele no texto. Com os anexos ligados, o arquivo vira anexo; sem eles, aparece na conversa um aviso com o botão que abre a página Módulos.

### Auditoria no admin: limpar a tela e páginas
#### Novo
- A aba Auditoria do meu-bot-admin-gestao ganhou o botão "Limpar": a tela fica vazia e passa a mostrar só o que acontecer dali em diante. Nada é apagado: os registros continuam guardados na central e na máquina, "Ver" os traz de volta e a prova exportada leva todos. A própria limpeza fica registrada.
- Histórico grande vem em páginas de 25 registros, com "Mais novos" e "Mais antigos".
#### Melhorado
- Em janela estreita, cada registro da auditoria aparece num bloco, sem colunas espremidas.

### Admin: box suspensa deixa de derrubar as conexões da máquina
#### Corrigido
- "Atualizar todas" terminava em "0 atualizada(s) · … Connection closed" quando uma box estava suspensa: o admin tentava entrar numa conta que a máquina recusa de propósito. Agora a aba Usuários mostra o selo "suspensa", o botão não a conta, e ela atualiza sozinha quando for reativada.
- A box suspensa sai da lista do seletor do admin (uma nota diz quais ficaram de fora) e da varredura de saúde. As tentativas repetidas nela faziam a máquina recusar também as conexões boas do admin, e telas como a Auditoria falhavam com "Connection closed".

### Conversa: as ferramentas do agente num cartão só
#### Mudou
- As ferramentas que o agente usa numa resposta aparecem juntas num cartão recolhido. Enquanto ele trabalha, uma linha mostra ao vivo o que está fazendo; no fim, vira "Usou N ferramentas" com um resumo, e cada ferramenta se abre para mostrar os comandos e o resultado.

### Contas do Claude: a máquina que responde pelas contas adicionadas não aparece mais como "deslogada"
#### Corrigido
- Quem saía do Login padrão e ficava só com as contas adicionadas via "Claude Code · deslogado" na lateral, o tutorial 1 de volta a pendente e a boas-vindas pedindo para entrar no Claude Code, com o Claude respondendo normalmente. Agora a lateral diz "Claude Code · N contas" e o tutorial 1 fica concluído.
- O seletor de máquinas e o resumo do suporte também deixam de dizer "Claude Code deslogado" numa máquina em que as contas adicionadas respondem.
- No WhatsApp pelo OpenClaw, o agente recém-instalado passa a usar o Claude também quando a máquina responde só pelas contas adicionadas.

#### Mudado
- Na lista "Contas do Claude nesta máquina", o cartão "Login padrão" deslogado não aparece mais quando outra conta já responde. Ele continua aparecendo quando está logado, ou quando é a única conta da máquina.
- No tutorial "Mais contas do Claude", o resumo diz "N contas" (sem "além da principal") quando a máquina não tem o Login padrão.

### Computador: à venda avulso no Marketplace
#### Novo
- O Computador, a tela da máquina do bot ao vivo, agora também é vendido sozinho no Marketplace, por R$ 97 por mês: com ele, a página Computador aparece na lateral e abre liberada. O Pro continua incluindo o Computador.
- Sem o Pro nem o Computador, a página mostra a oferta e o botão leva direto ao Computador no Marketplace.

### Contas do Claude: "Conferir tudo" para o super admin
#### Adicionado
- Na lista "Contas do Claude nesta máquina", ao lado da contagem ("10 contas"), o super admin ganhou o botão "Conferir tudo": a máquina relê na hora o uso da sessão e da semana de todas as contas do rodízio, e a lista volta com os números de agora. Antes, o uso de uma conta só mudava quando ela respondia a alguém, e conta parada mostrava o percentual de horas atrás. Conferir não gasta o limite de nenhuma conta; a que não responder fica como estava, e o recado diz quantas foram lidas. O botão aparece depois que o Claude Code Global da máquina for atualizado.

### Configurações: Aparência, Notificações, Texto, Segurança, Recursos e Avançado em cartões
#### Mudou
- Cada ajuste dessas páginas fica numa linha de um cartão: o nome e o interruptor em cima, a explicação logo abaixo, sem passar por baixo do interruptor.
- Em Notificações, o "Testar" virou uma linha própria, "Enviar um aviso de teste", com a dica de permitir as notificações caso o aviso não apareça.
- Em janela estreita, a escolha do tema ocupa a largura toda e "Igual ao do computador" cabe no botão.
#### Corrigido
- Em "Sua conta", duas leituras da licença feitas em seguida não deixam mais a resposta mais antiga pintar por cima da nova.

### Configurações com desenho novo: janela maior e "Sua conta" em cartões
#### Mudou
- As Configurações abrem numa janela maior, com a lista dos assuntos mais folgada à esquerda.
- "Sua conta" foi redesenhada em cartões: a conta com a foto (ou a inicial), o e-mail e o botão Sair; a licença deste bot numa tabela, com o estado em destaque, os add-ons em etiquetas e uma barra de quantos aparelhos estão em uso; e os aparelhos numa lista, um por linha, que abre para mostrar os apps e as versões de cada um.
- O aviso de que a sua conta tem uma licença para usar neste bot virou uma faixa em destaque, com o botão ao lado.
- Em janela estreita, as Configurações ocupam a janela inteira: primeiro a lista dos assuntos e, ao tocar em um, o assunto com "‹ Configurações" para voltar.
#### Corrigido
- No modo gravação, o e-mail da conta também some da linha de resumo de "Sua conta".

### Console: o Marketplace vem primeiro
#### Mudou
- No console da conta, o Marketplace passou a ser o primeiro item do menu, antes da Visão geral, no celular e no computador; ao entrar, a Visão geral continua sendo a página que abre.

### Console da conta no celular
#### Melhorado
- O console da conta no celular ganhou abas embaixo e o menu "Mais"; o Marketplace ficou mais fácil de ler em tela pequena.
- No computador, o menu lateral do console ganhou ícones novos e grupos, e o Tema e o Sair ficam no menu da conta, aberto pelo seu nome no pé da lateral.

### Tutorial 2: "Ajustes e histórico" fica como você deixou
#### Corrigido
- No tutorial "Mais contas do Claude", o cartão "Ajustes e histórico" podia reabrir sozinho logo depois de fechado, quando a lista de contas era relida no mesmo instante. Agora ele fica fechado.

### Contas do Claude: ocultar uma conta da lista
#### Adicionado
- Cada conta da lista "Contas do Claude nesta máquina" ganhou o botão "Ocultar", ao lado do "Remover": ela some da lista só neste computador e continua no rodízio. As ocultas ficam em "Ocultas", no fim da lista, com o botão "Mostrar" para trazê-las de volta.

### Controle externo (MCP): mandar mensagem a uma conversa pelo id
#### Novo
- `conversa_enviar` aceita o `id` da conversa (de `conversas_listar`): a mensagem vai àquela conversa sem trazê-la para a frente, e a tela de quem está usando o app não muda. Antes só dava para mandar na conversa da frente, e quem tocava várias conversas por fora precisava trocar a aba da pessoa a cada mensagem.

### Controle externo (MCP): agora um adicional, e você escolhe o que o Claude Code ou o Cursor vê
#### Novo
- O Controle externo (MCP), que deixa o Claude Code ou o Cursor do seu computador usar o app por você, agora é um adicional de R$ 97 por mês, entre os Módulos do Marketplace. O plano Pro e o teste grátis de 3 dias continuam incluindo.
- Em Configurações › Controle externo (MCP), você liga e desliga o que o cliente vê, por grupo: Conversas, Interface do app, Navegador, Terminais e tela dividida, Estado e diagnóstico. Depois de mudar, reconecte o Claude Code ou o Cursor para ele ver a lista nova.
- Em Módulos › Adicionais, um cartão novo mostra se o Controle externo está liberado e leva direto à escolha.
#### Mudou
- Sem o Pro e sem o adicional, o Claude Code ou o Cursor recebe um aviso de que o Controle externo agora é um adicional e de onde assinar. A porta, a chave e o que estava ligado ficam guardados: assinou, volta a funcionar sem reinstalar.
- Numa instalação nova, o Controle externo começa desligado.
- O Permitir suporte e o Inspector continuam funcionando para todo mundo, e abrir o Inspector não liga mais o seu Controle externo.

### Conversa: caixa de escrever e linha de uso com desenho novo
#### Mudou
- A caixa de escrever virou um cartão só: o campo em cima, que cresce com o texto, e embaixo os botões de modo à esquerda e "Novo" e "Enviar" à direita.
- A linha de uso, acima da caixa, mostra o modo numa etiqueta colorida e os limites de sessão e da semana em barras, com o percentual em destaque. A barra fica amarela perto do limite e vermelha quando ele está no fim. Em janela estreita a linha tira primeiro o que importa menos e nunca corta um item no meio.
- O tempo até a renovação do limite aparece como "agora" (antes, "now").
- A seta que recolhe a caixa de escrever fica no fim da linha de uso; com a caixa recolhida, a mesma seta a traz de volta.
- Os botões de modo usam ícones simples (balão para Conversa, robô para Agente), no lugar do mascote.
- Menos movimento: saíram o brilho que corria nos botões "Enviar" e "Novo" e os mascotes que saltavam do "Novo".
- No modo de depuração, a faixa com a versão e o estado do app passou do alto para o rodapé da janela.

### Conversa: barra do topo, aba e conversa vazia com desenho novo
#### Mudou
- Na barra do topo, o avatar da sua conta passou para o fim, depois de "Configurações"; a versão e os selos ficam antes do "Buscar". O nome da máquina ficou um pouco maior.
- Na aba da conversa, o modo aparece numa etiqueta colorida, da mesma cor da etiqueta da linha de uso.
- Uma conversa nova, ainda sem mensagens, mostra o aviso de abertura no meio da tela, com um ícone e o nome do bot em destaque. Depois da primeira mensagem ele volta a ser a linha discreta do alto.

### CRM: à venda avulso no Marketplace
#### Novo
- O CRM próprio, com o agente anotando as conversas do WhatsApp, agora também é vendido sozinho no Marketplace, por R$ 97 por mês. O Pro continua incluindo o CRM. No Gmail, o CRM aparece pela extensão do Navegador, que vem com o Navegador do agente ou com o Pro.
- Sem o Pro nem o CRM, o tutorial do CRM leva direto ao CRM no Marketplace.

### A faixa "Escrever" só aparece numa conversa
#### Melhorado
- Com a barra de escrever recolhida (Cmd+B), a faixa "⌃ Escrever" aparecia também em páginas como Usuários, Suporte e Auditoria, onde não há o que escrever. Agora ela só aparece com uma conversa na frente; nas páginas, a barra volta pelo Cmd+B.

### Fila de mensagens: um adicional que se liga na página Módulos
#### Mudou
- Escrever a próxima mensagem enquanto o agente ainda responde passou a ser o adicional "Fila de mensagens", R$ 97 por mês, à parte do plano, no meu-bot e no Claude Code Compartilhado. Com ele ligado, o que você manda durante a resposta entra na fila acima da caixa e segue sozinho, uma mensagem de cada vez.
- Sem o adicional (ou com ele desligado), a caixa de escrever espera a resposta terminar, como era antes da fila.
- O cartão "Fila de mensagens" fica no bloco "Adicionais" da página Módulos, ao lado dos Anexos: sem o adicional, "Assinar", com o pagamento no navegador; depois do pagamento, "Ligar", sem reiniciar o app. Na conta de super admin, a fila já vem incluída e ligada.

### Conversa: dá para escrever enquanto o agente responde
#### Melhorado
- A caixa de escrever não trava mais durante a resposta: o que você manda entra numa fila acima da caixa e sai sozinho, na ordem, quando a resposta termina.
- Cada mensagem da fila pode ser editada (volta para a caixa) ou tirada; "Limpar" esvazia a fila.
- Parar a resposta, ou uma resposta com erro, pausa a fila em vez de mandar a próxima: as mensagens ficam, e "Enviar agora" retoma.

### Admin: rodízio de contas legível com a lateral aberta
#### Corrigido
- Em Claude Code Global, com a lista lateral aberta, o estado de cada conta ("disponível", "no limite até…") aparecia partido letra a letra e o e-mail quebrava no meio. Agora a conta mostra o número em cima e o e-mail embaixo, o estado fica numa linha só e, quando a página fica estreita, cada conta vira um cartão (o mesmo vale para as tabelas de Usuários e Link Público).

### Google e E-mail: à venda avulso no Marketplace
#### Novo
- A Conta Google e o E-mail agora também são vendidos juntos, sozinhos, no Marketplace, por R$ 97 por mês: com eles, as páginas Conta Google e E-mail aparecem na lateral e o agente lê o Gmail por você. O Pro continua incluindo os dois.
- Sem o Pro nem o Google e E-mail, as duas linhas saem da lateral; o bloqueio leva direto ao Google e E-mail no Marketplace.

### Barra lateral: cartão do Claude Code no alto, com interruptor e nível de acesso
#### Mudou
- O estado do agente (WhatsApp, Claude Code, modo grátis, Este computador) subiu do pé da lateral para um cartão logo abaixo da máquina, com o título da seção acima e cada linha separada por um fio.
- "Claude Code · global" agora mostra o nome e a etiqueta "global" na ponta da linha.
- "Este computador" liga e desliga por um interruptor, no lugar dos botões "ligar" e "desligar".
- Abaixo dele, o nível de acesso é um seletor com "Acesso completo" e "Só a pasta". Escolher "Acesso completo" abre a mesma confirmação do sistema do tutorial 20; "Só a pasta" vale na hora e mostra a pasta logo abaixo.
- A busca de conversas desceu para depois das Páginas e fica grudada no alto quando a lista rola.
- A página aberta aparece em azul claro, com o ícone azul e o nome em negrito.

### Barra lateral com desenho novo
#### Mudou
- A barra lateral agora é uma coluna da janela, do alto até o rodapé, ao lado da conversa e da caixa de escrever. A conversa fica num cartão próprio.
- No alto da lateral, a máquina desta janela aparece num cartão: clicar nele abre o seletor de máquinas. Logo abaixo vem a busca.
- As páginas (Tutoriais, Acervo, Navegador…) ficam numa seção "Páginas", já aberta, que rola junto com as conversas. O título recolhe e mostra a seção.
- As conversas aparecem com o título em negrito, a data na ponta e a prévia embaixo, sem o círculo com a inicial. A conversa que está na frente fica em destaque.
- O estado do agente (WhatsApp, Claude Code, modo grátis) desceu para um cartão no pé da lateral: "Agente · 0 de 2 prontos".
- O botão que mostra e esconde a lista saiu da linha das abas e foi para a barra do topo, logo no começo.

### Janela estreita: a lista abre como gaveta
#### Mudou
- Com a janela estreita (até 760 px), a lista de conversas não toma mais a tela inteira: ela abre por cima da conversa, como uma gaveta, e o resto fica escurecido atrás.
- A gaveta fecha no ×, ao lado do nome da máquina, clicando fora dela, com Esc ou ao abrir uma conversa ou página. O botão da lista na barra do topo (ou Cmd+B) abre e fecha.
- Sem nenhuma conversa aberta a gaveta já vem aberta, e agora dá para fechá-la e ver a tela de início.
- Na janela estreita, a faixa de depuração mostra cada informação numa linha, sem cortar o texto com reticências.

### Barra lateral recolhida vira uma coluna de ícones
#### Mudou
- Recolher a lista de conversas não some mais com a barra lateral: fica uma coluna estreita com os ícones da máquina, da busca, de cada página (com o número de tutoriais por fazer), das conversas e do agente.
- Clicar num ícone abre a lateral no lugar dele: a lupa já com o cursor na busca, o agente com o cartão aberto. A bolinha da máquina abre o seletor de máquinas.
- O ícone do agente ganha um ponto âmbar quando falta conectar algo.
- O botão da lista alterna entre a lateral inteira e a coluna de ícones, e o app lembra a escolha. "Recolher tudo" (Cmd+B) continua escondendo a lateral inteira e, ao voltar, ela aparece como estava.

### Console: o Marketplace organizado por categoria, com filtros e cartões novos
#### Melhorado
- O Marketplace do console abre com um topo novo e mostra os itens em seções (Plano, Módulos, Apps, Adicionais e Extras), cada uma com a sua contagem.
- Dá para filtrar por categoria e por situação (Você tem, Disponível, Em breve), junto com a busca; o filtro fica no endereço, para mandar o link.
- A seção Módulos mostra também os módulos que estão chegando (Navegador do agente, Anexos na conversa, Computador, Google e E-mail, CRM), como "Em breve" até entrarem à venda.
- Os cartões ganharam ícone, até três benefícios, a linha do que é preciso ter antes ("Exige o Claude Code Compartilhado"), o preço em destaque e o botão Contratar no que a conta ainda não tem, com o rodapé sempre alinhado embaixo.
- No celular (360 px) os filtros rolam de lado numa linha só e os cartões ficam numa coluna; claro e escuro.

### Claude Code Compartilhado: o modelo mais avançado vira um adicional de R$ 97 por mês
#### Novo
- No Claude Code Compartilhado, o modelo mais avançado do Claude (hoje o Fable) passa a ser um adicional de R$ 97 por mês, contratado no Marketplace. Quem não contrata conversa do Opus para baixo: no botão de modelo, embaixo do balão, o Fable aparece com cadeado e o preço, e o toque abre o Marketplace no item. O adicional vale em até 5 minutos depois do pagamento.
- Quem usa a própria conta do Claude (o meu-bot comum e o "Este Mac") continua escolhendo o Fable sem pagar nada a mais.

### Jogo da cobrinha vira módulo, e Módulos é a tela de quando todas as abas fecham
#### Novo
- O jogo da cobrinha agora é um módulo que você escolhe ter ou não: em Módulos, no bloco "Já incluído", o cartão "Jogo da cobrinha" tem "Ligar" e "Desligar".
- Tutorial 22 "Jogo da cobrinha": mostra como ligar o módulo, jogar e tirá-lo quando não quiser mais.
#### Alterado
- Ao fechar todas as abas, a página Módulos aparece no lugar da cobrinha. Com o módulo ligado, a cobrinha volta a ocupar a tela sem abas.
- A página Módulos passa a existir também em "Este Mac".

### Módulos: escolha quais aparecem na lateral
#### Novo
- Na ficha de cada módulo, ao lado de "Testar conexão", há o "Mostrar na lateral". Marcado, o módulo ganha uma linha em Páginas, na lateral, que abre a página dele (o Estúdio, por exemplo) ou, se ele não tem página, a ficha. Todo módulo ligado já entra marcado; desmarque o que não quiser ver ali, e ele não volta sozinho. A escolha vale por máquina.

### Módulos: página redesenhada, com o convite e o guia para criar o seu módulo
#### Adicionado
- A página Módulos ganhou a faixa "Para quem cria" e o guia "Como criar um módulo", que explica o que o repositório precisa ter, como importar pelo link e como compartilhar. Publicar no Marketplace e vender suporte aparece como "em breve".
#### Alterado
- Módulos ficou mais fácil de ler: os botões do topo ao lado do título, cada produto e "Meus módulos" em cartões, o repositório e o commit em destaque na linha de origem, e os três vistos do que acontece ao importar pelo link. Em janela estreita tudo vira uma coluna só.

### meu-bot: a lateral mostra só o que você tem
#### Mudou
- No meu-bot, o Acervo, a Conta Google, o E-mail, o Computador e o Navegador passam a ser adicionais: a página só aparece para quem tem o adicional dela ou o plano Pro. No plano grátis ficam os Tutoriais, os Módulos e a instalação do agente. Nada é apagado: as skills, a conta Google conectada e os dados continuam na máquina, e a página volta quando o adicional volta.

### Importar skill ou módulo: o recado de repositório privado diz o que fazer
#### Corrigido
- Ao importar uma skill ou um módulo de um repositório privado, o recado só dizia que a máquina não tinha acesso e mandava conectar o GitHub, mesmo no app que não tem essa tela (como o Claude Code Compartilhado). Agora ele diz para deixar o repositório público no GitHub e tentar de novo, e só oferece conectar o GitHub onde o app tem como fazer isso; no caso dos módulos, diz o comando para logar o git do seu computador.

### Recados do meu-bot no app
#### Novo
- O meu-bot pode deixar um recado para você: ele chega como notificação e fica num cartão "meu-bot" no topo do app (no seletor e na janela) até você tocar em "Dispensar". Quando o recado tem um botão, ele abre o link no navegador.
- No console, em Perfil, a nova chave "Recados no app" desliga as ofertas e novidades. Os recados que o suporte escreve só para você continuam chegando.
- No meu-bot-admin-gestao, cada conta da janela Contas ganhou o botão "Recado", e a nova vista "Recados" manda para um grupo (teste grátis acabou, em teste, Free, máquina sem backend, app antigo), com a contagem antes do envio e o que chegou, foi clicado e foi dispensado. Quem já recebeu um recado de grupo nos últimos 7 dias fica de fora do próximo.

### Navegador do agente: à venda avulso no Marketplace
#### Novo
- O Navegador do agente agora também é vendido sozinho no Marketplace, por R$ 97 por mês: com ele, a página Navegador abre liberada e o agente navega por você, no meu-bot e no Claude Code Compartilhado. O Pro continua incluindo o Navegador.
- No Claude Code Compartilhado, a página Navegador só aparece na lateral para quem tem o adicional. Quem administra já o tem.
- Ligar o 🤖 do Navegador numa máquina que ainda não tinha o lado do agente agora o prepara sozinho, como o 📱 do WhatsApp já fazia.

### Limite de uso: a conversa retoma sozinha quando o limite volta
#### Novo
- Quando as contas do Claude chegam no limite com a resposta pela metade, a conversa avisa "Retomo sozinho às 08:21, de onde parei" e, nessa hora, manda "Continue de onde parou." por você. O aviso tem um Cancelar. Se o computador estava dormindo na hora, a retomada sai quando ele acorda (até 12 horas depois).
- Se a retomada não tiver resposta (a máquina fora do ar, o limite ainda não voltou), o app tenta de novo em 5, 15 e 30 minutos antes de deixar com você.
#### Mudou
- Uma resposta que para no limite de uso pausa a fila de mensagens, como qualquer resposta que não terminou bem; a retomada solta a fila de novo.
- Controle externo (MCP): `conversas_listar` mostra `retomaEm` nas conversas que vão retomar sozinhas.

### Limite de uso no meio da resposta: a conversa segue na próxima conta
#### Corrigido
- Quando a conta do Claude batia o limite de uso com a resposta já pela metade, a conversa acabava em "[erro … limite de uso da conta]" e ficava parada até alguém escrever, mesmo com outra conta livre na máquina. Agora a resposta continua na próxima conta, de onde parou, com o aviso de troca de conta na conversa.
- Sem outra conta livre, a resposta ainda para no limite, mas o trabalho feito até ali fica guardado: ao mandar "continue", o agente retoma do ponto em que estava em vez de recomeçar de um resumo da conversa.

### Claude Code Compartilhado: sem limite de contas por participante
#### Mudou
- Cada participante pode pôr no rodízio quantas contas do Claude quiser; antes a quarta era recusada ("você já tem 3 contas no rodízio"). Vale com o backend 1.18.25.

### Seletor com desenho novo
#### Mudou
- A tela de escolher o bot ficou mais limpa: cabeçalho com ícone e a versão num selo, abas com a contagem de máquinas, busca com lupa e um rodapé que mostra a sua conta e o prazo do plano.
- "Sincronizar ssh", "Intro" e "Onboarding" saíram do rodapé e ganharam uma linha própria, acima de "Mais opções".
- No meu-bot-admin a cor de destaque passou a ser verde (o meu-bot continua azul), para dar para saber em qual app se está só de olhar. Os botões abaixo da lista (Adicionar, Nova VPS, Sincronizar ssh, Produtos, Contas) ganharam ícones.
- As janelas Produtos, Contas, Contas deste Mac e a de alívio acompanham os mesmos botões, abas e campo de busca.
- Saíram o brilho colorido atrás do título e o brilho que corria no botão "Abrir".

### Seletor: lista e detalhe da máquina mais fáceis de ler
#### Mudou
- Cada máquina da lista ocupa duas linhas: o nome em destaque e, embaixo, o endereço. À direita aparecem "janela aberta", quando ela já está aberta, e há quanto tempo a máquina foi vista.
- Ao escolher uma máquina pronta, o estado dela aparece num cartão organizado (sistema, arquitetura, o agente instalado e os modelos), em vez de uma frase corrida. Aviso e erro usam o mesmo cartão, em amarelo e vermelho, com um ícone.
- Em janela estreita o cartão passa para uma coluna e nada fica cortado.

### Seletor: cabeçalho mais limpo, sem a linha das teclas
#### Mudou
- Saiu do alto do seletor a linha "↑ ↓ escolhe · Enter abre · Esc fecha". As teclas continuam funcionando como antes.

### Selos PRO e DEPURAÇÃO mais discretos
#### Mudou
- Na barra do topo, o selo PRO ficou num azul suave, como no seletor de máquinas, e o selo DEPURAÇÃO, quando ligado, aparece em âmbar.

### Máquina com muitas boxes: o app não derruba mais as próprias conexões
#### Corrigido
- Com muitas boxes na mesma máquina, abrir o app ou o seletor podia mostrar "inacessível por SSH: Connection closed" (ou "reset") numa box que estava no ar, e o admin podia falhar numa leitura com o mesmo erro. O app abria dezenas de conexões de uma vez no mesmo endereço, e a máquina descarta as que passam do limite dela. Agora ele abre no máximo 4 conexões novas por endereço ao mesmo tempo e as outras esperam a vez.

### Status line à venda no Marketplace
#### Novo
- A Status line, a linha embaixo da conversa que mostra o modelo, o contexto, a sessão, a semana e o espaço, agora é um adicional de R$ 97 por mês, entre os Módulos do Marketplace. O plano Pro continua incluindo a Status line.
- Sem o Pro e sem o adicional, a linha não aparece. Os avisos de limite do Claude e a página Contas Claude continuam para todo mundo.

### Admin: box suspensa sai também do seletor do meu-bot deste Mac
#### Corrigido
- A box suspensa continuava no seletor do meu-bot e do staging do Mac do admin, que tentavam entrar nela a cada abertura. Agora o admin tira o atalho dela do `~/.ssh/config` (com cópia antes) e o põe de volta, pela aba Usuários, quando ela é reativada.

### Admin: o seletor aberto não tenta mais entrar na box suspensa
#### Corrigido
- Com o seletor do admin na tela, o app ainda tentava ler o plano da box suspensa a cada minuto, e a máquina seguia contando recusas de login deste Mac. Agora a box suspensa não é contatada por nenhum caminho automático.

### Configurações: a escolha do tema cabe nos botões
#### Corrigido
- Em Configurações › Aparência, o texto "Igual ao do computador" quebrava em duas linhas e saía por baixo do botão. Agora cada botão tem a largura do próprio texto e os três ficam enquadrados, na janela larga e na estreita.

### Claude Code Compartilhado: o terminal da máquina é só do super admin
#### Mudou
- No app que abre direto na máquina do produto (como o Claude Code Compartilhado), só o super admin abre o terminal. Para as outras contas, o Cmd+J, o "Terminal" da paleta, o "Rodar no terminal" dos blocos de código e o "Testar no terminal" dos tutoriais não aparecem ou não abrem, e o app recusa por baixo qualquer outro caminho. Nos apps em que a máquina é sua, o terminal segue como sempre.

### Teste grátis: nos 3 dias, todos os recursos
#### Mudou
- Durante os 3 dias de teste grátis, os Anexos na conversa e a Fila de mensagens também ficam liberados (e já ligados), como o resto do Pro. Quando o teste acaba, eles saem junto, e voltam se você assinar o adicional.

### Tutoriais: desenho novo do guia e do tutorial 2 "Mais contas do Claude"
#### Mudou
- O guia de todos os tutoriais ficou mais limpo: cada passo aparece num cartão, o que já foi feito ganha um ✓ com a linha "concluído" e o botão de reabrir o passo fica à direita, em vez de um link no meio do texto.
- No tutorial 2, cada conta do Claude aparece num cartão com as iniciais, o estado num selo colorido ("em uso", "quase no limite", "no limite"), duas barras com o uso da sessão e da semana e os botões à direita. A conta que está respondendo fica destacada.
- Três cartões curtos explicam como o rodízio funciona na sua máquina, no lugar do parágrafo comprido de antes, e o topo da lista mostra quantas contas há, quantas são suas e quantas estão em uso.
- "Adicionar conta" virou um botão largo no fim da lista. As últimas trocas de conta e os percentuais de troca ficam em "Ajustes e histórico", que abre com um clique.
- Em janela estreita (iPhone Duo fechado), cada cartão empilha o nome, as barras e os botões, sem nada cortado.
#### Corrigido
- Com duas ou mais contas suas no rodízio, a frase dizia "estão no rodízio e atende". Agora concorda: "atendem".

---

## 18 de dezembro de 2026 · v1.14.0

### Diagnóstico do computador: rede e sono não contam mais como erro do app
#### Mudou
- No console (Devices) e no meu-bot-admin-gestao (Contas), o diagnóstico que o app envia separa o que veio de fora do app: computador sem internet, dormindo ou com a conexão com a máquina cortada. Essas linhas aparecem num bloco próprio, "Rede e sono", e o selo "N erros no log" passa a contar só as falhas do app. Vale para os diagnósticos enviados pela versão nova do app.

### Login do Claude: cancelar encerra o login também na máquina
#### Corrigido
- Cancelar o login do Claude (ou fechar a janela dele) parava só a conexão deste computador: na máquina, o login seguia rodando, esperando um código que nunca viria, e os abandonados se acumulavam. Agora o cancelamento encerra o login na máquina, um login novo da mesma conta encerra a sobra do anterior, e todo login tem prazo: sai sozinho depois de 11 minutos.

### Marketplace de staging: o adicional "Modelo mais avançado" à venda por R$ 97/mês
#### Novo
- No staging, o adicional "Modelo mais avançado" do Claude Code Compartilhado entra no Marketplace e no console por R$ 97 por mês, com o produto do Modo Teste da AbacatePay, para a compra de teste. Em produção ele ainda não está à venda e nada muda.

### Conversa: o botão de modelo mostra a conta certa logo ao abrir
#### Corrigido
- Logo depois de a máquina reiniciar, o botão de modelo e o estado da conta do Claude descreviam o login padrão da máquina, e só passavam a mostrar a conta que responde depois da primeira mensagem. Agora mostram desde o começo a conta que vai responder.

### Este computador: o endereço gravado na máquina é sempre o da conexão que ficou
#### Corrigido
- Depois de o computador acordar, a conexão de volta do "Este computador" podia subir duas vezes no mesmo segundo. Uma das gravações do endereço na máquina falhava ("não gravei o estado na máquina"), o agente podia ficar com o endereço da conexão errada e uma conexão sobrava rodando sem uso. Agora só uma conexão sobe por vez e o que fica gravado é o estado final.

### Conversa: botão para escolher o modelo do Claude, e a queda no limite desce até o Haiku
#### Novo
- Embaixo do balão do modo, um segundo botão mostra a inicial do modelo do Claude que responde agora (F, O, S ou H). Clique para escolher entre Fable, Opus, Sonnet e Haiku. A escolha vale para a máquina da janela, em todas as conversas, e fica guardada. O botão aparece nas conversas do Claude, quando o backend da máquina é o 1.18.23 ou mais novo.
#### Mudou
- Quando o modelo em uso bate o limite e não há outra conta no rodízio, o bot desce um degrau por vez (Fable, Opus, Sonnet, Haiku) e avisa na conversa. Antes ele só caía do Fable para o Opus e parava ali. O degrau de baixo segue por 1 hora; o botão fica âmbar e o menu diz qual modelo está no limite.
- O rodapé da conversa mostra o nome do modelo ("Fable 5.2") em vez do nome técnico ("claude-fable-5-2[1m]").

### Máquina remota: o app não acusa "backend parado" quando só a conexão caiu
#### Corrigido
- Depois de o computador dormir, o app podia mostrar e gravar no log "backend parado" com o backend da máquina funcionando: o que tinha caído era a conexão. Agora ele confere a conexão antes de culpar o backend, e quando não consegue ler o log da máquina diz "sem conexão com a máquina".
- O app percebe o sono que o macOS não avisa (os despertares curtos de tampa fechada) e confere os túneis antes de usá-los.
- Some do log o erro "rebuild do forward falhou: Cannot set properties of undefined", que aparecia quando a conexão era refeita enquanto o app reabria o encaminhamento.

---

## 16 de dezembro de 2026 · v1.13.0

### Claude Code Global: o admin marca quem remove contas do rodízio pelo app
#### Novo
- No meu-bot-admin, em Claude Code Global › Claude Code Compartilhado, o bloco "Quem remove contas do rodízio pelo app" mostra quem já tem o botão "Remover" (o super admin, pela conta) e deixa marcar um usuário da própria máquina. Serve para a box criada à mão, que não recebia a marca sozinha: marcada, a conta de super admin que entra por ela passa a ver o "Remover" na lista do rodízio. Vale na hora, sem reiniciar o serviço, e dá para desmarcar no mesmo lugar.

### Console: a Auditoria em páginas, e o super admin limpa o registro
#### Novo
- Console › Auditoria: as três tabelas vêm em páginas de 25 linhas, com "Anterior" e "Próxima". O registro de ações deixa de parar nas 500 mais recentes: dá para ir até a primeira ação, e o filtro procura no registro inteiro, não só no que está na tela.
- Console › Auditoria: o super admin pode apagar o registro de ações inteiro com "Limpar registro" (dois cliques), também em produção. Contas, assinaturas e pagamentos não mudam; fica uma linha dizendo quem limpou.
#### Corrigido
- Console no celular: a página não rola mais de lado quando há uma tabela larga. Só a tabela rola, dentro do próprio painel.

### Contas do Claude: o aviso de que deu certo sai em verde
#### Corrigido
- No tutorial "Contas", o aviso "✓ A sua conta entrou no rodízio como Conta 5" aparecia em vermelho, como se fosse erro. Agora o que deu certo sai em verde, e só o erro fica em vermelho.

### Seletor: instalação com barra de progresso, e o botão de instalar pisca
#### Melhorado
- Instalar o backend, o Claude Code e os outros itens do seletor agora mostra uma barra com a porcentagem e o tempo decorrido. A porcentagem é uma estimativa (o instalador não informa quanto falta) e só chega a 100% quando ele termina.
- Quando a máquina escolhida ainda precisa de instalação, o botão "Instalar backend" (e os equivalentes, como "Instalar Claude Code") pisca, para ficar claro que é ali que se clica.
- Enquanto o app instala sozinho na sua máquina, o aviso deixa de aparecer em vermelho, como se fosse erro, e o botão de instalar dá lugar à barra.
#### Corrigido
- "O backend não instalou: instalador saiu com código 127": clicar em "Instalar backend" enquanto o app já instalava sozinho rodava duas instalações na mesma pasta, e uma derrubava a outra. Agora há uma instalação por máquina de cada vez; quem clica acompanha a que já está em andamento.

### Contas do Claude: o e-mail da conta aparece, e o botão de adicionar não trava mais
#### Novo
- Na lista do rodízio, cada conta que você pôs mostra o e-mail dela embaixo do número, para distinguir uma da outra. O super admin vê o e-mail de todas as contas; os outros participantes continuam vendo só o número.
#### Corrigido
- O botão "Adicionar a minha conta ao rodízio" ficava apagado quando havia um login do Claude esperando o código em outro lugar do app, e parecia que só dava para pôr uma conta. Agora ele avisa do login pendente e, ao clicar, cancela aquele login e começa o da conta nova.

### Claude Code Global: conta recusada pela Anthropic não derruba mais a conversa
#### Corrigido
- Quando a Anthropic recusava uma conta do rodízio (por exemplo, a organização dela desligou o uso da assinatura no Claude Code), a conversa de quem caía nessa conta falhava com "agente falhou" e a resposta vinha do modelo de reserva. Agora a máquina passa para a próxima conta na mesma hora, e a conta recusada sai do rodízio sozinha, com o motivo à vista do administrador.

### Claude Code Compartilhado: a tela do participante fica mais limpa
#### Mudou
- No Claude Code Compartilhado, a lista conta a conta do rodízio (Conta 1, Conta 2, com os percentuais de sessão e de semana) sai do tutorial "Contas" para o participante. Ele continua vendo a conta que ele mesmo pôs no rodízio e se ela está pronta ou caiu. O super admin segue vendo a lista inteira ali, com o "Remover".
- A linha "Troca de conta ao passar de…" (os limiares de sessão e de semana) passa a aparecer só para o super admin no Compartilhado.
- A lista das contas do rodízio sai da lateral, embaixo de "Claude Code · global", em todas as máquinas: ela repetia o que o tutorial "Contas" já mostra.

### Contas do Claude: o super admin remove uma conta do rodízio pelo próprio app
#### Novo
- No tutorial "Contas", quem é super admin vê o botão "Remover" ao lado de cada conta do rodízio do Claude Code Global (por exemplo, uma "Conta 3" que ficou fora do rodízio) e a tira dali com dois cliques, sem abrir o meu-bot-admin. A conta do login do administrador da máquina não sai por esse botão. Para os outros participantes nada muda: a lista segue sem botões.

### Mensagens do Suporte Claude dentro do chat
#### Novo
- O suporte do meu-bot pode responder dentro da sua conversa: a mensagem aparece como "Suporte Claude", com cor própria, e chega com uma notificação. O agente não responde a ela, mas leva em conta o que o suporte disse na próxima resposta.
- No meu-bot-admin, a conversa da pessoa no espelho ganhou o campo "Responder como Suporte Claude", e cada mensagem enviada mostra se já chegou ao app dela.

### Uso do compartilhado: cada conta do Claude com o número do app e o e-mail
#### Novo
- Na tela "Uso do compartilhado" (console e meu-bot-admin-gestao, só super admin), cada conta do Claude do rodízio aparece com o mesmo número que o app mostra ("Conta 4") e o e-mail dela embaixo.
#### Corrigido
- Conta que o administrador desligou do rodízio aparecia como "disponível" nessa tela. Agora aparece como "desligada".

---

## 13 de dezembro de 2026 · v1.12.0

### Agente: até 250 passos por mensagem
#### Mudou
- O agente parava no meio de um trabalho longo ao chegar em 30 passos numa mensagem só (programar 9 vídeos pediu três "continua"). Agora o limite é de 250 passos por mensagem; quando ele chega, o aviso para mandar "continua" segue igual. O agente do WhatsApp não mudou.

### Módulos: importar pelo link aceita atalhos internos do repositório
#### Corrigido
- Importar um módulo pelo link recusava qualquer repositório com atalhos (symlinks), como o `meu-bot-video-biblia`. Agora os atalhos que apontam para dentro do próprio repositório passam; os que apontam para fora dele (caminho absoluto ou que sai da pasta), em círculo ou quebrados continuam recusados, e a prévia diz qual atalho é o problema.

### Módulos: importar pelo link do repositório
#### Novo
- Em Módulos › Meus módulos dá para colar o link do repositório de um módulo (seu, de outra pessoa ou um fork que você mudou), ver nome, descrição, requisitos, porta, versão, arquivos e commit, e instalar com um clique. É grátis.
- Os módulos importados aparecem em "Meus módulos", com Atualizar (mostra o commit novo antes de trocar) e Remover (os dados do módulo ficam).
- Um fork com o mesmo identificador de um módulo que você já tem pode substituí-lo depois da sua confirmação; um módulo que usaria a porta de outro é recusado, com o motivo.
- Módulos que dependem de outro (como a folha de quadros, que usa o vídeo generativo) ligam o outro antes, sozinhos.

---

## 13 de dezembro de 2026 · v1.11.0

### Atalhos na Área de Trabalho no Windows
#### Novo
- No Windows, o seletor de máquinas passou a ter o botão de atalho de cada máquina, como no Mac: ele cria um atalho na Área de Trabalho, com ícone próprio, que abre direto a janela daquela máquina. O botão de alívio na mesa também.

### Computador no Windows
#### Novo
- No Windows, o meu-bot passou a ter a página Computador, como no Mac: a tela do computador do agente, ao vivo, para quem tem o Pro. Vale para as máquinas por SSH e para o "Este Windows".

### Controle externo (MCP) no Windows
#### Novo
- No Windows, Configurações passou a ter a seção "Controle externo (MCP)", como no Mac: o Claude Code ou o Cursor do seu computador pode ver e usar o app. Quem já tinha o app instalado no Windows a recebe desligada; você liga quando quiser.
- O botão "Instalar" do Claude Code funciona no Windows, com o Claude Code do instalador oficial ou do npm. Sem o Claude Code no computador, continua valendo o "Copiar comando", para colar no PowerShell.
#### Corrigido
- No Windows, depois de um "Permitir suporte", o controle do app podia continuar aberto até o app fechar. Agora ele fecha quando o suporte desliga, a não ser que você mesmo tenha ligado o controle externo.
- Os textos do controle externo diziam "neste Mac" também no Windows. Agora dizem "neste computador".

### Controle externo (MCP): cada app mostra só as ferramentas que tem
#### Melhorado
- O controle externo passou a mostrar ao Claude Code e ao Cursor só as ferramentas que o app tem. Num app sem o Navegador, as do Navegador não aparecem mais; num app que abre numa máquina só, abrir a janela não pede o nome da máquina; e as páginas oferecidas são só as do app.
- Em Configurações › Controle externo, a explicação fala só do que o app tem (não cita mais o Navegador nem o WhatsApp num app que não os tem).
#### Corrigido
- Pedir ao app, pelo controle externo, uma ferramenta que ele não tem demorava de 15 a 20 segundos e terminava com um motivo errado. Agora a resposta vem na hora, com o motivo certo.
- Dividir a tela pelo controle externo com uma página que o app não tem não fazia nada e respondia que deu certo. Agora é recusado.
- O retrato do app (ferramenta `estado`) consultava o WhatsApp, o modo grátis e a Conta Google mesmo no app que não os tem.
- A ferramenta `app` listava "local" como máquina também no Windows, e as máquinas do `~/.ssh/config` num app que só abre uma.

### Windows: a barra do app vai até o topo da janela
#### Mudou
- No Windows a janela perdeu a barra de título branca do sistema: a barra do app vai até o topo, com os botões de minimizar, maximizar e fechar à direita, no tema claro e no escuro. Vale para a janela principal, o seletor e a janela de alívio.
- O menu do Windows (Arquivo, Editar…) deixou de aparecer; os atalhos dele continuam valendo (Ctrl+vírgula abre as Configurações, Ctrl+Shift+N abre outra janela).
- Em janela bem estreita no Windows, o botão Configurações da barra fica só com o ícone.
#### Corrigido
- No Windows, com o modo de depuração ligado e o túnel com erro, a janela ganhava barras de rolagem: o texto da faixa de depuração ficava mais largo que a janela. Agora ele é cortado com reticências (o texto inteiro aparece ao passar o mouse).

### Navegador do agente no Windows
#### Novo
- No Windows, o agente passou a usar o Navegador do app, como no Mac: com o 🤖 "agente pode usar" ligado na aba Navegador, ele abre páginas, lê, clica e digita nas abas dele. O Gmail do agente também.
- No Windows, o controle externo (MCP) ganhou as ferramentas do Navegador.
#### Corrigido
- A skill de subir site com senha no Cloudflare não achava o arquivo do portão de senha na máquina: o instalador do Navegador não o enviava. Agora envia.

### Windows: os textos falam de Ctrl e do seu Windows
#### Corrigido
- No Windows, a paleta de comandos, as dicas dos botões, o tour e os tutoriais ainda diziam "Cmd+" e "Option+". Agora dizem "Ctrl+" e "Alt+"; para os atalhos que valem dentro do terminal, "Ctrl+Shift+".
- No Windows, vários textos diziam "neste Mac", "no Finder" e "Keychain" (conta, módulos, Conta Google, link público, seletor de máquinas). Agora dizem "neste Windows", "no Explorador de Arquivos" e "cofre de senhas".

### Tutoriais em janela estreita
#### Corrigido
- Com a janela bem estreita, os cartões da página Tutoriais espremiam o texto em uma palavra por linha. Agora o texto fica ao lado do ícone e os botões descem para a linha de baixo.

### WhatsApp (Hermes): a conversa mostra o histórico inteiro, e limpar apaga de vez
#### Corrigido
- A conversa de um contato abria vazia quando ele ficava algumas horas sem escrever: o Hermes encerra a sessão sozinho, e o app lia só a sessão em andamento. Agora a conversa traz tudo o que está guardado na máquina.
- "Limpar histórico" falhava nas máquinas em que o Hermes foi instalado por git (o app procurava o Python dele na pasta errada).
#### Mudou
- "Exportar" uma conversa do WhatsApp leva até as 1.000 mensagens mais recentes (eram 200); a aba da conversa continua mostrando as 200 mais recentes.
- No Hermes, "Limpar histórico" de um contato agora apaga de vez as mensagens guardadas na máquina, além de fazer o agente recomeçar do zero. Não dá para desfazer, e por isso pede confirmação ("Apagar de vez").
- O interruptor da lista do WhatsApp virou "arquivadas e excluídas" para todos: as conversas e os grupos que você excluiu da lista aparecem ali, para ler, restaurar ou limpar o histórico.

### WhatsApp pela UAZAPI: tutorial 21 para configurar pelo app
#### Novo
- Tutorial 21, "WhatsApp pela UAZAPI", nas máquinas em que o Hermes usa a UAZAPI: confere e troca o servidor e o token da instância, conecta o número por QR ou por código, desconecta, e mostra se as mensagens estão chegando (religa a entrega e troca o endereço público). O token fica só na máquina.
- No WhatsApp dessas máquinas, o botão "Configurar a UAZAPI" abre o tutorial.
#### Corrigido
- O endereço do servidor da UAZAPI agora precisa ser `https://`: antes o app aceitava `http://` e o token ia sem proteção.

---

## 12 de dezembro de 2026 · v1.10.0

### Claude Code Global: você vê as contas que respondem por você, pelo número e sem e-mail
#### Novo
- Quem usa o Claude Code Global agora vê cada conta do rodízio ("Conta 1", "Conta 2") com o uso da sessão e da semana, se está no limite e quando volta, e qual respondeu por último. Aparece embaixo de "Claude Code · global", na lateral, e no cartão "Contas do Claude nesta máquina".
#### Mudou
- O e-mail da conta do admin não aparece mais para quem usa o Claude Code Global. Embaixo da conversa, no lugar dele, fica "Claude Code Global · Conta 2".

### Módulos no Windows: o download não trava mais numa pasta que o Windows não deixou apagar
#### Corrigido
- No Windows, os módulos podiam nunca baixar, com o erro "EPERM, Permission denied … .baixando". O app não conseguia apagar a pasta temporária do download (o git grava arquivos somente leitura, e o antivírus segura a pasta por instantes), e daí em diante toda tentativa parava nela. Agora ele solta o somente leitura e tenta de novo. Sem os módulos, o Claude Code do app não reconhecia pedidos como "permitir suporte".

### Claude Code no Mac: salvar o vídeo ou o áudio da página aberta no Navegador
#### Novo
- A ferramenta `nav_midia` lista o que a página carregou (endereço, tipo, duração) e salva o arquivo neste Mac, em ~/Downloads ou no caminho que você disser — sem procurar o botão de download do site. Ela baixa o mesmo endereço público que a página usou: arquivo atrás de login, ou tocado por fluxo (blob:), não vem, e o motivo aparece escrito.

### Este computador no Windows: a pasta escolhida agora fica
#### Corrigido
- No Windows, "Escolher pasta" aceitava a pasta e a perdia em seguida: a linha continuava em "nenhuma pasta escolhida" e a ponte não ligava. O app gravava o caminho (`C:\…`) e o descartava ao ler de volta, por só aceitar caminho começado em `/`. Quem já escolheu só precisa escolher de novo depois de atualizar.
- No Windows, o botão da pasta mostra só o nome dela, e não o caminho inteiro.

### Recursos: baixar o vídeo ou o áudio da página, para quem quiser ligar
#### Novo
- Configurações ganhou a seção "Recursos": funções do app que nem todo mundo precisa. Elas vêm desligadas e cada uma tem o seu interruptor, que vale na hora, sem reabrir o app.
- O primeiro recurso é "Baixar vídeo e áudio no Navegador". Com ele ligado, quando a página aberta no Navegador carrega um vídeo ou um áudio, aparece um ⬇ na barra. O clique lista o que a página carregou e baixa para a pasta Downloads deste Mac, com o andamento na própria lista e, no fim, "Mostrar" para abrir o arquivo no Finder.
- Funciona com arquivos diretos (MP4, WebM, MP3…) e com transmissões HLS (.m3u8), na melhor qualidade que o site oferece. O download usa o seu login no site, então vale para o que você já consegue assistir.
- Transmissão HLS sai em .mp4 quando o ffmpeg está instalado no Mac; sem ele, fica em .ts (abre no VLC ou no IINA), e a lista avisa.
- Vídeo protegido por DRM e transmissão ao vivo não são baixados: a linha diz o motivo em vez de falhar no meio.
#### Mudou
- No meu-bot-staging o ⬇ já aparecia sozinho. Agora ele é um recurso: quem usava liga uma vez em Configurações › Recursos.

### Claude Code Compartilhado: a máquina aprende a receber a conta de cada participante
#### Novo
- A máquina do Claude Code Compartilhado passa a poder receber, no rodízio de todos, a conta do Claude que um participante entrar, e a exigir que cada participante tenha uma. As duas coisas nascem desligadas e ainda não têm tela: nada muda no uso de hoje.
#### Mudou
- A lista de contas do rodízio vem sempre pela ordem dos números ("Conta 1", "Conta 2", "Conta 3").

### Claude Code Compartilhado: entre com a sua conta do Claude e ela atende todos
#### Novo
- No Claude Code Compartilhado, o cartão "Mais contas do Claude" ganha o botão "Adicionar a minha conta ao rodízio": você entra com uma conta do Claude sua (Pro, Max ou Team) e ela passa a atender você e os outros participantes. Antes do login, o app avisa para quem a conta vale e que só o administrador a tira do rodízio.
- A sua conta aparece na lista como "Conta 3 · sua". Os outros participantes veem só "Conta 3".
- Quem precisa de uma conta própria no rodízio e ainda não tem vê "Claude Code · falta a sua conta" na lateral e, na conversa, um cartão com o botão "Entrar com a minha conta". Configurações, "Permitir suporte" e "Este computador" continuam funcionando.
- Quem está em cortesia vê até que dia usa o rodízio sem conta própria.
- Para o administrador, a aba "Claude Code Global" mostra de quem é cada conta, quem está em dia, em cortesia ou sem conta, e os dois interruptores da máquina: aceitar as contas dos participantes e exigir a conta de cada um. Os dois nascem desligados.
#### Mudou
- No Claude Code Compartilhado, a conta que você entra não fica mais "só sua": toda conta nova vai para o rodízio de todos. Conta gratuita, ou que já está no rodízio por outro participante, é recusada com o motivo.

### Claude Code Compartilhado: a máquina fica sabendo quem está em cortesia e quem paga
#### Novo
- A conta passa a dizer à máquina do Claude Code Compartilhado quem precisa ter uma conta do Claude própria no rodízio: quem paga o módulo precisa; quem está em cortesia, não, até o prazo dela. A exigência continua desligada na máquina.
#### Corrigido
- Um participante que ficasse sem o Claude Code Global na máquina (a chave dele apagada ou trocada) agora é religado sozinho em até um minuto.

### Contas do Claude: responde sempre a que tem mais folga de limite
#### Mudou
- No rodízio de contas do Claude, quem responde primeiro agora é sempre a conta com mais folga de limite. A opção "pela ordem da lista" e as setas ↑ ↓ saíram, tanto na aba Claude Code Global quanto em "Mais contas do Claude".
- A conta que vinha respondendo uma conversa continua nela enquanto a diferença de folga para a melhor for pequena, para a conversa não recomeçar do zero em outra conta a cada mensagem.
- Cada conta do Claude Code Global tem um número fixo ("Conta 3"), que não muda quando outra conta sai nem passa para uma conta nova. A aba Claude Code Global mostra esse número ao lado do e-mail.

### Claude Code Compartilhado: a venda diz que as contas são de todos
#### Mudou
- O cartão de assinatura do app, a ficha do Marketplace e a página de download do Claude Code Compartilhado passam a dizer como o produto funciona agora: as contas do Claude são de todos os participantes, num rodízio só, e para participar você assina e entra com uma conta do Claude sua (Pro, Max ou Team).
- A página de privacidade diz o que acontece com a conta do Claude em que você entra na máquina compartilhada: ela atende também os outros clientes, o administrador vê o e-mail dela e os outros veem só o número.

### Uso do compartilhado: a conta passa a receber quanto cada cliente gasta
#### Novo
- A máquina compartilhada manda à conta, a cada 10 minutos, quanto cada usuário gastou das contas do Claude no dia: tokens, conversas e vezes no limite. São só quantidades, nunca o conteúdo das conversas.
- O super admin ganha a leitura de quem pesa mais no período (hoje, 7 ou 30 dias), com o nome e o e-mail de cada cliente. A tela vem na próxima versão.
#### Mudou
- A página de privacidade passa a dizer que a conta guarda essas quantidades por 120 dias.

### Uso do compartilhado: a tela de quem mais pesa nas contas do Claude
#### Novo
- O super admin vê quem mais usa as contas do Claude que os clientes do Compartilhado dividem. A tela fica no console, no menu "Uso do compartilhado", e no meu-bot-admin-gestao, em Contas › "Uso do compartilhado".
- O período pode ser hoje, 7 dias ou 30 dias. No alto aparecem as contas do Claude, com o percentual da semana e da sessão.
- Cada cliente aparece com a fatia do limite, os tokens, as conversas, as vezes que bateu no limite, a última atividade e a curva por dia. "Detalhe" abre o uso por dia, por conta do Claude e por modelo.
- Os usuários da máquina que não são de cliente entram somados numa linha só, sem nome.
#### Mudou
- Na lista das contas do Claude, o login padrão vem primeiro.

### WhatsApp (Hermes): máquinas que usam a UAZAPI mostram o número
#### Corrigido
- Numa máquina em que o Hermes recebe o WhatsApp pela UAZAPI, a linha do WhatsApp dizia "conectado · sem número". Agora ela mostra "WhatsApp (Hermes · UAZAPI)" e o número conectado na instância.
- Nessas máquinas o app não oferece mais "Gerar QR", "Desconectar" nem "Atualizar lista" de grupos: os três são do WhatsApp nativo do Hermes, paravam o agente por alguns segundos e não valiam para o número da UAZAPI. Com o número desconectado, a janela diz que ele é reconectado no painel da UAZAPI.

---

## 11 de dezembro de 2026 · v1.9.0

### Suporte: o diagnóstico do computador mostra o "Este computador"
#### Adicionado
- O diagnóstico que o app manda à conta passa a dizer se o "Este computador" está ligado, em que nível de acesso, por que não ligou e os últimos passos dele, e sai também ao fim de cada tentativa de ligar. Quem dá suporte lê isso nas Contas do admin e no console, sem precisar de print.

### O atalho da conversa aberto no navegador explica o que fazer
#### Corrigido
- Num app que ainda não conhece o atalho "Permitir suporte" (ou a troca de acesso do Este computador), o clique abria o navegador numa página de "não existe". Agora abre uma página do site que diz que o link funciona dentro do app e como atualizar para ele funcionar.

### "Permitir suporte": o suporte entra no app por 2 horas, sem instalar nada
#### Adicionado
- Escreva "permitir suporte" na conversa: o Claude responde com o link, você confirma numa janela do app e quem dá suporte passa a ver a tela do computador, ler o registro e o diagnóstico e mexer no app com você, também no Windows.
- Enquanto o suporte está ligado, uma faixa no alto da janela mostra até quando ele vale e tem o botão Desligar; ele se desliga sozinho em 2 horas e ao fechar o app.

### "Permitir suporte" também pelo menu e pela paleta
#### Adicionado
- Dá para ligar o suporte sem passar pela conversa: menu Ajuda › Permitir suporte (no Windows, a tecla Alt mostra o menu) ou "Permitir suporte" na paleta de comandos. Serve para quando a conversa é justamente o que não está respondendo.

### "Permitir suporte" sem o ponto no botão Configurações
#### Mudou
- Com o suporte ligado, o botão Configurações não ganha mais um ponto azul. O estado e o botão Desligar seguem em Configurações › Suporte, e a conversa avisa quando o suporte liga ou desliga.

### "Permitir suporte" sem prazo e sem balão na tela
#### Mudou
- O suporte fica ligado até você desligar ou fechar o app: não desliga mais sozinho em 2 horas.
- O estado e o botão Desligar ficam em Configurações › Suporte, que também liga o suporte. O balão no alto da janela saiu (atrapalhava a leitura); com o suporte ligado, o botão Configurações ganha um ponto, e a conversa avisa quando ele liga ou desliga.
#### Corrigido
- No Mac, quando o sistema não deixa capturar a tela, quem dá suporte recebe o que pedir (permitir o app em Gravação de Tela) em vez de um erro sem explicação.

### Claude Code Global: quem pesa mais no limite das contas do root
#### Novo
- A aba "Claude Code Global" do admin mostra, por usuário, quanto ele gastou das contas do root nos últimos 7 dias: a fatia do limite, os tokens, as conversas e quantas vezes bateu no limite. Quem pesa mais vem primeiro.
- A máquina passa a registrar por dia os tokens de cada usuário nas contas do root. Guarda só quantidades, nunca o conteúdo das conversas, e só o root lê.
#### Mudou
- Para começar a medir, atualize o intermediário na aba "Claude Code Global". A atualização reinicia o serviço e corta as conversas em andamento de todos os usuários da máquina: combine o horário.

---

## 11 de dezembro de 2026 · v1.8.0

### Claude Code Compartilhado no Windows: "Este computador" explica em vez de falhar
#### Corrigido
- No Windows, clicar em "Este computador" abria o tutorial com o botão "Escolher pasta", que só respondia que não havia ponte. Agora o clique explica que a pasta no computador por enquanto é só do Mac, e que o Claude trabalha na sua máquina compartilhada.

### Claude Code Compartilhado: "Este computador" também no Windows
#### Novo
- No Windows, o Claude da máquina compartilhada agora trabalha numa pasta do seu computador, como no Mac. Da primeira vez, o app baixa e prepara um Linux só para isso (uns 350 MB).
- Os dois níveis do Mac também valem no Windows. "Só a pasta": o Claude só alcança a pasta escolhida. "Acesso completo": ele alcança os seus discos e roda programas do Windows, depois de você confirmar.

---

## 10 de dezembro de 2026 · v1.7.0

### Claude Code Compartilhado no Windows: módulos e diagnóstico
#### Corrigido
- No Windows, ligar um módulo numa máquina remota falhava com "código 2": os scripts chegavam com o fim de linha do Windows. Agora o app os baixa e os manda com o fim de linha do Linux.
- O Claude Code Compartilhado no Windows não pede mais o Ubuntu do "Este Windows": ele trabalha direto na sua máquina compartilhada.
#### Mudou
- No Windows, o módulo "Claude Code" (que trabalha pelo Este computador, por enquanto só no Mac) aparece com o aviso e sem o botão de ligar, para não travar o agente.

---

## 10 de dezembro de 2026 · v1.6.0

### Claude Code Compartilhado: o app pede o acesso e abre sozinho na sua máquina
#### Novo
- Num computador sem o acesso à máquina compartilhada, o app do Claude Code Compartilhado pede o acesso à sua conta, espera a máquina ficar pronta, instala o meu-bot nela e abre sozinho. Enquanto isso, a tela mostra "Preparando a sua máquina…". Isso só acontece depois de a assinatura estar ativa (ou de o acesso ter sido liberado pelo suporte).
- Se a máquina estiver cheia, a tela avisa que o pedido está na fila. Se a assinatura deixar de estar em dia, avisa que o acesso está suspenso.

### Claude Code Compartilhado: cartão de assinatura no lugar do aviso
#### Novo
- Quem abre o app sem a assinatura vê um cartão com o que o Claude Code Compartilhado inclui, o preço (R$ 249 por mês) e o botão "Assinar agora". Ele reabre a página de pagamento se a pessoa fechou sem pagar. Embaixo, uma luz pulsando avisa que o app está esperando o pagamento e libera sozinho.
#### Corrigido
- O app do Claude Code Compartilhado não mostra mais a busca nem a mensagem "Nenhuma máquina ainda…": ele tem uma máquina só, que abre sozinha.

### Diagnóstico: dois avisos deixam de aparecer como erro
#### Corrigido
- Um programa de fora que chama o controle externo (MCP) com o token errado aparece no log como "negado", não como erro: o app recusou, como devia.
- O aviso de máquina em uso tenta de novo depois de 5 segundos quando a máquina não responde na hora em que a janela abre. Se ainda não der, o log diz "adiado" (ele tenta de novo em 5 minutos), e isso não conta mais como erro no diagnóstico.

---

## 9 de dezembro de 2026 · v1.5.0

### Marketplace: o Claude Code Compartilhado à venda por R$ 249/mês
#### Novo
- O Claude Code Compartilhado entra no Marketplace de produção por R$ 249 por mês, com a assinatura pelo console ou pelo próprio app. A página de download do meu-bot-compartilhado deixa de dizer que a assinatura é de teste e leva ao Marketplace.

### Marketplace de staging: o Claude Code Compartilhado à venda por R$ 249/mês
#### Novo
- No staging, o Claude Code Compartilhado entra no Marketplace e no console por R$ 249 por mês, com o produto do Modo Teste da AbacatePay, para a compra de teste. Em produção ele ainda não está à venda.

### Claude Code Compartilhado: sem a assinatura, o app abre o pagamento e destrava sozinho
#### Novo
- No meu-bot-compartilhado (teste e produção), quem entra com uma conta sem o Claude Code Compartilhado vê o aviso e a página de pagamento abre no navegador. Assim que o pagamento é confirmado, o app libera a máquina sozinho, sem precisar abrir de novo.
#### Mudou
- O meu-bot-compartilhado-staging segue a mesma regra da produção: entra o super admin ou quem tem o Compartilhado (no staging, pela compra de teste). Saiu o aviso "só super admin".

### Claude Code Compartilhado: a versão de produção só abre para quem tem o Compartilhado
#### Corrigido
- No meu-bot-compartilhado, uma conta sem o Claude Code Compartilhado (por exemplo, só com o Pro) abria a máquina compartilhada num computador que já tinha o acesso configurado. Agora só abre para quem tem o Compartilhado (pela assinatura ou liberado pelo suporte) ou é super admin; as outras contas veem o aviso "Esta conta ainda não tem o Claude Code Compartilhado…".

### Site: o Windows deixa de ser "versão de teste"
#### Novo
- Em agentesgrok.com, "Baixar para Windows" entrega o meu-bot estável, e a página de cada app (meu-bot, meu-bot-compartilhado, meu-bot-video) oferece o instalador estável dele para Windows. O site de staging continua entregando a versão de teste.
- Os textos de Windows deixam de dizer "versão de teste". O passo a passo do aviso do Windows ("Mais informações" › "Executar assim mesmo") continua, porque o instalador ainda não tem a assinatura da Microsoft.

### Marketplace: o Vídeos passa a R$ 997/mês e entra à venda em produção
#### Novo
- O Vídeos entra no Marketplace de produção por R$ 997 por mês.
#### Mudou
- No staging, o Vídeos passa de R$ 197 para R$ 997 por mês (produto novo no Modo Teste).
- A página de download estável do Vídeos deixa de dizer "ainda de uso interno" e leva ao Marketplace, como a do Compartilhado.

### Windows: o app estável sai para Windows
#### Novo
- A versão estável do meu-bot passa a sair também para Windows (x64), com o instalador na release e a atualização automática conferida pela assinatura da release. Ela instala numa pasta própria e fica ao lado do meu-bot-staging.
- Os apps derivados com Windows na ficha (meu-bot-compartilhado, meu-bot-video) também ganham o instalador de Windows na versão estável.
- O instalador ainda não tem a assinatura da Microsoft: o Windows mostra o aviso "O Windows protegeu o computador" na instalação ("Mais informações" › "Executar assim mesmo").

### Site: o botão de Windows nunca fica sem arquivo
#### Corrigido
- Quando a versão estável mais nova ainda não tem o instalador de Windows, o botão "Baixar para Windows" entrega o da versão estável anterior que tem. Se nenhuma tiver, entrega o da versão de teste, como era antes. A página do Claude Code Compartilhado continua sem oferecer a versão de teste.

---

## 9 de dezembro de 2026 · v1.4.0

### Claude Code Compartilhado: a conta guarda o pedido de acesso à máquina
#### Novo
- O app do Claude Code Compartilhado vai poder pedir o acesso à máquina com a chave do próprio computador, e o usuário da pessoa na máquina é criado sozinho quando a conta tem direito. Esta parte é a da conta: guarda o pedido, diz ao serviço da máquina o que fazer e devolve ao app os dados para conectar. Na versão de teste só o super admin segue o fluxo; na versão estável, só quem tem a assinatura do Claude Code Compartilhado.
- No console, o admin vê em Suporte quem pediu o acesso, em que pé está e o usuário que cada conta recebeu na máquina.

### Claude Code Compartilhado: ligar o acesso completo de novo depois de concluir o tutorial
#### Corrigido
- Depois de concluir o tutorial 20 e voltar para "só a pasta", não havia mais onde ligar o acesso completo. Agora o passo "Ligar o acesso completo" mostra o nível que vale e o link "Trocar", que traz o botão de volta.

### Claude Code Compartilhado: trocar o nível de acesso pelo chat
#### Novo
- Dá para pedir no chat: "pode mudar para acesso completo?". O Claude responde com um link; ao clicar nele, o app pede a sua confirmação e liga o acesso completo. O mesmo vale para voltar para só a pasta.

### Claude Code Compartilhado vira um complemento
#### Novo
- O complemento "Claude Code Compartilhado" entra no catálogo: com ele na licença, o módulo Claude Code do app meu-bot-compartilhado libera e pode ser ligado na máquina compartilhada. Antes o módulo aparecia na página Módulos e nunca liberava.

### Módulos: assinar o add-on também na máquina remota
#### Novo
- Na página Módulos de uma máquina remota, o botão "Assinar" aparece como em Este Mac, com o preço do Marketplace. Depois do pagamento confirmado, a licença da sua conta vai para a máquina e os módulos liberam sozinhos, sem pedir nada ao admin.
- Se o add-on já está na sua conta, a página não cobra de novo: mostra "Liberar nesta máquina".
#### Mudou
- Quando a conta já usa a licença em outra máquina, ou a máquina usa a licença de outra conta, a página diz qual é o caso e o que fazer.
- O cartão de login dos apps de um produto e do app compartilhado não fala mais dos 3 dias de teste do Pro, que não valem para eles.

### Botão do WhatsApp ao lado da caixa de mensagem só aparece onde há WhatsApp
#### Corrigido
- O botão de trocar a lista entre o meu-bot e o WhatsApp, ao lado da caixa de mensagem, aparecia mesmo em máquina sem WhatsApp e no Claude Code Compartilhado, que não tem WhatsApp. Agora ele só aparece quando há conversas do WhatsApp para mostrar.

### O app não é mais fechado no meio do uso para ser atualizado
#### Corrigido
- Neste Mac, a reinstalação automática do meu-bot e do meu-bot-admin-gestao fechava o app mesmo com você usando. Agora ela pergunta ao app antes: com uma conversa respondendo, um terminal aberto ou você mexendo no computador nos últimos 10 minutos, o app fica aberto, o Mac avisa "novo esperando você parar de usar" e a troca acontece quando você parar.
- Dois empacotamentos ao mesmo tempo no mesmo Mac não derrubam mais um ao outro.
#### Novo
- Controle externo (MCP): a ferramenta `uso` diz se o app está em uso agora e por quê, para quem automatiza saber a hora de fechar ou atualizar.

### Claude Code Compartilhado: a página Módulos sem o CRM
#### Mudado
- No app que abre direto numa máquina fixa e tem produto de módulos próprio (o Claude Code Compartilhado), a página Módulos mostra só os módulos desse produto: o bloco "Já incluído", com o cartão do CRM, e os add-ons de outros produtos não aparecem mais ali.

### Claude Code Compartilhado: assinar antes de usar, e só os tutoriais do app
#### Novo
- No app de um produto pago que abre direto numa máquina (como o Claude Code Compartilhado), a janela agora começa numa tela de assinatura: "Assinar" com o preço do mês, o pagamento no navegador e, assim que ele é confirmado, o app abre sozinho. Quem já tem a assinatura na conta vê só "Liberar nesta máquina". Até lá, a conversa e o terminal ficam fechados.
- Um app derivado pode mostrar só os tutoriais que fazem sentido para ele. No Claude Code Compartilhado ficam os dois primeiros: entrar no Claude Code e as suas contas do Claude. A contagem, o número na lateral e o "Resetar tutoriais" acompanham.

### Lateral: "Claude Code · global" sem o e-mail
#### Mudou
- Na máquina que responde pelo Claude Code Global do administrador, a linha da lateral diz só "Claude Code · global". Antes mostrava um e-mail entre parênteses, e o global pode ter várias contas.

### Console: o admin dá o Claude Code Compartilhado de cortesia, antes de ele estar à venda
#### Novo
- Em "Dar cortesia", o Claude Code Compartilhado aparece na lista mesmo sem estar à venda no ambiente. É o jeito manual de liberar o compartilhado a uma conta, com prazo e motivo.
- O super admin passa a ter o Compartilhado entre os seus add-ons.

### Site: a página do meu-bot-compartilhado em produção não entrega mais a versão de teste
#### Corrigido
- Em agentesgrok.com/meu-bot-compartilhado, enquanto a versão estável não sai, os botões baixavam o meu-bot-compartilhado-staging. Agora a página diz que a estável ainda não saiu, sem botão, e o link para a versão de teste saiu. A versão de teste continua em site-staging.agentesgrok.com/meu-bot-compartilhado.

### Site: páginas do meu-bot-compartilhado
#### Novo
- agentesgrok.com/meu-bot-compartilhado e agentesgrok.com/meu-bot-compartilhado-staging são as páginas de download do app novo, o Claude Code Compartilhado: a pessoa escolhe baixar para Mac ou para Windows.

### Claude Code Compartilhado: a versão de teste é só para super admin
#### Novo
- No meu-bot-compartilhado-staging, quem entra com uma conta que não é super admin não abre a máquina: vê o aviso "Este é o meu-bot-compartilhado-staging, a versão de teste: só super admin entra. Baixe a versão de produção em agentesgrok.com/meu-bot-compartilhado."

### Console: o Compartilhado aparece como plano, e o admin vê quantas contas têm
#### Novo
- Em Plano e na Visão geral, quem tem o Claude Code Compartilhado vê o selo "Compartilhado" ao lado de Free ou Pro. Os dois convivem: a mesma conta pode ter o Pro e o Compartilhado.
- Na Visão geral do admin, "Todas as contas" ganhou o cartão "Compartilhado": quantas contas têm o add-on hoje, por pagamento, cortesia ou liberação do admin.
#### Corrigido
- Um add-on que a conta tem e que não está à venda no ambiente aparecia pelo nome técnico (por exemplo "meu-bot-compartilhado"). Agora aparece pelo nome do Marketplace.

### Claude Code Compartilhado: só o super admin tira uma conta do Claude da máquina
#### Mudou
- No app que abre direto na máquina do produto, sair do login do Claude Code e remover uma conta do Claude passam a ser só do super admin. Para as outras contas somem o "sair" da lateral, o "Sair e entrar com outra conta" e o "Refazer do zero" do tutorial 1, e o "Sair" e o "Remover" do tutorial 2 (Mais contas do Claude). Entrar, conferir, ligar e desligar do rodízio, ordenar e adicionar conta continuam valendo para todos.
- "Resetar tutoriais", nesse app, não sai mais do login do Claude Code para quem não é super admin.

### Tutorial "Mais contas do Claude" em um passo
#### Mudou
- O tutorial 2 fica com um passo só, "Adicionar outra conta do Claude": a lista das contas, a ordem (setas ↑ e ↓) e as últimas trocas já aparecem nele. Saíram os passos "Ordem de preferência" e "Ver a troca acontecer", que não tinham nada para fazer.

### Lateral: "Ollama · fallback"
#### Mudou
- A linha do Ollama na lateral diz "Ollama · fallback": ele é o modelo simples de reserva, para quando o principal falha. O nome do modelo e onde ele roda aparecem ao passar o mouse. Parado, a linha continua dizendo o motivo ("o ollama-local não responde").

### Modo de depuração: o que a pessoa faz na tela também aparece
#### Novo
- Com o modo de depuração ligado, a faixa do topo e o log passam a mostrar o que a pessoa faz na interface: o botão em que clicou, o atalho que usou e o andamento do tour (vídeo começou, terminou ou foi pulado, cada passo). Antes só aparecia o que vinha de fora, e quem acompanhava não via o que tinha acontecido na tela. Só o nome do controle é anotado: nada do que se digita nem o texto das conversas.

### Apps derivados com versão estável
#### Novo
- O app de um produto de módulos passa a ter versão estável, como o meu-bot: além do app de teste (`meu-bot-<nome>-staging`), sai o `meu-bot-<nome>`, publicado junto com cada versão estável do meu-bot. Os dois abrem lado a lado, cada um com seus dados.

### Apps derivados também para Windows
#### Novo
- Um app derivado (o app de um produto de módulos) pode sair também para Windows: com `"windows": true` na ficha, a release dele traz o instalador ao lado do Mac. No Windows ele instala na pasta própria, sem mexer no meu-bot-staging.

### Marketplace: os Módulos do Diego à venda em produção
#### Novo
- Os Módulos do Diego (R$ 997 por mês) entram no Marketplace de produção, com a página `/marketplace/modulos-do-diego` no site e a assinatura pelo console. Passa a valer quando o site de produção for publicado.

### Janela estreita no jeito do iPhone Duo
#### Alterado
- A janela de uma máquina agora encolhe até 360 px de largura (antes parava em 640) e continua abrindo com 640.
- Com a janela estreita (até 760 px), a lista de conversas e a conversa viram telas separadas, como no iPhone Duo fechado: tocar numa conversa abre a conversa, e o ‹ no canto (ou Cmd+B) volta para a lista.
- Se a lista estava na tela e a janela alarga, a lista fica ao lado da conversa (o Duo aberto).
- Com a janela estreita e nenhuma conversa aberta, a lista não some ao apertar ‹ ou Cmd+B, e fechar a última conversa volta para a lista.

### App derivado: a ficha escolhe as páginas que o app não tem
#### Novo
- Um app derivado pode sair sem as páginas que não fazem sentido para ele: cada uma some da lateral e da paleta de comandos e não abre por caminho nenhum. No Claude Code Compartilhado saem Computador, E-mail, Conta Google (a da máquina; o login da sua conta no app segue igual) e Acervo.
- No Claude Code Compartilhado o WhatsApp também sai: o grupo "Agente" da lateral mostra só o que o app usa, sem a linha do WhatsApp nem o botão de ver as conversas dele ao lado da caixa de mensagem, e o app deixa de consultar o WhatsApp da máquina.

### Apps derivados que abrem direto numa máquina
#### Novo
- Um app derivado pode abrir direto numa máquina remota, sem mostrar a lista de máquinas: a pessoa entra com a conta e já cai na janela dela, no Mac e no Windows.

### Menu da conta: quem tem só o Compartilhado vê "CCC até …"
#### Corrigido
- No menu da conta, quem tem o Claude Code Compartilhado e não tem o Pro via a linha do Pro ou do teste ("Pro até …", "14 dias de teste restantes", "Teste venceu há …"). Agora vê o selo "CCC" e "CCC até" a data em que o Compartilhado vence. Com o Pro valendo, o Pro continua na frente.

### Site: a página do meu-bot oferece Mac ou Windows
#### Novo
- Em agentesgrok.com/meu-bot a pessoa escolhe baixar para Mac ou para Windows. No Windows o botão baixa a versão de teste, e a página avisa disso.

### Modos do bot: os dois do René só aparecem na máquina que os tem
#### Corrigido
- O menu "Como o seu bot trabalha" mostrava "rene-dm" e "rene" em qualquer bot, embora só existam na grokbot-1. Agora eles só aparecem na janela da máquina que de fato os oferece; nas outras (a do meu-bot-compartilhado inclusive) a lista fica com Conversa, Agente e, quando preparado, o Modo grátis. Conversa antiga que estava num deles continua abrindo e deixa trocar de modo.

### Módulos: um módulo pode tirar ferramentas do agente
#### Novo
- Um módulo instalado na máquina agora pode dizer quais ferramentas o agente não usa enquanto ele está ligado (por exemplo, rodar comandos e gravar arquivos na própria máquina). É o que o Claude Code Compartilhado precisa para trabalhar só no computador da pessoa, sem deixar nada na máquina compartilhada.

### Módulos: a página de um módulo que parou volta sozinha
#### Corrigido
- Quando o serviço da página de um módulo (como o Estúdio do Vídeo cartoon) tinha parado na máquina, abrir a página dava "Desligue e ligue o módulo de novo". Agora o app religa o módulo sozinho, com as mesmas opções e credenciais, e abre a página.

### Módulos: o botão "Desligar" volta a desligar
#### Corrigido
- Na ficha de um módulo, o botão "Desligar" aparecia como "Confirmar desligar?" ao abrir a página e clicar nele não fazia nada. Agora o primeiro clique pede a confirmação e o segundo desliga o módulo.

### Produto novo: o roteiro do admin segue o padrão do meu-bot-video
#### Alterado
- No meu-bot-admin, o checklist da página Produtos passa a listar o caminho de hoje: repositório de módulos e app próprio criados dos modelos, versão de teste e estável, Mac e Windows, e as páginas de download no site.

### Onboarding: o cartão e o convite do tour saem da tela quando você abre uma página
#### Corrigido
- Com o tour aberto, abrir uma página (Tutoriais, Módulos, Navegador) deixava o cartão do passo a passo e os mascotes por cima dela. Agora eles saem da tela e voltam quando você volta para a tela inicial.
- O convite "Vamos fazer um tour" também não fica mais por cima da página aberta: aparece na tela inicial.

### Claude Code Compartilhado: acesso completo a este computador, se você ligar
#### Novo
- Abaixo da linha "Este computador" há o botão "acesso completo…". Ligado, o Claude deixa de ficar preso à pasta: roda qualquer comando no seu computador, com os seus poderes, e com isso abre aplicativos ("abre a Calculadora") e mexe em arquivos de fora da pasta. A pasta escolhida vira só o lugar onde ele começa.
- Nasce desligado e pede confirmação. Enquanto está ligado a linha fica em destaque ("Este computador · acesso completo · ligado") e "voltar para só a pasta" fica a um clique.
- Trocar de nível desliga e religa a conexão: o que estava rodando é encerrado. Escolher outra pasta volta para "só a pasta".
- Vale saber: com acesso completo, quem administra a máquina compartilhada também alcança o seu computador inteiro; o macOS pode pedir permissões em nome do app; e, ao desligar, um aplicativo que o Claude abriu continua aberto.
- Com a opção desligada nada muda: o Claude só alcança a pasta, e quando você pede algo de fora ele explica onde ligar.

### Claude Code Compartilhado: "Este computador" enxuto na lateral e tutorial do acesso completo
#### Mudado
- Claude Code Compartilhado: a linha "Este computador" da lateral ficou enxuta. Na linha, só o nome, a bolinha (verde ligado, azul com acesso completo) e o botão de ligar ou desligar; logo abaixo, numa linha só, o nome da pasta e "Escolher pasta". Com o acesso completo valendo, essa linha diz "acesso completo", em azul, com "só a pasta" ao lado. O texto longo de explicação e o botão "acesso completo…" saíram da lateral.

#### Novo
- Tutorial 20, "Acesso completo ao seu computador": explica os dois níveis de acesso, quando ligar o acesso completo, o botão que liga, um pedido de exemplo ("Abra a Calculadora") e como voltar para só a pasta. Clicar na linha "Este computador" abre o tutorial.

#### Corrigido
- O botão "abrir os Ajustes" aparecia abaixo da linha "Este computador" mesmo sem nenhum erro de permissão.

### Claude Code Compartilhado: o Claude trabalha numa pasta do seu Mac, e só nela
#### Novo
- Na lateral, no grupo "Agente", a linha "Este computador" liga o seu Mac à máquina compartilhada: você escolhe uma pasta, clica em ligar, e o Claude passa a ler, criar e alterar arquivos e rodar comandos dentro dela. O resto do computador fica fora do alcance dele.
- Antes de ligar, o app testa o isolamento a cada vez (tenta ler e gravar fora da pasta); se qualquer tentativa passar, a ponte não liga e a linha diz por quê.
- Desligar, ou fechar o app, corta o acesso na hora e encerra o que estiver rodando.
- O app recusa pastas perigosas: o computador inteiro, a sua pasta pessoal inteira, a Biblioteca, pastas escondidas como `.ssh` e as do sistema.
- Vale saber: quem administra a máquina compartilhada alcança o que estiver na pasta enquanto a ponte estiver ligada, e um arquivo com link duro dentro dela (o mesmo arquivo com outro nome fora) fica ao alcance do Claude. O app avisa quando a pasta tem arquivos assim.
- Se o macOS barrar o app numa pasta da Mesa, de Documentos ou de Transferências, a linha mostra o que fazer e um botão que abre os Ajustes no lugar certo.
- No Windows a linha avisa que a ponte ainda só existe no app para Mac.

### Claude Code Compartilhado: preparo da ponte para o Claude trabalhar numa pasta do seu computador
#### Novo
- Um app derivado pode pedir a "ponte local" na ficha (`ponteLocal`): o Claude, que roda na máquina compartilhada, passa a trabalhar numa pasta deste Mac que você escolhe, e só nela. Esta versão traz a base (a ficha, o túnel e as regras de isolamento); a linha "Este computador" da lateral, para escolher a pasta e ligar, chega na versão seguinte.

### Máquina compartilhada: o provisionador cria a box de quem tem direito
#### Novo
- Serviço novo para a máquina compartilhada (roda como root, a cada minuto): lê os pedidos de acesso na conta, cria uma box por conta com as chaves da pessoa, os tetos de RAM e CPU, o "sempre ligado" e o Claude Code Global, e devolve à conta os dados para o app conectar. Sem vaga, responde "máquina cheia".
- Quem perde o direito tem a box suspensa (a conta expira e as sessões caem), sem apagar nada; voltando o direito, ela é reativada.
- Instalação pelo terminal, enquanto o meu-bot-admin não tem o botão: `node scripts/provisionador-instalar.mjs`.

### Site: as páginas do Claude Code Compartilhado dizem o que o app é hoje
#### Mudou
- agentesgrok.com/meu-bot-compartilhado e agentesgrok.com/meu-bot-compartilhado-staging explicam o app como ele está: o meu-bot que abre direto numa máquina compartilhada na nuvem, com o Claude Code já respondendo pela conta padrão do administrador e as suas contas do Claude de reserva. As páginas dizem que é uma assinatura mensal, sem teste grátis, feita dentro do app, e que ela ainda não está aberta ao público. Sai o texto antigo, de "app em construção, sem módulos publicados".

### Site: a página de cada app oferece Mac ou Windows
#### Novo
- Na página de download de um app (como agentesgrok.com/meu-bot-staging), a pessoa escolhe **Baixar para Mac** ou **Baixar para Windows**, cada um com a versão dele. No Windows, o botão do Windows vem na frente.

### Site: página do meu-bot-video estável, e Windows na de teste
#### Novo
- agentesgrok.com/meu-bot-video é a página do app estável de vídeos, no mesmo formato da do meu-bot: a pessoa escolhe baixar para Mac ou para Windows. A página do meu-bot-video-staging também ganha o botão do Windows.

### Tour do meu-bot: não fica mais por cima de uma conversa aberta
#### Corrigido
- Começar o tour com uma conversa já aberta punha o cartão do passo e os mascotes por cima das mensagens dela. Agora o tour começa numa conversa nova e vazia (ou numa vazia que já exista).

### Tour do meu-bot: um vídeo mostra as ações antes de pedi-las
#### Novo
- Ao começar o tour (no convite da primeira abertura ou em Tutoriais), um vídeo de 26 segundos, sem som, roda sozinho mostrando a lista de conversas, a paleta e as Configurações. O passo "1 de 4" só aparece quando o vídeo termina.
- O botão "Pular vídeo" leva direto ao primeiro passo a qualquer momento.
- Com "Reduzir movimento" ligado no sistema, o tour começa direto no primeiro passo, sem vídeo.

### Tour do meu-bot: o vídeo aparece na janela estreita e sem faixas pretas
#### Corrigido
- Na janela de uma coluna, o vídeo do tour começava escondido atrás da lista de conversas. Agora o tour tira a lista da frente ao começar.
- Ao mudar o tamanho da janela, o vídeo ganhava faixas pretas dos lados. Agora ele mantém a proporção e o cartão encolhe junto.

### Máquina com várias contas: o app acha a porta do backend sozinho
#### Corrigido
- Numa máquina com várias contas (como a do Claude Code Compartilhado), a conversa respondia "Backend recusou a chave: chave inválida" no computador que nunca tinha aberto aquela conta: o app mandava a mensagem para a porta padrão, que é o backend de outra conta. Agora ele lê a porta junto com a chave, na própria máquina.

### Tutoriais: botão "Resetar tutoriais"
#### Adicionado
- Em Tutoriais, o botão "Resetar tutoriais" recomeça tudo como numa conta nova: sai do Claude Code, desconecta o WhatsApp, tira a guarda, o objetivo, o Ollama e a status line, esquece o que foi marcado e volta o tour para o começo. Pede confirmação (dois cliques), e se algum passo não der para desfazer, o app diz qual e os outros seguem.

### Claude Code Compartilhado: tutorial "Este computador" e a lateral só com o que o app tem
#### Novo
- Tutorial novo, "O Claude trabalhando no seu computador": em cinco passos você escolhe uma pasta, liga "Este computador", pede ao Claude uma pasta com um arquivo e vê o arquivo aparecer no seu computador. Só aparece no app que tem "Este computador".
#### Mudou
- No Claude Code Compartilhado, o grupo da lateral passa a se chamar "Claude Code" e conta só o que o app tem (a conta do Claude e "Este computador").
- Um app derivado pode sair sem o modo grátis: a linha do Ollama, a opção "Modo grátis" do menu de modos e o tutorial dele deixam de aparecer. No meu-bot nada muda.

---

## 5 de dezembro de 2026 · v1.3.0

### Vídeos vira um complemento
#### Novo
- O complemento "Vídeos" entra no catálogo: com ele liberado na máquina, a página Módulos mostra o módulo de vídeos cartoon de divulgação (você conta a ideia numa frase, escolhe o estilo, e o agente escreve a história, monta o vídeo e pede o seu OK em cada etapa). É também o que o app meu-bot-video-staging abre.

### Vídeos à venda no Marketplace (staging)
#### Novo
- O complemento "Vídeos" aparece no Marketplace do console de teste, a R$ 197 por mês: assinado ou dado como cortesia, ele libera o módulo de vídeos no app meu-bot-video.

### Gestão admin: o diagnóstico de cada computador na janela Contas
#### Novo
- Na janela Contas, cada computador da pessoa mostra um selo com o que o app dele contou por último ("em ordem", quantos erros no log, ou em que passo o preparo do "Este Windows" parou), e o botão Diagnóstico abre o conteúdo ali mesmo: versão do app e do sistema, o último preparo e os erros recentes. A aba nova "Com problema" junta as contas com um computador parado no "Este Windows", para ver primeiro quem precisa de ajuda.

### Gestão admin: a janela Contas lê também o ambiente de teste
#### Novo
- A janela Contas ganhou os botões Produção e Staging. Em Staging aparecem as contas de quem usa um app de staging, que hoje inclui todo mundo no Windows, com os computadores, o selo e o diagnóstico de cada um. O ambiente de teste tem login próprio: "Entrar no staging" abre o navegador uma vez, e a sessão fica guardada só para leitura das contas (o login registra este Mac como device na sua conta do ambiente de teste, como qualquer app). "Console ↗" abre a ficha da conta no console do mesmo ambiente.

### Gestão admin: janela Contas
#### Novo
- O seletor do meu-bot-admin-gestao ganhou o botão "◉ Contas", que abre uma janela com toda conta, com ou sem máquina do agente: quem só usa o app num computador (por exemplo no Windows) passa a aparecer. As abas separam por Mac, Windows, Linux e "Sem máquina", há busca por e-mail, nome ou computador, a lista se atualiza sozinha a cada minuto e "Console" leva à ficha da conta para liberar plano, cortesia ou device.
- A janela diz de qual ambiente a lista vem (Produção ou Staging) e, no admin estável, traz o atalho para os devices do console de staging, onde ficam as contas de quem usa um app de teste.

### O app conta ao suporte como o computador está
#### Novo
- Com "Dados de uso do produto" ligado na sua conta, o app manda de tempos em tempos um diagnóstico do computador: a versão do app e do sistema, em que passo o preparo do "Este Windows" parou e os últimos erros do log do app. O suporte lê isso para ajudar quem usa o app num computador que ele não alcança, como o PC com Windows. A pasta pessoal e códigos longos são tirados das linhas antes de sair, e com a chave desligada nada é enviado.
#### Corrigido
- "Visto por último" e a versão do app de cada computador, no console, deixaram de ficar parados na data do login: acompanham o uso.

### Guardar conversa no CRM: botão para conectar o Google Drive
#### Adicionado
- Quando a conversa guardada no CRM fica sem cópia no Drive, o aviso agora tem o botão "Conectar Google Drive", que abre o login do Google e fica na tela até você fechar.
#### Corrigido
- A cópia da conversa no Drive passa a usar também a Conta Google do app (o "Entrar com Google"), e não só o Google Contatos conectado pelo CRM no Gmail.
- O aviso não repete mais "resumo não atualizado" duas vezes.
- Conta Google conectada sem a permissão do Drive: em vez de "Google Drive não conectado", o app diz que falta a permissão e pede para reconectar (e não limpa a conversa enquanto a cópia não sobe).

### Configurações: só os assuntos que a janela tem

#### Corrigido

- A lista de assuntos das Configurações mostrava também os que a janela não tem (por exemplo "Sua conta" e "Espaço" no app de gestão); clicar neles levava a outro assunto. Agora eles não aparecem.

### Console do admin: abrir o "Editar" de uma conta não mexe mais na tabela
#### Corrigido
- Em Plano, clicar em "Editar" numa conta (e em "Diagnóstico" num device) redistribuía a largura das colunas: as outras linhas encolhiam e pulavam de lugar. Agora a tabela fica como estava e a ficha abre embaixo da linha.

### Console: o Marketplace aparece aberto para quem é admin
#### Corrigido
- Com uma conta de admin, a página Marketplace do console abria vazia e a vitrine só aparecia depois de clicar em "Minha conta". Agora ela já abre à mostra.

### Gestão admin: a conta e a pessoa do suporte lado a lado
#### Novo
- Na janela Contas, cada conta mostra quem da lista de suporte é dela, com um botão que abre a janela da pessoa; máquina da conta que ainda não apareceu no suporte fica marcada como "não vista". O vínculo é lido quando você abre a página Suporte da pessoa.
- No seletor, a linha da pessoa passa a mostrar o e-mail da conta dela, quando já é conhecido.

### Console do admin: a ficha de uma conta abre pelo endereço
#### Novo
- O endereço `/account/plan/<id da conta>` do console abre a seção Plano já com a ficha daquela conta aberta (plano, limites, cortesias). É por ele que o meu-bot-admin-gestao vai levar o admin direto à conta de uma pessoa.

### Controle externo (MCP): comandos e conversa pelo nome
#### Novo
- `comando_listar` mostra tudo o que a paleta de comandos oferece (ações, conversas, tutoriais) e `comando_rodar` executa um item pelo nome, sem depender de onde está o botão na tela.
- `conversa_enviar` manda uma mensagem ao agente na conversa aberta, do mesmo jeito que você faria: a mensagem aparece na tela. Se o agente ainda está respondendo, a ferramenta recusa em vez de interromper.
#### Segurança
- Rodar um comando e mandar mensagem ao agente só ficam disponíveis com "Executar comandos e código" ligado.

### Controle externo (MCP): ler os erros do app
#### Novo
- Duas ferramentas de leitura para depurar pelo controle externo: `erros_ler` mostra os erros e avisos da interface do app (e se a janela caiu ou travou), e `log_ler` mostra as últimas linhas do registro do app, com filtro por texto e por horário.

### Controle externo (MCP): o estado do app sem depender da tela
#### Novo
- `estado` devolve um retrato da máquina da janela: configurações, WhatsApp, Claude Code, Ollama, Conta Google, backup, licença e módulos. Chaves e senhas nunca entram no retrato.
- `conversas_listar` e `conversa_ler` mostram as conversas com o agente e as últimas mensagens de cada uma, e dizem se o agente ainda está respondendo.

### Controle externo (MCP): menus, exportação e páginas embutidas
#### Novo
- `ui_clicar` aceita `direito`, o clique direito que abre o menu da aba de uma conversa ou de um contato do WhatsApp; `menu_ler` mostra os itens desse menu e `menu_escolher` escolhe um.
- `conversa_exportar` devolve o texto de uma conversa em Markdown ou JSON, sem abrir a janela de salvar.
- As ferramentas `ui_*` aceitam `alvo: "pagina"` para ler e agir na página embutida que está à vista (o Inspector, a página de um módulo).

### Controle externo (MCP): ver e agir em qualquer tela do app
#### Novo
- O controle externo ganhou quatro ferramentas para a interface do próprio app, além das que já existiam para o Navegador e os terminais: `ui_ler` (o texto e os botões da janela), `ui_clicar`, `ui_digitar` e `ui_tecla`. Com elas dá para conferir e operar Configurações, Conta Google, Tutoriais, conversa e WhatsApp sem reabrir o app em modo de teste.
- `print_janela` aceita `marcas`, que desenha na imagem o número de cada botão da última leitura.
#### Segurança
- Clicar, digitar e teclar na interface só ficam disponíveis com "Executar comandos e código" ligado, em Configurações › Controle externo (MCP). Ler a tela continua liberado. Essas ferramentas valem só neste Mac: o agente da máquina não alcança a interface do app.

### Console do admin: devices separados por sistema
#### Novo
- Em Devices, a tabela "Devices de todas as contas" ganhou as abas Todos, Mac, Windows e Linux, cada uma com a contagem: dá para puxar só quem usa o app no Windows, só no Mac ou só no Linux de mesa. A coluna passou a se chamar Device e mostra o sistema pelo nome (Windows, não win32).

### Console do admin: o diagnóstico de cada computador
#### Novo
- A página Devices do admin ganhou a coluna Diagnóstico: um selo diz se o computador está em ordem, quantos erros o app registrou ou em que passo o preparo do "Este Windows" parou, e o botão Diagnóstico abre o que o app daquele computador contou por último (versão, sistema, o preparo e os últimos erros). Serve para ajudar quem usa o app num computador que o suporte não alcança por SSH. Quem desligou "Dados de uso do produto" não tem diagnóstico guardado.

### Apps derivados: app de uma página só e sem lista de máquinas
#### Adicionado
- A ficha de um app derivado ganha `paginaUnica`: o app mostra só aquela página (por exemplo, Módulos), sem a lateral, sem abas de conversa e sem a caixa de escrever, e não abre conversa nem o tour sozinho. Quando o app tem um produto de módulos próprio, a página Módulos mostra só os módulos dele, sem o CRM do meu-bot e sem outros add-ons.
- A ficha ganha também `soEsteMac`: abrir o app vai direto para a janela de Este Mac; sem a conta entrada aparece só o login, e ao terminar o login a janela de Este Mac abre sozinha, sem a lista de máquinas.

### Claude Code Global sem login: a conversa segue pela conta própria e o aviso diz o que houve
#### Corrigido
- Quando o login do Claude Code Global caía, o chat mostrava "Backend indisponível… o Claude Code Global está no limite até" uma hora que nunca chegava, e a resposta vinha do modo grátis mesmo com conta própria logada. Agora a conversa continua na sua conta, e o aviso diz que o Global está sem login e que o admin precisa entrar de novo.

### Conta Google: dá para reabrir o login, e a página diz por que ele não foi concluído
#### Corrigido
- Depois de clicar em "Entrar com Google", se a aba do login fechava ou não aparecia, clicar de novo não abria nada por até 5 minutos e a página só repetia "login aberto no Navegador; conclua lá e volte". Agora o botão vira "Abrir o login de novo" e reabre a aba; se o login falhar, a página mostra o motivo e o botão "Tentar de novo". Vale na página Conta Google e na página E-mail.

### Vídeos sem o seu nome
#### Corrigido
- Enquanto o Estúdio de tela grava, Configurações › Sua conta não mostra mais quem é você (e-mail, nome, admin), as abas de conversa aparecem como "Conversa", e o lugar do e-mail escondido não deixa mais um "…" no fim da linha.

### Vídeos sem e-mail e balão do tour à vista
#### Corrigido
- Enquanto o Estúdio de tela grava, some todo texto com e-mail, não só o da barra de baixo: o de Configurações › Sua conta e o da linha do Claude Code na lateral também.
- Com a janela estreita, abrir a lista de conversas cobria o balão do tour; agora o balão vai para o lado da lista.

### Vídeos sem os títulos das suas conversas
#### Corrigido
- Enquanto o Estúdio de tela grava, cada conversa da lista aparece como "Conversa", e só o e-mail some das linhas (a linha do Claude Code continua dizendo "Claude Code"). O vídeo sai sem nenhum desfoque.

### WhatsApp: o agente sabe se pode mandar áudio e não promete o que não vai sair
#### Corrigido
- Com a voz em "só quando recebe áudio" (ou desligada), o agente respondia "já te mando um áudio" a um pedido feito por texto, e o áudio nunca chegava. Agora ele sabe o modo de voz em vigor e explica: basta mandar um áudio para a resposta vir em áudio, ou o dono muda o modo no app.

### Guarda do WhatsApp: o aviso de erro em português chega mesmo ao dono
#### Corrigido
- O aviso em português de quando o agente não consegue responder (provedor sem créditos, limite de uso) era reescrito e, logo em seguida, barrado pela própria guarda: você ficava sem resposta nenhuma. Agora ele chega na conversa consigo mesmo.

### Guarda do WhatsApp: o aviso de erro chega ao dono que fala de outro número
#### Corrigido
- Com o dono do agente definido em outro celular, o aviso em português de quando o agente não consegue responder (provedor sem créditos, limite de uso) não chegava a ele: a guarda só reconhecia como dono o número pareado. Agora chega aos dois.

### Guarda do WhatsApp: volta a carregar no OpenClaw, e o erro do provedor chega em português
#### Corrigido
- A guarda do WhatsApp (pausa de loop, freio de grupo, modo "sugere e você aprova" e o bloqueio das notas técnicas) não carregava no gateway do OpenClaw desde a versão 1.7.0 e ficava desligada sem avisar. Agora carrega.
#### Melhorado
- Quando o agente não consegue responder (conta do provedor de IA sem créditos, limite de uso, falha técnica), você recebe na conversa consigo mesmo um aviso curto em português dizendo o que fazer, em vez do texto técnico em inglês. Os seus contatos continuam sem receber esses avisos.

### Este Mac sem Node ou sem Claude Code: um botão instala o que falta
#### Novo
- No seletor, "este Mac" sem o Node.js ou sem o Claude Code ganhou o botão "Instalar Node e Claude Code" (ou só o que faltar): um clique baixa para a sua pasta, mostra o progresso e não pede Terminal nem senha de administrador. Antes aparecia só "Node.js não encontrado" e a pessoa ficava presa.
- Quem abre a janela direto (atalho, última máquina) vê o mesmo botão na conversa, "Instalar o que falta".
#### Corrigido
- Em este Mac, a falta do Node, do Claude Code ou do login aparece na hora, com a mensagem certa; antes o app insistia 75 s e dizia que "a VM não respondeu".

### Modo gravação para os vídeos do Estúdio de tela
#### Novo
- Enquanto o Estúdio de tela (meu-bot-video) grava o app, o e-mail da conta some da linha de status e as prévias das conversas somem da lateral, então o vídeo sai sem dado pessoal e sem desfoque. O app também anota se alguém mexeu na janela com o mouse ou o teclado durante a gravação, para o Estúdio gravar de novo.

### Módulos: assinar o add-on direto no app, em Este Mac
#### Novo
- Em Este Mac, quando os módulos de um produto ainda não estão na sua conta e ele está à venda, a página Módulos mostra "Assinar <produto> · R$ <preço>/mês": o pagamento abre no navegador e, assim que ele é confirmado, os módulos liberam ali mesmo, sem reiniciar o app (a página confere sozinha por 10 min, e "Já paguei, conferir" confere na hora).
- "Ver no Marketplace" abre a página do item no console da sua conta.
#### Corrigido
- Em Este Mac, os módulos de um add-on que já está na sua conta não liberavam (o botão Ligar ficava desligado). Agora a página usa a licença da conta.
- O aviso de Este Mac não manda mais pedir ao admin: lá a licença é a da sua conta, e quem assina é você.

### Módulos em "Este Mac": ligar, testar, desligar e abrir a página
#### Novo
- Os módulos de produto feitos para rodar no seu Mac (como o Vídeo cartoon do meu-bot-video) agora ligam, testam, desligam e abrem a página própria em "Este Mac", sem precisar de uma máquina por SSH. A página abre direto do seu Mac, com a mesma chave de acesso da instalação.

### Site: uma página de download por app, no mesmo padrão de endereço
#### Novo
- Cada app tem a sua página em agentesgrok.com/<nome do app>: agentesgrok.com/meu-bot (a versão estável), agentesgrok.com/meu-bot-staging (a de teste) e agentesgrok.com/meu-bot-video-staging (a de teste do app de vídeos). As páginas de versão de teste ficam fora do Google.
- Na página do Vídeos no Marketplace, o botão "Baixar o app" leva à página de download dele.
#### Mudou
- A página "Baixar o meu-bot" mudou de agentesgrok.com/baixar para agentesgrok.com/meu-bot. O endereço antigo continua funcionando e leva ao novo.

### Paleta de comandos: o nome de cada item sempre aparece
#### Corrigido
- Itens com descrição longa (como "Mostrar ou ocultar faixa de depuração") apareciam na paleta como "Mo…" ou sem nome. Agora a descrição cede espaço e termina em reticências.

### Modo instagramável: as setas voam até o lugar e saem aos poucos
#### Mudou
- As setas numeradas não aparecem mais todas de uma vez: cada uma voa até o elemento dela, rápido no começo e suave na chegada, uma depois da outra na ordem dos números.
- Enquanto esperam, as setas se mexem de leve, cada uma no seu ritmo.
- Elas ficam uns 2 segundos paradas e saem uma a uma, em instantes sorteados, recuando e encolhendo, em vez de sumirem todas juntas.
#### Corrigido
- Itens de submenu fechado ou cobertos por outro elemento não ganham mais seta, e as marcas deixaram de se amontoar umas sobre as outras.
- O rótulo que taparia outro muda de lado (para cima ou para a esquerda da seta).
- Redimensionar a janela não deixa mais as setas apontando para o lugar errado: elas saem até a próxima leitura.

### Controle remoto: o clique na interface diz onde clicou
#### Novo
- A ferramenta `ui_clicar` devolve o ponto clicado (x, y e o tamanho da página). É o que o Estúdio de tela do meu-bot-video usa para mirar o zoom e desenhar o cursor nos vídeos de passo a passo.

### Visual: a janela ganha moldura, o conteúdo fica num cartão e a barra de cima fica enxuta
#### Alterado
- A janela passou a ter uma moldura discreta com a conversa e a lista num cartão de cantos arredondados; as faixas e linhas que separavam barra de cima, abas e caixa de escrever saíram.
- Na barra de cima, "⌘K" virou "Buscar" e os botões ganharam ícone. A faixa colorida do topo saiu: a cor de cada máquina fica na bolinha ao lado do nome.
- As abas viraram pílulas, e a caixa de escrever ficou mais arredondada, com destaque azul quando está em foco.
#### Adicionado
- Configurações › Texto e desempenho › "Mostrar recursos avançados". Desligado, a janela esconde a versão do app, o modelo de cada conversa e a linha de uso (avisos de limite continuam aparecendo). Instalações novas começam assim; quem já usava o app continua vendo tudo.

### Configurações em página

#### Alterado

- As Configurações deixaram de ser uma pilha de sanfonas: agora há uma lista de assuntos à esquerda (Sua conta, Aparência, Notificações, Texto…) e um assunto por vez à direita, com cada ajuste numa linha e o interruptor ao lado.
- O que só interessa a quem dá suporte ou programa (recursos avançados, aceleração por hardware, controle externo) fica junto, no fim da lista, sob "Avançado".
- O botão do rodapé passou a se chamar "Concluir": tudo ali já vale na hora, não havia o que salvar nem cancelar.

#### Adicionado

- Aparência: escolha o tema do app (claro, escuro ou igual ao do computador) direto nas Configurações.

### Visual: a lista de conversas ganha rosto
#### Alterado
- Cada conversa da lista agora mostra um círculo com a inicial (ou o ícone do WhatsApp, quando veio de lá), o título, a data e uma linha com o começo da última mensagem, como num aplicativo de mensagens. O botão "…" de ações aparece ao passar o mouse.

### Visual: ícones de verdade na lateral e as mesmas cores em todas as janelas
#### Alterado
- As páginas da lateral (Tutoriais, Acervo, Conta Google, E-mail, Computador, Módulos, Navegador e as demais) ganharam ícones de traço, todos da mesma família, no lugar dos símbolos e emojis; a aba de cada página leva o mesmo ícone.
- O seletor, a entrada rápida e as outras janelas pequenas passam a usar exatamente as mesmas cores da janela principal (o azul e os tons de fundo tinham pequenas diferenças entre elas).

### Palavras de quem conversa

#### Alterado

- A janela fala menos em "máquina", "backend" e "túnel": os textos passam a dizer "o seu bot" e "o computador do bot", e "devices" virou "aparelhos".
- Os modos da conversa ganharam nome: "Conversa" (só responde), "Agente" (faz as tarefas por você) e "Modo grátis".
- A caixa de mensagem diz só "Pergunte algo ou peça uma tarefa…", e as dicas dos botões não trazem mais atalhos de teclado (eles continuam na folha de atalhos, em Ajuda).
- As explicações das Configurações ficaram mais curtas.

### Primeira tela: direto na conversa

#### Alterado

- Quem tem um bot só não vê mais a lista de escolha ao abrir o app: ele abre direto na conversa. A lista continua em Arquivo › Nova janela em outra máquina, e aparece sozinha para quem tem mais de um.
- A tela de escolha ficou mais simples: "Escolha o seu bot", sem endereços nem lista de teclas, e as ações de manutenção (renomear, remover, Tailscale) ficam em "Mais opções".
- "este Mac (sem SSH)" passou a se chamar só "este Mac".

### Voz das respostas: funciona em máquinas com um OpenClaw mais antigo que já tinha voz
#### Corrigido
- Numa máquina com OpenClaw de antes (2026.6) e voz já configurada, trocar o modo da voz pelo app dava "Config validation failed: <root>: Unrecognized key: tts" e nada mudava. Agora o app troca só o modo (sempre em áudio, só quando recebe áudio, ou só texto), mantém a voz que a máquina já usava e mostra o modo certo na tela.

### WhatsApp: a janela avisa quando o número conectou mas o agente não consegue responder
#### Melhorado
- Se a conta do provedor de IA do agente (OpenClaw) ficou sem créditos ou teve o login recusado, a janela do WhatsApp diz isso logo abaixo de "Conectado como…", com o que fazer. Antes você só descobria ao mandar a primeira mensagem e receber um erro em inglês.

### WhatsApp: a conversa do contato volta a aparecer no OpenClaw 2026.6.1
#### Corrigido
- Nas máquinas com OpenClaw 2026.6.1, a conversa de um contato aparecia como "Sem mensagens ainda" mesmo com o agente respondendo. Agora aparecem as mensagens do contato e as respostas que foram para o WhatsApp.

---

## 30 de novembro de 2026 · v1.2.3

### Admin: a box criada por outro Mac entra sozinha nos seletores
#### Corrigido
- Uma box criada pelo admin de outro Mac não aparecia nos seletores deste, e o "Atualizar todas" a pulava. Agora, ao abrir a página Usuários, o admin autoriza a chave deste Mac em cada box da máquina e a põe nos seletores, sem clique; o "Atualizar todas" faz o mesmo antes de atualizar.
- O botão "Nos seletores" não aparecia nas boxes já preparadas (com o meu-bot instalado), justo as que precisavam dele. Agora aparece em toda conta comum.
- "Nos seletores" falhava com "não consegui pôr a chave deste Mac" quando a conta já tinha essa chave. Agora segue normalmente.

### Admin: aviso de boxes com a concordância certa
#### Corrigido
- O aviso ao criar um box dizia "mais que as 1 que cabem na RAM"; agora diz "mais que o 1 que cabe" (ou "os N que cabem").

### Admin: "Nos seletores" põe a chave deste Mac na conta
#### Corrigido
- Uma box sem a chave deste Mac ficava fora dos seletores e o "Atualizar todas" a pulava ("sem alias neste Mac"), sem botão para resolver. Agora "Nos seletores" aparece na linha dela, autoriza a chave deste Mac na conta e a põe nos seletores.

### Admin: sem a linha "E-mail" na barra lateral
#### Corrigido
- O meu-bot-admin-gestao mostrava "E-mail" na barra lateral, que não abria nada no admin (a página é do app da pessoa). A linha saiu, como a Conta Google já tinha saído.

### WhatsApp (Hermes): o agente sabe que responde em áudio
#### Corrigido
- Com "Responder em áudio" ligado, o agente dizia que só respondia em texto ou que não conseguia mandar áudio, numa mensagem que chegava em áudio. Agora ele sabe que as respostas a mensagens de voz saem em áudio e responde de acordo.

### Telas que diziam uma coisa e mostravam outra
#### Corrigido
- O E-mail continuava dizendo "a conta Google desconectou" depois de você entrar de novo. Agora as páginas se atualizam sozinhas quando o login termina, e o aviso some.
- Em Tutoriais, com tudo feito ou pulado, aparecia "Nenhum tutorial ainda." em cima da lista. Agora a página diz que não há nada pendente e quantos foram pulados.
- Em Módulos, o aviso "O CRM funciona nas máquinas por SSH." aparecia em vermelho, como se fosse um erro. É só uma informação e passou a ter cor de texto comum.
- No backup da Conta Google, digitar uma senha com menos de 8 caracteres não dava resposta nenhuma. Agora a página avisa o tamanho mínimo.
#### Melhorado
- A página Computador, aberta neste Mac, ganhou o botão "Abrir uma máquina", que leva ao seletor de máquinas.
- "Desligar a cópia diária" pede um segundo clique antes de desligar, como "Apagar a senha" já fazia.

### Admin: apagar um usuário de primeira
#### Corrigido
- Na aba Usuários, apagar um box podia falhar na primeira tentativa ("não consegui apagar"), porque o próprio admin mantinha uma conexão aberta como aquele usuário. Agora o admin fecha essa conexão antes de apagar.

### Arrastar um arquivo ou pasta para a conversa escreve o endereço dele
#### Adicionado
- Arraste um arquivo ou uma pasta do Finder (ou da Mesa) para a caixa da conversa: o endereço dele entra no texto, onde o cursor está, como acontece no terminal. Vale para vários de uma vez; endereço com espaço vai entre aspas.

### Atualização: o app esbarra menos no limite de consultas do GitHub
#### Corrigido
- "Não consegui verificar atualizações: o GitHub limitou as consultas deste IP" aparecia quando vários apps eram abertos e reabertos na mesma rede. Agora reabrir o app pouco depois de uma verificação não consulta de novo, e, se o limite for atingido numa verificação automática, o app usa a lista da última consulta em vez de mostrar o erro. Quem clica em verificar continua vendo o aviso do limite.

### Avisos do agente com um × para tirar da tela
#### Adicionado
- Cada aviso do que o agente está fazendo (no canto de baixo, à direita, com o modo instagramável ligado) ganhou um ×: clicou, o aviso sai na hora, sem esperar ele sumir sozinho.

### Avisos do agente: limpar tudo e desativar
#### Adicionado
- Embaixo dos avisos do que o agente está fazendo (canto de baixo, à direita, com o modo instagramável ligado), dois botões: "limpar tudo" tira todos de uma vez e "desativar" desliga o modo instagramável (volta pelo ✨ do seletor ou pela paleta).

### Lateral, abas e caixa de mensagem mais limpas
#### Mudou
- As linhas da lateral deixaram de ser caixas com borda: são texto, com um realce só ao passar o mouse e na página que está aberta.
- A lateral ganhou dois grupos com título. "Agente" resume o WhatsApp, o Claude Code e o Ollama em uma linha ("2 de 3 prontos", ponto verde quando tudo está pronto e âmbar quando falta algo); um clique abre as três linhas com os botões de sempre. "Páginas" reúne Tutoriais, Acervo, Conta Google, E-mail, Computador, Navegador e as demais.
- Cada aba de página mostra o mesmo ícone da sua linha na lateral (G na Conta Google, @ no E-mail e assim por diante), e a barra de rolagem das abas não aparece mais (rolar continua funcionando).
- O texto de exemplo da caixa de mensagem fala da janela em que você está: "neste Mac" na janela deste Mac, "na máquina" nas outras.
#### Corrigido
- A etiqueta "Pro" na lateral (Conta Google, E-mail e Navegador) aparecia também para quem já é Pro. Agora só aparece para quem ainda não tem o plano.
- Os botões redondos ao lado da caixa de mensagem (modo do agente e lista do WhatsApp) passam a ter nome para leitores de tela.

### Controle pelo Claude Code: o comando copiado funciona mesmo com o app já registrado
#### Corrigido
- O comando de "Copiar comando" falhava com "already exists" quando o app já estava registrado no Claude Code. Agora ele substitui o registro anterior, então pode ser colado de novo depois de trocar a chave ou a porta.

### Grok (xAI) vira um complemento com módulo próprio
#### Novo
- O Grok da xAI passa a existir como complemento à parte, o "Grok (xAI)". Com ele liberado na máquina, o módulo aparece na página Módulos: ligado, o Grok vira mais um modelo do agente, com o login da sua conta xAI e sem chave de API. Usar o Grok como reserva do Claude é uma opção do módulo, desligada de início.

### Aviso de limite de devices sem "Mac" no Windows
#### Corrigido
- O aviso de limite de devices do plano dizia "Este Mac" mesmo no Windows; agora diz "Este computador".

### meu-bot-diego-staging: passa a se atualizar sozinho, do repositório dele
#### Mudou
- O meu-bot-diego-staging deixou de ser empacotado à mão: a cada versão de teste do meu-bot sai uma dele em github.com/diegofornalha/meu-bot-diego-app, e o app instalado de lá se atualiza sozinho. Nome, dados e configurações continuam os mesmos.

### Este Windows em PC com processador ARM
#### Corrigido
- Num Windows com processador ARM, "Preparar este Windows" baixava o Linux de PC Intel/AMD e parava com "Exec format error". Agora baixa o certo para o processador, e quem já tinha a distro errada ganha a certa ao preparar de novo.
### Seletor: botão "Copiar erro"
#### Novo
- Quando uma máquina do seletor mostra um erro (por exemplo, ao preparar o "Este Windows" ou instalar o backend), aparece o botão "Copiar erro", que copia a mensagem, o registro do que foi feito e a versão do app para colar numa conversa de suporte.

### Este Windows num PC sem virtualização
#### Corrigido
- "Preparar este Windows" agora também liga o WSL1, que é o que roda num PC sem virtualização (uma máquina virtual, ou o recurso desligado na BIOS); antes o preparo parava no import do Linux.
- No Linux do "Este Windows", o agente volta sozinho quando o app abre depois de o Windows reiniciar.
- Em máquinas sem systemd, instalar ou atualizar o agente não deixa mais a instalação pendurada no fim.

### Este Windows
#### Novo
- No Windows, o seletor ganhou o cartão "Este Windows": o botão "Preparar este Windows" instala o WSL (se faltar, com a permissão de administrador e um reinício), baixa o Ubuntu numa distro só do app e deixa o agente rodando no próprio PC, como uma máquina qualquer da lista.
#### Corrigido
- No Windows, o aviso de chave SSH faltando dizia "neste Mac: copie do outro Mac"; agora fala do Windows.

### Claude Code Global: aperto passageiro da Anthropic não tira mais as contas do rodízio
#### Corrigido
- Quando a Anthropic recusava um pedido por sobrecarga passageira (e não pelo limite da assinatura), o Claude Code Global marcava as contas do root como esgotadas por uma hora e os agentes da máquina paravam de responder. Agora só o limite de verdade tira a conta do rodízio. Para valer numa máquina que já tem o Global, reinstale-o pelo admin.

### Claude Code Global: queda de rede não bloqueia mais a conta
#### Corrigido
- Uma falha de rede passageira ao falar com a Anthropic era gravada como problema no login do root, e a conta ficava bloqueada até alguém desbloqueá-la no admin; os agentes da máquina ficavam sem responder. Agora só um login recusado de verdade bloqueia a conta. Para valer numa máquina que já tem o Global, reinstale-o pelo admin.

### O Grok (xAI) sai do app e fica só no módulo
#### Mudou
- O app não traz mais o Grok. Saíram a linha "xAI (Grok)" da lateral, a janela "Entrar na xAI", o tutorial 4 ("Entrar na xAI") e a opção "Tenho Grok" da primeira abertura. Quem quer o Grok usa o módulo "Grok (xAI)", na página Módulos: é ele que instala o Grok na máquina e faz o login na conta da xAI.
- Entrar, sair ou trocar a conta da xAI passa a ser pelo módulo "Grok (xAI)"; o app não faz mais esse login.
- Em "Este Mac" o Grok deixa de responder: o app não liga mais o Grok do próprio Mac (o módulo vale para as máquinas por SSH), e ele some da lista de modelos, inclusive o "grok-4" que vinha de fábrica e nunca respondia sem chave (quem configurou a própria chave da xAI continua com ele). Uma conversa que estava no Grok volta sozinha para o modelo padrão.
- O tutorial 5 agora se chama "Fallback: primário e reserva" e não depende mais do Grok: aparece quando a máquina tem outro modelo além do Claude (o modo grátis ou o de um módulo) e é nele que se escolhe quem responde primeiro. Os outros tutoriais continuam com os mesmos números; o 4 ficou vago.
- No admin, a saúde da máquina não mostra mais a linha da xAI.
#### Corrigido
- Os tutoriais 11 (Conectar contas na máquina) e 12 (Seu link público) sumiam em máquinas onde o Grok não podia ser preparado. Agora só dependem do tutorial 1.

### Máquinas: só o Claude responde no produto base; o Grok passa a ser um módulo à parte
#### Mudado
- Numa máquina nova, quem responde é só o Claude. O Grok deixa de vir junto e de assumir sozinho quando o Claude falha: ele passa a ser um módulo opcional, ligado por máquina.
- Máquina que já tinha o Grok preparado e não tem o módulo: na próxima atualização o Grok sai da lista de modelos e o serviço dele é parado. O login da xAI, o Hermes e o modo grátis continuam como estavam, e a lista anterior fica guardada na máquina.
- WhatsApp pelo OpenClaw: o app não grava mais o Grok como reserva do agente. Uma reserva que já existe na máquina continua valendo.

### Modelos: o menu de modos mostra o que a máquina oferece
#### Mudou
- O menu "Modos do agente" e a paleta de comandos passam a listar os modelos que a máquina informa, inclusive os que um módulo traz, com o nome que o módulo dá a eles. Quem já usa o Grok continua com ele na lista.
- A escolha de primário e reserva (Configurações › Fallback) lista os provedores da máquina; um modelo que só responde quando escolhido não aparece como reserva dos outros.
#### Corrigido
- Se o modelo de uma conversa deixa de existir na máquina (um módulo desligado, por exemplo), a conversa volta para o modelo padrão, avisa uma vez e responde a mesma mensagem, em vez de parar com erro.

### Módulos no Windows: o aviso do git certo
#### Corrigido
- No Windows, a página de módulos (Finanças e outras) dizia "Este Mac não tem o git… `xcode-select --install`". Agora ensina a instalar o Git for Windows, e o app passa a achar o git que já está instalado no Windows.

### Nome da máquina ao lado da seta dos atalhos
#### Alterado
- O nome da máquina aberta na janela saiu da barra de cima e fica ao lado da seta que recolhe os atalhos, na lateral. Com a lista escondida, ele continua aparecendo na barra de cima.

### Modo grátis para todos: um Ollama na máquina, sem download em cada conta
#### Novo
- Admin, "Preparar máquina": o item "Modo grátis para todos" instala um Ollama só na máquina, com o modelo já baixado. A partir daí, ligar o modo grátis numa conta leva segundos e não baixa nada (antes eram ~3,4 GB por conta).
#### Corrigido
- Numa box com teto de RAM, o Ollama da própria conta mal cabia ao lado do agente. O da máquina roda fora desse teto, e as contas dividem o mesmo modelo na memória.

### Páginas com o mesmo cabeçalho
#### Melhorado
- Módulos, E-mail, Computador, Acervo e Tutoriais passaram a ter o mesmo cabeçalho da Conta Google: o título e uma frase, sem a etiqueta verde que repetia o nome da página.
- Em Módulos, "Ver o Marketplace" deixou de ocupar a largura toda da página e fica do tamanho do texto, ao lado de "Atualizar módulos".
#### Corrigido
- Botões de ação que apagam ou desligam algo (como "Desconectar") continuam vermelhos depois que o pedido de confirmação expira.

### Módulos podem trazer um motor de IA
#### Novo
- Um módulo ligado passa a poder acrescentar um motor de IA à máquina (por exemplo, um modelo de outro fornecedor). Ele aparece como modelo que a pessoa escolhe e só é usado como reserva do Claude se o módulo pedir. Nada muda para quem não tem módulo com motor.

### Atualização: versão nova não sai mais sem a assinatura da Apple
#### Corrigido
- Uma versão de teste (1.2.3-staging.6) foi publicada sem a assinatura Developer ID e sem a conferência da Apple, e o macOS a rejeitava. Agora a publicação é recusada quando o certificado não está no Mac que publica.

### Conta Google mais limpa: o resumo em uma linha, o detalhe a um clique
#### Melhorado
- A página Conta Google ficou mais curta. "Sua conta" e "Backup no Drive" aparecem como uma linha de resumo cada (o e-mail conectado; quando foi a última cópia) e abrem ao clicar. Nada saiu: desconectar, abrir a pasta, restaurar uma cópia, a senha das credenciais e desligar a cópia diária estão dentro da seção.
- "Guardar agora" fica sempre à vista na linha do backup, mesmo com a seção fechada.
- A seção do backup abre sozinha quando precisa de você: erro na última cópia, senha das credenciais ainda não definida, cópia ou restauração em andamento.
- Ações que apagam ou desligam algo (Desconectar, Apagar a senha, Desligar a cópia diária) aparecem em vermelho e continuam pedindo o segundo clique.
- Os botões de entrar, reconectar e pedir o plano deixaram de ocupar a largura toda da página.

### WhatsApp (Hermes): sem Claude, o contato não recebe mais mensagem de erro
#### Corrigido
- Quando o Claude da máquina ficava fora do ar (limite da assinatura, conta bloqueada, queda), cada contato que escrevia recebia em inglês "Your request was not processed. Send it again…". Agora, depois da primeira falha, o agente fica em silêncio: as mensagens que chegam ficam guardadas, o dono é avisado no WhatsApp quando o Claude cai e quando volta, e o agente recebe o que ficou guardado assim que a pessoa escreve de novo. A primeira mensagem de cada queda ainda pode receber o aviso em inglês, que é do Hermes.

### Site: quem chega de Windows vai para o download da versão de teste
#### Mudado
- Na página inicial, na de agradecimento e no botão fixo, o visitante de Windows agora vê "Baixar para Windows (versão de teste)", que leva à página do instalador. Antes só havia o pedido de contato para ser avisado; ele continua lá, como segunda opção, para quem quer a versão que roda no próprio computador.
- As perguntas frequentes e a página de download do Mac passam a dizer que existe a versão de teste para Windows e o que ela faz.

### Importar skill: o link do GitHub vale do jeito que foi colado
#### Corrigido
- Colar o endereço do repositório com `http://` ou sem `https://` na frente (`github.com/dono/repositorio`) dava "isso não parece o link de um repositório". Agora esses jeitos são aceitos.

### Máquinas

#### Mudado

- "Sincronizar ssh" avisa que é uma função avançada: as máquinas por SSH só funcionam com o aplicativo Cursor instalado (baixe em cursor.com). O aviso aparece na dica do botão e no resultado do clique.

### Máquinas

#### Corrigido

- "Sincronizar ssh" não escreve mais nada no `~/.ssh/config` de quem instala o app: o modelo que vinha junto trazia máquinas internas (e uma linha do Colima) que não serviam a ninguém. Agora ele vai vazio, no Mac e no Windows, e o botão só avisa que não há o que trazer.

### Sem a janela "A JavaScript error occurred" (write EPIPE)
#### Corrigido
- O app podia mostrar a janela de erro "Uncaught Exception: Error: write EPIPE" quando uma conexão SSH caía antes de receber o que o app mandava (por exemplo, a central de auditoria fora do ar). Agora o erro fica só no registro.

### Super admin: devices sem limite também na máquina
#### Corrigido
- O super admin tem devices ilimitados, mas a máquina dele ainda contava o limite do plano e deixava o 3º computador esperando vaga. Agora a licença da conta gravada na máquina leva o limite sem teto para o super admin; o computador que esperava entra ao tocar em "Já adicionei: conferir".

### Agente: trabalho longo não é mais cortado aos 10 minutos
#### Corrigido
- Um pedido demorado ao agente (vários vídeos, várias tarefas em paralelo) parava no meio com "[erro agente: CLI excedeu 600000 ms]", e o que estava em andamento se perdia. Agora o agente segue enquanto estiver trabalhando: só é encerrado se ficar 15 minutos sem dar sinal ou se uma única mensagem passar de 2 horas, e o aviso diz isso em português e como continuar.

### Tutoriais: página mais curta, com detalhes que abrem
#### Melhorado
- Os tutoriais concluídos e pulados viraram linhas compactas: o título, o estado ("Tutorial 3 · concluído") e o botão "Rever" ou "Retomar". Clicar na linha abre a descrição e, nos concluídos, o "Refazer do zero".
- Os pulados ganharam um grupo próprio, "Pulados", sempre à vista: pular é adiar, e eles não ficam mais escondidos junto dos concluídos.
- O interruptor "arquivados" passou a se chamar "concluídos", porque agora mostra só os tutoriais já feitos.
- O cartão do próximo tutorial ficou menor e o texto do topo da página encolheu para a contagem.

### Voz para todos: a voz natural instala em segundos em cada conta
#### Novo
- "Preparar máquina" ganhou o item opcional "Voz para todos (Kokoro da máquina)": o admin instala a voz natural (dora e alex) uma vez, e cada conta passa a usá-la sem baixar os ~600 MB dela nem gastar a cota de disco. Numa máquina em que alguma conta já tinha a voz, a instalação aproveita o que está lá e leva segundos. Reinstalar a voz numa conta que já a tinha troca a cópia dela pela da máquina.

### Voz dora/alex: não é mais recusada depois de um download grande
#### Corrigido
- Numa box com teto de RAM, a voz natural (dora/alex) podia ser recusada com "precisa de ~700 MB livres" logo depois de um download grande, mesmo com bastante memória sobrando. Agora o cache de arquivos que o sistema libera sozinho conta como livre.

### WhatsApp (Hermes): responder sempre em áudio e mandar só o áudio
#### Novo
- "Responder em áudio" ganhou a opção "Sempre" também no Hermes: toda resposta vira nota de voz, não só quando a pessoa manda áudio.
- Nova escolha "Texto junto do áudio": "Áudio com o texto embaixo" (como era) ou "Só o áudio". Com "Só o áudio", o agente não manda o texto depois da nota de voz nem repete por escrito o que a pessoa falou.

---

## 22 de novembro de 2026 · v1.2.0

### Console de staging: assinar o Módulos do Diego
#### Novo
- O console de staging oferece o add-on Módulos do Diego por R$ 997/mês, como o Finanças. A produção entra quando o produto existir na AbacatePay de produção.

### meu-bot-inspector-staging: o MCP Inspector dentro do app
#### Novo
- Um app de teste novo, o meu-bot-inspector-staging, com o botão Inspector na barra lateral: ele abre a interface oficial do MCP Inspector já conectada ao controle externo (MCP) do próprio app, para listar e chamar as ferramentas dali. Precisa do Node.js 22.19 ou mais novo neste Mac; se faltar algo, a página diz o que é.

### App: atalho para o Marketplace
#### Novo
- O menu da conta e a página Módulos ganharam "Marketplace", que abre no site o que dá para somar à sua conta: apps, máquinas e Macs a mais.
#### Melhorado
- O app passa a chamar o add-on de "Finanças", o mesmo nome do site e da cobrança (antes aparecia "Financeiro" em alguns lugares).

#### Novo

- Configurações: grupo "Notificações", para ligar ou desligar o aviso de quando o agente responde e escolher se ele toca som, com um botão de teste.

#### Corrigido

- Atualização: o app instalado na pasta Aplicativos por outra conta do Mac atualiza normalmente, sem o aviso "pasta só de leitura". Aberto direto da imagem do instalador, "Reiniciar e atualizar" já instala a versão nova na pasta Aplicativos e reabre de lá, sem um segundo botão.

### Aviso de plano: assinar pelo site
#### Novo
- Quando um recurso pede o Pro (ou um app pago) e o admin não gravou instruções de pagamento, o aviso agora mostra "Como assinar", com o botão "Assinar pelo site", que abre a página do plano. Antes o aviso ficava sem dizer como pagar.

### Pagamento já preenchido a partir da segunda compra
#### Mudado
- Depois da primeira compra paga, a página de pagamento da AbacatePay (Pro, Pix do cupom, Marketplace e extras) já abre com o seu nome, CPF, e-mail e telefone. A conta guarda só o código do seu cadastro na AbacatePay.

### Console: sem conexão, a ação avisa em vez de travar
#### Corrigido
- Quando a conexão cai no meio de uma ação do console (salvar, ocultar, excluir), o botão ficava desativado e nada aparecia. Agora o console mostra que a API não respondeu e o botão volta.

### Console: quem tem o Pro sem assinatura consegue assinar
#### Corrigido
- No console › Plano, quem já tinha o Pro liberado sem cobrança (ou cancelou e ainda está no mês pago) não via o "Assinar por R$ 97/mês". Agora o botão aparece, com o aviso de que o prazo que a pessoa já tem não é encurtado; ele só some para quem já tem a assinatura do Pro em andamento.

### Console › Assinaturas: remover uma assinatura
#### Novo
- Cada assinatura da tela Assinaturas tem "Remover" no lugar de "Ocultar" (só o super admin, com confirmação): a cobrança é cancelada na AbacatePay e a assinatura é apagada, então sai da lista e da receita mensal de vez. Serve para compra de teste e para venda desfeita por fora. Se a AbacatePay não confirmar o cancelamento, nada é apagado.
- Os pagamentos da assinatura removida não são apagados: ficam ocultos e aparecem na Auditoria. O acesso que a pessoa já pagou não muda; quem tira é o admin, pelas ações de sempre.
- No staging, a tela Auditoria ganhou "Zerar", ao lado de "Recarregar" (só o super admin, com confirmação): cancela na AbacatePay as assinaturas ocultas, apaga elas, os pagamentos ocultos, as contas apagadas e o registro de ações, para recomeçar depois de uma rodada de testes. Fica uma linha dizendo quem zerou. Em produção o botão não aparece e a API recusa.

### Console: página Auditoria para o super admin
#### Novo
- O menu do super admin ganha "Auditoria": as contas apagadas (o e-mail que tinham, quando e por quem foram apagadas, a licença que ficou gravada e o total pago) e as 500 ações mais recentes de todas as contas, com filtro. Só leitura.

### Console: "Tenho um cupom" leva direto ao pagamento
#### Mudou
- "Tenho um cupom" não abre mais um campo no console: leva direto à página de pagamento (no cartão), onde você digita o código em "Código do cupom" e toca em Aplicar.

### Console: seus Macs e máquinas em cartões, e você remove um Mac sozinho
#### Novo
- Na página Devices, cada Mac com o app e cada máquina do agente aparece num cartão, como no Marketplace.
- "Remover este Mac" tira um Mac da sua conta sem depender do admin: a vaga abre na hora e, se havia um Mac esperando, ele entra. O app do Mac removido pede o login de novo.
- A Visão geral mostra onde a sua conta é usada, pelos nomes dos Macs e das máquinas.
#### Melhorado
- Lista de Macs vazia explica como um Mac passa a aparecer. No console de teste, avisa que os Macs da produção ficam no outro console.
- Quem chega do Marketplace sem estar logado vê que precisa entrar para contratar, e volta para a mesma página depois do login.

### Console: máquina e Mac a mais com nomes pelo uso
#### Melhorado
- Na página Plano, os dois extras dizem para que servem: "Mais uma máquina para o agente" e "Mais um Mac com o app", cada um avisando que não é o outro.
- O extra vendido abaixo do preço de tabela mostra "De R$ 97 por R$ 47 por mês".

### Console › Contas: o editor de licença perde os campos sem uso
#### Alterado
- O editor de licença de uma conta não mostra mais "Add-ons concedidos", "Como pagar" e "Link": a pessoa assina o Pro e os add-ons sozinha, pelo console. Salvar a licença não mexe no que já estiver gravado nesses campos.

### Console: a lista de máquinas mostra todas as que você usa
#### Mudou
- Em Devices, "Máquinas que você usa" passa a listar toda máquina remota que você abre pelo app com a conta logada. As que rodam com a licença gravada pelo admin aparecem como "Em uso · licença do admin" e não ocupam vaga; dá para tirá-las da lista.
- O cartão "Máquinas" da Visão geral conta só as máquinas em uso (antes contava também as tiradas).

### Console: aba Marketplace
#### Novo
- O menu do console ganhou a aba Marketplace: mostra o que a sua conta tem e o que dá para somar (apps como o Finanças, mais uma máquina para o agente, mais um Mac com o app).
- A página Plano fica só com o plano, o prazo e as suas assinaturas. Depois de pagar um app ou uma unidade a mais, você volta para o Marketplace.

### Console: a oferta do Pro é a primeira coisa da Visão geral
#### Mudou
- Ao abrir o console, o painel "Assinar o Pro" aparece no topo da Visão geral, com o preço "de R$ 997 por R$ 97 por mês". Ele continua também na página Plano.

### Console: quem já tem o Pro não vê a oferta do Pro
#### Corrigido
- O painel "Assinar o Pro" não aparece mais para a conta que já tem o Pro valendo. Ele volta nos últimos 7 dias do prazo, para a pessoa assinar antes de ficar sem.
- Para quem já tem o Pro, o topo da Visão geral mostra os add-ons que a conta ainda não tem, como o Finanças.

### Console: contagem regressiva do plano
#### Novo
- Na página Plano do console, o cabeçalho mostra quanto falta do teste ou do Pro, ao lado do "lido às": em dias, em horas no último dia, e há quanto tempo venceu.

### Console › Contas: o super admin exclui a conta de qualquer pessoa
#### Novo
- No editor de uma conta, ao lado da senha, o super admin tem "Excluir conta". É a mesma exclusão de "Apagar conta" do perfil: a conta some das telas e a pessoa sai de todos os Macs, e a licença, os pagamentos, os pedidos e a auditoria ficam guardados. Conta com perfil de acesso ou dona de organização precisa perder o perfil ou passar a organização antes.

### Console: "Tenho um cupom" ao lado do Assinar
#### Novo
- No painel "Assinar o Pro" (Visão geral e Plano), quem tem um código de cupom toca em "Tenho um cupom", digita e assina com ele. O console confere o cupom na hora, abre o pagamento no cartão e já deixa o código copiado para colar na página da AbacatePay. Vale na primeira assinatura do Pro da conta.

### Console › Assinaturas: ocultar o que você não quer ver
#### Novo
- Cada assinatura e cada pagamento da tela Assinaturas tem "Ocultar": a linha sai da tela e dos totais e vai para a Auditoria, de onde volta com "Mostrar de novo". É só visualização: a assinatura, a licença da pessoa e a cobrança não mudam.

- Console: quem paga e volta com a sessão vencida (ela dura 1 hora) entra de novo e cai na mesma página com o aviso de pagamento recebido, em vez de uma página sem aviso.

#### Novo

- Conta: dá para cancelar a assinatura do Pro (ou de um app à parte) no próprio console, em Plano › Suas assinaturas. O acesso continua até o fim do mês já pago.

### Contas do Claude: "Sair" avisa quando não consegue
#### Corrigido
- Se o "Sair" do Login padrão não conseguir sair da conta, o motivo aparece no próprio cartão. Antes o cartão continuava logado, sem explicação, e o tutorial 1 voltava ao passo 1 mesmo assim.

### Contas do Claude: sair do Login padrão
#### Novo
- No tutorial "Mais contas do Claude", o cartão do **Login padrão** ganhou o botão **Sair**: faz logout do Claude Code da máquina e volta o tutorial 1 ("Entrar no Claude Code") ao passo 1. As outras contas ficam como estão. O Login padrão não tem "Remover" porque não é uma pasta de conta: é o login normal da máquina.
#### Corrigido
- Uma conta deslogada não mostra mais o uso antigo ("Sessão 40% · Semanal 23%") no cartão: esses números eram de um login que já não existe.

### Console do admin: cortesias com prazo
#### Novo
- Na ficha da conta (Plano › Editar), "O que a conta tem" separa o que é pago do que é cortesia: o Pro com a origem (pago, cortesia, teste, ajuste do admin), os add-ons e extras pagos com o Encerrar, e as cortesias com quem deu, o motivo, Renovar e Encerrar.
- "Dar cortesia": Pro, add-on, máquinas, devices ou usuários de uma organização da conta, até uma data (30 dias por padrão, no máximo 365) e com o motivo. Acaba sozinha no prazo.
- Histórico na ficha: cortesias que acabaram e encerramentos, com o motivo e o que a AbacatePay respondeu.
- Pedido "Revisar pagamento" (reembolso, disputa) ganhou "Ver a conta", que abre a ficha para encerrar com o motivo.
#### Mudado
- A lista de contas mostra "Pro pago", "Pro cortesia" ou "Pro em teste"; o cartão "Pro ativo" diz quantas são cortesia.
- Ajustar a licença pede o motivo, e só vai o que mudou. O admin comum só estende o teste grátis; dar a mais é cortesia.
- Liberar um device com a conta no limite dá 1 device de cortesia por 30 dias, em vez de subir o limite do plano.
- Admin › Organizações: coluna dos usuários de cortesia.

### Console: cortesias com data
#### Novo
- Quando o suporte libera algo de cortesia (o Pro, um app, máquinas, Macs ou usuários de organização), o Plano e a Visão geral mostram "Cortesia: … até …". Nos últimos 7 dias, o aviso diz que ela acaba e que é preciso contratar para continuar.
- No Marketplace, o selo do item diz "Cortesia até …", e o que a conta tem marca "(cortesia)".
- As vagas explicam a conta com a cortesia: "1 inclusa + 1 de cortesia + 1 extra". Na organização: "1 incluso + 2 de cortesia + 1 pago".
- Cortesia encerrada antes do prazo aparece como "encerrada pelo suporte em …".
- Termos de uso: itens sobre cortesias e sobre o encerramento pelo suporte em caso de reembolso ou disputa.

### CRM: funil de leads em que o agente anota sozinho, e o CRM passa a funcionar com o Hermes
#### Novo
- Modelo de pipeline "Leads do site" no tutorial do CRM: etapas Novo, Respondido, Link enviado, Baixou, Assinou e Perdido, com os campos Origem, Ref do anúncio, Produto de interesse e Sistema já criados.
- Um pipeline pode ser marcado como autônomo: nele o agente cria a caixa, preenche os campos e muda a etapa sem perguntar a você. Nos outros pipelines ele continua pedindo a sua confirmação, e apagar continua sendo só seu. O "Leads do site" já nasce assim. Só você liga ou desliga a autonomia; se o agente tentar, o CRM recusa e deixa o pedido registrado.
- O agente sabe tratar o lead que chega pelo WhatsApp: procura a caixa pelo telefone antes de criar outra, guarda de qual anúncio a pessoa veio e anota em cada conversa o que aconteceu e o próximo passo. Vale para máquina em que o CRM é instalado agora; numa máquina que já tinha o CRM, as instruções antigas do agente são mantidas e a instalação mostra onde está o texto novo.
- Daqui em diante, ao reinstalar o CRM, as instruções do agente se atualizam sozinhas quando ele não as editou; as que ele editou ficam como estão.
#### Corrigido
- Numa máquina com Hermes, o agente não recebia as instruções do CRM e por isso não usava o CRM. Agora elas são instaladas também onde o Hermes as lê.

### Console: "Tenho um cupom" com Cartão ou Pix
#### Novo
- Quando o Pix do cupom está ligado, "Tenho um cupom" pergunta como você quer pagar. No cartão, vai direto à página de pagamento, como antes. No Pix, você digita o código no console e paga o primeiro mês do Pro por Pix; nesse caso não há renovação automática, e no fim do mês o console oferece a assinatura.
#### Corrigido
- Ao voltar do pagamento, o aviso de confirmação aparece na página Plano mesmo depois que o painel "Assinar o Pro" some.

### Console: o Pix do cupom está ligado
#### Novo
- "Tenho um cupom" agora pergunta Cartão ou Pix. No Pix, o cupom vale o primeiro mês do Pro e não renova sozinho.

#### Novo

- Devices: quando um Mac passa do limite do plano, o chat explica o que houve e traz "Adicionar um device" e "Já adicionei: conferir", sem depender do admin.

#### Mudou

- Devices: se o limite cai (um device extra venceu), ficam os Macs que entraram há mais tempo e o mais novo volta a esperar vaga.

#### Mudou

- Devices: o Mac que esperava vaga numa máquina entra sozinho na próxima abertura quando o limite sobe, e o limite de devices da conta passa a valer também na máquina (vale o maior entre o da conta e o que o admin gravou).

### Console do admin: encerrar com motivo para a cobrança
#### Mudado
- Encerrar um add-on ou uma unidade extra paga agora pede o motivo (reembolso, disputa, pedido da pessoa, erro ou teste, outro) e para a cobrança na AbacatePay antes de tirar o acesso. Se a AbacatePay não confirmar, nada muda.
#### Novo
- "Encerrar o Pro" na ficha da conta, com o mesmo motivo: para a cobrança do Pro e tira o Pro na hora. O reembolso em dinheiro continua no painel da AbacatePay.
- Cada encerramento fica no histórico da conta, com o motivo e quem encerrou.

### Fallback: o Ollama do modo grátis pode ser o primário
#### Novo
- No tutorial "Fallback: Claude e Grok", o seletor **Primário nesta máquina** ganha a opção **Ollama, modo grátis (ollama-local)** onde o modo grátis está instalado. Com ele de primário, as conversas novas começam no modelo que roda na própria máquina, e Claude e Grok ficam de reserva. A linha de cima mostra também o estado do Ollama, ao lado das contas do Claude e da xAI.

### Modo grátis no Mac (staging): tutorial 16 com o Ollama
#### Novo
- No staging, quem não tem Claude nem Grok pode usar o meu-bot de graça: o tutorial 16 confere o Mac, instala o Ollama e o modelo com um clique (numa pasta própria do meu-bot) e mostra a primeira resposta no chat.
- A opção "Não tenho nenhuma" da primeira abertura leva direto a esse tutorial.
- Depois de instalado, o Ollama aparece na lateral abaixo do Claude Code e da xAI, com "parar"/"ligar"; dá para removê-lo pelo tutorial.
#### Corrigido
- Preparar o Grok neste Mac não apaga mais as outras entradas do providers.json do backend local.

### Primeira abertura (staging): "Você já tem assinatura de IA?"
#### Novo
- No staging, a primeira abertura pergunta qual assinatura de IA você tem (Claude, Grok, as duas ou nenhuma) e leva direto ao tutorial certo; quem não tem nenhuma vê como assinar. O tour continua em Tutoriais.

### Marketplace com busca
#### Novo
- O Marketplace ganhou um campo de busca, no site e no console da conta: digite o nome do que procura, ou o que quer fazer ("planilha", "agenda"), e a lista mostra só o que combina. Não precisa de acento.
- O Marketplace está preparado para vender **ferramentas**: conexões do seu agente com apps como Gmail, Google Agenda e Notion, contratadas uma a uma. Ainda não há nenhuma à venda; elas chegam nas próximas versões.

### Finanças: aviso claro quando o Financeiro virou módulo
#### Corrigido
- Com o módulo Finanças ligado, a página Finanças antiga mostrava em vermelho, como erro, "o Financeiro desta máquina agora é o módulo Finanças…". Agora ela mostra um cartão explicando onde o financeiro está, com o botão **Abrir Módulos**.

### Financeiro como módulo
#### Novo
- Com o Financeiro na licença da máquina, a página Módulos traz o módulo Finanças, baixado do repositório público meu-bot-finance. Ligado, ele tem página própria (o mês, as contas, o DRE e a Curva ABC) e passa a ser o dono dos dados do financeiro. A página Finanças de antes avisa que o financeiro agora abre pelos Módulos; desligando o módulo, tudo volta como era, com os mesmos dados (issue #312).

### Financeiro: preparo para virar módulo
#### Mudou
- Numa máquina com o módulo Finanças ligado, o Financeiro antigo do app sai do caminho. A página antiga avisa que o Financeiro agora abre pela página Módulos, o backend para de gravar nos dados (o módulo passa a ser o único dono deles) e o app não reinstala o plugin antigo por cima do módulo. Sem o módulo, nada muda (issue #312).

### Finanças agora é só módulo
#### Mudou
- A página Finanças saiu do app: o Financeiro passa a existir só como o módulo Finanças, na página Módulos. Seus lançamentos, contas e comprovantes ficam onde estão, na máquina; ligue o módulo e ele abre com os mesmos números.
- O tutorial "Seu financeiro no WhatsApp" saiu da trilha; o passo a passo agora está na ficha do módulo. Os tutoriais seguintes desceram um número.
- O app de teste meu-bot-finance-staging deixou de ser publicado.

### Primeira abertura (staging): a pergunta da IA cabe na tela
#### Corrigido
- A pergunta "Você já tem assinatura de IA?" passava da altura da janela e escondia o botão Continuar. Agora ela sai sem a ilustração, fica mais compacta em janela baixa e nunca passa da tela.

### Tutoriais: o log da instalação não passa mais por cima do próximo passo
#### Corrigido
- No passo de instalar (modo grátis, Grok) e no login do Claude, o log crescia por cima do passo seguinte. Agora ele fica numa caixa com rolagem, em letra pequena, e mostra sempre a linha mais nova.

### Gestão: atribuir uma máquina a uma conta pelo e-mail
#### Novo
- No meu-bot-admin-gestao, o card "Conta e licença" de uma máquina ganhou "Atribuir a esta conta": você digita o e-mail e a máquina passa a aparecer no console dessa pessoa, em "Máquinas que você usa", como "Em uso · licença do admin". Não muda a licença gravada na máquina nem ocupa vaga, e dá para desfazer.

### Gestão: avisos mais claros na máquina atribuída a uma conta
#### Corrigido
- Numa máquina atribuída a uma conta pelo admin, o card "Conta e licença" não acusa mais "Diferença" entre a licença da máquina e o plano da conta: explica que os dois são independentes.
- Um plano ativo sem vencimento não mostra mais a data de um teste antigo como validade, nem "Pro venceu há N dias", na gestão e no console.
- Quando a API da conta ainda não tem a atribuição, a gestão diz que aguarda publicação em vez de "rota desconhecida".

#### Novo

- Gestão: a página Suporte mostra a conta da pessoa como o console mostra (plano, prazo, devices, máquinas, add-ons e pedidos), lida da API, e avisa quando a máquina e a conta discordam.

### Gestão: avisos certos para um Mac e nenhuma conexão sem admin logado
#### Corrigido
- meu-bot-admin-gestao: numa máquina que é um Mac (o próprio Mac como pessoa do suporte), o WhatsApp aparecia como "gateway fora do ar" com o gateway rodando. Os comandos por SSH agora funcionam no macOS como já funcionavam no Mac local.
- meu-bot-admin-gestao: a página Suporte dizia "sem status line" quando a máquina tinha outra status line (a global do Mac). Agora diz que ela é de outra origem e que os limites do Claude não chegam ao meu-bot.
- meu-bot-admin-gestao: sem uma conta de admin logada, o app ainda lia o plano das pessoas e retomava a preparação de contas nas máquinas. Agora não conecta em nenhuma máquina até um admin entrar.

### Gestão: saem os campos "Como pagar" e "Link de pagamento"
#### Removido
- meu-bot-admin-gestao › Suporte: os campos "Como pagar" e "Link de pagamento" saíram da licença da pessoa. A assinatura é feita pelo site, e o aviso de plano no app dela mostra "Assinar pelo site". Uma máquina que ainda tem uma orientação antiga gravada mostra o texto e o botão "Apagar orientação", para o aviso dela voltar ao normal.

### Gestão: só admin e super admin abrem o app
#### Corrigido
- meu-bot-admin-gestao: qualquer conta que entrasse via as pessoas e abria as máquinas delas. Agora só conta com papel de admin ou super admin: para as outras o seletor fica vazio, não conecta em máquina nenhuma e explica o motivo. O papel é conferido no servidor na hora de abrir uma máquina; sem internet, vale o último papel confirmado.

#### Novo

- Gestão: botão "Zerar" ao lado de "Aberturas recentes", para apagar o histórico de aberturas da máquina da pessoa depois de uma rodada de testes.

### Grupos do WhatsApp: o aviso diz quando o que falta é conectar
#### Corrigido
- Com o WhatsApp da máquina desconectado, o tutorial dos grupos dizia que "o agente desta máquina ainda não permite ligar o grupo", mesmo no OpenClaw e no Hermes, que permitem. Agora o aviso diz que falta conectar o WhatsApp (tutorial 3) e só fala em agente sem suporte quando é esse o caso.

### Grupos do WhatsApp: máquina com o OpenClaw em outro perfil
#### Corrigido
- Numa máquina em que o OpenClaw roda num perfil próprio (pasta `~/.openclaw-<nome>`), "atualizar a lista" de grupos falhava mandando reinstalar o plugin do WhatsApp, que já estava instalado. Agora o erro diz que o WhatsApp está em outro perfil e que o meu-bot só trabalha com o perfil padrão.

### WhatsApp (Hermes): quem pede "só texto" para de receber áudio
#### Corrigido
- Quando um contato pedia ao agente para não responder em áudio, o agente dizia que sim e o áudio continuava chegando. Agora o agente desliga de fato o áudio daquela conversa (e religa se a pessoa pedir).

### WhatsApp: voz feminina também no agente Hermes
#### Novo
- Em "Áudio no WhatsApp", as máquinas com o agente Hermes agora mostram a escolha de voz (Masculina, Feminina e Masculina natural). Antes só havia a masculina e os cartões nem apareciam.

### Voz do Hermes: voz reprovada no teste não muda nada
#### Corrigido
- Ao escolher uma voz que não consegue falar na máquina (por exemplo, com a conta no limite de memória), o agente continua com a voz de antes e o app avisa; antes a resposta em áudio podia ficar ligada sem voz.

### Inspector: o zoom acompanha na hora
#### Corrigido
- No meu-bot-inspector-staging, a letra do Inspector acompanha cada Cmd+= e Cmd+- na hora, sem ficar um passo atrás.

### Inspector: o zoom da janela vale também para a interface
#### Corrigido
- No meu-bot-inspector-staging, aumentar o zoom da janela (Cmd+=) agora aumenta também a letra do Inspector. Antes ela encolhia para caber e ficava pequena.

#### Corrigido

- Modo instagramável: as marcas agora acompanham a aba. Cada aba do Navegador guarda as marcas da sua última leitura, e a janela mostra as da aba que está à vista; ao trocar de aba, trocam as marcas, e ao ir para outra tela (o terminal, por exemplo) elas somem e voltam quando você volta. Valem por 1 minuto depois da leitura, ou até a página daquela aba mudar.
- O cursor do agente não fica mais parado em cima de outra página: sai na hora quando a aba onde ele agiu deixa de estar à vista.

#### Mudou

- **Modo instagramável agora é funcional.** Saíram os cursores com nomes sorteados da organização, o voo, as partículas e as formações. No lugar, quando o agente lê uma página do Navegador, cada elemento que está à vista ganha uma marca colorida com o número e o texto dele, o mesmo número que o agente usa para clicar e digitar. Aparecem até 20 marcas; o resto vira o aviso "+N elementos à vista". As marcas saem quando a página muda ou depois de 20 segundos sem ação; se você rolar a página à mão, elas ficam fora do lugar até a próxima leitura.
- Os outros logs (notas, abrir aba, terminal) ficam numa lista fixa no canto de baixo da página, com quem agiu e o que fez.

#### Novo

- `nav_print` aceita `marcas=true`: a imagem sai com o número de cada elemento da última leitura desenhado em cima dele. Sem a opção, o print continua limpo.

#### Corrigido

- Modo instagramável: o cursor real e o show não ficam mais se intercalando a cada pausa do agente. Depois de uma ação na página, o real segura a cena por 30 segundos; o show só volta depois disso.

#### Mudou

- **Modo instagramável com dois modos, o real e o show.** O cursor real (o que anda até onde o agente clicou ou digitou) agora tem a cena só para ele: enquanto está à vista, os cursores coloridos do show saem do palco, e o que cada ação fez aparece num balão junto do cursor real. O show volta sozinho quando o real some, depois de alguns segundos sem ação na página.

### Lateral: Módulos e Finanças mostram a etiqueta "Custom"
#### Alterado
- Na barra lateral, Módulos e Finanças agora trazem a etiqueta "Custom", como os itens do plano Pro trazem "Pro": eles fazem parte do pacote sob medida. Em Finanças, a etiqueta dá lugar ao aviso "N para confirmar" quando há lançamentos esperando você.

### Leads: o Analytics recusou, dá para tentar de novo
#### Corrigido
- Quando o Analytics recusa ou está fora na hora de qualificar um lead, chamar de novo reenvia o evento. Antes ele se perdia. Depois de enviado, o lead não é contado outra vez.

### Site: código por visita nas conversas do WhatsApp
#### Novo
- Na página inicial, a mensagem pronta dos botões de WhatsApp leva um código curto da visita ("cód: ABC234"). Quem atende consulta o código e vê de qual campanha a conversa veio.
- Marcar o lead como qualificado manda o evento `qualify_lead` ao Analytics, na mesma visita em que a pessoa clicou.
- A página de privacidade explica o código e como pedir para apagá-lo.

### Console: as máquinas que usam o plano da sua conta
#### Novo
- Em Devices, o console lista as máquinas que usam a licença da conta, com a data até quando ela vale lá, e o botão "Tirar a licença".
- Em Plano, um cartão mostra quantas máquinas estão em uso do limite da conta.

### Máquina fora do limite: o app avisa, e o admin encerra uma máquina extra
#### Melhorado
- App › Sua conta: quando a conta passa a usar a licença em mais máquinas do que o plano cobre, a máquina que ficou de fora mostra o motivo e que a licença de lá vale só até vencer. Antes ela perdia a licença sem aviso.
- Console (admin): a lista de contas mostra as máquinas extras pagas de cada conta, com o prazo, e o botão "Encerrar" tira a vaga na hora, para reembolso ou disputa.

### Máquina extra: a base para usar o Pro em mais de uma máquina pagando por máquina
#### Novo
- Conta: o Pro inclui uma máquina; cada máquina a mais poderá ser assinada à parte, por mês, no console › Plano (painel "Máquinas"). Cada assinatura abre uma vaga, e cancelar mantém a vaga até o fim do mês pago. A venda fica desligada até o produto ser criado na AbacatePay.
- Console › Plano e Devices: o número de máquinas mostra quantas são do plano e quantas são extras ("1 de 2 (1 inclusa + 1 extra)").
#### Melhorado
- Conta: quando a conta usa a licença em mais máquinas do que o plano cobre (uma máquina extra venceu, ou o limite foi reduzido), as máquinas que entraram por último deixam de renovar a licença; as mais antigas continuam. Antes, uma máquina já ligada à conta renovava para sempre.
- App: a frase sobre onde a licença da conta vale passa a dizer o número de máquinas do seu plano, em vez de "uma máquina por vez" para todo mundo.

### Marketplace: cancelar pela página do item
#### Novo
- A página de cada item do Marketplace que você paga mostra a sua assinatura (valor, situação e até quando vale) e o botão "Cancelar". Continua dando para cancelar também em Plano.

### Marketplace em cartões: primeiro saber mais, depois contratar
#### Melhorado
- No console e no site, o Marketplace virou uma grade de cartões, no mesmo desenho da página Módulos do app. Cada cartão mostra o que você já tem e o que está disponível.
- Tocar num cartão abre a página do item, com o que ele faz, o que inclui e o preço. O botão de contratar fica só nessa página.

### Marketplace: página do item sem texto repetido
#### Melhorado
- Na página de um item, o nome e a descrição aparecem uma vez só. O quadro de contratar passou a mostrar apenas a situação da sua conta, como o pagamento funciona e o botão.

### Seletor: sem assinatura de IA, dá para entrar pelo modo grátis
#### Novo
- Em "este Mac" sem o Claude Code (ou com ele deslogado), o seletor de máquinas mostra o botão **Usar o modo grátis** ao lado de "Entrar no Claude Code". Ele abre a janela já no tutorial que instala um modelo no próprio Mac. Vale onde o modo grátis existe: Mac com chip Apple, por enquanto no staging.
#### Corrigido
- Com o modo grátis já instalado, o seletor volta a abrir "este Mac" mesmo sem o Claude Code: antes ele dizia "Claude Code não encontrado" e deixava o botão "Abrir" apagado, embora o modelo local já respondesse.

### Modo grátis também na máquina por SSH
#### Novo
- O modo grátis (tutorial 16) passa a valer na janela de uma máquina por SSH, não só em "este Mac": o app instala o Ollama e o modelo na própria máquina (Linux x86_64, sem sudo, numa pasta do meu-bot) e o `ollama-local` aparece em "Modos do agente" dela. Serve para quem não tem assinatura de IA naquela máquina. Sem placa de vídeo o modelo responde mais devagar que num Mac (cerca de 20 palavras por segundo numa VPS de 4 núcleos) e a primeira resposta depois de um tempo parado demora uns 20 segundos a mais. Por enquanto no staging.
- A linha do Ollama na lateral, com "parar"/"ligar", e o "Remover o modo grátis…" funcionam na máquina remota como no Mac.

### Depuração: o cursor do agente e o modo instagramável
#### Novo
- Com a depuração ligada, um cursor com o nome de quem age (Claude Code, WhatsApp…) anda até o ponto exato da página do Navegador onde o agente clica ou digita, e fica ali até a próxima ação.
- Um ✨ ao lado do "Intro", no seletor, liga o modo instagramável (também na paleta): cada log que chega vira um cursor, cada um de uma cor, com o primeiro nome de alguém da sua organização e um balão que diz o que aquele log fez (sem e-mail nem endereço completo). Ele voa até onde a ação aconteceu, ou até a faixa de depuração, e fica parado com o balão para dar para ler: entram um a um, acumulam até 20 e o mais novo toma o lugar do mais antigo; eles flutuam, se reorganizam a cada log e trocam de formação a cada 7 s (grade, onda, roda, colunas, diagonal); sem logs por 20 s, saem aos poucos até sumirem todos. Log com erro treme e explode em vermelho.

### Console e site: depois de pagar um add-on, a tela diz o que falta
#### Corrigido
- Depois de pagar um add-on (Finanças, Módulos do Diego), a página Plano dizia só que ele estava "ativo nesta conta", e a pessoa não entendia por que o módulo não aparecia no app. Agora ela diz os dois passos: o pagamento foi confirmado e o add-on está ativo na conta; falta a liberação na máquina, o pedido já está com o suporte e, quando for liberado, o add-on aparece na página Módulos do app. O aviso continua na página enquanto o pedido está aberto, e depois que o suporte o atende a tela diz que a liberação foi marcada como feita e o que fazer se o add-on não aparecer. O Pro não muda.
- No celular, "Mandar o link para o meu Mac" mandava sempre o endereço de produção. Agora o link é o do site em que a pessoa está: quem testa no staging recebe o link do staging.
- Com a promoção desligada, a página dela ainda respondia pelo caminho do arquivo sem ".html". Agora responde "página não encontrada" por todos os caminhos.

### Módulos: o CRM aparece em "Já incluído", com o botão de instalar
#### Novo
- A página Módulos ganhou o bloco "Já incluído", com o cartão do CRM: mostra se ele está instalado na máquina, o pipeline padrão e quantos pipelines e caixas existem. Dali você instala o CRM, abre o Gmail com o CRM e abre o guia de configuração.
- A página Módulos agora aparece em toda máquina acessada por SSH, mesmo sem nenhum produto de módulos na licença: nesse caso ela mostra só o "Já incluído". Em "Este Mac" ela continua aparecendo só para quem tem um produto de módulos.
#### Corrigido
- Não havia caminho na tela para instalar o CRM numa máquina: o botão ficava num tutorial que saiu da lista. Agora ele está no cartão do CRM, na página Módulos.
- O topo da página Módulos mostrava o nome de um produto só ("módulos · Financeiro"). Agora é só "módulos", e cada bloco leva o nome do seu produto.

### meu-bot-diego-staging: módulos com ficha
#### Novo
- A página Módulos mostra cada módulo numa ficha: o que dá para pedir ao agente, Testar conexão, as ferramentas que ele ganha, o guia e os primeiros passos. Os módulos vêm do repositório do produto, e o app os baixa sozinho.

### Módulos do Diego sem licença
#### Mudou
- Os módulos do meu-bot-diego não pedem mais o add-on na licença da máquina. A trava passa a ser o acesso ao repositório privado: quem não tem acesso nem baixa os módulos. O Financeiro, que é pago, continua pedindo a licença.
- Quando um add-on pede a licença, o aviso da página Módulos agora diz onde liberar: no meu-bot-admin, em Suporte › Conta e licença.

### Página do módulo leva perguntas ao chat
#### Novo
- A página de um módulo pode sugerir uma mensagem para o agente. O app só preenche a caixa do chat, com um aviso de onde veio, e quem envia é você.

### Módulos pela licença
#### Mudou
- A página Módulos deixa de ser só do meu-bot-diego-staging. Um add-on marcado para chegar como módulos aparece em qualquer app de cliente quando está na licença da máquina, cada um num bloco com o repositório de onde veio. Por enquanto nenhum add-on está marcado; o primeiro será o Financeiro, quando o módulo dele estiver pronto (issue #312).
- O `modulos.json` de um repositório de módulos precisa declarar o mesmo produto do repositório. Assim um repositório não consegue mais pegar carona na licença de outro add-on.

### Página do módulo importa do Google Sheets, com a sua confirmação
#### Novo
- A página de um módulo pode pedir para ler uma planilha do Google Sheets. O meu-bot mostra um cartão acima da página e só lê com o seu clique, usando a Conta Google da máquina. O conteúdo vai só para aquele módulo: primeiro vem a prévia do que entraria, e importar é outro clique. É o caminho da importação de planilhas no Financeiro como módulo (issue #312).

### Página própria de um módulo
#### Novo
- Um módulo pode trazer uma página própria. O botão "Abrir" na ficha dele mostra essa página numa aba do app, carregada da máquina por um túnel. A página fica isolada do app e só abre com a chave de acesso daquela instalação. É o caminho para o Financeiro virar módulo (issue #312).

### Navegador: o selo "legado" das abas vira "sem identificação"
#### Mudou
- Quando alguém usa o Navegador sem dizer quem é, a aba mostrava o selo "🤖 legado", que parecia um backend antigo rodando. Agora mostra "❔ sem identificação". O comportamento é o mesmo: quem não se identifica continua com as próprias abas e não mexe nas dos outros.

### Tutoriais: o Navegador não fica mais "consultando" em Este Mac
#### Corrigido
- No tutorial 9 (Navegador), em **Este Mac**, o passo "Preparar a máquina para o agente" ficava em "Consultando a máquina…" para sempre, com o botão desligado. Esse passo só existe nas máquinas por SSH; agora, neste Mac, ele diz que não há o que preparar e o tutorial segue.

### Navegador pelo WhatsApp também com o Hermes
#### Novo
- O agente do WhatsApp que roda no Hermes agora também usa o Navegador do app: você escreve para ele do celular ("está vendo o navegador aí?", "abre tal página") e ele abre, lê e clica nas abas, com os seus logins. Antes isso só existia para o OpenClaw.
- No 📱 da barra do Navegador você escolhe os números que podem pedir isso ao agente, na conversa direta. Para todos os outros contatos ele responde normalmente, sem navegador.
#### Corrigido
- Em máquina com Hermes, abrir o Navegador mostrava um erro do WhatsApp, porque o app tentava ligar o recurso do jeito do OpenClaw. Onde o recurso não existe, o 📱 agora fica apagado e diz o motivo.

### Modo grátis: o Qwen do Ollama aparece em "Modos do agente"
#### Novo
- Depois de instalar o modo grátis (tutorial 16), o menu "Modos do agente" mostra o **ollama-local** com o modelo que está neste Mac (por exemplo, Qwen 2.5 7B), e dá para trocar a conversa para ele e de volta com um clique. Antes só se chegava nele pelo tutorial ou pela paleta (⌘K).

- Organizações em produção: só uma por conta, com o Pro valendo; a dona vem incluída e cada usuário a mais custa R$ 47 por mês (de R$ 97), com o Pro incluído para ele.

### Organizações: adicione usuários pelo console
#### Novo
- Na página de membros da organização, quem é dona ou admin adiciona um usuário por R$ 47 por mês. A vaga abre assim que o pagamento é confirmado, e o convite passa a caber.
- A página mostra quantos usuários estão em uso, quantos são pagos e quem ficou sem cobertura.
- Quem usa o Pro pela organização vê isso no Plano e na Visão geral, com a data até quando vale.
- O Marketplace ganhou o item "Mais um usuário na organização".

### Organizações: criar faz parte do Pro, uma por conta
#### Mudou
- Para criar uma organização é preciso ter o Pro assinado; o teste grátis não inclui. Cada conta cria uma. Quem não pode vê o motivo e o caminho na própria tela.
- Quem precisa de mais de uma organização fala com o suporte, que libera na conta.

### Organizações: o usuário usa o Pro pela organização
#### Novo
- Quem é usuário de uma organização usa o Pro enquanto fizer parte dela, sem assinar o próprio. Vale enquanto o Pro de quem é a dona estiver ativo, e até a mesma data.
- Só o Pro vem da organização: apps, máquinas e Macs a mais continuam sendo de cada conta. Quem já tem o próprio Pro por mais tempo não muda nada.

### Site: organizações e usuários explicados
#### Mudou
- A página inicial, os Termos e a Privacidade passam a explicar a organização com o Pro: uma por conta, e R$ 47 por mês por pessoa a mais, com o Pro incluído para ela.

### Organizações: começam com você, e cada pessoa a mais é um usuário
#### Mudou
- A organização passa a incluir 1 usuário, quem a criou. Antes nascia com 5 lugares. Organização que já tinha mais gente fica com os lugares que já usa.
- Cada pessoa a mais é um usuário pago da organização. A compra pelo console entra na próxima etapa; até lá, o convite sem vaga explica o que falta.

### Testes do servidor no CI
#### Corrigido
- Os testes do servidor da conta passam a rodar em toda PR. Antes só rodavam na hora de publicar o site, e uma PR foi mesclada com um deles quebrado.
- A conferência de paridade entre staging e produção exige a promoção do primeiro mês igual nos dois ambientes.

### Conta: entrar com passkey
#### Novo
- Você pode criar uma passkey no console da conta (Perfil › Login e segurança) e entrar com a digital, o rosto ou a senha do aparelho, sem senha da conta e sem esperar e-mail. Na página de login, use "Entrar com passkey".
- O console lista as passkeys da conta, com quando cada uma foi criada e usada, e deixa remover.

### O Pro da sua conta numa máquina, sem esperar o admin
#### Novo
- Quem assina pelo site agora aplica o plano sozinho numa máquina por SSH: o aviso de plano mostra "Usar o meu Pro nesta máquina" e o bloqueio some na hora. A licença da conta vale em uma máquina por vez.
- Em Configurações › Sua conta, "Tirar o Pro desta máquina" libera a licença para usar em outra.
#### Mudou
- O aviso de plano passa a mandar assinar pelo site, em vez de pedir ao admin. O pedido ao admin continua só nas máquinas em que ele gravou um "Como pagar" próprio.
- O Pro que o admin liberou numa máquina continua valendo, junto com o da conta.
#### Corrigido
- Em Este Mac, entrar na conta ou pagar o plano não atualizava o que estava bloqueado até reabrir a janela.

### Conta: o plano passa a incluir 2 Macs
#### Novo
- Toda conta passa a ter 2 devices (dois Macs com o app) no lugar de 1. Quem já tinha um limite maior continua com ele.
- O Mac que estava pendente entra sozinho no próximo login quando passa a caber no limite, sem esperar o admin.

### Este Mac: disco e memória na saúde da máquina
#### Melhorado
- Com o "Este Mac" escolhido, a saúde da máquina passa a mostrar o disco livre, a memória disponível e o swap, como já mostrava nas máquinas por SSH.

### Console: tocar duas vezes em "Assinar" não abre dois pagamentos
#### Corrigido
- Console › Plano: com a promoção do primeiro mês na tela, tocar duas vezes rápido em "Assinar" podia abrir dois pagamentos. Agora o botão trava no primeiro toque.

### Promoção do primeiro mês: o aviso diz onde colar o cupom, e quem prefere Pix tem caminho
#### Melhorado
- Console › Plano: o aviso da promoção agora começa com "Seu teste acabou" e explica o passo que faltava: na página de pagamento, colar o cupom em "Código do cupom" e tocar em Aplicar, e o total cai para R$ 1. O botão "Copiar cupom" copia o código, e o "Assinar" também tenta copiá-lo.
- Console › Plano: durante a promoção, o link "Prefiro pagar com Pix: R$ 97 por mês, sem o desconto" abre o pagamento normal, com Pix e cartão. Antes, nesses dias, só dava para pagar no cartão.

### Primeiro mês do Pro por R$ 1 para quem terminou o teste
#### Novo
- Conta: quando o teste grátis acaba, a pessoa tem 3 dias para assinar o Pro pagando R$ 1 no primeiro mês; a partir do segundo mês, R$ 97. Vale uma vez por conta, só no cartão de crédito. Passado o prazo, ou para quem assina durante o teste, vale o preço normal desde o primeiro mês.
- Console › Plano: quem tem direito vê o aviso com o preço, até quando vale, o código do cupom (caso a página de pagamento o peça) e o link "Ver as regras". O botão vira "Assinar por R$ 1 no primeiro mês".
- As regras ficam em `/promocao`, página que só o console abre: não aparece na home, no menu nem no Google. Os termos de uso ganharam o item da promoção.
- A promoção liga por ambiente com o código do cupom (`PROMO_CUPOM`): ligada no staging, desligada em produção até o dono ligar.
- Em "Suas assinaturas" e na receita mensal do admin, a assinatura feita com a promoção aparece pelo valor do mês (R$ 97); o R$ 1 da primeira cobrança aparece na lista de pagamentos.

### Promoção do primeiro mês por R$ 1, ligada em produção
#### Novo
- Quem terminou o teste grátis tem 3 dias para assinar o Pro com o primeiro mês por R$ 1, no cartão. A oferta aparece no console, na página Plano, e as regras ficam em agentesgrok.com/promocao.

### Promoção do primeiro mês por R$ 1 também no Pix
#### Mudado
- A página da promoção diz que o primeiro mês por R$ 1 vale no cartão ou no Pix, e que no Pix nada renova sozinho.

### Seletor de máquinas: o selo "PRO" aparece para quem assinou pelo site
#### Corrigido
- Quem recebia o Pro pela conta do site (console) já usava o Navegador na máquina, mas o selo "PRO" não aparecia ao lado dela no seletor, nem na lista do meu-bot-admin. Agora o selo acompanha o plano que está de fato em vigor na máquina.

### Site: quem chega pelo celular vira conversa, e o download no Mac conta para o anúncio
#### Novo
- Na home aberta pelo celular, o botão principal é "Falar com a gente no WhatsApp". "Mandar o link para o meu Mac" continua logo abaixo.
- A mensagem pronta do WhatsApp diz de qual anúncio a pessoa veio.
#### Corrigido
- O link que a pessoa manda para o próprio Mac leva a campanha do anúncio. Antes o download feito no Mac não contava para o anúncio.
- O iPad é tratado como celular. Antes recebia o download do Mac.

### Site: a página inicial diz logo o que o meu-bot é, e o download mostra o passo que faltava
#### Mudou
- A página inicial abre dizendo a categoria: agentes de IA para a sua empresa, no Mac. A promessa "Pare de ser o gargalo da sua empresa" continua.
- A página de obrigado pelo download avisa que o teste de 3 dias só começa depois de criar a conta no app.
- O guia dos 4 caminhos passa a usar a expressão "automação de WhatsApp com IA" no título e na abertura, e a página de download diz que o meu-bot é um app de agentes de IA para Mac.

### Site: página pública do Marketplace
#### Novo
- O site ganhou o Marketplace em agentesgrok.com/marketplace: uma página com tudo o que dá para somar ao meu-bot (apps e extras), o preço de cada item e o caminho para contratar pelo console.

### Site: a produção só recebe o que foi conferido e aprovado no staging
#### Mudou
- O site de teste (site-staging.agentesgrok.com) passa a receber cada mudança sozinho, logo depois de ela entrar. O site de verdade (agentesgrok.com) deixa de ser publicado sozinho: só recebe a versão que está no site de teste e que o dono aprovou.
#### Novo
- Cada ambiente do site diz qual versão do código está no ar, e a conferência mostra se a produção está atrás do staging no mesmo histórico.
- A conferência do site passa a olhar o conteúdo, além de as páginas abrirem: os dias do teste grátis escritos na home, o ambiente e a medição de cada site.
#### Corrigido
- Um teste automático compara a configuração do site de teste com a do site de verdade e reprova diferença sem motivo escrito. As diferenças temporárias têm data para acabar.

### Site: o staging mostra o que a produção vai mostrar
#### Corrigido
- A home do staging (site-staging.agentesgrok.com) trocava o conteúdo: mostrava um plano "Beta tester" grátis no lugar dos planos de verdade, uma resposta diferente para "O que acontece no fim dos 3 dias?" e links para um rascunho de planos. Agora ela tem os mesmos planos, preços, botões e respostas da produção; só a faixa, o selo "staging" e o título dizem que é o staging.
- O rascunho de planos em /suporte, que só existia no staging, saiu do ar: o endereço responde "página não encontrada" nos dois ambientes.

#### Novo

- Site: quem chega de Windows não recebe mais o download do Mac. Vê "Avise-me quando sair para Windows", pode falar com a gente no WhatsApp ou deixar um e-mail ou WhatsApp para ser avisado do lançamento, na home e na página de download.

### Acervo: importar a sua skill pelo link do repositório
#### Novo
- O Acervo ganhou "Minhas skills": cole o link de um repositório do GitHub com a sua skill e a máquina baixa com o GitHub conectado nela (repositório privado funciona). Antes de instalar, você vê o nome, a descrição, os arquivos e o commit. A skill vai para o Claude Code da máquina e para o agente do WhatsApp, e usar a sua própria skill não custa nada.
- Cada skill importada mostra de que repositório e de que commit veio, com Atualizar (mostra o novo commit e os arquivos antes de trocar) e Remover. Se o agente editou a skill, a atualização mantém o texto dele.
- Importar, atualizar e remover uma skill ficam registrados na Auditoria da máquina, com o repositório e o commit.

### Skills do meu-bot também no Hermes
#### Corrigido
- Numa máquina com Hermes, as skills que o meu-bot instala para o agente (financeiro, sites do Navegador, grupos do WhatsApp, computador do bot e voz das respostas) iam só para a pasta do Claude Code, e o Hermes não as via. Agora vão também para `~/.hermes/skills`, como a do CRM já ia.
#### Mudou
- Ao reinstalar ou atualizar, a skill que o agente não editou recebe o texto novo; a que ele editou fica como está, e a saída do instalador diz onde está o texto novo para comparar. Antes, as skills dos grupos do WhatsApp, do computador do bot e da voz eram regravadas por cima a cada instalação, e as dos sites do Navegador nunca eram atualizadas.

### Release: staging do site não espera 1 h depois do conserto
#### Corrigido
- Quando a publicação do staging do site falha, o agente espera 1 h só para tentar de novo o mesmo commit. Se a main andar (o conserto entrou), ele tenta na rodada seguinte.
- `conta-api/README.md`: a propriedade do Analytics de cada ambiente vem com o número dela.

### Site: roteiro de conferência do staging antes de aprovar a produção
#### Novo
- `docs/STAGING.md`: o que conferir no staging antes de aprovar a produção do site, uma linha por fluxo com o resultado esperado (site no computador e no celular, cadastro e teste grátis, página Plano, pagamento no Modo Teste com a promoção do primeiro mês, admin, Analytics do ensaio), as diferenças conscientes entre os dois ambientes, a regra de cada serviço de fora (AbacatePay, Analytics, Google Ads, banco) e o registro que vai no `--aprovar <sha> --roteiro <arquivo>`.
- `scripts/staging-contas.mjs`: põe as contas de teste do staging nos estados que o roteiro usa (em teste, teste vencido ontem, prazo da promoção vencido, Pro ativo) pela API de admin, sem escrever no banco. Só fala com o staging: recusa qualquer outro endereço.

### Site: o staging é sempre a main
#### Corrigido
- O endereço de ensaio do site (site-staging.agentesgrok.com) podia receber uma versão ainda em preparo, por cima da que estava sendo conferida. Agora ele só recebe o que já entrou na versão principal.

### WhatsApp: modo sugestão, em que o agente escreve e você aprova (staging)
#### Novo
- No meu-bot-staging, a lista do WhatsApp ganhou o modo sugestão. Com ele ligado, a resposta do agente não sai sozinha: ela aparece no topo da lista e você aprova, edita antes de enviar ou descarta. O botão "WhatsApp" mostra quantas esperam. A conversa do seu número com ele mesmo continua direta.

### Super admin: Pro sem prazo (∞)
#### Novo
- A conta de um super admin tem o Pro sem prazo: nunca vence, nunca está em teste e nunca fica expirada, no console, no app e nas máquinas que usam a licença da conta. Os limites de devices e de máquinas continuam os mesmos.
- No console, onde aparecia a data ou a contagem regressiva do plano aparece "∞": no cabeçalho da página Plano ("∞ sem prazo"), no cartão "Vale até" (Plano e Visão geral) e na lista de contas do admin ("Pro · ∞"). No app, o menu da conta mostra "∞ sem prazo".
- O super admin não vê a promoção do primeiro mês nem o painel "Assinar o Pro"; os add-ons continuam podendo ser assinados.
- No editor de licença do admin, a conta de um super admin abre com o aviso de que o que está gravado ali só volta a valer se a pessoa deixar de ser super admin.

### Super admin: tudo liberado, e a lista de contas mais limpa
#### Alterado
- A conta de super admin passa a ter todos os add-ons (os de hoje e os que vierem), devices sem limite e máquinas sem limite, sem assinar nada. No console, esses campos aparecem como "∞" e os painéis "Assinar" somem do Plano dele.
- Console › Contas: a coluna Add-ons saiu da lista; os add-ons de cada conta aparecem ao clicar em "Editar" (o botão que se chamava "Mudar").

### Testes: o teste do Autenticador não falha mais em pasta nova
#### Corrigido
- O teste do bundle do Autenticador pulava só quando faltava o Autenticador compilado. Numa pasta nova com o Autenticador e sem o CRM, ele falhava ao ler o manifesto do CRM. Agora pula também quando falta o CRM, com o qual ele compara o id.

### Teste grátis de 3 dias, com mais tempo dado pelo admin
#### Novo
- O teste grátis do Pro passa a durar 3 dias para conta nova. Quem já está em teste mantém a data que tinha.
- No console do admin, o botão "+30 dias de teste" preenche Pro, Trial e a data de hoje mais 30 dias na licença da conta.
- O site convida quem precisa de mais tempo a falar pelo WhatsApp.
#### Corrigido
- Um teste automático confere se os dias de teste escritos no site, no login e no app são os da configuração. Antes o número estava escrito à mão em 77 lugares, sem conferência.

### O nome da máquina aparece no canto da janela
#### Novo
- A barra do topo mostra, no canto esquerdo, o nome da máquina aberta naquela janela, com a bolinha na cor dela. Com mais de uma janela aberta, dá para saber qual é qual sem procurar.

### Tutoriais: o passo não fica mais "consultando" para sempre
#### Corrigido
- Nos tutoriais do Navegador, da status line, da guarda do WhatsApp, do CRM, das contas de linha de comando e do link público, quando a consulta à máquina falhava o passo ficava em "Consultando a máquina…" contando segundos, com o botão desligado. Agora ele diz por que não conseguiu e oferece **Tentar de novo**.
- No tutorial do CRM, em **Este Mac**, o passo "Instalar" diz que não há o que instalar aqui, em vez de ficar consultando.
- No tutorial da guarda do WhatsApp, a máquina sem OpenClaw recebe o aviso de que a guarda não se aplica, em vez de ficar consultando.

### Tutoriais: o número da lateral some depois de pular o tour
#### Corrigido
- Quem pulava o tour continuava vendo "1" ao lado de Tutoriais, com a lista vazia. Agora o tour pulado conta como arquivado, como a página já mostrava.

### Tutorial do Navegador: conclui em Este Mac quando o agente navega
#### Corrigido
- No tutorial 9 (Navegador), em **Este Mac**, depois de "Ir para a conversa" o agente abria o site, mas o passo "Deixar o agente navegar" não concluía e o tutorial ficava em 3 de 4. Agora o passo reconhece a navegação do agente também neste Mac.

### Tutorial do WhatsApp: dá para voltar e trocar o agente escolhido
#### Corrigido
- No tutorial 3, quem escolhia o agente errado (Hermes em vez de OpenClaw, ou o contrário) não tinha como voltar ao passo 1. Agora a linha "Agente: …" tem um "Trocar", que reabre a escolha sem recomeçar o tutorial.

### WhatsApp: a mensagem que o agente da máquina manda aparece na conversa mesmo depois de limpar o histórico
#### Corrigido
- Numa máquina com Hermes, quando você pedia ao chat para mandar uma mensagem a um contato cuja conversa tinha sido limpa, a mensagem chegava no celular mas a conversa do app continuava "Sem mensagens ainda". Agora ela aparece na conversa, e o agente do WhatsApp sabe o que foi enviado.

### WhatsApp neste Mac: dá para escolher o Hermes
#### Novo
- No tutorial "Conectar o WhatsApp ao agente", em Este Mac, o cartão do Hermes agora pode ser escolhido quando o Hermes está instalado no Mac. Antes só o OpenClaw era aceito aqui, e o "Trocar" não tinha para onde ir.
- Quem se arrepende do agente escolhido troca na hora, mesmo com o QR na tela: o clique no outro agente cancela o pareamento e faz a troca, sem precisar ler o QR nem esperar ele expirar.

### Windows: a versão de teste passa a sair junto com a do Mac
#### Adicionado
- Cada versão de teste (staging) agora traz também o instalador do meu-bot-staging para Windows (64 bits), com a mesma numeração da versão do Mac. No Windows o app conecta numa máquina remota por SSH e se atualiza sozinho. O instalador ainda não tem assinatura da Microsoft: o Windows mostra um aviso na instalação.

### Grok: entrar na xAI numa máquina ainda não preparada
#### Corrigido
- Numa máquina por SSH em que o Grok ainda não foi preparado, "Entrar na xAI" terminava em "o login da xAI não concluiu (código 127)", sem dizer o que fazer. Agora o app leva ao tutorial 4 para preparar primeiro, e a mensagem de erro diz que falta o passo "Preparar o Grok nesta máquina".

---

## 14 de novembro de 2026 · v0.83.0

### Admin › Usuários: Salvar o limite de disco sem editar não apaga mais o limite
#### Corrigido
- Clicar em Salvar no campo "% do disco" de uma conta sem mudar o número tirava o limite dela ("sem limite"). Agora Salvar grava o % que o campo mostra.

### Admin › Usuários: conta com OpenClaw deixa de mostrar "Preparar" depois de pronta
#### Corrigido
- Uma conta criada com o OpenClaw como agente do WhatsApp continuava com o botão Preparar mesmo depois de pronta. Agora o botão some, como já acontecia com o Hermes.

#### Corrigido

- Site: o Google Analytics passa a receber a campanha de quem chega por anúncio (utm e gclid), e cada download conta uma vez só. A política de privacidade explica a medição de anúncios, sem remarketing.

#### Corrigido

- Analytics: conta criada direto no login (pelo app, com Google ou link por e-mail) passa a contar como cadastro concluído.

#### Corrigido

- Site: quem volta do login do Google não aparece mais como visita vinda de accounts.google.com, então a campanha do anúncio de origem continua contando.

### Assinatura Developer ID e notarização
#### Mudado
- O app passa a sair assinado com o Developer ID da Apple e notarizado quando o certificado está no Mac que publica: abre em qualquer Mac com dois cliques, sem o "Abrir Mesmo Assim". Na primeira abertura com a assinatura nova, o macOS pode pedir "Permitir sempre" para o chaveiro.

### Controle externo (MCP): Atualizar também corrige o comando antigo colado numa pasta
#### Corrigido
- Quem colou o comando antigo do Claude Code continuava, naquela pasta, com a chave anterior depois de "Gerar outra", mesmo com o app mostrando "instalado". Agora o app mostra "desatualizado", e Atualizar ou Remover limpam também essa configuração antiga.

### Controle externo (MCP): instalar no Claude Code e no Cursor com um clique
#### Novo
- Em Configurações › Controle externo (MCP), o botão Instalar registra o app no Claude Code, para o seu usuário e em qualquer pasta, sem colar comando no terminal. No Cursor, ele abre o pedido de instalação para você confirmar.
- Cada cliente mostra se o app está instalado. Depois de gerar outra chave ou trocar a porta, ele aparece como desatualizado, e o botão Atualizar resolve. O Claude Code também tem Remover.
- As ações feitas pelo Claude Code aparecem no app com o selo "Claude Code (MCP)".

### Controle externo (MCP): configuração do comando antigo aparece como desatualizada
#### Corrigido
- Quem configurou o Claude Code pelo comando antigo via as ações dele no app como "Cliente MCP (Mac)", e a tela dizia "instalado". Agora aparece "desatualizado", e Atualizar regrava a configuração com o nome do cliente.

#### Novo

- Console: "Assinar por R$ 97/mês" no Plano. O pagamento é feito na página da AbacatePay e o Pro é liberado na conta assim que o pagamento é confirmado, sem esperar o admin. Por enquanto só no staging, em modo de teste.

#### Corrigido

- Site: endereços com barra no fim (agentesgrok.com/baixar/) redirecionam para a página certa em vez de dar 404.

#### Corrigido

- Site: nas páginas Grok no WhatsApp e Parceria com a xAI, o botão "Testar grátis por 14 dias" volta a ter a letra branca sobre o azul.

#### Corrigido

- Site: a imagem que aparece quando alguém compartilha o link (WhatsApp, X, LinkedIn) não sai mais cortada.

#### Corrigido

- Site: respostas mais francas sobre o risco de bloqueio no WhatsApp, a diferença entre o Grok Bot e o meu-bot em tabela, e textos dos guias alinhados ao que o app faz hoje.

#### Corrigido

- Site: o Google Analytics deixa de perder visitas (a política de segurança bloqueava parte dos envios), os botões azuis têm mais contraste no modo escuro e os links do rodapé ficam mais fáceis de tocar no celular.

#### Novo

- Site: agentesgrok.com.br (com e sem www) leva ao agentesgrok.com, na mesma página.

### Site: Grok no WhatsApp e a parceria com a xAI
#### Novo
- **agentesgrok.com/grok-no-whatsapp** explica que não existe número oficial do Grok no WhatsApp e mostra o jeito seguro de ter o Grok respondendo no seu número com o meu-bot, passo a passo.
- **agentesgrok.com/parceria-xai** diz o que a parceria da Coflow com a xAI significa para o seu negócio, e o que ela não é.
- A home liga as duas páginas, e os dados da Coflow passam a aparecer para o Google como empresa responsável pelo meu-bot.

#### Novo

- Site: guia "API oficial do WhatsApp ou número próprio", que compara a API da Meta (coexistência, limite inicial, preço por mensagem, regra de janeiro de 2026) com o número de sempre como aparelho vinculado, e ajuda a escolher.

#### Novo

- Site: guia "Como automatizar o WhatsApp com IA", que compara os 4 caminhos (app Business, plataforma pela API da Meta, n8n ou Evolution e um agente no Mac) e ajuda a escolher.

#### Novo

- Site: guia "O WhatsApp bloqueia o número que usa IA?", com o que a Meta escreve, a regra de janeiro de 2026 e o que aumenta ou diminui o risco.

#### Corrigido

- Site: os guias do Gmail e de fora do horário ganham links para as páginas oficiais do Google e do WhatsApp, e o de fora do horário ganha mais modelos de mensagem de ausência para copiar.

#### Novo

- Site: guias para quem toca um negócio (agentesgrok.com/guias), com três textos (IA para pequena empresa, responder clientes no WhatsApp fora do horário e IA que lê o seu Gmail), e a página "Grok Bot e meu-bot", que explica a diferença entre os dois.

#### Corrigido

- Site: o llms.txt só fala da assinatura pelo console quando ela está ligada.

#### Corrigido

- Site: o llms.txt (o resumo do site para assistentes de IA) passa a listar os cinco guias, a assinatura pelo console e a documentação do app.

#### Corrigido

- Site: dados estruturados completos (pergunta do macOS na home, preço mensal, privacidade, termos e novidades com prévia para redes) e páginas que o navegador pode reaproveitar ao voltar.

#### Corrigido

- Site: o link para os Guias aparece no rodapé de todas as páginas; links do site compartilhados no WhatsApp e no X mostram a imagem grande do meu-bot; http://www.agentesgrok.com e agentesgrok.com/index.html levam direto à página certa num redirecionamento só; e o Google passa a ver a data real da última mudança de cada página.

#### Novo

- Site: páginas "Baixar o meu-bot para Mac" (agentesgrok.com/baixar) e "Perguntas frequentes" (agentesgrok.com/perguntas), e o mesmo menu (Baixar, Grok no WhatsApp, Perguntas, Novidades, Console) em todas as páginas.

### Versões publicadas mais enxutas
#### Mudado
- A lista "Versões publicadas" (Configurações › Sobre e atualização) mostra só a instalada, as mais novas e as 2 mais velhas; as outras ficam em "Mostrar mais".

### Admin: a pressão da box diz quanto subir

#### Melhorado

- **Box apertada ou estrangulada mostra o que fazer, com número.** Na aba Usuários, a coluna Pressão agora escreve a
  sugestão embaixo do estado, sem precisar passar o mouse: "suba a RAM máx dele de 1280 para 1792 MB" ou "suba o CPU %
  dele de 200 para 300". O número cabe no que a máquina comporta (o teto de todos os usuários juntos e os núcleos);
  sem espaço, ela diz isso e sugere a memória de reserva ou baixar o teto de outra box. O botão "Usar sugestão" preenche
  os campos de RAM máx e CPU %; nada muda até você clicar em Salvar.

---

## 11 de novembro de 2026 · v0.82.0

### Cloudflare e GitHub neste Mac
#### Corrigido
- O tutorial "Contas de linha de comando" deixa de ficar em "Consultando a máquina…" na janela "Este Mac": mostra o Cloudflare e o GitHub deste Mac, e "Conectar" abre o login aqui.

### Seu link público
#### Corrigido
- O tutorial "Seu link público" não aparece mais na janela "Este Mac", onde ficava em "Consultando a máquina…": o link público é de uma conta numa máquina, ligado pelo admin.

---

## 10 de novembro de 2026 · v0.81.0

### Grupos do WhatsApp neste Mac
#### Corrigido
- "Atualizar lista" dos grupos funciona na janela "Este Mac": antes parava em "já há uma listagem em andamento", porque o Mac não tem o programa de trava do Linux. O agente do WhatsApp fica fora uns 20 s e volta sozinho, como nas máquinas.

### Guarda do WhatsApp neste Mac
#### Novo
- **Guarda do WhatsApp neste Mac**: o tutorial 8 deixa de ficar em "Consultando a máquina…"; "Ativar" instala a guarda no OpenClaw daqui (avisos técnicos não vão ao contato, conversa bot-com-bot em loop é pausada).

### Grok neste Mac: o proxy volta depois de fechar e reabrir o app
#### Corrigido
- Depois de fechar o app (ou de ele se atualizar), o Grok do "Este Mac" podia ficar preso num proxy da abertura anterior, e o app tentava subir outro a cada 15 s sem conseguir ("address already in use" no `xai-proxy.log`). Agora o app encerra o proxy inteiro ao fechar, e ao abrir encerra sozinho um que tenha sobrado.

---

## 10 de novembro de 2026 · v0.80.0

### "Este Mac": Grok, WhatsApp e áudios
#### Novo
- **Grok (xAI) na janela "Este Mac"**: o tutorial 4 aparece também aqui. O app instala o proxy do Grok numa pasta própria, sem mexer num Hermes que você já tenha, e a página da xAI abre para você entrar.
- **WhatsApp na janela "Este Mac"**, pelo OpenClaw: o tutorial 3 instala o agente com um serviço do Mac (ele responde mesmo com o meu-bot fechado, enquanto o Mac estiver ligado), mostra o QR e conecta o número. O passo concluído diz qual agente ficou ("Agente: OpenClaw").
- **Ouvir áudios neste Mac**: "Ativar transcrição" passa a valer aqui; os áudios do WhatsApp viram texto no próprio Mac, sem sair dele. Responder em áudio continua só nas máquinas.

### Super admin: escolher a versão do app
#### Novo
- Quem entra com uma conta super admin vê em Configurações › Sobre e atualização a lista "Versões publicadas" do canal do app, e pode instalar qualquer uma delas, inclusive uma mais velha, para reproduzir um problema ou sair de uma versão com defeito. A versão escolhida fica fixada (o app para de se atualizar sozinho) até alguém clicar em "Voltar a atualizar sozinho". O papel é conferido com o servidor da conta a cada uso, e a assinatura de cada release continua obrigatória.
- Ao voltar para uma versão mais velha, os ajustes que ela não conhece são guardados e voltam quando o app retorna a uma versão mais nova.

### Atualização: "Este Mac" volta funcionando depois de reiniciar na versão nova
#### Corrigido
- Depois de atualizar com a janela "Este Mac" aberta, o app reabria com "túnel instável: a porta já está em uso" e as conversas deste Mac não respondiam: o backend da versão anterior continuava rodando. Agora ele é encerrado antes da troca, e o app reaberto encerra sozinho um que tenha sobrado.

### Atualizar agora, num clique
#### Novo
- **Botão "Atualizar agora"** em Configurações › Sobre e atualização e no menu do app: procura a versão mais nova, baixa e reinicia nela, sem esperar a verificação de hora em hora. Com uma resposta em andamento, ele pergunta antes de interromper, como o "Reiniciar e atualizar".
#### Melhorado
- Sobre e atualização mostra de que commit veio o app aberto, ao lado da versão.
- Num app empacotado neste Mac (fora de uma release), a tela diz "Build local do commit …" em vez de "Você está na versão mais recente": a versão dele não muda a cada mudança no código, e nenhuma versão publicada é mais nova.
- "Notas de lançamento" abre a página da versão instalada; num build local, abre o que vem na próxima versão.

### Baixar o meu-bot: um instalador de verdade
#### Melhorado
- O botão de download do site entrega um instalador: abre uma janela com o meu-bot e a pasta Aplicativos, e é só arrastar. Antes vinha um .zip e o app ficava solto em Downloads. Vale para o site e para o site de staging, cada um com o seu app.
- No site, o passo "Abrir Mesmo Assim" (Privacidade e Segurança) vem grifado e com um ⚠️ animado, para ninguém passar batido.

### Conversa: login do Claude vencido não trava mais o turno
#### Corrigido
- Quando o login de uma das contas do Claude vence, ela sai da fila e a conversa continua na próxima conta, em vez de parar com erro.

### Navegador
#### Melhorado
- A aba Navegador abre com fundo branco, como uma aba nova do Chrome, em vez de escura.

### Admin: "este Mac" no seletor
#### Novo
- O meu-bot-admin-gestao mostra "este Mac" no seletor, como o meu-bot, e abre como pessoa do suporte (por SSH local).
- O card "Uso do app" mostra o histórico de aberturas do app: produção ou staging, versão e Mac.
- Depois de desligar o suporte deste Mac, aparece "Religar o suporte deste Mac", e religar mantém o plano.
#### Melhorado
- Este Mac usa o plano da conta meu-bot, mostra o backend dos apps na saúde e não oferece mais Instalar/Reiniciar backend nem ações de VM, que não se aplicam a ele.
- O seletor do admin não mostra mais o falso "sem backend".
- Numa instalação nova, o controle externo (MCP) já vem ligado.

### Console da conta (agentesgrok.com)
#### Novo
- O super admin vê as janelas de suporte de todas as pessoas pelo site.
- Na tabela de devices do admin, cada Mac mostra quantos devices a conta já usa e o limite do plano, com o aviso "no limite" quando o próximo Mac novo entraria como pendente.

---

## 9 de novembro de 2026 · v0.79.3

### Atualização: pronto para o app assinado pela Apple
- O atualizador passa a aceitar uma versão nova assinada com o Developer ID da Apple, uma única vez, na troca da assinatura local pela da Apple. Isso prepara o app notarizado, que vai abrir direto em qualquer Mac sem passar por Privacidade e Segurança. O caminho inverso continua recusado.

### Controle externo: o Navegador abre sozinho

#### Melhorado

- **O "🤖 agente pode usar" não depende mais de a aba Navegador estar aberta.** Quando o Claude Code ou o Cursor pedem o
  Navegador de uma máquina cuja janela está aberta mas a aba não, o app abre a aba em segundo plano, espera o serviço
  subir e atende; antes dava "nenhuma aba Navegador aberta". Sem janela da máquina, ou com o 🤖 desligado nela, o erro
  diz exatamente isso.

### Link direto para uma seção das Configurações

#### Novo

- **`meu-bot://app/v1/settings?id=sobre` abre as Configurações naquela seção**, no mesmo formato do atalho do Grok Bot
  (`grokbot://app/v1/settings?id=update-status`, que também funciona aqui e cai em "Sobre e atualização"). Serve para
  o admin mandar o link certo ("abra `meu-bot://app/v1/settings?id=mcp`") e para páginas do site e da conta levarem a
  pessoa direto ao lugar. Ids: `seguranca`, `espaco`, `sobre`, `texto`, `mcp`, `suporte`, `conta`, mais os apelidos em
  inglês e os do Grok Bot. Abre na janela em uso; sem janela, reabre a última máquina; id desconhecido só abre as
  Configurações. O staging tem o esquema próprio (`meu-bot-staging://`), como no login.

### Admin: a pressão da box não fica vermelha para sempre

#### Corrigido

- **Uma morte por memória de dias atrás não mantém a box "estrangulada".** Na aba Usuários, a coluna Pressão só pinta a
  box de estrangulada ou apertada por morte por memória ou teto batido quando isso aconteceu agora há pouco (desde a
  leitura anterior, por 10 minutos); o acumulado desde que a box subiu aparece no título da célula, como histórico.
  Antes, um único processo morto pelo Linux 13 dias antes deixava a box "estrangulada" mesmo depois de subir a RAM máx e
  com a espera por memória em zero.

### Claude Code Global: no limite, troca de conta na hora

#### Corrigido

- **O agente não fica mais "trabalhando" para sempre quando o Claude Code Global esgota.** Com todas as contas do
  rodízio do admin no limite, o intermediário respondia um 429 sem os cabeçalhos de limite, e o Claude Code ficava
  tentando de novo por minutos, sem avisar ninguém; o Daniel no WhatsApp mostrava "waiting for response" sem fim.
  Agora a resposta é igual à de um limite de verdade (status rejeitado e a hora em que a primeira conta volta), e a
  mensagem diz a hora. O porteiro do `claude` (WhatsApp pelo OpenClaw, Terminal) troca para a próxima conta no mesmo
  turno, relançando a pergunta sem a pessoa ver o erro; sem outra conta livre, a resposta diz "no limite até HH:MM"
  na hora, e não depois de minutos. O backend do app já fazia a troca no mesmo turno e passa a receber o sinal certo.

### Controle externo (MCP)

#### Novo

- **O Claude Code ou o Cursor usando o app por você.** Configurações › Controle externo (MCP): ligue, copie o texto
  pronto e cole no seu cliente (no Claude Code é um comando no terminal; no Cursor, um trecho do mcp.json). A partir
  daí ele abre janelas e páginas, lê os terminais e as abas do Navegador, clica, tira print e troca o tema, tudo
  aparecendo na tela com o selo de quem fez. Rodar comandos no terminal e código nas páginas fica atrás de um
  segundo interruptor, desligado até você ligar. Só aceita conexões deste próprio Mac e só com a chave, que fica
  guardada ao desligar; "Gerar outra" é o que invalida a anterior. A porta é própria de cada app (meu-bot 7830,
  staging 7831…) e pode ser trocada; nada precisa de "Salvar".
- **Ferramentas novas também pelo `app-mcp.mjs`:** `app`, `janela_abrir`, `pagina_abrir`, `tema` e `print_janela`
  entraram como rotas do `term.sock`, então quem usa o caminho antigo (stdio) ganha as mesmas.
- **`terminal_fechar` e uma `nota` honesta.** O cliente consegue encerrar o terminal que abriu (antes a aba ficava lá),
  e a `nota` responde `visivel: false` quando o modo de depuração está desligado: quem anunciou sabe que ninguém viu.

### O agente sabe do backup

#### Melhorado

- **"Você consegue ver se o meu backup entrou?"** Perguntado pelo WhatsApp, o agente da conta dizia que não achava
  backup nenhum e sugeria o guia de mudança de máquina do OpenClaw, porque a máquina não guardava registro do que o
  meu-bot sobe ao Drive. Agora cada conjunto que sobe deixa na conta o quê, quando e onde, e o contexto dos agentes
  diz que backup e restauro são pelo meu-bot (Conta Google › Restaurar uma cópia).

### Tutorial 13: o passo diz o que falta

#### Melhorado

- **"Ver o seu link" diz se a máquina tem o Link Público Global.** Numa máquina em que o admin ainda não instalou o
  global (nginx e o túnel da Cloudflare), o passo dizia só "seu link ainda não está ligado" e "Conferir de novo" não
  achava nada, sem explicar. Agora ele diz que é o admin quem instala (Preparar máquina › Link Público Global) e,
  quando o global existe mas o seu link está desligado, que é só ligar na linha da sua conta.
### Tutorial 11: o código do GitHub se cola sozinho

#### Melhorado

- **Conectar o GitHub sem digitar nem clicar.** O `gh` imprime um código de uso único e a página do GitHub abre no
  Navegador do app; agora, quando ela carrega (depois do login, se precisar), o app passa pelo "Continue" da conta,
  cola o código, envia e autoriza o GitHub CLI, só para o código deste login. O código continua à mostra com o
  "Copiar", para o caso de a página mudar.
- **A aba que o tutorial abre tem o selo "🎓 Tutorial 11"** na tira do Navegador, como as abas que uma conversa está
  usando têm o selo dela; antes aparecia como "da pessoa".
- **O 🤖 do Navegador vem ligado.** O agente podia usar o Navegador só depois de você ligar o 🤖 em cada máquina; agora
  é o padrão, como o 📱 do WhatsApp. Desligar continua lembrado por máquina.
### Voz das respostas numa box apertada

#### Corrigido

- **"A voz alex não passou no teste ()"** numa box com teto de RAM de 2 GB: o Kokoro (vozes dora e alex) precisa de
  ~550 MB de pico, e sem folga a síntese travava por minutos e o teste do OpenClaw caía sem dizer nada. Agora, antes
  de baixar a voz, o instalador confere a folga no teto da conta e diz quanto falta e o que pedir ao admin; e o teste
  mudo explica que a conta pode estar no teto. O admin cria as contas novas com 3 GB.

### Tutorial 11: o Cloudflare acha o Node

#### Corrigido

- **"Esta máquina não tem o Node (npx) para o Cloudflare" numa máquina com OpenClaw para todos.** O wrangler exige
  Node 22 ou mais novo; o do sistema (Debian) é o 20 e vem sem npx, mas o Node 24 do OpenClaw em /opt serve: o tutorial
  passa a procurá-lo e a usá-lo só nesse comando. Quando não há nenhum, a frase diz o que pedir ao admin.

### O app do admin tem nome próprio

#### Melhorado

- **O meu-bot-admin agora se chama meu-bot-admin-gestao.** É o app de gestão: suporte, licenças e plano, espelho das
  máquinas, auditoria e produtos. Na primeira abertura ele traz sozinho as pessoas, configurações e produtos do
  meu-bot-admin antigo, que fica no lugar como cópia de segurança. Quem tinha o meu-bot-admin instalado instala o
  novo uma vez; dali em diante ele se atualiza sozinho.

### Restaurar a cópia do Drive sem sair do app

#### Novo

- **Restaurar a cópia do Drive pela aba Conta Google.** Em "Backup no Drive" › "Restaurar uma cópia…", escolha
  a máquina de origem (pode ser outra, que já morreu) e o que volta: CRM, financeiro, conversas e skills do
  agente, trabalho, credenciais. A cópia entra por cima do que há; cada arquivo substituído fica guardado numa
  pasta de segurança na máquina, e o que só existe nela continua. As conversas antigas do agente aparecem ao
  lado das de hoje. O WhatsApp só é trocado se você marcar "substituir", e o Hermes de uma máquina antiga não
  entra numa máquina OpenClaw (nem o contrário).

### A atualização pergunta antes de interromper, e sabe se recuperar

#### Novo

- **"Parar e atualizar".** Quando a versão nova fica pronta com o bot no meio de uma resposta, o app
  espera. Esgotada a espera, ele mostra a escolha em vez de reiniciar por cima da conversa: parar agora,
  ou deixar a resposta terminar.
- **Mover para Aplicativos.** Abrindo o app de dentro da imagem do instalador, ou de uma pasta sem
  escrita, agora há um botão que copia o app para a pasta Aplicativos e reabre de lá. Antes a tela só
  mandava arrastar.
- **Ações de atualização no menu do aplicativo:** "Verificar atualizações" e, com uma versão pronta,
  "Reiniciar para atualizar".
- **Registro legível do que aconteceu com a atualização.** Cada desfecho — verificou, preparou, trocou,
  voltou atrás, não pegou — entra no modo de depuração com o motivo, em vez de só no log corrido.

#### Melhorado

- O aviso de reiniciar acompanha uma versão mais nova que fique pronta no meio. Antes ele recusava e
  pedia para conferir e clicar de novo.

#### Corrigido

- **WhatsApp no OpenClaw numa conta criada pelo admin não respondia.** A conta usa o Claude Code Global (sem login
  próprio) e o pareamento não gravava o modelo nem punha o porteiro do Claude no gateway: a primeira mensagem dava erro
  de "openai" ou "Not logged in". Agora o pareamento cuida dos dois.
- **A janela da máquina abria errada na 0.78.4:** sem a lateral certa (no admin, a de gestão virava a cara do app
  comum) e sem responder. Um canal novo do "localizar na página" não estava na lista permitida e derrubava a janela
  na abertura. Quem instalou a 0.78.4 recebe esta versão sozinho.
- **O app podia parar de atualizar para sempre dizendo que estava em dia.** Uma versão publicada com o
  arquivo faltando, sem assinatura, ou sem o arquivo desta arquitetura, aparecia como "você está na
  versão mais recente". Agora o app diz o que houve e continua tentando.
- **Disco cheio.** Antes virava um erro genérico e o que já tinha sido baixado ficava ocupando o espaço
  que faltava. Agora o app apaga o que baixou, diz quanto resta livre e para de insistir.
- **Duas contas do Mac usando o app ao mesmo tempo** podiam atrapalhar uma à outra na hora de atualizar,
  a ponto de uma apagar a versão de reserva da outra. Agora elas se revezam.
- **Troca interrompida.** Se o app fosse fechado no meio da atualização, uma das cópias podia sumir e a
  versão de reserva era apagada trinta segundos depois. Agora a cópia é reposta em qualquer abertura, e
  a reserva só sai quando o app está no lugar dela.
- **O conteúdo da versão preparada é reconferido** antes de ser reaproveitado numa abertura seguinte.
- Quando o GitHub limita as consultas, o app diz isso e a que horas libera, em vez de dar um erro
  genérico.

### A casca do app: localizar, atalhos, corretor e aceleração

#### Novo

- **Localizar na página, com ⌘F.** Uma faixa de busca com "3 de 12", ↑ e ↓, e Esc para fechar. Ela segue
  o foco: com o terminal na frente, busca dentro do terminal; com o Navegador, dentro da página aberta;
  no resto, no conteúdo da janela. Com texto selecionado, ele já entra no campo.
- **Folha de atalhos, com ⌘/.** Todos os atalhos do app numa tela só, por assunto. Também em Ajuda ›
  Atalhos de teclado.
- **Corretor ortográfico enquanto você digita.** O erro fica sublinhado e o botão direito mostra as
  sugestões e "Adicionar ao dicionário". O idioma é o do seu Mac. Campos de endereço, código e chave
  continuam de fora. Dá para desligar em Configurações › Texto e desempenho.
- **Preferência de aceleração por hardware.** Desligue se a janela piscar, rasgar ou ficar preta neste
  Mac. Vale depois de fechar e abrir o app.
- O menu Editar agora é completo: desfazer, refazer, recortar, copiar, colar, selecionar tudo,
  Localizar e os comandos de fala do macOS.

#### Corrigido

- **A preferência "atualizar sozinho quando o Mac estiver ocioso" não ficava desligada.** O interruptor
  salvava, mas o app continuava lendo "ligado" e a tela remarcava a caixa no primeiro repinte.

---

## 4 de novembro de 2026

### v0.78.4 · O app de mesa, o WhatsApp e as máquinas

Primeira entrada do changelog. Reúne tudo o que o app faz hoje, depois de 455 mudanças.

#### Novo

**Conversa e janela**

- Uma janela por máquina, como o Cursor com SSH: o app abre num seletor (`local`, `colima`, `agente-box`,
  `grokbot-1`) e cada janela mostra só as conversas daquela máquina.
- Abas de conversa que ficam vivas em segundo plano, com ponto azul quando chega resposta, renomear com
  dois cliques e reordenar arrastando. A ordem e os nomes sobrevivem a fechar o app.
- Paleta de comandos com ⌘K, que acha conversas, ações e configurações.
- Entrada rápida: ⌘⇧Espaço de qualquer app abre uma janelinha e o Enter manda para a conversa ativa.
- Lista lateral com ⌘B, agrupada por data, com busca que ignora acento e arquivar.
- Exportar uma conversa em Markdown ou JSON, e ramificar a partir de qualquer mensagem.
- Resumo contínuo: passando do orçamento de contexto, o meio da conversa vira um resumo gerado em
  segundo plano, e uma memória local de perfil e notas entra em toda mensagem.
- Modo de depuração com uma faixa no topo mostrando build, batimento do processo principal, estado do
  túnel e o que chega de fora.

**WhatsApp**

- O agente atende no WhatsApp por três gateways intercambiáveis: Hermes, OpenClaw e PicoClaw. A pessoa
  escolhe em "Escolha o agente" e pode trocar depois; a tela explica o que cada um não faz.
- Pareamento por QR dentro do app, sem abrir terminal.
- Pausar o agente por contato, por 2 h, 24 h ou até retomar. O que chegou durante a pausa aparece na
  conversa numa bolha tracejada.
- Um dono por agente: quem manda nele, quem ele responde e quem ele ignora, com a regra num lugar só.
- Grupos, marcas nas conversas, renomear contato e "digitando…" enquanto o agente pensa.
- Guarda anti-laço, para o agente não ficar respondendo outro robô sem parar.
- Voz: o agente responde em áudio, com escolha de voz.

**As máquinas**

- O seletor sonda todas as máquinas em paralelo, mostra o estado de cada uma e instala o backend onde
  falta, com um clique.
- Aba Terminal com PTY remoto, várias abas por máquina.
- Aba Navegador com webviews, abas por conversa, espaços, favoritos e uma API para o agente navegar.
- Túnel SSH com ControlMaster, que revalida ao acordar o Mac.
- Botão ⇅ no seletor que preenche o `~/.ssh/config` a partir do arquivo de hosts do projeto.
- Tailscale SSH sem pedir aprovação, detectado pelo seletor e desligável pela API do tailnet.
- Vigia do `tailscaled`, para a máquina não sumir da rede.

**Contas, CRM e dinheiro**

- Conta Google por máquina, com Gmail, Agenda, Planilhas, Contatos e backup no Drive.
- CRM próprio dentro do Gmail, por extensão, aberto pela licença da máquina.
- Financeiro da máquina, com Curva ABC e importação de planilha.
- Licença da máquina com portões por módulo pago.
- Registro de auditoria de quem fez o quê em cada máquina.

**Administração (meu-bot-admin)**

- Aba Usuários que cria contas de login na máquina já com tetos de memória e CPU, para um cliente não
  derrubar os vizinhos.
- Código de suporte, que deixa o admin ver o que a pessoa escolheu mostrar.
- Log ao vivo de criar e preparar um usuário.

**Tutoriais**

- Trilha de tutoriais guiados ao vivo, numerados na ordem, com cartões, "pular" e arquivados.

#### Melhorado

- Streaming real: o texto chega palavra a palavra, e o Claude Code retoma a sessão em vez de reler tudo.
- Corrente de fallback de modelo configurada no backend, com aviso na conversa quando troca.
- Status line no rodapé com modelo, contexto, conta e os limites de 5 h e 7 dias do Claude, avisando ao
  passar de 80, 90 e 95%.
- Quando a máquina não tem a status line, o seletor avisa e oferece instalar, sem travar a abertura.
- O app detecta o que cada máquina sabe fazer por uma tabela de capacidades, nunca pelo nome do
  framework, então um gateway novo entra sem espalhar condição pelo código.
- Fuses do Electron travados no app gerado: sem executar como Node, sem inspeção por linha de comando e
  com integridade do pacote ligada.
- Canal staging ao lado do estável, como o VS Code Insiders, com ícone de faixa laranja, dados e porta
  próprios.
- Atualização automática no app instalado: baixa em segundo plano com retomada e progresso, guarda a
  versão preparada entre aberturas, só instala a versão que o botão mostrou, troca sozinha com o Mac
  ocioso ou ao fechar, e volta para a versão anterior se a nova não abrir.
- Cada zip de release sai com assinatura Ed25519, e o app só instala o que a chave da release assinou,
  sem nunca reassinar.

#### Corrigido

- O estado do WhatsApp aparece rápido ao abrir, sem "desconectado" falso.
- Gerar o QR com a sessão deslogada começa do zero em vez de insistir numa sessão morta.
- Apagar um usuário funciona mesmo com a conta sempre ligada.
- O backend e os plugins da máquina só sobem de versão, nunca rebaixam, mesmo com o estável e o staging
  falando com a mesma máquina.

---

## Antes disto

As releases v0.1.0 (22 de outubro de 2026) a v0.4.0-staging.3 (28 de outubro de 2026) saíram sem
changelog. O histórico está nos commits e nas notas de release do GitHub.
