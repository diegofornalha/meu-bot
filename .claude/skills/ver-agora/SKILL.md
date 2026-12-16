---
name: ver-agora
description: Mostra na tela, em minutos, uma mudança do meu-bot que ainda não saiu em release — empacota localmente o app (meu-bot-staging ou um derivado, como o meu-bot-compartilhado-staging) a partir do main ou de um ramo, sem instalar por cima do instalado, abre esse build e confere. É o caminho padrão neste Mac para ver qualquer mudança (a release de staging é para as outras pessoas testarem). Use quando o usuário disser "ainda vejo o antigo", "já consigo ver?", "precisa rebuildar?", "empacota local", "modo dev", "quero ver agora", "asap", "abre a versão correta", logo depois de uma PR com mudança visível entrar no main, ou sempre que a alternativa for esperar o staging sair.
---

# Ver agora: empacotar local e abrir, sem esperar a release

**Regra (decisão do dono em 16 dez 2026):** para ver uma mudança neste Mac, o caminho é o build local, na hora. A
release de staging (10 min de espera + empacotar, assinar, notarizar e o Windows: perto de 1 h até o derivado sair) é
para as outras pessoas testarem; não se espera por ela para mostrar o resultado ao dono. Ela continua saindo sozinha
pelo agente, e o app instalado se atualiza por ela depois.

O `meu-bot-staging` instalado **não é trocado nem renomeado**: o build novo roda de fora (da pasta `out/` de um
worktree) e o instalado fica onde está, como "a versão anterior". Os dois usam a mesma pasta de dados (mesmo bundle
id): a conta, as conversas e as configurações são as mesmas. Voltar é fechar um e abrir o outro. Para um app
**derivado** há um segundo jeito, quando o dono vai reabrir pelo Dock: seção 4b.

## 1. Worktree no commit que se quer ver

Um worktree só para isso, nunca o checkout principal nem o da sessão que está editando o ramo:

```bash
git fetch origin
git worktree add --detach ../meu-bot-ver-<ramo> origin/<ramo>      # para o main: ../meu-bot-ver-main origin/main
git -C ../meu-bot-ver-<ramo> checkout -q --detach origin/<ramo>    # se o SEU worktree já existe
```

O nome leva o ramo (ou algo só desta sessão): várias sessões trabalham neste Mac ao mesmo tempo, e num worktree de
nome fixo uma trocaria o commit debaixo da outra, com o app da outra rodando de `out/` dele. Achou um
`../meu-bot-ver-…` que não é seu? Não troque o commit dele nem o apague: crie o seu.

Na primeira vez, prepare-o para empacotar (skill `contribuir`): `npm ci` (ou o link de `node_modules` e de
`extensao-crm/node_modules`), cópia de `build/extensao-autenticador`, de `build/suporte` e dos dois
`config/google-*.json`. Nas seguintes só o `checkout` (e `npm ci` se o `package-lock.json` mudou).

## 2. Empacotar sem instalar

De dentro do worktree:

```bash
npm run build && npm run build:extensao
```

- **App da tabela** (`meu-bot-staging`):
  ```bash
  node scripts/package.mjs --variant client-staging --plataforma darwin
  node scripts/fuses.mjs --variant client-staging --plataforma darwin --no-install
  ```
- **App derivado** (`meu-bot-compartilhado-staging`, `meu-bot-video-staging`…): a ficha mora no clone que o agente da
  release mantém; o caminho está em `~/Library/Application Support/meu-bot-release/derivados.json` (campo `pasta`).
  Só leia essa pasta, não mexa nela.
  ```bash
  P="$HOME/Library/Application Support/meu-bot-release/derivados/meu-bot-compartilhado-app"
  node scripts/package.mjs --produto "$P"
  node scripts/fuses.mjs --produto "$P" --no-install
  ```

O app sai em `out/<nome>-darwin-arm64/<nome>.app`, assinado com o Developer ID e **não notarizado**. Levou cerca de
2 min em 16 dez 2026. Nunca `npm run dist:staging` nem instalar por cima do `meu-bot-staging`: a prova de saúde da
release passa a dizer "build local" e a estável não sai (`scripts/release-saude.mjs`).

