// Central de ajuda e tutorial de primeiros passos (Etapa 23). O conteúdo fica aqui, em texto,
// para a tela de ajuda, o cartão de primeiros passos do Início e os testes usarem a mesma fonte.
// Cada artigo diz em que tela fazer, passo a passo, com os nomes que aparecem no sistema.
import type { Papel } from './papeis.js';
import {
  comVocabularioEmTudo,
  exemplosDoSegmento,
  vocabulario,
  type Vocabulario,
} from './vocabulario.js';

const BARBEARIA = vocabulario('barbearia');

export const CATEGORIAS_AJUDA = [
  'Começar',
  'Agenda e atendimento',
  'Dinheiro',
  'WhatsApp',
  'Equipe',
  'Clube',
  'Pacotes, fichas e turmas',
  'Conta e dados',
] as const;
export type CategoriaAjuda = (typeof CATEGORIAS_AJUDA)[number];

export interface ArtigoAjuda {
  id: string;
  titulo: string;
  resumo: string;
  categoria: CategoriaAjuda;
  /** Quem enxerga o artigo (o barbeiro não vê como montar o bot, por exemplo). */
  papeis: readonly Papel[];
  /** Tela onde se faz, para o botão "Ir para a tela". */
  rota: `/${string}` | null;
  /** Tela por papel, quando cada um faz num lugar (comissões: Financeiro ou Comissões). */
  rotaPorPapel?: Partial<Record<Papel, `/${string}`>>;
  /**
   * Tela que precisa estar no menu da conta para o artigo aparecer (reteste de 07/12/2026: o
   * artigo de Comandas aparecia na Licença Atendimento). Sem o campo, vale a tela de `rota`; nulo,
   * aparece sempre; lista, basta uma delas (quem atende tem Hoje; o balcão, Agenda).
   */
  precisa?: `/${string}` | readonly `/${string}`[] | null;
  passos: readonly string[];
  dica?: string;
}

const GESTAO: readonly Papel[] = ['dono', 'gestor'];
const BALCAO: readonly Papel[] = ['dono', 'gestor', 'recepcao'];
const TODOS: readonly Papel[] = ['dono', 'gestor', 'recepcao', 'profissional'];

