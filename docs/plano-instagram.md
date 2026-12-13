# Plano do Instagram adicional (pedido do dono em 11/12/2026)

Pedido: "um assistente do Instagram, onde posso fazer postagens, ver mensagens e pôr o bot para
responder caso necessário, igual ao WhatsApp. O acesso é pelo token. Deixe como adicional, a
R$ 10,00, igual à Agenda."

Decisão registrada em [ADR 0026](decisoes/0026-instagram-adicional.md). As etapas ficam na
[linha de desenvolvimento](linha-de-desenvolvimento.md) (Etapa 27) e no [a-fazer](a-fazer.md).

**Regras desta rodada:**

- Nada muda para quem não contrata: o Instagram só aparece com o adicional ligado na conta.
- Cada fase termina com código, testes, docs, CHANGELOG e um resumo para o dono.
- **Sem páginas repetidas:** as mensagens do Instagram entram na tela **Conversas**, a mesma do
  WhatsApp. O bot é o mesmo menu da tela Bot. Só as postagens ganham uma tela nova (Instagram).

**Esforço:** semanas de uma pessoa desenvolvendo com IA, com testes e docs. P vai até 1 semana,
M vai de 1 a 2, G vai de 2 a 4.

## O que o adicional faz

| Função | O que o dono vê | Observação |
| --- | --- | --- |
| Conectar | Aba Instagram, "Conta e bot": entrar pelo login da Meta, ver a conta conectada (@usuario) e até quando o acesso vale | O token é renovado sozinho; o dono só refaz se a Meta derrubar |
| Mensagens | A tela Conversas mostra WhatsApp e Instagram juntos, com o ícone do canal e um filtro | Responder pelo painel, assumir e devolver ao bot como no WhatsApp |
| Bot | Na tela Bot: "Responder também no Instagram" (desligado, sempre ou só fora do horário) | O mesmo menu, as mesmas mensagens e o mesmo fluxo do WhatsApp |
| Postagens | Tela Instagram: nova postagem (uma foto ou um carrossel de até 10, com legenda), publicar agora ou agendar, ver as agendadas e as publicadas | Vídeo e Reels ficam para depois (I6) |

## Preço (respostas do dono em 11/12/2026)

- **R$ 10,00 por mês (anual R$ 8,25 por mês) por conta do Instagram conectada**, igual ao "por
  número" do WhatsApp, com uma conta por unidade. Constante nova: `PRECO_INSTAGRAM`.
- **Incluído no Pro e no Premium**, como a Agenda e as Automações: todas as contas conectadas
  (uma por unidade) sem custo a mais.
- **Pagam o adicional:** os planos Agenda e Básico, e a Licença Atendimento (Bot de WhatsApp). Uma
  rede no Básico não existe, porque o Básico tem uma unidade só. A regra é uma só:
  `instagramIncluso(plano, licenca)` (Pro ou Premium, fora da Licença Atendimento) e
  `instagramCobrado(conta)` (contratado, não incluso e com contas conectadas).
- O dono contrata e cancela em Configurações → Assinatura (`PUT /conta/assinatura/instagram`), e
  o valor da assinatura no Asaas muda na hora, como a Agenda. Cancelar desliga o bot e as
  postagens agendadas no fim do ciclo pago, e as conversas antigas continuam em Conversas.
- Subir para o Pro deixa de cobrar o adicional. Descer do Pro para o Básico passa a cobrar, e a
  tela de troca de plano avisa o valor.
- `precoPorMes` e `valorDaCobranca` recebem a quantidade de contas do Instagram e só somam quando
  não está incluso. A tabela de `docs/gerado/planos.md` mostra o adicional e onde vem incluso.

## Como a Meta funciona (o que limita o plano)

Fontes: documentação da Meta para desenvolvedores (Instagram Platform, Business Login, Messaging
API, Content Publishing), conferida em 11/12/2026.

- **Só conta profissional** (Empresa ou Criador de conteúdo). Conta pessoal não tem API. No
  aplicativo do Instagram, o dono precisa ligar "Permitir acesso às mensagens" (ferramentas
  conectadas) para o bot ler o Direct.
