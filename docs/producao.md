# Produção (VPS)

Uma VPS Ubuntu 24.04 (Hostinger) com Docker Compose atrás do Caddy. Tudo fica em `/opt/barbearia`:
`docker-compose.prod.yml`, `Caddyfile`, `postgres/init/`, os scripts e o `.env` (permissão 600,
nunca sai do servidor). Os arquivos vêm de `infra/` no repositório.

## Acesso

- SSH só por chave, usuário `deploy` (sudo). Root e senha bloqueados no SSH.
- Sem a chave: terminal do navegador no painel da Hostinger, com a senha de root.
- Fail2ban bloqueia quem erra o login; para liberar um IP: `sudo fail2ban-client set sshd unbanip <ip>`.
- Firewall (UFW): só 22, 80 e 443. Banco, Redis e Evolution API nunca publicam porta.

## Primeira instalação

1. DNS: registros A de `@`, `www`, `app`, `api` e `wa` apontando para o IP da VPS (o site fica no domínio principal; `www` e `app.` redirecionam para ele).
2. `cd /opt/barbearia && ./instalar.sh seudominio.com.br voce@email.com` — cria o `.env` com as
   senhas sorteadas no próprio servidor.
3. `./atualizar.sh` — baixa as imagens, roda as migrações e sobe tudo; o Caddy emite o HTTPS.
4. `./admin.sh --email voce@email.com --nome "Seu Nome"` — cria quem administra (`/admin`).
5. E-mail e Asaas: `nano .env` (campos marcados com PREENCHER) e `./atualizar.sh` de novo.
   **Valor com `$` vai entre aspas simples** (`ASAAS_API_KEY='$aact_...'`): sem elas, o Docker
   Compose lê o `$` como variável, passa o valor **vazio** para a API e escreve o valor inteiro num
   aviso, que vai para o log público do deploy (aconteceu em 15/11). O `atualizar.sh` avisa o nome
   da variável que está assim e esconde o valor do aviso.
   O SMTP também pode ser configurado em `/admin → Configurações`.

## Asaas: cobrança e clube online

- A conta do Pente Fino no Asaas precisa ser de **pessoa jurídica (CNPJ)**: só ela cria as subcontas
  das barbearias para o clube online (com conta de CPF o Asaas responde 403).
- Webhook no Asaas (Integrações → Webhooks): `https://api.seudominio/webhooks/asaas`, com o token
  `ASAAS_WEBHOOK_TOKEN`, eventos de cobrança **e de nota fiscal** (`INVOICE_*`). O mesmo webhook
  atende a assinatura do sistema, as mensalidades do clube online e a situação das notas.
- **Webhook recusado (401) com a chave certa** (20/11/2026): o `asaas-access-token` é o token do
  **webhook**, não a `ASAAS_API_KEY`. Todo webhook cadastrado para essa URL precisa do mesmo token,
  inclusive o **"Webhook para chaves de API"** (eventos `ACCESS_TOKEN_*`), que o Asaas cria à parte:
  sem token ele é recusado, o Asaas penaliza a fila e parece problema da chave. Corrija o token nele
  ou apague esse webhook (o sistema não precisa dele). A Saúde do sistema → "Webhooks recusados"
  mostra o motivo (sem token, token diferente, servidor sem token) e o evento de cada recusa.
  Depois, em Integrações → Webhooks, reative a fila e reenvie os eventos pausados.
- Aviso `ACCESS_TOKEN_DELETED`/`_DISABLED` da chave usada no servidor: a API do Asaas para de
  responder. Gere outra chave, ponha no `.env` (`ASAAS_API_KEY='$aact_...'`, com aspas simples) e
  `docker compose up -d api worker`.