## 3. Conferir que é o build certo

```bash
cat out/<nome>-darwin-arm64/<nome>.app/Contents/Resources/build.json      # commit e "origem":"local"
grep -a -c "<texto ou símbolo novo>" out/<nome>-darwin-arm64/<nome>.app/Contents/Resources/app.asar
```

## 4. Fechar o instalado e abrir o build

```bash
osascript -e 'quit app "<nome>"'
for i in 1 2 3 4 5 6 7 8; do pgrep -f "<nome>.app/Contents/MacOS" >/dev/null || break; sleep 1; done
(nohup "<worktree>/out/<nome>-darwin-arm64/<nome>.app/Contents/MacOS/<nome>" >/dev/null 2>&1 &)
```

Lance o binário direto: `open <caminho do .app>` abre a cópia instalada, que tem o mesmo bundle id. Se o app não
fechar sozinho, não force (`pkill`) sem o dono pedir: ele pode estar no meio de uma conversa.

## 4b. App derivado que o dono reabre pelo Dock: instalar o build local por cima

Rodando de `out/`, o build some no primeiro "fechar e abrir pelo Dock": quem abre é o instalado, o antigo, e o dono
volta a ver a tela de antes (aconteceu em 16 dez 2026 com o `meu-bot-compartilhado-staging`). Para um **derivado**, e
só para ele (a prova de saúde da release olha só o `meu-bot-staging`), o build local pode ir para o lugar do instalado:

```bash
node scripts/package.mjs --produto "$P" --versao <a versão do staging instalado, ex.: 1.13.0-staging.3>
node scripts/fuses.mjs --produto "$P" --no-install
osascript -e 'quit app "<nome>"'                                   # e espere fechar, como na seção 4
mv /Applications/<nome>.app "<scratchpad>/<nome>-instalado-anterior.app"   # guarda, não apaga
cp -R out/<nome>-darwin-arm64/<nome>.app /Applications/<nome>.app
codesign --verify --deep --strict /Applications/<nome>.app && open /Applications/<nome>.app
```

Com `--versao` igual à do staging instalado, o atualizador continua valendo: a próxima release (número maior) entra
por cima sozinha. A ferramenta `app` passa a devolver essa versão, então o sinal de que é o seu build é o commit: a
faixa de depuração (`v… · <commit>`) e o `build.json`. Diga ao dono que o instalado agora é um build local e onde
ficou o anterior. **Nunca faça isto com o `meu-bot-staging`.**

## 5. Conferir na tela e mostrar

- Pelo controle do app (MCP `<nome>`: `app`, `nota`, `comando_rodar`, `ui_ler`, `print_janela`). A ferramenta `app`
  devolve a versão sem `-staging.<n>` (ex.: `1.13.0`): é o sinal de que o aberto é o build local. Anuncie com `nota`
  antes de mexer e só leia; ação de verdade (remover, apagar, instalar) é do dono.
- Sem o MCP conectado nesta sessão: `scripts/devtools.mjs` (skill `testar-no-app`, passo 5).
- Mande a captura e diga em uma linha o que mudou e onde olhar.

## 6. O que este caminho não cobre

- **Mudança na máquina** (backend do usuário, intermediário do Claude Code Global, provisionador, conta-api): o app
  novo sozinho não a mostra. O backend do usuário o próprio app atualiza ao conectar; o intermediário é a "Atualizar o
  intermediário" do admin; o provisionador é `scripts/provisionador-instalar.mjs`; o site é a skill `publicar-site`.
- **Prova para a release:** build local não confirma versão nenhuma. A estável continua dependendo do
  `meu-bot-staging` instalado, vindo da release.

## 7. Voltar

Quando o dono terminar de ver, ou quando a release com a mudança sair: feche o build local, abra o instalado
(`open /Applications/<nome>.app` ou o de `~/Applications`) e deixe o atualizador trazer a versão nova. Com o app aberto
a partir do worktree, não apague o worktree; e só apague o worktree que você criou (`../meu-bot-ver-<ramo>`), nunca o
de outra sessão. Derivado instalado pela seção 4b: não há o que voltar, a release seguinte o substitui. Diga ao dono
qual dos dois está aberto.
