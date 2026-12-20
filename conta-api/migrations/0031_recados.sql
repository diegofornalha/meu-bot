-- Recados do meu-bot: o admin escreve um aviso para uma conta (suporte) ou para um segmento (oferta), e o app da
-- pessoa busca em GET /conta/recados, mostra notificação e um cartão até ela dispensar. O segmento é resolvido na hora
-- do envio: cada conta que entra ganha uma linha em recados_entrega, que guarda quando chegou, foi dispensado ou clicado.
CREATE TABLE recados (
  id TEXT PRIMARY KEY,
  texto TEXT NOT NULL,
  botao_rotulo TEXT,
  botao_url TEXT,
  alvo_tipo TEXT NOT NULL,           -- conta | segmento
  alvo TEXT NOT NULL,                -- id da conta, ou o nome do segmento (com o parâmetro, se houver)
  criado_por TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  cancelado_em TEXT
);
CREATE TABLE recados_entrega (
  recado_id TEXT NOT NULL REFERENCES recados(id),
  conta_id TEXT NOT NULL REFERENCES contas(id),
  criado_em TEXT NOT NULL,
  entregue_em TEXT,
  dispensado_em TEXT,
  clicado_em TEXT,
  PRIMARY KEY (recado_id, conta_id)
);
CREATE INDEX recados_entrega_conta ON recados_entrega (conta_id);
-- 0 = a pessoa não quer recados de segmento (ofertas); recado só para ela (suporte) chega sempre.
ALTER TABLE contas ADD COLUMN recados_ofertas INTEGER NOT NULL DEFAULT 1;