/** Os artigos com os marcadores do vocabulário ([[o profissional]]...). */
const MODELO_ARTIGOS: readonly ArtigoAjuda[] = [
  {
    id: 'primeiros-passos',
    titulo: 'Primeiros passos: do cadastro ao primeiro atendimento',
    resumo: 'A ordem que deixa [[a estabelecimento]] pronta para atender em poucos minutos.',
    categoria: 'Começar',
    papeis: GESTAO,
    rota: '/inicio',
    passos: [
      'Termine a Configuração guiada: dados [[da estabelecimento]], horário de funcionamento, serviços com preço e [[profissionais]].',
      'Em Equipe, convide quem vai usar o sistema (recepção e [[profissionais]]): cada um recebe um link por e-mail para criar a senha.',
      'Em Bot, conecte o WhatsApp [[da estabelecimento]] lendo o QR Code com o celular da unidade.',
      'Na Agenda, marque o primeiro horário. A comanda nasce sozinha com o serviço e o preço.',
      'No fim do atendimento, [[o profissional]] confirma a comanda e a recepção toca em "Receber e fechar".',
      'Em Resultados do mês, defina a meta do mês: o Início passa a mostrar quanto falta.',
    ],
    dica: 'O cartão "Primeiros passos" no Início marca cada etapa sozinho, conforme você usa o sistema.',
  },
  {
    id: 'servicos-e-precos',
    titulo: 'Cadastrar serviços, preços e custo de produto',
    resumo: 'Preço por unidade, custo do produto usado e o que conta como atendimento.',
    categoria: 'Começar',
    papeis: GESTAO,
    rota: '/servicos',
    passos: [
      'Abra Serviços e toque em adicionar.',
      'Informe nome, duração e o custo de produto (o material gasto em cada atendimento): é ele que separa faturamento de lucro.',
      'Marque se é extra (um adicional feito junto com o serviço principal) ou principal. O peso em atendimentos diz quanto o serviço conta nos indicadores.',
      'Defina o preço em cada unidade e a data a partir de quando vale. Mudar o preço depois nunca altera atendimentos antigos.',
      'Parou de oferecer? Abra o serviço e desmarque "Ativo" (dá para voltar) ou toque em "Excluir serviço" (não volta). O histórico e os relatórios continuam.',
    ],
    dica: 'Só aparecem no link de agendamento os serviços com preço na unidade.',
  },
  {
    id: 'equipe-e-acessos',
    titulo: 'Cadastrar [[profissionais]], comissão e dar acesso à equipe',
    resumo: 'Comissão por serviço e produto, papéis e o convite por e-mail.',
    categoria: 'Equipe',
    papeis: GESTAO,
    rota: '/equipe',
    passos: [
      'Em Equipe, adicione o profissional com a data de entrada e a comissão em serviços e em produtos.',
      'Para ele usar o sistema, informe o e-mail: o convite chega com o link para criar a senha.',
      'Escolha o papel: [[Profissional]] vê só a agenda, as comandas e os números dele; Recepção cuida da agenda e do caixa; Gestor vê tudo da unidade.',
      'A comissão pode mudar com data de início: o que já foi fechado continua com a regra antiga.',
    ],
  },
  {
    id: 'conectar-whatsapp',
    titulo: 'Conectar o WhatsApp [[da estabelecimento]]',
    resumo:
      'Pelo QR Code: ler o código, o risco de bloqueio e o que fazer se o WhatsApp desconectar.',
    categoria: 'WhatsApp',
    papeis: GESTAO,
    rota: '/bot',
    passos: [
      'Antes, escolha bem o número: o WhatsApp pode bloquear números conectados por QR Code, porque não é a API oficial. O Pente Fino toma cuidados que diminuem o risco, mas não acabam com ele. Não conecte um número que você não pode perder, conta com selo verificado nem chip recém-comprado.',
      'Abra Bot e escolha a unidade.',
      'Toque para conectar: aparece um QR Code.',
      'No celular [[da estabelecimento]], abra o WhatsApp → Aparelhos conectados → Conectar um aparelho e leia o código.',
      'Pronto: o status fica "Conectado" e o bot começa a responder quem escrever.',
    ],
    dica: 'Se o WhatsApp cair (celular sem internet por muito tempo, aparelho desconectado), você recebe um aviso no sistema e por e-mail. É só ler o QR Code de novo. Prefere a conexão autorizada pela Meta? Veja o artigo da API oficial.',
  },
  {
    id: 'whatsapp-api-oficial',
    titulo: 'WhatsApp pela API oficial da Meta: como funciona, prazos e custos',
    resumo:
      'A conexão autorizada pela Meta, com botões para o cliente tocar: o que fica pronto na hora, o que leva até um dia e quanto custa.',
    categoria: 'WhatsApp',
    papeis: GESTAO,
    rota: '/bot',
    passos: [
      'Tenha em mãos o celular com o WhatsApp Business do número (o WhatsApp comum não serve), a sua conta do Facebook com o perfil da empresa e um cartão.',
      'Em Bot → Conexão, escolha "API oficial da Meta" e toque em "Conectar com a Meta". Na janela da Meta, escolha conectar o WhatsApp Business que você já usa e leia o QR Code com o celular. O número continua no celular, com as conversas.',
      'Na hora: o bot já responde quem escreve, com botões e listas para tocar, e o assistente com IA funciona igual.',
      'Até 1 dia: o sistema manda sozinho os textos dos lembretes e avisos para a Meta aprovar. Acompanhe em Bot → Conexão → "Textos dos avisos". Até aprovar, os avisos para quem não escreveu nas últimas 24 horas ficam parados.',
      'Cadastre um cartão no Gerenciador do WhatsApp → Configurações de pagamento. A Meta cobra por mensagem, direto no seu cartão, e sem ele os avisos não saem. O Pente Fino não cobra nada a mais; a tela mostra o gasto estimado do mês.',
      'Em alguns dias: peça a verificação da empresa no Gerenciador de Negócios → Central de segurança. Sem ela, o número só escreve primeiro para até 250 pessoas por dia.',
      'Depois de 24 horas da última mensagem do cliente, o sistema só manda os avisos aprovados, que não dá para editar. A resposta da equipe em Conversas espera: o cliente recebe o aviso "Resposta da equipe" e ela sai assim que ele tocar em "Ver resposta" ou escrever.',
    ],
    dica: 'Quer ver tudo o que muda em relação ao QR Code? Veja o artigo "QR Code ou API oficial: todas as diferenças". Se algum texto for recusado pela Meta, a tela avisa.',
  },
  {
    id: 'qr-ou-api-oficial',
    titulo: 'QR Code ou API oficial: todas as diferenças',
    resumo:
      'O que muda entre ligar o WhatsApp pelo QR Code e pela API oficial da Meta: custo, risco, botões, a regra das 24 horas e os limites.',
    categoria: 'WhatsApp',
    papeis: GESTAO,
    rota: '/bot',
    passos: [
      'Como liga: pelo QR Code, você lê o código com o celular, como no WhatsApp Web, e já funciona. Pela API oficial, você autoriza na janela da Meta (uns 10 minutos), com o WhatsApp Business, a conta do Facebook e um cartão.',
      'O número: nos dois, ele continua no celular, com as conversas. Dá para trocar de um para o outro quando quiser, em Bot → Conexão.',
      'Custo: pelo QR Code, nada por mensagem. Pela API oficial, a Meta cobra no seu cartão os avisos e a divulgação; responder quem escreveu é grátis. O Pente Fino não cobra nada a mais, e a tela mostra o gasto estimado do mês.',
      'Risco de bloqueio: o QR Code é uma conexão não oficial, e o WhatsApp pode restringir o número; o sistema segura o ritmo para proteger. Pela API oficial, a conexão é autorizada pela Meta, que só reduz o limite se muitos clientes bloquearem ou denunciarem.',
      'Botões: pelo QR Code, o menu vai numerado e o cliente digita o número. Pela API oficial, vai em botões e listas para tocar.',
      'A regra das 24 horas: pelo QR Code, não existe. Pela API oficial, depois de 24 horas da última mensagem do cliente só saem avisos aprovados pela Meta. A resposta da equipe espera: o cliente recebe "Resposta da equipe" e ela sai quando ele tocar no botão ou escrever.',
      'Textos dos avisos: pelo QR Code, você edita à vontade. Pela API oficial, lembretes e avisos têm texto fixo, aprovado pela Meta em até 1 dia.',
      'Limite por dia: pelo QR Code, o sistema limita os avisos de número novo e sobe aos poucos. Pela API oficial, o limite é da Meta: avisos para até 250 pessoas por dia até ela verificar a sua empresa; o limite aparece em Bot → Conexão.',
      'Etiquetas do WhatsApp Business: pelo QR Code, a etiqueta que você liga em Bot → Conexão chega aos Clientes. Pela API oficial, a Meta não manda as etiquetas.',
      'Pix da mensalidade do clube: pelo QR Code, sai sempre. Pela API oficial, só sai sozinho se o cliente escreveu nas últimas 24 horas.',
      'Avisos para a equipe no WhatsApp: pelo QR Code, saem na hora. Pela API oficial, depois de 24 horas sem a pessoa escrever, chega um aviso aprovado e o resto sai quando ela tocar em "Receber avisos".',
      'Marcar numa tela do WhatsApp: só pela API oficial, e só depois que a Meta verifica a empresa. Liga em Atendimento → Agendamento online, junto com o link.',
      'Assistente com IA: funciona igual nos dois.',
    ],
    dica: 'Para começar rápido e sem custo, o QR Code serve. Se o número já foi restringido, ou se você quer botões e mais segurança, vá de API oficial.',
  },
  {
    id: 'whatsapp-bloqueado',
    titulo: 'O WhatsApp bloqueou ou restringiu o meu número',
    resumo: 'O que fazer na hora e como diminuir o risco.',
    categoria: 'WhatsApp',
    papeis: GESTAO,
    rota: '/bot',
    passos: [
      'Abra o WhatsApp no celular do número e leia o aviso: ele diz se é por um tempo ou definitivo.',
      'Se aparecer o botão de pedir análise, use. Quem decide é o WhatsApp: o Pente Fino não consegue liberar o número.',
      'Em Bot → Conexão, toque em "Desconectar" e não conecte de novo enquanto durar a restrição.',
      'A agenda e o link continuam funcionando. Sem o WhatsApp, os lembretes não saem: avise os clientes do dia por telefone.',
      'Liberou? Espere alguns dias de uso normal no celular antes de conectar. Se foi definitivo, conecte outro número que já tenha uso e atualize o telefone da unidade em Configurações → Unidades.',
    ],
    dica: 'Para diminuir o risco, responda quem escreve, não mande promoção para quem não pediu e respeite quem responde SAIR.',
  },
  {
    id: 'menu-do-bot',
    titulo: 'Montar o menu do bot, testar e publicar',
    resumo: 'O bot responde pelo menu que você escreve; o assistente com IA é opcional.',
    categoria: 'WhatsApp',
    papeis: GESTAO,
    rota: '/bot',
    passos: [
      'Em Bot, edite as opções do menu (Agendar, Preços, Endereço e horário, Clube, Falar com atendente) e as respostas.',
      'Use o simulador ao lado para conversar como se fosse o cliente.',
      'Quando estiver certo, publique. Dá para voltar à versão anterior se precisar.',
      'Quem escrever ATENDENTE vai para Conversas do bot, onde a recepção responde pelo painel.',
    ],
    dica: 'O cliente escolhe se quer receber lembretes (RECEBER) e pode parar a qualquer momento (SAIR). O sistema respeita.',
  },
  {
    id: 'assistente-ia',
    titulo: 'Assistente com IA do bot (opcional)',
    resumo: 'Desligado por padrão. Quando ligado, entende o que o cliente escreve fora do menu.',
    categoria: 'WhatsApp',
    papeis: GESTAO,
    rota: '/bot',
    passos: [
      'O bot sempre funciona pelo menu, com regras: número, palavra-chave e as respostas que você escreveu. Sem o assistente, nada é inventado.',
      'Para ligar: Bot → 2. Respostas → Assistente com IA. Em "Usar o assistente com IA?", escolha "Sim, usar o assistente" e preencha a ficha do negócio (o que faz, jeito de falar, perguntas frequentes).',
      'Em "Quando ele responde?", escolha: só quando o bot não entender (no lugar do "não entendi"), quando não entender ou o cliente responder ASSISTENTE, ou sempre, no lugar do menu.',
      'O assistente só mostra horários livres, marca, remarca e cancela pelo telefone de quem escreveu; quando não sabe, chama a equipe em Conversas do bot.',
      'Para saber se está ligado, abra a mesma tela: a opção marcada em "Usar o assistente com IA?" é a que vale. No 4. Testar, converse fora do menu para ver como ele responde.',
    ],
    dica: 'O uso tem custo (créditos ou a sua chave) e um limite por mês, com aviso em 50%, 80% e 100%. Disponível no Pro, no Premium, no Bot de WhatsApp e no Básico com o Bot que marca sozinho.',
  },
  {
    id: 'assistente-painel',
    titulo: 'Perguntar ao assistente sobre o negócio',
    resumo: 'Responde com os seus números e prepara mudanças, que só valem quando você confirma.',
    categoria: 'Dinheiro',
    papeis: GESTAO,
    rota: '/bot',
    passos: [
      'O dono liga em Bot → 2. Respostas → Assistente com IA, em "Usar também no painel, para a gestão?". Vem desligado.',
      'Toque no botão do assistente, no topo do painel ao lado do sino, e pergunte: "Como está o mês?", "Qual serviço dá mais lucro?".',
      'Para mudar um preço, uma despesa, uma folga, um bloqueio ou uma meta, peça por escrito. Ele mostra o antes e o depois.',
      'Confira e toque em Confirmar. Quando mexe em dinheiro, marque antes "Conferi os valores". Sem confirmar, nada muda.',
      'Arrependeu? Toque em Desfazer. As últimas mudanças ficam no próprio painel do assistente.',
    ],
    dica: 'Cada pessoa vê só o que já pode ver nas telas. O uso conta no mesmo limite do mês do assistente do bot.',
  },
  {
    id: 'transferir-atendente',
    titulo: 'Passar a conversa do bot para uma pessoa',
    resumo: 'Quando o cliente pede atendente, o bot para e a equipe responde pelo painel.',
    categoria: 'WhatsApp',
    papeis: BALCAO,
    rota: '/conversas',
    passos: [
      'O cliente escreve ATENDENTE (ou escolhe "Falar com atendente" no menu): o bot avisa que alguém vai responder e para de responder sozinho.',
      'A conversa aparece em Conversas do bot como aguardando. Abra e responda pelo painel; sai pelo WhatsApp [[da estabelecimento]].',
      'Ao terminar, devolva a conversa ao bot: ele volta a responder pelo menu.',
      'Fora do horário do bot (Bot → 2. Respostas → Horário do bot), o cliente recebe a mensagem de fora do horário.',
    ],
  },
  {
    id: 'link-de-agendamento',
    titulo: 'Link de agendamento para o cliente marcar sozinho',
    resumo: 'Divulgue no Instagram, no WhatsApp e no Google.',
    categoria: 'Agenda e atendimento',
    papeis: GESTAO,
    rota: '/agendamento?aba=link',
    passos: [
      'Em Atendimento → Agendamento online → Link de agendamento, ligue o link da unidade e copie.',
      'Cole na bio do Instagram, no status do WhatsApp e no perfil do Google.',
      'O cliente escolhe serviço, [[profissional]] e horário. O horário entra na agenda com a comanda pronta.',
      'Se não fizer questão de alguém, o cliente escolhe "Sem preferência": vê os horários de todos que fazem o serviço naquela unidade e fica com quem estiver livre, de preferência quem tem menos horários no dia.',
      'Você atende sozinho? O link e o bot não perguntam com quem: vão direto aos horários. Entrou mais alguém na equipe, a pergunta aparece sozinha.',
      'Em Atendimento → Agendamento online → Regras de horários, ajuste antecedência mínima, até quantos dias à frente e os intervalos.',
      'No celular, o cliente pode deixar a página na tela como um app, com o nome e a logo [[da estabelecimento]]: o convite aparece no fim da página. Ela mostra os horários marcados por aquele aparelho.',
    ],
  },
  {
    id: 'agendar-pelo-google',
    titulo: 'Botão de agendar no Google e no Maps',
    resumo: 'Quem acha [[o estabelecimento]] no Google marca o horário pelo seu link.',
    categoria: 'Agenda e atendimento',
    papeis: GESTAO,
    rota: '/agendamento?aba=link',
    passos: [
      'Em Atendimento → Agendamento online → Link de agendamento, ligue o link da unidade e copie.',
      'Entre no Google com a conta que administra o seu Perfil da Empresa e pesquise o nome do negócio. Aparece o painel de edição do perfil (no celular, também pelo aplicativo Google Maps, na foto da conta → Seus perfis da empresa).',
      'Toque em "Editar perfil" → "Contato" e procure o campo de links de agendamento. Em alguns ramos ele aparece como "Agendamentos" ou "Reservas" no próprio painel.',
      'Cole o link, escolha como link preferido se o Google perguntar, e salve. O perfil precisa estar verificado, e o Google revisa o link: pode levar alguns dias para aparecer.',
      'Não achou o campo? Nem todo ramo tem. Confira a categoria principal do perfil ou ponha o link no campo "Site".',
      'Mais de uma unidade? Cada uma tem o próprio perfil no Google e o próprio link: cole o de cada uma no seu lugar.',
    ],
  },
  {
    id: 'agenda',
    titulo: 'Agenda: marcar, mover, encaixe e falta',
    resumo: 'O dia de cada [[profissional]], com aviso automático ao cliente.',
    categoria: 'Agenda e atendimento',
    papeis: BALCAO,
    rota: '/agenda',
    passos: [
      'Toque num horário livre para um novo agendamento: cliente, serviços (pode escolher mais de um) e [[profissional]].',
      'Para remarcar, abra o horário e toque em "Mover horário": escolha [[o profissional]], o dia e um dos horários livres. Também dá para arrastar na agenda do computador.',
      'Na confirmação aparece a caixa "Avisar o cliente pelo WhatsApp do novo horário". O aviso só sai com o WhatsApp da unidade conectado em Bot → 1. Conexão; sem ele, avise por conta própria.',
      'Para encaixe, marque "Encaixe: digitar o horário, mesmo fora da grade" no novo agendamento.',
      'Cliente não veio? Na comanda, toque em "Não veio" ou cancele marcando "O cliente não veio (conta como falta)": fica no histórico dele.',
      'Bloqueie folgas e pausas [[do profissional]] para ninguém marcar nesse horário.',
    ],
  },
  {
    id: 'agenda-google',
    titulo: 'Ver os seus horários na Agenda Google',
    resumo: 'Os horários marcados aparecem no Google, e mudar lá muda aqui.',
    categoria: 'Agenda e atendimento',
    papeis: TODOS,
    rota: '/perfil?aba=integracoes',
    precisa: ['/agenda', '/hoje'],
    passos: [
      'Em Perfil → Integrações, toque em "Conectar a Agenda Google" e entre com a sua conta do Google. Cada pessoa que atende conecta a própria; ninguém vê nem muda a conexão de outra.',
      'O Google ganha um calendário só do Pente Fino, com os seus próximos 60 dias. Vão só os serviços e o primeiro nome do cliente.',
      'Moveu o horário no Google? Ele é remarcado aqui em até 2 minutos. Apagou? É cancelado aqui. Se não puder, o horário volta ao lugar e você recebe um aviso com o motivo.',
      'Para ninguém marcar em cima de um compromisso seu, ligue "Fechar meu horário aqui quando eu tiver compromisso no Google". O sistema lê só o início e o fim, nunca o título.',
      'Para parar, toque em "Desconectar": o calendário do Pente Fino sai do seu Google.',
    ],
    dica: 'Evento novo criado direto no Google não vira horário aqui. Para marcar um cliente, use a Agenda ou o link.',
  },
  {
    id: 'comanda',
    titulo: 'Comanda: do agendamento ao fechamento',
    resumo: 'Lançamento único: [[o profissional]] confirma, a recepção fecha.',
    categoria: 'Agenda e atendimento',
    papeis: TODOS,
    rota: '/comandas',
    passos: [
      'O agendamento já cria a comanda prevista com serviço e preço.',
      'No atendimento, [[o profissional]] inicia, lança os extras e produtos vendidos e confirma pelo celular.',
      'A recepção toca em "Receber e fechar", escolhe a forma de pagamento (pode dividir) e dá desconto se precisar. O caixa do dia precisa estar aberto (o sistema oferece abrir na hora).',
      'Coberta pelo clube ou por um pacote, a comanda fica em R$ 0,00: a tela mostra "Nada a receber" e fecha sem forma de pagamento. Conta um uso do plano ou uma sessão do pacote, uma vez só.',
      'A comissão sai sozinha: no serviço pago, sobre o valor cobrado; no clube e no pacote, sobre o preço de tabela da unidade (ou o valor fixo que o dono escolheu).',
      'Só comanda fechada entra no faturamento, nas comissões e nos indicadores.',
      'Errou? Dono ou gestor reabre a comanda com o motivo (fica na auditoria).',
    ],
  },
  {
    id: 'caixa-do-dia',
    titulo: 'Caixa do dia: conferir e fechar',
    resumo: 'Dinheiro na gaveta, Pix e cartão batendo com o que foi lançado.',
    categoria: 'Dinheiro',
    papeis: BALCAO,
    rota: '/caixa',
    passos: [
      'No começo do dia, abra o caixa com o troco da gaveta. Sem caixa aberto, a comanda não é recebida (o sistema oferece abrir na hora).',
      'Cada pagamento entra no caixa do dia em que foi recebido: comanda de ontem paga hoje entra no caixa de hoje.',
      'No fim do dia, informe o dinheiro contado e feche o caixa. Diferença entre o contado e o lançado gera aviso para o dono e o gestor.',
    ],
    dica: 'Atendimento marcado para outro dia só é recebido quando acontecer: assim o caixa e o faturamento ficam no dia certo.',
  },
  {
    id: 'lucro-e-indicadores',
    titulo: 'Lucro real, metas e indicadores',
    resumo: 'Quanto sobra de cada serviço, [[profissional]] e unidade.',
    categoria: 'Dinheiro',
    papeis: GESTAO,
    rota: '/resultados',
    passos: [
      'No Início, veja faturamento, atendimentos, ticket médio e a projeção do mês.',
      'Em Resultados do mês, cada número vem com o mês anterior; a aba "Serviços e produtos" mostra o lucro de cada um (receita menos custo de produto e comissão).',
      'Em Financeiro, lance as despesas (fixas, variáveis, retirada do dono) para chegar ao lucro do mês.',
      'Defina a meta do mês de faturamento ou de um serviço: a barra mostra se o ritmo vai bater.',
    ],
    dica: 'A projeção usa os dias de trabalho do calendário da unidade, não os dias corridos.',
  },
  {
    id: 'ficha-do-profissional',
    titulo: 'Ler a ficha do profissional',
    resumo: 'Atendimentos, extras, nota dos clientes e comissão de cada [[profissional]].',
    categoria: 'Equipe',
    papeis: ['dono', 'gestor', 'profissional'],
    rota: '/resultados',
    rotaPorPapel: { profissional: '/desempenho' },
    precisa: null,
    passos: [
      'Dono e gestor: em Resultados do mês → [[Profissionais]] (ou em Equipe), toque no nome do profissional; [[o profissional]] vê a própria ficha em Desempenho.',
      'Atendimentos e faturamento do período, com a comparação com o período anterior.',
      '% de extras: quanto dos atendimentos teve um serviço extra ou produto vendido.',
      'Nota média dos clientes na pesquisa pós-atendimento e os comentários.',
      'A comissão do período, item por item, em Comissões.',
    ],
  },
  {
    id: 'comissoes',
    titulo: 'Comissões: conferir e pagar',
    resumo: 'Calculadas sozinhas a cada comanda fechada.',
    categoria: 'Dinheiro',
    papeis: ['dono', 'gestor', 'profissional'],
    rota: '/financeiro',
    rotaPorPapel: { profissional: '/comissoes' },
    precisa: null,
    passos: [
      'Cada item fechado grava a comissão da regra que valia no dia.',
      '[[O profissional]] vê o extrato em Comissões, item por item.',
      'Dono e gestor registram o pagamento em Financeiro → Comissões: o sistema mostra quanto falta pagar no período.',
    ],
  },
  {
    id: 'clube',
    titulo: 'Clube de assinatura: planos, adesões e cobrança pelo link',
    resumo: 'Receita todo mês, com a mensalidade caindo direto na conta [[da estabelecimento]].',
    categoria: 'Clube',
    papeis: GESTAO,
    rota: '/clube',
    passos: [
      'Em Clube, crie os planos (ou toque em "Criar planos sugeridos" para montar a partir dos preços).',
      'Para receber online, abra "Receber online" e ative a conta no Asaas (CPF ou CNPJ e documentos).',
      'Em cada plano, use "Mandar pelo WhatsApp": o cliente assina pelo link, no Pix ou no cartão.',
      'A adesão nasce e renova sozinha a cada pagamento; o uso dos serviços aparece na comanda.',
      'O plano pode renovar todo mês, a cada 2 semanas ou toda semana: escolha em "Renova". Depois do primeiro assinante, isso não muda; crie outro plano.',
      'Em "Em risco", veja quem teve o cartão recusado, está atrasado ou parou de vir, com a mensagem pronta para o WhatsApp, e quanto o clube deve render no mês.',
    ],
    dica: 'A comissão do serviço do clube é calculada sobre o preço de tabela da unidade (dá para trocar por valor fixo).',
  },
  {
    id: 'pacotes',
    titulo: 'Pacote de sessões: vender, usar e devolver',
    resumo: '[[O cliente]] paga antes e usa as sessões com saldo. Ex.: {nomePacote}.',
    categoria: 'Pacotes, fichas e turmas',
    papeis: BALCAO,
    rota: '/pacotes',
    passos: [
      'Em Pacotes, toque em "Novo pacote": nome, serviço das sessões, quantas sessões, vale por quantos dias, valor e unidade.',
      'Para vender, abra o cliente em Clientes e, em "Pacotes", toque em "Vender pacote" (ou "Vender" no pacote). O valor entra no faturamento no dia da venda, na linha "Pacotes".',
      'Na comanda do serviço, a sessão sai com valor zero e o saldo baixa uma sessão. Com valor total zero, "Receber e fechar" mostra "Nada a receber" e fecha.',
      'Comanda cancelada devolve a sessão ao saldo. Reabrir e fechar de novo não desconta outra vez.',
      'Para encerrar o pacote, use "Cancelar" em "Pacotes", na ficha do cliente. O que foi pago continua no mês da venda; se devolver dinheiro, lance como despesa.',
    ],
    dica: 'A sessão paga comissão sobre o preço de tabela do serviço e fica fora do ticket médio. Aparece com a função Pacotes ligada.',
  },
  {
    id: 'fichas-por-link',
    titulo: 'Ficha [[do cliente]] por link, antes do atendimento',
    resumo: 'Perguntas de saúde ou preferências, respondidas no celular [[do cliente]].',
    categoria: 'Pacotes, fichas e turmas',
    papeis: BALCAO,
    rota: '/fichas',
    passos: [
      'Em Fichas, monte as perguntas ou toque em "Usar ficha pronta". Em "Serviços que pedem esta ficha", marque quando ela vale.',
      'Na ficha [[do cliente]], em Clientes, abra "Formulários": preencha com ele no balcão ou toque em "Mandar link": o link vale uma vez, por 7 dias.',
      'As respostas ficam protegidas: só abre quem tem a permissão de ver a ficha clínica (o dono sempre), e cada leitura fica registrada.',
    ],
    dica: 'Aparece com a função Fichas ligada. Apagar os dados [[do cliente]] (LGPD) apaga também as fichas e as fotos.',
  },
  {
    id: 'turmas',
    titulo: 'Turmas: reservar, desistir e lotação',
    resumo: 'Aulas com vagas, reservadas pelo balcão ou pelo link do aluno.',
    categoria: 'Pacotes, fichas e turmas',
    papeis: BALCAO,
    rota: '/turmas',
    passos: [
      'Em Turmas, toque em "Nova turma": nome, dias com aula, horário, duração e vagas.',
      'O balcão reserva para qualquer aluno em "Reservar vaga" e tira com "Tirar". A vaga é o total menos as reservas não canceladas do dia.',
      'Use "Copiar link para os alunos": pelo link, o aluno reserva com o telefone, se o plano estiver em dia, e desiste em "Cancelar". Turma cheia aparece como "Lotada".',
      'Para o aluno reservar pelo WhatsApp, em Bot → Menu crie uma opção e escolha "Reservar vaga na turma". Valem as mesmas regras do link.',
    ],
    dica: 'Aparece com a função Turmas ligada.',
  },
  {
    id: 'checkin',
    titulo: 'Check-in na entrada',
    resumo: 'Um check-in por aluno, unidade e dia, conferido pelo plano.',
    categoria: 'Pacotes, fichas e turmas',
    papeis: BALCAO,
    rota: '/checkin',
    passos: [
      'O aluno lê o "QR do balcão" com o celular e faz o check-in sozinho, se o plano permitir.',
      'No Check-in, o balcão também registra quem está entrando. O sistema confere o plano de acesso, as entradas do ciclo e a mensalidade em dia.',
      'Fora da regra (plano vencido, limite do ciclo), só o balcão libera, em "Liberar mesmo assim? Conte o motivo". Fica na auditoria.',
    ],
    dica: 'A tolerância para mensalidade atrasada é do dono, em Configurações. Aparece com a função Check-in ligada.',
  },
  {
    id: 'notificacoes',
    titulo: 'Instalar no celular e ligar as notificações',
    resumo: 'Avisos na tela do celular, como um aplicativo.',
    categoria: 'Começar',
    papeis: TODOS,
    rota: '/perfil?aba=notificacoes',
    precisa: null,
    passos: [
      'No celular, abra o Pente Fino no navegador.',
      'Android (Chrome): menu ⋮ → Instalar aplicativo. iPhone (Safari): Compartilhar → Adicionar à Tela de Início.',
      'Abra pelo ícone novo e, em Avisos (o sino), toque em "Ativar notificações" e permita.',
      'Em Perfil → Notificações, confira no topo se está "Ativo neste aparelho".',
      'Toque em "Mandar um teste": a notificação deve aparecer em até 1 minuto. Se não aparecer, toque em "Refazer a inscrição" (desliga, liga e testa de novo).',
      'Na mesma seção, escolha quais avisos chegam no celular.',
    ],
    dica: 'Permissão bloqueada? Toque no cadeado ao lado do endereço, libere "Notificações" e recarregue. No iPhone, só funciona pelo app instalado na tela de início. Cada aparelho liga o seu.',
  },
  {
    id: 'assinatura-e-fundador',
    titulo: 'Assinar o plano, cupom e oferta de lançamento',
    resumo: 'Pix, boleto ou cartão; o teste continua valendo até o fim.',
    categoria: 'Conta e dados',
    papeis: ['dono'],
    rota: '/configuracoes?aba=assinatura',
    passos: [
      'Em Configurações → Assinatura, escolha o plano e o ciclo (anual sai mais barato).',
      'Tem cupom? Digite e toque em Aplicar. Na oferta de lançamento, o cupom LANCAMENTO dá 30% em toda mensalidade enquanto a assinatura estiver ativa.',
      'Informe o CPF ou CNPJ e pague na página que abre. Depois toque em "Já paguei, conferir".',
      'Atrasou mais de 5 dias? A conta fica só para consulta até o pagamento: dá para ver e exportar, não para lançar. Nada é apagado por atraso.',
    ],
  },
  {
    id: 'trazer-de-outro-sistema',
    titulo: 'Trazer clientes, serviços e equipe de outro sistema',
    resumo: 'Da planilha que o outro sistema exporta, sem digitar tudo de novo.',
    categoria: 'Conta e dados',
    papeis: ['dono'],
    rota: '/configuracoes?aba=importar',
    passos: [
      'No sistema antigo, exporte a lista em Excel (.xlsx) ou CSV. Se vier em .xls, abra no Excel e salve como .xlsx.',
      'Em Configurações → Importar planilha, escolha o que é (clientes, serviços, preços ou profissionais) e o arquivo.',
      'Confira as colunas: o Pente Fino reconhece as mais comuns e mostra o que está na primeira linha. Corrija as que vieram erradas.',
      'Toque em "Conferir linhas": aparece quantas estão prontas e o que falta em cada linha com problema. Nada foi gravado ainda.',
      'Toque em "Importar". As linhas com problema ficam de fora: corrija na planilha e importe de novo, as repetidas são puladas.',
    ],
    dica: 'Comece pelos serviços (com o preço, se tiver) e depois os clientes. Cada profissional importado recebe um convite por e-mail.',
  },
  {
    id: 'cancelar-e-exportar',
    titulo: 'Atraso, cancelamento e exportação dos dados',
    resumo: 'O que fica bloqueado, o que é apagado e quando, e como levar os seus dados.',
    categoria: 'Conta e dados',
    papeis: ['dono'],
    rota: '/configuracoes?aba=assinatura',
    passos: [
      'Pagamento atrasado (mais de 5 dias): a conta fica só para consulta até pagar. Nada é apagado por atraso.',
      'Para cancelar: em Configurações → Assinatura, "Cancelar a assinatura", em Plano e alterações. Vale só para aquele negócio: a cobrança para na hora, você usa até o fim do período pago e pode desfazer até lá.',
      'Assinatura cancelada: os dados ficam 90 dias para exportação e depois são apagados. Antes, chega e-mail 15 e 3 dias antes.',
      'Teste grátis vencido sem nenhum pagamento: também é apagado 90 dias depois do fim do teste, com os mesmos avisos.',
      'Conta criada pelo site sem confirmar o e-mail: apagada em 7 dias, com aviso 2 dias antes.',
      'Para levar tudo de uma vez: em Configurações → Baixar meus dados, um arquivo com uma planilha por assunto (clientes, agenda, comandas, despesas, clube e o resto). Funciona também com a conta cancelada, dentro dos 90 dias.',
      'Para partes: em Financeiro, "Para o contador" baixa a planilha de cada mês; os dados de um cliente só saem pela ficha dele, em "Privacidade".',
    ],
    dica: 'Registros de cobrança e de acesso ficam pelo prazo que a lei pede, mesmo depois de apagar a conta. Detalhes na política de privacidade.',
  },
  {
    id: 'dados-do-cliente',
    titulo: 'Cliente pediu os dados ou para apagar (LGPD)',
    resumo: 'Entregar o arquivo ou apagar os dados pessoais pela ficha do cliente.',
    categoria: 'Conta e dados',
    papeis: ['dono'],
    rota: '/clientes',
    passos: [
      'Abra o cliente em Clientes e toque em "Privacidade".',
      '"Baixar os dados" gera o arquivo com tudo o que o sistema guarda dele, para você enviar.',
      '"Apagar os dados pessoais" pede o motivo e o nome para confirmar. Antes, cancele horários futuros e o clube, se houver.',
      'Os atendimentos e o caixa continuam, sem o nome (são histórico financeiro [[da estabelecimento]]).',
    ],
  },
];