- **Token:** o token longo do Instagram vale **60 dias**. Ele pode ser renovado
  (`graph.instagram.com/refresh_access_token`) depois de 24 horas de vida e antes de vencer. Cada
  renovação dá mais 60 dias. Se vencer, não volta: o dono precisa gerar outro.
- **O token precisa ser do aplicativo do Pente Fino na Meta.** As mensagens chegam por webhook ao
  aplicativo dono do token. Um token gerado em outro aplicativo publica postagens, mas as
  mensagens do Direct nunca chegariam ao sistema.
- **Para atender contas de terceiros, a Meta exige a revisão do aplicativo** (App Review, com
  vídeo de cada permissão e a verificação da empresa). Sem ela, o aplicativo só funciona para as
  contas cadastradas nele como testadoras. Por isso o plano vai em dois passos:
  1. **Token colado (I1):** a administração do Pente Fino cadastra a conta do cliente como
     testadora no aplicativo, e o dono gera o token pelo link que o sistema mostra e cola em
     Configurações. Serve para o piloto e para as primeiras contas.
  2. **Botão "Conectar com o Instagram" (I5):** depois da revisão da Meta, o dono entra com a
     conta do Instagram e o sistema guarda o token sozinho. Com o
     login configurado no servidor, o campo do token some da tela (pedido do dono, 12/12/2026).
- **Permissões:** `instagram_business_basic`, `instagram_business_manage_messages` e
  `instagram_business_content_publish`. Para responder depois de 24 horas, a permissão Human
  Agent também precisa de pedido à Meta.
- **Janela de 24 horas:** o bot e a equipe respondem até 24 horas depois da última mensagem do
  cliente. Com o Human Agent, só uma pessoa da equipe responde até 7 dias depois, e nunca com
  promoção. **Nada de mensagem proativa no Instagram**: lembrete, aniversário, retorno e campanha
  continuam só no WhatsApp.
- **Postagens:** até **50 por conta a cada 24 horas** pela API, e o carrossel conta como uma. A
  Meta busca a foto por um **endereço público** (JPEG). O contêiner da postagem vence em 24 horas.
- A Meta exige um caminho para falar com uma pessoa: o "Falar com um atendente" do menu atende.

## Regras da Meta que o sistema garante (pedido do dono em 11/12/2026)

Só para o Instagram; o WhatsApp continua com as regras dele, sem mudança. Cada regra está no
código e é conferida por teste ou pelo `pnpm regras:conferir` (no CI), para nenhuma etapa
seguinte conseguir quebrar sem o CI acusar.

| Regra da Meta | Como o sistema garante | Onde |
| --- | --- | --- |
| Ninguém escreve primeiro no Direct | Sem mensagem do cliente, não há autorização para enviar | `podeEnviarNoInstagram` (`packages/shared/src/regras-instagram.ts`) |
| Resposta só até 24 horas depois da última mensagem do cliente | A autorização confere a janela; o bot nunca passa dela | `podeEnviarNoInstagram`, testes em `regras-instagram.test.ts` |
| Depois de 24 horas, só uma pessoa, até 7 dias, com HUMAN_AGENT e a permissão liberada | Só `quem: 'equipe'` com `humanoLiberado` ganha a marca; o bot nunca | `podeEnviarNoInstagram` |
| Nada de mensagem proativa (lembrete, campanha, aniversário, promoção) | Sem a mensagem do cliente não há autorização; as automações continuam só no WhatsApp | `AutorizacaoInstagram` (tipo que só a regra cria) |
| Todo envio passa pela regra | O método de envio do provedor recebe a `AutorizacaoInstagram`; o CI recusa um `enviar...` sem ela | regra 7 do `scripts/conferir-regras.mjs` |
| Chamadas à Meta num lugar só | Endereço da Meta fora de `packages/instagram` reprova o CI | regra 7 do `scripts/conferir-regras.mjs` |
| Respeitar os limites de uso (429, códigos 4, 17, 32, 613) | O provedor marca `limite` e para na hora; quem chama espera e tenta depois, nunca insiste | `ehLimiteDaMeta` e `ErroInstagram.limite` (`packages/instagram`) |
| Texto de até 1.000 bytes por mensagem | Resposta longa vai em partes, sem cortar palavra nem emoji | `partirTextoInstagram` |
| Até 50 postagens por dia | O limite é lido da Meta (`content_publishing_limit`) antes de publicar (I4) | provedor, fase I4 |
| Caminho para falar com uma pessoa | "Falar com um atendente" no menu do bot e a conversa em Conversas | motor do bot (I3) |
| Avisos da Meta são autênticos | Webhook sem a assinatura `X-Hub-Signature-256` do aplicativo volta 401 | `assinaturaMetaValida` |
| Token protegido | Cifrado com a chave da conta, nunca devolvido nem gravado em log | `chaveDaConta(..., 'instagram')` |
| Dados apagados quando pedem | Desconectar apaga o token; o pedido de exclusão da Meta apaga as conversas e o vínculo (I5) | `DELETE /instagram/:unidadeId`; I5 |

