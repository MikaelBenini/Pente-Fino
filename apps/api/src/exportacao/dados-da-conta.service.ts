// Cópia completa da conta para quem quer levar os dados (Etapa 23): um ZIP com uma planilha por
// assunto. Cada planilha lê em páginas, numa transação própria (RLS da conta), para uma conta
// grande não segurar a conexão nem a memória.
import { Inject, Injectable } from '@nestjs/common';
import type { Transacao } from '@pente-fino/db';
import { formatarTelefone, formatarValor, NOME_FORMA } from '@pente-fino/shared';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { campoCsv } from '../comum/csv.js';
import { dataTexto } from '../comum/escopo.js';
import { emSequencia } from '../comum/sequencia.js';
import { Zip } from '../comum/zip.js';

const PAGINA = 2000;

type Valor = string | number | boolean | null | undefined;
type Paginacao = { take: number; skip?: number; cursor?: { id: string }; orderBy: { id: 'asc' } };

interface Planilha<L extends { id: string } = { id: string }> {
  arquivo: string;
  conteudo: string;
  colunas: string[];
  buscar: (tx: Transacao, p: Paginacao) => Promise<L[]>;
  linha: (l: L) => Valor[];
}

/** Guarda o tipo da linha de cada planilha sem perder a lista comum. */
const planilha = <L extends { id: string }>(p: Planilha<L>) => p as unknown as Planilha;

const dinheiro = (v: number | null | undefined) => (v == null ? '' : formatarValor(v));
const percentual = (bp: number | null | undefined) => (bp == null ? '' : formatarValor(bp));
const dia = (d: Date | null | undefined) => (d ? dataTexto(d).split('-').reverse().join('/') : '');
const momento = (d: Date | null | undefined) =>
  d
    ? d
        .toLocaleString('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          dateStyle: 'short',
          timeStyle: 'short',
        })
        .replace(',', '')
    : '';
const fone = (t: string | null | undefined) => (t ? formatarTelefone(t) : '');
const rotulo = (s: string) => s.replace(/_/g, ' ');
const texto = (v: Valor) =>
  v == null ? '' : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v);

/** Nomes que aparecem em várias planilhas, lidos uma vez. */
interface Nomes {
  unidade: (id: string | null) => string;
  profissional: (id: string | null) => string;
  servico: (id: string | null) => string;
  produto: (id: string | null) => string;
}

