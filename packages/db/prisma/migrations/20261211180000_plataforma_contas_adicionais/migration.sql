-- Administração: os adicionais de cada conta (Automações, Agenda cobrada e contas do Instagram)
-- na lista e no MRR (ADR 0026, I1).
DROP FUNCTION plataforma_contas();
CREATE FUNCTION public.plataforma_contas()
 RETURNS TABLE(id uuid, nome text, plano plano, ciclo ciclo_cobranca, status status_conta, criado_em timestamp with time zone, teste_ate timestamp with time zone, configurada_em timestamp with time zone, cobranca_automatica boolean, cancelada_em timestamp with time zone, motivo_cancelamento text, vendedor_id uuid, precos_desde date, cupom text, desconto_bp integer, dono_ativou boolean, unidades integer, profissionais integer, whatsapp_conectado boolean, fechadas_7_dias integer, ultima_fechada_em timestamp with time zone, ultimo_acesso_em timestamp with time zone, interna boolean, cortesia_ate date, cobrar_a_partir_de date, origem jsonb, ativacao integer, licenca licenca, segmento segmento, grupo_id uuid, automacoes boolean, agenda_cobrada boolean, instagram_contas integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    -- O grupo de cada conta calculado uma vez (antes, uma busca nos usuários por conta).
    WITH donos AS (
      SELECT p.conta_id, lower(u.email) AS email, c2.criado_em
      FROM papel_usuario p
      JOIN usuario u ON u.id = p.usuario_id
      JOIN conta c2 ON c2.id = p.conta_id
      WHERE p.papel = 'dono'
    ),
    primeiro AS (
      SELECT DISTINCT ON (email) email, conta_id AS grupo
      FROM donos
      ORDER BY email, criado_em, conta_id
    ),
    grupo_da_conta AS (
      SELECT DISTINCT ON (d.conta_id) d.conta_id, pr.grupo
      FROM donos d
      JOIN primeiro pr ON pr.email = d.email
      JOIN conta cg ON cg.id = pr.grupo
      ORDER BY d.conta_id, cg.criado_em, pr.grupo
    )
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
      COALESCE(g.grupo, c.id),
      -- Adicionais que entram no valor (MRR): Automações à parte, Agenda cobrada (Licença
      -- Atendimento, ADR 0021) e as contas do Instagram cadastradas (ADR 0026).
      c.automacoes_contratadas,
      (c.licenca = 'atendimento' AND c.agenda_contratada AND NOT c.agenda_cortesia),
      (SELECT count(*)::int FROM instagram_conexao i WHERE i.conta_id = c.id)
    FROM conta c
    LEFT JOIN grupo_da_conta g ON g.conta_id = c.id
    ORDER BY c.criado_em DESC
  $function$;


REVOKE ALL ON FUNCTION plataforma_contas() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION plataforma_contas() TO pente_fino_plataforma;
