'use client';

import Script from 'next/script';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { capturarOrigem, promoverOrigem } from '@/lib/origem';

/** Contêiner do Google Tag Manager (Google Ads). Público: aparece no HTML de qualquer forma. */
export const ID_GTM = process.env.NEXT_PUBLIC_GTM_ID ?? 'GTM-WKWRDX4R';
const CHAVE = 'pf-cookies';
type Escolha = 'aceito' | 'recusado';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const lerEscolha = (): Escolha | null => {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === 'aceito' || v === 'recusado' ? v : null;
  } catch {
    return null;
  }
};

/** Liga ou desliga os cookies de anúncio e de medição (Consent Mode v2). */
function aplicar(escolha: Escolha) {
  const valor = escolha === 'aceito' ? 'granted' : 'denied';
  window.gtag?.('consent', 'update', {
    ad_storage: valor,
    ad_user_data: valor,
    ad_personalization: valor,
    analytics_storage: valor,
  });
}

/** Evento para o Google Ads (conversão), ex.: 'cadastro_concluido'. Sem a tag, não faz nada. */
export function eventoGoogle(evento: string, dados: Record<string, unknown> = {}) {
  window.dataLayer?.push({ event: evento, ...dados });
}

/**
 * Tag do Google só no site público, depois que a página fica interativa (site D2). Só o GTM: o
 * contêiner já traz a tag do Google Ads (AW-18558704295); carregar o gtag/js dela aqui também
 * duplicava a tag. O gtag() continua definido para o Consent Mode. Começa com o consentimento negado (LGPD): sem aceite, o Google
 * não grava cookie de anúncio; a escolha anterior do visitante vale desde o primeiro carregamento.
 */
export function TagGoogle() {
  // Site T2: de onde veio o visitante (anúncio, campanha), para o cadastro levar junto.
  useEffect(() => capturarOrigem(), []);
  // Site T3: clique em qualquer chamada para o cadastro, com a posição na página (topo, rodapé
  // ou a seção). Um ouvinte só, para nenhum botão novo ficar de fora da medição.
  useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') ?? '';
      if (!href.startsWith('/cadastro')) return;
      const secao = a.closest('section');
      const posicao = a.closest('header')
        ? 'topo'
        : a.closest('footer')
          ? 'rodape'
          : ((a as HTMLElement).dataset.posicao ??
            secao?.getAttribute('aria-labelledby') ??
            secao?.id ??
            'pagina');
      eventoGoogle('click_cta', { posicao, destino: href.split('?')[0] });
    };
    document.addEventListener('click', aoClicar, true);
    return () => document.removeEventListener('click', aoClicar, true);
  }, []);
  if (!ID_GTM) return null;
  return (
    <Script id="tag-google" strategy="afterInteractive">
      {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
var e=null;try{e=localStorage.getItem('${CHAVE}')}catch(_){}var v=e==='aceito'?'granted':'denied';
gtag('consent','default',{ad_storage:v,ad_user_data:v,ad_personalization:v,analytics_storage:v,wait_for_update:500});
gtag('js',new Date());dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});
function carregar(u){var s=document.createElement('script');s.async=true;s.src=u;document.head.appendChild(s);}
carregar('https://www.googletagmanager.com/gtm.js?id=${ID_GTM}');`}
    </Script>
  );
}

const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};

/** Aviso de cookies: aparece até o visitante escolher; a escolha fica neste navegador. */
export function AvisoCookies() {
  const escolha = useSyncExternalStore(assinar, lerEscolha, () => 'aceito' as Escolha);
  // Conversão (07/12/2026): o aviso não cobre a primeira tela na chegada; aparece depois da
  // primeira rolagem ou de 4 s. Nada é medido pelo Google antes da escolha.
  const [aVista, setAVista] = useState(false);
  useEffect(() => {
    if (escolha || !ID_GTM) return;
    const mostrar = () => setAVista(true);
    const t = setTimeout(mostrar, 4000);
    window.addEventListener('scroll', mostrar, { once: true, passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('scroll', mostrar);
    };
  }, [escolha]);
  if (escolha || !ID_GTM || !aVista) return null;
  const escolher = (e: Escolha) => {
    try {
      localStorage.setItem(CHAVE, e);
    } catch {
      // Sem armazenamento (aba anônima): vale só nesta visita.
    }
    aplicar(e);
    if (e === 'aceito') promoverOrigem();
    ouvintes.forEach((f) => f());
  };
  return (
    <>
      {/* Espaço no fim da página: o aviso não cobre o último botão (ex.: "Criar conta"). */}
      <div aria-hidden className="h-20 sm:h-24" />
      {/* No celular, uma barra baixa à esquerda do botão do chat. */}
      <div
        role="region"
        aria-label="Cookies"
        className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-20 z-40 flex items-center gap-2 rounded-xl border border-borda-forte bg-superficie-2 p-2 pl-3 shadow-2xl sm:inset-x-3 sm:mx-auto sm:max-w-3xl sm:justify-between sm:gap-3 sm:p-4"
      >
        <p className="text-xs text-tinta-suave sm:text-sm">
          <span className="sm:hidden">Cookies para medir os anúncios. </span>
          <span className="hidden sm:inline">
            Usamos cookies para medir de onde vêm as visitas e melhorar nossos anúncios. Você
            escolhe.{' '}
          </span>
          <a href="/privacidade" className="underline underline-offset-4 hover:text-tinta">
            Privacidade
          </a>
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => escolher('recusado')}
            className="min-h-11 rounded-md border border-borda px-3 text-sm font-semibold hover:bg-superficie-3 focus-visible:outline-2 focus-visible:outline-foco sm:px-4 sm:text-base"
          >
            Recusar
          </button>
          <button
            type="button"
            onClick={() => escolher('aceito')}
            className="min-h-11 rounded-md bg-acao px-3 text-sm font-semibold text-sobre-acao hover:brightness-95 focus-visible:outline-2 focus-visible:outline-foco sm:px-4 sm:text-base"
          >
            Aceitar
          </button>
        </div>
      </div>
    </>
  );
}
