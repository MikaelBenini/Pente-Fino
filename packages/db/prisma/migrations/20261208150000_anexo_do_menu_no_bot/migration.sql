-- Foto ou PDF junto da resposta da opção do menu (ADR 0025, etapa 3). O PDF sai como documento,
-- com o nome que o dono deu; a foto usa o foto_id de sempre.
ALTER TABLE mensagem ADD COLUMN arquivo_nome TEXT;
