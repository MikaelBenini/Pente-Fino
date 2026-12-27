# Plano: Pente Fino de volta às barbearias + Nomi (bot de WhatsApp) na mesma VPS

> Rascunho de 23/12/2026. **Nada foi mudado no código, no site nem na infraestrutura.**

## 0. Em uma frase

O Nomi nasce de uma cópia do main de hoje, com a história do git, e troca **só o que o cliente vê**
(marca, site, textos, produto padrão). O código de dentro fica igual por um tempo, para as correções
passarem de um repositório ao outro. Na VPS, cada um tem a própria pasta, banco, Redis e Evolution.
Os dois dividem só um Caddy na frente, o único que pode usar as portas 80 e 443.

---

## 1. Antes de copiar (no Pente Fino, sem mexer em nada)

- [ ] O main já tem todo o trabalho: carteira, métricas, nichos, vários números e API oficial nos
      números a mais. Estão abertos só os PRs do dependabot (#421, #422, #423). Eles não entram por
      causa da cobrança do GitHub (Settings → Billing → Spending limit). Não precisam entrar antes
      da cópia.
- [ ] Anote o commit de origem: `git log -1 --format=%H main`. É o ponto em que os dois
      repositórios se separam.
- [ ] Não copie o `.env` nem os arquivos de conversa da raiz (`*.txt`).

## 2. Criar o repositório Nomi (passo a passo)

Use um clone com novo destino. Fork e template não servem: o fork de um repositório público fica
público, e o template perde a história, o que impede trazer correções depois.

```sh
# 1. No GitHub: crie o repositório vazio "nomi" (privado, sem README).
# 2. Na sua máquina:
git clone https://github.com/<seu-usuario>/Pente-Fino.git nomi
cd nomi
git remote rename origin pente-fino        # o original vira fonte de correções
git remote add origin https://github.com/<seu-usuario>/nomi.git
git push -u origin main
git tag origem-pente-fino && git push origin origem-pente-fino
```

Para trazer uma correção do Pente Fino depois:
`git fetch pente-fino && git cherry-pick <commit>`. Isso funciona bem enquanto os nomes internos
forem os mesmos.

No GitHub do Nomi:

- [ ] Ligue o Actions e o Dependabot. Crie os segredos de deploy (os nomes estão em
      `.github/workflows/infra.yml`), com chaves **novas**.
- [ ] Imagens: em `.github/workflows/imagens.yml`, troque `pente-fino-` por `nomi-`. Em
      `infra/docker-compose.prod.yml`, troque `ghcr.io/.../pente-fino-*` por `nomi-*`.
- [ ] Ajuste `CLAUDE.md`, `docs/CLAUDE.md` e `docs/README.md` ao produto novo. Troque a skill
      `video-pente-fino` por uma `video-nomi`.

### O que trocar no Nomi (primeiras semanas)

| Item | Onde | O que fazer |
| --- | --- | --- |
| Nome e slogan | `apps/web/src/lib/site.ts`, `layout.tsx`, `manifest.ts`, `opengraph-image.tsx` | "nomi.", "Inteligência que aproxima.", "Mais tecnologia. Mais conexão." |
| Cores | `apps/web/src/app/globals.css` (tokens) | Marinho #0C2035, Azul digital #38BEE8, Azul-gelo #B8EAFE, Névoa #E9F7FC, Branco #FFFFFF |
| Fontes | `next/font` no layout | Space Grotesk (títulos e marca), Manrope (texto e interface) |
| Ícones e logo | `apps/web/public/icones`, `icon.svg`, `favicon.ico` | Robô branco-pérola com fone de ouvido |
| E-mails do site | `lib/site.ts` (`contato@`, `privacidade@`) | `contato@eusounomi.com` e `privacidade@eusounomi.com` |
| Modelos de e-mail | `packages/shared/src/modelos-email.ts` (link padrão `seupentefino.com.br`) | Domínio e assinatura do Nomi |
| Chat de suporte | `packages/shared/src/chat-suporte.ts` | Textos e contatos do Nomi |
| Notificações | `apps/worker/src/config.ts` (`VAPID_CONTATO`) | E-mail do Nomi |
| Demonstração | `packages/db/prisma/seed.ts`, `packages/db/scripts/admin.ts` | Conta de demonstração de atendimento (ex.: `@demo.eusounomi.com`) |
| Admin | `config-admin.tsx`, `admin-config.controller.ts` | Textos com o domínio |
| Domínio fixo | `apps/web/src/proxy.ts`, `vitrine.tsx`, `telas/bot.tsx`, `planos/page.tsx` | Trocar referências a `seupentefino`/`pentefino.dev` |
| Vídeo | `apps/web/video/*.mjs`, `apps/video/src/*` | Vídeo novo (a gravação das telas é reaproveitada) |
| Scripts | `scripts/indexnow.mjs`, `scripts/carga.mjs` | Domínio novo |
| Produto | cadastro, `/planos`, site | Só a Licença Atendimento e os nichos (recepção e vendas) à venda |
| Site | `apps/web/src/app/(site)/` | Ficam home, planos, recursos do bot, nichos, blog, termos e privacidade. As páginas de barbearia, salão, estética e tatuagem saem do site e do `sitemap.ts` |
| Termos e privacidade | `(site)/termos`, `(site)/privacidade`, `VERSAO_TERMOS` | Texto novo, com a empresa, os contatos e o uso de IA |

**Não troque agora** (para as correções continuarem passando): o escopo `@pente-fino/*` dos pacotes,
os nomes das tabelas e das licenças (`atendimento`), as funções e as migrações. O Nomi começa com o
**mesmo histórico de migrações**; migração nova de um lado só é copiada para o outro se fizer
sentido.

### Ponto de atenção: IA

O PDF fala em "atendimento por inteligência artificial". Hoje o bot responde pelo menu, e a IA é
opcional e começa desligada (ADR 0020). As regras de dizer que é uma IA (`aviso_ia`, `dizQueEhIa`)
valem igual. Decida se o Nomi vende "IA" na frente ou "menu com IA opcional", porque isso muda o site,
os termos e o custo dos créditos.

---

## 3. A VPS compartilhada

### Como fica

```
Internet :80/:443
      │
  [ borda ]  Caddy único + Uptime Kuma   (/opt/borda)
      │  rede docker "borda"
      ├── pf-web, pf-api, pf-wa      →  /opt/barbearia  (Pente Fino: postgres, redis, evolution, worker)
      └── nomi-web, nomi-api, nomi-wa →  /opt/nomi      (Nomi: postgres, redis, evolution, worker)
```

| Peça | Decisão | Por quê |
| --- | --- | --- |
| Caddy | **Um só**, numa pasta `/opt/borda` | Só um programa pode usar as portas 80/443 |
| Rede | Rede externa `borda`; só `web`, `api` e `evolution` de cada lado entram, com apelido (`pf-web`, `nomi-api`...) | Os dois compose têm serviços com o nome `web` e `api`, e numa rede compartilhada os nomes iguais se confundem |
| PostgreSQL | **Um contêiner por produto** | `instalar.sh`, `postgres/init`, `backup.sh` e `restaurar.sh` já esperam um banco só deles. Isolamento, backup e restauração ficam separados, sem mudar script |
| Redis | Um por produto | As filas do BullMQ têm os mesmos nomes e se misturariam |
| Evolution | Uma por produto | Chave, webhook e nomes de instância (`pf-n-<id>`) próprios |
| Portas | Nada publicado além do Caddy da borda | Regra do projeto: o Docker passa por cima do UFW |
| Pastas | `/opt/barbearia` (já existe) e `/opt/nomi` | Os scripts usam `/opt/barbearia` fixo; no Nomi, troque por `/opt/nomi` |
| Volumes | Separados sozinhos | O nome do projeto vem da pasta (`barbearia_*`, `nomi_*`) |
| Cron | Backup em horários diferentes | As marcas do cron (`# pente-fino:backup`) viram `# nomi:backup` no Nomi |
| Kuma | Um só, na borda, com monitores dos dois | Economiza memória |
| Memória | Cada pilha usa uns 2 a 3 GB | Confira a VPS: com menos de 8 GB, aumente antes |

### Domínio do cliente (on-demand TLS)

Hoje o Caddy pergunta ao `api:3001/publico/dominio-liberado` antes de emitir certificado para o
domínio de uma barbearia. Com dois produtos, **só um deles pode ter o "pega-tudo"**. Recomendação: o
Nomi começa **sem domínio próprio do cliente** (o bot não precisa de site), e o pega-tudo continua do
Pente Fino. Se o Nomi precisar disso depois, faça um endpoint na borda que pergunte aos dois.

### A mudança no Pente Fino (fazer **depois** da cópia, num PR só de infraestrutura)

1. Tirar o Caddy e o Kuma de `infra/docker-compose.prod.yml` e pôr `web`, `api` e `evolution` na rede
   `borda`.
2. Criar `/opt/borda` com o Caddyfile atual e os blocos do Nomi.
3. **Mover o volume de certificados** (`caddy_dados`) para a borda. Assim nenhum certificado é emitido
   de novo, o que evita o limite do Let's Encrypt.
4. Fazer num horário calmo: o site fica fora do ar por cerca de 1 minuto.

Isso mexe na estrutura do Pente Fino, por isso só depois de copiar o main, como você pediu.

---

## 4. O que foi feito para a marca seupentefino: reaproveitar ou refazer

### Reaproveita como está (é código)

Bot e menu, conversas, carteira, métricas do atendimento, vários números, API oficial (código), tela
de agendamento no WhatsApp, Instagram (código), IA e assistente do painel, etiquetas, privacidade das
conversas, proteção dos números, cobrança Asaas (código), cupons, tabela de preços com vigência,
administração, scripts de infraestrutura, testes, CI, `sitemap.ts`/`robots.ts` (a lista de páginas
muda, a forma fica).

### Refaz (contas, chaves e cadastros fora do código)

| Item | O que fazer no Nomi |
| --- | --- |
| Domínio e DNS | `eusounomi.com` (já comprado): registros A de `eusounomi.com`, `api.eusounomi.com`, `wa.eusounomi.com`, `status.eusounomi.com` e `www.eusounomi.com` para o IP da VPS. No `.env` do Nomi: `DOMINIO=eusounomi.com`, `APP_URL=https://eusounomi.com`, `API_URL` e `NEXT_PUBLIC_API_URL=https://api.eusounomi.com` |
| **Meta: app** | **App novo** no mesmo portfólio empresarial (Business Manager). A verificação da empresa é do portfólio, então o mesmo CNPJ serve. URLs de privacidade, termos e exclusão de dados em `eusounomi.com` (`/privacidade`, `/termos`) |
| Meta: WhatsApp oficial | Webhook `https://api.eusounomi.com/...` com token novo; configuração de cadastro incorporado nova (`WHATSAPP_LOGIN_CONFIG_ID`); **revisão do app de novo** para `whatsapp_business_management` e `whatsapp_business_messaging`; `WHATSAPP_OFICIAL_LIBERADO` no servidor do Nomi |
| Meta: modelos e telas | Os modelos de mensagem e a tela de agendamento são criados pelo sistema no WhatsApp Business (WABA) de cada cliente, e o código já faz isso. Só a aprovação de cada um começa do zero no Nomi |
| Meta: Instagram | Revisão do app de novo, com vídeo de demonstração no Nomi. Até ela sair, `INSTAGRAM_LIBERADO` fica `false` |
| Google Agenda | Cliente OAuth novo, com a tela de consentimento em `eusounomi.com` (`/privacidade`, `/termos`). O escopo de agenda passa por verificação do Google. Pode esperar, porque a Agenda é adicional |
| Asaas | Conta ou subconta separada, para o dinheiro ficar separado; webhook com token novo |
| E-mail (SMTP) | `eusounomi.com` com SPF, DKIM e DMARC; `EMAIL_FROM` novo |
| Segredos | **Todos novos**: `JWT_ACCESS_SECRET`, `PLATAFORMA_CHAVE` (dela saem as chaves de cada conta e o PIN do número oficial), VAPID, Evolution, webhooks, `WA_SENHA_HASH`. Nunca copie do `.env` do Pente Fino |
| IA | Chave separada (`ANTHROPIC_API_KEY_CREDITOS`), para ver o custo de cada produto |
| Busca | Google Search Console e Bing novos; arquivo de chave do IndexNow novo; `robots` e `sitemap` saem do `APP_URL` |
| Termos e privacidade | Texto novo (empresa, contatos, IA, prazos das conversas) |
| Marca | Logo, ícones, imagem de compartilhamento, vídeo, modelos de e-mail |
| Primeiro admin | `pnpm admin:criar` no servidor do Nomi (segundo fator no primeiro acesso) |
| Pendências do PDF | Domínio resolvido (`eusounomi.com`). Faltam o INPI e as redes sociais: confira antes de pagar qualquer coisa acima |

---

## 5. Pente Fino de volta às barbearias (feito em 27/12/2026)

> Feito: home e planos só com o sistema, faixa da oferta sem o bot, `/bot-de-whatsapp` com 301 para
> `eusounomi.com`, página `/parceiros` e o cartão do Nomi na home e nos planos. A Licença
> Atendimento continua para quem já assinou; o cadastro dela só não aparece mais no site.

Hoje o bot aparece quase como principal:

- **Home** `(site)/page.tsx`: a descrição começa com "Bot de WhatsApp... para qualquer negócio", e o
  cartão `id: 'bot'` ("Testar o bot grátis") fica entre os produtos.
- **Planos** (`cartoes-planos.tsx`): cartão do bot e link para `/bot-de-whatsapp#duvidas`.
- **Página** `/bot-de-whatsapp` e o `sitemap.ts`.

Proposta: o bot volta a ser **o "Bot que marca sozinho" dos planos da barbearia** (Automações). A
Licença Atendimento deixa de ser vendida pelo site do Pente Fino e passa a apontar para o Nomi.
**Quem já é cliente do bot continua igual** (mesmo login, mesmo preço). Mudar ou não esses clientes
para o Nomi é uma decisão sua (item 7).

Isso só muda o site, não o sistema. Faço quando você mandar.

---

## 6. Ordem sugerida

1. Conferir a marca no INPI e reservar as redes sociais (o domínio `eusounomi.com` já está comprado).
2. Criar o repositório Nomi (seção 2) e trocar a marca e o site.
3. PR de infraestrutura no Pente Fino: Caddy na borda (seção 3), num horário calmo.
4. Subir o Nomi em `/opt/nomi` com `.env` e segredos novos → `pnpm admin:criar`.
5. Contas externas: SMTP, Asaas, app da Meta (pedir revisão cedo, porque demora), Search Console.
6. Pente Fino: site de volta às barbearias (seção 5).
7. Abrir a venda do Nomi.

## 7. Decisões suas

1. **Clientes atuais do bot**: ficam no Pente Fino para sempre, ou migram para o Nomi? (Migrar é
   copiar a conta de um banco para o outro; dá para fazer, mas é um trabalho à parte.)
2. **IA na frente ou menu na frente** no Nomi (seção 2).
3. Nomi com **domínio próprio do cliente** já no início? (Recomendo que não.)
4. Mesmo CNPJ e mesmo portfólio da Meta para os dois? (Recomendo que sim, com apps separados.)
