import type { Metadata } from 'next';
import Link from 'next/link';
import { ParceiroNomi } from '@/componentes/site/parceiro-nomi';
import { TrilhaGoogle } from '@/componentes/site/trilha-google';

export const metadata: Metadata = {
  title: 'Parceiros',
  description:
    'Produtos que trabalham junto com o Pente Fino. Nomi: atendimento no WhatsApp para qualquer negócio, com menu, IA opcional e a equipe assumindo quando precisa.',
  alternates: { canonical: '/parceiros' },
};

/** Parceiros (pedido do dono em 27/12/2026): começa com o Nomi; os próximos entram aqui. */
export default function Pagina() {
  return (
    <>
      <TrilhaGoogle pagina="Parceiros" caminho="/parceiros" />
      <section className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 md:py-24">
        <div className="flex max-w-3xl flex-col gap-4">
          <h1 className="font-denso text-5xl leading-[0.95] font-bold uppercase sm:text-6xl">
            Parceiros
          </h1>
          <p className="text-lg text-tinta-suave">
            O Pente Fino cuida da barbearia, do salão, da estética e do estúdio: agenda, comanda,
            caixa e o lucro. Para o que vai além disso, indicamos quem faz bem feito.
          </p>
        </div>
        <ParceiroNomi
          onde="parceiros"
          titulo="Nomi: atendimento no WhatsApp para qualquer negócio"
        />
        <p className="max-w-3xl text-tinta-suave">
          Tem barbearia, salão, estética ou estúdio de tatuagem? O bot que marca pela conversa já
          vem no Pente Fino, do plano Pro em diante.{' '}
          <Link href="/planos" className="font-semibold text-tinta underline underline-offset-4">
            Ver os planos
          </Link>
        </p>
      </section>
    </>
  );
}
