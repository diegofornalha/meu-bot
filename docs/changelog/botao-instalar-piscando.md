### Seletor: instalação com barra de progresso, e o botão de instalar pisca
#### Melhorado
- Instalar o backend, o Claude Code e os outros itens do seletor agora mostra uma barra com a porcentagem e o tempo decorrido. A porcentagem é uma estimativa (o instalador não informa quanto falta) e só chega a 100% quando ele termina.
- Quando a máquina escolhida ainda precisa de instalação, o botão "Instalar backend" (e os equivalentes, como "Instalar Claude Code") pisca, para ficar claro que é ali que se clica.
- Enquanto o app instala sozinho na sua máquina, o aviso deixa de aparecer em vermelho, como se fosse erro, e o botão de instalar dá lugar à barra.
#### Corrigido
- "O backend não instalou: instalador saiu com código 127": clicar em "Instalar backend" enquanto o app já instalava sozinho rodava duas instalações na mesma pasta, e uma derrubava a outra. Agora há uma instalação por máquina de cada vez; quem clica acompanha a que já está em andamento.
