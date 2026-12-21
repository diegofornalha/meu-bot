### Admin: memória elástica, o teto de RAM que acompanha o uso (só o super admin)
#### Novo
- O super admin pode marcar uma box como "elástica" na aba Usuários, com uma faixa (de 3072 a 10240 MB, por padrão): o teto de RAM dela sobe um degrau de 1 GB quando a memória aperta e a máquina tem folga, desce quando o uso cai e cede quando a máquina inteira aperta. Nunca fica abaixo do base. Os outros usuários continuam com teto fixo.
- Começa em modo de simulação: nada muda na máquina, e a linha da box mostra o que o teto faria ("simulação: o teto seria 5120 MB"). Depois de conferir, "Ligar de verdade" passa a aplicar; dá para voltar à simulação ou desligar.
- A linha da box mostra a última mudança com o motivo, e avisa quando a máquina negou a subida mais de 3 vezes em 24 horas: é o sinal de que ela ficou pequena para os usuários que tem.
- "Preparar máquina" mostra o Medidor de recursos como "falta" até a máquina receber a versão nova dele.
