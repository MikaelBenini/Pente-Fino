'use client';

// Revenda conforme a necessidade: quem toca numa tela de outro plano (cadeado no menu) vê o que
// ela faz e em que plano está. Telas do Básico podem ser experimentadas por 7 dias, uma vez por
// conta, sem mudar o plano; as do Pro (bot, conversas, clube) levam à assinatura.
import {
  DIAS_EXPERIMENTAR,
  formatarMoeda,
  podeExperimentar,
  NOME_PLANO,
  nomeDoPlano,
  oQueOPlanoJaTem,
  NOME_ADICIONAL_BOT,
  type PlanoConta,
  precoPorMes,
  RECURSO_DA_TELA,
  RECURSOS,
  RECURSOS_DAS_AUTOMACOES,
  type IdMenu,
} from '@pente-fino/shared';
import { Botao } from '@pente-fino/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { chaveAssinatura, useSituacaoConta, useTabelaPrecos } from '@/lib/consultas';
import { useVocabulario } from '@/lib/vocabulario';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { CabecalhoPagina } from '../pagina';

/** O que cada tela do Básico resolve, na língua do balcão. */
const O_QUE_FAZ: Partial<Record<IdMenu, { titulo: string; itens: string[] }>> = {
  comandas: {
    titulo: 'Comanda que nasce do agendamento',
    itens: [
      'Agendou, a comanda já existe: o profissional lança os extras e confirma',
      'A recepção recebe em Pix, dinheiro ou cartão, até dividido',
      'Comanda impressa em PDF com QR code',
    ],
  },
  caixa: {
    titulo: 'Caixa do dia sem susto',
    itens: [
      'Abre com o troco e fecha conferindo a gaveta',
      'Mostra a diferença na hora e avisa o dono',
      'O resumo do fechamento chega no celular do dono',
    ],
  },
  dia: {
    titulo: 'O dia num relance',
    itens: [
      'Quem atendeu, quanto entrou e o que falta receber',
      'Cada profissional com os horários e o que lançou',
    ],
  },
  resultados: {
    titulo: 'Quanto sobra no fim do mês',
    itens: [
      'Faturamento, clientes, ticket médio e extras',
      'Projeção do mês pelos dias que faltam',
      'Comparação com o mês anterior',
    ],
  },
  financeiro: {
    titulo: 'Despesas no lugar certo',
    itens: [
      'Despesas fixas que se repetem todo mês',
      'O peso de cada grupo sobre o faturamento',
      'Retirada do dono e investimento separados',
    ],
  },
  bot: {
    titulo: 'O WhatsApp respondendo sozinho',
    itens: [
      'Menu com as opções que você escreve, de dia e de noite',
      'O cliente marca, remarca e cancela pela conversa',
      'Sem custo por mensagem',
    ],
  },
  conversas: {
    titulo: 'As conversas do bot num lugar só',
    itens: ['Quem pediu atendente aparece primeiro', 'A equipe assume a conversa e devolve ao bot'],
  },
  clube: {
    titulo: 'Clube de assinatura',
    itens: [
      'Planos mensais com serviços inclusos',
      'O assinante usa e a comanda já desconta',
      'A mensalidade entra no faturamento do mês',
    ],
  },
  comissoes: {
    titulo: 'Comissão automática',
    itens: [
      'Calculada item por item, do jeito que você combina',
      'Extrato de comissão no celular de cada profissional',
    ],
  },
};

export function TelaConhecer() {
  const tela = (useSearchParams().get('tela') ?? 'comandas') as IdMenu;
  return <ConhecerBasico tela={tela} />;
}

export function ConhecerBasico({ tela }: { tela: IdMenu }) {
  const { papeis, menu, bloqueados, usuario } = useApp();
  const tabela = useTabelaPrecos();
  const v = useVocabulario();
  const situacao = useSituacaoConta().data;
  const cliente = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const dono = papeis.includes('dono');
  const item = [...menu, ...(bloqueados ?? [])].find((i) => i.id === tela);
  const conteudo = O_QUE_FAZ[tela] ?? O_QUE_FAZ.comandas!;
  // Em que plano a tela está (o que não está no mapa é do Básico, como antes).
  const recurso = RECURSO_DA_TELA[tela];
  const planoDaTela = recurso ? RECURSOS[recurso].desde : 'basico';
  const doBasico = planoDaTela === 'basico';
  const comAutomacoes = !!recurso && RECURSOS_DAS_AUTOMACOES.includes(recurso);
  const pode = doBasico && !!situacao && podeExperimentar(situacao.plano, situacao.experimentaAte);

  async function experimentar() {
    setErro(null);
    setEnviando(true);
    try {
      await api('conta/experimentar', { corpo: {} });
      await cliente.invalidateQueries({ queryKey: chaveAssinatura });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para começar agora.');
    } finally {
      setEnviando(false);
    }
  }

  const precoDe = (p: PlanoConta) => precoPorMes(p, 'mensal', 1, tabela, false, usuario.licenca);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <CabecalhoPagina
        titulo={item?.rotulo ?? `Plano ${NOME_PLANO[planoDaTela]}`}
        pergunta={`Faz parte do plano ${NOME_PLANO[planoDaTela]}`}
      />
      <section className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-5">
        <h2 className="text-xl font-semibold">{conteudo.titulo}</h2>
        <ul className="flex flex-col gap-2">
          {conteudo.itens.map((t) => (
            <li key={t} className="flex gap-2">
              <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-acao-texto" />
              {t}
            </li>
          ))}
        </ul>
        <p className="text-tinta-suave">
          {doBasico
            ? `O Básico custa ${formatarMoeda(precoDe('basico'))} por mês e traz a agenda, a comanda, o caixa, as despesas e as comissões.`
            : `O ${NOME_PLANO[planoDaTela]} custa ${formatarMoeda(precoDe(planoDaTela))} por mês.${comAutomacoes ? ` No Básico, vem com o ${NOME_ADICIONAL_BOT} (mais ${formatarMoeda(tabela.automacoes.mensal)} por mês).` : ''}`}{' '}
          O que você já tem continua igual.
        </p>
        {situacao && (
          <div className="flex flex-col gap-2 rounded-md bg-superficie-2 p-4">
            <h3 className="font-semibold">
              No seu plano ({nomeDoPlano(situacao.plano, usuario.licenca)}) você já tem
            </h3>
            <ul className="flex flex-col gap-1 text-tinta-suave">
              {oQueOPlanoJaTem(situacao.plano, v.profissional.muitos).map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <div className="flex flex-wrap items-center gap-3">
          {dono && pode && (
            <Botao carregando={enviando} onClick={experimentar}>
              Experimentar {DIAS_EXPERIMENTAR} dias
            </Botao>
          )}
          {dono ? (
            <Link
              href="/configuracoes?aba=assinatura"
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              Mudar para o {NOME_PLANO[planoDaTela]}
            </Link>
          ) : (
            <p className="text-tinta-suave">{`Peça ao dono da conta para mudar para o ${NOME_PLANO[planoDaTela]}.`}</p>
          )}
        </div>
        {dono && !pode && situacao?.experimentaAte && (
          <p className="text-sm text-tinta-suave">
            A experiência de {DIAS_EXPERIMENTAR} dias já foi usada nesta conta.
          </p>
        )}
      </section>
    </div>
  );
}
