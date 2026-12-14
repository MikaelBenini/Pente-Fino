-- Agenda Google (ADR 0030): mover ou apagar no Google remarca ou cancela aqui. Guarda a última
-- leitura; nula, a primeira só acerta o Google, sem aplicar mudanças antigas.
ALTER TABLE "agenda_google" ADD COLUMN "conferida_em" TIMESTAMPTZ(3);
