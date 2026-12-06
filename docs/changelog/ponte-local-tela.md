### Claude Code Compartilhado: o Claude trabalha numa pasta do seu Mac, e só nela
#### Novo
- Na lateral, no grupo "Agente", a linha "Este computador" liga o seu Mac à máquina compartilhada: você escolhe uma pasta, clica em ligar, e o Claude passa a ler, criar e alterar arquivos e rodar comandos dentro dela. O resto do computador fica fora do alcance dele.
- Antes de ligar, o app testa o isolamento a cada vez (tenta ler e gravar fora da pasta); se qualquer tentativa passar, a ponte não liga e a linha diz por quê.
- Desligar, ou fechar o app, corta o acesso na hora e encerra o que estiver rodando.
- O app recusa pastas perigosas: o computador inteiro, a sua pasta pessoal inteira, a Biblioteca, pastas escondidas como `.ssh` e as do sistema.
- Vale saber: quem administra a máquina compartilhada alcança o que estiver na pasta enquanto a ponte estiver ligada, e um arquivo com link duro dentro dela (o mesmo arquivo com outro nome fora) fica ao alcance do Claude. O app avisa quando a pasta tem arquivos assim.
- Se o macOS barrar o app numa pasta da Mesa, de Documentos ou de Transferências, a linha mostra o que fazer e um botão que abre os Ajustes no lugar certo.
- No Windows a linha avisa que a ponte ainda só existe no app para Mac.
