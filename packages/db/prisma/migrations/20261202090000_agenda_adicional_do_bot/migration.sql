-- ADR 0021 (decisão do dono em 30/11/2026): o bot de WhatsApp (Licença Atendimento) atende
-- qualquer negócio e a Agenda vira adicional. Quem já tinha a licença continua com a agenda, de
-- cortesia (sem pagar a mais).
ALTER TABLE "conta" ADD COLUMN "agenda_contratada" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "agenda_cortesia" BOOLEAN NOT NULL DEFAULT false;

UPDATE "conta" SET "agenda_contratada" = true, "agenda_cortesia" = true
WHERE "licenca" = 'atendimento';
