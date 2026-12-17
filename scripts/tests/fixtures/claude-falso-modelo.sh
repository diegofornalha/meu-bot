#!/usr/bin/env bash
# `claude` de mentira para o teste do seletor de modelo (modelo-claude-servidor.test.mjs). Fala stream-json como a CLI.
# FAKE_DIR/log ganha uma linha por chamada: a família que respondeu ("conta" = sem --model) e o --model recebido.
# FAKE_DIR/limitados lista as famílias no limite (ex.: "conta opus"): a chamada delas devolve o aviso de limite do
# modelo como texto de resultado, que é como a CLI de verdade o entrega. `--version` não conta.
# FAKE_DIR/recusados lista as famílias que o Claude Code Global recusa a quem não tem o adicional do modelo mais
# avançado: a chamada delas termina em erro com o 403 do intermediário, como a CLI de verdade o mostra.
set -u
if [ "${1:-}" = "--version" ]; then echo "2.1.312 (Claude Code)"; exit 0; fi
: "${FAKE_DIR:?}"
modelo=""; prev=""
for a in "$@"; do [ "$prev" = "--model" ] && modelo="$a"; prev="$a"; done
case "$modelo" in
  "") fam="conta" ;;
  *fable*) fam="fable" ;; *opus*) fam="opus" ;; *sonnet*) fam="sonnet" ;; *haiku*) fam="haiku" ;;
  *) fam="outro" ;;
esac
printf '%s|%s\n' "$fam" "$modelo" >> "$FAKE_DIR/log"
cat > /dev/null  # o prompt vem no stdin
S="sess-0002-bbbb"
echo "{\"type\":\"system\",\"subtype\":\"init\",\"session_id\":\"$S\"}"
if grep -qw "$fam" "$FAKE_DIR/limitados" 2>/dev/null; then
  echo "{\"type\":\"result\",\"subtype\":\"success\",\"session_id\":\"$S\",\"result\":\"You've reached your $fam limit · resets 5pm\"}"
  exit 0
fi
if grep -qw "$fam" "$FAKE_DIR/recusados" 2>/dev/null; then
  echo "{\"type\":\"result\",\"subtype\":\"success\",\"is_error\":true,\"session_id\":\"$S\",\"result\":\"API Error: 403 {\\\"type\\\":\\\"error\\\",\\\"error\\\":{\\\"type\\\":\\\"permission_error\\\",\\\"message\\\":\\\"o modelo mais avançado do Claude é um adicional do Claude Code Compartilhado: contrate no Marketplace do meu-bot ou escolha outro modelo (por exemplo, claude --model opus)\\\"}}\"}"
  exit 1
fi
proj="$HOME/.claude/projects/$(printf '%s' "$PWD" | sed 's/[\/.]/-/g')"
mkdir -p "$proj"; echo '{"type":"user"}' >> "$proj/$S.jsonl"
echo '{"type":"stream_event","event":{"type":"content_block_start","content_block":{"type":"text"}}}'
echo "{\"type\":\"stream_event\",\"event\":{\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"resposta do $fam\"}}}"
echo '{"type":"stream_event","event":{"type":"content_block_stop"}}'
echo "{\"type\":\"result\",\"subtype\":\"success\",\"session_id\":\"$S\",\"result\":\"resposta do $fam\",\"usage\":{\"input_tokens\":3,\"output_tokens\":4}}"
exit 0