export interface PerguntaAjuda {
  pergunta: string;
  resposta: string;
  /** Artigo com o passo a passo, quando houver. */
  artigo?: string;
}

const MODELO_PERGUNTAS: readonly PerguntaAjuda[] = [
  {
    pergunta: 'O bot do WhatsApp usa inteligência artificial?',
    resposta:
      'Só se você ligar. Por padrão, ele responde pelo menu que você configurou, por número ou palavra-chave. O assistente com IA é opcional: entra quando o bot não entende (ou quando o cliente pede, conforme você escolher), e a tela Bot → 2. Respostas → Assistente com IA mostra se está ligado.',
    artigo: 'assistente-ia',
  },
  {
    pergunta: 'Preciso de um número de WhatsApp novo?',
    resposta:
      'Não. Use o WhatsApp [[da estabelecimento]], conectado pelo QR Code como no WhatsApp Web. Recomendamos um chip só [[da estabelecimento]], no celular que fica na unidade.',
    artigo: 'conectar-whatsapp',
  },
  {
    pergunta: 'Uso meu WhatsApp pessoal. O bot vai responder minha família?',
    resposta:
      'Você escolhe em Bot → 1. Conexão → A quem o bot responde. Com "Todos, menos quem tem uma etiqueta", marque família e amigos: o bot fica quieto com eles e as mensagens não entram no sistema. Quem escrever pela primeira vez ainda recebe o bot; em Conversas, toque em "É contato pessoal". Com "Só quem tem uma etiqueta", ninguém de fora recebe resposta, e cliente novo espera você pôr a etiqueta.',
    artigo: 'conectar-whatsapp',
  },
  {
    pergunta: 'Dá para não guardar as conversas do WhatsApp?',
    resposta:
      'Sim, em Bot → 1. Conexão → Conversas do WhatsApp e do Direct: 90 dias, 30, 7 ou não guardar. Sem guardar, a conversa sai do sistema uma hora depois de terminar (até 24 horas, se ficou com a equipe), e lembretes, pesquisa e convites automáticos param nessa unidade. As mensagens continuam no celular. Ali também dá para não cadastrar em Clientes quem só escreve.',
    artigo: 'conectar-whatsapp',
  },
  {
    pergunta: 'Qual a diferença entre faturamento e lucro no sistema?',
    resposta:
      'Faturamento é o que entrou. Lucro do serviço é o que sobra depois do custo de produto e da comissão; o lucro do mês desconta também as despesas lançadas no Financeiro.',
    artigo: 'lucro-e-indicadores',
  },
  {
    pergunta: '[[O profissional]] vê o faturamento [[da estabelecimento]]?',
    resposta:
      'Não. [[O profissional]] vê só a agenda, as comandas, a comissão e o desempenho dele. O telefone do cliente pode ficar oculto para ele.',
    artigo: 'equipe-e-acessos',
  },
  {
    pergunta: 'Mudei o preço de um serviço. Os atendimentos antigos mudam?',
    resposta:
      'Não. Cada comanda guarda o preço e a comissão do dia em que foi lançada. O preço novo vale a partir da data que você escolher.',
    artigo: 'servicos-e-precos',
  },
  {
    pergunta: 'Posso usar em mais de uma unidade?',
    resposta:
      'Sim, no plano Premium: cada unidade tem a agenda, a equipe, o caixa e o WhatsApp dela, e Resultados do mês mostra as unidades lado a lado.',
  },
  {
    pergunta: 'O que acontece se eu não pagar a mensalidade?',
    resposta:
      'Com mais de 5 dias de atraso, a conta fica só para consulta (ver e exportar) até o pagamento. Nenhum dado é apagado por atraso: apagar só acontece 90 dias depois do cancelamento, com aviso por e-mail.',
    artigo: 'cancelar-e-exportar',
  },
  {
    pergunta: 'Como o cliente assina o clube?',
    resposta:
      'Você manda o link do plano pelo WhatsApp; ele assina no Pix ou no cartão e a mensalidade cai direto na conta [[da estabelecimento]], todo mês.',
    artigo: 'clube',
  },
  {
    pergunta: 'Meus dados estão seguros?',
    resposta:
      'Cada [[estabelecimento]] só enxerga os próprios dados, o acesso é por papel e unidade, e há cópia de segurança diária criptografada fora do servidor.',
  },
  {
    pergunta: 'Posso levar meus dados se cancelar?',
    resposta:
      'Sim, a qualquer hora, em Configurações → Baixar meus dados. Eles ficam disponíveis por 90 dias depois do cancelamento, com aviso por e-mail 15 e 3 dias antes de apagar. Atraso não apaga nada: só bloqueia os lançamentos.',
    artigo: 'cancelar-e-exportar',
  },
  {
    pergunta: 'O WhatsApp desconectou. E agora?',
    resposta:
      'Você recebe um aviso no sistema e por e-mail. Abra Bot e leia o QR Code de novo com o celular [[da estabelecimento]].',
    artigo: 'conectar-whatsapp',
  },
];

