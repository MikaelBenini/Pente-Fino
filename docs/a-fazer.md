# A fazer

Lista viva do que está aberto. O primeiro item sem `[x]` é o próximo passo. Item concluído vai
para a [linha de desenvolvimento](linha-de-desenvolvimento.md) e sai daqui no fim da rodada. A
lista anterior (11/11 a 24/11) está em [historico/a-fazer-2026-11.md](historico/a-fazer-2026-11.md).

**Não escreva senhas, tokens nem chaves aqui:** este arquivo vai para o git.

## Organização das telas (revisão do dono em 14/12/2026)

Mesmo padrão de Configurações: menu lateral agrupado no computador e seletor de seção no celular.
Nesta ordem, um PR por item. Bot, Financeiro, Serviços, Equipe, Clube, Minha página, Produtos, Caixa
e Resumo do dia ficam como estão.

- [x] **1. Meu perfil (#386):** Minha conta (acessos, tema e Meus preços, quando houver); Notificações
      (instalar o app, ativar neste aparelho, testar e escolher os avisos, com "Ativo neste aparelho"
      visível no topo); Integrações (Agenda Google e assistente no WhatsApp); Segurança (passkey e senha)
- [x] **2. Ficha do cliente:** Resumo, Histórico, Pacotes e Formulários, conforme o negócio e o plano;
      contato e edição no topo; exportar e excluir em Privacidade, separados; a mesma estrutura em todo
      negócio; em Unhas, saldo e validade do pacote à vista
- [x] **3. Configurações → Link e regras:** separar em Link de agendamento, Página pública e Regras de
      horários, no menu que já existe (a aparência da página entrou nessa aba no #382)
- [x] **4. Configurações → Assinatura:** Plano e alterações separado de Faturas, com o plano atual e a
      situação no topo
- [x] **5. Ajuda e Resultados:** Ajuda por categoria, com a busca no topo; em Resultados → Visão geral,
      atalhos para Metas, Faturamento, Clientes e Dia a dia

## Conferir em produção (dono, 14/12/2026)

- [ ] Remarcar e cancelar pela Agenda, e o evento mudando no Google (#378)
- [ ] Bot → Conexão: ligar a etiqueta "cliente" e ver as pessoas em Clientes em até um minuto (#381)
- [ ] Assistente do painel com pedidos de verdade, anotando o que ele entender errado (#383)

## WhatsApp: risco de bloqueio (dono, 14/12/2026)

- [x] Aviso antes do QR Code, na Ajuda e nos termos
- [x] **API oficial como opção:** construída ([ADR 0038](decisoes/0038-whatsapp-api-oficial.md)), escondida até a Meta aprovar
- [x] **Dono:** aprovação na Meta (aprovada em 15/12/2026), pelo passo a passo em [aprovacao-whatsapp-oficial.md](aprovacao-whatsapp-oficial.md)
- [x] **Agendar numa tela do WhatsApp:** construída ([ADR 0039](decisoes/0039-agendar-numa-tela-do-whatsapp.md)), opcional e desligada por padrão
- [ ] Piloto: conferir se a tela abre num número que continua no celular
- [x] Piloto com um número de verdade (o do dono, no WhatsApp Business do celular, 15/12/2026) e liberado para todos, com artigo na Ajuda e prazos no site (#406)
- [ ] **Servidor:** `WHATSAPP_OFICIAL_LIBERADO=*` (dono)

## Agendamento (auditoria de 06/12/2026)

- [ ] **Reserva pela capacidade da unidade** (sala, cadeira ou equipamento), com a recepção definindo quem atende depois: proposta em [ADR 0023](decisoes/0023-reserva-por-capacidade.md), espera a aprovação do dono antes de começar

## Plano multissegmento (pedido do dono em 27/11/2026)

Detalhe, esforço, riscos e perguntas de cada fase em
[plano-multissegmento.md](plano-multissegmento.md). Cada fase só começa com a aprovação do dono.

- [x] **Fase 0 · Documentação para IA e automação** (27/11/2026)
- [ ] **Licenças** (aprovadas pelo dono em 27/11; ADR 0015, levantamento em `concorrentes-e-precos.md`)
  - [x] Nome pelo segmento; preços por licença; Atendimento a R$ 49,90 por número
  - [x] PR 1: licença na conta, preços e limites por licença, troca só pela administração, cadastro com `?licenca=`, venda presencial com licença
  - [x] PR 2: proteção dos números de WhatsApp (aquecimento, ritmo, "digitando...", repetida, pausa por risco)
  - [x] PR 3: Licença Atendimento com o menu enxuto e o plano Agenda sem Automações para quem assina a partir de agora
  - [x] PR 4: duas contas com um login só (menu "Seus outros negócios", "Abrir outro negócio") e 20% na segunda conta
  - [x] Uma fatura só para quem tem dois negócios: recusada pelo dono em 14/12/2026, as cobranças ficam separadas ([ADR 0034](decisoes/0034-fatura-unica.md))
  - [x] A licença nas métricas e na lista de contas da administração
  - [x] Páginas de vendas por licença (Fase 5; feito em 12/12/2026), cada uma com o link de cadastro da licença
  - [x] IA com créditos pré-pagos como complemento de todas as licenças, inclusive Atendimento (Fase 4) (a chave dos créditos está na administração desde 12/12/2026)
- [ ] **Fase 1 · Multissegmento** (aprovada em 27/11; ordem 1a → 1b → 1d estética)
  - [x] 1a, PR 1: papel `barbeiro` → `profissional` no banco e no código (S4)
  - [x] 1a, PR 2: segmento na conta, vocabulário por segmento, funções por conta, escolha em Configurações e o primeiro lote de telas (Configurações, Equipe, Perfil, menu do usuário, Resultados, Resumo do dia)
  - [x] 1a, PR 3: as demais telas, o bot, a Ajuda, o site, o relatório e a comanda impressa com o vocabulário (S3) e o detector de "barbeiro" fixo no `regras:conferir` (S6)
  - [x] 1b: serviços prontos por segmento na configuração inicial e "Qual é o seu negócio?" no primeiro acesso para licenças com mais de um tipo (o cadastro já recebe a licença pelo link desde as licenças)
  - [x] Os e-mails do sistema (`modelos-email.ts`) no vocabulário do negócio (12/12/2026: cada e-mail sai nas palavras do ramo, e o Bot de WhatsApp tem textos próprios)
  - [x] 1d, E2: pacotes de sessões (igual ao clube nos números; ADR 0016)
  - [x] 1d, E1 e E5: ficha e anamnese com fichas prontas por tipo de negócio, link para o cliente, cifra, permissão e registro de leitura (ADR 0017)
  - [x] 1d: link da ficha na confirmação do agendamento (bot e site) e a ficha no arquivo "Dados do cliente"
  - [x] 1d, E4: termo de consentimento na ficha (texto da época, SHA-256, data e hora)
  - [x] 1d, E3: fotos de antes e depois, cifradas e fora do endereço público
  - [ ] Antes de ligar a ficha em produção: aviso de privacidade e revisão das perguntas de saúde (textos jurídicos); recifrar as fichas se a `PLATAFORMA_CHAVE` for trocada
- [x] **Fase 2 · Interface mais simples** (aprovada em 29/11; ADR 0018)
  - [x] I1: bolinhas por papel, visual por tipo de negócio e o negócio no topo do menu
  - [x] I3: lançamento rápido (+) que cria comanda fechada
  - [x] I4: fechar o caixa conferindo dinheiro, Pix e cartão
  - [x] I5: despesa parcelada
  - [x] I6: fluxo de caixa de 3 meses e a reserva sugerida
  - [x] I7 e I8: cartão de métrica padrão e saúde dos clientes (retorno, faltas, sumindo, clube)
  - [x] I9: primeiros passos por tipo de negócio (Atendimento sem comanda e meta; passos da ficha e do pacote)
  - [x] I2: revisão tela a tela (12/12/2026: as 24 telas do dono no celular, com a conta de demonstração e com uma conta nova e vazia)
  - [x] Envio da logo do negócio (Configurações) para o topo do menu
- [x] **Fase 3 · Mentoria financeira** (aprovada e concluída em 29/11)
  - [x] F1 e F2: custo da hora e quanto cobrar por serviço (tela Mentoria)
  - [x] F3: simulador do clube ("meu clube dá lucro?")
  - [x] F4: simulador "e se" (preço, contratar, comissão, desconto)
  - [x] F5: alertas (margem negativa, clube no prejuízo, despesa subindo 3 meses)
- [ ] **Fase 4 · IA opcional** (aprovada em 01/12/2026; ADR 0020 substitui a 0007)
  - [x] IA no bot: no lugar do "não entendi" e quando o cliente pede (ASSISTENTE), chave própria ou créditos, limite mensal e avisos
  - [x] Margem dos créditos confirmada pelo dono em 01/12/2026: 50% sobre o custo do provedor (`MARGEM_CREDITOS_IA`)
  - [ ] Cotação do dólar (`COTACAO_DOLAR_PADRAO`, hoje R$ 5,50): revisar de tempos em tempos
  - [x] Pôr a `ANTHROPIC_API_KEY_CREDITOS` no `.env` da VPS para os créditos funcionarem em produção (feito pelo dono em 12/12/2026, na administração)
  - [ ] Aviso de privacidade ao cliente final sobre a IA (texto jurídico)
  - [x] IA5: assistente do painel (12/12/2026, ADR 0027): desligado por padrão, o dono liga em Bot → Assistente com IA
- [ ] **Fase 5 · Landing page e marca**
  - [x] L2 e L3: uma página por ramo, com a rotina, o preço da licença e o cadastro no ramo certo (12/12/2026)
  - [ ] L1: nome para os outros ramos (decisão do dono; enquanto isso, "Pente Fino" para tudo)

## Agenda Google (pedido do dono em 13/12/2026, [ADR 0030](decisoes/0030-agenda-google.md))

- [x] Código: conectar no Perfil, horários no Google e compromissos que fecham a agenda
- [x] **Dono:** aplicativo publicado no Google Cloud e verificação pedida (14/12/2026)
- [ ] Google aprovou a verificação (até lá, quem conecta vê uma tela de aviso e há limite de 100 pessoas)
- [x] **Dono:** chaves no servidor e a conta conectada (14/12/2026); marcar e ocupar conferidos com uma conta de verdade
- [ ] Escrever o artigo da Ajuda e anunciar em `/recursos`

## Instagram adicional (pedido do dono em 11/12/2026)

Plano em [plano-instagram.md](plano-instagram.md), decisão na
[ADR 0026](decisoes/0026-instagram-adicional.md). R$ 10,00 por conta do Instagram conectada,
incluído no Pro e no Premium.

- [x] Respostas do dono (11/12/2026): por conta conectada, incluído no Pro e no Premium, bot
      começa desligado
- [x] I0: aplicativo do Pente Fino na Meta, verificação da empresa e as chaves no `.env` da VPS (dono)
- [ ] Meta aprovou o aplicativo (I5): trocar `INSTAGRAM_LIBERADO` para `true`
      (`packages/shared/src/planos.ts`) e o "em breve" da frase em `/recursos`
- [x] I1, parte 1: conexão por token e webhook (Configurações → Instagram)
- [x] I1, parte 2: adicional na assinatura (cobrança) e renovação do token
- [x] I2: Direct em Conversas
- [x] I3: bot no Instagram
- [x] I4: postagens (publicar agora e agendar)
- [x] I5, código: botão "Conectar com o Instagram", exclusão de dados e a chave da Human Agent
- [x] I5, dono: configuração do login, chaves, vídeos e revisão enviada à Meta (14/12/2026); falta a
      resposta dela
- [ ] Human Agent aprovada: trocar `INSTAGRAM_HUMANO_LIBERADO` para `true`
      (`packages/shared/src/regras-instagram.ts`)

## Pendências do dono (dados e produção)

- [ ] Trocar a senha do root da VPS (ficou registrada numa conversa em 24/11) e, quando quiser,
      tirar o acesso da chave `claude-codespace-pente-fino` do `deploy`
- [ ] Teste de restauração do backup a partir da cópia externa (`./restaurar.sh --teste --externo`)
- [ ] Página "Sobre" (N5): quem faz o Pente Fino, por que existe e de qual cidade
- [x] Depoimentos reais (pelo menos dois, autorizados) (feito pelo dono, 12/12/2026)
- [x] Google Search Console e Bing Webmaster Tools; o TXT de verificação do Google no DNS (feito pelo dono, 12/12/2026)
- [x] Tag Assistant e o valor da conversão no Google Ads (feito pelo dono, 12/12/2026)
- [ ] DNS AAAA / IPv6, se a Saúde do sistema avisar
- [ ] Limpar a comanda de teste e o caixa de 11/11 em produção
