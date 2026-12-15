ALTER TABLE mensagem DROP CONSTRAINT mensagem_status_direcao;
ALTER TABLE mensagem
  ADD CONSTRAINT mensagem_status_direcao CHECK (
    (direcao = 'entrada' AND status IN ('recebida', 'descartada'))
    OR (direcao = 'saida' AND status IN ('pendente', 'aguardando', 'enviada', 'falhou', 'descartada'))
  );

-- As que esperam o cliente responder, procuradas a cada mensagem que chega.
CREATE INDEX mensagem_aguardando_idx ON mensagem (unidade_id, telefone) WHERE status = 'aguardando';