**O que é do dono, na Meta:** endereço da política de privacidade e da exclusão de dados no
aplicativo (a Meta pede os dois para publicar), uso só das permissões pedidas na revisão e nada
de comprar seguidores ou automatizar curtidas e comentários pelo sistema.

## Arquitetura

```mermaid
flowchart LR
  Meta[Instagram / Meta] -- webhook assinado --> API[/webhooks/instagram/]
  API -- fila instagram-entrada --> Worker
  Worker -- atenderMensagem(canal instagram) --> DB[(PostgreSQL)]
  Worker -- fila instagram-saida --> Meta
  Painel -- Conversas / Instagram --> API
  Worker -- rotina: renovar token, publicar agendadas --> Meta
```

- **`packages/instagram`** (novo, no molde de `packages/whatsapp`):
  - `ProvedorInstagram` com `perfil`, `enviarTexto`, `enviarImagem`, `criarContainer`,
    `statusDoContainer`, `publicar`, `limiteDePublicacao` e `renovarToken`, mais um provedor falso
    para os testes;
  - `lerWebhookInstagram` (texto, foto, figurinha, áudio, reação e eco das mensagens da própria
    conta), conferindo a assinatura `X-Hub-Signature-256` com o segredo do aplicativo.
- **Banco** (migração com `habilitar_isolamento_conta` em cada tabela nova):
  - `instagram_conexao`: `conta_id`, `unidade_id` (única), `ig_usuario_id` (único), `usuario`,
    `token_cifrado`, `token_expira_em`, `renovado_em`, `status`, `caiu_em` e `bot_modo`
    (desligado, sempre ou fora do horário);
  - `instagram_postagem`: unidade, legenda, fotos em ordem, `agendada_para`, status (rascunho,
    agendada, publicando, publicada, falhou), erro, id e link da mídia publicada, autor e
    `publicada_em`;
  - `mensagem` e `bot_sessao` ganham `canal` (`whatsapp` por padrão, ou `instagram`) e
    `instagram_id`. O `telefone` fica opcional só quando o canal é o Instagram (restrição no
    banco);
  - `cliente` ganha `instagram_id` e `instagram_usuario`, com (conta, `instagram_id`) único.
    Anonimizar o cliente apaga os dois.
- **Cliente do Instagram:** quem escreve pelo Direct vira cliente pelo `instagram_id`, sem
  telefone. Para juntar com o cliente do WhatsApp, a equipe usa "Vincular a um cliente" em
  Conversas, ou o fluxo do bot usa o bloco "Perguntar e guardar" com o telefone. A regra "um
  telefone, um cliente" continua valendo: ao vincular, o sistema busca com `variantesTelefone`.
- **Bot:** o mesmo `responder` do shared, com o menu publicado e as mensagens da unidade.
  Diferenças no Instagram:
  - nada de convite de avisos (RECEBER/SAIR), que é coisa do WhatsApp;
  - o PDF do fluxo vira um link para o arquivo, porque o Direct não recebe documento;
  - "Agendar pela conversa" funciona igual, se a conta tem a Agenda;
  - a IA (ADR 0020) responde no Instagram nas mesmas condições do WhatsApp.
- **Saída:** fila própria `instagram-saida`. Ela confere a janela de 24 horas
  (`dentroDaJanelaInstagram`, regra no shared com teste) e o ritmo da Meta. O `prepararEnvio` é a
  proteção dos números de WhatsApp e não se aplica aqui. Como o Instagram só tem respostas, a
  regra "nada automático de madrugada" já fica cumprida.
