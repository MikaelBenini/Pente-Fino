// API oficial da Meta no site (ADR 0038): as mesmas respostas na página do bot, nos planos e nas
// páginas de busca, para o prazo e o custo nunca saírem diferentes de uma página para outra.
import type { Pergunta } from '@/componentes/site/perguntas';

export const PERGUNTA_QR_OU_OFICIAL: Pergunta = {
  pergunta: 'Conecto pelo QR Code ou pela API oficial do WhatsApp?',
  resposta:
    'Você escolhe, número por número. Pelo QR Code, como no WhatsApp Web, não há custo por mensagem, mas o WhatsApp não autoriza esse tipo de conexão e pode bloquear o número. Pela API oficial da Meta, a conexão é autorizada e o cliente toca em botões e listas; a Meta cobra por mensagem, direto no seu cartão, e o Pente Fino não cobra nada a mais. Nos dois casos o número continua no celular.',
};

export const PERGUNTA_PRAZO_OFICIAL: Pergunta = {
  pergunta: 'Quanto tempo leva para ligar pela API oficial?',
  resposta:
    'A conexão é na hora, pela janela da Meta, com o WhatsApp Business do celular, o Facebook da empresa e um cartão. O bot já responde quem escreve. Os textos dos lembretes e avisos vão sozinhos para a Meta aprovar, o que costuma levar até um dia; até lá, os avisos para quem não escreveu nas últimas 24 horas ficam parados. A verificação da empresa na Meta, que libera mais conversas por dia, pode levar alguns dias.',
};