/** Artigos no vocabulário do segmento (barbeiro, esteticista...). */
export const artigosAjuda = (v: Vocabulario = BARBEARIA): ArtigoAjuda[] => {
  // Exemplo do segmento (reteste de 07/12/2026: a Ajuda de Unhas falava em pomada e sobrancelha).
  const { nomePacote } = exemplosDoSegmento(v.segmento);
  return comVocabularioEmTudo(MODELO_ARTIGOS as ArtigoAjuda[], v).map((a) => ({
    ...a,
    resumo: a.resumo.replace('{nomePacote}', nomePacote),
  }));
};
export const ARTIGOS_AJUDA: readonly ArtigoAjuda[] = artigosAjuda();

/** Perguntas frequentes no vocabulário do segmento. */
export const perguntasAjuda = (v: Vocabulario = BARBEARIA): PerguntaAjuda[] =>
  comVocabularioEmTudo(MODELO_PERGUNTAS as PerguntaAjuda[], v);
export const PERGUNTAS_AJUDA: readonly PerguntaAjuda[] = perguntasAjuda();

const caminho = (rota: string) => rota.split('?')[0]!;

/** Telas que põem o artigo na lista: basta uma no menu da conta (vazio: aparece sempre). */
export const telasDoArtigo = (a: ArtigoAjuda): readonly string[] => {
  if (a.precisa === undefined) return a.rota ? [caminho(a.rota)] : [];
  if (a.precisa === null) return [];
  return typeof a.precisa === 'string' ? [a.precisa] : a.precisa;
};

