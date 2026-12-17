### Máquina remota: o app não acusa "backend parado" quando só a conexão caiu
#### Corrigido
- Depois de o computador dormir, o app podia mostrar e gravar no log "backend parado" com o backend da máquina funcionando: o que tinha caído era a conexão. Agora ele confere a conexão antes de culpar o backend, e quando não consegue ler o log da máquina diz "sem conexão com a máquina".
- O app percebe o sono que o macOS não avisa (os despertares curtos de tampa fechada) e confere os túneis antes de usá-los.
- Some do log o erro "rebuild do forward falhou: Cannot set properties of undefined", que aparecia quando a conexão era refeita enquanto o app reabria o encaminhamento.
