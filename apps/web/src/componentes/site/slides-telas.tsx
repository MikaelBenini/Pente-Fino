'use client';

// Telas do sistema em cartões que deslizam (pedido do dono em 30/11/2026: "mostrando o site com
// cards tipo uma apresentação slideshow"). Rolagem nativa com scroll-snap (funciona sem script e
// com o dedo no celular); os botões e os pontos só mandam a faixa rolar. Guia ui-components/carousel.
import { cn } from '@pente-fino/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { srcMenor, TELAS } from './vitrine';

type Tela = (typeof TELAS)[keyof typeof TELAS];

export interface SlideTela {
  tela: Tela;
  titulo: string;
  texto: string;
  alt: string;
  /** Foto de celular (em pé): fica centralizada e mais estreita no cartão. */
  celular?: boolean;
}

export function SlidesTelas({ slides, rotulo }: { slides: readonly SlideTela[]; rotulo: string }) {
  const faixa = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(0);
  const [anunciado, setAnunciado] = useState('');
  const alvo = useRef<number | null>(null);
  const total = slides.length;

  // O cartão mais perto do centro da faixa (só o eixo horizontal).
  const maisPerto = () => {
    const el = faixa.current;
    if (!el) return 0;
    const centro = el.scrollLeft + el.clientWidth / 2;
    let melhor = 0;
    let menor = Infinity;
    Array.from(el.children).forEach((c, i) => {
      const f = c as HTMLElement;
      const d = Math.abs(f.offsetLeft + f.offsetWidth / 2 - centro);
      if (d < menor) {
        menor = d;
        melhor = i;
      }
    });
    return melhor;
  };

  useEffect(() => {
    const el = faixa.current;
    if (!el) return;
    let quadro = 0;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let ultimoAssentado = 0;
    const assentou = () => {
      alvo.current = null;
      const i = maisPerto();
      setAtual(i);
      if (i !== ultimoAssentado) {
        ultimoAssentado = i;
        setAnunciado(`Tela ${i + 1} de ${total}: ${slides[i]!.titulo}`);
      }
    };
    const rolando = () => {
      // Com um clique pendente, os pontos já mostram o destino: não recalcula a cada quadro.
      if (alvo.current === null && !quadro)
        quadro = requestAnimationFrame(() => {
          quadro = 0;
          setAtual(maisPerto());
        });
      if (!('onscrollend' in window)) {
        clearTimeout(espera);
        espera = setTimeout(assentou, 120);
      }
    };
    el.addEventListener('scroll', rolando, { passive: true });
    if ('onscrollend' in window) el.addEventListener('scrollend', assentou);
    return () => {
      el.removeEventListener('scroll', rolando);
      el.removeEventListener('scrollend', assentou);
      cancelAnimationFrame(quadro);
      clearTimeout(espera);
    };
  }, [total, slides]);

  const irPara = (i: number) => {
    const el = faixa.current;
    const destino = el?.children[i] as HTMLElement | undefined;
    if (!el || !destino) return;
    alvo.current = i;
    setAtual(i);
    el.scrollBy({
      left: destino.offsetLeft + destino.offsetWidth / 2 - (el.scrollLeft + el.clientWidth / 2),
    });
  };
  const passo = (d: 1 | -1) =>
    irPara(Math.min(total - 1, Math.max(0, (alvo.current ?? atual) + d)));

  const botao =
    'grid size-11 place-items-center rounded-full border border-borda bg-superficie text-tinta [touch-action:manipulation] hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco disabled:opacity-40';

  return (
    <section aria-roledescription="carrossel" aria-label={rotulo} className="flex flex-col gap-5">
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          className={botao}
          onClick={() => passo(-1)}
          disabled={atual === 0}
          aria-label="Tela anterior"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          className={botao}
          onClick={() => passo(1)}
          disabled={atual === total - 1}
          aria-label="Próxima tela"
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </div>

      <div
        ref={faixa}
        tabIndex={0}
        role="group"
        aria-label="Telas"
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [touch-action:pan-x_pan-y] focus-visible:outline-2 focus-visible:outline-foco motion-safe:scroll-smooth sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((s, i) => (
          <figure
            key={s.titulo}
            role="group"
            aria-roledescription="tela"
            aria-label={`${i + 1} de ${total}`}
            className={cn(
              'flex shrink-0 basis-[88%] snap-center flex-col overflow-hidden rounded-2xl border border-borda bg-superficie sm:basis-[70%] lg:basis-[58%]',
              i === atual ? 'border-modulo/60' : '',
            )}
          >
            <div
              className={cn(
                'flex items-end justify-center overflow-hidden bg-superficie-2',
                s.celular ? 'px-6 pt-6' : 'pt-4 pl-4',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- srcset próprio, sem o otimizador */}
              <img
                src={s.tela.src}
                srcSet={`${srcMenor(s.tela)} ${Math.round(s.tela.w / 2)}w, ${s.tela.src} ${s.tela.w}w`}
                sizes="(min-width: 1024px) 640px, 88vw"
                width={s.tela.w}
                height={s.tela.h}
                alt={s.alt}
                loading={i < 2 ? 'eager' : 'lazy'}
                decoding="async"
                className={cn(
                  'h-56 w-full object-cover object-left-top sm:h-80',
                  s.celular ? 'w-auto max-w-[60%] rounded-t-2xl object-top' : 'rounded-tl-lg',
                )}
              />
            </div>
            <figcaption className="flex flex-col gap-1 p-5">
              <span className="text-lg font-semibold">{s.titulo}</span>
              <span className="text-tinta-suave">{s.texto}</span>
            </figcaption>
          </figure>
        ))}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {anunciado}
      </p>

      <nav aria-label="Escolher a tela" className="flex flex-wrap justify-center gap-1">
        {slides.map((s, i) => (
          <button
            key={s.titulo}
            type="button"
            onClick={() => irPara(i)}
            aria-label={`Ir para: ${s.titulo}`}
            aria-current={i === atual ? 'true' : undefined}
            className="grid size-11 place-items-center rounded-full [touch-action:manipulation] focus-visible:outline-2 focus-visible:outline-foco"
          >
            <span
              aria-hidden
              className={cn(
                'block h-2 rounded-full transition-[width] motion-reduce:transition-none',
                i === atual ? 'w-6 bg-modulo' : 'w-2 bg-borda',
              )}
            />
          </button>
        ))}
      </nav>
    </section>
  );
}
