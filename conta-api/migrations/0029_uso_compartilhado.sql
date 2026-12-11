-- Quem pesa mais no limite das contas do Claude que os usuários de uma máquina dividem (o Claude Code Global da máquina
-- compartilhada). O intermediário do root mede por dia (backend-colima/claude-global-uso.js) e o provisionador manda os
-- totais de cada dia (POST /provisionador/uso). Só quantidades: tokens, pedidos e vezes no limite; nenhum conteúdo de
-- conversa. `usuario` é o usuário Linux na máquina; a conta dona dele sai de `acessos` na hora de ler. Só o super lê.
-- Cada envio traz os totais do dia inteiro e substitui o que havia daquele dia: repetir não duplica. Guarda 120 dias.
CREATE TABLE uso_compartilhado (
  maquina TEXT NOT NULL,            -- o alias da máquina ("meu-box-compartilhado")
  dia TEXT NOT NULL,                -- AAAA-MM-DD, no fuso de São Paulo
  usuario TEXT NOT NULL,            -- o usuário Linux ("box-c1")
  conta_claude TEXT NOT NULL,       -- a conta do root que atendeu ("padrao", "c-1a2b3c4d")
  modelo TEXT NOT NULL,             -- "claude-opus-5-5"
  pedidos INTEGER NOT NULL,         -- conversas atendidas
  entrada INTEGER NOT NULL,         -- tokens de entrada fora do cache
  cache_escrita INTEGER NOT NULL,   -- tokens gravados no cache
  cache_leitura INTEGER NOT NULL,   -- tokens lidos do cache
  saida INTEGER NOT NULL,           -- tokens de saída
  peso INTEGER NOT NULL,            -- estimativa do peso no limite (tokens na proporção dos preços públicos da API)
  PRIMARY KEY (maquina, dia, usuario, conta_claude, modelo)
);
CREATE INDEX uso_compartilhado_dia_idx ON uso_compartilhado(maquina, dia);

-- O que é do usuário no dia e não de um modelo: vezes que recebeu o limite, conversas que não deu para medir e a
-- última atividade. `recebido_em` diz quando a máquina mandou este dia pela última vez.
CREATE TABLE uso_compartilhado_dia (
  maquina TEXT NOT NULL,
  dia TEXT NOT NULL,
  usuario TEXT NOT NULL,
  limites INTEGER NOT NULL,
  sem_leitura INTEGER NOT NULL,
  ultima_em TEXT,
  recebido_em TEXT NOT NULL,
  PRIMARY KEY (maquina, dia, usuario)
);

-- As contas do Claude do root como a máquina as viu por último: é o limite que todos dividem.
CREATE TABLE uso_compartilhado_contas (
  maquina TEXT NOT NULL,
  conta_claude TEXT NOT NULL,
  rotulo TEXT,                      -- o nome que o admin deu à conta no rodízio (sem e-mail)
  sessao_pct INTEGER,               -- % da janela de 5 h
  semanal_pct INTEGER,              -- % da semana
  estado TEXT,                      -- ok | desconhecida | aviso | esgotada | bloqueada
  visto_em TEXT NOT NULL,
  PRIMARY KEY (maquina, conta_claude)
);
