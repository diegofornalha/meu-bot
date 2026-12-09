### Máquina com várias contas: o app acha a porta do backend sozinho
#### Corrigido
- Numa máquina com várias contas (como a do Claude Code Compartilhado), a conversa respondia "Backend recusou a chave: chave inválida" no computador que nunca tinha aberto aquela conta: o app mandava a mensagem para a porta padrão, que é o backend de outra conta. Agora ele lê a porta junto com a chave, na própria máquina.
