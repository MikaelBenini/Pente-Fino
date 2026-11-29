import { cn } from '@pente-fino/ui';

/** Pente fino: lombada com dentes curtos e regulares. */
export function IconeMarca({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden
      className={cn('text-modulo', className)}
      fill="currentColor"
    >
      <rect x="3" y="7" width="26" height="6" rx="1.5" />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={4 + i * 2.85} y="13" width="1.6" height={i % 2 === 0 ? 12 : 9} rx="0.6" />
      ))}
    </svg>
  );
}

export function Marca({
  className,
  compacta = false,
  nomeSoNoComputador = false,
}: {
  className?: string;
  compacta?: boolean;
  /** No celular estreito, só o ícone (o nome continua para o leitor de tela). */
  nomeSoNoComputador?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <IconeMarca className={compacta ? 'size-7' : 'size-8'} />
      <span
        className={cn(
          'font-denso text-xl font-bold uppercase leading-none tracking-wide whitespace-nowrap text-tinta',
          nomeSoNoComputador && 'max-sm:sr-only',
        )}
      >
        Pente Fino
      </span>
    </span>
  );
}

/**
 * O negócio no topo do menu (pedido do dono em 29/11/2026: "tira a logo do Pente Fino, põe a do
 * cliente"): a inicial na cor do tipo de negócio e o nome. Logo enviada pelo dono entra aqui
 * quando existir (`logoUrl`).
 */
export function MarcaDoNegocio({
  nome,
  logoUrl,
  compacta = false,
  className,
}: {
  nome: string;
  logoUrl?: string | null;
  compacta?: boolean;
  className?: string;
}) {
  const iniciais =
    nome
      .trim()
      .split(/\s+/)
      .filter((p) => p.length > 2 || /^[A-ZÀ-Ú]/.test(p))
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || nome.trim().slice(0, 1).toUpperCase();
  return (
    <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- logo do próprio negócio
        <img
          src={logoUrl}
          alt=""
          className={cn('marca-negocio shrink-0 object-cover', compacta ? 'size-8' : 'size-9')}
        />
      ) : (
        <span
          aria-hidden
          className={cn(
            'marca-negocio grid shrink-0 place-items-center bg-modulo font-denso font-bold text-sobre-modulo',
            compacta ? 'size-8 text-sm' : 'size-9 text-base',
          )}
        >
          {iniciais}
        </span>
      )}
      <span
        className={cn(
          'min-w-0 font-semibold leading-tight text-tinta',
          compacta ? 'truncate text-[1.05rem]' : 'line-clamp-2 text-[0.95rem] break-words',
        )}
      >
        {nome}
      </span>
    </span>
  );
}
