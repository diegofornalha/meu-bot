-- O diagnóstico que o app de um computador envia (POST /conta/devices/:id/diagnostico): versão, sistema, em que passo
-- o preparo do "Este Windows" parou e os últimos erros. É o que o admin lê quando não alcança o computador por SSH.
-- Só o último de cada app naquele device; some com o device, com a conta e quando a pessoa desliga os dados de uso.
CREATE TABLE devices_diagnostico (
  conta_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  app TEXT NOT NULL,               -- "meu-bot", "meu-bot-staging"
  recebido_em TEXT NOT NULL,
  versao TEXT NOT NULL,
  wsl_estado TEXT,                 -- estado do "Este Windows" (sem-wsl ... pronto); NULL fora do Windows
  preparo_ok INTEGER,              -- 1/0 = o último preparo terminou bem/mal; NULL = nunca rodou
  erros INTEGER NOT NULL,          -- quantas linhas de erro vieram (o resumo da lista do admin)
  corpo TEXT NOT NULL,             -- o diagnóstico saneado, em JSON (diagnostico-core.ts)
  PRIMARY KEY (conta_id, device_id, app)
);
