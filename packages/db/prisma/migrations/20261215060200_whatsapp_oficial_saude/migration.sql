-- O que a Meta diz do número (limite diário, qualidade, empresa verificada): mostra o limite no
-- painel e só oferece a tela de agendamento a quem a Meta deixa publicar.
ALTER TABLE whatsapp_oficial ADD COLUMN saude jsonb NOT NULL DEFAULT '{}';
ALTER TABLE whatsapp_oficial ADD COLUMN saude_em timestamptz(3);
