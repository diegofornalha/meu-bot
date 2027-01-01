# Produto: para quem é cada máquina do meu-bot

> Decisão de produto (28 out 2026). O diário técnico fica em [GUIA.md](GUIA.md) e o mapa do código em
> [ARQUITETURA.md](ARQUITETURA.md). Este arquivo diz **para quem** é cada coisa e **por quê**; quando o código e este
> texto discordarem, atualize os dois.

## O que somos, o que não somos e a quem cada produto atende

> Diretriz do dono (19 dez 2026). Com estes conceitos claros fica mais fácil dizer até onde a nossa solução vai e o que
> ainda precisa mudar no app; a lista do que ainda não segue a diretriz está no fim da seção.

**De onde viemos.** O agentesgrok nasceu do REA (a engenharia reversa do Grok Bot, contada em
[guia/historia.md](guia/historia.md)). O que nos fez construir outro caminho: num serviço de agente ou de bot alugado,
quem para de pagar perde tudo. Aqui não. O agente roda na máquina da pessoa, e o que ela construiu (skills, dados,
módulos) continua dela. Quem deixa de pagar um adicional perde a página dele no app, não o que está na máquina, e a
página volta quando o adicional volta.

**Uma base, dois produtos, dois públicos.** O meu-bot e o Claude Code Compartilhado dividem a mesma infraestrutura e o
mesmo jeito de desenvolver (o Compartilhado é o meu-bot com uma ficha `produto.json`, [guia/derivados.md](guia/derivados.md)),
mas não são o mesmo produto:

| | **meu-bot** | **Claude Code Compartilhado** |
|---|---|---|
| O que é | O instalador de agentes: a pessoa escolhe e instala o Hermes ou o OpenClaw | O acesso aos tokens do Claude divididos entre os participantes, numa máquina pronta |
| O que não é | Não tem os tokens compartilhados | Não oferece agentes: não instala Hermes nem OpenClaw |
| Como começa | Pelo seletor, com várias opções de máquina e de agente | Sem seletor: o app prepara a máquina e abre para a pessoa usar |
| Para quem | Quem quer um agente próprio (Hermes ou OpenClaw) | Quem quer usar os tokens compartilhados, na dinâmica do rodízio de contas que já funciona |
| O que aparece | O Free e os adicionais, abaixo | O que a ficha do app deixa (`semPaginas`) |

**Os apps que existem: cinco, em três grupos** (decisão do dono, 29 dez 2026). O app já é modular o bastante para um
módulo não precisar de app próprio. App novo só nasce quando é um produto; o resto entra pela página Módulos ou como
adicional.

**O que se instala segue um protocolo com nome: o MBP** (meu-bot-protocol, decisão do dono em 31 dez 2026). Módulo e
adicional moram em `github.com/meu-bot-modulos`, entram pelo link e seguem a mesma regra na tela: o que está "Ligado"
tem Desligar, o que está "Desligado" tem Ligar, e desligar nunca apaga o que é da pessoa. O código é aberto; quem tem
cada recurso pago é a licença da conta, do lado do app (`docs/guia/modulos.md`, "Contrato do `modulos.json`").

| Grupo | App | O que é |
|---|---|---|
| Produtos | `meu-bot` | O instalador de agentes (acima) |
| | `meu-bot-compartilhado` | O Claude Code Compartilhado (acima) |
| | `meu-bot-video` | O estúdio de vídeos: os módulos de vídeo numa página só, rodando neste computador |
| Administração | `meu-bot-admin-gestao` | Suporte, licenças, espelho das máquinas e auditoria |
| | `meu-bot-admin-mac` | As contas deste Mac |

- Cada um dos três produtos tem o canal de teste dele (`-staging`), instalado ao lado do estável. Canal de teste não é
  outro app.
- O Vídeos é app, e não só módulo, porque os módulos dele rodam neste computador: em Este Mac o meu-bot comum não lista
  produto de módulos pela licença (só "Meus módulos"), e o app do produto abre direto na página dele.
- **Aposentados:** `meu-bot-crm` (fundido no meu-bot), `meu-bot-finance-staging` (virou o módulo Finanças, 21
  nov), `meu-bot-diego-staging` (os Módulos do Diego entram pela licença em qualquer app, 29 dez) e
  `meu-bot-inspector-staging` (o Inspector virou módulo do próprio meu-bot, que entra pelo link em Módulos › Meus
  módulos, 29 dez). Os nomes seguem na lista da auditoria (`src/main/auditoria/auditoria-core.ts`) só para as linhas antigas do
  registro continuarem legíveis.
