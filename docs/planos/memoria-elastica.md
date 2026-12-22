# Memória adaptativa por usuário e o gargalo da máquina

Plano em andamento (21 dez 2026). Este arquivo é o registro do desenho e das decisões; o que entrar no código aponta
para cá. As fases 1 (medir), 2 (freio de conversas) e 3 (teto elástico, em simulação) estão feitas; a 4 é só desenho.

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

## Fase 3: teto elástico, só nas boxes marcadas pelo super admin (feita, entra em simulação)

O medidor (versão 2) ganhou o modo de agir, apenas sobre as boxes marcadas. As regras são a função pura `decidir` do
programa (`MEDIDOR_PY`, em `src/main/admin/medidor-core.ts`), testada em `scripts/tests/medidor-core.test.mjs`:

- **Faixa:** base (padrão 3072 MB) e máximo (padrão 10240 MB), em degraus de 1024 MB. Um degrau por box por minuto.
- **O extra é sempre sobra da máquina:** a subida só acontece se a memória própria de todos os usuários mais o degrau
  ficar até 85% do limite conjunto e ainda sobrarem 15% de memória disponível. Assim o uso real das boxes de teto fixo
  cabe com margem.
- **Sobe um degrau** com a box apertada em 2 leituras seguidas (memória própria a 70% do aperto, ou 10% do último
  minuto esperando memória), o teto abaixo do máximo e folga na máquina. Sem folga, o pedido é **negado** e fica no
  registro (no máximo um a cada 10 min por box).
- **Desce um degrau** com o teto acima do base e o uso dos últimos 30 min (percentil 95, com pelo menos 20 leituras e
  nenhuma espera por memória) abaixo da metade do degrau de baixo. Nunca abaixo do base.
- **Máquina apertada** (memória disponível abaixo de 10% ou usuários acima de 90% do limite conjunto): nenhuma elástica
  sobe, e a que está mais acima do base cede um degrau por minuto, até a folga voltar ou todas chegarem ao base. As de
  teto fixo não são tocadas.
- **Aplica** com o mesmo comando do painel, só a memória (`systemctl set-property user-<uid>.slice MemoryHigh=<90%>
  MemoryMax=<teto>`). O teto de verdade é a referência: mudado à mão no painel, a regra segue dele; fora da faixa,
  volta para dentro dela (registro `ajuste`).
- **Três modos por máquina:** simulação (o padrão: nada muda, o teto que a box teria fica em `elastico-estado.json` e o
  que ele faria em `elastico.csv`), ligado e desligado. Desligar ou tirar a marca deixa a box com o teto em que está.
- **Só o super admin** marca, desmarca e troca o modo (canais `admin:elastica-marcar` e `admin:elastica-modo`,
  recusados no processo principal para os outros, antes de qualquer comando na máquina). Essas ações vão para a
  auditoria do app (`usuarios.elastica`, `maquina.elastica-modo`). As mudanças que o serviço faz sozinho ficam no
  registro dele na máquina (`/var/lib/meu-bot-medidor/elastico.csv`: quando, box, de, para, tipo, modo, motivo) e a
  última aparece na linha do usuário, com o motivo.
- **Máquina pequena:** mais de 3 pedidos negados em 24 h viram aviso na linha da box.

O que mudou em relação ao desenho inicial, e por quê:

- O gatilho de subida era 85% do aperto e ficou em **70%**. O freio de conversas (fase 2) segura a conversa nova a 80%
  do aperto; com o gatilho acima disso, o freio seguraria as conversas antes de o teto subir, e a box elástica nunca
  cresceria. A descida passou de 60% para **50%** do degrau de baixo, para não voltar a subir logo depois de descer.
- As mudanças automáticas não vão para a auditoria do app (o serviço roda na máquina, sem o app aberto): ficam no
  registro da máquina e na tela. O aviso de máquina pequena é na tela, não por WhatsApp.

Só memória nesta fase; processador continua manual, mas medido.

## Fase 4: memória elástica como adicional pago (só o desenho)

- Um adicional no catálogo, pelo procedimento de `docs/MARKETPLACE.md` ("Quando o item é um adicional de outro app") e no
  molde de `docs/planos/recursos-pagos.md`: a licença do dono da box liga a marca elástica dela, com o máximo do plano.
- O aviso que o usuário de teto fixo recebe quando a box aperta passa a trazer o caminho da compra, como o aviso da
  cota de disco já traz o link de pagamento.

## Fica de fora

- Limite de uso das contas do Claude: é outro gargalo, tratado à mão.
- Teto elástico de processador e de disco: ficam medidos; a decisão vem depois, com os números.