function planilhas(n: Nomes): Planilha[] {
  const unidades = (ids: string[]) => ids.map((i) => n.unidade(i)).join(', ');
  return [
    planilha({
      arquivo: 'unidades',
      conteudo: 'endereço e telefone de cada unidade',
      colunas: ['nome', 'endereco', 'cidade', 'uf', 'telefone', 'ativa'],
      buscar: (tx, p) => tx.unidade.findMany(p),
      linha: (u) => [u.nome, u.endereco, u.cidade, u.uf, fone(u.telefone), u.ativa],
    }),
    planilha({
      arquivo: 'equipe',
      conteudo: 'pessoas com acesso, papéis e unidade de quem atende',
      colunas: ['nome', 'email', 'telefone', 'papeis', 'ativo'],
      buscar: (tx, p) =>
        tx.usuario.findMany({
          ...p,
          select: {
            id: true,
            nome: true,
            email: true,
            telefone: true,
            ativo: true,
            papeis: { select: { papel: true, unidadeId: true } },
          },
        }),
      linha: (u) => [
        u.nome,
        u.email,
        fone(u.telefone),
        u.papeis
          .map((x) => (x.unidadeId ? `${x.papel} (${n.unidade(x.unidadeId)})` : x.papel))
          .join(', '),
        u.ativo,
      ],
    }),
    planilha({
      arquivo: 'regras-de-comissao',
      conteudo: 'comissão de cada pessoa, com a data em que começou a valer',
      colunas: ['profissional', 'sobre', 'percentual', 'valor_fixo', 'vale_desde'],
      buscar: (tx, p) => tx.regraComissao.findMany(p),
      linha: (r) => [
        n.profissional(r.profissionalId),
        rotulo(r.tipoItem),
        percentual(r.percentualBp),
        dinheiro(r.valorFixo),
        dia(r.vigenciaInicio),
      ],
    }),
    planilha({
      arquivo: 'clientes',
      conteudo: 'nome, telefone, e-mail e aniversário (as primeiras colunas servem para importar)',
      colunas: [
        'nome',
        'telefone',
        'email',
        'aniversario',
        'origem',
        'aceita_avisos',
        'desde',
        'etiquetas',
      ],
      buscar: (tx, p) =>
        tx.cliente.findMany({
          ...p,
          include: { etiquetas: { select: { etiqueta: { select: { nome: true } } } } },
        }),
      linha: (c) => [
        c.nome,
        fone(c.telefone),
        c.email,
        dia(c.aniversario),
        c.origemLead,
        c.consentimentoMsg,
        momento(c.criadoEm),
        c.etiquetas.map((e) => e.etiqueta.nome).join(', '),
      ],
    }),
    planilha({
      arquivo: 'anotacoes-dos-clientes',
      conteudo: 'anotações da ficha do cliente',
      colunas: ['cliente', 'anotacao', 'quem', 'quando'],
      buscar: (tx, p) =>
        tx.notaCliente.findMany({
          ...p,
          include: { cliente: { select: { nome: true } }, autor: { select: { nome: true } } },
        }),
      linha: (x) => [x.cliente.nome, x.texto, x.autor?.nome, momento(x.criadoEm)],
    }),
    planilha({
      arquivo: 'servicos',
      conteudo: 'catálogo de serviços (as primeiras colunas servem para importar)',
      colunas: [
        'nome',
        'categoria',
        'duracao_min',
        'custo_produto',
        'extra',
        'peso',
        'ativo',
        'unidades',
        'descricao',
      ],
      buscar: (tx, p) => tx.servico.findMany(p),
      linha: (s) => [
        s.nome,
        s.categoria,
        s.duracaoMin,
        dinheiro(s.custoProduto),
        s.ehExtra,
        s.pesoAtendimento,
        s.ativo,
        unidades(s.unidadeIds),
        s.descricao,
      ],
    }),
    planilha({
      arquivo: 'precos',
      conteudo: 'preço de cada serviço por unidade, com o histórico',
      colunas: ['servico', 'unidade', 'valor', 'vale_desde'],
      buscar: (tx, p) => tx.precoServico.findMany(p),
      linha: (x) => [
        n.servico(x.servicoId),
        n.unidade(x.unidadeId),
        dinheiro(x.valor),
        dia(x.vigenciaInicio),
      ],
    }),
    planilha({
      arquivo: 'precos-por-profissional',
      conteudo: 'preço próprio de quem atende (vazio: voltou ao da unidade)',
      colunas: ['servico', 'profissional', 'valor', 'vale_desde'],
      buscar: (tx, p) => tx.precoProfissional.findMany(p),
      linha: (x) => [
        n.servico(x.servicoId),
        n.profissional(x.profissionalId),
        dinheiro(x.valor),
        dia(x.vigenciaInicio),
      ],
    }),
    planilha({
      arquivo: 'produtos',
      conteudo: 'produtos à venda, preço e custo',
      colunas: ['nome', 'categoria', 'preco_venda', 'custo', 'ativo', 'unidades'],
      buscar: (tx, p) => tx.produto.findMany(p),
      linha: (x) => [
        x.nome,
        x.categoria,
        dinheiro(x.precoVenda),
        dinheiro(x.custo),
        x.ativo,
        unidades(x.unidadeIds),
      ],
    }),
    planilha({
      arquivo: 'agendamentos',
      conteudo: 'todos os horários marcados, com a situação',
      colunas: [
        'inicio',
        'fim',
        'unidade',
        'profissional',
        'cliente',
        'situacao',
        'origem',
        'observacao',
      ],
      buscar: (tx, p) =>
        tx.agendamento.findMany({ ...p, include: { cliente: { select: { nome: true } } } }),
      linha: (x) => [
        momento(x.inicio),
        momento(x.fim),
        n.unidade(x.unidadeId),
        n.profissional(x.profissionalId),
        x.cliente?.nome,
        rotulo(x.status),
        rotulo(x.origem),
        x.observacao,
      ],
    }),
    planilha({
      arquivo: 'comandas',
      conteudo: 'uma linha por comanda; o codigo liga com itens e pagamentos',
      colunas: [
        'codigo',
        'criada_em',
        'fechada_em',
        'unidade',
        'profissional',
        'cliente',
        'situacao',
        'bruto',
        'desconto',
        'total',
        'motivo_cancelamento',
      ],
      buscar: (tx, p) =>
        tx.comanda.findMany({ ...p, include: { cliente: { select: { nome: true } } } }),
      linha: (x) => [
        x.id,
        momento(x.criadoEm),
        momento(x.fechadaEm),
        n.unidade(x.unidadeId),
        n.profissional(x.profissionalId),
        x.cliente?.nome,
        rotulo(x.status),
        dinheiro(x.totalBruto),
        dinheiro(x.desconto),
        dinheiro(x.totalLiquido),
        x.motivoCancelamento,
      ],
    }),
    planilha({
      arquivo: 'itens-das-comandas',
      conteudo: 'serviços e produtos de cada comanda, com a comissão gravada',
      colunas: [
        'comanda',
        'tipo',
        'item',
        'profissional',
        'quantidade',
        'preco_unitario',
        'desconto',
        'custo_unitario',
        'comissao',
        'pelo_clube',
        'pelo_pacote',
      ],
      buscar: (tx, p) => tx.itemComanda.findMany(p),
      linha: (x) => [
        x.comandaId,
        rotulo(x.tipo),
        x.servicoId ? n.servico(x.servicoId) : x.produtoId ? n.produto(x.produtoId) : x.descricao,
        n.profissional(x.profissionalId),
        x.quantidade,
        dinheiro(x.precoUnitario),
        dinheiro(x.desconto),
        dinheiro(x.custoUnitario),
        dinheiro(x.comissaoValor),
        x.cobertoClube,
        x.pacoteClienteId !== null,
      ],
    }),
    planilha({
      arquivo: 'pagamentos-das-comandas',
      conteudo: 'como cada comanda foi paga, com os sinais',
      colunas: ['comanda', 'forma', 'valor', 'recebido_em', 'sinal', 'devolvido_em'],
      buscar: (tx, p) => tx.pagamento.findMany(p),
      linha: (x) => [
        x.comandaId,
        NOME_FORMA[x.forma],
        dinheiro(x.valor),
        momento(x.criadoEm),
        x.sinal,
        momento(x.devolvidoEm),
      ],
    }),
    planilha({
      arquivo: 'caixa',
      conteudo: 'abertura e fechamento de cada dia',
      colunas: [
        'dia',
        'unidade',
        'abertura',
        'fechado_em',
        'total_do_sistema',
        'total_contado',
        'diferenca',
      ],
      buscar: (tx, p) => tx.caixaDia.findMany(p),
      linha: (x) => [
        dia(x.data),
        n.unidade(x.unidadeId),
        dinheiro(x.valorAbertura),
        momento(x.fechadoEm),
        dinheiro(x.totalSistema),
        dinheiro(x.totalInformado),
        dinheiro(x.divergencia),
      ],
    }),
    planilha({
      arquivo: 'despesas',
      conteudo: 'despesas de todos os meses',
      colunas: [
        'mes',
        'descricao',
        'categoria',
        'grupo',
        'unidade',
        'valor',
        'vencimento',
        'pago',
        'pago_em',
      ],
      buscar: (tx, p) => tx.despesa.findMany({ ...p, include: { categoria: true } }),
      linha: (x) => [
        dataTexto(x.competencia).slice(0, 7),
        x.descricao,
        x.categoria.nome,
        rotulo(x.categoria.grupo),
        x.unidadeId ? n.unidade(x.unidadeId) : 'Rede',
        dinheiro(x.valor),
        dia(x.vencimento),
        x.pago,
        dia(x.pagoEm),
      ],
    }),
    planilha({
      arquivo: 'comissoes-pagas',
      conteudo: 'pagamentos de comissão à equipe',
      colunas: ['profissional', 'de', 'ate', 'valor', 'pago_em'],
      buscar: (tx, p) => tx.pagamentoComissao.findMany(p),
      linha: (x) => [
        n.profissional(x.profissionalId),
        dia(x.periodoInicio),
        dia(x.periodoFim),
        dinheiro(x.valor),
        momento(x.pagoEm),
      ],
    }),
    planilha({
      arquivo: 'assinantes-do-clube',
      conteudo: 'quem assinou cada plano e até quando vale',
      colunas: ['cliente', 'telefone', 'plano', 'unidade', 'situacao', 'inicio', 'vencimento'],
      buscar: (tx, p) =>
        tx.adesaoClube.findMany({
          ...p,
          include: {
            cliente: { select: { nome: true, telefone: true } },
            itemClube: { select: { nome: true, unidadeId: true } },
          },
        }),
      linha: (x) => [
        x.cliente.nome,
        fone(x.cliente.telefone),
        x.itemClube.nome,
        n.unidade(x.itemClube.unidadeId),
        rotulo(x.status),
        dia(x.inicio),
        dia(x.vencimento),
      ],
    }),
    planilha({
      arquivo: 'mensalidades-do-clube',
      conteudo: 'mensalidades recebidas',
      colunas: ['cliente', 'plano', 'valor', 'recebido_na_conta', 'forma', 'pago_em', 'origem'],
      buscar: (tx, p) =>
        tx.pagamentoClube.findMany({
          ...p,
          include: {
            adesao: {
              select: {
                cliente: { select: { nome: true } },
                itemClube: { select: { nome: true } },
              },
            },
          },
        }),
      linha: (x) => [
        x.adesao.cliente.nome,
        x.adesao.itemClube.nome,
        dinheiro(x.valor),
        dinheiro(x.repasse ?? x.valor),
        NOME_FORMA[x.forma],
        dia(x.pagoEm),
        x.origem,
      ],
    }),
    planilha({
      arquivo: 'pacotes-vendidos',
      conteudo: 'pacotes de sessões de cada cliente, com as sessões usadas',
      colunas: [
        'cliente',
        'pacote',
        'servico',
        'unidade',
        'sessoes',
        'usadas',
        'valor',
        'forma',
        'pago_em',
        'valido_ate',
        'cancelado_em',
      ],
      buscar: (tx, p) =>
        tx.pacoteCliente.findMany({
          ...p,
          include: {
            cliente: { select: { nome: true } },
            // Saldo pelas comandas não canceladas, como em usadasDoPacote.
            sessoesUsadas: {
              where: { comanda: { status: { not: 'cancelada' } } },
              select: { quantidade: true },
            },
          },
        }),
      linha: (x) => [
        x.cliente.nome,
        x.nome,
        n.servico(x.servicoId),
        n.unidade(x.unidadeId),
        x.sessoes,
        x.sessoesUsadas.reduce((s, i) => s + i.quantidade, 0),
        dinheiro(x.valorPago),
        NOME_FORMA[x.forma],
        dia(x.pagoEm),
        dia(x.validoAte),
        momento(x.canceladoEm),
      ],
    }),
    planilha({
      arquivo: 'avaliacoes',
      conteudo: 'notas e comentários dos clientes',
      colunas: [
        'respondida_em',
        'unidade',
        'profissional',
        'cliente',
        'nota_atendimento',
        'nota_do_negocio',
        'comentario',
      ],
      buscar: (tx, p) =>
        tx.avaliacao.findMany({
          ...p,
          where: { status: 'respondida' },
          include: { cliente: { select: { nome: true } } },
        }),
      linha: (x) => [
        momento(x.respondidaEm),
        n.unidade(x.unidadeId),
        n.profissional(x.profissionalId),
        x.cliente.nome,
        x.notaAtendimento,
        x.notaBarbearia,
        x.comentario,
      ],
    }),
    planilha({
      arquivo: 'check-ins',
      conteudo: 'entradas registradas',
      colunas: ['dia', 'hora', 'unidade', 'cliente', 'origem', 'liberado_por_que'],
      buscar: (tx, p) =>
        tx.checkIn.findMany({ ...p, include: { cliente: { select: { nome: true } } } }),
      linha: (x) => [
        dia(x.dia),
        momento(x.criadoEm).split(' ')[1],
        n.unidade(x.unidadeId),
        x.cliente.nome,
        rotulo(x.origem),
        x.liberadoMotivo,
      ],
    }),
    planilha({
      arquivo: 'reservas-de-turmas',
      conteudo: 'vagas reservadas em cada turma',
      colunas: ['dia', 'hora', 'turma', 'unidade', 'cliente', 'situacao'],
      buscar: (tx, p) =>
        tx.reservaTurma.findMany({
          ...p,
          include: { cliente: { select: { nome: true } }, turma: true },
        }),
      linha: (x) => [
        dia(x.dia),
        x.turma.horaInicio,
        x.turma.nome,
        n.unidade(x.turma.unidadeId),
        x.cliente.nome,
        rotulo(x.status),
      ],
    }),
  ];
}

