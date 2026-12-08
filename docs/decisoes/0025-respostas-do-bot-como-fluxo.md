# 0025 · Respostas do bot vistas como fluxo

- **Status:** Aceita (etapas 1, 2 e 3 feitas em 2026-12-08)
- **Data:** 2026-12-08

## Contexto

O dono pediu, com prints de editores de fluxo em blocos, que Bot → Respostas fique "mais fácil de
entender, como fluxo": o cliente do Pente Fino (dono do negócio) monta e edita o caminho da conversa
vendo o desenho. Pedido seguinte: "não altere o fluxo, do jeito que está está bom, só adicione" e
"a ideia é simplificar".

Hoje o menu é editado numa lista de formulários aninhados (`EditorMenu` → `EditorOpcao`, até 3
níveis e 9 opções por menu). Funciona, mas o dono não vê o caminho que o cliente faz: precisa abrir
cada opção para entender o que acontece, e só descobre como ficou em Testar.

Editores de fluxo do mercado usam uma tela livre com blocos e setas que a pessoa liga à mão. São
poderosos, mas difíceis para quem não é técnico: setas soltas, blocos perdidos, zoom, e no celular
não dá para usar. O nosso público edita o bot no intervalo entre um cliente e outro, muitas vezes
pelo celular.

## Decisão

### O que muda e o que fica

- **Fica:** o editor em lista, os dados (`MenuBot`: menu, submenus e palavras-chave), o rascunho,
  o "Publicar", a validação (`validarMenu`), os limites (9 opções, 3 níveis) e o bot em si. Nada
  muda para quem já usa.
- **Entra:** em Menu e palavras-chave, um seletor **"Ver como: Fluxo | Lista"**. Os dois editam o
  mesmo rascunho; trocar de visão não perde nada. A tela lembra a última escolha de cada pessoa.
  Conta nova abre em Fluxo.

### O fluxo é guiado, não uma tela livre

Para ser fácil, o fluxo **se desenha sozinho**: o dono nunca liga setas, não arrasta blocos pela
tela e não se perde num zoom. É uma árvore que desce, como a conversa acontece:

```
┌─────────────────────────────────┐
│ 💬 Boas-vindas                  │   ← o que o cliente recebe, com cara de WhatsApp
│ Olá, {cliente}! Como posso      │
│ ajudar?                         │
│ 1. Agendar horário              │
│ 2. Ver preços                   │
│ 3. Endereço e horário           │
│ 4. Falar com um atendente       │
│            [+ Adicionar opção]  │
└───────────────┬─────────────────┘
      ┌─────────┼──────────┬──────────────┐
      ▼         ▼          ▼              ▼
 ┌─────────┐ ┌────────┐ ┌──────────┐ ┌────────────┐
 │📅 1.    │ │💲 2.   │ │📍 3.     │ │🙋 4.       │
 │Agendar  │ │Preços  │ │Endereço  │ │Atendente   │
 │marca    │ │manda a │ │manda o   │ │passa para  │
 │horário  │ │tabela  │ │endereço  │ │a equipe    │
 └─────────┘ └────────┘ └──────────┘ └────────────┘
```

- **Cada bloco mostra o que o cliente vê**, como balão de WhatsApp, com as variáveis já
  preenchidas com um exemplo ("Olá, Ana!"), e um ícone do que a opção faz.
- **Submenu aparece como um novo balão abaixo da opção**, com as opções dele. O caminho do cliente
  se lê de cima para baixo.
- A árvore desce na vertical, com recuo e uma linha à esquerda presa à opção que abre cada
  submenu, no computador e no celular: sem rolagem lateral nem zoom. (Na construção, a versão
  horizontal no computador foi descartada: com 9 opções ela pedia rolagem para o lado.)

### Editar é tocar no bloco

- Tocar num bloco abre um painel (lateral no computador, de baixo para cima no celular) com só três
  coisas:
  1. **Nome na lista** ("Ver preços");
  2. **O que acontece**, em cartões com ícone, em vez de uma lista de opções: Responder com um
     texto · Abrir outro menu · Marcar horário · Mostrar preços · Mandar o endereço · Chamar a
     equipe · Ver o clube · Voltar ao menu principal;
  3. **O texto**, com as variáveis em botões ({cliente}, {endereco}...) e a prévia ao vivo no
     bloco.
- **"+ Adicionar opção"** no fim de cada balão; **"Subir / Descer"** e **"Apagar"** no painel
  (com desfazer). Arrastar para reordenar é um atalho no computador, nunca o único jeito.
- As ações que dependem de outra coisa avisam no próprio bloco: "Marcar horário" sem a Agenda ou
  sem o link ligado mostra o aviso e o atalho para resolver (a mesma regra de hoje,
  `usaAgendar`).

### Erros e teste no lugar certo

- **Problema aparece no bloco** (borda e selo "Falta o texto", "Variável {x} não existe"), e o
  topo diz "2 coisas para arrumar antes de publicar"; tocar leva ao bloco. Os mesmos problemas do
  `validarMenu`, agora apontados no desenho.
- **"Testar daqui"** em cada opção salva o rascunho (se mudou), abre o Testar no rascunho e
  manda "oi" e os números até a opção (`digitosDoCaminho`).
