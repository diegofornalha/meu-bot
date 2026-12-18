### Admin: box suspensa deixa de derrubar as conexões da máquina
#### Corrigido
- "Atualizar todas" terminava em "0 atualizada(s) · … Connection closed" quando uma box estava suspensa: o admin tentava entrar numa conta que a máquina recusa de propósito. Agora a aba Usuários mostra o selo "suspensa", o botão não a conta, e ela atualiza sozinha quando for reativada.
- A box suspensa sai da lista do seletor do admin (uma nota diz quais ficaram de fora) e da varredura de saúde. As tentativas repetidas nela faziam a máquina recusar também as conexões boas do admin, e telas como a Auditoria falhavam com "Connection closed".
