'use client';

// Os planos da licença na página do ramo: nome, preço (mensal e anual), limite e o cadastro já com a
// licença certa. Beleza usa a tabela vigente da administração; as outras, os preços delas na mesma tabela.
import {
  DIAS_TESTE,
  formatarMoeda,
  type Licenca,
  nomeDoPlano,
  type PlanoConta,
  PLANOS_DA_LICENCA,
  precoPorMes,
  type Segmento,
  textoLimitesDoPlano,
} from '@pente-fino/shared';
import { extraDoCadastro } from '@/conteudo/paginas-ramo';
import { useTabelaPrecos } from '@/lib/consultas';
import { LinkCadastro } from './oferta-lancamento';

const PARA_QUE: Record<PlanoConta, string> = {
  agenda: 'Agenda, link, site e avisos no WhatsApp.',
  basico: 'Mais comanda, caixa, comissão, pacotes e o resultado do mês.',
  pro: 'Mais o bot que marca, metas, clube e lista de espera.',
  premium: 'Mais várias unidades e o lucro de cada serviço.',
};

export function PlanosDoRamo({ licenca, segmento }: { licenca: Licenca; segmento?: Segmento }) {
  const tabela = useTabelaPrecos();
  const planos = PLANOS_DA_LICENCA[licenca];
  const preco = (p: PlanoConta, ciclo: 'mensal' | 'anual') =>
    formatarMoeda(precoPorMes(p, ciclo, 1, tabela, false, licenca));
  return (
    <ul
      className={`grid overflow-hidden rounded-xl border border-borda bg-superficie ${
        planos.length > 1 ? 'md:grid-cols-2 lg:grid-cols-4' : ''
      }`}
    >
      {planos.map((p) => (
        <li
          key={p}
          className="-mt-px -ml-px flex flex-col gap-4 border-t border-l border-borda p-6"
        >
          <h3 className="text-xl font-semibold">{nomeDoPlano(p, licenca)}</h3>
          <div>
            <p className="flex items-baseline gap-1">
              <span className="font-denso text-4xl font-bold tabular-nums">
                {preco(p, 'mensal')}
              </span>
              <span className="text-tinta-suave">/mês</span>
            </p>
            <p className="text-sm text-tinta-suave">ou {preco(p, 'anual')}/mês no plano anual</p>
          </div>
          {licenca !== 'atendimento' && <p>{PARA_QUE[p]}</p>}
          <p className="text-sm text-tinta-suave">{textoLimitesDoPlano(p, licenca, tabela)}</p>
          <LinkCadastro
            extra={extraDoCadastro(licenca, segmento, p)}
            variante={p === 'pro' || planos.length === 1 ? 'acao' : 'contorno'}
            className={planos.length > 1 ? 'mt-auto' : 'self-start'}
          >
            Testar {DIAS_TESTE} dias grátis
            <span className="sr-only"> no plano {nomeDoPlano(p, licenca)}</span>
          </LinkCadastro>
        </li>
      ))}
    </ul>
  );
}
