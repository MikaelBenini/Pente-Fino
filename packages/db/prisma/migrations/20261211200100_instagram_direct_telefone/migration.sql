-- Instagram (ADR 0026), I2: a mensagem do Direct guarda o contato como "ig:" + o IGSID. O formato
-- de telefone continua valendo para o WhatsApp.
ALTER TABLE "mensagem" DROP CONSTRAINT mensagem_telefone_formato;
ALTER TABLE "mensagem"
  ADD CONSTRAINT mensagem_telefone_formato
    CHECK (telefone ~ '^\d{10,15}$' OR (canal = 'instagram' AND telefone ~ '^ig:\d{1,30}$'));
