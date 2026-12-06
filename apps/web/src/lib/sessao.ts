'use client';

import {
  papeisNaUnidade,
  type Papel,
  type UnidadeResumo,
  type UsuarioSessao,
} from '@pente-fino/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { api } from './api';

export function useUsuario() {
  return useQuery({
    queryKey: ['auth', 'eu'],
    queryFn: () => api<UsuarioSessao>('auth/eu'),
    staleTime: 5 * 60_000,
  });
}

export function useUnidades(habilitado = true) {
  return useQuery({
    queryKey: ['unidades'],
    queryFn: () => api<UnidadeResumo[]>('unidades'),
    staleTime: 5 * 60_000,
    enabled: habilitado,
  });
}

// ─── Unidade ativa (por aparelho) ─────────────────────────────────────────

/** "todas" = visão da rede (só para quem tem papel na conta inteira). */
export type UnidadeAtiva = string | 'todas';

const CHAVE = 'pf-unidade';
const ouvintes = new Set<() => void>();

export function lerUnidade(): string | null {
  try {
    return localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

export function escolherUnidade(valor: UnidadeAtiva) {
  try {
    localStorage.setItem(CHAVE, valor);
  } catch {
    // Sem armazenamento (aba anônima restrita): vale até recarregar.
  }
  ouvintes.forEach((o) => o());
}

export function useUnidadeGuardada(): string | null {
  return useSyncExternalStore(
    useCallback((o: () => void) => {
      ouvintes.add(o);
      window.addEventListener('storage', o);
      return () => {
        ouvintes.delete(o);
        window.removeEventListener('storage', o);
      };
    }, []),
    lerUnidade,
    () => null,
  );
}

/**
 * Decide a unidade ativa a partir do que está guardado e do que o usuário alcança.
 * null = precisa escolher (tela /unidade).
 */
export function resolverUnidade(
  usuario: UsuarioSessao,
  unidades: UnidadeResumo[],
  guardada: string | null,
): UnidadeAtiva | null {
  const naConta = usuario.papeis.some((p) => p.unidadeId === null);
  if (guardada === 'todas' && naConta) return 'todas';
  if (guardada && unidades.some((u) => u.id === guardada)) return guardada;
  if (naConta) return 'todas';
  if (unidades.length === 1) return unidades[0]!.id;
  return null;
}

/** Papéis que valem na unidade ativa (menu e permissões da tela). */
export function papeisAtivos(usuario: UsuarioSessao, unidade: UnidadeAtiva): Papel[] {
  if (unidade === 'todas')
    return [...new Set(usuario.papeis.filter((p) => p.unidadeId === null).map((p) => p.papel))];
  return papeisNaUnidade(usuario.papeis, unidade);
}

// ─── Negócio usado por último (duas contas, um login; ADR 0015) ──────────────

const CHAVE_NEGOCIO = 'pf-conta';

/** O negócio usado por último neste aparelho: o login entra direto nele. */
export function lerNegocio(): string | undefined {
  try {
    return localStorage.getItem(CHAVE_NEGOCIO) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Guarda o negócio atual; trocar de negócio esquece a unidade escolhida no outro. */
export function guardarNegocio(contaId: string, trocou = false) {
  try {
    localStorage.setItem(CHAVE_NEGOCIO, contaId);
    if (trocou) localStorage.removeItem(CHAVE);
  } catch {
    // Sem armazenamento (aba anônima restrita): vale a escolha do servidor.
  }
}

/**
 * Outra aba trocou de negócio (reteste de 06/12/2026: "Cliente não encontrado" ao abrir um
 * cadastro da lista): a sessão do navegador já é do outro negócio, então esta aba recarrega para
 * não mostrar dados de um negócio e consultar o outro. Devolve a função que para de escutar.
 */
export function aoTrocarNegocioEmOutraAba(contaAtual: string, recarregar: () => void) {
  const ouvir = (e: StorageEvent) => {
    if (e.key === CHAVE_NEGOCIO && e.newValue && e.newValue !== contaAtual) recarregar();
  };
  window.addEventListener('storage', ouvir);
  return () => window.removeEventListener('storage', ouvir);
}

/** Troca de negócio (mesmo login) e recarrega o painel já nele. */
export async function trocarDeNegocio(contaId: string, destino = '/inicio') {
  await api('auth/trocar-conta', { corpo: { contaId } });
  guardarNegocio(contaId, true);
  // Recarga completa: nada do negócio anterior fica na memória da página.
  window.location.assign(destino);
}
