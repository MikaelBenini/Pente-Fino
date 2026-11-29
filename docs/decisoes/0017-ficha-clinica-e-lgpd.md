# 0017 · Ficha e anamnese: dado sensível cifrado, permissão própria e registro de leitura

- **Status:** Aceita (textos jurídicos pendentes; a função fica desligada até chegarem)
- **Data:** 2026-11-28

## Contexto

A Fase 1d (estética) precisa de ficha e anamnese: perguntas antes do atendimento (alergias,
gestação, medicamentos). Os concorrentes do segmento têm. Dado de saúde é **sensível** na LGPD
(art. 11): exige finalidade clara, acesso restrito e cuidado extra contra vazamento. O dono pediu
também (28/11/2026) que as perguntas padrão de cada tipo de negócio venham **cadastradas antes**,
para a equipe não passar o roteiro na mão, e decidiu fazer tudo desligado até os textos jurídicos.

## Decisão

- **Modelos de ficha** por conta (`ficha_modelo`): perguntas sim ou não, texto ou opções, ligadas
  a serviços (vazio = qualquer serviço). **Fichas prontas** por tipo de negócio (`fichasProntas`:
  estética, tatuagem, unhas, salão, barbearia), usadas com um clique e ajustadas. As de saúde estão
  marcadas como rascunho.
- **Duas formas de preencher:** a recepção com o cliente, ou o **link** que o cliente responde
  sozinho antes do atendimento (`/ficha?t=`): token assinado com HMAC (conta e link dentro), uso
  único e 7 dias de validade (`link_ficha`).
- **Cifra:** as respostas ficam em `ficha_cliente.respostas` cifradas com AES-256-GCM e uma chave
  **por conta**, derivada da `PLATAFORMA_CHAVE` com HKDF (`chaveDaConta`). As perguntas do momento
  ficam junto, em claro (não são dado do cliente). Vazar só o banco não abre nada.
- **Permissão própria:** abrir as respostas exige "ver ficha clínica" (`usuario.ve_ficha_clinica`).
  O dono sempre pode e libera os demais em Fichas; o papel sozinho não dá acesso. A lista mostra só
  nome e data.
- **Registro de leitura:** cada abertura e cada preenchimento ficam em `leitura_ficha` (quem,
  qual ficha, quando); a aplicação não altera esse registro. O dono vê por cliente.
- **Exclusão a pedido:** "Apagar dados do cliente" (LGPD) apaga as fichas e os links; o registro de
  leitura fica, sem conteúdo.
- **Termo de consentimento (E4)** no próprio modelo da ficha: com texto, quem responde precisa
  aceitar; a ficha guarda o texto da época, o SHA-256 dele e a data e hora (`termo_*`). Mudar o termo
  não altera os aceites antigos.
- **Fotos de antes e depois (E3)**, função `fotos`: arquivo refeito sem os dados da câmera, cifrado
  com a chave da conta (uso `foto-cliente`) em `<FOTOS_DIR>/privadas` (mesmo volume e backup das
  fotos do site; a rota pública não alcança subpastas). Ver usa a mesma permissão da ficha e grava
  `ver_foto`; a resposta sai com `Cache-Control: no-store`.
- É a função **`anamnese`** da conta (padrão na estética). A API recusa tudo com ela desligada.

## Consequências

- Trocar a `PLATAFORMA_CHAVE` torna as fichas ilegíveis: a troca precisa recifrar antes (anotado em
  `docs/a-fazer.md`).
- Ao marcar (bot ou site), o serviço que pede ficha leva o link, se o cliente não respondeu essa
  ficha no último ano; o arquivo "Dados do cliente" (LGPD, art. 18) traz as fichas decifradas.
- Falta, antes de ligar em produção: o texto do aviso de privacidade (hoje rascunho na página do
  link) e a revisão das perguntas de saúde por um profissional.