- A taxa do clube online fica em `/admin` → Configurações → "Clube online".
- Nota fiscal das mensalidades (NFS-e): primeiro, no painel do Asaas, Notas fiscais →
  Configurações (inscrição municipal, regime, certificado ou senha da prefeitura). Depois, em
  `/admin` → Configurações → "Nota fiscal das mensalidades": escolha o serviço (código e ISS
  conferidos com o contador) e salve, mesmo com a emissão desligada. "Conferir de novo no Asaas"
  diz o que falta (dados fiscais, inscrição de exemplo, o acesso que a prefeitura exige); só com
  "Tudo conferido" a emissão liga. Então marque "Emitir nota fiscal", salve e clique em "Aplicar
  às assinaturas atuais". As assinaturas novas já saem com a nota; o Asaas manda a nota por
  e-mail para a barbearia, que também a baixa na fatura (Configurações → Assinatura). Acompanhe a
  primeira nota em Saúde do sistema → "Nota fiscal das mensalidades": nota que não sai aparece
  lá com o motivo da prefeitura.
- Sem o acesso fiscal, deixe a emissão desligada: nada muda para as barbearias, as mensalidades
  seguem cobradas normalmente, só sem nota.

## Instagram: aplicativo do Pente Fino na Meta (ADR 0026)

- Aplicativo em developers.facebook.com, ligado a um portfólio empresarial, com o caso de uso
  **Gerenciar mensagens e conteúdo no Instagram** e a configuração **API com login unificado**.
- **Webhook** (Webhooks do aplicativo → objeto **Instagram**):
  - URL de callback: `https://api.seudominio/webhooks/instagram`;
  - Token de verificação: um texto aleatório criado por você (`openssl rand -hex 32`), o mesmo em
    `INSTAGRAM_WEBHOOK_TOKEN` no `.env` do servidor;
  - campo **messages** assinado.
- `INSTAGRAM_APP_SECRET` no `.env`: a **Chave secreta do aplicativo** (Configurações do app →
  Básico). Confere a assinatura `X-Hub-Signature-256` de cada aviso; sem ela, o webhook recusa
  tudo (401) e a aba Instagram ("Conta e bot") avisa que a ligação ainda está sendo liberada.
- Depois de pôr as duas no `.env`, suba a API
  (`docker compose --env-file .env -f docker-compose.prod.yml up -d api`) e só então clique em
  "Verificar e salvar" na Meta: ela chama a URL e espera o desafio de volta.
- Até a revisão da Meta, só as contas testadoras funcionam: em Funções do aplicativo → Testadores
  do Instagram, convide a conta; o dono aceita no Instagram (Configurações → Apps e sites →
  Convites de testador), gera o token no painel e cola na aba Instagram, "Conta e bot".

### Botão "Conectar com o Instagram" (I5)

1. No aplicativo da Meta, em **API do Instagram com login unificado**, crie uma configuração de
   login com as permissões `instagram_basic`, `instagram_manage_messages` e
   `instagram_content_publish`. Se a Meta deixar escolher a validade do token, escolha **sem
   validade** (com validade, o dono reconecta quando vencer).
2. Endereço de retorno da configuração: `https://seudominio/instagram/retorno`, igual, sem barra no
   fim.
3. No `.env` do servidor: `INSTAGRAM_APP_ID` (id do aplicativo, o da Meta e não o "do Instagram") e
   `INSTAGRAM_LOGIN_CONFIG_ID` (id da configuração). Suba a API de novo. Sem os dois, a tela mostra o
   campo do token (só para teste); com os dois, mostra só o botão.
4. Teste com uma conta testadora antes da revisão: a troca do código e a validade do token só se
   confirmam com a Meta de verdade.

### Revisão da Meta: roteiro do dono (I5)

Antes de mandar:

- empresa verificada no portfólio empresarial;
- **URL da política de privacidade:** `https://seudominio/privacidade`;
- **URL de solicitação de exclusão de dados:**
  `https://api.seudominio/webhooks/instagram/exclusao` (a pessoa acompanha em
  `/exclusao-instagram?codigo=...`);
- ícone, categoria e e-mail de contato do aplicativo preenchidos.

Um vídeo da tela por permissão, começando no login e com a conta testadora:

