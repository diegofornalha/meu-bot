#!/bin/bash
# Provisionador (root): instala ou atualiza o serviço que atende os pedidos de acesso à máquina compartilhada
# (provisionador.js). Idempotente. O programa e as receitas ficam em /opt/meu-bot-provisionador (só o root lê: as
# receitas não têm segredo, mas ninguém mais precisa delas); o token e o endereço em /etc/meu-bot/provisionador (0600);
# o registro das boxes em /var/lib/meu-bot-provisionador. Um timer do systemd roda o programa a cada minuto.
# Ao lado deste script: provisionador.js, receitas.json e, na primeira vez ou para trocar, config.json (sai da pasta de
# envio assim que é lido). Saída: PROVISIONADOR=ok <vagas>, ou ERRO=<motivo>.
# INSTANCIA=staging instala, ao lado da de produção, a instância que atende a conta de staging (serviço
# meu-bot-provisionador-staging, /etc/meu-bot/provisionador-staging, /var/lib/meu-bot-provisionador-staging). O programa
# é o mesmo para as duas, e as duas rodam uma de cada vez (flock em /run/lock/meu-bot-provisionador.lock).
set -u
umask 077
[ "$(id -u)" = 0 ] || { echo "ERRO=o provisionador precisa ser instalado como root"; exit 0; }
SRC=$(cd "$(dirname "$0")" && pwd)
case "${INSTANCIA:-producao}" in
  producao) SUF="" ;;
  staging) SUF="-staging" ;;
  *) echo "ERRO=instância desconhecida: use producao ou staging"; exit 0 ;;
esac
D=/opt/meu-bot-provisionador; ETC=/etc/meu-bot/provisionador$SUF; VAR=/var/lib/meu-bot-provisionador$SUF; U=meu-bot-provisionador$SUF
FLOCK=$(command -v flock 2>/dev/null); [ -n "$FLOCK" ] || { echo "ERRO=falta o comando flock (pacote util-linux)"; exit 0; }
NODE=""; for n in /opt/hermes/node/bin/node "$(command -v node 2>/dev/null)" /usr/bin/node /usr/local/bin/node; do [ -n "$n" ] && [ -x "$n" ] && "$n" -e 'process.exit(typeof fetch === "function" ? 0 : 1)' >/dev/null 2>&1 && { NODE=$n; break; }; done
[ -n "$NODE" ] || { echo "ERRO=não achei um Node.js 18 ou mais novo nesta máquina (instale o Hermes para todos antes)"; exit 0; }
[ -f /etc/meu-bot/claude-global/config.json ] || { echo "ERRO=instale antes o Claude Code Global: é ele que dá a conta do Claude a cada box"; exit 0; }

mkdir -p "$D" "$ETC" "$VAR" || { echo "ERRO=não consegui criar $D, $ETC ou $VAR"; exit 0; }
for f in provisionador.js receitas.json; do
  [ -f "$SRC/$f" ] || { echo "ERRO=falta $f no pacote"; exit 0; }
  install -m 600 -o root -g root "$SRC/$f" "$D/$f"
done
if [ -f "$SRC/config.json" ]; then install -m 600 -o root -g root "$SRC/config.json" "$ETC/config.json"; rm -f "$SRC/config.json"; fi
[ -f "$ETC/config.json" ] || { echo "ERRO=falta a configuração (endereço da conta, token e vagas)"; exit 0; }
chmod 700 "$D" "$ETC" "$VAR"; chown -R root:root "$D" "$ETC" "$VAR"

# Confere a configuração e as receitas com a régua do próprio programa, antes de ligar o timer.
V=$("$NODE" -e 'const p=require(process.argv[1]+"/provisionador.js"),fs=require("fs");const l=(f)=>{try{return JSON.parse(fs.readFileSync(f,"utf8"))}catch{return null}};const c=p.lerConfig(l(process.argv[2]+"/config.json"));if(c===null){console.log("ERRO=a configuração está incompleta ou fora do formato");process.exit(0)}if(p.lerReceitas(l(process.argv[1]+"/receitas.json"))===null){console.log("ERRO=as receitas estão incompletas");process.exit(0)}console.log("VAGAS="+c.vagas)' "$D" "$ETC" 2>/dev/null)
case "$V" in VAGAS=*) ;; ERRO=*) echo "$V"; exit 0 ;; *) echo "ERRO=não consegui conferir a configuração"; exit 0 ;; esac
[ -s /etc/ssh/ssh_host_ed25519_key.pub ] || { echo "ERRO=esta máquina não tem chave ed25519 de host (/etc/ssh/ssh_host_ed25519_key.pub)"; exit 0; }

cat > /etc/systemd/system/$U.service <<EOF
[Unit]
Description=meu-bot: provisionador${SUF:+ do staging} (pedidos de acesso à máquina compartilhada)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$FLOCK /run/lock/meu-bot-provisionador.lock $NODE $D/provisionador.js
Environment=HOME=/root
Environment=MEU_BOT_PROVISIONADOR_INSTANCIA=${INSTANCIA:-producao}
User=root
TimeoutStartSec=600
EOF
cat > /etc/systemd/system/$U.timer <<EOF
[Unit]
Description=meu-bot: provisionador${SUF:+ do staging}, a cada minuto

[Timer]
OnBootSec=45
OnUnitInactiveSec=60
AccuracySec=5

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now "$U.timer" >/dev/null 2>&1 || { echo "ERRO=o timer $U não ligou (systemctl status $U.timer)"; exit 0; }
systemctl start "$U.service" >/dev/null 2>&1 || { echo "ERRO=a primeira volta falhou: $(journalctl -u $U -n 1 --no-pager -o cat 2>/dev/null)"; exit 0; }

# Confere como um usuário comum: não lê o token, as receitas nem o registro.
if runuser -u nobody -- cat "$ETC/config.json" >/dev/null 2>&1 || runuser -u nobody -- ls "$D" >/dev/null 2>&1 || runuser -u nobody -- ls "$VAR" >/dev/null 2>&1; then
  echo "ERRO=um usuário comum conseguiu ler $ETC, $D ou $VAR; confira as permissões"; exit 0
fi
echo "PROVISIONADOR=ok ${V#VAGAS=}"
