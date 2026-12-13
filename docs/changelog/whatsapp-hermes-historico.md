### WhatsApp (Hermes): a conversa mostra o histórico inteiro, e limpar apaga de vez
#### Corrigido
- A conversa de um contato abria vazia quando ele ficava algumas horas sem escrever: o Hermes encerra a sessão sozinho, e o app lia só a sessão em andamento. Agora a conversa traz tudo o que está guardado na máquina.
- "Limpar histórico" falhava nas máquinas em que o Hermes foi instalado por git (o app procurava o Python dele na pasta errada).
#### Mudou
- "Exportar" uma conversa do WhatsApp leva até as 1.000 mensagens mais recentes (eram 200); a aba da conversa continua mostrando as 200 mais recentes.
- No Hermes, "Limpar histórico" de um contato agora apaga de vez as mensagens guardadas na máquina, além de fazer o agente recomeçar do zero. Não dá para desfazer, e por isso pede confirmação ("Apagar de vez").
- O interruptor da lista do WhatsApp virou "arquivadas e excluídas" para todos: as conversas e os grupos que você excluiu da lista aparecem ali, para ler, restaurar ou limpar o histórico.
