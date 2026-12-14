-- De qual botão a pessoa foi ao cadastro (14/12/2026): só o lugar do botão e a página, sem dado
-- pessoal. Vazio nos outros eventos e nos antigos.
ALTER TABLE "evento_visita_site" ADD COLUMN "de" TEXT;
