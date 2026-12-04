-- Relato do dono (04/12/2026): "alguns módulos têm escrito barbeiro, mas não é barbearia". Dois
-- avisos prontos falavam como barbearia para qualquer negócio. Quem nunca editou recebe o texto
-- neutro (o mesmo de TEXTOS_ANTIGOS_DOS_AVISOS em packages/db/src/modelos.ts).
UPDATE "modelo_mensagem"
SET "texto" = 'Oi, {cliente}! Já faz um tempinho desde a sua última visita na {unidade}. Quer agendar? É só responder com 1 ou acessar {link}.'
WHERE "unidade_id" IS NULL AND "tipo" = 'retorno'
  AND "texto" = 'Oi, {cliente}! Já faz um tempinho desde o seu último corte na {unidade}. Quer agendar? É só responder com 1 ou acessar {link}.';

UPDATE "modelo_mensagem"
SET "texto" = 'Parabéns, {cliente}! A equipe da {unidade} deseja um ótimo aniversário. Venha comemorar com a gente!'
WHERE "unidade_id" IS NULL AND "tipo" = 'aniversario'
  AND "texto" = 'Parabéns, {cliente}! A equipe da {unidade} deseja um ótimo aniversário. Passa aqui para ficar no grau!';

UPDATE "modelo_mensagem"
SET "texto" = 'Feliz aniversário, {cliente}! 🎉 A equipe da {barbearia} deseja um dia incrível. Quando quiser marcar um horário, responda AGENDAR.'
WHERE "unidade_id" IS NULL AND "tipo" = 'parabens'
  AND "texto" = 'Feliz aniversário, {cliente}! 🎉 A equipe da {barbearia} deseja um dia incrível. Quando quiser ficar no grau, responda AGENDAR.';
