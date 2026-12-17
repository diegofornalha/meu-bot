### Login do Claude: cancelar encerra o login também na máquina
#### Corrigido
- Cancelar o login do Claude (ou fechar a janela dele) parava só a conexão deste computador: na máquina, o login seguia rodando, esperando um código que nunca viria, e os abandonados se acumulavam. Agora o cancelamento encerra o login na máquina, um login novo da mesma conta encerra a sobra do anterior, e todo login tem prazo: sai sozinho depois de 11 minutos.
