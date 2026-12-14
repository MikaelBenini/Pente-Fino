# Plano: WhatsApp pela API oficial, como opção

**Situação:** aprovado pelo dono em 14/12/2026 e construído ([ADR 0038](decisoes/0038-whatsapp-api-oficial.md)).
Falta a Meta aprovar: [aprovacao-whatsapp-oficial.md](aprovacao-whatsapp-oficial.md). Botões e listas já
vieram na primeira versão, e o código ficou em `packages/whatsapp`.

## Por que

A conexão de hoje (QR Code, [ADR 0006](decisoes/0006-whatsapp-evolution-api.md)) não é autorizada
pelo WhatsApp, e o número do cliente pode ser bloqueado. A nossa proteção diminui o bloqueio por
excesso de mensagem, não o que acontece ao ler o QR Code. Quem não pode perder o número precisa de
outra opção.

## Proposta

**As duas conexões convivem, e cada unidade escolhe a sua.**

| | QR Code (como hoje) | API oficial |
| --- | --- | --- |
| Para quem | Quem quer o menor custo e aceita o risco | Quem não pode perder o número |
| Mensagens | Sem custo | O cliente paga direto à Meta, no cartão dele |
| Aparelho | WhatsApp comum ou Business | WhatsApp Business, que continua no celular |

## Quanto o cliente pagaria à Meta

Tabela da Meta em reais para o Brasil, conferida em 14/12/2026, sem mudança anunciada para janeiro
de 2027: **R$ 0,035** por lembrete, aviso ou resposta e **R$ 0,3217** por mensagem de marketing. As
primeiras 1.000 respostas do mês em cada número são grátis. Mensagem recebida e mensagem que o dono
manda pelo celular não são cobradas.

| Movimento no mês | Lembretes e avisos | Respostas do bot | Marketing | Conta da Meta |
| --- | --- | --- | --- | --- |
| Pequeno | 300 (R$ 10,50) | 1.500 (R$ 17,50) | 0 | **R$ 28,00** |
| Médio | 600 (R$ 21,00) | 3.000 (R$ 70,00) | 50 (R$ 16,09) | **R$ 107,09** |
| Grande | 1.500 (R$ 52,50) | 8.000 (R$ 245,00) | 200 (R$ 64,34) | **R$ 361,84** |

Os volumes são exemplos, não medições. Antes de definir a oferta, dá para medir as mensagens reais
das contas de hoje. A IA conta como resposta comum, mas a Meta tem uma política própria para
"provedores de IA": conferir se o assistente entra nela.

## O que muda para quem usa

- **Mensagem para quem não escreveu nas últimas 24 horas** (lembrete, retorno, aniversário,
  pesquisa, clube) só sai por um modelo aprovado pela Meta. Os textos que o dono edita hoje
  precisariam de nova aprovação a cada mudança. Retorno e aniversário devem contar como marketing.
- **Ganho:** botões e listas de verdade na conversa.
- **Perda:** as etiquetas do WhatsApp Business (ADR 0032) não passam pela API. No celular, as listas
  de transmissão ficam só para leitura e as mensagens temporárias são desligadas.
- **Começo:** até 250 pessoas a cada 24 horas fora da janela de atendimento. O limite sobe com o uso.
- A API também tem regras: spam e quebra das políticas da Meta ainda podem restringir o número.

## O que depende do dono

1. Verificação da empresa na Meta, com o CNPJ.
2. Cadastro do aplicativo como provedor de tecnologia ("Tech Provider") e análise da Meta, com dois
   vídeos do sistema em uso. É o mesmo tipo de processo do Instagram.
3. Um número de teste que possa ser migrado.

## Entregas

1. Pacote `whatsapp-oficial`, atrás da interface `ProvedorWhatsApp`: envio, recebimento e acesso
   cifrado, testado com um provedor falso.
2. Conexão na tela do Bot, pela janela da Meta, e a escolha por unidade.
3. Modelos de mensagem: envio para aprovação, situação na tela e uso nas automáticas.
4. Regra das 24 horas, limites da Meta e estimativa do gasto do mês na tela.
5. Piloto com uma unidade e, depois, botões e listas.

**Prazo (estimativa):** de 1 a 2 semanas de construção, mais o tempo da análise da Meta, que não
controlamos. As entregas 1 a 3 podem ser feitas enquanto a Meta analisa.

## Decisões do dono

| Decisão | Recomendação |
| --- | --- |
| Quem paga a Meta | O cliente, direto, no cartão dele. O preço do plano não muda e não assumimos a conta de ninguém |
| Cobrar a mais pela conexão oficial | Não no piloto; decidir com o uso real |
| Quem pode usar | Quem já tem o bot (Básico com o adicional, Pro, Premium e Bot de WhatsApp) |

## Fontes

- [Preços](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) e
  planilhas em reais da Meta
- [Usar o WhatsApp Business e a API no mesmo número](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users)
- [Cadastro de provedor de tecnologia](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers)
- [Limites de mensagens](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits)
- Relatos de bloqueio: [Evolution API 2497](https://github.com/evolution-foundation/evolution-api/issues/2497),
  [Baileys 2441](https://github.com/WhiskeySockets/Baileys/issues/2441)
