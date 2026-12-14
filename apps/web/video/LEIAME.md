# Vídeo de apresentação

O vídeo da home (`public/video/apresentacao.mp4`, `.webm` e a capa `.jpg`) é **gravado do sistema
de verdade**, com a conta de demonstração, por um roteiro do Playwright. Quando uma tela mudar,
basta gravar de novo. Nada é editado à mão.

> **Versão no ar:** o vídeo do site é a edição final feita à mão a partir desta gravação
> (2026-11-08, 57 s, 1080p, sem o trecho em que a conversa do bot parecia travar), recomprimido
> para web com `ffmpeg -vf fps=30 -crf 26` (MP4) e `-crf 38` (WebM). Rodar o `editar.mjs`
> **sobrescreve** `public/video` com a versão automática: use a gravação como base para editar.

## Como regravar

Precisa do Docker de desenvolvimento rodando, do `ffmpeg` (`sudo apt-get install ffmpeg`) e do build
(`pnpm build`). Em `apps/web`:

```bash
./video/banco.sh          # banco limpo só com a demonstração (pente_fino_video)
./video/servidores.sh     # API em 3201 e site em 3200 contra esse banco (deixe aberto)
node video/gravar.mjs     # grava as cenas em video-tmp/cenas
node video/editar.mjs     # junta, transições, MP4 + WebM + capa em public/video
```

Grave em horário comercial: fora dele, o simulador do bot mostra a mensagem de "fechado".

## Fotos das telas do site

`node video/telas.mjs` (com o `servidores.sh` rodando) tira as fotos usadas na página inicial
(`public/site/*.webp`): financeiro e métricas de outubro, agenda de um dia cheio, comanda e
desempenho no celular do barbeiro.

## Arquivos

- `gravar.mjs`: o roteiro (cenas, legendas, cliques). Cria um horário de amanhã com o Rafael para
  a cena do celular (lança o extra e confirma) e a da recepção (recebe e fecha).
- `estudio.js`: injetado nas páginas gravadas — cursor visível, legenda animada, destaque.
- `cartoes.mjs`: abertura, encerramento e o fundo da cena do celular, em HTML com a marca.
- `editar.mjs`: recorta, encaixa o celular no aparelho, transições (`xfade`), exporta.
- `banco.sh` e `servidores.sh`: banco e servidores só da gravação (leem o `.env`, não imprimem nada).

O vídeo não tem som: as legendas fazem a explicação. Para narração, grave a voz por cima do MP4.

## Vídeo novo (Remotion, 15/11)

O vídeo novo é montado no Remotion (`apps/video`, fora do build e do CI) a partir de fotos reais:

```bash
./video/banco.sh && ./video/servidores.sh   # em outro terminal
node video/fotos-video.mjs                  # fotos em apps/video/public/telas
cd ../video && npm install && npm run dados && npm run render
```

Roteiro em `video/roteiro.md` e levantamento em `video/levantamento.md`. Tem 63 s e está no site
desde 15/11 (`apps/web/public/video`: MP4 com crf 26 e AAC, WebM VP9 com crf 38 e Opus, capa JPG
do quadro 95). Para o bot, o `fotos-video.mjs` abre o dia no calendário e deixa o bot 24 h no ar
só durante a foto, no banco do vídeo, e depois volta tudo (o simulador usa a hora de agora).

Trilha: sintetizada por `apps/video/scripts/trilha.mjs` (sem biblioteca de música, então sem
licença de terceiros). Segue as cenas de `src/ritmo.json`: tique no número subindo, impacto no
risco do faturamento, batida a 120 bpm, whoosh em cada transição e acorde no encerramento. O
`npm run render` gera o `public/trilha.wav` antes (o arquivo fica fora do git). No site o vídeo
toca mudo quando aparece na tela (o navegador só deixa o autoplay sem som), com o botão "Ativar
som".

## Anúncios (15/11)

Seis anúncios de 15 s em `apps/video/anuncios` (lucro, agenda e bot, cada um em 9:16 e quadrado),
gerados por `npm run anuncios` em `apps/video`. H.264 com crf 22 e AAC, cerca de 1 MB cada. Não vão
para o site: são para Reels, Status, TikTok e o feed.

## Vídeo da vitrine (04/12/2026)

A página inicial virou a vitrine dos produtos (bot de WhatsApp para qualquer negócio e os sistemas
de barbearia e beleza), e o vídeo acompanhou: composição `Vitrine` (`apps/video/src/Vitrine.tsx`,
ritmo em `src/ritmo-vitrine.json`), cerca de 51 s, roteiro aprovado pelo dono em 04/12/2026:
gancho ("Seu cliente chamou. Quem respondeu?"), a conversa com as frases do menu de fábrica do bot,
o menu do bot, as conversas, "para qualquer negócio" com o preço do bot, a Agenda adicional, o
sistema completo (comanda, financeiro, metas) e o encerramento. Preços de `dados.json`
(`npm run dados`). Fotos: `public/site/*.webp` do `telas.mjs` e do `fotos-vitrine.mjs`, já com o
topo de abas do computador, copiadas como `public/telas/v-*.webp`.

    cd apps/video && npm run render:vitrine   # trilha-vitrine.wav e out/vitrine.mp4

Para o site, o mesmo processo de antes (MP4 crf 26, WebM VP9 crf 38, capa do quadro 9 s) com o
ffmpeg que vem no Remotion (`node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg`, sem filtros:
o vídeo já sai em 30 fps). Substituiu `apps/web/public/video/apresentacao.*`.

**14/12/2026:** exportado de novo com o bot a R$ 79,99 (`npm run dados`; ADR 0035) e a frase do preço
centralizada. Mesma duração e mesmo roteiro.
