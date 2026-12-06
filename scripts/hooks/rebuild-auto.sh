#!/bin/bash
# Hook `Stop` do Claude Code (ver .claude/settings.json): ao fim de cada resposta, mantém os apps instalados em
# ~/Applications iguais ao `origin/main` de agora, e só isso. Até 1/11 empacotava a árvore de trabalho onde morava:
# com vários worktrees e sessões (Claude, Cursor) instalando no mesmo ~/Applications, o app instalado virava "o último
# branch em que alguém mexeu" (issue #57). Agora:
# - o que se instala sai de um worktree fixo de build, `<checkout principal>/../meu-bot-build-main`, sempre em `origin/main`
#   (detached). Um `main` local com commits fora do origin não conta: o que vale é o que já entrou no GitHub;
# - num branch, mudança no código só roda `npm test` em segundo plano e avisa se quebrou; nada é instalado. Para ver
#   um branch na tela, empacote à mão (`npm run dist…` de dentro do worktree) e confira pelo grep do asar (CLAUDE.md);
# - trava e carimbo do que está instalado são globais (~/Library/Application Support/meu-bot-rebuild/): um ciclo por Mac,
#   qualquer que seja o worktree que o disparou.
#
#   rebuild-auto.sh            modo hook: fetch rápido, compara origin/main com o instalado e dispara `--run` destacado;
#                              num branch com mudança, dispara `--testar`
#   rebuild-auto.sh --check    só mostra: branch, origin/main × instalado, o que mudou e o plano
#   rebuild-auto.sh --run      o ciclo inteiro: worktree de build em origin/main → testes → fecha → empacota → reabre
#                              (só fecha app parado: em uso, aquele app fica adiado e o hook tenta de novo depois)
#   rebuild-auto.sh --testar   só `npm test` neste checkout (o que um branch ganha), avisando se quebrou
# Depois de um ciclo que reempacotou algo, a resposta seguinte não termina calada: o hook devolve ao Claude a lista
# das PRs que entraram desde o build anterior e pede para mostrar ao usuário como ficou (pedido dele, 25 nov 2026).
# Um app só é fechado se a pessoa não está usando (scripts/app-fechar.mjs pergunta ao app, rota /uso). Em uso, ele não
# é fechado nem reinstalado neste ciclo: o carimbo vira "<sha> adiado <commit de antes> <apps>", o Mac avisa uma vez
# ("novo esperando você parar de usar") e cada resposta seguinte tenta de novo só os adiados, sem refazer o resto.
set -u
# Homebrew e /usr/local no fim: quem chama (ou os testes, com npm/open falsos) decide o que vem primeiro.
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$RAIZ" || exit 0
# Estado global (um por Mac): trava do ciclo e o commit instalado. MEU_BOT_REBUILD_* só existem para os testes.
ESTADO="${MEU_BOT_REBUILD_DIR:-$HOME/Library/Application Support/meu-bot-rebuild}"
LOCK="$ESTADO/lock"; INSTALADO="$ESTADO/instalado"
# "<commit de antes> <commit instalado> <apps reempacotados>": o ciclo grava ao terminar bem, e a primeira resposta
# seguinte (de qualquer sessão) lê, apaga e pede ao Claude para mostrar na tela o que entrou.
MOSTRAR="$ESTADO/a-mostrar"
LOG="${MEU_BOT_REBUILD_LOG:-$HOME/Library/Logs/meu-bot-rebuild.log}"
# Carimbo por checkout: "o que mudou aqui desde a última conferência" (só decide se os testes do branch rodam).
STAMP="$RAIZ/.claude/.rebuild-stamp"
mkdir -p "$ESTADO" "$(dirname "$LOG")" "$RAIZ/.claude"
# pastas que o app empacotado usa (a skill rebuildar): mudou aqui = vale conferir
# (build/ e dist/ ficam de fora: são saída do empacotamento; vigiá-los faria o ciclo disparar a si mesmo)
VIGIAR=(src scripts/tests scripts/package.mjs scripts/pacote-tmp.mjs scripts/dist.mjs scripts/fuses.mjs scripts/app-fechar.mjs scripts/app-fechar-core.mjs scripts/app-aberto.mjs scripts/vendor.mjs scripts/icons.mjs config assets extensao-crm/src extensao-crm/package.json package.json package-lock.json)
# variante | app em ~/Applications | script npm
# Os staging (meu-bot-staging, meu-bot-inspector-staging) não entram: vêm da release staging que a release automática
# (scripts/release-auto.mjs) solta a cada merge, e se atualizam pelo atualizador de verdade. Um build local saía com a
# versão sem sufixo (0.80.0), mais nova que qualquer 0.80.0-staging.N, e nunca recebia a atualização.
TABELA="admin|meu-bot-admin-gestao|dist:admin
meu-bot|meu-bot|dist"
# Checkout principal (o dono do .git; worktrees apontam para ele) e, ao lado dele, o worktree fixo de build.
PRINCIPAL="$(cd "$(git rev-parse --git-common-dir 2>/dev/null || echo .git)/.." && pwd)"
BUILD="${MEU_BOT_BUILD_DIR:-$(dirname "$PRINCIPAL")/meu-bot-build-main}"

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }
avisar() { osascript -e "display notification \"$2\" with title \"meu-bot · rebuild\" subtitle \"$1\"" >/dev/null 2>&1 || true; }
branch_atual() { git branch --show-current 2>/dev/null; }
sha_origin() { git rev-parse --short=12 origin/main 2>/dev/null; }
# `instalado` guarda "<sha> ok", "<sha> falhou" (um build que falhou não é tentado de novo até o main mudar) ou
# "<sha> adiado <de> <apps…>": o origin/main <sha> já foi instalado nos outros apps, mas estes estavam em uso e
# continuam no commit <de> ("-" = não se sabe); o próximo ciclo os instala quando a pessoa parar de usar.
sha_instalado() { cut -d' ' -f1 "$INSTALADO" 2>/dev/null; }
situacao_instalado() { cut -d' ' -f2 "$INSTALADO" 2>/dev/null; }
de_adiado() { [ "$(situacao_instalado)" = adiado ] && cut -d' ' -f3 "$INSTALADO" 2>/dev/null | grep -v '^-$'; }
apps_adiados() { [ "$(situacao_instalado)" = adiado ] && cut -d' ' -f4- "$INSTALADO" 2>/dev/null; }
# fetch só quando o GitHub responde rápido: sem rede, o hook não pode segurar a resposta esperando o git.
fetch_main() { curl -s -m 3 -o /dev/null https://github.com 2>/dev/null || return 1; git fetch -q origin main 2>/dev/null; }
mudados() {
  local alvos=()
  for p in "${VIGIAR[@]}"; do [ -e "$p" ] && alvos+=("$p"); done
  [ ${#alvos[@]} -gt 0 ] || return 0
  if [ -f "$STAMP" ]; then
    find "${alvos[@]}" -type f -newer "$STAMP" -not -path "*/node_modules/*" -not -path "*/dist/*" -not -name ".DS_Store" 2>/dev/null
  else
    echo "(sem carimbo: ainda sem ponto de partida)"
  fi
}
aberto() { pgrep -f "/$1.app/Contents/MacOS/" >/dev/null 2>&1; }
# Fecha o app SÓ se a pessoa não está usando: quem decide é o scripts/app-fechar.mjs (o do worktree de build, que é o
# origin/main; senão o deste checkout). 0 = fechado (ou já estava); outro código = em uso, ou não deu para fechar: não
# se instala por cima. Sem o script não há como perguntar, e na dúvida o app está em uso.
script_fechar() { for d in "$BUILD" "$RAIZ"; do [ -f "$d/scripts/app-fechar.mjs" ] && { echo "$d/scripts/app-fechar.mjs"; return 0; }; done; return 1; }
fechar() { local f; f=$(script_fechar) || { log "sem scripts/app-fechar.mjs: $1 fica como está"; return 2; }; node "$f" "$1" >> "$LOG" 2>&1; }
# Dá para fechar agora? (não fecha nada)
parado() { local f; f=$(script_fechar) || return 2; node "$f" "$1" --conferir >/dev/null 2>&1; }
# ordem: abertos primeiro, depois admin, depois os outros instalados
planejar() {
  local abertos=() resto=()
  while IFS='|' read -r v app script; do
    [ -d "$HOME/Applications/$app.app" ] || continue
    if aberto "$app"; then abertos+=("$v|$app|$script|reabrir"); elif [ "$v" = admin ]; then resto=("$v|$app|$script|so-build" ${resto[@]+"${resto[@]}"}); else resto+=("$v|$app|$script|so-build"); fi
  done <<< "$TABELA"
  printf '%s\n' ${abertos[@]+"${abertos[@]}"} ${resto[@]+"${resto[@]}"} | sed '/^$/d'
}
# O worktree de build em origin/main, com o que o git não guarda: dependências (link para o checkout principal) e os
# arquivos locais do empacotamento (extensão do autenticador compilada, os clients do Google e o suporte do admin).
preparar_build() {
  if [ -e "$BUILD/.git" ]; then git -C "$BUILD" checkout -q --detach origin/main || return 1
  else git worktree add -q --detach "$BUILD" origin/main || return 1; fi
  [ -e "$BUILD/node_modules" ] || ln -s "$PRINCIPAL/node_modules" "$BUILD/node_modules"
  [ -e "$BUILD/extensao-crm/node_modules" ] || { [ -d "$PRINCIPAL/extensao-crm/node_modules" ] && ln -s "$PRINCIPAL/extensao-crm/node_modules" "$BUILD/extensao-crm/node_modules"; }
  mkdir -p "$BUILD/build" "$BUILD/config"
  [ -d "$BUILD/build/extensao-autenticador" ] || { [ -d "$PRINCIPAL/build/extensao-autenticador" ] && cp -R "$PRINCIPAL/build/extensao-autenticador" "$BUILD/build/"; }
  for f in google-oauth.json google-conta-oauth.json; do [ -f "$PRINCIPAL/config/$f" ] && cp "$PRINCIPAL/config/$f" "$BUILD/config/$f"; done
  # build/suporte (suporte.json, admins.json, admins/<nome>.json; fora do git): é de onde o package.mjs tira o
  # config/suporte.json do meu-bot-admin. Sem a cópia o admin saía "sem caixa de entrada configurada" e sem identidade.
  # Recopiado sempre: o suporte-setup pode ter mudado a caixa ou os admins desde o último ciclo.
  if [ -d "$PRINCIPAL/build/suporte" ]; then rm -rf "$BUILD/build/suporte"; cp -R "$PRINCIPAL/build/suporte" "$BUILD/build/"; fi
  return 0
}

modo="${1:-hook}"
case "$modo" in
  --check)
    echo "branch: $(branch_atual || echo '(detached)') · checkout principal: $PRINCIPAL · worktree de build: $BUILD"
    echo "origin/main: $(sha_origin || echo '?') · instalado: $(cat "$INSTALADO" 2>/dev/null || echo nenhum)"
    echo "Mudou neste checkout desde a última conferência:"; mudados | sed 's/^/  /'
    echo "Plano (só a partir de origin/main):"; planejar | sed 's/^/  /';;
  --testar)
    touch "$STAMP"
    log "=== testes do branch $(branch_atual) em $RAIZ"
    if npm test >> "$LOG" 2>&1; then log "testes ok (nada instalado: o branch não é o origin/main)"
    else log "TESTES FALHARAM no branch $(branch_atual) (carimbo desfeito para conferir de novo)"; rm -f "$STAMP"; avisar "testes falharam" "branch $(branch_atual): veja ~/Library/Logs/meu-bot-rebuild.log"; fi;;
  --run)
    if ! mkdir "$LOCK" 2>/dev/null; then log "já há um ciclo rodando; este sai"; exit 0; fi
    trap 'rmdir "$LOCK" 2>/dev/null' EXIT
    fetch_main || true
    alvo=$(sha_origin) || { log "sem origin/main: nada a instalar"; exit 0; }
    antes=$(sha_instalado)
    pendentes=""
    if [ "$(situacao_instalado)" = adiado ]; then
      # O commit de onde os adiados ainda não saíram: é dele que se conta "o que entrou" quando forem instalados.
      de=$(de_adiado); [ -n "$de" ] && antes="$de"
      # Mesmo origin/main de quando foram adiados: só eles faltam, e só vale a pena começar se algum já pode fechar.
      if [ "$alvo" = "$(sha_instalado)" ]; then
        pendentes=" $(apps_adiados) "; livre=""
        for app in $pendentes; do parado "$app" && livre=1; done
        [ -n "$livre" ] || exit 0
      fi
    fi
    log "=== ciclo: instalar origin/main $alvo (instalado: $(cat "$INSTALADO" 2>/dev/null || echo nenhum))"
    [ -n "$pendentes" ] || avisar "começando" "origin/main $alvo: testes e empacotamento em segundo plano"
    if ! preparar_build; then log "não consegui preparar o worktree de build em $BUILD"; echo "$alvo falhou" > "$INSTALADO"; avisar "falhou" "worktree de build em $BUILD"; exit 0; fi
    cd "$BUILD" || exit 0
    npm run build:extensao >> "$LOG" 2>&1 || true
    # Os testes deste commit já passaram no ciclo que adiou os apps: não se repetem para instalar o que faltou.
    if [ -z "$pendentes" ] && ! npm test >> "$LOG" 2>&1; then
      log "TESTES FALHARAM no origin/main $alvo: nada empacotado"; echo "$alvo falhou" > "$INSTALADO"
      avisar "testes falharam" "origin/main $alvo não foi empacotado; veja ~/Library/Logs/meu-bot-rebuild.log"; exit 0
    fi
    feitos=(); falhas=(); adiados=()
    while IFS='|' read -r v app script acao; do
      [ -n "$v" ] || continue
      # Ciclo só dos adiados: os outros apps já estão neste commit.
      if [ -n "$pendentes" ]; then case "$pendentes" in *" $app "*) ;; *) continue;; esac; fi
      if [ "$acao" = reabrir ]; then
        log "fechando $app (só se a pessoa não estiver usando)"
        if ! fechar "$app"; then
          adiados+=("$app"); log "$app em uso: não foi fechado nem reinstalado; fica para o próximo ciclo"
          [ -n "$pendentes" ] || avisar "esperando" "$app novo esperando você parar de usar"
          continue
        fi
      fi
      log "npm run $script"
      npm run "$script" >> "$LOG" 2>&1; rc=$?
      if [ $rc -eq 0 ]; then feitos+=("$app")
      elif [ $rc -eq 2 ] && aberto "$app"; then
        # A pessoa abriu (ou reabriu) o app enquanto o ciclo testava ou empacotava: o dist/fuses recusou instalar por cima (código 2).
        # É o mesmo caso de "em uso", não uma falha: fica adiado, sem reabrir nada.
        adiados+=("$app"); log "$app foi aberto no meio do ciclo: a instalação foi recusada; fica para o próximo ciclo"
        [ -n "$pendentes" ] || avisar "esperando" "$app novo esperando você parar de usar"
        continue
      else falhas+=("$app"); log "FALHOU: $script"; fi
      if [ "$acao" = reabrir ]; then
        # passo 4 da skill testar-no-app: abre, espera, confere que ficou de pé e que não há erro novo no log do app
        applog="$HOME/Library/Application Support/$app/meu-bot.log"; linhas=$( [ -f "$applog" ] && wc -l < "$applog" || echo 0 )
        open "$HOME/Applications/$app.app"; sleep 8
        if aberto "$app"; then
          erros=$( [ -f "$applog" ] && tail -n +$((linhas+1)) "$applog" | grep -iE "erro|error|falh|exception|uncaught" | head -3 )
          if [ -n "$erros" ]; then log "reaberto $app, MAS com erro novo no log: $erros"; falhas+=("$app (erro no log)"); else log "reaberto $app: de pé, sem erro novo"; fi
        else log "$app NÃO ficou de pé depois de reabrir"; falhas+=("$app (caiu)"); fi
      fi
    done <<< "$(planejar)"
    # Adiado ganha de "falhou": a falha já foi avisada e está no log, e o app em uso não pode ficar esquecido até o
    # main mudar. O commit de antes vai junto, para a lista "o que entrou" valer quando o adiado for instalado.
    if [ -n "${adiados[*]:-}" ]; then echo "$alvo adiado ${antes:--} ${adiados[*]}" > "$INSTALADO"
    elif [ -z "${falhas[*]:-}" ]; then echo "$alvo ok" > "$INSTALADO"; else echo "$alvo falhou" > "$INSTALADO"; fi
    # Só há o que mostrar quando algo foi reempacotado sem falha e havia um build anterior para comparar.
    if [ -z "${falhas[*]:-}" ] && [ -n "${feitos[*]:-}" ] && [ -n "$antes" ] && [ "$antes" != "$alvo" ]; then echo "$antes $alvo ${feitos[*]}" > "$MOSTRAR"; fi
    log "=== fim: origin/main $alvo · ok=${feitos[*]:-nenhum} falhas=${falhas[*]:-nenhuma} adiados=${adiados[*]:-nenhum}"
    if [ -n "${falhas[*]:-}" ]; then avisar "com falhas" "falhou: ${falhas[*]} (log em ~/Library/Logs)"
    elif [ -n "${feitos[*]:-}" ]; then avisar "pronto" "origin/main $alvo: ${feitos[*]} reempacotado(s); o app aberto já reabriu${adiados[*]:+ (em uso, esperando: ${adiados[*]})}"; fi;;
  *)
    cat >/dev/null 2>&1 || true   # stdin JSON do hook: não usamos
    # Um ciclo terminou e reempacotou: esta resposta mostra o que entrou. Lido e apagado de uma vez (o `mv` é quem
    # decide entre duas sessões), para o pedido sair uma vez só e não prender a sessão num laço.
    if [ -f "$MOSTRAR" ] && [ ! -d "$LOCK" ] && mv "$MOSTRAR" "$MOSTRAR.$$" 2>/dev/null; then
      read -r de para apps < "$MOSTRAR.$$"; rm -f "$MOSTRAR.$$"
      prs=$(git log --first-parent --format='%s|%b' "$de..$para" 2>/dev/null | sed -n 's/^Merge pull request \(#[0-9]*\) from [^|]*|\(.*\)$/\1 \2/p' | head -8 | tr '\n' ';' | sed -e 's/;$//' -e 's/;/; /g')
      razao="O origin/main $para foi reinstalado em ~/Applications (${apps:-nenhum app}). Entrou desde o build anterior ($de): ${prs:-commits sem PR}. O usuário pediu para ver como ficou toda PR que entra: se alguma dessas muda o que se vê, mostre agora (skill testar-no-app: abra o app reinstalado, capture a tela e diga o que mudou e onde olhar); mudança no site, a captura da página (skill publicar-site). Se nenhuma muda o que se vê, diga isso em uma linha. Vale também para PR de outra sessão: só mostre, sem refazer o trabalho dela."
      log "a mostrar: $de..$para ($apps): ${prs:-sem PR}"
      printf '{"decision":"block","reason":"%s"}\n' "$(printf '%s' "$razao" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | tr '\n' ' ')"
      exit 0
    fi
    fetch_main || true
    alvo=$(sha_origin || true)
    if [ -n "$alvo" ] && [ "$alvo" != "$(sha_instalado)" ]; then
      if [ -d "$LOCK" ]; then echo '{"systemMessage":"Rebuild automático já está rodando em segundo plano."}'; exit 0; fi
      nohup bash "$0" --run >/dev/null 2>&1 &
      echo "{\"systemMessage\":\"origin/main mudou ($alvo): instalando em ~/Applications em segundo plano, a partir do worktree de build $BUILD. Testes → fecha → empacota → reabre; o Mac avisa quando terminar (log: ~/Library/Logs/meu-bot-rebuild.log).\"}"
      exit 0
    fi
    # Apps adiados (estavam em uso): tenta de novo, calado; o ciclo sai na hora se continuam em uso.
    if [ -n "$alvo" ] && [ "$(situacao_instalado)" = adiado ] && [ ! -d "$LOCK" ]; then nohup bash "$0" --run >/dev/null 2>&1 & fi
    # Sem carimbo neste checkout: a primeira resposta só marca o ponto de partida (não há "mudança" para conferir).
    [ -f "$STAMP" ] || { touch "$STAMP"; exit 0; }
    lista="$(mudados)"
    [ -z "$lista" ] && exit 0
    n=$(printf '%s\n' "$lista" | wc -l | tr -d ' ')
    branch=$(branch_atual)
    if [ "$branch" = main ]; then
      touch "$STAMP"
      echo "{\"systemMessage\":\"$n arquivo(s) do app mudaram neste checkout, mas o hook só instala o que está no origin/main: mudança local no main não é empacotada até entrar lá.\"}"
      exit 0
    fi
    nohup bash "$0" --testar >/dev/null 2>&1 &
    echo "{\"systemMessage\":\"Branch ${branch:-detached}: $n arquivo(s) do app mudaram. O hook não empacota branches (os apps instalados seguem o origin/main); rodando só npm test em segundo plano. Para ver este branch na tela, empacote à mão com npm run dist… neste worktree e confira pelo grep do asar.\"}";;
esac
exit 0
