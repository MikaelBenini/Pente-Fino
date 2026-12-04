<!-- Gerado por scripts/docs/gerar-docs.mjs (pnpm docs:gerar). Não edite à mão: mude o código e gere de novo. -->

# Menu por papel

Fonte: `packages/shared/src/menu.ts` (`ITENS_MENU`, `menuPara`). A tela só aparece no menu de quem pode abri-la; o plano pode esconder telas (`RECURSO_DA_TELA`). As telas ficam agrupadas em bolinhas (`bolinhasDoMenu`): uma lista para gestão e balcão e outra para o profissional; o que não cabe em nenhuma fica na conta.

| Tela | Rota | Bolinha | dono | gestor | recepcao | profissional | Recurso do plano |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Início | `/inicio` | Lançar o dia | sim | sim |  |  |  |
| Resumo do dia | `/dia` | Lançar o dia | sim | sim |  |  | operacao |
| Hoje | `/hoje` | Meu dia |  |  |  | sim |  |
| Agenda | `/agenda` | Lançar o dia | sim | sim | sim |  |  |
| Comandas | `/comandas` | Lançar o dia | sim | sim | sim | sim | operacao |
| Lançamento rápido | `/lancamento` | Lançar o dia | sim | sim | sim |  | operacao |
| Check-in | `/checkin` | Lançar o dia | sim | sim | sim |  |  |
| Turmas | `/turmas` | Lançar o dia | sim | sim | sim |  |  |
| Caixa do dia | `/caixa` | Lançar o dia | sim | sim | sim |  | operacao |
| Clientes | `/clientes` | Atendimento | sim | sim | sim | sim |  |
| Resultados do mês | `/resultados` | Relatórios | sim | sim |  |  | operacao |
| Financeiro | `/financeiro` | Financeiro | sim | sim |  |  | operacao |
| Mentoria | `/mentoria` | Financeiro | sim | sim |  |  | operacao |
| Equipe | `/equipe` | Configurações | sim | sim |  |  |  |
| Desempenho | `/desempenho` | Minha meta |  |  |  | sim |  |
| Comissões | `/comissoes` | Minha comissão |  |  |  | sim | comissoes |
| Serviços | `/servicos` | Configurações | sim | sim |  |  |  |
| Produtos | `/produtos` | Configurações | sim | sim |  |  |  |
| Clube | `/clube` | Configurações | sim | sim |  |  | clube |
| Pacotes | `/pacotes` | Configurações | sim | sim |  |  | operacao |
| Fichas | `/fichas` | Configurações | sim | sim |  |  |  |
| Minha página | `/pagina` | Atendimento | sim | sim |  |  |  |
| Bot | `/bot` | Atendimento | sim | sim |  |  | bot |
| Conversas do bot | `/conversas` | Atendimento | sim | sim | sim |  | bot |
| Configurações | `/configuracoes` | Configurações | sim | sim |  |  |  |
| Perfil | `/perfil` | Conta |  |  |  | sim |  |
| Ajuda | `/ajuda` | Conta | sim | sim | sim | sim |  |