| Permissão | O que mostrar | Para que usamos |
| --- | --- | --- |
| `instagram_basic` | Conta e bot → Conectar com o Instagram → o @ da conta aparece conectado | Mostrar ao negócio qual conta ele conectou |
| `instagram_manage_messages` | Outra conta manda mensagem no Direct → ela chega no painel → a equipe responde → a resposta aparece no Instagram | O negócio responder os próprios clientes pelo painel, só quem escreveu primeiro |
| `instagram_content_publish` | Postagens → escolher foto e legenda → Publicar agora → abrir a postagem no Instagram | O negócio publicar e agendar as próprias fotos |
| Human Agent | Conversa com mais de 24 horas respondida por uma pessoa da equipe | Responder dúvida que chegou fora do expediente, até 7 dias, sempre por uma pessoa |

Human Agent: o vídeo precisa da função ligada. Grave num ambiente de teste com
`INSTAGRAM_HUMANO_LIBERADO` em `true`.

Depois da aprovação, no código: `INSTAGRAM_LIBERADO` para `true` (`planos.ts`) e, se a Human Agent
for aprovada, `INSTAGRAM_HUMANO_LIBERADO` para `true` (`regras-instagram.ts`).

## API oficial do WhatsApp (ADR 0038)

O passo a passo na Meta está em [aprovacao-whatsapp-oficial.md](aprovacao-whatsapp-oficial.md). No
`.env` do servidor:

| Variável | De onde vem |
| --- | --- |
| `WHATSAPP_APP_ID` | Id do aplicativo do WhatsApp na Meta |
| `WHATSAPP_APP_SECRET` | Chave secreta do mesmo aplicativo (não é a do Instagram) |
| `WHATSAPP_LOGIN_CONFIG_ID` | Id da configuração do login (Embedded Signup) |
| `WHATSAPP_OFICIAL_WEBHOOK_TOKEN` | Criado por você (`openssl rand -hex 32`), igual ao cadastrado na Meta |
| `WHATSAPP_OFICIAL_LIBERADO` | E-mails de quem vê a opção, separados por vírgula; `*` = todos; vazio = ninguém |

Depois: `docker compose --env-file .env -f docker-compose.prod.yml up -d api worker`. Sem as três
primeiras, a opção não aparece para ninguém. Tirar um e-mail da lista não desconecta quem já ligou.

## Agenda Google: projeto no Google Cloud (ADR 0030)

Sem as duas chaves, a opção não aparece no Perfil de ninguém.

1. Em console.cloud.google.com, crie um projeto e ative a **Google Calendar API**.
2. Na tela de consentimento (Google Auth Platform): público **externo**, nome "Pente Fino", e-mail
   de suporte, o domínio `seudominio`, a página inicial e a de privacidade
   (`https://seudominio/privacidade`).
3. Em acesso a dados, acrescente só estes dois escopos:
   - `https://www.googleapis.com/auth/calendar.app.created`
   - `https://www.googleapis.com/auth/calendar.events.freebusy`
4. Em clientes, crie um **aplicativo da Web** com o URI de redirecionamento
   `https://seudominio/perfil/google`, igual, sem barra no fim.
5. No `.env` do servidor: `GOOGLE_AGENDA_CLIENT_ID` e `GOOGLE_AGENDA_CLIENT_SECRET`. Depois, recrie
   `api` e `worker`.
6. Teste com a sua conta (no modo de teste, inclua o e-mail em "Usuários de teste"; o acesso vence
   em 7 dias). Confira: o calendário aparece, remarcar muda o mesmo evento, cancelar tira, e um
   compromisso seu fecha o horário em até 5 minutos.
7. **Publique o aplicativo** ("Em produção") e peça a verificação, se o painel classificar os
   escopos como sensíveis. Até ela sair, quem conecta vê um aviso do Google e há um limite de 100
   pessoas.

## Segurança dos webhooks

