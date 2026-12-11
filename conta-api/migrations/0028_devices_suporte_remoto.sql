-- "Permitir suporte" no app: a pessoa liga, e o app conta à conta por onde o suporte chega ao controle do app naquele
-- computador (a porta do túnel reverso na máquina dela e um token só desta sessão, de 2 h no máximo). Só o admin lê.
-- Uma linha por app daquele device; some ao desligar, ao vencer, com o device e com a conta.
CREATE TABLE devices_suporte_remoto (
  conta_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  app TEXT NOT NULL,               -- "meu-bot", "meu-bot-compartilhado"
  maquina TEXT NOT NULL,           -- a máquina (alias do ~/.ssh/config do app) onde a porta abre, em 127.0.0.1
  porta INTEGER NOT NULL,          -- a porta na máquina que chega ao controle do app
  token TEXT NOT NULL,             -- Bearer do controle do app, só desta sessão
  aberto_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  PRIMARY KEY (conta_id, device_id, app)
);
