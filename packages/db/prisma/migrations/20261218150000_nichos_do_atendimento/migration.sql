-- Nichos do Bot de WhatsApp (18/12/2026): "Atendimento com recepção" (clínica, consultório,
-- escritório) e "Atendimento de vendas" (loja, concessionária, imobiliária) são tipos de negócio
-- da Licença Atendimento (packages/shared/src/licencas.ts, `NICHOS_DO_ATENDIMENTO`).
-- Reversível só recriando o tipo: valores de enum não se removem no PostgreSQL.
ALTER TYPE "segmento" ADD VALUE IF NOT EXISTS 'consultorio' BEFORE 'outro';
ALTER TYPE "segmento" ADD VALUE IF NOT EXISTS 'vendas' BEFORE 'outro';
