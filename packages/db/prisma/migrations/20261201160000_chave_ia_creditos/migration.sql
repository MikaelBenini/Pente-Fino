-- Chave da Anthropic dos créditos de IA, informada na administração (pedido do dono em
-- 30/11/2026). Escrita à mão. O worker (usuário da aplicação) só lê esta chave da configuração,
-- e ela vem cifrada (AES-256-GCM com PLATAFORMA_CHAVE, que fica no ambiente, nunca no banco).
CREATE FUNCTION configuracao_ia_creditos() RETURNS jsonb
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT valor FROM configuracao_plataforma WHERE chave = 'ia_creditos' $$;
REVOKE ALL ON FUNCTION configuracao_ia_creditos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION configuracao_ia_creditos() TO pente_fino_aplicacao, pente_fino_plataforma;