- **Foto da postagem:** o envio passa pelo mesmo tratamento das fotos do site e gera o JPEG.
  - A Meta busca a foto em `/instagram/midia/<id>?assinatura=…`, um endereço assinado que vale 24
    horas e só serve a foto da postagem;
  - depois de publicada, a foto fica guardada como as do site;
  - a foto nunca sai do endereço assinado antes de a postagem ser publicada.
- **Rotinas do worker:**
  - renovar o token aos 45 dias;
  - avisar o dono 7 dias antes de vencer, se a renovação falhar;
  - marcar como desconectado e avisar quando a Meta recusar o token;
  - publicar as agendadas na hora, conferindo o limite de 50.
- **Segurança:**
  - o token é cifrado com `chaveDaConta(contaId, 'instagram')` e nunca é devolvido pela API nem
    gravado em log ou auditoria;
  - o `.env` da VPS recebe `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` e
    `INSTAGRAM_WEBHOOK_TOKEN`, que nunca vão para o git;
  - o webhook sem assinatura válida volta 401;
  - quem pode: dono e gestor conectam e postam, e a recepção vê e responde as mensagens, como no
    WhatsApp. A matriz completa fica em `papeis-e-permissoes.md`.

## Fases

| Fase | Assunto | Esforço | Depende de |
| --- | --- | --- | --- |
| I0 | Aplicativo do Pente Fino na Meta (dono + administração) | P | conta de desenvolvedor da Meta, CNPJ para a verificação |
| I1 | Adicional na assinatura e conexão por token | M | I0 |
| I2 | Mensagens do Instagram em Conversas | M | I1 |
| I3 | Bot respondendo no Instagram | M | I2 |
| I4 | Postagens: publicar agora e agendar | M | I1 |
| I5 | Revisão da Meta e o botão "Conectar com o Instagram" | P de código, semanas de espera | I1 a I4 em produção (a Meta pede vídeo de cada permissão funcionando) |
| I6 | Depois, se pedirem: Reels e vídeo, comentários, resposta automática a comentário, números da conta | G | I5 |

**Ordem sugerida:** I0 → I1 → I2 → I3 → I4 → I5. As mensagens com o bot vêm primeiro, porque
quem chama no Direct quer resposta, e é ali que o sistema já é forte. A postagem pode andar junto
com I2 e I3, porque não depende delas.

### I0 · Aplicativo na Meta

- [x] Criar o aplicativo "Pente Fino" (tipo Empresa) com o produto "API do Instagram com login do
      Instagram".
- [ ] Verificar a empresa no Gerenciador de Negócios (CNPJ e documento). Isso é feito pelo dono.
- [x] Webhook do aplicativo em `https://<domínio>/api/webhooks/instagram`, com o campo `messages`.
- [x] Pôr `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` e `INSTAGRAM_WEBHOOK_TOKEN` no `.env` da VPS.
      Isso é feito pelo dono, nunca no chat nem no git.
- [x] Passo a passo em `producao.md`: cadastrar uma conta testadora e gerar o token.

### I1 · Adicional e conexão

- [x] Shared: `PRECO_INSTAGRAM`, `instagramIncluso`, `instagramCobrado`, `valorDoInstagram` e
      `valorDaCobranca(..., instagramContas)`; esquema zod do token; `deveRenovarTokenInstagram`;
      testes e o exemplo em `exemplos-das-regras.test.ts`.
- [x] Banco: a tabela `instagram_conexao` (com `token_desde`). Sem `conta.instagram_contratado`:
      conectar é contratar e a conta cadastrada é cobrada até o dono desconectar.
- [x] `packages/instagram`: provedor real e falso, `conta`, `assinarWebhook` e `renovarToken`.
- [x] API: `GET /instagram` (com o preço), `PUT` e `DELETE /instagram/:unidadeId`; o valor no
      Asaas muda ao conectar e desconectar e entra nas trocas de plano e licença.
- [x] Worker: rotina diária `instagram_tokens` (renova com 15 dias ou menos; token recusado vira
      "desconectado" com o aviso `instagram_caiu` ao dono).
