-- Acesso de uma conta a uma máquina que um app abre direto (maquinaFixa, como a do Claude Code Compartilhado).
-- O app da pessoa gera uma chave SSH no computador dela e manda a parte pública (POST /conta/acesso). Quando a conta
-- tem direito, o provisionador da máquina (serviço root, com o PROVISIONADOR_TOKEN) cria o usuário Linux dela, grava a
-- chave no authorized_keys e devolve aqui o endereço, a porta, o usuário e a chave do host, que o app lê para montar o
-- alias no ~/.ssh/config. Uma linha por conta e máquina: a conta tem um usuário só na máquina, com uma chave por device.
CREATE TABLE acessos (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  maquina TEXT NOT NULL,            -- o alias da ficha do app ("meu-box-compartilhado")
  estado TEXT NOT NULL,             -- pedido | pronto | sem-vaga | suspenso
  usuario TEXT,                     -- o usuário Linux da conta na máquina ("box-7"), escolhido pelo provisionador
  endereco TEXT,                    -- o endereço público da máquina, como o provisionador o conhece
  porta INTEGER,                    -- a porta do SSH
  porta_backend INTEGER,            -- a porta do backend do meu-bot reservada para este usuário
  chave_host TEXT,                  -- a chave pública do host ("ssh-ed25519 AAAA..."), que o app fixa no known_hosts
  sem_direito_desde TEXT,           -- quando a conta deixou de ter direito (a carência antes de suspender conta daqui)
  motivo TEXT,                      -- o último recado do provisionador (sem vaga, erro)
  direito INTEGER,                  -- 1 ou 0: se a conta tinha direito na última conferência do provisionador; NULL = ainda não conferido
  conferido_em TEXT,                -- quando o provisionador conferiu este acesso pela última vez (o rodízio começa pelo mais antigo)
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  pronto_em TEXT,
  suspenso_em TEXT
);
CREATE UNIQUE INDEX acessos_conta_maquina ON acessos(conta_id, maquina);
CREATE INDEX acessos_maquina ON acessos(maquina, conferido_em);
-- Um usuário Linux é de uma conta só: se o provisionador devolver o usuário de outra, a gravação falha.
CREATE UNIQUE INDEX acessos_maquina_usuario ON acessos(maquina, usuario) WHERE usuario IS NOT NULL;

-- A chave pública de cada computador da conta para aquele acesso. `aplicada_em` é quando o provisionador a gravou na
-- máquina: só então o app daquele computador recebe os dados para conectar.
CREATE TABLE acessos_chaves (
  acesso_id TEXT NOT NULL REFERENCES acessos(id),
  conta_id TEXT NOT NULL REFERENCES contas(id),
  device_id TEXT NOT NULL,
  app TEXT,                         -- o app que pediu ("meu-bot-compartilhado-staging")
  chave TEXT NOT NULL,              -- "ssh-ed25519 AAAA..." sem comentário
  criada_em TEXT NOT NULL,
  aplicada_em TEXT,
  PRIMARY KEY (acesso_id, device_id)
);
