'use client';

// Agendamento online → Regras de horários → Perguntas antes de marcar (ADR 0031, pedido do dono em
// 14/12/2026): o dono monta quantas perguntas quiser e escolhe se o cliente responde na conversa do
// WhatsApp ou só no link de agendamento.
import {
  NOME_TIPO_PERGUNTA_AGENDA,
  PERGUNTAS_AGENDA_MAXIMO,
  perguntasAgendamentoSchema,
  TIPOS_PERGUNTA_AGENDA,
  type OndePerguntar,
  type PerguntaAgendamento,
  type PerguntasAgendamento,
  type TipoPerguntaAgenda,
} from '@pente-fino/shared';
import { Botao, Campo, CampoTexto, cn, Marcador, Selecao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { useAcao, useServicos } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { Estado } from '../pagina';

const chave = ['conta', 'perguntas-agendamento'];
/** Na tela, as opções são um texto com uma por linha. */
type Linha = Omit<PerguntaAgendamento, 'opcoes'> & { opcoes: string };
const paraLinha = (p: PerguntaAgendamento): Linha => ({ ...p, opcoes: p.opcoes.join('\n') });
const temOpcoes = (t: TipoPerguntaAgenda) => t === 'opcoes' || t === 'varias';

const ONDE: { valor: OndePerguntar; titulo: string; detalhe: string }[] = [
  {
    valor: 'desligado',
    titulo: 'Não perguntar nada',
    detalhe: 'O cliente marca direto. As perguntas que você montou ficam guardadas.',
  },
  {
    valor: 'ambos',
    titulo: 'Na conversa do WhatsApp e no link',
    detalhe:
      'Na conversa, o bot faz uma pergunta por mensagem e depois mostra os horários. No link, elas aparecem na página.',
  },
  {
    valor: 'link',
    titulo: 'Só no link de agendamento',
    detalhe:
      'O bot não pergunta na conversa: manda o link, e o cliente responde e escolhe o horário na página. Se o link da unidade estiver desligado, o bot pergunta na conversa.',
  },
];

export function PerguntasAntesDeMarcar() {
  const q = useQuery({
    queryKey: chave,
    queryFn: () => api<PerguntasAgendamento>(chave.join('/')),
  });
  return <Estado consulta={q}>{() => <Editor inicial={q.data!} />}</Estado>;
}

function Editor({ inicial }: { inicial: PerguntasAgendamento }) {
  const { papeis } = useApp();
  const dono = papeis.includes('dono');
  const servicos = useServicos();
  const ativos = (servicos.data ?? []).filter((s) => s.ativo);
  const [onde, setOnde] = useState(inicial.onde);
  const [abertura, setAbertura] = useState(inicial.abertura);
  const [linhas, setLinhas] = useState<Linha[]>(inicial.perguntas.map(paraLinha));
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const salvar = useAcao(
    (corpo: PerguntasAgendamento) =>
      api<PerguntasAgendamento>(chave.join('/'), { metodo: 'PUT', corpo }),
    [chave],
  );
  const editar = (f: (x: Linha[]) => Linha[]) => {
    setSalvo(false);
    setLinhas(f);
  };
  const mudar = (i: number, parte: Partial<Linha>) =>
    editar((x) => x.map((l, j) => (j === i ? { ...l, ...parte } : l)));
  const trocar = (i: number, j: number) =>
    editar((x) => {
      const y = [...x];
      [y[i], y[j]] = [y[j]!, y[i]!];
      return y;
    });

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(false);
    const r = perguntasAgendamentoSchema.safeParse({
      onde,
      abertura,
      perguntas: linhas.map((l) => ({
        ...l,
        opcoes: temOpcoes(l.tipo)
          ? l.opcoes
              .split('\n')
              .map((o) => o.trim())
              .filter(Boolean)
          : [],
      })),
    });
    if (!r.success) {
      const p = r.error.issues[0]!;
      const n = p.path[0] === 'perguntas' && typeof p.path[1] === 'number' ? p.path[1] + 1 : null;
      return setErro(n ? `Pergunta ${n}: ${p.message}` : p.message);
    }
    if (r.data.onde !== 'desligado' && r.data.perguntas.length === 0)
      return setErro('Escreva pelo menos uma pergunta, ou escolha “Não perguntar nada”.');
    try {
      const novo = await salvar.mutateAsync(r.data);
      setLinhas(novo.perguntas.map(paraLinha));
      setSalvo(true);
    } catch (er) {
      setErro(
        er instanceof ErroApi
          ? (er.campos[0]?.mensagem ?? er.message)
          : 'Não foi possível salvar. Tente de novo.',
      );
    }
  }

  return (
    <form method="post" noValidate onSubmit={enviar} className="flex max-w-3xl flex-col gap-6">
      <p className="text-tinta-suave">
        O cliente responde, escolhe o horário, e as respostas ficam no horário marcado: abra-o na
        Agenda, ou veja todas na ficha em Clientes. Valem para todas as unidades. No balcão, a
        equipe marca sem perguntar.
      </p>
      <fieldset disabled={!dono} className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 font-semibold">Onde o cliente responde?</legend>
        {ONDE.map((o) => (
          <label
            key={o.valor}
            className={cn(
              'flex min-h-14 cursor-pointer items-start gap-3 rounded-md border px-3 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco has-[:disabled]:cursor-default',
              onde === o.valor ? 'border-modulo bg-superficie-2' : 'border-borda',
            )}
          >
            <input
              type="radio"
              name="perguntas-onde"
              checked={onde === o.valor}
              onChange={() => {
                setSalvo(false);
                setOnde(o.valor);
              }}
              className="mt-0.5 size-5 shrink-0 accent-[var(--modulo)]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">{o.titulo}</span>
              <span className="text-sm text-tinta-suave">{o.detalhe}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {(onde !== 'desligado' || linhas.length > 0) && (
        <fieldset disabled={!dono} className="flex min-w-0 flex-col gap-4">
          <legend className="sr-only">Perguntas</legend>
          <CampoTexto
            id="perguntas-abertura"
            rotulo="Frase antes das perguntas, no WhatsApp"
            dica="Vazia, o bot vai direto para a primeira pergunta (ou para o link)."
            rows={2}
            maxLength={300}
            value={abertura}
            onChange={(e) => {
              setSalvo(false);
              setAbertura(e.target.value);
            }}
          />
          <ol className="flex flex-col gap-4">
            {linhas.map((l, i) => (
              <li
                key={l.id}
                className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
              >
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Campo
                      id={`pergunta-texto-${i}`}
                      rotulo={`Pergunta ${i + 1}`}
                      maxLength={200}
                      value={l.texto}
                      onChange={(e) => mudar(i, { texto: e.target.value })}
                    />
                  </div>
                  <Botao
                    variante="fantasma"
                    aria-label={`Subir a pergunta ${i + 1}`}
                    disabled={i === 0}
                    onClick={() => trocar(i, i - 1)}
                  >
                    <ArrowUp aria-hidden className="size-5" />
                  </Botao>
                  <Botao
                    variante="fantasma"
                    aria-label={`Descer a pergunta ${i + 1}`}
                    disabled={i === linhas.length - 1}
                    onClick={() => trocar(i, i + 1)}
                  >
                    <ArrowDown aria-hidden className="size-5" />
                  </Botao>
                  <Botao
                    variante="fantasma"
                    aria-label={`Apagar a pergunta ${i + 1}`}
                    onClick={() => editar((x) => x.filter((_, j) => j !== i))}
                  >
                    <Trash2 aria-hidden className="size-5" />
                  </Botao>
                </div>
                <div className="grid items-start gap-3 sm:grid-cols-2">
                  <Selecao
                    id={`pergunta-tipo-${i}`}
                    rotulo="Como o cliente responde"
                    value={l.tipo}
                    onChange={(e) => mudar(i, { tipo: e.target.value as TipoPerguntaAgenda })}
                    opcoes={TIPOS_PERGUNTA_AGENDA.map((t) => ({
                      valor: t,
                      rotulo: NOME_TIPO_PERGUNTA_AGENDA[t],
                    }))}
                  />
                  {temOpcoes(l.tipo) && (
                    <CampoTexto
                      id={`pergunta-opcoes-${i}`}
                      rotulo="Opções, uma por linha"
                      rows={3}
                      value={l.opcoes}
                      onChange={(e) => mudar(i, { opcoes: e.target.value })}
                    />
                  )}
                </div>
                <Marcador
                  id={`pergunta-obrigatoria-${i}`}
                  rotulo="Precisa responder para marcar"
                  checked={l.obrigatoria}
                  onChange={(e) => mudar(i, { obrigatoria: e.target.checked })}
                />
                {ativos.length > 1 && (
                  <details open={l.servicoIds.length > 0 || undefined}>
                    <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
                      {l.servicoIds.length === 0
                        ? 'Aparece em todos os serviços'
                        : `Aparece em ${l.servicoIds.length} ${l.servicoIds.length === 1 ? 'serviço' : 'serviços'}`}
                    </summary>
                    <p className="mb-2 text-sm text-tinta-suave">
                      Marque para perguntar só em alguns. Nenhum marcado: em todos.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ativos.map((s) => (
                        <Marcador
                          key={s.id}
                          id={`pergunta-${i}-servico-${s.id}`}
                          forma="ficha"
                          rotulo={s.nome}
                          checked={l.servicoIds.includes(s.id)}
                          onChange={(e) =>
                            mudar(i, {
                              servicoIds: e.target.checked
                                ? [...l.servicoIds, s.id]
                                : l.servicoIds.filter((x) => x !== s.id),
                            })
                          }
                        />
                      ))}
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ol>
          {dono && linhas.length < PERGUNTAS_AGENDA_MAXIMO && (
            <Botao
              variante="secundario"
              className="self-start"
              onClick={() =>
                editar((x) => [
                  ...x,
                  {
                    id: crypto.randomUUID(),
                    texto: '',
                    tipo: 'texto',
                    opcoes: '',
                    obrigatoria: true,
                    servicoIds: [],
                  },
                ])
              }
            >
              <Plus aria-hidden className="size-5" /> Adicionar pergunta
            </Botao>
          )}
          <p className="text-sm text-tinta-suave">
            Não pergunte sobre saúde aqui (alergia, gravidez, remédio): toda a equipe que vê a
            agenda lê as respostas. Para isso existem as Fichas, que são protegidas.
          </p>
        </fieldset>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {salvo && <Aviso tom="sucesso">Perguntas salvas. Já valem para o próximo cliente.</Aviso>}
      {dono ? (
        <Botao type="submit" className="self-start" carregando={salvar.isPending}>
          Salvar perguntas
        </Botao>
      ) : (
        <p className="text-sm text-tinta-suave">Só o dono muda as perguntas.</p>
      )}
    </form>
  );
}
