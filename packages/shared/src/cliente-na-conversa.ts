// Quem é o cliente na conversa (pedido do dono em 08/12/2026): "na aba Conversas, já exibe se o
// cliente é novo ou se já teve atendimento?". Um selo logo abaixo do nome, sem abrir a ficha.
// Atendimento conta pela regra de cliente: comanda fechada com ao menos um serviço.
import { dataLocal } from './datas.js';
import { formatarData, formatarDiaPorExtenso, formatarHora } from './formatacao.js';

export interface HistoricoNaConversa {
  /** Comandas fechadas com serviço (a mesma regra de "cliente" do mês). */
  atendimentos: number;
  /** O último atendimento: quando fechou e os serviços. */
  ultimo: { em: string; servicos: string[] } | null;
  /** O próximo horário marcado (agendado ou confirmado), se houver. */
  proximo: string | null;
  /** A primeira mensagem deste número na unidade. */
  primeiraConversa: string | null;
}

export interface SeloCliente {
  /** novo: nunca foi atendido nem conversou antes de hoje; conhecido: já conversou, sem atendimento. */
  tipo: 'novo' | 'cliente' | 'conhecido';
  titulo: string;
  /** Linhas curtas abaixo do título (último atendimento, próximo horário, desde quando conversa). */
  detalhes: string[];
}

const ddmm = (iso: string) => formatarData(iso).slice(0, 5);

export function seloDoCliente(
  h: HistoricoNaConversa,
  agora: Date,
  opcoes: { doAnuncio?: boolean } = {},
): SeloCliente {
  const detalhes: string[] = [];
  if (h.ultimo) {
    const servicos = h.ultimo.servicos.length ? ` (${h.ultimo.servicos.join(' + ')})` : '';
    detalhes.push(`Último em ${ddmm(h.ultimo.em)}${servicos}`);
  }
  if (h.proximo)
    detalhes.push(`Próximo: ${formatarDiaPorExtenso(h.proximo)} às ${formatarHora(h.proximo)}`);
  if (h.atendimentos > 0)
    return {
      tipo: 'cliente',
      titulo: `${h.atendimentos} ${h.atendimentos === 1 ? 'atendimento' : 'atendimentos'}`,
      detalhes,
    };
  const antesDeHoje =
    !!h.primeiraConversa && dataLocal(new Date(h.primeiraConversa)) < dataLocal(agora);
  if (antesDeHoje)
    return {
      tipo: 'conhecido',
      titulo: 'Já conversou antes',
      detalhes: [...detalhes, `Primeira conversa em ${ddmm(h.primeiraConversa!)}`],
    };
  return {
    tipo: 'novo',
    titulo: opcoes.doAnuncio ? 'Cliente novo, veio do anúncio' : 'Cliente novo',
    detalhes,
  };
}
