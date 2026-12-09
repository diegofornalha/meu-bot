### Máquina compartilhada: o provisionador cria a box de quem tem direito
#### Novo
- Serviço novo para a máquina compartilhada (roda como root, a cada minuto): lê os pedidos de acesso na conta, cria uma box por conta com as chaves da pessoa, os tetos de RAM e CPU, o "sempre ligado" e o Claude Code Global, e devolve à conta os dados para o app conectar. Sem vaga, responde "máquina cheia".
- Quem perde o direito tem a box suspensa (a conta expira e as sessões caem), sem apagar nada; voltando o direito, ela é reativada.
- Instalação pelo terminal, enquanto o meu-bot-admin não tem o botão: `node scripts/provisionador-instalar.mjs`.
