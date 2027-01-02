# Recursos do app

> Parte do diário técnico do meu-bot. Índice: [../GUIA.md](../GUIA.md).

## A regra (12 dez 2026)

Um **recurso** é uma função do app que nem todo mundo precisa. O primeiro é o ⬇ que baixa o vídeo da página no
Navegador: [meu-bot-recurso-baixar-midia](https://github.com/diegofornalha/meu-bot-recurso-baixar-midia).
Ele mora no **repositório dele**, entra no app no **empacotamento** e vem **desligado**: quem quer liga em
Configurações › Recursos. O core fica com o encaixe e com o que serve a todos.

- **Não há plugin solto.** Os fuses (`scripts/fuses.mjs`) só deixam o app carregar código de dentro do asar, com a
  integridade conferida. Um recurso não é instalado com o app aberto: o que cada app leva é decidido ao empacotar.
- **O nome é "recurso" de propósito.** "Extensão" já quer dizer três coisas aqui: a do Chrome no Navegador, as
  embutidas (`extensao-crm`) e a página própria de um derivado (`ext:invoke`). Módulo é outra coisa também
  ([modulos.md](modulos.md)): o de repositório é script que roda na máquina (`modulos.json`), fora do app.
- **É o mesmo desenho da página própria de um derivado** ([derivados.md](derivados.md#página-própria-extensão)):
  pasta `codigo/`, compilada pelo core com o `tsc` dele, e uma API estreita entregue por argumento.

## Recurso que é um adicional (29 dez 2026)

Os adicionais da página Módulos (Fila de mensagens, Anexos na conversa, Status line…) nasceram com o código dentro
deste repositório. A decisão do usuário em 29 dez 2026 é dar a cada um o **repositório dele**, para o app ficar com o
encaixe e com o que serve a todos, sem a pessoa perder função nenhuma. E o padrão é o do Tema pelo chat (palavras
dele, no mesmo dia: "todos os outros devem seguir esse padrão"): o cartão do adicional **instala** um módulo do
repositório dele, e o módulo passa a aparecer em Meus módulos, onde se atualiza e se remove.

Por isso o repositório de um adicional leva **duas partes**:

- **O módulo** (`modulos.json` e a pasta dele, [modulos.md](modulos.md)): o que a pessoa instala em cada máquina. É
  ele estar ligado numa máquina que liga o adicional nas janelas dela.
- **O recurso** (`recurso.json` e `codigo/`): o código da janela. É o único jeito de código de janela morar fora do
  `meu-bot` (o módulo de repositório roda na máquina do agente e não alcança a janela; plugin solto, os fuses não
  deixam). Entra no empacotamento, do commit aprovado, como todo recurso.

O recurso que é um adicional diz isso no `recurso.json` (campo `adicional`, contrato 2) e muda em quatro pontos:

- **O cartão dele fica no bloco "Adicionais" da página Módulos**, não em Configurações › Recursos (onde ele nem
  aparece), com os estados do cartão do Tema: sem o direito, a oferta (Assinar e a espera do pagamento); com o direito
  e sem o módulo na máquina, "Desligado" e **Instalar**, que abre a prévia de Meus módulos com o repositório dele;
  instalado e ligado, o selo do módulo, **Desligar** e "Abrir o módulo"; desligado, **Ligar**.
- **A regra dos botões é uma só, para todo cartão de "Adicionais"** (decisão do dono em 31 dez 2026, depois de tentar
  desligar e achar um jeito em cada cartão): o módulo **ligado** nesta máquina tem **Desligar**; **desligado** tem
  **Ligar**; **fora da máquina** também é
  **desligado**, e tem **Instalar** (decisão do dono em 1 jan 2027: "ou fica ligada ou fica desligada"). "Desligar", "Ligar" e "Instalar" querem dizer sempre o módulo, e
  o Desligar é o mesmo da ficha: pede "Confirmar desligar?" no próprio botão, mostra "Desligando na máquina…" e vale
  só para a máquina da janela. O botão é um só (`DESLIGAR_MODULO`, `src/renderer/lib/cartao-adicional.ts`), os estados
  e a oferta são escritos uma vez só (`estadoDoModulo` e `ofertaDoCartao`, `src/renderer/modulos/cartao-do-modulo.ts`:
  cartão novo entra com as frases e o botão próprio dele, e não refaz os estados), e o que
  um recurso liga e desliga por conta própria leva outro nome: no Acesso pela web, "Permitir acesso pela web" e
  "Bloquear acesso pela web". Quem cobra é `scripts/tests/cartao-regra-unica.test.mjs`, que percorre todas as vistas
  em todos os estados e recusa a vista nova que não entrar na tabela dele. Exceções, escritas no teste: o
  módulo que esta janela só sabe que existe, sem a ficha (importado de outro computador, `ligado-sem-ficha`), mostra
  o selo sem botão do módulo, porque daqui não dá para agir nele; e os dois estados sem
  módulo, abaixo. O Controle externo (MCP) entrou na regra em jan 2027: o cartão instala o módulo
  dele, "Desligar" é o módulo, e ligar o controle continua em Configurações ("Escolher o que ele vê" leva até lá); só
  no app que não pede o módulo (o de administração, ou sem a página Módulos) ele segue "Liberado", sem interruptor. O Mais contas do Claude
  entrou junto, e vale por máquina: desligado, as contas a mais dali ficam pausadas, esteja
  ele à venda ou não; só na máquina do root, cujas contas atendem os outros usuários, ele segue "Liberado". **Os itens de "Meus módulos" seguem a mesma
  regra** (pedido do dono em 1 jan 2027: "o que tem botão de ligado precisa ter botão de desligado"): embaixo do
  cartão do módulo importado vêm Desligar ou Ligar, e depois Atualizar e Remover (`acoesDoItem`). O Ligar dali
  liga direto só quando a ficha deixaria (`ligaDireto`); faltando uma credencial, ele abre a ficha, que diz o que falta.
  O módulo que vem com um **produto** (o Claude Code do Compartilhado, os do Vídeos) passa pelo mesmo item
  (`itemDoModulo`, `src/renderer/modulos/modulos-page.ts`), só com o interruptor: quem o traz e atualiza é o produto.
- **Instalar usa o git deste computador**: a prévia de Meus módulos baixa o repositório do GitHub com o git de quem
  está no app (`src/main/modulos/modulos-repos.ts`) e leva o módulo à máquina. Sem o git (no Windows, o Git for
  Windows; no Mac, as ferramentas de linha de comando) ou sem rede até o GitHub, a prévia diz o que faltou, e o
  adicional não se instala a partir daquele computador. Quem usava o adicional sem instalar nada passa a depender
  disso, e a frase do changelog diz.
- **Roda só com as duas coisas**: o direito (o add-on na conta, o super admin ou o teste grátis) e o módulo ligado
  **naquela máquina**. A janela de uma máquina sem o módulo não monta o código. Na regra que diz `pro`, o Pro em vigor
  na conta também dá o direito; na que diz `maquina`, a licença da máquina da janela também (o add-on aplicado nela ou,
  com `pro`, o Pro dela), e só na janela daquela máquina.
- **Quem libera fica no core**, na tabela `ADICIONAIS_DO_APP` (`src/shared/adicionais.ts`): o add-on, o recurso que
  traz o código, o módulo e o repositório que o cartão instala, a página no Marketplace, se o teste grátis inclui, se
  o Pro inclui (`pro`) e se a licença da máquina da janela também libera (`maquina`). O
  repositório do adicional não decide a própria licença: o manifesto só cita o add-on, e `parseManifesto` recusa o
  add-on que a tabela não tem e o recurso que não é o dela (outro recurso não se passa pela Fila). Importar o módulo
  sem ter o adicional não libera nada: o módulo liga, e o cartão segue sendo a oferta. O preço mora no catálogo da
  conta, como antes.
- **O empacotamento confere o módulo** (`conferirModuloDoAdicional`, `scripts/recursos.mjs`): o repositório tem de
  trazer o `modulos.json`, lido pelo leitor do app, com um módulo só, de `produto` igual ao add-on e com o id da
  tabela, e os dois scripts na pasta dele. O cartão procura esse id na máquina: com outro, ele diria "Desligado"
  para sempre. O código do módulo não entra no app; só é conferido.

O primeiro é a **Fila de mensagens**: [meu-bot-fila](https://github.com/meu-bot-modulos/meu-bot-fila), na organização
`meu-bot-modulos`, com o nome do add-on. O segundo são os **Anexos na conversa**:
[meu-bot-anexos](https://github.com/meu-bot-modulos/meu-bot-anexos), que pediu o contrato 3 (os arquivos das
mensagens). O terceiro é a **Status line**: [meu-bot-statusline](https://github.com/meu-bot-modulos/meu-bot-statusline),
o primeiro sem código de janela para levar (seção "Adicional sem código de janela") e o que trouxe os campos `pro` e
`maquina`. O quarto é o **Esforço do Claude**: [meu-bot-esforco](https://github.com/meu-bot-modulos/meu-bot-esforco),
também sem código de janela, e o primeiro em que o core pergunta pelo adicional a cada turno (`adicionalNoTurno`). Os
outros seguem a mesma receita, um por PR:

1. Repositório novo do molde da Fila: `modulos.json` e a pasta do módulo (um só, `produto` igual ao add-on),
   `recurso.json` com `adicional` e a `api` que o código usa (`2`, ou `3` se ele mexe nos arquivos das mensagens),
   `codigo/`, `contrato/` e `tests/`. Público, em `meu-bot-modulos`, com o nome do add-on.
2. Uma linha em `ADICIONAIS_DO_APP`, com a regra que o adicional já tinha (o teste inclui? o Pro inclui? a licença
   da máquina também libera?) e o módulo e o repositório dele. Ninguém perde o direito que tinha na mudança.
3. O código e os testes dele saem daqui e vão para lá. O que ele precisa do app e a API ainda não dá entra no
   contrato, **para todos**: nada de atalho só para um recurso. A chave de liga-e-desliga dele em `settings.json`
   sai: quem liga é o módulo, por máquina. Contrato que muda (uma função nova, ou só um comentário) pede a cópia nova
   em `contrato/` de **cada repositório já publicado**: o CI de cada um compara a cópia dele com os dois arquivos
   daqui e fica vermelho na rodada seguinte ao merge.
4. O hash do commit em `recursos.json`, com o mesmo repositório da tabela, e a prova na tela: o cartão em "Falta
   instalar", a prévia, o módulo em Meus módulos, a função na máquina que tem o módulo e a falta dela na que não tem.
5. No changelog, a frase para quem já usava: instalar uma vez em cada máquina onde quer o adicional, e que instalar
   pede o git e o acesso ao GitHub no computador de quem instala.

O que **não** vai para o repositório: o que é de todos (a conversa, o envio, a página Módulos, o portão das
licenças). O adicional que é uma regra sobre algo que divide o lugar com o que é de todos leva para lá o módulo e o
cartão, e a função fica aqui (a seção seguinte). O custo fica escrito: mudar o código de um adicional passa a ser um
commit no repositório dele mais um PR aqui trocando o hash.

## Adicional sem código de janela (a Status line, 30 dez 2026)

A linha de uso embaixo da conversa é desenhada por `paintContext` (`src/renderer/renderer.ts`), no mesmo lugar do Zoom
da janela e ao lado do contador e da lista dos MCPs, que são de todos; a coleta na máquina (`statusline.sh`, o cache
de limites, `/v1/meu-bot/status`) também é de todos, porque as Contas Claude e os avisos de limite dependem dela. Tirar
o desenho da linha daqui obrigaria a dar a um recurso o lugar de coisas que não são dele. Então o repositório da
Status line leva só o que é dela:

- **O módulo**, que a pessoa instala em cada máquina. Ele só marca que a linha está ligada ali: não instala nem
  remove o `statusline.sh` do Claude Code (isso continua no passo "Instalar" do tutorial e no seletor).
- **O cartão**, pelo `recurso.json` com o campo `adicional` (o rótulo, o ícone, a área e as quatro frases).
- **`codigo/` sem função**: o `ativar` e o `montar` existem, porque o empacotamento e o carregador são os de todo
  recurso, e devolvem um `encerrar` e um `desmontar` que não fazem nada.

O core pergunta se o adicional vale e faz o resto:

- **Na janela**, `adicionalLigado(addon)` (`src/renderer/recursos/adicionais.ts`): é o `ligado` que o processo
  principal manda na lista dos recursos, ou seja, o direito e o módulo ligado na máquina daquela janela. A linha
  (`comStatusline`), o passo "Ter a Status line" do tutorial e a entrada "MCPs do agente" da busca leem daí.
- **No processo principal**, `assertAdicional(addon, máquina, semDireito, semMódulo)` (`src/main/licenca/adicional.ts`):
  o portão do que o core grava na máquina por um adicional (na Status line, instalar pelo tutorial e escolher o que
  aparece). As duas frases são de quem chama. A pergunta sem frase é `adicionalValeNaMaquina(regra, máquina)`, a mesma
  que o carregador faz para a lista de cada janela.
- **Os dois lados respondem pelo mesmo pacote.** O carregador diz ao portão que recursos o app leva
  (`aoPerguntarPeloRecurso`, em `iniciarRecursos`): no app sem o recurso do adicional (em dev, sem compilar os
  recursos) a janela não tem o cartão nem a linha, e o portão recusa com "este app não tem esse adicional".
- **No cartão**, o core pode oferecer uma ação a mais quando o adicional vale naquela máquina (`comConfigurar`,
  `src/renderer/recursos/adicional-core.ts`): na Status line, "Escolher o que aparece", que abre o guia dela.

A regra dela trouxe os dois campos que faltavam na tabela. **`pro`**: o Pro em vigor na conta inclui o adicional
(o cartão diz "Incluída no seu plano Pro", e a oferta, "o Pro também a inclui"). **`maquina`**: a licença da máquina
da janela também libera, para quem recebeu o plano do admin, máquina por máquina, e não tem nada na conta. Quem lê a
licença da máquina é o processo principal (`lerLicencaDaJanela`): só na máquina por SSH (em Este Mac a licença é a da
conta), só quando a conta não dá o direito, com validade de 5 minutos e de novo quando a licença muda
(`license:changed`, "Já assinei: conferir" e a releitura da janela). O direito pela licença de uma máquina vale só
na janela dela (`direitoNaMaquina`); o da conta vale em todas. No app de um produto, o que vale no lugar do Pro é o
produto em dia na máquina, como em todo portão do Pro.

**A licença da máquina também vence pela data, sem evento nenhum.** Por isso o que fica guardado de cada leitura é a
licença, e não um "tem o direito": o direito sai dela na hora de cada pergunta, com o relógio de agora
(`criarDireitosPelaMaquina`, em `adicional-core.ts`). O portão e a lista de cada janela deixam de valer no instante do
vencimento; e, enquanto a licença de alguma máquina dá o direito, o app confere de minuto em minuto
(`conferirDireitosDasMaquinas`) para o carregador avisar as janelas, que tiram a linha sem ninguém reler a máquina. A
licença que venceu só volta a valer lida de novo. A máquina que não respondeu não tira o direito: fica a última
licença que ela disse, até vencer.

### O segundo assim: o Esforço do Claude, e a pergunta de cada turno

O medidor de esforço (`src/renderer/conversa/esforco-claude.ts`) mora ao lado do seletor de modelo e depende do que é
de todos: o perfil da conversa (só as do Claude têm esforço) e os níveis que o Claude Code da máquina aceita
(`/status`). A escolha mora nas preferências do app, por máquina, e é o processo principal que a manda em cada turno
(`X-Meu-Bot-Claude-Effort`). E quem não tem o adicional responde em Baixo: uma regra que vale para quem nunca instalou
nada não pode morar num repositório de fora. Então o repositório dele também leva só o módulo, o cartão e o
`codigo/` sem função, e o core pergunta em dois lugares:

- **Na janela**, o botão só aparece com `adicionalLigado(ADDON_ESFORCO)` e o estado lido (é o `incluido` dele que diz
  o nível em que a conta começa).
- **No processo principal**, `adicionalNoTurno(addon, máquina, esperaMs)` (`src/main/licenca/adicional.ts`): a
  pergunta de cada mensagem, que devolve o direito e `roda` (o adicional vale naquela máquina: o recurso no pacote, o
  direito e o módulo ligado nela). Ela não segura o turno: a conta e o módulo anotado respondem sem rede, e sem o
  módulo ligado na máquina a resposta já é "não roda", sem esperar licença nenhuma. A licença da máquina, só para quem
  não tem o direito pela conta, é a lida há pouco, ou relida por no máximo `esperaMs` (3 s no esforço; passou disso,
  fica o que se sabia, e a leitura termina por trás). Dois turnos juntos esperam a mesma leitura; depois de uma espera
  sem resposta (o teto estourou, ou a leitura falhou), os turnos seguintes não esperam nem leem de novo por 30 s
  (`criarEsperaDoTurno`). A marca é da resposta que faltou, não da pergunta: marcada na pergunta, o segundo turno
  seguia em Baixo enquanto o primeiro ainda lia a licença.

As duas perguntas dão na mesma regra pura, `direitoOndeVale` (`src/shared/esforco-claude.ts`): onde o adicional não
vale, sem o direito ou sem o módulo ligado na máquina, não há botão e o turno vai em Baixo. A escolha guardada fica, e
volta quando o módulo liga. O módulo é o que a máquina disse por último: o app o anota quando a janela dela abre e
quando a página Módulos lista, liga ou remove. O módulo instalado por outro computador só vale depois dessa leitura.

## O que o repositório de um recurso tem

```
recurso.json        id, api, rotulo, descricao, versao
codigo/main.ts      processo principal: exporta `ativar(api)` e devolve `{ encerrar }`
codigo/pagina.ts    janela: exporta `montar(api)` e devolve `{ desmontar }`
codigo/estilo.css   opcional: o estilo do que a página põe na tela
codigo/…            os arquivos que esses dois importam
modulos.json        só no de um adicional: a ficha do módulo que o cartão instala (um só, `produto` igual ao add-on)
<pasta do módulo>/  só no de um adicional: `instalar.sh` e `desinstalar.sh`, rodados na máquina (modulos.md)
```

`recurso.json`: `id` (minúsculas, dígitos e hífen, 2 a 31 caracteres; vira pasta no asar e chave em settings.json),
`api` (a versão do contrato: `1`, `2` ou `3`), `rotulo` (até 60 caracteres, o texto do interruptor ou o nome do cartão),
`descricao` (até 300, a frase embaixo dele) e `versao`. Quem lê e recusa é um só, `parseManifesto`
(`src/main/recursos/recursos-core.ts`), usado pelo empacotamento e pelo app aberto.

O contrato **2** só acrescenta (o recurso que fala 1 segue valendo, sem mudar nada): a `conversa` na janela e, no
manifesto, o campo `adicional`, que pede `"api": 2` ou mais. O **3** acrescenta à `conversa` os arquivos das
mensagens e o aviso (seção "O contrato"); o manifesto é o mesmo:

```json
"adicional": {
  "addon": "meu-bot-fila",
  "icone": "message-square-more",
  "area": "Conversa",
  "genero": "a",
  "falta": "Instale nesta máquina: o módulo já sai ligado, e o que você mandar durante a resposta entra na fila acima da caixa.",
  "ligado": "Nesta máquina, o que você manda enquanto o agente responde entra na fila acima da caixa.",
  "desligado": "Ligue o módulo para escrever a próxima mensagem sem esperar a resposta acabar.",
  "venda": "Sem o adicional, a caixa de escrever espera o agente terminar. Com ele, você escreve as próximas mensagens durante a resposta e elas seguem sozinhas, uma de cada vez."
}
```

`addon` é o add-on que libera (tem de estar em `ADICIONAIS_DO_APP`, para este recurso); `icone`, um nome da lista do
app (`src/renderer/lib/icones.ts`; o que ela não tem vira o ícone padrão); `area`, onde ele age, embaixo do nome no
cartão (até 40 caracteres); `genero`, `"o"` ou `"a"`, a concordância de "Incluído" e "Assinado"; `falta`, `ligado`
e `desligado`, a frase do cartão com o módulo fora da máquina, ligado nela e desligado (até 200 cada); `venda`, o
que muda para quem assina, antes do preço (até 300). O selo, a origem ("Assinada na sua conta."), o preço e os botões
são do core, iguais para todos e iguais aos do cartão do Tema (`vistaDoAdicional`,
`src/renderer/recursos/adicional-core.ts`).

O código segue as regras do derivado (`importProibido`, `scripts/derivado-codigo.mjs`): só `import type` do contrato
(`meu-bot/recurso-main`, `meu-bot/recurso-pagina`), os arquivos da própria `codigo/` e, no processo principal, os
módulos do Node com o prefixo `node:`. Sem npm, sem `electron`, sem `import()` dinâmico, sem link simbólico. Não é
caixa de areia: é o que mantém legível o commit que alguém aprova.

## O contrato

**Processo principal** (`src/shared/ipc/recurso.ts`, só tipos, sem import: o repositório do recurso pode guardar uma
cópia para o `tsc` dele). `ativar(api)` roda uma vez quando o recurso é ligado (ou na abertura do app, se já estava):

| `api.` | Para quê |
|---|---|
| `canal(nome, handler(ctx, payload))` | Responde ao `api.invocar(nome, payload)` da página. `ctx.maquina` é a máquina da janela que chamou; nunca vem do payload |
| `publicar(maquina, payload)` | Manda um evento às janelas daquela máquina (chega em `api.aoEvento` da página) |
| `navegador.aoResponder(tipos, ouvinte)` | Cada resposta `media` ou `xhr` das abas do Navegador: endereço, status, cabeçalhos, página. Só leitura |
| `navegador.aoNavegar(ouvinte)`, `aoFechar(ouvinte)` | A aba foi para outra página; a aba fechou |
| `navegador.aba(maquina, aba)` | Endereço e título de uma aba, ou `null` |
| `navegador.buscar(maquina, url, opc)` | Pedido pela sessão do Navegador daquela máquina: os cookies dela e o Referer dentro da política do Chromium (`refererPara`). Corpo em pedaços, com cancelamento por `AbortSignal` |
| `pastaDownloads`, `pastaDados`, `mostrarArquivo(caminho)`, `log(linha)` | Onde gravar; mostrar no Finder (só o que está nessas duas pastas); linha no log do app |

`canal` e as três inscrições do Navegador só valem durante o `ativar`. Nenhum objeto do Electron sai do core.

**Janela** (`src/renderer/recursos/api.ts`). `montar(api)` roda em cada janela enquanto o recurso está ligado:
`invocar(nome, payload)`, `aoEvento(ouvinte)` e, para a barra do Navegador, `navegador.botao()` (um botão e o menu
suspenso dele, o mesmo `.nav-menu` do 🧩), `abaAtiva()`, `aoMudarAba(ouvinte)` e `nota(texto)`.

Desde o contrato 2, a **conversa** (`api.conversa`): as abas de conversa desta janela e a caixa de escrever. Todo
`conversa` é o id de uma conversa; o recurso guarda o que quiser por id.

| `api.conversa.` | Para quê |
|---|---|
| `ativa()`, `ocupada(conversa)` | A conversa à frente (ou `null`); se ela está aberta com uma resposta em andamento |
| `aoMudar(ouvinte)` | A caixa de escrever foi repintada (outra conversa à frente, resposta que começou ou terminou): é a hora de redesenhar |
| `aoMandarDuranteAResposta(dica, ficar)` | Fica com o que a pessoa manda enquanto a conversa responde: a caixa segue livre, mostra `dica` e entrega cada mensagem a `ficar(conversa, texto)` em vez de mandá-la. Só texto: com anexos, nada sai da caixa. Sem ninguém inscrito, a caixa trava até a resposta acabar |
| `aoTerminarTurno(ouvinte)` | A resposta terminou: `"ok"`, `"cancelado"`, `"recusado"` ou `"erro"`. A conversa ainda está ocupada |
| `aoLiberar(ouvinte)` | A conversa aceita outra mensagem; `fim` é como o turno terminou. Vem sempre depois do `aoTerminarTurno` do mesmo turno: o app espera o aviso do fim antes de soltar a conversa (`src/renderer/lib/envio-core.ts › criarVoltaDoTurno`). `null` = o turno acabou sem aviso (o pedido foi recusado antes de começar) |
| `aoMandarAMao(ouvinte)` | Uma mensagem vai sair pela caixa, pela retomada depois do limite, pelo controle externo ou pelo `enviar` de um recurso |
| `aoFechar(ouvinte)` | A conversa saiu das abas desta janela: o que o recurso guardava dela não serve mais |
| `enviar(conversa, texto)` | Manda como um envio à mão, esteja a conversa à frente ou não; devolve `"ok"`, `"fechada"`, `"ocupada"` ou `"desconhecida"` |
| `porNaCaixa(conversa, texto)` | Põe o texto na caixa da conversa (no rascunho dela, se não está à frente), numa linha nova |
| `focarCaixa()` | Devolve o foco à caixa, depois do clique num botão do recurso |
| `acimaDaCaixa()` | O espaço do recurso acima do campo de escrever, dentro do cartão dele: um elemento vazio, um por recurso |
| `cuidarDosArquivos(quem)` (contrato 3) | Fica com os arquivos das mensagens: guarda, por conversa, os que vão com a próxima. O app traz os arquivos (o clipe ao lado do Novo e o arrastar para a caixa) e os entrega a `quem.chegaram(conversa, arquivos, pastas)`; pergunta `quem.daVez(conversa)` quando a mensagem sai, chama `quem.sairam(conversa)` quando ela saiu e `quem.voltaram(conversa, arquivos)` quando o app a recusou antes de o agente receber. Devolve os limites que o processo principal cobra (`{ porMensagem, bytesPorArquivo }`), para o recurso avisar antes. Sem ninguém inscrito, o clipe não existe e o arquivo solto na caixa vira um aviso que leva à página Módulos |
| `avisar(conversa, texto)` (contrato 3) | Uma linha de aviso na conversa, no tom de atenção: o que a pessoa precisa ler sobre algo que o recurso deixou de fazer. `false` = a conversa não está aberta nesta janela |

Ao desmontar, o core chama o `desmontar` do recurso (que ainda fala com a conversa: a Fila devolve à caixa o que
esperava), solta os ouvintes dele e tira o que ele pôs acima da caixa. Para desenhar, o recurso usa os tokens do app
(`src/renderer/tokens.css`: `--s-*`, `--r-*`, `--fg`, `--muted`, `--line`, `--accent`…) e as classes de botão e de texto
(`btn btn-ghost btn-small`, `hint`), que valem no claro e no escuro; o resto vai no `estilo.css` dele, pensado
primeiro para o iPhone Duo fechado e para 360 px.

O estado fica dentro do `ativar`/`montar`: desligar e ligar chama de novo a mesma função, do mesmo módulo já carregado.

## Como o core encaixa

- **Um canal IPC por direção**, como o `ext:invoke`: `recurso:invoke` (`{ recurso, nome, payload }`) e o evento
  `recurso:evento`. `despacharRecursoInvoke` recusa o recurso que o app não tem, o desligado, o que não carregou e o
  canal que ninguém registrou. Ligar e listar: `recursos:lista`, `recursos:ligar`, e `recursos:mudou` para todas as
  janelas.
- **Quem liga** o recurso comum é `settings.recursosLigados` (lista de ids, padrão vazia). `src/main/recursos/recursos.ts` lê o que veio
  no pacote (`dist/main/recursos-codigo/<id>/`), ativa os ligados e, a cada mudança, ativa ou encerra na hora, sem
  reabrir o app (`decidirRecursos`). Recurso que falha ao carregar fica no log e o app segue; a linha em Configurações
  diz que ele não carregou, e desligar e ligar tenta de novo.
- **O recurso que é um adicional** roda com o direito e o módulo (`recursosQueRodam`). A regra pura é
  `direitoAoAdicional`, `adicionalRodaNoApp` e `adicionalRodaNaMaquina` (`src/main/licenca/adicional-core.ts`), e
  quem lê a conta e as máquinas é `src/main/licenca/adicional.ts`. No processo principal ele é ativado quando há o
  direito e o módulo ligado em pelo menos uma máquina (o processo é um só para todas as janelas). Em cada janela,
  `RecursoInfo.ligado` só é verdadeiro na da máquina que tem o módulo (`recursosInfo(maquina)`), e o `recurso:invoke`
  vindo de outra é recusado como desligado. A lista de Configurações não o liga nem com o id escrito à mão no
  `settings.json`, e `recursos:ligar` o recusa. O core confere de novo (`reaplicarRecursos`) quando a conta muda e
  quando o módulo muda: comprar, instalar, ligar, desligar, remover e o fim do teste grátis valem na hora, em todas
  as janelas. `RecursoInfo.adicional` traz o cartão.
- **Em que máquina o módulo está ligado** fica em `settings.adicionaisHosts` (`{ <módulo>: [máquinas] }`, só os
  módulos da tabela), ao lado do que o app já fazia para o Tema (`temaHosts`). Ele anota em três momentos: a cada
  listagem dos módulos de uma máquina (`modulos:listar` e `modulos:atualizar-fonte`; máquina sem resposta não muda
  nada, e o módulo que este computador não conseguiu mostrar, por não ter a cópia do repositório nem conseguir
  baixá-la, conta pelo que a máquina disse dele: `naoMostrados`, `src/shared/modulos-listagem.ts`), a cada ligar,
  desligar e remover (`anotarModulosDosAdicionais` e `moduloDoAdicionalMudou`), e numa leitura
  só disso quando a janela da máquina abre (`lerModulosNaAbertura`, `src/main/licenca/adicional.ts`): a primeira
  pergunta `adicional:estado` ou `tema:estado` da janela dispara um comando na máquina (o `estadoSh` dos módulos
  da tabela, do Tema e dos módulos do app que se instalam, `MODULOS_DO_APP`, sem a lista inteira), e o que ela diz
  passa pelo mesmo aviso do ligar e do desligar. A leitura vale por 5 minutos, e a máquina que não respondeu é lida
  de novo na pergunta seguinte. É ela que faz o adicional valer para quem abre direto na conversa: sem ela, o módulo
  instalado por outro computador (ou por outro app deste Mac, que guarda as configurações dele) só era percebido
  quando a pessoa passava pela página Módulos. A leitura que cruza com uma importação de módulo deste app na mesma
  máquina não vale (`importacoesDeModulo`): importar no lugar de outro repositório desliga o módulo antigo antes de
  instalar o novo, e o "desligado" do meio da troca desligaria o que depende dele (o Acesso pela web, na última
  máquina). Com uma importação em curso a leitura nem começa; a que começou durante a leitura a descarta, e a máquina
  é lida de novo na pergunta seguinte.
- **Um caminho só para o cartão**: os canais `adicional:estado`, `adicional:assinar` e `adicional:conferir` recebem o
  add-on e recusam o que não está na tabela; a máquina é sempre a da janela que perguntou. Antes cada adicional tinha
  os três canais dele (`fila:estado`…) e uma chave de liga-e-desliga em `settings.json` (`fila`), que saiu. Na
  janela, `src/renderer/recursos/adicionais.ts` guarda o estado de cada um, e `vistaDoAdicional`
  (`src/renderer/recursos/adicional-core.ts`) monta o cartão somando duas leituras: o direito e a lista de módulos
  da própria página. A página Módulos o desenha pelo mesmo `novoAdicional` dos outros, no lugar que o cartão tinha;
  o Instalar, o Ligar e o "Abrir o módulo" são os de Meus módulos (`instalarDe`, `abrirFicha`).
- **A conversa se apresenta aos recursos** em `src/renderer/conversa/ganchos.ts`: o `renderer.ts` e o `envio.ts`
  avisam a cada passo (caixa repintada, fim do turno, conversa liberada, envio à mão, conversa fechada) e os ganchos
  repartem para quem se inscreveu. Ouvinte que lança fica no console e os outros seguem; o recurso que lança ao ficar
  com uma mensagem não a engole (ela continua na caixa). O `<div id="acima-da-caixa">` do `index.html` é o espaço
  genérico acima do campo: cada recurso ganha um bloco dele ali dentro, em ordem do id do recurso
  (`lugarAcimaDaCaixa`), para o desenho não depender de qual módulo a pessoa instalou primeiro: os arquivos que
  esperam (anexos) ficam acima da fila de mensagens (fila), como antes de cada um ter repositório.
- **Os arquivos das mensagens** ficam repartidos assim: o app traz o arquivo (o clipe `#btn-attach`, o seletor do
  sistema pelo canal `anexos:escolher` e o arrastar para a caixa, `src/renderer/conversa/anexos.ts`), leva cada um até
  a máquina do agente e escreve os nomes na bolha; o recurso guarda a lista de cada conversa e a desenha. O que o
  recurso devolve em `daVez` passa por `arquivosConferidos` (`ganchos.ts`: só entrada bem formada, sem repetir o
  caminho, até o limite por mensagem), e o processo principal confere tudo de novo: `assertAnexos(host)`
  (`src/main/conversa/anexos.ts`) só deixa a mensagem com arquivos sair para a máquina em que o adicional roda (o
  direito na conta e o módulo ligado nela, pela tabela), e `arquivoDe` relê cada arquivo no disco. Recurso que lança
  num desses quatro passos fica no console, e a mensagem sai sem arquivo ou não sai: a conversa não quebra. O clipe
  só aparece com alguém inscrito (`pintarClipe`), e a caixa responde ao arrastar sempre com `dropEffect = "copy"`:
  com `"none"` o Chromium não entrega o `drop`, e o aviso de quem não tem o adicional nunca apareceria.
- **O core é dono dos ganchos do Navegador** (`src/main/navegador/nav-ganchos.ts`). O Electron aceita um
  `onResponseStarted` só por sessão: o core registra esse um, filtrado na união dos tipos pedidos, e reparte para os
  inscritos. Sem inscrito, a sessão não escuta nada. Encerrar o recurso solta as inscrições antes de chamar o
  `encerrar` dele.
- **Na janela**, `src/renderer/recursos/recursos.ts` monta e desmonta pela lista (uma mudança de cada vez), liga e tira
  o `estilo.css`, e `src/renderer/navegador/nav-recursos.ts` guarda os botões da barra: a barra nasce quando a pessoa
  abre o Navegador e some quando ele fecha, e os botões voltam para a barra nova. Página que lança fica no console e a
  janela segue.

## O commit aprovado (`recursos.json`)

Na raiz do core, a lista do que pode entrar: `[{ "id", "repo", "commit" }]`, com o endereço do repositório público no
GitHub e o **hash inteiro** do commit (tag e ramo podem mudar de lugar; o hash, não). Trocar a versão de um recurso é
um PR que troca o hash: passa pela revisão, e o build do Windows no CI busca o mesmo commit.

`Produto.recursos` (`src/main/app/variant-core.ts`) diz quais ids cada app leva: o meu-bot e o app de teste
dele (meu-bot-staging) levam o `baixar-midia` e os recursos que são adicionais (`RECURSOS_DE_ADICIONAL`, tirado de
`ADICIONAIS_DO_APP`); os derivados levam só os que são adicionais, porque todo app com conversa sempre teve essas
funções (o Compartilhado tem a Fila); os de administração não têm conversa e não levam nenhum. Um teste cobra que todo
id de produto esteja na lista e que a entrada de um adicional aponte o repositório da linha dele em
`ADICIONAIS_DO_APP`: o código da janela e o módulo que o cartão instala saem do mesmo endereço. O `scripts/package.mjs` chama
`prepararRecursos` (`scripts/recursos.mjs`): busca o commit com `git fetch` (o git confere o conteúdo pelo hash),
guarda a cópia em `build/recursos/<id>-<commit>/` e só a reaproveita enquanto ela é exatamente o commit (nada mexido,
acrescentado nem escondido por `.gitignore`); compila para `dist/main/recursos-codigo/<id>/` e
`dist/renderer/recursos-codigo/<id>/`; e tira tudo de `dist/` ao terminar, para não ir no asar de outro app.

## Escrever e ver um recurso

```sh
npm run build
node scripts/recursos.mjs --pasta ../meu-bot-recurso-x     # compila a pasta local para dist/
npm start                                                   # liga em Configurações › Recursos

node scripts/package.mjs --variant client-staging --recurso ../meu-bot-recurso-x   # no pacote, sem instalar
```

`--recurso <pasta>` leva a pasta local no lugar do commit da lista (ou um recurso que ainda não está nela). Numa release
(`--versao`) é recusado: o que é assinado e distribuído sai só do commit aprovado. O recurso de exemplo dos testes
(`scripts/tests/fixtures/recurso-exemplo/`, um contador de respostas na barra) serve de ponto de partida; o de um
adicional que usa a conversa é o `scripts/tests/fixtures/recurso-adicional/`.

**Em dev, sem compilar os recursos o app abre sem eles**: o `npm run build` apaga `dist/`, e a Fila de mensagens (como
qualquer adicional que virou recurso) só existe depois de `node scripts/recursos.mjs` (todos os da lista, do commit
aprovado) ou `--pasta`. O cartão dela some da página Módulos e a caixa espera a resposta acabar; o que o core faz por
um adicional sem código de janela (a linha de uso da Status line) também não vale, porque o portão responde pelo mesmo
pacote. No app empacotado isso não acontece: o `package.mjs` sempre compila os do produto.

**Para ver um adicional funcionando, falta o módulo dele na máquina.** Antes de o repositório ser publicado, importe-o
da pasta: em Módulos › Meus módulos, cole o caminho dela no campo do link (precisa ser um repositório git; vale o
último commit). Com o repositório publicado, o Instalar do cartão faz isso.

## Testes

`recursos-core.test.mjs` (manifesto, o `adicional` com as quatro frases, o módulo do adicional, registro, despacho,
quem ativar e quem roda), `nav-ganchos-core.test.mjs` (Referer, tipos da escuta), `recursos-janela.test.mjs` (montar,
desmontar, falhas, ordem das mudanças, a conversa de cada recurso, Configurações sem os adicionais),
`recurso-empacotar.test.mjs` (lista, quem leva o quê, o repositório do adicional igual ao da tabela, busca do commit
num repositório git temporário, cópia mexida, compilação, recusas, o adicional sem o módulo dele e o recurso adicional
de exemplo rodando sobre os ganchos), `ganchos-conversa.test.mjs` (o encaixe da conversa, com quem cuida dos arquivos
e o aviso do contrato 3), `adicional-de-recurso.test.mjs` (a tabela, o direito, o módulo por máquina e o cartão,
estado por estado, comparado com o do Tema e o das Sugestões) e `anexos.test.mjs` (o que ficou no app dos arquivos
das mensagens: o transporte, o portão do envio, o clipe, o arrastar e o aviso de quem solta um arquivo sem o
adicional). A regra, a tela e o módulo da Fila e dos Anexos são testados no repositório de cada um.
`statusline-adicional.test.mjs` segura a Status line: a regra com `pro` e `maquina` (comparada com a que a janela
aplicava antes), o cartão com cada origem do direito, "Escolher o que aparece", a linha e o portão do tutorial.
`adicional-por-maquina.test.mjs` roda o caminho inteiro do adicional que vale por máquina, por comportamento: o
`adicional.ts` do processo principal com dependências de mentira e relógio (a licença da máquina lida vira direito só
na janela dela, o carregador é avisado uma vez, o portão, o app sem o recurso, a licença que vence pelo relógio e a
conferência de minuto em minuto) e a janela com um `window.meuBot` de mentira (a lista, o `recursos:mudou`, a troca de
conta e a releitura da licença, que só pede a leitura fresca quando ela veio diferente). O carregador
(`recursos.ts`) só carrega dentro do Electron: dele o teste confere o encaixe pelo texto.
`esforco-adicional.test.mjs` segura o Esforço do Claude: a regra (nem o Pro nem o teste grátis, a licença da máquina
sim), onde ele vale, o nível de cada turno com e sem o módulo, a espera do turno pela licença, o botão e o cartão; o
caminho inteiro de cada turno, da licença da máquina ao nível que vai na mensagem, roda em
`adicional-por-maquina.test.mjs`, em cima do mesmo `adicional.ts` de mentira.

## O que ficou de fora

- Recurso escolhido pela ficha de um app derivado: o derivado leva os que são adicionais e nenhum outro.
- Repositório de recurso privado: o CI do Windows precisaria de credencial.
- O Tema e as Sugestões ainda têm o cartão e o portão escritos à mão: quando o código deles vier para o repositório
  de cada um, passam a usar a tabela (os dois aceitam a licença da máquina: o campo `maquina` já existe).
- Arquivo pela entrada rápida e pelo `conversa_enviar` do controle externo: os dois seguem só com texto.
- O código dos outros adicionais ainda mora aqui: Inspector e Acesso pela web,
  e também o do Tema pelo chat e o das Sugestões, que já têm o módulo no repositório deles. Cada um é uma PR própria,
  pela receita acima, e o do Controle externo (MCP), que tem o módulo desde jan 2027 (o servidor usa quase o app
  inteiro). O Mais contas do Claude também tem o módulo; o código (uma regra sobre o painel de contas, que é de
  todos) fica para o fim.

## O que mudou para quem usa a Fila (29 dez 2026)

A fila em si é a mesma: o mesmo bloco acima da caixa, os mesmos botões. Muda como ela se liga, e duas bordas:

- **Instalar, por máquina.** O cartão deixou de ter Ligar e Desligar direto: com o adicional na conta ele mostra
  "Desligado", e Instalar importa o módulo do repositório da Fila, que aparece em Meus módulos. A fila vale nas
  conversas da máquina em que o módulo está ligado. Quem já usava instala uma vez em cada máquina onde a quer: a
  escolha antiga (a chave `fila` de `settings.json`) não é mais lida, e até instalar a caixa espera a resposta acabar.
- **Desligar ou remover o módulo com mensagens esperando** (ou perder o adicional) devolve as mensagens à caixa de
  escrever de cada conversa. Antes, com a Fila desligada, as que já estavam na fila continuavam saindo.
- **A pausa é da fila, não da conversa**: esvaziar à mão uma fila pausada (com o ✕) não deixa a pausa para a próxima
  mensagem que entrar.

## O que mudou para quem usa os Anexos (29 dez 2026)

O clipe, as etiquetas acima da caixa e os limites (10 arquivos por mensagem, 30 MB cada) são os mesmos. Muda como o
adicional se liga, e três bordas:

- **Instalar, por máquina.** O cartão deixou de ter Ligar e Desligar direto: com o adicional na conta ele mostra
  "Desligado", e Instalar importa o módulo do repositório dos Anexos, que aparece em Meus módulos. O clipe e o
  arrastar valem nas conversas da máquina em que o módulo está ligado. Quem já usava instala uma vez em cada máquina
  onde os quer: a escolha antiga (a chave `anexos` de `settings.json`) não é mais lida, e até instalar o clipe não
  aparece. Vale também para o super admin, que antes nascia com eles ligados.
- **O aviso de quem solta um arquivo sem o adicional agora aparece.** A caixa respondia ao arrastar com
  `dropEffect = "none"` quando os anexos não valiam, e com isso o Chromium nem entrega o `drop`: o aviso com o preço
  e "Abrir Módulos", escrito desde 19 dez, não aparecia num arrastar de verdade (medido no app pelo protocolo
  DevTools: com `none` a caixa recebe `dragenter`, `dragover` e `dragleave`; com `copy`, o `drop` com o arquivo). A
  caixa passa a aceitar sempre e, sem ninguém cuidando dos arquivos, mostra o aviso: a oferta para quem não tem o
  adicional, e "falta o módulo nesta máquina" para quem tem.
- **Desligar ou remover o módulo com arquivos esperando** (ou perder o adicional) tira as etiquetas: aqueles arquivos
  não vão com a mensagem seguinte. O texto que estava na caixa continua lá.
- **A mensagem com arquivos é conferida por máquina** no processo principal: sair para uma máquina sem o módulo é
  recusado com a frase que manda instalar, o texto volta para a caixa e os arquivos voltam para a lista (enquanto o
  recurso está montado na janela). Só acontece numa corrida, com o módulo desligado entre o anexar e o enviar: na
  janela de uma máquina sem o módulo não há clipe.

## O que mudou para quem usa a Status line (30 dez 2026)

A linha é a mesma: os mesmos grupos, a mesma escolha do que aparece, a mesma coleta na máquina. Muda como ela se liga:

- **Instalar, por máquina.** Quem tem a Status line (pelo Pro, pelo adicional, pelo teste grátis ou pela licença da
  máquina) encontra o cartão em "Desligado": Instalar importa o módulo do repositório dela, que aparece em Meus
  módulos, e a linha passa a aparecer nas conversas daquela máquina. **Vale também para quem tem o Pro**: até
  instalar, a linha não aparece. Desligar o módulo tira a linha daquela máquina e deixa o resto como está. Instalar
  usa o git do computador de quem está no app e o GitHub ("Instalar usa o git deste computador", acima): quem via a
  linha sem instalar nada passa a depender disso.
- **O cartão é o de todo adicional com repositório**: a oferta, Ligado e Desligado, com a origem do
  direito escrita ("Incluída no seu plano Pro.", "Liberada pela licença desta máquina."). Sem o direito e sem o
  adicional à venda no canal, o cartão não aparece (antes ele mandava ver no Marketplace).
- **O passo "Ter a Status line" do tutorial não vende mais**: diz o que falta (assinar, ou instalar o módulo) e
  abre a página Módulos na lista. Com a linha ligada na máquina, o tutorial continua sozinho. Sem o direito e com o
  adicional fora de venda no canal não há cartão (`temCartao`): o passo diz isso e não mostra o botão.
- **O portão do tutorial confere a máquina**: instalar pelo tutorial e gravar a escolha do que aparece pedem o direito
  e o módulo ligado naquela máquina, com a frase do que falta.
- **No app de um produto com máquina fixa** (o Claude Code Compartilhado) vale o mesmo: o módulo fica no usuário de
  cada pessoa naquela máquina (`~/.local/share/meu-bot/modulos`, a box dela), e é ela que instala, pelo cartão. Até
  lá, a linha de uso não aparece na janela dela.

## O que mudou para quem usa o Esforço do Claude (30 dez 2026)

O medidor é o mesmo: os mesmos níveis, o "Padrão", a escolha por máquina, o nível em que cada conta começa. Muda
como ele se liga:

- **Instalar, por máquina.** Quem tem o Esforço do Claude (o super admin, o adicional na conta, ou na licença da
  máquina) encontra o cartão em "Desligado": Instalar importa o módulo do repositório dele, que aparece em Meus
  módulos, e o medidor passa a aparecer nas conversas daquela máquina.
- **Sem o módulo ligado, o esforço é o Baixo.** Na máquina em que o módulo não está ligado, as conversas respondem em
  Baixo, como para quem não tem o adicional. **Vale também para o super admin**, que antes começava no Máximo em toda
  máquina: até instalar o módulo em cada uma, as conversas dela respondem em Baixo. A escolha guardada não se perde:
  volta quando o módulo liga. Desligar ou remover o módulo faz o mesmo caminho de volta.
- **O cartão é o de todo adicional com repositório**: a oferta (onde ele está à venda), Ligado e
  Desligado, com a origem do direito escrita ("Incluído na sua conta de super admin.", "Liberado pela licença desta
  máquina."). Com o módulo na máquina, o cartão traz "Abrir o módulo". Sem o direito e fora de venda, continua sem
  cartão.
- **O que não mudou:** nem o Pro nem o teste grátis o incluem; o medidor só aparece em conversa do Claude e onde o
  Claude Code da máquina aceita a opção; o nível vai na conversa e na pergunta ao lado, e o que chega ao agente sem
  passar pelo app segue o padrão da máquina.
- **O módulo instalado por outro computador** só vale depois que este app lê os módulos da máquina, o que ele faz
  quando a janela dela abre: uma mensagem mandada antes dessa leitura ainda vai em Baixo.
- **No app de um produto com máquina fixa** (o Claude Code Compartilhado) vale o mesmo: o módulo fica no usuário de
  cada pessoa naquela máquina, e é ela que instala, pelo cartão.