- **Asaas:** do corpo recebido o sistema só usa o evento e o id. A cobrança e a nota são
  buscadas no próprio Asaas (`GET /payments/{id}` e `GET /invoices/{id}`) com a chave da API, então
  nem um token vazado permite inventar pagamento, valor ou repasse.
- **WhatsApp:** `/webhooks/whatsapp` responde 404 para fora (Caddy). A Evolution chama a API por
  dentro (`http://api:3001`, `WHATSAPP_WEBHOOK_URL` no `docker-compose.prod.yml`).
- **Instagram:** `/webhooks/instagram` é público (a Meta chama de fora), mas todo aviso precisa da
  assinatura com `INSTAGRAM_APP_SECRET` (o pedido de exclusão traz a dele dentro do
  `signed_request`); o recusado entra em Saúde do sistema → "Webhooks
  recusados".
- **Segredos:** `ASAAS_WEBHOOK_TOKEN` e `WHATSAPP_WEBHOOK_SEGREDO` com 32 caracteres ou mais
  (`openssl rand -hex 32`). Mais curto, a Saúde do sistema avisa. O token de produção existe só no
  `.env` do servidor; os do desenvolvimento são de teste (sandbox). Trocar o do Asaas: novo valor no
  `.env`, `docker compose up -d api` e o mesmo valor no webhook do painel do Asaas. Trocar o do
  WhatsApp: novo valor, subir a API e o worker e reconectar cada unidade (a assinatura é gravada ao
  conectar).
- **Tentativas:** chamada com o segredo errado fica registrada com o IP (Saúde do sistema →
  "Webhooks recusados"). Depois de 20 erros em 10 minutos, o IP leva 429 por 10 minutos.
- **Teste do webhook do Asaas no Codespaces:** a porta 3001 pública abre a API de desenvolvimento
  inteira (inclusive `/docs`), não só o webhook. Deixe pública só durante o teste, com o token do
  sandbox, e volte para privada (aba Portas → botão direito → Visibilidade da porta → Private).

## Limpeza automática de dados

O worker roda todo dia às 3h30 (depois do backup) e apaga o que passou do prazo da política de
privacidade. O resultado de cada execução fica em `/admin` → Saúde do sistema → "Limpeza de
dados". Se aparecer uma conta **retida**, ela já devia ter saído mas ainda tem cobrança ativa no
Asaas. Cancele a assinatura no painel do Asaas; o vínculo na conta (`asaas_assinatura_id`) ainda
precisa ser limpo direto no banco. O cancelamento pela administração, que faz as duas coisas, está
planejado na Etapa 23. A rotina tenta de novo no dia seguinte.

## Fotos do site da barbearia

Desde o lote 7c da seção 7, as fotos que o dono põe no site (logotipo, banner, sobre a casa,
barbeiros e galeria) ficam no volume `fotos_site`, montado na API em `/dados/fotos`
(`FOTOS_DIR`). Cada foto vira dois arquivos WebP, de 640 px e de 1600 px, com uns 300 KB no total,
já sem os dados da câmera. O limite é de 300 fotos por unidade. O `backup.sh` guarda o volume todo
dia e o `restaurar.sh` devolve. Foto trocada ou tirada do site continua no disco por enquanto: a
limpeza das fotos sem uso fica para depois. O site entrega em `/f/<id>-<tamanho>.webp`, com cache
de um ano no navegador.

## Domínio próprio das barbearias

Desde o lote 7e da seção 7, o dono liga o domínio dele em "Minha página". A API confere o DNS
(`DOMINIO_VERIFICACAO=dns`, padrão): o registro A do domínio (ou do www) tem de bater com os IPs
de `DOMINIO_ALVO`, que por padrão é o host do `APP_URL`, ou o www tem de ser um CNAME para ele. No
Caddyfile, o bloco `https://` pega qualquer outro endereço com `tls on_demand`, e o certificado só
sai depois de o Caddy perguntar a `http://api:3001/publico/dominio-liberado?domain=...` (domínio
cadastrado, conferido e com o site publicado). No servidor, a web reescreve: a raiz e
`/servicos`, `/equipe` e `/contato` são o site; `/agendar` é o agendamento; o resto (login,
painel) vai para o endereço principal. Nada a configurar além de abrir as portas 80 e 443, que
já estão abertas.

