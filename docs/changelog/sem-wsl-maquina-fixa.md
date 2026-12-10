### Claude Code Compartilhado no Windows: módulos e diagnóstico
#### Corrigido
- No Windows, ligar um módulo numa máquina remota falhava com "código 2": os scripts chegavam com o fim de linha do Windows. Agora o app os baixa e os manda com o fim de linha do Linux.
- O Claude Code Compartilhado no Windows não pede mais o Ubuntu do "Este Windows": ele trabalha direto na sua máquina compartilhada.
#### Mudou
- No Windows, o módulo "Claude Code" (que trabalha pelo Este computador, por enquanto só no Mac) aparece com o aviso e sem o botão de ligar, para não travar o agente.