/** "Ir para a tela" de quem lê: a tela do papel, quando cada um faz num lugar. */
export function rotaDoArtigo(a: ArtigoAjuda, papeis: readonly Papel[]): `/${string}` | null {
  for (const p of papeis) {
    const r = a.rotaPorPapel?.[p];
    if (r) return r;
  }
  return a.rota;
}

/**
 * Artigos que o papel enxerga, na ordem da lista. Com `rotasDoMenu`, só os da tela que a conta
 * tem (plano, licença e funções: sem Comandas no menu, sem o artigo de comanda).
 */
export const artigosPara = (
  papeis: readonly Papel[],
  v?: Vocabulario,
  rotasDoMenu?: readonly string[],
) =>
  (v ? artigosAjuda(v) : ARTIGOS_AJUDA).filter((a) => {
    if (!a.papeis.some((p) => papeis.includes(p))) return false;
    const telas = telasDoArtigo(a);
    return !rotasDoMenu || telas.length === 0 || telas.some((t) => rotasDoMenu.includes(t));
  });

const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Busca simples por palavras (sem acento, sem diferença de maiúscula): título vale mais que
 * resumo e passos. Todas as palavras precisam aparecer em algum lugar do artigo.
 */
export function buscarAjuda(
  texto: string,
  papeis: readonly Papel[],
  v?: Vocabulario,
  rotasDoMenu?: readonly string[],
): ArtigoAjuda[] {
  const palavras = normalizar(texto)
    .split(/\s+/)
    .filter((p) => p.length >= 2);
  const lista = artigosPara(papeis, v, rotasDoMenu);
  if (palavras.length === 0) return lista;
  return lista
    .map((a) => {
      const titulo = normalizar(a.titulo);
      const corpo = normalizar([a.resumo, ...a.passos, a.dica ?? ''].join(' '));
      let pontos = 0;
      for (const p of palavras) {
        if (titulo.includes(p)) pontos += 3;
        else if (corpo.includes(p)) pontos += 1;
        else return { a, pontos: 0 };
      }
      return { a, pontos };
    })
    .filter((r) => r.pontos > 0)
    .sort((x, y) => y.pontos - x.pontos)
    .map((r) => r.a);
}