## Atualizar e voltar versão (rollback)

- `./atualizar.sh` — versão do `.env` (`TAG`, padrão `latest`: o último merge na `main`).
- `./atualizar.sh <sha>` — uma versão específica (sha completo do commit na `main`).
- `./atualizar.sh anterior` — volta para a versão de antes da última atualização.

Migração de banco não se desfaz sozinha: voltar a versão só funciona se o banco novo ainda servir
para o código antigo. Antes de uma migração que apaga ou renomeia coluna, faça backup.

## Deploy automático

Cada merge na `main` gera as imagens e o job **Implantar na VPS** entra por SSH e roda
`infra/implantar.sh <sha>`: recebe os arquivos de `infra/` daquele commit pela própria conexão (o
repositório é privado e a VPS não guarda chave do GitHub), sobe a versão com
`./atualizar.sh <sha>` e recarrega o Caddy se ele mudou. A chave do GitHub só consegue rodar esse
script (sem terminal). O deploy só sai verde com a API, o painel e o worker saudáveis em até
3 minutos; se não, o job fica vermelho com os logs (inclusive do worker). Antes de enviar a imagem,
o CI abre cada módulo da API e do worker dentro dela (`scripts/conferir-modulos.mjs`): uma
dependência que mude o jeito de exportar barra o deploy em vez de derrubar o bot. Para ligar, uma vez, no terminal do navegador da Hostinger:

```bash
su - deploy
cd /opt/barbearia && ./chave-deploy.sh
```

E no GitHub (Settings → Secrets and variables → Actions): secret `DEPLOY_SSH_KEY` com a chave
privada mostrada, e as variáveis `DEPLOY_HOST` e `DEPLOY_KNOWN_HOSTS` com os valores mostrados.

## Monitoramento

- **Push no celular (painel e chat da equipe):** as notificações no celular só saem com `VAPID_CHAVE_PUBLICA` e `VAPID_CHAVE_PRIVADA` no `.env` da VPS. Para gerar as duas uma vez: `npx web-push generate-vapid-keys`. Sem elas, o painel e a aba Chat escondem o botão de aviso no celular, e o log do worker avisa.

- **Alertas da equipe (admin F3):** o worker usa a `DATABASE_PLATAFORMA_URL`, que já vem no ambiente comum do compose, para mandar os alertas de hora em hora. Sem ela, os alertas ficam desligados e o log do worker avisa.

- Uptime Kuma em `https://status.seudominio` (registro A `status`). **Crie a conta de administrador
  logo no primeiro acesso.** Depois, na VPS:

  ```bash
  cd /opt/barbearia && ./status.sh
  ```

  O script pede o login do Kuma (não grava) e o e-mail que recebe os alertas, e então:
  - cria os monitores "Site e painel", "API" (`/health` com a palavra `ok`), "Painel do WhatsApp"
    (401 conta como no ar, porque tem senha), "Backup do dia" (push, 26 h) e "Disco e memória"
    (push, 15 min);
  - cria o alerta por e-mail com o SMTP do `.env` (Brevo), ligado em todos os monitores;
  - monta a página pública `https://status.seudominio/status/pente-fino`, em dois grupos (Sistema e
    Servidor);
  - grava `BACKUP_AVISO_URL` e `VIGIA_AVISO_URL` no `.env` e já manda o primeiro aviso.

  Pode rodar de novo: o que já existe não é duplicado. O painel interno continua com login. A
  página pública sai com o visual do Pente Fino (`infra/status.css`, aplicado pelo script; dá para
  colar também em Editar página → CSS personalizado).
