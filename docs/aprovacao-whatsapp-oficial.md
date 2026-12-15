# Aprovar a API oficial do WhatsApp na Meta

Passo a passo para o dono, do começo ao fim. Documentação da Meta lida em 14/12/2026; os nomes dos
menus podem mudar um pouco. **Nenhuma chave entra neste arquivo nem em conversa:** vai direto no `.env`
do servidor.

| Etapa | Quem espera quem | Tempo |
| --- | --- | --- |
| 1. Portfólio e verificação da empresa | A Meta confere o CNPJ | De minutos a alguns dias |
| 2 a 5. Aplicativo, login, avisos e servidor | Você | Cerca de 1 hora |
| 6. Testar e gravar os vídeos | Você | Cerca de 1 hora |
| 7. Pedir a análise | A Meta responde | Cerca de 1 dia, segundo ela; pode passar disso |

## Situação

- [x] Empresa já verificada no portfólio "nossopentefino" (14/12/2026). A Meta não ofereceu criar outro
      portfólio, então o WhatsApp ficou junto do Instagram e dos anúncios: começar com poucos clientes.
- [x] Aplicativo "Seu pente fino Whats" criado, separado do aplicativo do Instagram.
- [x] Login do Facebook para Empresas e configuração do Embedded Signup.
- [x] Chaves no servidor, avisos da Meta (webhook) e vídeos (14/12/2026).
- [x] Análise aprovada em 15/12/2026: `whatsapp_business_messaging`, `whatsapp_business_management` e
      `public_profile`. O número do dono, que está no WhatsApp Business do celular, conectou e funciona.
- [x] Liberado para todos os clientes em 15/12/2026 (`WHATSAPP_OFICIAL_LIBERADO=*`).

## Antes de começar

- [ ] CNPJ com nome, endereço e telefone iguais aos do documento, e o cartão CNPJ em PDF.
- [ ] Site no ar com a política de privacidade: `https://seupentefino.com.br/privacidade`.
- [ ] Um celular com o **WhatsApp Business** atualizado e um número **que já tenha uso**. Não use o
      número principal da empresa no primeiro teste.
- [ ] Outro celular, com WhatsApp comum, para fazer o papel do cliente.
- [ ] Um cartão de crédito para as mensagens de teste (centavos).

**Dois cuidados, por relatos de 2026 no fórum da Meta:**

- Use um **portfólio empresarial separado** do que cuida do Instagram e dos anúncios. Houve empresas
  com o portfólio do WhatsApp restrito sem explicação; separado, o resto continua funcionando. Se a
  Meta não deixar verificar o mesmo CNPJ em dois portfólios, use o atual e siga.
- **Não toque em "Claim test number"** (número de teste) no painel. Uma empresa relatou restrição
  minutos depois de usar esse botão.

## 1. Verificar a empresa

