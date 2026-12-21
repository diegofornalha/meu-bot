### Limite de uso no meio da resposta: a conversa segue na próxima conta
#### Corrigido
- Quando a conta do Claude batia o limite de uso com a resposta já pela metade, a conversa acabava em "[erro … limite de uso da conta]" e ficava parada até alguém escrever, mesmo com outra conta livre na máquina. Agora a resposta continua na próxima conta, de onde parou, com o aviso de troca de conta na conversa.
- Sem outra conta livre, a resposta ainda para no limite, mas o trabalho feito até ali fica guardado: ao mandar "continue", o agente retoma do ponto em que estava em vez de recomeçar de um resumo da conversa.
