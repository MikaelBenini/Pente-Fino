-- Contas do mesmo dono agrupadas na administração (04/12/2026): plataforma_contas() compara o
-- e-mail do dono entre contas, mas usuario não tinha a leitura da plataforma (as outras tabelas
-- que a função lê já tinham), e o agrupamento nunca acontecia. A função só devolve o grupo_id,
-- nunca o e-mail. Mesmo padrão de 20261109020000_plataforma_metricas.
DO $$
BEGIN
  EXECUTE format(
    'CREATE POLICY plataforma_leitura ON usuario FOR SELECT USING (current_user = %L)',
    current_user
  );
END
$$;
