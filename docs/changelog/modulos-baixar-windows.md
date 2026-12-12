### Módulos no Windows: o download não trava mais numa pasta que o Windows não deixou apagar
#### Corrigido
- No Windows, os módulos podiam nunca baixar, com o erro "EPERM, Permission denied … .baixando". O app não conseguia apagar a pasta temporária do download (o git grava arquivos somente leitura, e o antivírus segura a pasta por instantes), e daí em diante toda tentativa parava nela. Agora ele solta o somente leitura e tenta de novo. Sem os módulos, o Claude Code do app não reconhecia pedidos como "permitir suporte".