- **Atalhos (palavras-chave)** continuam na seção deles, logo abaixo do menu, nas duas visões,
  com os conflitos de sempre.

### Começar fácil

- **Recomeçar do modelo:** a conta nova já começa no modelo pronto do tipo de negócio
  (`menuBotPadrao`, com o vocabulário da conta e, sem a Agenda, o modelo geral). "Recomeçar do
  modelo" volta a ele a qualquer hora, só como rascunho; nada é publicado sem o dono.

### Como construir

- **Sem biblioteca de diagrama:** a árvore guiada não precisa de tela livre. É feita com os
  componentes de `packages/ui` e CSS (linhas com bordas e grid), leve no celular e acessível
  (cada bloco é um botão, navegação por teclado, leitor de tela lê "Opção 2 de 4, Ver preços,
  mostra a tabela").
- **Funções puras em `packages/shared/src/fluxo-bot.ts`** (com teste antes da tela): achar o menu
  e a opção por caminho, adicionar, mover, apagar, trocar o que a opção faz (`trocarOQueFaz`) e
  agrupar os problemas por bloco (`problemasPorLugar`; `validarMenu` agora diz o `caminho` e o
  `alvo` de cada problema).
- **Sem migração nem rota nova na 1ª etapa:** salva pelo mesmo `PUT /bot/menu`.

## Etapas

1. **Fluxo para ver e editar** (1 a 2 dias): seletor Fluxo | Lista, árvore guiada no computador e
   no celular, painel de edição, adicionar, mover e apagar, problemas no bloco, "Testar daqui" e a
   faixa de atalhos. Teste de navegador nas duas visões.
2. **Modelos por tipo de negócio** (meio dia): "Começar de um modelo" e "Recomeçar".
3. **Blocos novos** (à parte, cada um com regra no bot e teste; precisa mudar o `MenuBot` e o
   `responder`):
   - **Mandar foto ou arquivo** junto da resposta (cardápio, tabela em PDF);
   - **Perguntar e guardar** (nome, e-mail, CPF/CNPJ com validação), que vai para a ficha do
     cliente e para a equipe;
   - **Ir para outro menu** (reaproveitar um submenu sem copiar).

### Como ficou a etapa 3 (2026-12-08)

Os três blocos são campos opcionais da opção (`OpcaoMenu`): o menu salvo antes continua valendo,
sem migração do menu.

- **Foto ou PDF junto** (`anexo`): em qualquer opção (menos "Voltar ao menu"). `POST /bot/anexos`
  (só o dono) refaz a foto como as do site (WebP e o JPEG `<id>-wa.jpg`) ou grava o PDF em
  `FOTOS_DIR/<id>.pdf` (até 4 MB, conferido pelo `%PDF-`; a rota aceita até 6 MB de corpo, as
  outras seguem em 1 MB). O arquivo sai depois do texto e antes do "Digite 0" (`anexos`,
  `respostasDepois`); na fila de saída, a foto usa o `foto_id` de sempre e o PDF também leva
  `mensagem.arquivo_nome`, para sair como documento (`enviarDocumento`). Sem o arquivo no disco, o
  nome sai em texto. Arquivo trocado ou tirado fica no disco (pequeno; limpeza fica para depois).
- **Perguntar e guardar** (`guardar`: nome, e-mail, CPF ou CNPJ, resposta livre): a resposta da
  opção é a pergunta. A próxima mensagem é conferida (`lerRespostaGuardada`: tira o dado do meio
  da frase, CPF e CNPJ pelos dígitos); se não serve, o bot dá a dica uma vez e depois desiste e
  segue o menu. 0, palavra-chave (menos na resposta livre) ou "oi" saem da pergunta. Guardado:
  nome e e-mail atualizam a ficha; toda resposta vira anotação ("E-mail: ... (respondeu no
  WhatsApp)"), que a equipe vê na ficha, e a própria conversa fica em Conversas.
- **Ir para um menu que já existe** (`irPara`: o id da opção que abre o submenu): o bot vai ao
  submenu onde ele estiver (`caminhoAteMenu`); o 0 volta ao menu de cima dele. Sem destino, ou
  com destino apagado, não publica ("Escolha para qual menu a opção leva.").
- O Testar mostra o arquivo e diz o que seria guardado, sem gravar nada.

## Fora do escopo

- **Botões clicáveis e menus de lista do WhatsApp:** só existem na API oficial; a conexão é por QR
  Code (Evolution). O bot continua com opções numeradas, que funcionam em qualquer aparelho.
- **Tela livre com setas ligadas à mão:** vai contra o objetivo de simplificar.
- **Mudar o limite de níveis ou de opções:** 3 níveis e 9 opções continuam (menu mais fundo que
  isso o cliente abandona).

## Consequências

- O dono vê o caminho inteiro de uma vez e edita sem abrir formulário por formulário; quem prefere
  a lista continua com ela.
- Duas visões do mesmo dado exigem que toda edição passe pelas funções compartilhadas; os testes
  garantem que a lista e o fluxo gravam o mesmo menu.
- A etapa 3 muda o formato do menu e o motor do bot: entra só com aprovação, bloco por bloco.
