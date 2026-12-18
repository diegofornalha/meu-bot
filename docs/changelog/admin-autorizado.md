### Admin só entra nas boxes que o super admin autorizar
#### Novo
- meu-bot-admin-gestao, aba Usuários: o cartão "Quem entra" mostra as chaves que abrem cada conta da máquina (root incluído) e de quem é cada uma: você, um admin, o cliente ou uma chave desconhecida. Avisa quando alguma chave que não é sua entra como root.
- O super admin autoriza e revoga cada admin por box, tira uma chave desconhecida e copia o código de acesso da box para mandar ao admin autorizado. A autorização fica num arquivo da máquina que a box não consegue mudar; revogar vale para as próximas entradas.
- Preparar máquina ganhou o item opcional "SSH só por chave", que desliga a senha no SSH da máquina.
#### Mudou
- A chave que o meu-bot-admin põe numa conta passa a levar o nome do admin, e o registro de auditoria dessa ação mostra a impressão digital da chave.