- A tabela do core não tem mais derivado antigo. O Inspector não coube no contrato de módulo de repositório (a página
  de um módulo não fala com o app, e ele precisa da chave do controle externo deste computador), então é um módulo do
  app (`src/shared/inspector-modulo.ts`), incluído no Controle externo (MCP). Não tem cartão: quem o quer importa pelo
  link o módulo de repositório dele, que só diz em que máquina a página vale, e o vê em Módulos › Meus módulos
  ([guia/modulos.md](guia/modulos.md) › "Instalar antes do recurso").

**O Free do meu-bot é curto de propósito.** Quem chega vê só o que resolve o começo: os **Tutoriais**, os **Módulos** e
a **instalação do agente** (Hermes ou OpenClaw); o Terminal fica, porque o login do Claude Code passa por ele. O
**Acervo**, a **Conta Google**, o **E-mail**, o **Computador** e o **Navegador** são adicionais: a página só existe na
janela de quem tem o adicional dela ou o Pro, que libera as cinco. Quem não comprou não vê a página em lugar nenhum
(lateral, paleta, aba fixada). O super admin vê todas. No Claude Code Compartilhado, cuja ficha tira essas páginas, o
Navegador e o Acervo voltam do mesmo jeito, com o adicional deles ou o Pro. No código: `src/shared/paginas-de-adicional.ts`; o desenho dos
adicionais e os preços estão em [planos/recursos-pagos.md](planos/recursos-pagos.md).

**Customizar é pelos módulos.** O que foge do básico entra como módulo, ligado um a um na página Módulos, e não como
tela fixa do app. O que é módulo, os dois tipos (de repositório e do app) e quem libera cada um estão em
[guia/modulos.md](guia/modulos.md). A dinâmica do Marketplace:

- a pessoa **instala e testa** o módulo;
- para **continuar usando, paga**, e é esse pagamento que garante o **suporte**. É por isso que, no Compartilhado, quando
  a pessoa escreve "permitir suporte" na conversa, conseguimos entrar e ajudar de fato;
- quem cria os próprios módulos pode **deixá-los de graça** no Marketplace ou **vendê-los com suporte**.

**O que o app ainda não segue** (19 dez 2026; cada item vira cartão no quadro):

1. O Acervo (`meu-bot-acervo`, R$ 97/mês) está à venda só no staging: na produção ele entra depois da compra de teste; até lá, vem por cortesia ou com o Pro.
2. Não existe "instalar e testar" por módulo: o período de teste é só o do Pro, na conta.
3. O Marketplace vende só o catálogo da casa: ainda não há como outra pessoa publicar um módulo, de graça ou com suporte.
4. As dicas das linhas da lateral ainda dizem "(plano Pro)", e não o adicional.
5. O controle externo (`pagina_abrir`) não avisa quando a página pedida não existe para aquela licença: só não abre.

## O meu-bot é agnóstico

O meu-bot é **um app e um instalador só**, que não se prende a um agente nem a um gateway de WhatsApp. Ele detecta o
que cada máquina roda e se adapta pelo que ela sabe fazer (a tabela `capacidadesDe`, em
`src/main/whatsapp/whatsapp-capacidades.ts`), nunca pelo nome do framework:
- **Gateways de WhatsApp intercambiáveis:** OpenClaw, Hermes e PicoClaw hoje; a API oficial da Meta (`cloud-api`)
  planejada como quarta opção. A pessoa escolhe em "Escolha o agente" e pode trocar depois.
- **Modelos intercambiáveis:** no produto base, só o Claude Code, com rodízio de contas, configurado no backend do
  meu-bot. Outro motor de IA entra pelo modo grátis (`ollama-local`) ou por um módulo com licença (o Grok, da xAI, é o
  complemento `meu-bot-grok`), e o de módulo só serve de reserva do Claude se a opção do módulo estiver ligada
  (`docs/guia/modulos.md` › "Motor de IA trazido por módulo").
- **Máquinas intercambiáveis:** VPS, VM local (Colima), TV box Android (FlowBox/Termux com PicoClaw) ou este Mac.

