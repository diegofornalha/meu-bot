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

## O que o repositório de um recurso tem

```
recurso.json        id, api, rotulo, descricao, versao
codigo/main.ts      processo principal: exporta `ativar(api)` e devolve `{ encerrar }`
codigo/pagina.ts    janela: exporta `montar(api)` e devolve `{ desmontar }`
codigo/estilo.css   opcional: o estilo do que a página põe na tela
codigo/…            os arquivos que esses dois importam
```

`recurso.json`: `id` (minúsculas, dígitos e hífen, 2 a 31 caracteres; vira pasta no asar e chave em settings.json),
`api` (a versão do contrato, hoje `1`), `rotulo` (até 60 caracteres, o texto do interruptor), `descricao` (até 300, a
frase embaixo dele) e `versao`. Quem lê e recusa é um só, `parseManifesto` (`src/main/recursos/recursos-core.ts`),
usado pelo empacotamento e pelo app aberto.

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
| `pastaDownloads`, `pastaDados`, `mostrarArquivo(caminho)`, `jogarNaLixeira(caminho)`, `log(linha)` | Onde gravar; mostrar no Finder e mandar para a Lixeira (só o que está nessas duas pastas); linha no log do app |

`canal` e as três inscrições do Navegador só valem durante o `ativar`. Nenhum objeto do Electron sai do core.

**Janela** (`src/renderer/recursos/api.ts`). `montar(api)` roda em cada janela enquanto o recurso está ligado:
`invocar(nome, payload)`, `aoEvento(ouvinte)` e, para a barra do Navegador, `navegador.botao()` (um botão e o menu
suspenso dele, o mesmo `.nav-menu` do 🧩), `abaAtiva()`, `aoMudarAba(ouvinte)`,
`somDaAba(aba)` (o som que a aba toca, como `MediaStream`; o microfone não entra) e `nota(texto)`.

O estado fica dentro do `ativar`/`montar`: desligar e ligar chama de novo a mesma função, do mesmo módulo já carregado.

## Como o core encaixa

- **Um canal IPC por direção**, como o `ext:invoke`: `recurso:invoke` (`{ recurso, nome, payload }`) e o evento
  `recurso:evento`. `despacharRecursoInvoke` recusa o recurso que o app não tem, o desligado, o que não carregou e o
  canal que ninguém registrou. Ligar e listar: `recursos:lista`, `recursos:ligar`, e `recursos:mudou` para todas as
  janelas.
- **Quem liga** é `settings.recursosLigados` (lista de ids, padrão vazia). `src/main/recursos/recursos.ts` lê o que veio
  no pacote (`dist/main/recursos-codigo/<id>/`), ativa os ligados e, a cada mudança, ativa ou encerra na hora, sem
  reabrir o app (`decidirRecursos`). Recurso que falha ao carregar fica no log e o app segue; a linha em Configurações
  diz que ele não carregou, e desligar e ligar tenta de novo.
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
dele (meu-bot-staging) levam o `baixar-midia`; os de administração e os derivados, nenhum. Um teste cobra que todo id de produto esteja na lista. O `scripts/package.mjs` chama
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
(`scripts/tests/fixtures/recurso-exemplo/`, um contador de respostas na barra) serve de ponto de partida.

## Testes

`recursos-core.test.mjs` (manifesto, registro, despacho, quem ativar), `nav-ganchos-core.test.mjs` (Referer, tipos da
escuta), `recursos-janela.test.mjs` (montar, desmontar, falhas, ordem das mudanças) e `recurso-empacotar.test.mjs`
(lista, busca do commit num repositório git temporário, cópia mexida, compilação e recusas).

## O que ficou de fora

- Recurso escolhido pela ficha de um app derivado: o derivado ainda não leva nenhum (`recursos: []`).
- Repositório de recurso privado: o CI do Windows precisaria de credencial.
