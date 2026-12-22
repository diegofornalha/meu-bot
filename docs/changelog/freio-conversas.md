### Conversas: quando a box fica sem memória, a conversa nova espera a vez em vez de travar todas
#### Novo
- Se a memória da sua box está no limite, a conversa que você inicia fica na fila com o aviso "Sua box está no limite de memória: esta conversa começa quando outra terminar" e começa sozinha quando há folga. As conversas em andamento não são interrompidas, e a única conversa aberta nunca fica esperando. Antes, abrir muitas conversas ao mesmo tempo podia travar a box inteira.
- Depois de 15 minutos na fila sem a memória voltar, a conversa termina com um erro que diz o que fazer (esperar as outras terminarem ou pedir mais memória ao admin).
#### Corrigido
- Conversa encerrada pelo limite de 2 horas numa mensagem só (ou de 15 minutos sem sinal) no meio do trabalho mostra o aviso para mandar "continua", em vez de ganhar uma resposta do modelo de reserva, que dizia que ia continuar e não fazia nada.

