'use client';

// O que o visitante faz na página de vendas (pedido do dono em 13/11). Medição nossa, sem cookie:
// - um id anônimo por visita (sessionStorage, some ao fechar a aba);
// - "primeira vez neste navegador" só com o aceite de cookies;
// - a entrada em cada página, as marcas de rolagem (25, 50, 75 e 100%), o tempo com a página à
//   vista (10, 30 e 60 s) e os cliques do funil;
// - de onde veio (campanha ou site de origem).
// Com o "não rastrear" (DNT ou GPC) ligado, nada sai do navegador. Os eventos vão para
// /api/visitas logo depois de acontecerem (a entrada, na hora) e, ao sair da página, pelo
// sendBeacon: o navegador do Instagram fecha sem esperar, e o lote de 5 s se perdia (07/12/2026).
import {
  alvoDoClique,
  CHEGADA_DIRETA,
  CHEGADA_SEM_BOTAO,
  MARCAS_ROLAGEM,
  MARCAS_TEMPO,
  origemCurta,
  type EtapaCadastro,
  type EventoVisita,
  type LoteVisita,
} from '@pente-fino/shared';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const SESSAO_ID = 'pf-visita';
const SESSAO_ORIGEM = 'pf-visita-origem';
const SESSAO_NOVA = 'pf-visita-nova';
const SESSAO_CHEGADA = 'pf-visita-chegada';
const JA_VEIO = 'pf-ja-veio';

