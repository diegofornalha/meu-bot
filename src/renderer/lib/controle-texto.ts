/**
 * Os textos da seção Configurações › Controle externo (MCP), conforme o que o app tem: num app sem o Navegador ou sem
 * o WhatsApp do agente (a ficha os tirou, shared/sem-paginas.ts), a explicação não fala deles. Com tudo, é o texto que
 * já está no index.html (o teste confere que os dois não se separam). Puro: testável com node --test.
 */
export interface OQueOAppTem { navegador: boolean; whatsapp: boolean }

export function textosDoControle(t: OQueOAppTem): { oQue: string; rotuloExecucao: string; execucao: string } {
  return {
    oQue: `Um cliente MCP rodando neste computador (Claude Code, Cursor…) passa a ver e usar o app: abre janelas e páginas, lê os terminais${t.navegador ? " e as abas do Navegador" : ""}, clica, tira print e troca o tema. Só aceita conexões deste próprio computador, e cada ação aparece no app com o selo de quem a fez. Para o agente usar serviços de fora (Notion, Linear, Sentry…), o caminho é outro: o módulo Conexões.`,
    rotuloExecucao: `Executar comandos e código, e agir na interface do app (digitar no terminal, ${t.navegador ? "JavaScript nas páginas, " : ""}clicar e digitar no app, mandar mensagem ao agente)`,
    execucao: `Desligado, o cliente só lê, navega${t.navegador ? ", clica nas páginas do Navegador" : ""} e abre coisas. Ligado, ele também roda comandos no seu terminal, ${t.navegador ? "JavaScript nas páginas em que você já está logado, " : ""}clica, digita e tecla na própria interface do app, roda os comandos da paleta e manda mensagem ao agente (${t.whatsapp ? "desconectar o WhatsApp, " : ""}sair da conta…), como você faria.`,
  };
}