- [x] Web: Configurações → Instagram (preço antes de conectar, passo a passo e a conta conectada)
      e "Com o Instagram" em Assinatura. Sem menu próprio: a aba fica em Configurações.
- [x] Administração: coluna Instagram na lista de contas e no CSV; o MRR usa o valor da
      assinatura com os adicionais (Automações, Agenda cobrada e Instagram), e o detalhe do "MRR
      por plano" mostra quanto o Instagram soma (`plataforma_contas()` com os adicionais).
- [x] `pnpm docs:gerar`, CHANGELOG e o CLAUDE.md com as regras novas.

### I2 · Mensagens em Conversas

- [x] Migração: `canal` em `mensagem` e `bot_sessao`, `contato_nome` em `bot_sessao`. Decisão na
      implementação: o contato fica em `telefone` como `ig:<IGSID>` (restrições no banco: canal
      instagram ⇔ prefixo `ig:`; o formato de telefone segue no WhatsApp). Assim a chave
      (unidade, telefone) continua única e todo o caminho da conversa serve aos dois canais, sem
      `instagram_id` nem colunas novas em `cliente` (o vínculo é `cliente_id`, por "Vincular a um
      cliente").
- [x] `POST /webhooks/instagram`: verificação, assinatura e fila `instagram-entrada`; a mesma
      mensagem duas vezes é descartada pelo id.
- [x] Shared: `podeEnviarNoInstagram` (já na etapa das regras), `contatoInstagram`,
      `igsidDoContato`, filas e tipos do Direct.
- [x] Conversas: ícone do canal e filtro "Todos, WhatsApp, Instagram"; @usuario do contato;
      responder pelo painel pela fila `instagram-saida`; aviso da janela fechada; "Vincular a um
      cliente" (existente ou novo); "Devolver ao bot" também no Direct, com o bot
      ligado no Instagram (13/12/2026; sem mensagem de encerramento).
- [x] Eco: a resposta pelo aplicativo do Instagram aparece "pelo celular"; o eco do que o painel
      mandou não duplica (comparado pelo texto: o id do eco não é o que a Meta devolve no envio).
      Conversa começada pela conta no aplicativo também entra, com a equipe (13/12/2026).
- [x] Conversas abre com o Instagram conectado mesmo em plano sem o bot (o Direct é do adicional).
- [x] Testes de banco (Direct que chega, eco, janela, restrições), da API de ponta a ponta com o
      provedor falso e do envio na Meta (marca HUMAN_AGENT e limite).

### I3 · Bot no Instagram

- [x] `instagram_conexao.bot_modo`: desligado (padrão), sempre ou só fora do horário. Na aba
      Instagram, "Conta e bot" (antes na tela Bot).
- [x] `responderNoDirectPeloBot` (o mesmo motor do `atenderMensagem`):
  - mesmo menu, mensagens, palavras-chave, "falar com atendente", "assumir" e "devolver ao bot";
  - sem o convite de avisos e sem o fluxo de anúncio;
  - não marca horário pela conversa: manda o link de agendamento (lá o cliente deixa o telefone
    e recebe os lembretes pelo WhatsApp);
  - foto e PDF viram link (`textosDoDirect`; o PDF do menu em `/f/<id>.pdf`);
  - a espera do atendente não volta ao bot com mensagem (seria mensagem não pedida).
- [x] A IA no Instagram nas mesmas regras da ADR 0020 (só se o dono ligou), só com preços, foto e
      chamar a equipe.
- [x] Simulador da tela Bot com a opção "Como no Instagram".
- [x] Testes do motor com o canal e de ponta a ponta.

### Aba Instagram (pedido do dono em 11/12/2026)

- [x] Item Instagram no menu (`/instagram`): Direct, "Conta e bot" (só o dono) e "Como funciona"
      (regras da Meta). As postagens (I4) são mais uma aba.
- [x] `conta.instagram_direct_em`: o Direct aparece também em Conversas (padrão) ou só na aba.
- [x] `conta.instagram_fluxo`: o bot usa o fluxo do WhatsApp (padrão) ou um só do Instagram
      (`bot_menu.canal`), editado na tela Bot.
- [x] A conexão saiu de Configurações (`?aba=instagram` redireciona).

### I4 · Postagens

- [x] Tabelas `instagram_postagem` e `instagram_foto`; fotos em `FOTOS_DIR/instagram/<id>.jpg`.
- [x] API (dono e gestor, na unidade que alcançam):
  - `GET` e `POST /instagram/postagens` (rascunho, agora ou agendar);
  - `PUT` e `DELETE /instagram/postagens/:id` (só antes de sair);
  - `POST /instagram/postagens/fotos` (a foto sobe antes, para a prévia);
  - endereço assinado `/f/ig-<id>.jpg?ate=...&a=...` (`/publico/instagram/:arquivo`), um dia.
- [x] Shared: legenda (2.200 letras, 30 hashtags, 20 menções), fotos (1 a 10, corte para 4:5 a
      1,91:1) e horário (10 minutos a 180 dias à frente), com testes.
- [x] Worker (fila `instagram-postagens`: "agora" na hora e uma passada por minuto):
  - reserva a postagem, confere a cota (`content_publishing_limit`), cria o contêiner, espera
    ficar pronto, publica e guarda o link;
  - limite da Meta: espera 30 minutos, até um dia; outra falha: mais uma tentativa;
  - contêiner guardado antes de publicar e conferido antes de repetir: não publica duas vezes;
  - falhou: aviso `instagram_postagem_falhou` a dono e gestor.
- [x] Aba Postagens: nova postagem com a prévia do feed, "Não saíram", "Agendadas", "Rascunhos" e
      "Publicadas" (com o link).
- [x] Testes: shared, provedor, worker, banco, API de ponta a ponta e a tela no Playwright.
- [ ] Conferir com uma conta testadora de verdade (depois da I0). A documentação da Meta diz 50 e
      100 postagens por dia em páginas diferentes: o sistema usa o número que a API devolver.

### I5 · Revisão da Meta e botão de conectar

- [ ] Gravar o vídeo de cada permissão, escrever o uso e mandar a revisão (dono; roteiro em
      [producao.md](producao.md)).
- [x] Botão "Conectar com o Instagram": login unificado da Meta, código trocado pelo token no
      servidor, estado cifrado que só vale 15 minutos e para quem começou; o login com mais de uma
      conta pergunta qual fica na unidade. O token colado continua como alternativa.
- [x] Conferir o login com uma conta testadora de verdade (a resposta da troca do código não está (feito em 12/12/2026)
      na documentação).
- [x] Human Agent pronta, desligada até a Meta aprovar (`INSTAGRAM_HUMANO_LIBERADO`).
- [x] Exclusão de dados (`POST /webhooks/instagram/exclusao`, `signed_request`): apaga as conversas
      da pessoa em todas as contas, desconecta se o id for de uma conta conectada, e
      `/exclusao-instagram?codigo=...` mostra o andamento. O id da pessoa sai do pedido no fim. A
      Meta manda o id da pessoa no aplicativo, que pode não ser o do Direct: sem achar nada, a página
      diz isso e dá o e-mail de privacidade.

## Riscos

- **A revisão da Meta demora ou recusa.** Enquanto isso, só entram as contas cadastradas como
  testadoras. O piloto funciona, mas a venda em escala espera a I5.
- **O token vence sem ninguém ver.** A renovação automática aos 45 dias e o aviso 7 dias antes
  cobrem isso. O token vencido não volta, e o dono precisa gerar outro.
- **Regras da Meta mudam** (limites e nomes de permissão já mudaram em 2024 e 2025). Tudo passa
  por `packages/instagram`, para a troca ficar num lugar só.
- **Cliente em dobro:** a mesma pessoa no WhatsApp e no Instagram vira dois clientes até alguém
  vincular. Aceitável, porque o Instagram não dá o telefone.

## Respostas do dono (11/12/2026)

1. **Preço:** por conta do Instagram conectada, igual ao WhatsApp.
2. **Pro e Premium:** incluído, como a Agenda. Pagam o Agenda, o Básico e a Licença Atendimento.
3. **Bot no Instagram:** começa desligado, e o dono liga na tela Bot quando precisar.
