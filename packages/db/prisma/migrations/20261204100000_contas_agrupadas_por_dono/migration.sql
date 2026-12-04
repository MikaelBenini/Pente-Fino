-- Admin (pedido do dono em 04/12/2026): a conta que abre outro negócio com o mesmo login ficava
-- solta na lista. grupo_id = o negócio mais antigo do mesmo dono (e-mail), para a tela agrupar.
DROP FUNCTION plataforma_contas();
CREATE FUNCTION public.plataforma_contas()
 RETURNS TABLE(id uuid, nome text, plano plano, ciclo ciclo_cobranca, status status_conta, criado_em timestamp with time zone, teste_ate timestamp with time zone, configurada_em timestamp with time zone, cobranca_automatica boolean, cancelada_em timestamp with time zone, motivo_cancelamento text, vendedor_id uuid, precos_desde date, cupom text, desconto_bp integer, dono_ativou boolean, unidades integer, profissionais integer, whatsapp_conectado boolean, fechadas_7_dias integer, ultima_fechada_em timestamp with time zone, ultimo_acesso_em timestamp with time zone, interna boolean, cortesia_ate date, cobrar_a_partir_de date, origem jsonb, ativacao integer, licenca licenca, segmento segmento, grupo_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT
      c.id,
      c.nome,
      c.plano,
      c.ciclo,
      c.status,
      c.criado_em,
      c.teste_ate,
      c.configurada_em,
      c.asaas_assinatura_id IS NOT NULL,
      c.cancelada_em,
      c.motivo_cancelamento,
      c.vendedor_id,
      c.precos_desde,
      c.cupom,
      c.desconto_bp,
      -- O dono criou a senha (aceitou o convite ou se cadastrou pelo site).
      EXISTS (SELECT 1 FROM token_acesso t
               WHERE t.conta_id = c.id AND t.tipo = 'renovacao'),
      (SELECT count(*)::int FROM unidade u WHERE u.conta_id = c.id AND u.ativa),
      (SELECT count(*)::int FROM profissional p WHERE p.conta_id = c.id AND p.ativo),
      EXISTS (SELECT 1 FROM bot_conexao b WHERE b.conta_id = c.id AND b.status = 'conectado'),
      (SELECT count(*)::int FROM comanda m
         WHERE m.conta_id = c.id AND m.status = 'fechada' AND m.fechada_em > now() - interval '7 days'),
      (SELECT max(m.fechada_em) FROM comanda m WHERE m.conta_id = c.id AND m.status = 'fechada'),
      (SELECT max(t.criado_em) FROM token_acesso t WHERE t.conta_id = c.id AND t.tipo = 'renovacao'),
      c.interna,
      c.cortesia_ate,
      c.cobrar_a_partir_de,
      c.origem,
      -- Ativação (admin U2): quantos dos 8 primeiros passos do tutorial a barbearia já fez.
      ((EXISTS (SELECT 1 FROM preco_servico x WHERE x.conta_id = c.id))::int
       + (EXISTS (SELECT 1 FROM profissional x WHERE x.conta_id = c.id AND x.ativo))::int
       + (EXISTS (SELECT 1 FROM papel_usuario x WHERE x.conta_id = c.id
                   AND x.papel IN ('gestor', 'recepcao', 'profissional')))::int
       + (EXISTS (SELECT 1 FROM bot_conexao x WHERE x.conta_id = c.id AND x.status = 'conectado'))::int
       + (EXISTS (SELECT 1 FROM agendamento x WHERE x.conta_id = c.id))::int
       + (EXISTS (SELECT 1 FROM comanda x WHERE x.conta_id = c.id AND x.status = 'fechada'))::int
       + (EXISTS (SELECT 1 FROM meta x WHERE x.conta_id = c.id))::int
       + (EXISTS (SELECT 1 FROM inscricao_push x WHERE x.conta_id = c.id))::int),
      c.licenca,
      c.segmento,
      -- Negócios do mesmo dono ("Abrir outro negócio", mesmo e-mail): o mais antigo é o grupo.
      COALESCE((
        SELECT c2.id FROM conta c2
        JOIN papel_usuario p2 ON p2.conta_id = c2.id AND p2.papel = 'dono'
        JOIN usuario u2 ON u2.id = p2.usuario_id
        WHERE lower(u2.email) IN (
          SELECT lower(u.email) FROM papel_usuario p
          JOIN usuario u ON u.id = p.usuario_id
          WHERE p.conta_id = c.id AND p.papel = 'dono')
        ORDER BY c2.criado_em, c2.id
        LIMIT 1), c.id)
    FROM conta c
    ORDER BY c.criado_em DESC
  $function$;


REVOKE ALL ON FUNCTION plataforma_contas() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION plataforma_contas() TO pente_fino_plataforma;
