'use client';

import { NOME_TIPO_AVISO, type PreferenciasAvisos, type TipoAviso } from '@pente-fino/shared';
import { Selecao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { Aviso } from './aviso';

type Resposta = PreferenciasAvisos & {
  tipos: TipoAviso[];
  profissional: boolean;
  /** Dono com resultados no plano: escolhe o relatório do mês e o raio-X. */
  relatorios: boolean;
};
const chave = ['avisos', 'preferencias'] as const;

/**
 * Perfil → Avisos: cada tipo de aviso da central pode ir ou não para o celular; dono e gestor
 * escolhem também receber o resumo do dia por e-mail. Salva a cada mudança.
 */
export function PreferenciasDeAvisos() {
  const prefs = useQuery({ queryKey: chave, queryFn: () => api<Resposta>('avisos/preferencias') });
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  // Escolha local: o checkbox muda na hora; o servidor só confirma.
  const [local, setLocal] = useState<PreferenciasAvisos | null>(null);
  if (!prefs.data || (prefs.data.tipos.length === 0 && !prefs.data.profissional)) return null;
  const p = { ...prefs.data, ...(local ?? {}) };

  async function salvar(novo: PreferenciasAvisos) {
    setErro(null);
    setSalvo(false);
    setLocal(novo);
    try {
      await api('avisos/preferencias', { metodo: 'PUT', corpo: novo });
      setSalvo(true);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar.');
      setLocal(null);
      void prefs.refetch();
    }
  }
  const atual: PreferenciasAvisos = {
    celular: p.celular,
    resumoPorEmail: p.resumoPorEmail,
    agendaNoCelular: p.agendaNoCelular,
    semanaWhatsappPorEmail: p.semanaWhatsappPorEmail,
    relatorioMensal: p.relatorioMensal,
    raioXSemanal: p.raioXSemanal,
  };

  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-pref-avisos">
      <h2
        id="titulo-pref-avisos"
        className="text-xs font-semibold uppercase tracking-wider text-tinta-suave"
      >
        Avisos
      </h2>
      <div className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-4">
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <p className="text-tinta-suave">
          Todos aparecem no sino do app. Escolha quais também chegam como notificação no celular
          (nos aparelhos em que você ligou as notificações).
        </p>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">No celular</legend>
          {p.profissional && (
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={p.agendaNoCelular}
                onChange={(e) => salvar({ ...atual, agendaNoCelular: e.target.checked })}
                className="size-5 accent-[var(--modulo)]"
              />
              Horário novo, remarcado ou cancelado na minha agenda
            </label>
          )}
          {p.tipos.map((t) => (
            <label key={t} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={p.celular[t] !== false}
                onChange={(e) =>
                  salvar({ ...atual, celular: { ...atual.celular, [t]: e.target.checked } })
                }
                className="size-5 accent-[var(--modulo)]"
              />
              {NOME_TIPO_AVISO[t]}
            </label>
          ))}
        </fieldset>
        {p.tipos.includes('resumo_dia') && (
          <label className="flex min-h-11 items-center gap-3 border-t border-borda pt-3">
            <input
              type="checkbox"
              checked={p.resumoPorEmail}
              onChange={(e) => salvar({ ...atual, resumoPorEmail: e.target.checked })}
              className="size-5 accent-[var(--modulo)]"
            />
            Receber o resumo do dia também por e-mail
          </label>
        )}
        {p.tipos.includes('whatsapp_protegido') && (
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={p.semanaWhatsappPorEmail}
              onChange={(e) => salvar({ ...atual, semanaWhatsappPorEmail: e.target.checked })}
              className="size-5 accent-[var(--modulo)]"
            />
            Receber às segundas a semana do número de WhatsApp por e-mail
          </label>
        )}
        {p.relatorios && (
          <fieldset className="flex flex-col gap-3 border-t border-borda pt-3">
            <legend className="sr-only">Relatórios</legend>
            <Selecao
              id="pref-relatorio-mensal"
              rotulo="Relatório do mês, no dia 1º"
              dica="O PDF do mês que acabou, com o que melhorou e o que piorou. Sem o Assistente no WhatsApp ligado, vai por e-mail."
              value={p.relatorioMensal}
              onChange={(e) =>
                salvar({
                  ...atual,
                  relatorioMensal: e.target.value as PreferenciasAvisos['relatorioMensal'],
                })
              }
              opcoes={[
                { valor: 'nao', rotulo: 'Não receber' },
                { valor: 'whatsapp', rotulo: 'Pelo WhatsApp' },
                { valor: 'email', rotulo: 'Por e-mail' },
              ]}
            />
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={p.raioXSemanal}
                onChange={(e) => salvar({ ...atual, raioXSemanal: e.target.checked })}
                className="size-5 accent-[var(--modulo)]"
              />
              Receber às segundas o raio-X da semana no WhatsApp (com o Assistente ligado)
            </label>
          </fieldset>
        )}
        {salvo && (
          <p role="status" className="text-sm text-acao-texto">
            Preferências salvas.
          </p>
        )}
      </div>
    </section>
  );
}