declare global {
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

function naoRastrear(): boolean {
  return navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;
}

function lerSessao(chave: string): string | null {
  try {
    return sessionStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravarSessao(chave: string, valor: string) {
  try {
    sessionStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento: vale só enquanto a página estiver aberta.
  }
}

/** A visita: id anônimo, se é nova (só com aceite de cookies) e de onde veio. */
function dadosDaVisita(): Omit<LoteVisita, 'eventos'> {
  let visitaId = lerSessao(SESSAO_ID);
  if (!visitaId) {
    visitaId = crypto.randomUUID();
    gravarSessao(SESSAO_ID, visitaId);
    gravarSessao(SESSAO_ORIGEM, origemCurta(location.href, document.referrer) ?? '');
  }
  let novo: boolean | null = null;
  try {
    if (localStorage.getItem('pf-cookies') === 'aceito') {
      // Decide uma vez por visita: é nova se este navegador nunca veio antes.
      const marcada = lerSessao(SESSAO_NOVA);
      novo = marcada !== null ? marcada === '1' : localStorage.getItem(JA_VEIO) === null;
      localStorage.setItem(JA_VEIO, '1');
      gravarSessao(SESSAO_NOVA, novo ? '1' : '0');
    }
  } catch {
    novo = null;
  }
  return { visitaId, novo, origem: lerSessao(SESSAO_ORIGEM) || null };
}

/** O caminho como o servidor aceita (letras, números, -, _ e /), sem o resto do endereço. */
const caminho = (p: string) => (p.replace(/[^\w\-/]/g, '-') || '/').slice(0, 120);

/** Onde fica o botão: a marca `data-posicao`, o topo, o rodapé ou a seção da página. */
export function lugarDoBotao(el: Element): string {
  const marcado = el.closest<HTMLElement>('[data-posicao]')?.dataset.posicao;
  if (marcado) return marcado;
  if (el.closest('header')) return 'topo';
  if (el.closest('footer')) return 'rodape';
  const secao = el.closest('section');
  return secao?.getAttribute('aria-labelledby') || secao?.id || 'pagina';
}

/** De onde a pessoa veio para o cadastro: o botão clicado, o site (sem o botão) ou direto. */
function chegadaAoCadastro(): string {
  const botao = lerSessao(SESSAO_CHEGADA);
  if (botao) return botao;
  try {
    if (document.referrer && new URL(document.referrer).origin === location.origin)
      return CHEGADA_SEM_BOTAO;
  } catch {
    // Endereço estranho: conta como direto.
  }
  return CHEGADA_DIRETA;
}

/** Manda o lote: sendBeacon quando a página está saindo (sobrevive ao fechar); fetch no resto. */
function mandar(lote: LoteVisita, saindo: boolean) {
  const corpo = JSON.stringify(lote);
  if (saindo && typeof navigator.sendBeacon === 'function') {
    try {
      if (navigator.sendBeacon('/api/visitas', new Blob([corpo], { type: 'application/json' })))
        return;
    } catch {
      // Sem beacon: vai pelo fetch abaixo.
    }
  }
  void fetch('/api/visitas', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: corpo,
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * Etapa do cadastro (abriu, começou, tentou, concluiu), com o id da visita da página de vendas.
 * Sai na hora (a etapa "concluiu" vem antes de trocar de página). Uma vez por etapa e aba.
 */
export function medirCadastro(etapa: EtapaCadastro) {
  try {
    if (naoRastrear()) return;
    const chave = `pf-cadastro-${etapa}`;
    if (lerSessao(chave)) return;
    gravarSessao(chave, '1');
    mandar(
      {
        ...dadosDaVisita(),
        eventos: [
          {
            tipo: 'cadastro',
            pagina: '/cadastro',
            valor: etapa,
            ...(etapa === 'abriu' ? { de: chegadaAoCadastro() } : {}),
          },
        ],
      },
      false,
    );
  } catch {
    // Medição nunca atrapalha o cadastro.
  }
}

export function MedicaoVisita() {
  const pathname = usePathname();
  const fila = useRef<EventoVisita[]>([]);
  const agendar = useRef<() => void>(() => undefined);
  const enviarJa = useRef<() => void>(() => undefined);

  // Envio logo depois de cada evento (junta o que acontece em 800 ms) e quando a página some.
  useEffect(() => {
    if (naoRastrear()) return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const enviar = (saindo = false) => {
      clearTimeout(espera);
      espera = undefined;
      while (fila.current.length > 0)
        mandar({ ...dadosDaVisita(), eventos: fila.current.splice(0, 30) }, saindo);
    };
    agendar.current = () => {
      if (espera === undefined) espera = setTimeout(() => enviar(), 800);
    };
    enviarJa.current = () => enviar();
    const aoSumir = () => {
      if (document.visibilityState === 'hidden') enviar(true);
    };
    const aoSair = () => enviar(true);
    document.addEventListener('visibilitychange', aoSumir);
    window.addEventListener('pagehide', aoSair);

    // Cliques do funil, num ouvinte só: nenhum botão novo fica de fora.
    const aoClicar = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('a[href], button, [data-medir]');
      if (!el) return;
      const alvo = alvoDoClique(el.getAttribute('href'), (el as HTMLElement).dataset.medir);
      if (!alvo) return;
      if (alvo === 'cadastro')
        gravarSessao(
          SESSAO_CHEGADA,
          `${lugarDoBotao(el).replace(/[^\w-]/g, '-')} ${caminho(location.pathname)}`.slice(0, 120),
        );
      fila.current.push({ tipo: 'clique', pagina: caminho(location.pathname), valor: alvo });
      agendar.current();
    };
    // O vídeo também conta quando começa a tocar pelo próprio player.
    const aoTocar = (e: Event) => {
      if (!(e.target instanceof HTMLVideoElement)) return;
      const ja = fila.current.some((x) => x.tipo === 'clique' && x.valor === 'video');
      if (ja) return;
      fila.current.push({ tipo: 'clique', pagina: caminho(location.pathname), valor: 'video' });
      agendar.current();
    };
    document.addEventListener('click', aoClicar, true);
    document.addEventListener('play', aoTocar, true);
    return () => {
      enviar();
      agendar.current = () => undefined;
      enviarJa.current = () => undefined;
      document.removeEventListener('visibilitychange', aoSumir);
      window.removeEventListener('pagehide', aoSair);
      document.removeEventListener('click', aoClicar, true);
      document.removeEventListener('play', aoTocar, true);
    };
  }, []);

  // A entrada e a rolagem de cada página.
  useEffect(() => {
    if (naoRastrear()) return;
    const pagina = caminho(pathname || '/');
    // A entrada sai na hora: quem fecha em 1 s também conta.
    fila.current.push({ tipo: 'entrada', pagina });
    enviarJa.current();
    const vistas = new Set<number>();
    const aoRolar = () => {
      const altura = document.documentElement.scrollHeight;
      if (altura <= 0) return;
      const pct = ((window.scrollY + window.innerHeight) / altura) * 100;
      for (const m of MARCAS_ROLAGEM)
        if (pct >= m - 1 && !vistas.has(m)) {
          vistas.add(m);
          fila.current.push({ tipo: 'rolagem', pagina, valor: m });
          agendar.current();
        }
    };
    let pendente = false;
    const aoRolarComCalma = () => {
      if (pendente) return;
      pendente = true;
      requestAnimationFrame(() => {
        pendente = false;
        aoRolar();
      });
    };
    // Página curta já mostra tudo sem rolar.
    const inicio = setTimeout(aoRolar, 1000);
    window.addEventListener('scroll', aoRolarComCalma, { passive: true });
    // Tempo com a página à vista (aba em segundo plano não conta).
    let visivel = 0;
    const marcasTempo = new Set<number>();
    const relogio = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      visivel += 1;
      for (const m of MARCAS_TEMPO)
        if (visivel >= m && !marcasTempo.has(m)) {
          marcasTempo.add(m);
          fila.current.push({ tipo: 'tempo', pagina, valor: m });
          agendar.current();
        }
    }, 1000);
    // Os preços na tela de verdade: um terço da altura da janela dentro do bloco, sem clique.
    const precos = document.querySelectorAll('[data-medir-vista="planos"]');
    const olho = new IntersectionObserver(
      (vistos) => {
        if (!vistos.some((x) => x.isIntersecting)) return;
        olho.disconnect();
        fila.current.push({ tipo: 'vista', pagina, valor: 'planos' });
        agendar.current();
      },
      { rootMargin: '0px 0px -33% 0px' },
    );
    precos.forEach((p) => olho.observe(p));
    return () => {
      olho.disconnect();
      clearTimeout(inicio);
      clearInterval(relogio);
      window.removeEventListener('scroll', aoRolarComCalma);
    };
  }, [pathname]);

  return null;
}
