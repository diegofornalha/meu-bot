### Este computador no Windows: a pasta escolhida agora fica
#### Corrigido
- No Windows, "Escolher pasta" aceitava a pasta e a perdia em seguida: a linha continuava em "nenhuma pasta escolhida" e a ponte não ligava. O app gravava o caminho (`C:\…`) e o descartava ao ler de volta, por só aceitar caminho começado em `/`. Quem já escolheu só precisa escolher de novo depois de atualizar.
- No Windows, o botão da pasta mostra só o nome dela, e não o caminho inteiro.
