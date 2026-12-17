### Este computador: o endereço gravado na máquina é sempre o da conexão que ficou
#### Corrigido
- Depois de o computador acordar, a conexão de volta do "Este computador" podia subir duas vezes no mesmo segundo. Uma das gravações do endereço na máquina falhava ("não gravei o estado na máquina"), o agente podia ficar com o endereço da conexão errada e uma conexão sobrava rodando sem uso. Agora só uma conexão sobe por vez e o que fica gravado é o estado final.
