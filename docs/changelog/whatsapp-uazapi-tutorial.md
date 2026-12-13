### WhatsApp pela UAZAPI: tutorial 21 para configurar pelo app
#### Novo
- Tutorial 21, "WhatsApp pela UAZAPI", nas máquinas em que o Hermes usa a UAZAPI: confere e troca o servidor e o token da instância, conecta o número por QR ou por código, desconecta, e mostra se as mensagens estão chegando (religa a entrega e troca o endereço público). O token fica só na máquina.
- No WhatsApp dessas máquinas, o botão "Configurar a UAZAPI" abre o tutorial.
#### Corrigido
- O endereço do servidor da UAZAPI agora precisa ser `https://`: antes o app aceitava `http://` e o token ia sem proteção.
