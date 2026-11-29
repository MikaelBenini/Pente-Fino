'use client';

// As perguntas de uma ficha na tela (Fase 1d, E1): a mesma usada pela recepção e pelo cliente no
// link. Sim ou não em dois botões grandes (fácil no celular), opções em lista, texto livre.
import { conferirRespostas, type Pergunta, type Respostas } from '@pente-fino/shared';
import { Botao, Campo, cn, Marcador, Selecao } from '@pente-fino/ui';
import { useState } from 'react';
import { Aviso } from './aviso';

export function FormularioFicha({
  id,
  perguntas,
  termo,
  enviando,
  rotuloEnviar,
  onEnviar,
}: {
  id: string;
  perguntas: readonly Pergunta[];
  /** Termo de consentimento (E4): aparece no fim e precisa do "Li e concordo". */
  termo?: string | null;
  enviando: boolean;
  rotuloEnviar: string;
  onEnviar: (respostas: Respostas, aceitouTermo: boolean) => Promise<void>;
}) {
  const [respostas, setRespostas] = useState<Respostas>({});
  const [aceitou, setAceitou] = useState(false);
  const comTermo = !!termo?.trim();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const mudar = (p: string, r: boolean | string) => {
    setRespostas((x) => ({ ...x, [p]: r }));
    setErros((x) => ({ ...x, [p]: '' }));
  };
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setErroGeral(null);
        const r = conferirRespostas(perguntas, respostas);
        if (r.erros.length) {
          setErros(Object.fromEntries(r.erros.map((x) => [x.campo, x.mensagem])));
          setErroGeral('Faltou responder alguma pergunta obrigatória.');
          return;
        }
        if (comTermo && !aceitou) {
          setErroGeral('Para continuar, leia e aceite o termo.');
          return;
        }
        try {
          await onEnviar(r.respostas, aceitou);
        } catch (er) {
          setErroGeral(er instanceof Error ? er.message : 'Não foi possível enviar agora.');
        }
      }}
    >
      {perguntas.map((p) => {
        const campo = `${id}-${p.id}`;
        const rotulo = `${p.texto}${p.obrigatoria ? ' *' : ''}`;
        if (p.tipo === 'sim_nao')
          return (
            <fieldset key={p.id} className="flex flex-col gap-2">
              <legend className="mb-1 font-semibold">{rotulo}</legend>
              <div className="flex gap-2">
                {[
                  { valor: true, texto: 'Sim' },
                  { valor: false, texto: 'Não' },
                ].map((o) => (
                  <button
                    key={o.texto}
                    type="button"
                    aria-pressed={respostas[p.id] === o.valor}
                    onClick={() => mudar(p.id, o.valor)}
                    className={cn(
                      'min-h-11 min-w-20 rounded-md border px-4 font-semibold',
                      respostas[p.id] === o.valor
                        ? 'border-acao bg-acao text-sobre-acao'
                        : 'border-borda-forte bg-superficie',
                    )}
                  >
                    {o.texto}
                  </button>
                ))}
              </div>
              {erros[p.id] && <p className="text-sm text-perigo-texto">{erros[p.id]}</p>}
            </fieldset>
          );
        if (p.tipo === 'opcoes')
          return (
            <Selecao
              key={p.id}
              id={campo}
              rotulo={rotulo}
              value={typeof respostas[p.id] === 'string' ? (respostas[p.id] as string) : ''}
              onChange={(e) => mudar(p.id, e.target.value)}
              opcoes={[
                { valor: '', rotulo: 'Escolha' },
                ...(p.opcoes ?? []).map((o) => ({ valor: o, rotulo: o })),
              ]}
            />
          );
        return (
          <Campo
            key={p.id}
            id={campo}
            rotulo={rotulo}
            maxLength={2000}
            erro={erros[p.id] || undefined}
            value={typeof respostas[p.id] === 'string' ? (respostas[p.id] as string) : ''}
            onChange={(e) => mudar(p.id, e.target.value)}
          />
        );
      })}
      {comTermo && (
        <section className="flex flex-col gap-2" aria-labelledby={`${id}-termo`}>
          <h2 id={`${id}-termo`} className="font-semibold">
            Termo de consentimento
          </h2>
          <div
            tabIndex={0}
            className="max-h-48 overflow-y-auto rounded-md border border-borda bg-fundo p-3 text-sm whitespace-pre-line"
          >
            {termo}
          </div>
          <Marcador
            id={`${id}-aceite`}
            rotulo="Li e concordo com o termo"
            checked={aceitou}
            onChange={(e) => setAceitou(e.target.checked)}
          />
        </section>
      )}
      {erroGeral && <Aviso tom="erro">{erroGeral}</Aviso>}
      <Botao type="submit" carregando={enviando}>
        {rotuloEnviar}
      </Botao>
    </form>
  );
}
