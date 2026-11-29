# 0018 · Fase 2: bolinhas por papel, a comanda continua e a identidade de cada negócio

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto

O protótipo "Pente Fino simples" troca o menu de 16 itens por poucas "bolinhas" por papel, com
no máximo 2 toques até qualquer tela, e propõe mudanças de regra (`docs/plano-multissegmento.md`,
Fase 2). O dono respondeu às três perguntas em 29/11/2026 e pediu, no mesmo dia, que o menu de
cada tipo de negócio tenha visual próprio, com o negócio no topo no lugar da marca Pente Fino.

## Decisão

- **A comanda continua por baixo.** O "lançar atendimento com contador (+)" (I3) será um jeito
  rápido de lançar: cada "+" vira uma comanda fechada (cliente opcional). Comissão, clube,
  pacotes, fichas e relatórios não mudam.
- **Lista de espera, canais e avaliações saem do menu e ficam dentro de outras telas:**
  - lista de espera dentro da Agenda;
  - canais e avaliações dentro de Relatórios;
  - comandas abertas dentro de "Lançar o dia".
- **Bolinhas por papel** (`bolinhasDoMenu`, `packages/shared/src/menu.ts`):
  - gestão e balcão: Lançar o dia, Atendimento, Financeiro, Relatórios e Configurações;
  - profissional: Meu dia, Minha comissão e Minha meta.
  
  Só aparecem as telas que o menu da pessoa já tem (papel, plano, licença e funções), e a bolinha vazia some. **Os endereços não mudam.** No computador, as bolinhas são os grupos do menu lateral. No celular, a barra de baixo mostra as bolinhas: a que tem uma tela só vai direto, e as outras abrem uma folha. Perfil, Ajuda, tema e "Sair" ficam no botão "Sua conta" do topo. Um aviso "Menu novo" aparece uma vez por aparelho. Os grupos antigos (`GRUPOS_MENU`, `menuEmGrupos`) saíram.
- **Identidade por negócio:** o painel leva `data-segmento`, e `globals.css` muda a cor de
  destaque (`--modulo`, `--foco`) e a forma do menu:

  | Negócio | Cor | Forma do menu |
  |---|---|---|
  | Barbearia | amarelo (como sempre) | barra lateral |
  | Salão | rosa | pílula |
  | Unhas | coral | pílula |
  | Estética | verde-água | cantos suaves |
  | Tatuagem | vermelho | reta, com barra grossa |
  | Academia e personal | laranja | item preenchido |
  | Outro | azul | barra lateral |

  O texto na cor do negócio tem tom fechado no tema claro (contraste AA). O topo do menu mostra o
  negócio (a inicial na cor dele e o nome; a logo enviada entra no lugar da inicial, por
  `conta.logoUrl`).

## Consequências

- Quem já usa encontra as mesmas telas nos mesmos endereços; os testes de navegador que andavam
  pelo menu passaram a abrir a bolinha.
- O próximo passo da fase é o lançamento rápido (I3), depois o caixa conferido (I4), a despesa
  parcelada (I5), o fluxo de caixa (I6) e os cartões de métrica (I7 e I8).
