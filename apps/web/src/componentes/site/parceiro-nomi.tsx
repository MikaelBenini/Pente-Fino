import { Check } from 'lucide-react';

/**
 * Parceiros (pedido do dono em 27/12/2026): o site do Pente Fino volta a falar com barbearia e
 * beleza, e quem só quer atendimento no WhatsApp vai para o Nomi, o produto parceiro feito para
 * isso. As cores são as da marca do Nomi (marinho, azul digital e azul-gelo), só dentro do cartão,
 * para ficar claro que é outra marca.
 */
export const URL_NOMI = 'https://eusounomi.com';

/** O link leva a origem, para o Nomi saber que a visita veio daqui. */
export const linkNomi = (onde: string) =>
  `${URL_NOMI}/?utm_source=pentefino&utm_medium=site&utm_campaign=parceiros&utm_content=${onde}`;

const O_QUE_FAZ = [
  'O menu responde na hora, de dia e de noite',
  'Mostra produtos e preços, recebe pedidos e orçamentos',
  'IA opcional para o que foge do menu',
  'A sua equipe assume a conversa quando precisa',
] as const;

export function ParceiroNomi({
  onde,
  titulo = 'Só precisa de atendimento no WhatsApp?',
  nivel = 2,
}: {
  /** Onde o cartão aparece (vai no link, para medir). */
  onde: string;
  titulo?: string;
  nivel?: 2 | 3;
}) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  const id = `parceiro-nomi-${onde}`;
  return (
    <section
      aria-labelledby={id}
      className="relative grid overflow-hidden rounded-2xl bg-[#0c2035] text-white md:grid-cols-[1fr_auto]"
    >
      <div className="flex flex-col items-start gap-5 p-6 sm:p-10">
        <p className="flex items-center gap-2 text-sm text-[#b8eafe]">
          <MarcaNomi />
          Parceiro do Pente Fino
        </p>
        <Titulo id={id} className="max-w-xl text-3xl leading-tight font-bold sm:text-4xl">
          {titulo}
        </Titulo>
        <p className="max-w-xl text-lg text-[#e9f7fc]">
          O Nomi atende no WhatsApp de loja, restaurante, clínica, oficina ou serviço. É do mesmo
          time do Pente Fino.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2 sm:gap-x-8">
          {O_QUE_FAZ.map((i) => (
            <li key={i} className="flex gap-2 text-[#e9f7fc]">
              <Check aria-hidden className="mt-1 size-4 shrink-0 text-[#38bee8]" />
              {i}
            </li>
          ))}
        </ul>
        <a
          href={linkNomi(onde)}
          rel="noopener"
          className="inline-flex min-h-12 items-center rounded-lg bg-[#38bee8] px-6 text-lg font-semibold text-[#0c2035] hover:bg-[#b8eafe] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Conhecer o Nomi
        </a>
      </div>
      {/* O fundo claro é o Névoa da marca, o mesmo da foto do Nomi. */}
      <div className="hidden items-end justify-center bg-[#e9f7fc] px-10 pt-8 md:flex">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem pequena, sem o otimizador */}
        <img
          src="/parceiros/nomi.webp"
          alt="O Nomi, robô branco-perolado com fone de ouvido, acenando"
          width={460}
          height={830}
          loading="lazy"
          decoding="async"
          className="h-80 w-auto object-contain"
        />
      </div>
    </section>
  );
}

/** O ícone do Nomi (o mesmo do eusounomi.com), em tamanho de texto. */
function MarcaNomi() {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="size-6 rounded-md">
      <rect width="32" height="32" rx="9" fill="#38bee8" fillOpacity="0.15" />
      <g transform="translate(-4 -4) scale(1.25)">
        <g fill="#38bee8">
          <circle cx="11.5" cy="13.75" r="2.25" />
          <circle cx="20.5" cy="13.75" r="2.25" />
        </g>
        <path
          d="M12.75 20q3.25 3 6.5 0"
          fill="none"
          stroke="#38bee8"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
