### Conversa: botão para escolher o modelo do Claude, e a queda no limite desce até o Haiku
#### Novo
- Embaixo do balão do modo, um segundo botão mostra a inicial do modelo do Claude que responde agora (F, O, S ou H). Clique para escolher entre Fable, Opus, Sonnet e Haiku. A escolha vale para a máquina da janela, em todas as conversas, e fica guardada. O botão aparece nas conversas do Claude, quando o backend da máquina é o 1.18.23 ou mais novo.
#### Mudou
- Quando o modelo em uso bate o limite e não há outra conta no rodízio, o bot desce um degrau por vez (Fable, Opus, Sonnet, Haiku) e avisa na conversa. Antes ele só caía do Fable para o Opus e parava ali. O degrau de baixo segue por 1 hora; o botão fica âmbar e o menu diz qual modelo está no limite.
- O rodapé da conversa mostra o nome do modelo ("Fable 5.2") em vez do nome técnico ("claude-fable-5-2[1m]").
