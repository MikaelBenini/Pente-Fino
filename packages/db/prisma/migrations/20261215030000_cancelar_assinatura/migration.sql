-- O dono cancela a assinatura (ADR 0037): o último dia de uso e se a cobrança automática volta ao
-- desfazer. A administração vê a data; cortesia, cobrança e reativar tiram a data marcada.

-- AlterTable
ALTER TABLE "conta" ADD COLUMN     "cancela_em" DATE,
ADD COLUMN     "cancela_refaz_cobranca" BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION plataforma_conta_situacao(p_conta uuid)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
DECLARE
  r jsonb;
BEGIN
  PERFORM set_config('app.conta_id', p_conta::text, true);
  SELECT jsonb_build_object(
           'status', status,
           'statusAnterior', status_anterior,
           'testeAte', teste_ate,
           'cortesiaAte', cortesia_ate,
           'cobrarAPartirDe', cobrar_a_partir_de,
           'canceladaEm', cancelada_em,
           'cancelaEm', cancela_em,
           'asaasAssinaturaId', asaas_assinatura_id,
           'interna', interna,
           'origem', origem)
    INTO r FROM conta WHERE id = p_conta;
  RETURN r;
END
$$;

CREATE OR REPLACE FUNCTION plataforma_aplicar_situacao(p_conta uuid, p_mudanca jsonb, p_motivo text)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
DECLARE
  antes jsonb;
BEGIN
  antes := plataforma_conta_situacao(p_conta);
  IF antes IS NULL THEN RAISE EXCEPTION 'conta_inexistente'; END IF;
  PERFORM set_config('app.conta_id', p_conta::text, true);
  UPDATE conta SET
    status = (p_mudanca->>'status')::status_conta,
    status_anterior = (p_mudanca->>'statusAnterior')::status_conta,
    teste_ate = CASE WHEN p_mudanca ? 'testeAte'
                     THEN ((p_mudanca->>'testeAte') || 'T23:59:59-03:00')::timestamptz
                     ELSE teste_ate END,
    cortesia_ate = CASE WHEN p_mudanca ? 'cortesiaAte'
                        THEN (p_mudanca->>'cortesiaAte')::date ELSE cortesia_ate END,
    cobrar_a_partir_de = CASE WHEN p_mudanca ? 'cobrarAPartirDe'
                              THEN (p_mudanca->>'cobrarAPartirDe')::date ELSE cobrar_a_partir_de END,
    cancelada_em = CASE p_mudanca->>'cancelamento'
                     WHEN 'marcar' THEN now() WHEN 'limpar' THEN NULL ELSE cancelada_em END,
    motivo_cancelamento = CASE p_mudanca->>'cancelamento'
                            WHEN 'marcar' THEN p_motivo WHEN 'limpar' THEN NULL
                            ELSE motivo_cancelamento END,
    -- Bloquear e desbloquear mantêm o cancelamento pedido pelo dono; as outras ações decidem de
    -- novo a situação da conta e tiram a data marcada.
    cancela_em = CASE WHEN 'suspensa' IN (status::text, p_mudanca->>'status')
                        AND p_mudanca->>'status' <> 'cancelada'
                      THEN cancela_em ELSE NULL END,
    cancela_refaz_cobranca = CASE WHEN 'suspensa' IN (status::text, p_mudanca->>'status')
                                    AND p_mudanca->>'status' <> 'cancelada'
                                  THEN cancela_refaz_cobranca ELSE false END,
    -- A cobrança automática foi cancelada no Asaas: a conta passa à cobrança manual.
    asaas_assinatura_id = CASE WHEN (p_mudanca->>'pararCobrancaAutomatica')::boolean
                               THEN NULL ELSE asaas_assinatura_id END,
    atualizado_em = now()
  WHERE id = p_conta;
  RETURN antes;
END
$$;
