### Diagnóstico: dois avisos deixam de aparecer como erro
#### Corrigido
- Um programa de fora que chama o controle externo (MCP) com o token errado aparece no log como "negado", não como erro: o app recusou, como devia.
- O aviso de máquina em uso tenta de novo depois de 5 segundos quando a máquina não responde na hora em que a janela abre. Se ainda não der, o log diz "adiado" (ele tenta de novo em 5 minutos), e isso não conta mais como erro no diagnóstico.
