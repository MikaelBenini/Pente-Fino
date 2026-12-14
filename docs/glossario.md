# Glossário

Os termos do produto e o nome deles no código (que é em português).

| Termo | No código | O que é |
| --- | --- | --- |
| Segmento | `conta.segmento` | O tipo de negócio da conta (barbearia, salão, estética, unhas, tatuagem, academia, personal, outro): define o vocabulário da tela e as funções ligadas por padrão. Um por conta (ADR 0014). |
| Vocabulário | `vocabulario()`, `useVocabulario()` | Os nomes que a tela usa conforme o segmento: barbeiro ou esteticista, cliente ou aluno, atendimento ou sessão. |
| Funções da conta | `conta.funcoes`, `funcoesDaConta` | O que está ligado além do básico (pacotes, anamnese, fotos, termo, check-in, turmas); vazio = o padrão do segmento. |
| Conta | `Conta` (`conta`) | A empresa cliente do Pente Fino (a barbearia ou a rede). Raiz do isolamento: tudo tem `conta_id`. |
| Unidade | `Unidade` | Um endereço da barbearia, com agenda, equipe, catálogo, WhatsApp e link próprios. |
| Profissional / barbeiro | `Profissional` + papel `profissional` (antes `barbeiro`) | Quem atende. O cadastro (`profissional`) tem entrada, horários, regras de comissão e preços próprios. |
| Comanda | `Comanda` | O atendimento de um cliente: itens, total, pagamentos e estado. Nasce do agendamento ou na hora. |
| Item da comanda | `ItemComanda` | Serviço, produto ou não operacional, com o preço e a comissão gravados no momento. |
| Agendamento | `Agendamento` | Horário marcado com um profissional; cria a comanda prevista. |
| Encaixe | — | Agendamento feito pelo balcão fora da grade de horários livres. |
| Extra | `servico.ehExtra` | Serviço adicional (sobrancelha, pezinho): peso 0 em atendimentos, contado no % de extras. |
| Peso de atendimento | `pesoAtendimento` | Quanto o serviço conta em "atendimentos" (principal 1, extra 0, combo = soma). |
| Preço livre | `servico.precoLivre` | Serviço cujo valor é digitado na comanda (dentro da faixa). |
| Vigência | `vigenciaInicio` | Data a partir da qual um preço ou uma regra de comissão vale. |
| Sinal | `pagamento.sinal` | Pagamento adiantado na comanda aberta. |
| Caixa do dia | `CaixaDia` | Abertura e fechamento do caixa da unidade, com divergência. |
| Despesa operacional | grupos `fixa`, `variavel`, `manutencao` + comissões | O que entra no % de despesas e no lucro. |
| Clube | `ItemClube`, `AdesaoClube` | Planos de assinatura, combos e convênios do cliente final. |
| Clube online | `AssinaturaClubeOnline`, `RecebimentoOnline` | Clube cobrado pelo Asaas, com split para a subconta da barbearia. |
| Lista de espera | `ListaEspera` | Quem quer um horário num dia; recebe a vaga quando abre. |
| Bot | `BotMenu`, `BotSessao`, `Mensagem` | Atendimento automático no WhatsApp por menu e palavras-chave; a IA é opcional, desligada por padrão (ADR 0020). |
| Sessão do bot / conversa | `BotSessao` | O estado da conversa de um número com uma unidade. |
| Assistente do painel | `AssistenteAlteracao` | IA opcional para dono e gestor: responde sobre os números e propõe mudanças, que só valem com confirmação (ADR 0027). |
| Etiqueta | `Etiqueta`, `ClienteEtiqueta` | Marca que a equipe põe no cliente. Diz a quem o bot responde na unidade e pode ter um fluxo próprio (ADR 0028). |
| Etiqueta do WhatsApp | `EtiquetaWhatsapp` | Etiqueta criada no aplicativo WhatsApp Business. Ligada pelo dono, preenche a etiqueta do sistema (ADR 0032). |
| Contato pessoal | `unidade.bot_etiqueta_modo = exceto` | Quem tem a etiqueta que o bot não atende (família, amigos). Nada dele é guardado (ADR 0029). |
| Assistente da equipe | `AssistenteEquipe` | Avisos pelo WhatsApp para a própria equipe (próximo cliente, agenda do dia). |
| Central de avisos | `Aviso` | Avisos por pessoa no painel e no celular (push). |
| Minha página / site | `unidade.siteRascunho`, `sitePublicado` | O site da barbearia, montado em blocos. |
| Link de agendamento | `unidade.slug` → `/b/<slug>` | Página pública onde o cliente marca sozinho. |
| Resultados do mês | tela `resultados` | Todos os números do mês num lugar só. |
| Licença | `conta.licenca` (barbearia, beleza, estetica, tatuagem, fitness, atendimento) | O produto contratado: define preço, planos e recursos (ADR 0015). Só a administração troca. |
| Produto | `PRODUTOS`, `produtoDaConta` | O nome que a tela mostra no lugar de licença + tipo de negócio, num campo só (ex.: "Salão de beleza", "Bot de WhatsApp"). |
| Bot de WhatsApp | licença `atendimento` (plano interno `agenda`) | O bot para qualquer negócio, por número de WhatsApp; na tela, sempre "Bot de WhatsApp", nunca "Agenda" (`nomeDoPlano`). |
| Postagem do Instagram | `instagram_postagem`, `instagram_foto` | Foto ou carrossel com legenda, feita no painel: rascunho, agendada, publicando, publicada ou falhou (ADR 0026, I4). |
| Instagram adicional | `PRECO_INSTAGRAM`, `conta.instagramContratado`, `instagram_conexao` (planejado) | R$ 10,00 por conta do Instagram conectada (incluído no Pro e no Premium, `instagramIncluso`): Direct em Conversas, bot no Instagram e postagens (ADR 0026, [plano](plano-instagram.md)). |
| Agenda Google | `agenda_google`, `agenda_google_evento`, `bloqueio_agenda.do_google` | A conta Google de quem atende, conectada no Perfil: os horários vão para lá e, se a pessoa ligar, os compromissos de lá fecham a agenda daqui (ADR 0030). |
| Agenda adicional | `conta.agendaContratada`, `conta.agendaCortesia` | O que o Bot de WhatsApp soma para marcar horário (agenda, link público, marcar pela conversa); `temAgenda`, `agendaCobrada` (ADR 0021). |
| Plano | `conta.plano` (`agenda`, `basico`, `pro`, `premium`) | A assinatura do Pente Fino que a conta paga, dentro da licença. |
| Automações | `conta.automacoesContratadas` (e `conta.automacoes`, a configuração) | Adicional que libera bot, lista de espera, pesquisa e automações no Básico; no Agenda, só para quem já tinha (desde 27/11/2026). Já vêm no Pro, no Premium e no Bot de WhatsApp. |
| Conta interna | `conta.interna` | Conta da própria equipe, fora das métricas e da cobrança. Vale de uma vez para os negócios do mesmo e-mail, e o próximo já nasce interno. |
| RLS | políticas `isolamento_conta` | Row Level Security do PostgreSQL, que filtra cada tabela pela conta da sessão. |
| `naConta()` | `packages/db/src/index.ts` | Abre a transação já dentro da conta (define `app.conta_id`). |
| Centavos | — | Todo dinheiro é inteiro em centavos (R$ 50,00 = 5000). |
| Bp (pontos-base) | `percentualBp` | Percentual em centésimos de ponto: 40% = 4000. |
