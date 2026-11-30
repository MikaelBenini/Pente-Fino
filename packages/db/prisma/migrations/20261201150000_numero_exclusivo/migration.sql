-- Relatório de testes em produção (30/11/2026): o mesmo número de WhatsApp conectado em dois
-- negócios mostrava as conversas nos dois. O número fica exclusivo: conectado numa unidade, outra
-- (desta ou de outra conta) não conecta o mesmo. Por cima do isolamento por conta, mas só "sim ou
-- não": não diz onde o número está.
CREATE FUNCTION numero_conectado_em_outra_unidade(p_variantes text[], p_unidade uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM bot_conexao
      WHERE numero = ANY (p_variantes) AND status = 'conectado' AND unidade_id <> p_unidade
    )
  $$;
REVOKE ALL ON FUNCTION numero_conectado_em_outra_unidade(text[], uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION numero_conectado_em_outra_unidade(text[], uuid) TO pente_fino_aplicacao;

ALTER TABLE "bot_conexao" ADD COLUMN "numero_em_uso_em" TIMESTAMPTZ(3);
