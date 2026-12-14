// Página de venda de um ramo (Fase 5): a conversa daquele negócio, um dia de trabalho na ordem em que
// acontece, o que é próprio do ramo, os planos da licença e as perguntas com JSON-LD. O texto fica em
// conteudo/paginas-ramo.ts.
import {
  comPrecos,
  DIAS_TESTE,
  NOME_PLANO,
  type PlanoConta,
  type Recurso,
  RECURSOS,
} from '@pente-fino/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { extraDoCadastro, PAGINAS_RAMO, type PaginaRamo } from '@/conteudo/paginas-ramo';
import { tabelaDoSite } from '@/lib/servidor/precos';
import { LinkBotao } from './link-botao';
import { LinkCadastro } from './oferta-lancamento';
import { Perguntas } from './perguntas';
import { PlanosDoRamo } from './planos-ramo';
import { TrilhaGoogle } from './trilha-google';
import { ConversaWhatsapp } from './vitrine';

export async function metadadosRamo(pagina: PaginaRamo): Promise<Metadata> {
  const p = comPrecos(pagina, await tabelaDoSite());
  return {
    title: p.titulo,
    description: p.descricao,
    alternates: { canonical: p.caminho },
    openGraph: { title: p.titulo, description: p.descricao, url: p.caminho },
  };
}

/** A partir de qual plano a promessa vale (aqui o Agenda também está à venda: diz o Básico). */
function Desde({ recurso, plano }: { recurso?: Recurso; plano?: PlanoConta }) {
  const desde = plano ?? (recurso ? RECURSOS[recurso].desde : 'agenda');
  if (desde === 'agenda') return null;
  return (
    <p className="text-sm font-medium text-modulo-texto">
      {desde === 'premium' ? 'No Premium' : `Do ${NOME_PLANO[desde]} em diante`}
    </p>
  );
}

const TITULO = 'max-w-3xl font-denso text-4xl leading-[0.95] font-bold uppercase sm:text-5xl';

export async function PaginaDeRamo({ pagina }: { pagina: PaginaRamo }) {
  const p = comPrecos(pagina, await tabelaDoSite());
  const cadastro = extraDoCadastro(p.licenca, p.segmento);
  const outras = [
    { caminho: '/barbearia', nome: 'Sistema para barbearia' },
    ...PAGINAS_RAMO.filter((x) => x.caminho !== p.caminho),
  ];
  const perguntas = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: p.perguntas.map((q) => ({
      '@type': 'Question',
      name: q.pergunta,
      acceptedAnswer: { '@type': 'Answer', text: q.resposta },
    })),
  };
  return (
    <>
      <script
        type="application/ld+json"
        // Sem dado de usuário; "<" escapado para não fechar o <script>.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(perguntas).replace(/</g, '\\u003c'),
        }}
      />
      <TrilhaGoogle pagina={p.nome} caminho={p.caminho} />

      <section className="border-b border-borda">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-12 sm:px-6 md:py-20 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col items-start gap-5">
            {/* O termo que a pessoa procurou, quando o título não o repete. */}
            {!p.h1.startsWith(p.nome) && (
              <p className="text-lg font-semibold text-modulo-texto">{p.nome}</p>
            )}
            <h1 className="font-denso text-[2.75rem] leading-[0.92] font-bold text-balance uppercase sm:text-7xl">
              {p.h1}
            </h1>
            <p className="max-w-xl text-lg text-tinta-suave">{p.resposta}</p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <LinkCadastro extra={cadastro} grande>
                Testar {DIAS_TESTE} dias grátis
              </LinkCadastro>
              <LinkBotao href="#planos" variante="contorno" grande>
                Ver preços
              </LinkBotao>
            </div>
            <p className="text-sm text-tinta-suave">Sem cartão e sem fidelidade.</p>
          </div>
          <div className="flex flex-col gap-3">
            <ConversaWhatsapp
              nome={p.conversa.nome}
              iniciais={p.conversa.iniciais}
              mensagens={p.conversa.mensagens}
              descricao={p.conversa.descricao}
            />
            {p.conversa.nota && (
              <p className="mx-auto max-w-sm text-center text-sm text-tinta-suave">
                {p.conversa.nota}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* O momento da página: o trabalho na ordem em que acontece, com a hora na margem. */}
      <section aria-labelledby="titulo-dia" className="border-b border-borda bg-superficie">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 md:py-24">
          <h2 id="titulo-dia" className={TITULO}>
            {p.dia.titulo}
          </h2>
          <ol className="flex flex-col">
            {p.dia.momentos.map((m) => (
              <li
                key={m.titulo}
                className="grid gap-x-10 border-l-2 border-modulo pb-10 pl-5 last:pb-0 sm:grid-cols-[9rem_1fr] sm:pl-8"
              >
                <p className="font-denso text-3xl leading-none font-bold text-modulo-texto tabular-nums sm:text-4xl">
                  {m.hora}
                </p>
                <div className="mt-2 flex max-w-xl flex-col gap-1 sm:mt-0">
                  <h3 className="text-xl font-semibold">{m.titulo}</h3>
                  <p className="text-tinta-suave">{m.texto}</p>
                  <Desde recurso={m.recurso} plano={m.plano} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        aria-labelledby="titulo-funcoes"
        className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 md:py-24"
      >
        <h2 id="titulo-funcoes" className={TITULO}>
          {p.funcoes.titulo}
        </h2>
        <ul className="grid gap-x-12 gap-y-8 md:grid-cols-2">
          {p.funcoes.itens.map((i) => (
            <li key={i.titulo} className="flex flex-col gap-1">
              <h3 className="text-xl font-semibold">{i.titulo}</h3>
              <p className="max-w-xl text-tinta-suave">{i.texto}</p>
              <Desde recurso={i.recurso} plano={i.plano} />
            </li>
          ))}
        </ul>
      </section>

      <section
        id="planos"
        data-medir-vista="planos"
        aria-labelledby="titulo-planos"
        className="scroll-mt-20 border-y border-borda bg-superficie/40"
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 md:py-24">
          <h2 id="titulo-planos" className={TITULO}>
            Quanto custa
          </h2>
          <PlanosDoRamo licenca={p.licenca} segmento={p.segmento} />
        </div>
      </section>

      <section
        aria-labelledby="duvidas"
        className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-16 sm:px-6 md:py-24"
      >
        <h2 id="duvidas" className={TITULO}>
          Dúvidas
        </h2>
        <Perguntas itens={p.perguntas} />
        <LinkCadastro extra={cadastro} grande className="self-start">
          Criar conta grátis
        </LinkCadastro>
      </section>

      <nav
        aria-label="Outros ramos"
        className="mx-auto max-w-6xl border-t border-borda px-4 py-10 sm:px-6"
      >
        <h2 className="mb-3 text-sm font-semibold text-tinta-suave">Seu negócio é outro?</h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {outras.map((o) => (
            <li key={o.caminho}>
              <Link
                href={o.caminho}
                className="inline-flex min-h-11 items-center text-tinta underline underline-offset-4"
              >
                {o.nome}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
