# 0026 · Instagram como adicional: mensagens, bot e postagens

- **Status:** Aceita (respostas do dono em 11/12/2026)
- **Data:** 2026-12-11
- **Plano:** [plano-instagram.md](../plano-instagram.md)

## Contexto

O dono pediu (11/12/2026) um assistente do Instagram: fazer postagens, ver as mensagens do
Direct e pôr o bot para responder quando precisar, igual ao WhatsApp. O acesso é por token, e o
recurso é vendido como adicional de R$ 10,00, igual à Agenda (ADR 0021).

Na Meta:

- só conta profissional tem API;
- o token longo vale 60 dias e pode ser renovado;
- as mensagens chegam por webhook ao aplicativo dono do token;
- atender contas de terceiros exige a revisão do aplicativo;
- o bot só responde até 24 horas depois da última mensagem do cliente;
- a API publica até 50 postagens por dia, com a foto num endereço público.

## Decisão

- **Adicional Instagram:** R$ 10,00 por mês (anual R$ 8,25) **por conta do Instagram
  conectada**, uma por unidade, igual ao "por número" do WhatsApp (`PRECO_INSTAGRAM`,
  `conta.instagram_contratado`, `temInstagram`). **Incluído no Pro e no Premium** (como a Agenda);
  pagam o Agenda, o Básico e a Licença Atendimento (`instagramIncluso`, `instagramCobrado`). O
  dono contrata em Configurações → Assinatura.
- **Token do aplicativo do Pente Fino:** até a revisão da Meta, a administração cadastra a conta
  como testadora e o dono cola o token gerado no aplicativo do Pente Fino. Depois da revisão, entra
  o botão "Conectar com o Instagram", e o campo do token some da tela (12/12/2026: só confundia o
  cliente); ele aparece só em servidor sem o login configurado, para teste. O token:
  - é cifrado com `chaveDaConta(..., 'instagram')`;
  - nunca é devolvido nem gravado em log;
  - é renovado sozinho aos 45 dias, com aviso ao dono se falhar.
- **Uma tela de conversas:** o Direct entra em Conversas, ao lado do WhatsApp, com o canal na
  mensagem e na sessão (`canal`, `instagram_id`). O cliente do Instagram pode não ter telefone, e
  a equipe vincula ao cliente do WhatsApp quando souber quem é.
- **O mesmo bot:** o mesmo `responder`, menu, mensagens e fluxo. Desligado por padrão no
  Instagram: o dono escolhe entre desligado, sempre ou só fora do horário. Sem convite de avisos,
  e sem nenhuma mensagem proativa no Instagram: lembrete, campanha e aniversário continuam só no
  WhatsApp. A saída é pela fila `instagram-saida`, que confere a janela de 24 horas
  (`dentroDaJanelaInstagram`).
- **Postagens** numa tela própria (Instagram): foto ou carrossel com legenda, agora ou agendada,
  publicada pelo worker. A foto fica num endereço assinado de 24 horas só para a Meta buscar.
- **Tudo da Meta em `packages/instagram`** (provedor real e falso, leitura do webhook com
  assinatura), no molde de `packages/whatsapp`.

## Consequências

- As regras da Meta ficam no código e no CI (pedido do dono em 11/12/2026): `podeEnviarNoInstagram` e o tipo `AutorizacaoInstagram`, `partirTextoInstagram`, `ErroInstagram.limite` e a regra 7 do `regras:conferir`. A tabela completa está no plano, em "Regras da Meta que o sistema garante".

- `mensagem.telefone` e `bot_sessao.telefone` ficam opcionais só no canal Instagram (restrição no
  banco), e as consultas do WhatsApp passam a filtrar o canal.
- `precoPorMes` e `valorDaCobranca` ganham a quantidade de contas do Instagram, e a tabela de
  planos gerada mostra o adicional.
- A venda em escala depende da revisão da Meta e da verificação da empresa. Antes disso, só as
  contas testadoras.
- Reels, vídeo, comentários e números da conta ficam fora desta decisão (fase I6, só se pedirem).

## Atualização de 11/12/2026: aba Instagram

Pedido do dono: quem só cuida do Instagram não deve ter o Direct misturado com o WhatsApp. O
Instagram ganha uma aba própria no menu (`/instagram`), com o Direct, a conta e o bot de cada
unidade (só o dono) e as regras da Meta; as postagens (I4) entram nela. O Direct na aba é o mesmo
painel da tela Conversas filtrado pelo canal (`PainelConversas canal="instagram"`, `GET
/conversas?canal=instagram`), não uma segunda tela. O dono escolhe onde o Direct aparece
(`conta.instagram_direct_em`): em Conversas também (padrão, como era) ou só na aba Instagram;
nesse caso a tela Conversas, a contagem de "esperando" e o menu sem o bot ficam só com o WhatsApp.
A conexão saiu de Configurações e a escolha do bot no Direct saiu da tela Bot.

O bot no Direct também pode ter um fluxo próprio (`conta.instagram_fluxo`, `bot_menu.canal`): o
padrão é usar o do WhatsApp; "Criar um diferente" copia o menu e libera a edição na tela Bot. É um
fluxo por conta, não por unidade, e só o menu muda: mensagens prontas, horário e IA são os mesmos.

## Atualização de 12/12/2026: postagens (I4)

- A foto sobe antes da postagem e já sai na proporção que a Meta aceita, cortada no meio; a prévia
  mostra o resultado. Só fotos: vídeo, Reels e Stories seguem fora.
- O endereço assinado vale cerca de um dia e é o mesmo das miniaturas no painel: rascunho nunca fica
  em endereço aberto.
- O limite diário é o que a Meta devolver em `content_publishing_limit` (a documentação dela diz 50
  numa página e 100 em outra). Cheio, a postagem espera em vez de falhar.
- Preferimos "não confirmou, confira no perfil" a publicar de novo: postagem repetida no perfil do
  cliente é pior que uma falha avisada.

## Atualização de 12/12/2026: login da Meta e exclusão de dados (I5)

- O botão usa o login unificado (o recomendado pela Meta e o que o aplicativo já tem). O token nunca
  passa pelo navegador: com mais de uma conta liberada, ele espera a escolha no Redis, cifrado, por 15
  minutos.
- O pedido de exclusão não tem conta: fica numa tabela própria, com o código e as datas. Apagamos o
  Direct da pessoa em todas as contas; a ficha do cliente continua sendo do negócio.
