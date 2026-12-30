### Página de módulo que tinha parado: abrir de novo não derruba mais a primeira tentativa
#### Corrigido
- Depois que a máquina reinicia, a página de um módulo (a do Admin dos módulos, por exemplo) leva uns segundos para voltar, e pedi-la outra vez nesse meio-tempo dava "o instalador do módulo saiu com código 127". Agora o segundo pedido acompanha o primeiro e as duas abas abrem.
- Quando ligar um módulo não dá certo, a mensagem traz o motivo que o instalador deu, e não só o código de saída.
