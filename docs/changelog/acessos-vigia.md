### Vigia de acessos: a máquina registra quem entrou por SSH
#### Novo
- Preparar máquina ganhou o "Vigia de acessos": a própria máquina passa a registrar na auditoria do root quem entrou por SSH (como root, ou um admin numa box), com o nome vindo da chave que o super admin autorizou, e não do que o app de quem entrou diz.
- O vigia avisa quando aparece numa conta uma chave que ninguém autorizou pelo meu-bot, e tira a cópia que um admin autorizado deixar na própria conta para continuar entrando depois de revogado.