@Injectable()
export class DadosDaContaService {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  async exportar(): Promise<Buffer> {
    const contaId = Contexto.usuario().contaId;
    const { conta, nomes } = await this.banco.daConta(async (tx) => {
      const [conta, unidades, profissionais, servicos, produtos] = await emSequencia([
        tx.conta.findUniqueOrThrow({ where: { id: contaId }, select: { nome: true } }),
        tx.unidade.findMany({ select: { id: true, nome: true } }),
        tx.profissional.findMany({ select: { id: true, usuario: { select: { nome: true } } } }),
        tx.servico.findMany({ select: { id: true, nome: true } }),
        tx.produto.findMany({ select: { id: true, nome: true } }),
      ]);
      const por = (l: { id: string; nome: string }[]) => {
        const m = new Map(l.map((x) => [x.id, x.nome]));
        return (id: string | null) => (id ? (m.get(id) ?? '') : '');
      };
      return {
        conta,
        nomes: {
          unidade: por(unidades),
          profissional: por(profissionais.map((p) => ({ id: p.id, nome: p.usuario.nome }))),
          servico: por(servicos),
          produto: por(produtos),
        } satisfies Nomes,
      };
    });

    const zip = new Zip();
    const indice: string[] = [];
    let total = 0;
    for (const p of planilhas(nomes)) {
      const linhas = [p.colunas.join(';')];
      let ultimo: string | undefined;
      for (;;) {
        const lote = await this.banco.daConta((tx) =>
          p.buscar(tx, {
            take: PAGINA,
            orderBy: { id: 'asc' },
            ...(ultimo ? { cursor: { id: ultimo }, skip: 1 } : {}),
          }),
        );
        for (const l of lote) linhas.push(p.linha(l).map(texto).map(campoCsv).join(';'));
        ultimo = lote.at(-1)?.id;
        if (lote.length < PAGINA) break;
      }
      const registros = linhas.length - 1;
      total += registros;
      indice.push(`${p.arquivo}.csv: ${p.conteudo} (${registros})`);
      // BOM: o Excel em português abre com acentos certos.
      zip.adicionar(`${p.arquivo}.csv`, Buffer.from(`\uFEFF${linhas.join('\r\n')}\r\n`, 'utf-8'));
    }
    zip.adicionar('LEIA-ME.txt', Buffer.from(leiaMe(conta.nome, indice), 'utf-8'));
    // Fica registrado quem levou os dados (sem o conteúdo).
    await this.banco.daConta((tx) =>
      auditar(tx, {
        entidade: 'conta',
        entidadeId: contaId,
        acao: 'exportar_dados',
        depois: { planilhas: indice.length, registros: total },
      }),
    );
    return zip.fechar();
  }
}

function leiaMe(nome: string, indice: string[]): string {
  return [
    `Dados de ${nome}, baixados em ${momento(new Date())}.`,
    '',
    'Cada arquivo abre no Excel ou no Google Planilhas. Datas no horário de Brasília e valores em reais.',
    'Entre parênteses, quantas linhas cada um tem.',
    '',
    ...indice,
    '',
    'O que não vem aqui:',
    '- conversas do WhatsApp e do Instagram: continuam no aparelho e no aplicativo de cada canal;',
    '- fichas clínicas e fotos de clientes: são dados de saúde; abra e salve pela ficha de cada cliente;',
    '- senhas e chaves de integração: nunca saem do sistema.',
    '',
    'Este arquivo tem dados pessoais dos seus clientes. Guarde em lugar seguro e apague quando não precisar mais (LGPD).',
    '',
  ].join('\r\n');
}