- Worker (bot, lembretes e rotinas): o healthcheck confere o batimento a cada 30 s. Travado, o
  contêiner fica `unhealthy` e o `vigia.sh` (cron de 5 min) reinicia e avisa o Kuma como "down",
  com o nome. Na tela: `/admin` → Saúde do sistema mostra o worker (no ar ou parado) e a última
  execução de cada rotina (avisos a cada 15 min, automações às 10 h, avisos da assinatura às 9 h e
  limpeza às 3h30), com "Atrasada" quando passa do prazo.
- Saúde do sistema → "Servidor" (admin U9): versão em produção (`APP_VERSAO`, a `TAG` do `.env`)
  e desde quando a API está no ar (o último deploy); último backup (data, tamanho, cópia externa,
  erro; "atrasado" depois de 26 h), gravado pelo `backup.sh` em `configuracao_plataforma`
  (chave `estado_backup`), inclusive quando falha; disco, memória e validade do certificado HTTPS,
  gravados pelo `vigia.sh` a cada 5 minutos (chave `estado_servidor`); e o último aviso do Asaas
  aceito. Se a gravação falhar, o backup e o vigia seguem normalmente.
- Backup: ver docs/restaurar.md.

## IP real na auditoria

A auditoria e o login guardam o IP de quem acessou. O Caddy manda o IP do visitante para o web e
para a API (`X-Forwarded-For`, com `TRUST_PROXY=true`). Se o acesso chega por **IPv6** e a rede do
Docker é só IPv4, o Docker repassa a conexão e o Caddy vê o IP da própria rede (`172.18.0.1`): o IP
real se perde antes de chegar ao sistema.

- **Como saber:** Saúde do sistema avisa "acessos com IP interno" quando isso acontece. Para
  confirmar, `dig AAAA seudominio +short`: se responde um endereço, o domínio aceita IPv6.
- **Correção rápida, sem mexer no servidor:** apagar o registro **AAAA** do domínio (e de `www`,
  `api`, `wa` e `status`) no painel de DNS. Todos passam a chegar por IPv4, com o IP certo. Vale em
  minutos a algumas horas, conforme o TTL.
- **Para manter o IPv6:** ligar o IPv6 no Docker (`/etc/docker/daemon.json` com `"ipv6": true`,
  `"fixed-cidr-v6": "fd00:1::/64"` e `"ip6tables": true`, depois `systemctl restart docker`) e na
  rede do projeto (`enable_ipv6: true` na rede padrão do `docker-compose.prod.yml`). A rede precisa
  ser recriada (`docker compose down` e `up -d`), então faça numa janela de manutenção e confira o
  site e o WhatsApp em seguida.

## Comandos úteis

```bash
cd /opt/barbearia
docker compose --env-file .env -f docker-compose.prod.yml ps
docker compose --env-file .env -f docker-compose.prod.yml logs -f api worker
cat .wa-senha   # senha do painel da Evolution em https://wa.seudominio (usuário admin)
```

## Buscadores (Google, Bing e IndexNow)

O site já publica `https://seupentefino.com.br/sitemap.xml` e `robots.txt`. Uma vez, pelo dono:

1. **Google Search Console** (search.google.com/search-console): "Adicionar propriedade" →
   **Domínio** → `seupentefino.com.br`. O Google mostra um registro **TXT**: crie no DNS do
   domínio (mesmo painel dos registros A) e clique em Verificar. Depois, em **Sitemaps**, envie
   `https://seupentefino.com.br/sitemap.xml`.
2. **Bing Webmaster Tools** (bing.com/webmasters): "Importar do Google Search Console" (puxa o
   site e o sitemap sozinho). Sem importar: adicione o site, verifique pelo DNS e envie o mesmo
   sitemap.
3. **IndexNow** não precisa de cadastro: o arquivo da chave está em
   `https://seupentefino.com.br/103d8c06a8dbe0c36e3c472d93904fbc.txt`, o job **Implantar na VPS**
   avisa o sitemap inteiro a cada deploy (passo "Avisar os buscadores") e a API avisa na hora o
   endereço da barbearia que liga "Aparecer no Google" ou publica o site.
