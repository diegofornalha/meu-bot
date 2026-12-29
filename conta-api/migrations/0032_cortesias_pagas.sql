-- Cortesia paga: a compra avulsa de alguns dias de um add-on feita FORA do console, num link fixo da AbacatePay (a
-- página de vendas do Claude Code Compartilhado: 3 dias por R$ 3,00). O checkout não nasce aqui, então não traz o nosso
-- externalId: quem liga o pagamento à conta é o e-mail do checkout. Cada compra é uma linha; a cortesia entra na conta
-- desse e-mail na hora (webhook) ou, se a conta ainda não existe, no primeiro login com ele.
-- `estado`: pendente (paga, esperando a conta) | aplicada (virou a cortesia `cortesia_id`) | revisar (o admin decide:
-- valor abaixo, checkout sem e-mail, compra repetida ou conta que já paga o add-on; o porquê está em `detalhe`).
-- Aplique esta migração ANTES de publicar o Worker que lê a tabela.
CREATE TABLE cortesias_pagas (
  id TEXT PRIMARY KEY,              -- o id do evento da AbacatePay (log_…), igual em toda retentativa
  email TEXT NOT NULL,              -- o e-mail do checkout, minúsculo; '' quando o checkout veio sem
  produto TEXT NOT NULL,            -- o add-on que a compra libera (meu-bot-compartilhado)
  dias INTEGER NOT NULL,
  valor_centavos INTEGER NOT NULL,
  checkout_id TEXT,                 -- bill_…
  cliente TEXT,                     -- cust_…
  paga_em TEXT NOT NULL,
  estado TEXT NOT NULL,
  conta_id TEXT,
  cortesia_id TEXT,
  resolvida_em TEXT,
  detalhe TEXT
);
CREATE INDEX cortesias_pagas_email ON cortesias_pagas (email, estado);
CREATE INDEX cortesias_pagas_conta ON cortesias_pagas (conta_id, produto);
