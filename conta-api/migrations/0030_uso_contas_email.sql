-- Uso do compartilhado: a conta do Claude do root passa a vir com o número fixo do rodízio ("Conta 4", o mesmo que o
-- app mostra), se está ligada nele e o e-mail da conta. Só o super admin lê (GET /admin/uso-compartilhado). Os três
-- ficam nulos enquanto a máquina não os manda (provisionador de antes).
ALTER TABLE uso_compartilhado_contas ADD COLUMN numero INTEGER;
ALTER TABLE uso_compartilhado_contas ADD COLUMN email TEXT;
ALTER TABLE uso_compartilhado_contas ADD COLUMN ativa INTEGER;      -- 1 ligada no rodízio | 0 desligada pelo admin
