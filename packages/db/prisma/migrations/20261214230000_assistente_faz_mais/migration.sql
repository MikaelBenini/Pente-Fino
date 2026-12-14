-- O assistente do painel propõe mais mudanças (ADR 0033): catálogo, equipe, agenda e bot.
ALTER TABLE "assistente_alteracao" DROP CONSTRAINT "assistente_alteracao_tipo";
ALTER TABLE "assistente_alteracao" ADD CONSTRAINT "assistente_alteracao_tipo" CHECK ("tipo" IN (
  'preco', 'despesa', 'despesa_paga', 'bloqueio', 'dia', 'meta',
  'servicos_novos', 'servico', 'produto_novo', 'cliente_novo', 'convite',
  'horario_novo', 'horario_mudar', 'horario_cancelar', 'expediente', 'funcionamento',
  'perguntas', 'bot_mensagens', 'bot_ligar'
));