// ─── Tutorial: primeiros passos (cartão no Início) ─────────────────────────

export const PASSOS_INICIAIS = [
  'servicos',
  'equipe',
  'convite',
  'whatsapp',
  'agendamento',
  'comanda',
  'meta',
  'notificacoes',
] as const;
/**
 * Passos das funções da conta (Fase 2, I9): só aparecem com a função ligada. Ficam fora da conta
 * de ativação da administração (`TOTAL_PASSOS_ATIVACAO`), que compara contas com os 8 de base.
 */
export const PASSOS_DAS_FUNCOES = ['ficha', 'pacote'] as const;
export type PassoInicial = (typeof PASSOS_INICIAIS)[number] | (typeof PASSOS_DAS_FUNCOES)[number];

export interface DefinicaoPasso {
  titulo: string;
  porque: string;
  rota: `/${string}`;
  artigo: string;
  /** Modo implantação: o que fazer nesta tela, em uma frase. */
  faca: string;
  /** Modo implantação: quando o passo fica pronto (ele se marca sozinho). */
  pronto: string;
}

const MODELO_PASSOS: Readonly<Record<PassoInicial, DefinicaoPasso>> = {
  servicos: {
    titulo: 'Cadastrar os serviços com preço',
    porque: 'Sem preço não tem agenda nem lucro.',
    rota: '/servicos',
    artigo: 'servicos-e-precos',
    faca: 'Toque em “Novo serviço”, ponha o nome e a duração; depois, o preço na aba Tabela de preços.',
    pronto: 'Pronto quando tiver pelo menos um serviço com preço.',
  },
  equipe: {
    titulo: 'Cadastrar [[os profissionais]]',
    porque: 'Cada um com a agenda e a comissão dele.',
    rota: '/equipe',
    artigo: 'equipe-e-acessos',
    faca: 'Toque em “Adicionar [[profissional]]”, ponha o nome, a comissão e os dias e horários de trabalho.',
    pronto: 'Pronto quando tiver [[um profissional]] cadastrado.',
  },
  convite: {
    titulo: 'Convidar a equipe para usar o sistema',
    porque: '[[O profissional]] confirma a comanda pelo celular.',
    rota: '/equipe',
    artigo: 'equipe-e-acessos',
    faca: 'Em “Acessos ao sistema”, convide cada pessoa pelo e-mail; ela cria a senha pelo link.',
    pronto: 'Pronto quando alguém da equipe aceitar o convite.',
  },
  whatsapp: {
    titulo: 'Conectar o WhatsApp [[da estabelecimento]]',
    porque: 'O bot agenda, lembra o horário e reduz as faltas.',
    rota: '/bot',
    artigo: 'conectar-whatsapp',
    faca: 'Na aba Conexão, toque em “Conectar” e leia o QR Code com o WhatsApp do celular [[da estabelecimento]].',
    pronto: 'Pronto quando aparecer “Conectado”.',
  },
  agendamento: {
    titulo: 'Marcar o primeiro horário',
    porque: 'A comanda nasce pronta com serviço e preço.',
    rota: '/agenda',
    artigo: 'agenda',
    faca: 'Toque em “Novo agendamento” e marque um cliente (pode ser você, para testar).',
    pronto: 'Pronto quando houver o primeiro horário na agenda.',
  },
  comanda: {
    titulo: 'Fechar a primeira comanda',
    porque: 'É aqui que entram faturamento, comissão e lucro.',
    rota: '/comandas',
    artigo: 'comanda',
    faca: 'Abra a comanda do atendimento, confira os serviços e toque em “Fechar” com a forma de pagamento.',
    pronto: 'Pronto quando a primeira comanda for fechada.',
  },
  meta: {
    titulo: 'Definir a meta do mês',
    porque: 'O Início mostra se o ritmo vai bater.',
    rota: '/resultados',
    artigo: 'lucro-e-indicadores',
    faca: 'Toque em “Definir meta” e ponha quanto quer faturar no mês.',
    pronto: 'Pronto quando a meta do mês estiver salva.',
  },
  notificacoes: {
    titulo: 'Instalar no celular e ligar os avisos',
    porque: 'Caixa com diferença ou WhatsApp caído chegam na hora.',
    rota: '/avisos',
    artigo: 'notificacoes',
    faca: 'Instale o app no celular (em Perfil → Notificações) e ligue os avisos que quer receber.',
    pronto: 'Pronto quando os avisos estiverem ligados em um aparelho.',
  },
  ficha: {
    titulo: 'Montar a ficha [[do cliente]]',
    porque: 'As perguntas de sempre, respondidas antes do atendimento.',
    rota: '/fichas',
    artigo: 'fichas-por-link',
    faca: 'Escolha uma ficha pronta ou monte as perguntas que [[o cliente]] responde antes do atendimento.',
    pronto: 'Pronto quando houver uma ficha ativa.',
  },
  pacote: {
    titulo: 'Cadastrar o primeiro pacote',
    porque: '[[O cliente]] paga antes e usa as sessões com saldo.',
    rota: '/pacotes',
    artigo: 'pacotes',
    faca: 'Toque em “Novo pacote”, escolha o serviço, as sessões, a validade e o preço.',
    pronto: 'Pronto quando houver um pacote à venda.',
  },
};

