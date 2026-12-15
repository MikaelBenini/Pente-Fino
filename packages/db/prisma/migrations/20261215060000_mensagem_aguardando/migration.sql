-- API oficial (ADR 0038): depois das 24 horas, a mensagem da equipe espera a resposta do cliente.
-- O valor novo fica numa migração só dele: o PostgreSQL não deixa usá-lo na mesma transação.
ALTER TYPE status_mensagem ADD VALUE IF NOT EXISTS 'aguardando' AFTER 'pendente';
