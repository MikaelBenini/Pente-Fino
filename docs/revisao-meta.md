# Revisão da Meta: textos e gravações

O que preencher em "Solicitação de análise do app" (documentação da Meta lida em 12/12/2026). A
configuração do aplicativo e do servidor está em [producao.md](producao.md).

## O que fica no pedido

| Permissão | No pedido? | Por quê |
| --- | --- | --- |
| `instagram_basic` | Sim | Saber qual conta o negócio conectou |
| `instagram_manage_messages` | Sim | Receber e responder o Direct |
| `instagram_content_publish` | Sim | Publicar e agendar fotos |
| Human Agent | Depois | O recurso está desligado no sistema (`INSTAGRAM_HUMANO_LIBERADO`), então não dá para gravar |
| `instagram_manage_events`, `ads_*`, `business_management`, `catalog_management` e as outras | Não | O sistema não usa |

Se o formulário disser que falta uma dependência (como faz com `instagram_basic`), inclua só a que
ele pedir.

## Antes de enviar

- Uma chamada de API com sucesso por permissão, nos 30 dias antes do envio. A contagem aparece em
  até 2 dias.
- Botão "Conectar com o Instagram" funcionando (`INSTAGRAM_LOGIN_CONFIG_ID` no servidor): a
  gravação precisa mostrar o login inteiro.

## Textos (em inglês, para o analista)

**instagram_basic**

> Pente Fino is a management platform for service businesses such as barbershops and salons in
> Brazil. The business owner clicks "Conectar com o Instagram" (Connect with Instagram), logs in
> with Meta and chooses their professional account. We use instagram_basic to read the account ID
> and username, so we can show the owner which account is connected and link messages and posts to
> the right business. The owner can disconnect at any time on the same screen.

**instagram_manage_messages**

> We use instagram_manage_messages so a business can receive and answer its own customers' Instagram
> Direct messages inside the Pente Fino inbox. When a customer writes to the business, the message
> appears in the inbox and a team member replies from there. The owner can also turn on an automatic
> reply menu (off by default) that answers common questions, such as prices, address and the booking
> link, and lets the customer ask for a person. The business never starts a conversation: replies are
> only sent to people who wrote first, within 24 hours of their last message. We do not send
> promotions or bulk messages.

**instagram_content_publish**

> We use instagram_content_publish so a business can publish photos to its own Instagram feed from
> Pente Fino. The owner or manager selects 1 to 10 photos, writes a caption, sees a preview, and
> chooses to publish now or schedule a date and time. Nothing is published without this action by the
> user. After publishing, the screen shows a link to the post on Instagram.

## Gravações

Uma por permissão, em 1080p, janela de no máximo 1440 px de largura, sem áudio. A tela está em
português, então ponha legendas curtas em inglês. Comece fora da conta e mostre o login inteiro. Não
mostre chaves, senhas nem conversas de clientes de verdade.

1. **instagram_basic:** entrar no Pente Fino → Instagram → Conta e bot → "Conectar com o Instagram" →
   login e autorização na Meta → volta com "Conectado como @conta".
   Legendas: `Owner logs in to Pente Fino` · `Owner connects Instagram through Meta login` ·
   `Connected account username is displayed`.
2. **instagram_manage_messages:** o login, como no 1 → no celular, outra conta escreve no Direct → a
   mensagem chega no painel → a equipe responde → a resposta aparece no celular.
   Legendas: `Customer sends a Direct message` · `Message arrives in the Pente Fino inbox` ·
   `Team member replies` · `Customer receives the reply on Instagram`.
3. **instagram_content_publish:** o login, como no 1 → Instagram → Postagens → escolher a foto e a
   legenda → "Publicar agora" → abrir a postagem no Instagram.
   Legendas: `Owner selects a photo and writes a caption` · `Owner clicks Publish now` ·
   `The post is live on Instagram`.

## Instruções para o analista

Crie antes uma conta de teste no Pente Fino, sem dados de clientes. O acesso vai só no formulário da
Meta, nunca neste arquivo.

> 1. Open the Pente Fino website and click "Entrar" (Log in). Use the test email and password below.
> 2. In the menu, open "Instagram", then "Conta e bot" (Account and bot).
> 3. Click "Conectar com o Instagram", log in with your Instagram professional test account and allow
>    access. The connected username is displayed. (instagram_basic)
> 4. From another Instagram account, send a Direct message to the connected account. Open the Direct
>    inbox in the "Instagram" section, open the conversation and reply. (instagram_manage_messages)
> 5. Open "Postagens" (Posts), choose a photo, write a caption and click "Publicar agora" (Publish
>    now). Open the link to see the post. (instagram_content_publish)