/**
 * Os primeiros passos que valem para a conta (Fase 2, I9): a Licença Atendimento não tem comanda
 * nem resultados; as funções ligadas (ficha, pacotes) trazem o passo delas.
 */
export function passosDaConta(licenca: string, funcoes: readonly string[]): PassoInicial[] {
  const base: PassoInicial[] = PASSOS_INICIAIS.filter(
    (p) => licenca !== 'atendimento' || (p !== 'comanda' && p !== 'meta'),
  );
  if (licenca !== 'atendimento') {
    if (funcoes.includes('anamnese')) base.push('ficha');
    if (funcoes.includes('pacotes')) base.push('pacote');
  }
  return base;
}

/** Os primeiros passos no vocabulário do segmento. */
export const definicaoPassos = (v: Vocabulario = BARBEARIA): Record<PassoInicial, DefinicaoPasso> =>
  comVocabularioEmTudo({ ...MODELO_PASSOS } as Record<PassoInicial, DefinicaoPasso>, v);
export const DEFINICAO_PASSOS: Readonly<Record<PassoInicial, DefinicaoPasso>> = definicaoPassos();

export type EstadoPrimeirosPassos = Record<PassoInicial, boolean>;

/** Quantos passos feitos e o próximo a fazer (null = tudo pronto). */
export function progressoPrimeirosPassos(
  e: Partial<EstadoPrimeirosPassos>,
  passos: readonly PassoInicial[] = PASSOS_INICIAIS,
): {
  feitos: number;
  total: number;
  proximo: PassoInicial | null;
} {
  const feitos = passos.filter((p) => e[p]).length;
  return {
    feitos,
    total: passos.length,
    proximo: passos.find((p) => !e[p]) ?? null,
  };
}

