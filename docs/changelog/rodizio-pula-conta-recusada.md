### Claude Code Global: conta recusada pela Anthropic não derruba mais a conversa
#### Corrigido
- Quando a Anthropic recusava uma conta do rodízio (por exemplo, a organização dela desligou o uso da assinatura no Claude Code), a conversa de quem caía nessa conta falhava com "agente falhou" e a resposta vinha do modelo de reserva. Agora a máquina passa para a próxima conta na mesma hora, e a conta recusada sai do rodízio sozinha, com o motivo à vista do administrador.
