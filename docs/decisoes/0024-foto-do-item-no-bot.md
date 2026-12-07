# 0024 · Foto do item no bot, só quando o cliente pede

- **Status:** Aceita
- **Data:** 2026-12-07

## Contexto

O dono pediu que o bot mande a foto do produto ou serviço quando o cliente quiser ver, com uma
opção para ligar e desligar, "só quando o cliente pedir do produto". Respostas do dono: ligado por
padrão; a IA também pode mandar a foto.

## Decisão

- **Foto no cadastro do item** (`servico.foto_id`): Serviços → editar → "Foto (opcional)". A API
  refaz a imagem sem os dados da câmera (`processarFoto`). Ela grava os WebP de sempre e uma cópia
  JPEG `<id>-wa.jpg` (`gravarFotoWhatsapp`), porque o WhatsApp mostra WebP como figurinha. O JPEG
  fica fora da rota pública (o nome não casa com `NOME_ARQUIVO_FOTO`). Trocar ou tirar a foto
  apaga os arquivos antigos e grava na auditoria.
- **Liga e desliga por conta** (`conta.bot_fotos`, padrão ligado): Bot → Mensagens, só o dono
  (`PUT /bot/fotos`).
- **Só quando o cliente pergunta do item:** quando a mensagem pergunta o preço do item ou pede para
  vê-lo (`pedidoDeFoto`: "foto", "imagem", "mostra", "como é"), `respostaDoItem` devolve o texto
  do preço e, se o item tem foto, a foto com a legenda "Nome: preço". O menu "Ver preços" e as
  mensagens automáticas nunca mandam foto.
- **IA:** a ferramenta `foto_do_item` manda no máximo uma foto por resposta, só de item da
  unidade, com foto e com a opção ligada. A foto sai depois do texto da IA.
- **Envio:** a foto é uma `mensagem` de saída com `foto_id` e passa pelo `prepararEnvio` e pela
  fila de saída, como qualquer resposta. O worker lê o JPEG do volume de fotos (só leitura) e chama
  `enviarImagem` (Evolution `sendMedia`). Se o arquivo não existe, manda só a legenda.
- **Sem a Agenda,** a resposta do preço não oferece MARCAR nem a duração (corrigido junto).

## Consequências

- O worker monta o volume `fotos_site` em produção (`:ro`), com `FOTOS_DIR`.
- Fotos enviadas antes desta versão não têm o JPEG. Só o item (serviço) ganhou foto; produto de
  revenda fica para quando o bot listar produtos.
