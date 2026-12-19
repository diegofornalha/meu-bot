### Máquina com muitas boxes: o app não derruba mais as próprias conexões
#### Corrigido
- Com muitas boxes na mesma máquina, abrir o app ou o seletor podia mostrar "inacessível por SSH: Connection closed" (ou "reset") numa box que estava no ar, e o admin podia falhar numa leitura com o mesmo erro. O app abria dezenas de conexões de uma vez no mesmo endereço, e a máquina descarta as que passam do limite dela. Agora ele abre no máximo 4 conexões novas por endereço ao mesmo tempo e as outras esperam a vez.
