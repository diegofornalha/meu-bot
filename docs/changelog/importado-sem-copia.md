### Módulos: o que outro computador instalou continua valendo num computador sem o git
#### Corrigido
- Abrir a página Módulos de uma máquina num computador sem o git, ou sem conexão com o GitHub, fazia o app dar por desligados os módulos que outro computador tinha instalado nela: a Fila de mensagens e o Tema pelo chat paravam de valer naquela máquina até o app lê-la de novo. Agora eles seguem valendo pelo que a máquina diz.
- No mesmo caso, se nenhuma outra máquina tinha o módulo, o Inspector parava e o Acesso pela web era desligado, e era preciso permitir o acesso de novo. Agora nenhum dos dois é desligado.
- O cartão de cada um dizia "Falta instalar" e oferecia instalar de novo o que já estava instalado, e "Meus módulos" dizia que a máquina não tinha nenhum módulo importado. Agora o cartão fica com o que o app já sabia, e "Meus módulos" diz quantos módulos da máquina este computador não conseguiu mostrar, com o motivo de cada um logo acima.
