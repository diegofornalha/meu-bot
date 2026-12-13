### Controle externo (MCP): cada app mostra só as ferramentas que tem
#### Melhorado
- O controle externo passou a mostrar ao Claude Code e ao Cursor só as ferramentas que o app tem. Num app sem o Navegador, as do Navegador não aparecem mais; num app que abre numa máquina só, abrir a janela não pede o nome da máquina; e as páginas oferecidas são só as do app.
- Em Configurações › Controle externo, a explicação fala só do que o app tem (não cita mais o Navegador nem o WhatsApp num app que não os tem).
#### Corrigido
- Pedir ao app, pelo controle externo, uma ferramenta que ele não tem demorava de 15 a 20 segundos e terminava com um motivo errado. Agora a resposta vem na hora, com o motivo certo.
- Dividir a tela pelo controle externo com uma página que o app não tem não fazia nada e respondia que deu certo. Agora é recusado.
- O retrato do app (ferramenta `estado`) consultava o WhatsApp, o modo grátis e a Conta Google mesmo no app que não os tem.
- A ferramenta `app` listava "local" como máquina também no Windows, e as máquinas do `~/.ssh/config` num app que só abre uma.
