// Migração assistida: reconhece as colunas da planilha de outro sistema e as converte para as do
// Pente Fino. O dono confere (e corrige) antes de gravar.
import { MODELOS_CSV, type TipoImportacao } from './importacao.js';

export interface CampoImportacao {
  campo: string;
  rotulo: string;
  obrigatorio: boolean;
  /** Nomes que a coluna costuma ter, já normalizados (minúsculas, sem acento, com "_"). */
  nomes: readonly string[];
  /** Sem a coluna, o dono pode escrever um valor que vale para todas as linhas. */
  valorPadrao?: boolean;
}

const NOME = ['nome_completo', 'nome_e_sobrenome', 'name', 'full_name'];
const TELEFONE = [
  'celular',
  'whatsapp',
  'fone',
  'telefone_celular',
  'celular_whatsapp',
  'telefone_whatsapp',
  'telefone_1',
  'tel',
  'contato',
  'phone',
  'mobile',
];
const EMAIL = ['e_mail', 'mail', 'correio_eletronico', 'endereco_de_e_mail'];

export const CAMPOS_IMPORTACAO: Readonly<Record<TipoImportacao, readonly CampoImportacao[]>> = {
  clientes: [
    {
      campo: 'nome',
      rotulo: 'Nome',
      obrigatorio: true,
      nomes: [...NOME, 'cliente', 'nome_do_cliente', 'nome_cliente', 'primeiro_nome', 'first_name'],
    },
    {
      campo: 'sobrenome',
      rotulo: 'Sobrenome (se vier separado)',
      obrigatorio: false,
      nomes: ['ultimo_nome', 'last_name'],
    },
    { campo: 'telefone', rotulo: 'Telefone', obrigatorio: false, nomes: TELEFONE },
    { campo: 'email', rotulo: 'E-mail', obrigatorio: false, nomes: EMAIL },
    {
      campo: 'aniversario',
      rotulo: 'Aniversário',
      obrigatorio: false,
      nomes: [
        'data_de_nascimento',
        'data_nascimento',
        'nascimento',
        'dt_nascimento',
        'data_nasc',
        'data_de_aniversario',
        'data_aniversario',
        'birthday',
        'birth_date',
      ],
    },
  ],
  servicos: [
    {
      campo: 'nome',
      rotulo: 'Serviço',
      obrigatorio: true,
      nomes: [
        'servico',
        'nome_do_servico',
        'nome_servico',
        'descricao',
        'procedimento',
        'name',
        'service',
      ],
    },
    {
      campo: 'categoria',
      rotulo: 'Categoria',
      obrigatorio: false,
      nomes: ['grupo', 'tipo', 'grupo_de_servico', 'categoria_do_servico', 'category'],
    },
    {
      campo: 'duracao_min',
      rotulo: 'Duração (minutos)',
      obrigatorio: true,
      valorPadrao: true,
      nomes: [
        'duracao',
        'tempo',
        'tempo_min',
        'minutos',
        'duracao_em_minutos',
        'tempo_de_execucao',
        'tempo_medio',
        'duration',
      ],
    },
    {
      campo: 'preco',
      rotulo: 'Preço',
      obrigatorio: false,
      nomes: [
        'valor',
        'preco_de_venda',
        'valor_do_servico',
        'preco_venda',
        'valor_venda',
        'valor_r',
        'preco_r',
        'price',
      ],
    },
    {
      campo: 'custo_produto',
      rotulo: 'Custo de produto',
      obrigatorio: false,
      nomes: ['custo', 'custo_do_servico', 'custo_de_produto', 'valor_de_custo', 'preco_de_custo'],
    },
    {
      campo: 'extra',
      rotulo: 'É extra? (sim ou não)',
      obrigatorio: false,
      nomes: ['adicional', 'servico_extra'],
    },
    {
      campo: 'peso',
      rotulo: 'Peso em atendimentos',
      obrigatorio: false,
      nomes: ['peso_atendimento'],
    },
  ],
  precos: [
    {
      campo: 'servico',
      rotulo: 'Serviço',
      obrigatorio: true,
      nomes: ['nome', 'nome_do_servico', 'nome_servico', 'descricao', 'procedimento', 'service'],
    },
    {
      campo: 'unidade',
      rotulo: 'Unidade',
      obrigatorio: true,
      valorPadrao: true,
      nomes: ['filial', 'loja', 'estabelecimento', 'empresa'],
    },
    {
      campo: 'valor',
      rotulo: 'Preço',
      obrigatorio: true,
      nomes: [
        'preco',
        'preco_de_venda',
        'valor_do_servico',
        'preco_venda',
        'valor_venda',
        'valor_r',
        'preco_r',
        'price',
      ],
    },
  ],
  profissionais: [
    {
      campo: 'nome',
      rotulo: 'Nome',
      obrigatorio: true,
      nomes: [
        ...NOME,
        'profissional',
        'colaborador',
        'funcionario',
        'barbeiro',
        'nome_do_profissional',
      ],
    },
    { campo: 'email', rotulo: 'E-mail (recebe o convite)', obrigatorio: true, nomes: EMAIL },
    { campo: 'telefone', rotulo: 'Telefone', obrigatorio: false, nomes: TELEFONE },
    {
      campo: 'unidade',
      rotulo: 'Unidade',
      obrigatorio: true,
      valorPadrao: true,
      nomes: ['filial', 'loja', 'estabelecimento', 'empresa'],
    },
    {
      campo: 'data_entrada',
      rotulo: 'Data de entrada',
      obrigatorio: true,
      valorPadrao: true,
      nomes: [
        'admissao',
        'data_de_admissao',
        'data_admissao',
        'inicio',
        'data_de_inicio',
        'data_de_entrada',
      ],
    },
    {
      campo: 'comissao_servico',
      rotulo: 'Comissão de serviço (%)',
      obrigatorio: true,
      valorPadrao: true,
      nomes: [
        'comissao',
        'comissao_servicos',
        'comissao_de_servico',
        'percentual_comissao',
        'percentual_de_comissao',
      ],
    },
    {
      campo: 'comissao_produto',
      rotulo: 'Comissão de produto (%)',
      obrigatorio: false,
      nomes: ['comissao_produtos', 'comissao_de_produto'],
    },
  ],
};

