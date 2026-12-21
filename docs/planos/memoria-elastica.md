# Memória adaptativa por usuário e o gargalo da máquina

Plano em andamento (21 dez 2026). Este arquivo é o registro do desenho e das decisões; o que entrar no código aponta
para cá. A fase 1 (medir) está feita; as outras seguem na ordem.

## De onde veio

Em 21 dez 2026 uma máquina com 8 usuários travou com 9 a 10 conversas de um usuário só: o teto de RAM dele era 3 GB, a
espera por memória foi a 99% e nem o SSH respondia. O teto foi subido à mão e o trabalho voltou. Com mais usuários
chegando, o ajuste à mão não escala: a memória precisa acompanhar a demanda sozinha, e é preciso ver com números onde
está o gargalo.

O que a leitura daquela máquina mostrou:

- Os tetos somavam 33,8 GB num limite conjunto (`user.slice`) de 28,9 GB; o uso real (memória própria) era 5,4 GB.
- **Teto não é reserva.** A memória que um usuário não usa continua livre para os outros. Por isso o gargalo se mede
  pelo uso real, não pela soma dos tetos; e baixar um teto não "libera" nada, só devolve a ele o papel de freio.
- Uma conversa do agente custa de 250 a 440 MB; 11 conversas usam cerca de 3,1 GB.

## Decisões do dono

- O teto de RAM muda **sozinho, dentro de uma faixa** (base e máximo).
- **O adaptativo vale só para o super admin**, e o sistema distingue o super admin dos outros. Os outros usuários ficam
  com teto fixo; mais adiante poderão comprar essa disponibilidade.
- Quando a máquina inteira aperta, quem está acima do base **cede por igual** e volta a ele, começando por quem mais
  passou. Ninguém fica abaixo do base.

## Desenho

Dois níveis de adaptação, cada um resolvendo uma coisa, sobre uma base comum de medidas:

| Nível | Quem age | O que adapta | Protege contra |
|---|---|---|---|
| Dentro da box | o backend do usuário | quantas conversas começam | o usuário travar a própria box |
| Entre as boxes | serviço de root na máquina | o teto das boxes elásticas, na faixa | o super admin esperar por um clique; a máquina toda apertar |

Quem recebe o quê:

| | Super admin | Outros usuários |
|---|---|---|
| Medidas e histórico | medido | medido (é o que mostra o gargalo) |
| Bloco Gargalo e histórico na tela | vê | não vê (como a Auditoria) |
| Freio de conversas (fase 2) | sim | sim: é proteção, não benefício |
| Teto elástico (fase 3) | sim | não: teto fixo; quando aperta, o aviso ao dono e a sugestão no painel de hoje |
| Marcar uma box como elástica | só ele | não |

A marca "elástica" é por box, gravada na máquina (`/etc/meu-bot/memoria-elastica.json`, só do root) e mudada só pela janela do
super admin (`isSuperAdmin()`, a mesma trava da Auditoria). Nasce desligada em toda box. A venda (fase 4) liga a mesma
marca pela licença, sem mudar o serviço.

## Fase 1: histórico e bloco Gargalo (feita)

- **Medidor de recursos**, serviço de root `meu-bot-medidor` (`src/main/admin/medidor-core.ts`, no molde do vigia de
  acessos): a cada minuto, uma linha por usuário e uma da máquina em `/var/lib/meu-bot-medidor/AAAA-MM-DD.csv`,
  guardadas por 30 dias. Só mede. Entra pelo item "Medidor de recursos" do Preparar máquina.
- **Na aba Usuários, só para o super admin:** o bloco "Gargalo" (qual recurso aperta primeiro, com que folga, e quantos
  usuários como os de hoje ainda cabem) e, na coluna RAM de cada usuário, a memória hora a hora das últimas 24 h contra
  o aperto. O resumo é calculado na máquina (`medidor.py --resumo`); o painel não baixa o CSV.
- O bloco "Boxes" continua com a conta pelo teto padrão (`capacidadeDe`); as duas contas ficam lado a lado.

## Fase 2: freio de conversas no backend

Quando a box não tem folga, a conversa nova espera na fila com aviso, em vez de começar e travar todas.

- `backend-colima/saude-maquina.js`: função pura `folgaParaConversa(box, opts)`. Sem folga com a memória própria acima
  de 80% do aperto ou a espera por memória acima de 10%. Box sem teto ou sem leitura: sempre há folga.
- `backend-colima/server.js`, na entrada de uma resposta nova: sem folga, a resposta aguarda e a conversa mostra "Sua
  box está no limite de memória: esta conversa começa quando outra terminar". Depois de 15 min, erro claro. Conversa em
  andamento nunca é interrompida.
- `/health` informa quantas esperam; o histórico e o bloco Gargalo mostram essa fila.

## Fase 3: teto elástico, só nas boxes marcadas pelo super admin

O medidor ganha o modo de agir, apenas sobre as boxes marcadas. Regras numa função pura, testada:

- **Faixa:** base (padrão 3072 MB) e máximo (padrão 10240 MB), em degraus de 1024 MB.
- **O extra é sempre sobra da máquina:** a subida só acontece se ainda couber o uso real de todas as boxes de teto fixo,
  com margem.
- **Sobe um degrau** com a box apertada em 2 leituras seguidas, o teto abaixo do máximo e folga na máquina (memória
  própria de todos mais o degrau até 85% do limite conjunto, e 15% de memória disponível).
- **Desce um degrau** com o teto acima do base e o uso dos últimos 30 min cabendo com folga no degrau de baixo (p95
  abaixo de 60% dele). Nunca abaixo do base.
- **Máquina apertada** (memória disponível abaixo de 10% ou usuários acima de 90% do limite conjunto): nenhuma elástica
  sobe; as que estão acima do base descem um degrau por minuto, começando por quem mais passou. As de teto fixo não são
  tocadas.
- Aplica com o mesmo comando do painel (`recursosSh`). Cada mudança vai para a auditoria e aparece na linha do usuário.
- Entra em modo de simulação: por alguns dias só registra o que faria; liga de verdade por um interruptor no painel.
- Aviso ao admin quando a subida é negada por falta de folga da máquina mais de 3 vezes num dia: a máquina ficou
  pequena.

Só memória nesta fase; processador continua manual, mas medido.

## Fase 4: memória elástica como adicional pago (só o desenho)

- Um adicional no catálogo, pelo procedimento de `docs/MARKETPLACE.md` ("Quando o item é um adicional de outro app") e no
  molde de `docs/planos/recursos-pagos.md`: a licença do dono da box liga a marca elástica dela, com o máximo do plano.
- O aviso que o usuário de teto fixo recebe quando a box aperta passa a trazer o caminho da compra, como o aviso da
  cota de disco já traz o link de pagamento.

## Fica de fora

- Limite de uso das contas do Claude: é outro gargalo, tratado à mão.
- Teto elástico de processador e de disco: ficam medidos; a decisão vem depois, com os números.