// ─── Modo implantação (pedido do dono em 01/12/2026) ──────────────────────────
// "Abro os menus e não sei o que fazer": duas etapas com um passo de cada vez. A primeira deixa o
// negócio pronto para atender hoje; a segunda é para tirar o máximo do sistema.

/** Etapa 1: o mínimo para atender pelo sistema hoje (uns 15 minutos). */
export const PASSOS_ATENDER_HOJE: readonly PassoInicial[] = [
  'servicos',
  'equipe',
  'whatsapp',
  'agendamento',
];

export interface Implantacao {
  etapa: 1 | 2 | null;
  /** O próximo passo da etapa atual (null quando a implantação acabou). */
  passo: PassoInicial | null;
  /** Posição do passo (1, 2...) e o total da etapa. */
  numero: number;
  total: number;
  feitosEtapa: number;
}

/** Em que ponto da implantação a conta está, pelos passos que já se marcaram sozinhos. */
export function implantacaoDaConta(
  e: Partial<EstadoPrimeirosPassos>,
  passos: readonly PassoInicial[],
): Implantacao {
  const etapa1 = PASSOS_ATENDER_HOJE.filter((p) => passos.includes(p));
  const etapa2 = passos.filter((p) => !etapa1.includes(p));
  for (const [n, lista] of [
    [1, etapa1],
    [2, etapa2],
  ] as const) {
    const proximo = lista.find((p) => !e[p]);
    if (proximo)
      return {
        etapa: n,
        passo: proximo,
        numero: lista.indexOf(proximo) + 1,
        total: lista.length,
        feitosEtapa: lista.filter((p) => e[p]).length,
      };
  }
  return { etapa: null, passo: null, numero: 0, total: 0, feitosEtapa: 0 };
}

/** Roteiro do primeiro dia de uso, depois da etapa 1 (a ordem do dia de trabalho). */
export const ROTEIRO_PRIMEIRO_DIA = [
  {
    titulo: 'Abra o caixa',
    texto: 'Em Caixa do dia, ponha o troco que está na gaveta.',
    rota: '/caixa',
  },
  {
    titulo: 'Atenda pela agenda',
    texto: 'Os horários do dia estão na Agenda; cada um já tem a comanda com serviço e preço.',
    rota: '/agenda',
  },
  {
    titulo: 'Feche a comanda ao receber',
    texto: 'Confira extras e produtos, escolha a forma de pagamento e feche.',
    rota: '/comandas',
  },
  {
    titulo: 'Feche o caixa no fim do dia',
    texto: 'Conte a gaveta e confira Pix e cartão; o sistema mostra se bateu.',
    rota: '/caixa',
  },
] as const;
