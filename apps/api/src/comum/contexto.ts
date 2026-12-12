// Contexto da requisição (AsyncLocalStorage): id da requisição, usuário autenticado
// e registros de auditoria. Definido pelo ContextoMiddleware e pela guarda de autenticação.
import type { PapelAtribuido } from '@pente-fino/shared';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface UsuarioAutenticado {
  id: string;
  contaId: string;
  papeis: PapelAtribuido[];
  /** Admin F5: sessão de suporte (equipe do Pente Fino, com consentimento do dono), só leitura. */
  suporte?: { adminId: string; nome: string; ate: string };
}

export interface DadosContexto {
  requestId: string;
  ip?: string;
  userAgent?: string;
  usuario?: UsuarioAutenticado;
  /** Quantos registros de auditoria esta requisição gravou (conferido pelo interceptor). */
  auditorias: number;
  /** Mudança feita pelo assistente do painel, com a confirmação da pessoa (ADR 0027). */
  origem?: 'assistente';
}

const armazenamento = new AsyncLocalStorage<DadosContexto>();

export const Contexto = {
  executar<T>(dados: DadosContexto, fn: () => T): T {
    return armazenamento.run(dados, fn);
  },
  atual(): DadosContexto | undefined {
    return armazenamento.getStore();
  },
  /** Usuário autenticado; lança se a rota não passou pela guarda de autenticação. */
  usuario(): UsuarioAutenticado {
    const usuario = armazenamento.getStore()?.usuario;
    if (!usuario) throw new Error('Contexto sem usuário autenticado (rota pública?)');
    return usuario;
  },
};
