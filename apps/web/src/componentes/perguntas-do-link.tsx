'use client';

// As perguntas do dono na página pública de agendamento (ADR 0031), antes de escolher o horário.
import {
  RESPOSTA_AGENDA_MAXIMO,
  type PerguntaAgendamento,
  type RespostasDadas,
} from '@pente-fino/shared';
import { CampoTexto, cn } from '@pente-fino/ui';

export function PerguntasDoLink({
  perguntas,
  respostas,
  onMudar,
}: {
  perguntas: PerguntaAgendamento[];
  respostas: RespostasDadas;
  onMudar: (r: RespostasDadas) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      {perguntas.map((p) => {
        const valor = respostas[p.id];
        const rotulo = p.obrigatoria ? p.texto : `${p.texto} (opcional)`;
        const mudar = (v: string | string[]) => onMudar({ ...respostas, [p.id]: v });
        if (p.tipo === 'texto')
          return (
            <CampoTexto
              key={p.id}
              id={`pergunta-${p.id}`}
              rotulo={rotulo}
              rows={2}
              maxLength={RESPOSTA_AGENDA_MAXIMO}
              value={typeof valor === 'string' ? valor : ''}
              onChange={(e) => mudar(e.target.value)}
            />
          );
        const varias = p.tipo === 'varias';
        const escolhidas = [valor ?? []].flat();
        return (
          <fieldset key={p.id} className="min-w-0">
            <legend className="mb-2 font-medium">{rotulo}</legend>
            {varias && <p className="mb-2 text-sm text-tinta-suave">Pode escolher mais de uma.</p>}
            <div className="flex flex-col gap-2">
              {(p.tipo === 'sim_nao' ? ['Sim', 'Não'] : p.opcoes).map((o) => {
                const marcada = escolhidas.includes(o);
                return (
                  <label
                    key={o}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border bg-superficie px-3 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco',
                      marcada ? 'border-modulo' : 'border-borda',
                    )}
                  >
                    <input
                      type={varias ? 'checkbox' : 'radio'}
                      name={`pergunta-${p.id}`}
                      checked={marcada}
                      onChange={() =>
                        mudar(
                          varias
                            ? marcada
                              ? escolhidas.filter((x) => x !== o)
                              : p.opcoes.filter((x) => x === o || escolhidas.includes(x))
                            : o,
                        )
                      }
                      className="size-5 shrink-0 accent-[var(--modulo)]"
                    />
                    <span className="min-w-0 break-words">{o}</span>
                  </label>
                );
              })}
            </div>
            {!p.obrigatoria && !varias && marcouAlgo(valor) && (
              <button
                type="button"
                onClick={() => mudar('')}
                className="mt-1 min-h-11 text-sm font-semibold text-modulo-texto underline-offset-4 hover:underline"
              >
                Limpar resposta
              </button>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}

const marcouAlgo = (v: string | string[] | undefined) => !!v && v.length > 0;
