-- Cortesia paga: os avisos do fim. Quem comprou os dias recebe dois recados no app (tabelas `recados`), criados pelo
-- site quando o app busca os recados da conta: um na véspera do fim e outro depois que a cortesia acaba, com o botão
-- de assinar. Cada coluna guarda o `fim` que já foi avisado: se o admin renova a cortesia (o fim muda), a véspera do
-- prazo novo avisa de novo; o mesmo fim nunca avisa duas vezes.
-- Aplique esta migração ANTES de publicar o Worker que lê as colunas.
ALTER TABLE cortesias_pagas ADD COLUMN avisada_vespera TEXT;
ALTER TABLE cortesias_pagas ADD COLUMN avisada_fim TEXT;
