import { cacheLife } from 'next/cache';
import Link from 'next/link';
import { PAGINAS_BUSCA } from '@/conteudo/paginas-busca';
import { PAGINAS_RAMO } from '@/conteudo/paginas-ramo';
import { CALCULADORAS } from './pagina-calculadora';
import { EMPRESA } from '@/lib/contato';
import { LinkCadastroTexto } from './oferta-lancamento';
import { LinkWhatsappRodape } from './whatsapp-site';
import { EMAIL_CONTATO } from '@/lib/site';
import { Marca } from '../marca';

const LINKS = [
  { href: '/planos', rotulo: 'Planos e preços' },
  { href: '/indique', rotulo: 'Indique e ganhe' },
  { href: '/parceiros', rotulo: 'Parceiros' },
  { href: '/recursos', rotulo: 'Recursos' },
  { href: '/melhor-sistema-para-barbearia', rotulo: 'Comparativo com outros sistemas' },
  { href: '/blog', rotulo: 'Blog' },
  { href: '/cadastro', rotulo: 'Criar conta' },
  { href: '/entrar', rotulo: 'Entrar' },
  { href: '/termos', rotulo: 'Termos de uso' },
  { href: '/privacidade', rotulo: 'Política de privacidade' },
] as const;

export function RodapeSite() {
  return (
    <footer className="border-t border-borda bg-superficie">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1fr_auto_auto]">
        <div className="flex flex-col gap-3">
          <Marca compacta />
          <p className="max-w-sm text-sm text-tinta-suave">
            Atendimento e gestão para quem quer saber quanto sobra, não só quanto entrou.
          </p>
          <a
            href={`mailto:${EMAIL_CONTATO}`}
            className="text-sm text-tinta underline underline-offset-4"
          >
            {EMAIL_CONTATO}
          </a>
          <Contato />
        </div>
        {/* Site N1: as páginas por termo de busca, para o Google e para quem procura. */}
        <nav aria-label="Recursos">
          <ul className="flex flex-col gap-y-1 text-sm">
            {[...PAGINAS_RAMO, ...PAGINAS_BUSCA].map((p) => (
              <li key={p.caminho}>
                <Link
                  href={p.caminho}
                  className="inline-flex min-h-9 items-center text-tinta-suave hover:text-tinta"
                >
                  {p.nome}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/melhor-sistema-para-barbearia"
                className="inline-flex min-h-9 items-center text-tinta-suave hover:text-tinta"
              >
                Como escolher o sistema
              </Link>
            </li>
            {CALCULADORAS.map((c) => (
              <li key={c.caminho}>
                <Link
                  href={c.caminho}
                  className="inline-flex min-h-9 items-center text-tinta-suave hover:text-tinta"
                >
                  Calculadora: {c.nome}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Rodapé">
          <ul className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                {l.href === '/cadastro' ? (
                  <LinkCadastroTexto className="inline-flex min-h-9 items-center text-tinta-suave hover:text-tinta">
                    {l.rotulo}
                  </LinkCadastroTexto>
                ) : (
                  <Link
                    href={l.href}
                    className="inline-flex min-h-9 items-center text-tinta-suave hover:text-tinta"
                  >
                    {l.rotulo}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-tinta-fraca sm:px-6">
        © <Ano /> Pente Fino{EMPRESA.razaoSocial ? ` · ${EMPRESA.razaoSocial}` : ''}
        {EMPRESA.cnpj ? ` · CNPJ ${EMPRESA.cnpj}` : ''}
        {EMPRESA.cidade ? ` · ${EMPRESA.cidade}` : ''}. Preços em reais, por conta.
      </p>
    </footer>
  );
}

/** Ano do copyright: calculado uma vez por dia, não a cada visita. */
async function Ano() {
  'use cache';
  cacheLife('days');
  return new Date().getFullYear();
}

/** WhatsApp (da administração) e redes (briefing do site, C3, em lib/contato.ts). */
function Contato() {
  const redes = [
    { rotulo: 'Instagram', href: EMPRESA.instagram },
    { rotulo: 'YouTube', href: EMPRESA.youtube },
  ].filter((r) => r.href);
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <LinkWhatsappRodape />
      {redes.map((r) => (
        <li key={r.rotulo}>
          <a
            href={r.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center text-tinta-suave hover:text-tinta"
          >
            {r.rotulo}
          </a>
        </li>
      ))}
    </ul>
  );
}
