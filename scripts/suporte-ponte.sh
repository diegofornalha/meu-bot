#!/bin/bash
# Manutenção no computador de uma pessoa pela ponte "Este computador", com a ponte ligada por ela (e combinado com
# ela): entra pela mesma chave e pelo mesmo túnel que o Claude dela usa, a partir da máquina dela.
#   scripts/suporte-ponte.sh <ssh da VPS> <usuário da máquina> estado
#   scripts/suporte-ponte.sh <ssh da VPS> <usuário da máquina> '<comando bash>'
# No Windows os comandos rodam no Linux da ponte; no acesso completo há /mnt/c, powershell.exe e cmd.exe (como ela).
# Ex.: scripts/suporte-ponte.sh meu-root-root box-c1 estado
set -u
VPS=${1:?ssh da VPS}; USUARIO=${2:?usuário da máquina}
# Nada que comece com "-": viraria opção do ssh (a mesma regra do --ssh em suporte-conectar.mjs).
[[ "$VPS" =~ ^[A-Za-z0-9][A-Za-z0-9._@-]*$ ]] || { echo "ssh da VPS inválido"; exit 2; }
[[ "$USUARIO" =~ ^[a-z_][a-z0-9_-]*$ ]] || { echo "usuário inválido"; exit 2; }
CMD=${3:-estado}
B64=$(printf %s "$CMD" | base64 | tr -d '\n')
ssh -o ConnectTimeout=10 -- "$VPS" "runuser -u $USUARIO -- bash -s" <<EOF
D=\$HOME/.local/share/meu-bot/ponte-local
[ -f "\$D/ponte.json" ] || { echo "PONTE: nunca ligada nesta máquina"; exit 3; }
J=\$(tr -d ' \n\t' < "\$D/ponte.json")
echo "\$J" | grep -q '"ligada":true' || { echo "PONTE: desligada"; echo "\$J" | head -c 400; echo; exit 4; }
PORTA=\$(echo "\$J" | sed -n 's/.*"porta":\([0-9]*\).*/\1/p')
USR=\$(echo "\$J" | sed -n 's/.*"usuario":"\([^"]*\)".*/\1/p')
ACESSO=\$(echo "\$J" | sed -n 's/.*"acesso":"\([^"]*\)".*/\1/p')
SIS=\$(echo "\$J" | sed -n 's/.*"sistema":"\([^"]*\)".*/\1/p')
C=\$(printf %s "$B64" | base64 -d)
if [ "\$C" = estado ]; then echo "PONTE: ligada porta=\$PORTA usuario=\$USR acesso=\$ACESSO sistema=\$SIS"; C='id; pwd; ls /mnt 2>&1 | head'; fi
ssh -i "\$D/chave" -o UserKnownHostsFile="\$D/known_hosts" -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=10 -p "\$PORTA" "\$USR@127.0.0.1" "\$C"
EOF
