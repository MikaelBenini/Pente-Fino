import 'server-only';
import {
  dataLocal,
  lerTabelasPreco,
  type TabelaPrecosPlanos,
  tabelaVigente,
} from '@pente-fino/shared';
import { cacheLife, cacheTag } from 'next/cache';
import { urlDaApi } from './sessao';

/**
 * Preços que valem hoje, do mesmo lugar que Administração → Planos e preços. Cache de um minuto,
 * renovado na hora quando a administração grava (`renovarPrecosDoSite`). Sem a API (na montagem da
 * imagem, por exemplo), a tabela que vem com o sistema para o dia de hoje.
 */
export async function tabelaDoSite(): Promise<TabelaPrecosPlanos> {
  'use cache';
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  cacheTag('precos-do-site');
  const deFabrica = tabelaVigente(lerTabelasPreco([]), dataLocal(new Date()));
  try {
    const r = await fetch(`${urlDaApi()}/publico/precos`);
    // Resposta de uma versão anterior da API: completa com o que falta.
    return r.ok ? { ...deFabrica, ...((await r.json()) as TabelaPrecosPlanos) } : deFabrica;
  } catch {
    return deFabrica;
  }
}