/** Campo nosso → coluna da planilha (nulo = não veio). */
export type MapaColunas = Record<string, string | null>;

/**
 * Reconhece as colunas pelo nome: primeiro o nome do nosso modelo, depois os apelidos na ordem
 * da lista. Cada coluna serve a um campo só; o que não reconhece fica para o dono escolher.
 */
export function sugerirMapa(tipo: TipoImportacao, colunas: readonly string[]): MapaColunas {
  const usadas = new Set<string>();
  const mapa: MapaColunas = {};
  const campos = CAMPOS_IMPORTACAO[tipo];
  // O nome exato de todos os campos antes dos apelidos: "nome" não rouba a coluna "servico".
  for (const c of campos) {
    mapa[c.campo] = colunas.includes(c.campo) ? c.campo : null;
    if (mapa[c.campo]) usadas.add(c.campo);
  }
  for (const c of campos) {
    if (mapa[c.campo]) continue;
    const achada = c.nomes.find((n) => colunas.includes(n) && !usadas.has(n));
    if (!achada) continue;
    mapa[c.campo] = achada;
    usadas.add(achada);
  }
  return mapa;
}

/** A planilha já está no nosso modelo: não precisa perguntar nada. */
export const planilhaNoModelo = (tipo: TipoImportacao, colunas: readonly string[]) => {
  const nossas = MODELOS_CSV[tipo].colunas;
  const pedidas = CAMPOS_IMPORTACAO[tipo].filter((c) => c.obrigatorio).map((c) => c.campo);
  return colunas.every((c) => nossas.includes(c)) && pedidas.every((c) => colunas.includes(c));
};

/** Campos obrigatórios sem coluna nem valor para todas as linhas. */
export function faltandoNoMapa(
  tipo: TipoImportacao,
  mapa: MapaColunas,
  padroes: Readonly<Record<string, string>>,
): CampoImportacao[] {
  return CAMPOS_IMPORTACAO[tipo].filter(
    (c) => c.obrigatorio && !mapa[c.campo] && !(c.valorPadrao && padroes[c.campo]?.trim()),
  );
}

/**
 * Linhas da planilha de fora com as nossas colunas: só o que foi escolhido segue (o resto nem sai
 * do navegador). Célula vazia usa o valor para todas as linhas, se houver.
 */
export function aplicarMapa(
  tipo: TipoImportacao,
  linhas: readonly Readonly<Record<string, string>>[],
  mapa: MapaColunas,
  padroes: Readonly<Record<string, string>> = {},
): Record<string, string>[] {
  return linhas.map((l) => {
    const r: Record<string, string> = {};
    for (const c of CAMPOS_IMPORTACAO[tipo]) {
      const coluna = mapa[c.campo];
      const valor = (coluna ? (l[coluna] ?? '').trim() : '') || (padroes[c.campo] ?? '').trim();
      if (valor) r[c.campo] = valor.slice(0, 500);
    }
    if (r.sobrenome) {
      r.nome = [r.nome, r.sobrenome].filter(Boolean).join(' ');
      delete r.sobrenome;
    }
    return r;
  });
}