1. Abra [business.facebook.com](https://business.facebook.com) e crie o portfólio "Pente Fino
   WhatsApp". Ligue a verificação em duas etapas na sua conta do Facebook.
2. Em **Configurações → Central de segurança**, toque em **Iniciar verificação**. Se o botão não
   aparecer, ele surge no aplicativo, na etapa 2, em **Tech Provider onboarding**.
3. Preencha nome, endereço, telefone, e-mail e site iguais aos do CNPJ, confirme por e-mail, telefone
   ou domínio e envie o cartão CNPJ se pedirem.
4. Espere aparecer **Verificada**. Sem isso, a Meta não deixa pedir a análise.

## 2. Criar o aplicativo

1. Em [developers.facebook.com/apps](https://developers.facebook.com/apps), toque em **Criar
   aplicativo**. Nome: "Pente Fino WhatsApp".
2. Caso de uso: **Conectar-se com clientes pelo WhatsApp**. Portfólio: o da etapa 1.
3. Em **Configurações do app → Básico**, preencha ícone, categoria (negócios), e-mail de contato,
   domínio `seupentefino.com.br` e a política de privacidade.
4. Em **Casos de uso → Personalizar → Tech Provider onboarding**, escolha seguir **sem parceiro**.

Não use o aplicativo do Instagram: a análise dele está em andamento e não deve ser mexida.

## 3. Configurar a janela de conexão

1. No menu, abra **Login do Facebook para Empresas → Configurações**.
2. Ligue: login do cliente OAuth, login OAuth na web, HTTPS obrigatório, login com o navegador
   incorporado e **login com o SDK do JavaScript**.
3. Em **Domínios permitidos para o SDK** e em **URIs de redirecionamento**, ponha
   `https://seupentefino.com.br/`.
4. Em **Configurações** (Configurations), crie uma configuração do tipo **WhatsApp Embedded Signup**,
   com:
   - token **sem vencimento** (o modelo pronto vence em 60 dias, e cada cliente teria de reconectar);
   - só as permissões `whatsapp_business_management` e `whatsapp_business_messaging`;
   - só a conta do WhatsApp como item pedido, sem catálogo nem anúncios;
   - em **Products**, só **WhatsApp Cloud API**. Essa escolha não muda depois: sem ela, a janela pede
     "Conjunto de dados" (pixel) e não termina.
5. Guarde o **ID da configuração**.

## 4. Pôr as chaves no servidor

No servidor, `cd /opt/barbearia && nano .env`, no fim do arquivo:

```
WHATSAPP_APP_ID=          (id do aplicativo da etapa 2)
WHATSAPP_APP_SECRET=      (Configurações do app → Básico → Chave secreta)
WHATSAPP_LOGIN_CONFIG_ID= (id da etapa 3)
WHATSAPP_OFICIAL_WEBHOOK_TOKEN= (crie com: openssl rand -hex 32)
WHATSAPP_OFICIAL_LIBERADO=      (o seu e-mail de login no Pente Fino)
```

Depois rode `./atualizar.sh`.

Com o seu e-mail na lista, só você vê a opção.

## 5. Ligar os avisos da Meta

Em **Casos de uso → Personalizar → Configuração** (Webhooks), objeto **WhatsApp Business Account**:

1. URL: `https://api.seupentefino.com.br/webhooks/whatsapp-oficial`.
2. Token de verificação: o mesmo `WHATSAPP_OFICIAL_WEBHOOK_TOKEN`. Toque em **Verificar e salvar**.
3. Assine os campos: `messages`, `smb_message_echoes`, `account_update`,
   `message_template_status_update`, `template_category_update` e `flows` (a tela de agendar).

## 6. Testar e gravar os vídeos

A sua conta do Facebook precisa ser administradora do aplicativo: antes da análise, só
administradores e desenvolvedores conseguem conectar.

1. No Pente Fino, abra **Bot → Conexão → API oficial da Meta → Conectar com a Meta** e siga a janela.
   **Antes da análise, o número que está no WhatsApp Business do celular não conecta** (erro 3441107:
   isso pede acesso avançado). Grave o vídeo 1 com o número de teste da Meta, em WhatsApp → Configuração
   da API, ou conecte o número digital que a Meta oferece.
2. Deve aparecer **Conectado**, com a lista "Textos dos avisos".
3. Do outro celular, mande "oi" e veja o menu chegar com botões. Toque em um e siga a conversa.
4. Cadastre o cartão em [business.facebook.com/wa/manage/home](https://business.facebook.com/wa/manage/home/).

Se algo falhar, anote a mensagem da tela e me avise: é a primeira vez que o código fala com a Meta de
verdade.

**Grave dois vídeos separados**, um por permissão, sem mostrar chaves, senhas nem clientes reais. Ponha
legendas curtas em inglês, porque a tela está em português.

| Vídeo | Permissão | O que mostrar | Legendas |
| --- | --- | --- | --- |
| 1 | `whatsapp_business_messaging` | Conversas → escrever uma resposta no Pente Fino → enviar → a mesma mensagem chegando no outro celular | `Business replies from Pente Fino` · `Customer receives the message on WhatsApp` |
| 2 | `whatsapp_business_management` | No Gerenciador do WhatsApp: Modelos de mensagem → Criar modelo → preencher um lembrete → enviar. Depois, no Pente Fino, a lista "Textos dos avisos" com a situação | `Creating a message template` · `Template status shown in Pente Fino` |

A Meta aceita o Gerenciador do WhatsApp no vídeo 2.

## 7. Pedir a análise

Em **Tech Provider onboarding → Begin App Review**, peça **acesso avançado** só às duas permissões.
Pedir o que não usamos é motivo comum de recusa. Cole os textos, anexe o vídeo de cada uma e confira se
o pedido foi **enviado**, porque rascunho não é analisado.

**whatsapp_business_messaging**

> Pente Fino is a management platform for service businesses such as barbershops and salons in Brazil.
> Each business connects its own WhatsApp Business number through Embedded Signup. We use
> whatsapp_business_messaging so the business can answer its own customers: an automatic menu with
> buttons and lists (prices, address, booking) replies to people who write first, and team members reply
> from the Pente Fino inbox. Outside the 24-hour window we only send approved templates, such as
> appointment reminders. Customers can reply SAIR to stop receiving messages. We do not send bulk
> messages.

**whatsapp_business_management**

> We use whatsapp_business_management to read the phone number of the WhatsApp Business account that the
> business owner connects through Embedded Signup, to subscribe our app to that account's webhooks, and
> to create and check the status of the message templates used for appointment reminders and service
> notices. The owner sees the status of each template in Pente Fino and can disconnect at any time.

**Instruções para o analista.** Crie antes uma conta de teste no Pente Fino, sem dados de clientes, e
ponha o e-mail dela em `WHATSAPP_OFICIAL_LIBERADO`. O acesso vai só no formulário da Meta.

> 1. Open https://seupentefino.com.br and click "Entrar" (Log in). Use the test email and password below.
> 2. In the menu, open "Bot", then "Conexão" (Connection).
> 3. Select "API oficial da Meta" and click "Conectar com a Meta" to open Embedded Signup.
> 4. Send a WhatsApp message to the connected number. The automatic menu replies with buttons.
> 5. Open "Conversas" (Inbox) to see the conversation and reply. (whatsapp_business_messaging)
> 6. Back in "Conexão", open "Textos dos avisos" to see the templates and their status.
>    (whatsapp_business_management)

## 8. Depois de aprovado

1. Ponha o aplicativo em modo **Publicado** (Live): sem isso, as mensagens de verdade não chegam.
2. Cadastre o cartão na conta do WhatsApp (Configurações de pagamento): sem ele, os avisos não saem.
3. Ponha `*` em `WHATSAPP_OFICIAL_LIBERADO` para todos verem a opção (feito em 15/12/2026).

## Problemas que já aconteceram

| O que aparece | Por quê | O que fazer |
| --- | --- | --- |
| A janela pede "Conjunto de dados" | Configuração sem o produto WhatsApp Cloud API | Criar outra configuração (etapa 3) e trocar o ID no servidor |
| Erro 3441107 com o número do WhatsApp Business | Acesso avançado ainda não aprovado | Esperar a análise; até lá, número de teste ou digital |
| "O número já está no seu portfólio" | O WhatsApp Business do celular foi ligado ao Facebook (conta do tipo "Aplicativo WhatsApp Business") | No celular: Configurações → Ferramentas comerciais → Facebook e Instagram → desvincular; depois conectar de novo |
| Número digital da Meta conectado, mas sem mensagens | Número fora do celular precisa do registro com PIN | O sistema registra sozinho desde 15/12/2026 (#403); desconectar e conectar de novo |
| Erro de "Verificação em duas etapas" ao conectar | O número já tem outra senha de 6 dígitos | Gerenciador do WhatsApp → Telefones → engrenagem → desligar a senha e conectar de novo |

## Se a Meta recusar

Ela diz qual permissão e o motivo. Os mais comuns são vídeo que mostra as duas permissões juntas, falta
do texto e permissão a mais. Mande o motivo para mim, corrija só aquilo e envie de novo.

## Fontes

- [Tornar-se provedor de tecnologia](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers)
- [Análise do aplicativo](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/app-review)
- [Janela de conexão (Embedded Signup)](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/implementation)
- [Fim da verificação de acesso, 09/10/2026](https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/)
- [Relatos de portfólios restritos](https://developers.facebook.com/community/threads/891379180714484/)
- [Termos da plataforma (IA)](https://www.whatsapp.com/legal/business-solution-terms/)
