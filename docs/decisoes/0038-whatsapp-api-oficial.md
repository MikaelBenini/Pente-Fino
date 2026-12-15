# 0038 · API oficial do WhatsApp como opção, por unidade, paga pelo cliente direto à Meta

- **Status:** Aceita (aprovada pelo dono em 14/12/2026)
- **Data:** 2026-12-14
- **Completa:** [ADR 0006](0006-whatsapp-evolution-api.md) (QR Code, que continua sendo o padrão)

## Contexto

A conexão por QR Code não é autorizada pelo WhatsApp, e o número do cliente pode ser bloqueado só por
conectar. Quem não pode perder o número precisava de outra opção. Custos e comparação em
[plano-whatsapp-oficial.md](../plano-whatsapp-oficial.md).

## Decisão

1. **As duas conexões convivem, e cada unidade escolhe a sua** em Bot → Conexão. O bot, o menu e as
   automáticas são os mesmos; só muda por onde a mensagem chega e sai.
2. **O cliente contrata e paga a Meta direto**, no cartão dele. Não cobramos a mais no piloto, e a
   tela mostra uma estimativa do mês. Só o dono liga, porque o gasto é dele.
3. **Coexistência:** o número continua no aplicativo WhatsApp Business do celular. A equipe que
   responde por lá pausa o bot, como no QR Code.
4. **Botões e listas no lugar dos números** (pedido do dono): `paraToque` converte o menu numerado na
   hora do envio. O menu que o dono edita continua um só, e responder com o número também vale.
5. **Fora das 24 horas, só modelo aprovado.** São 11 modelos com texto fixo, enviados sozinhos à
   conta do cliente ao conectar. Texto editado pelo dono exigiria aprovação a cada mudança.
6. **Acesso cifrado por conta**, nunca devolvido nem auditado. Um aplicativo só, do Pente Fino, com a
   assinatura da Meta conferida sobre o corpo original.
7. **Liberação por lista de e-mails** (`WHATSAPP_OFICIAL_LIBERADO`), para o dono testar e gravar os
   vídeos da análise antes de abrir para todos.

## Consequências

- Não passam pela API: as etiquetas do WhatsApp Business (ADR 0032), os contatos e o histórico do
  celular. O Pix da mensalidade do clube não sai sozinho fora das 24 horas, e a equipe só recebe
  aviso no WhatsApp se tiver escrito ao número nas últimas 24 horas.
- O aquecimento de número novo e os limites da nossa proteção não valem aqui: quem limita é a Meta.
- **Oficial não quer dizer sem risco.** Há relatos, no fórum da Meta, de portfólios de empresas como
  a nossa restringidos sem explicação, o que para as conexões de todos os clientes delas. Por isso o
  QR Code continua, e o portfólio do WhatsApp fica separado do que cuida do Instagram e dos anúncios.
- O assistente com IA atende clientes do próprio negócio. Os termos da Meta vetam quem oferece a IA
  como produto principal, e quem julga isso é ela. Se mudar, a IA pode ser desligada só na oficial.
- Nada foi testado contra a Meta de verdade até 14/12/2026: só com o provedor falso.
- **Número fora do celular** (chip novo ou o número digital que a Meta oferece): chega à conta sem
  estar na API de Nuvem e precisa do registro (`/register`) com um PIN de 6 dígitos, que vira a
  senha de confirmação em duas etapas do número. O sistema registra sozinho ao conectar, com um PIN
  tirado da chave da plataforma e do id do número (sempre o mesmo, nunca guardado). Se o número já
  tem outra senha, o dono desliga a senha no Gerenciador do WhatsApp e conecta de novo (15/12/2026).
- **Depois das 24 horas (15/12/2026, pedido do dono):** a resposta da equipe pelo painel e os
  avisos do assistente da equipe não são mais descartados. A mensagem fica `aguardando`, sai um
  modelo aprovado (`chamar_cliente`, "Resposta da equipe"; `aviso_equipe`, "Avisos para a equipe"),
  no máximo um por telefone a cada 24 horas, e a próxima mensagem da pessoa (o toque no botão ou
  qualquer texto) solta tudo na ordem. Sem o modelo aprovado, a mensagem falha com o motivo e o
  painel continua pedindo o celular. O Pix do clube continua só dentro das 24 horas.
- **Limite diário e qualidade:** lidos da Meta (`messaging_limit_tier`, `quality_rating` e
  `business_verification_status`) a cada 6 horas, quando a tela do Bot abre, e mostrados em
  Bot → Conexão.