As camadas abaixo são **escolhas de produto** (que gateway e que máquina oferecer a que público), não limites do código:
o mesmo meu-bot instala e opera as duas. Regra para o código: recurso novo entra pela tabela de capacidades, e a tela
explica o que um gateway não tem, em vez de supor um framework.

## As duas camadas

| | **Essencial** (máquina Hermes) | **Evolução** (máquinas OpenClaw) |
|---|---|---|
| Para quem | Leigos, menos exigentes: querem o agente respondendo no WhatsApp e pouca configuração | Quem paga para evoluir o agente: grupos, CRM, voz, automações, ajustes finos |
| Gateway do WhatsApp | Hermes (Python + bridge Baileys), agente pelo backend do meu-bot (modelo `whatsapp`) | OpenClaw (runtime próprio chamando o Claude Code) |
| Máquina hoje | `meu-root` (32 GB de RAM, 8 núcleos), um usuário de login por cliente | `agente-root` e outras (2 GB+ por número) |
| Custo por número (medido) | ~0,8 GB (Hermes 0,32 + bridge 0,12 + backend 0,05 + Claude 0,3 quando roda) | ~1,5 a 1,8 GB (OpenClaw com o Claude dentro) |
| O que só ela tem hoje | Desenho mais limpo: política, fallback, rodízio de contas e registro num lugar só (o backend) | Trava por remetente (`toolsBySender`), guarda (anti-loop entre bots), CRM ligado às conversas, voz "sempre" com escolha de voz, grupos completos |

Medição de 28 out, foto de um momento (o Claude sobe e desce a cada mensagem): na mesma memória cabem uns 2 a 3
números Hermes para cada OpenClaw.

## O que falta para abrir a camada Essencial a clientes

Na ordem de prioridade. Sem os dois primeiros, a `meu-root` não deve atender desconhecidos.

1. **Trava por remetente no backend.** O perfil `whatsapp` roda sem pedir permissão e só tem o nível global do tutorial
   7: um desconhecido pode pedir para ler arquivos ou rodar comandos na conta. Fazer o perfil `whatsapp-cliente`
   (dono livre; os outros sem comandos, arquivos e navegador, como o `toolsBySender` do OpenClaw). Serve também à API
   oficial.
2. **Anti-loop no backend.** Sem a guarda, um número que cair em conversa com outro robô fica respondendo sem parar
   (gasta Claude e é o comportamento que leva a ban). Mínimo: pausar o contato depois de N trocas rápidas.
3. **Conferir se o Hermes manda o id da conversa** (`X-Conversation-Id`) ao backend; sem ele, cada mensagem chega com o
   histórico achatado em vez de retomar a sessão.

## Risco de ban: quem carrega e o que fazer

- Hermes, OpenClaw e PicoClaw usam o protocolo do WhatsApp Web (**não oficial**). Na camada Essencial, o cliente é quem
  menos sabe se proteger e quem mais sofre ao perder o número.
- **Caminho oficial:** gateway `cloud-api` (WhatsApp Business Platform da Meta), planejado como quarta opção em
  "Escolha o agente", parte do Pro. Primeiro corte: cada cliente usa a própria conta da Meta; mensagens chegam por
  Cloudflare Tunnel na máquina. Depois, para leigos, o "Conectar com o Facebook" (Tech Provider / Embedded Signup),
  porque configurar a Meta sozinho é difícil para eles.
- **IP:** dezenas de números no mesmo IP aumentam a desconfiança, mas o comportamento pesa mais (falar com quem não salvou
  o número, volume, repetição, número novo). Para a camada Essencial: espalhar os números entre mais de uma VPS. O "IP
  pelo computador" (WhatsApp saindo pela internet do Mac da pessoa) só serve a quem deixa o Mac ligado: não é para leigos.
- Crescer aos poucos (10, depois 20…) e registrar quais números caem e quando.

## Como cada máquina é operada

- Clientes da camada Essencial são **usuários de login** na `meu-root`, criados na aba "Usuários" do meu-bot-admin: já
  entram nos seletores do meu-bot e do admin e nascem com tetos (2 GB de RAM, 200% de CPU), então um cliente não derruba
  os vizinhos. Ver [guia/suporte-admin.md](guia/suporte-admin.md).
- Máquinas OpenClaw: menos números por máquina e folga de memória; com 8 GB e sem swap a `agente-root` já está no limite
  com três (ligar a swap pela aba Usuários é a proteção imediata).
