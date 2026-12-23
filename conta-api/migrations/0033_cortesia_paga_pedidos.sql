-- Cortesia paga, o pedido que nasce no site: a pessoa digita o e-mail da conta dela em /cortesia e o site cria um
-- checkout só para ela na AbacatePay, com o nosso externalId (`ref`). O link de pagamento fixo que a página de vendas
-- usava não informa quem pagou (o aviso chega com `customer` vazio; provado na compra de teste de 23 dez 2026), então
-- quem liga o pagamento à pessoa é esta linha: o `checkout.completed` traz o `ref`, e o e-mail é o daqui.
-- Uma linha por clique em "Pagar"; pedido que ninguém pagou fica aqui sem efeito.
-- Aplique esta migração ANTES de publicar o Worker que lê a tabela.
CREATE TABLE cortesia_paga_pedidos (
  ref TEXT PRIMARY KEY,             -- o nosso externalId (mb_ + uuid)
  email TEXT NOT NULL,              -- o e-mail digitado na página, minúsculo: é a conta que recebe a cortesia
  produto TEXT NOT NULL,            -- o add-on da oferta (meu-bot-compartilhado)
  checkout_id TEXT,                 -- bill_… (null se a AbacatePay não respondeu)
  criado_em TEXT NOT NULL
);
CREATE INDEX cortesia_paga_pedidos_email ON cortesia_paga_pedidos (email, criado_em);
