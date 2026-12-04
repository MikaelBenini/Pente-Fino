// O que cada unidade precisa para atender (relatório de produção, 30/11/2026: a segunda unidade
// ficava sem estrutura para o cliente marcar e nada dizia o que faltava). Regra pura: a API conta
// e a tela de Configurações → Unidades mostra o que falta, com o atalho para resolver.

export interface ProntidaoUnidade {
  unidadeId: string;
  /** Pelo menos um serviço da unidade com preço vigente. */
  servicosComPreco: boolean;
  /** Pelo menos um profissional ativo na unidade. */
  profissional: boolean;
  /** Horário de funcionamento com pelo menos um turno. */
  horario: boolean;
  /** Link de agendamento ligado (o cliente marca sozinho). */
  link: boolean;
  /** WhatsApp da unidade conectado. */
  whatsapp: boolean;
}

export type ItemProntidao = Exclude<keyof ProntidaoUnidade, 'unidadeId'>;

export interface PassoDaUnidade {
  item: ItemProntidao;
  texto: string;
  feito: boolean;
  /** Onde resolver. */
  rota: string;
}

const PASSOS: readonly { item: ItemProntidao; texto: string; rota: string }[] = [
  { item: 'servicosComPreco', texto: 'Serviços com preço', rota: '/servicos' },
  { item: 'profissional', texto: 'Pelo menos um profissional', rota: '/equipe' },
  { item: 'horario', texto: 'Horário de funcionamento', rota: '/configuracoes?aba=unidades' },
  { item: 'link', texto: 'Link de agendamento ligado', rota: '/configuracoes?aba=agendamento' },
  { item: 'whatsapp', texto: 'WhatsApp conectado', rota: '/bot?aba=conexao' },
];

/** Os passos da unidade, na ordem de fazer, e quantos faltam. */
export function passosDaUnidade(p: ProntidaoUnidade): {
  passos: PassoDaUnidade[];
  faltam: number;
  pronta: boolean;
} {
  const passos = PASSOS.map((x) => ({ ...x, feito: p[x.item] }));
  const faltam = passos.filter((x) => !x.feito).length;
  return { passos, faltam, pronta: faltam === 0 };
}
