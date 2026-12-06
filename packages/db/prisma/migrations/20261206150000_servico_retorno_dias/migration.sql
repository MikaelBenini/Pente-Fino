-- Retorno por serviço (auditoria de 06/12/2026): depois de quantos dias convidar o cliente a voltar
-- quando ele fez este serviço na última visita (ex.: manutenção de unhas a cada 21 dias). Nulo =
-- vale o intervalo habitual do cliente (ou o padrão das automações).
ALTER TABLE "servico" ADD COLUMN "retorno_dias" INTEGER;
ALTER TABLE "servico"
  ADD CONSTRAINT "servico_retorno_dias_faixa" CHECK ("retorno_dias" IS NULL OR "retorno_dias" BETWEEN 7 AND 365);
