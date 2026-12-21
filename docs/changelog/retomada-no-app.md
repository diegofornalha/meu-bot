### Limite de uso: a conversa retoma sozinha quando o limite volta
#### Novo
- Quando as contas do Claude chegam no limite com a resposta pela metade, a conversa avisa "Retomo sozinho às 08:21, de onde parei" e, nessa hora, manda "Continue de onde parou." por você. O aviso tem um Cancelar. Se o computador estava dormindo na hora, a retomada sai quando ele acorda (até 12 horas depois).
- Se a retomada não tiver resposta (a máquina fora do ar, o limite ainda não voltou), o app tenta de novo em 5, 15 e 30 minutos antes de deixar com você.
#### Mudou
- Uma resposta que para no limite de uso pausa a fila de mensagens, como qualquer resposta que não terminou bem; a retomada solta a fila de novo.
- Controle externo (MCP): `conversas_listar` mostra `retomaEm` nas conversas que vão retomar sozinhas.
