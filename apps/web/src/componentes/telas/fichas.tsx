'use client';

// Fichas e anamnese (Fase 1d, E1 e E5): o dono monta as fichas (ou usa as prontas do tipo de
// negócio), escolhe os serviços que pedem cada uma e quem da equipe pode ver as respostas.
import {
  NOME_TIPO_PERGUNTA,
  TIPOS_PERGUNTA,
  disponivelNaUnidade,
  type FichaModeloDetalhe,
  type FichaModeloEntrada,
  type Pergunta,
  type TipoPergunta,
} from '@pente-fino/shared';
import { Botao, Campo, CampoTexto, Dialogo, EstadoVazio, Marcador, Selecao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { useAcao, useServicos } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { CabecalhoPagina, Estado, Ficha } from '../pagina';

export const chaveModelosFicha = ['fichas', 'modelos'] as const;
const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível concluir.';

export const useModelosFicha = () =>
  useQuery({
    queryKey: chaveModelosFicha,
    queryFn: () => api<FichaModeloDetalhe[]>('fichas/modelos'),
  });

export function TelaFichas() {
  const { papeis } = useApp();
  const dono = papeis.includes('dono');
  const modelos = useModelosFicha();
  const [editando, setEditando] = useState<FichaModeloDetalhe | FichaModeloEntrada | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina
        titulo="Fichas"
        pergunta="O que perguntar ao cliente antes do atendimento?"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-tinta-suave">
          Monte as perguntas uma vez. Na ficha do cliente, a recepção preenche com ele ou manda o
          link para ele responder sozinho. As respostas ficam protegidas e só quem você liberar vê.
        </p>
        {dono && (
          <div className="flex flex-wrap gap-2">
            <Botao onClick={() => setEscolhendo(true)}>Usar ficha pronta</Botao>
            <Botao
              variante="secundario"
              onClick={() => setEditando({ nome: '', perguntas: [], servicoIds: [], ativo: true })}
            >
              <Plus aria-hidden className="size-5" /> Ficha em branco
            </Botao>
          </div>
        )}
      </div>
      <Estado consulta={modelos}>
        {() =>
          modelos.data!.length === 0 ? (
            <EstadoVazio
              icone={ClipboardList}
              titulo="Nenhuma ficha ainda"
              texto="Comece por uma ficha pronta do seu tipo de negócio e ajuste as perguntas."
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2" aria-label="Fichas">
              {modelos.data!.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-lg font-semibold">{m.nome}</p>
                    {!m.ativo && <Ficha tom="neutro">Desativada</Ficha>}
                  </div>
                  <p className="text-sm">
                    {m.perguntas.length} {m.perguntas.length === 1 ? 'pergunta' : 'perguntas'} ·{' '}
                    {m.servicos.length ? `pedida em ${m.servicos.join(', ')}` : 'qualquer serviço'}
                  </p>
                  {dono && (
                    <Botao
                      variante="secundario"
                      className="self-start"
                      onClick={() => setEditando(m)}
                    >
                      Editar
                    </Botao>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </Estado>
      {dono && <QuemPodeVer />}
      {escolhendo && (
        <FichasProntas
          onEscolher={(m) => {
            setEscolhendo(false);
            setEditando(m);
          }}
          onFechar={() => setEscolhendo(false)}
        />
      )}
      {editando && <FormFicha modelo={editando} onFechar={() => setEditando(null)} />}
    </div>
  );
}

function FichasProntas({
  onEscolher,
  onFechar,
}: {
  onEscolher: (m: FichaModeloEntrada) => void;
  onFechar: () => void;
}) {
  const prontas = useQuery({
    queryKey: ['fichas', 'prontas'],
    queryFn: () => api<FichaModeloEntrada[]>('fichas/prontas'),
  });
  return (
    <Dialogo
      aberto
      titulo="Fichas prontas"
      descricao="Perguntas que o seu tipo de negócio costuma fazer. Escolha e ajuste antes de salvar."
      onFechar={onFechar}
    >
      <Estado consulta={prontas}>
        {() => (
          <ul className="flex flex-col gap-3">
            {prontas.data!.map((m) => (
              <li key={m.nome} className="flex flex-col gap-2 rounded-md border border-borda p-3">
                <p className="font-semibold">{m.nome}</p>
                <p className="text-sm text-tinta-suave">
                  {m.perguntas.map((p) => p.texto).join(' · ')}
                </p>
                <Botao className="self-start" onClick={() => onEscolher(m)}>
                  Usar esta
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </Estado>
    </Dialogo>
  );
}

/** Identificador estável da pergunta, tirado do texto (a ficha guarda as respostas por ele). */
const idDaPergunta = (texto: string, usados: Set<string>) => {
  const base =
    texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 30) || 'pergunta';
  let id = base;
  for (let i = 2; usados.has(id); i++) id = `${base}_${i}`;
  usados.add(id);
  return id;
};

interface LinhaPergunta {
  id: string | null;
  texto: string;
  tipo: TipoPergunta;
  opcoes: string;
  obrigatoria: boolean;
}

function FormFicha({
  modelo,
  onFechar,
}: {
  modelo: FichaModeloDetalhe | FichaModeloEntrada;
  onFechar: () => void;
}) {
  const existente = 'id' in modelo ? modelo : null;
  const servicos = useServicos();
  const [nome, setNome] = useState(modelo.nome);
  const [ativo, setAtivo] = useState(modelo.ativo);
  const [servicoIds, setServicoIds] = useState<string[]>(modelo.servicoIds);
  const [termo, setTermo] = useState(modelo.termo ?? '');
  const [linhas, setLinhas] = useState<LinhaPergunta[]>(
    modelo.perguntas.map((p) => ({
      id: existente ? p.id : null,
      texto: p.texto,
      tipo: p.tipo,
      opcoes: (p.opcoes ?? []).join(', '),
      obrigatoria: p.obrigatoria,
    })),
  );
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (corpo: FichaModeloEntrada) =>
      existente
        ? api(`fichas/modelos/${existente.id}`, { metodo: 'PUT', corpo })
        : api('fichas/modelos', { corpo }),
    [chaveModelosFicha],
  );
  const mudar = (i: number, m: Partial<LinhaPergunta>) =>
    setLinhas((x) => x.map((l, j) => (j === i ? { ...l, ...m } : l)));
  const ativos = (servicos.data ?? []).filter((s) => s.ativo && disponivelNaUnidade(s, null));

  return (
    <Dialogo
      aberto
      titulo={existente ? 'Editar ficha' : 'Nova ficha'}
      descricao="As fichas já respondidas guardam as perguntas da época."
      onFechar={onFechar}
      largura="larga"
    >
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          const usados = new Set(linhas.map((l) => l.id).filter((x): x is string => !!x));
          const perguntas: Pergunta[] = linhas
            .filter((l) => l.texto.trim())
            .map((l) => ({
              id: l.id ?? idDaPergunta(l.texto, usados),
              texto: l.texto.trim(),
              tipo: l.tipo,
              obrigatoria: l.obrigatoria,
              ...(l.tipo === 'opcoes'
                ? {
                    opcoes: l.opcoes
                      .split(',')
                      .map((o) => o.trim())
                      .filter(Boolean),
                  }
                : {}),
            }));
          try {
            await salvar.mutateAsync({
              nome,
              perguntas,
              servicoIds,
              ativo,
              termo: termo.trim() || null,
            });
            onFechar();
          } catch (er) {
            setErro(mensagemDe(er));
          }
        }}
      >
        <Campo
          id="ficha-nome"
          rotulo="Nome da ficha"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 font-semibold">Perguntas</legend>
          {linhas.map((l, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-md border border-borda p-3">
              <div className="flex items-end gap-2">
                <Campo
                  id={`ficha-pergunta-${i}`}
                  rotulo={`Pergunta ${i + 1}`}
                  className="flex-1"
                  value={l.texto}
                  onChange={(e) => mudar(i, { texto: e.target.value })}
                />
                <Botao
                  variante="fantasma"
                  aria-label={`Tirar a pergunta ${i + 1}`}
                  onClick={() => setLinhas((x) => x.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden className="size-5" />
                </Botao>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Selecao
                  id={`ficha-tipo-${i}`}
                  rotulo="Resposta"
                  value={l.tipo}
                  onChange={(e) => mudar(i, { tipo: e.target.value as TipoPergunta })}
                  opcoes={TIPOS_PERGUNTA.map((t) => ({ valor: t, rotulo: NOME_TIPO_PERGUNTA[t] }))}
                />
                {l.tipo === 'opcoes' && (
                  <Campo
                    id={`ficha-opcoes-${i}`}
                    rotulo="Opções (separe por vírgula)"
                    value={l.opcoes}
                    onChange={(e) => mudar(i, { opcoes: e.target.value })}
                  />
                )}
              </div>
              <Marcador
                id={`ficha-obrigatoria-${i}`}
                rotulo="Obrigatória"
                checked={l.obrigatoria}
                onChange={(e) => mudar(i, { obrigatoria: e.target.checked })}
              />
            </div>
          ))}
          <Botao
            variante="secundario"
            className="self-start"
            onClick={() =>
              setLinhas((x) => [
                ...x,
                { id: null, texto: '', tipo: 'sim_nao', opcoes: '', obrigatoria: false },
              ])
            }
          >
            <Plus aria-hidden className="size-5" /> Pergunta
          </Botao>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Serviços que pedem esta ficha</legend>
          <p className="text-sm text-tinta-suave">Nenhum marcado: vale para qualquer serviço.</p>
          <div className="flex flex-wrap gap-2">
            {ativos.map((s) => (
              <Marcador
                key={s.id}
                id={`ficha-servico-${s.id}`}
                forma="ficha"
                rotulo={s.nome}
                checked={servicoIds.includes(s.id)}
                onChange={(e) =>
                  setServicoIds((x) =>
                    e.target.checked ? [...x, s.id] : x.filter((y) => y !== s.id),
                  )
                }
              />
            ))}
          </div>
        </fieldset>
        <CampoTexto
          id="ficha-termo"
          rotulo="Termo de consentimento (opcional)"
          dica='Com texto, quem responde precisa marcar "Li e concordo". A ficha guarda o texto aceito, a data e a hora.'
          rows={5}
          maxLength={8000}
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
        />
        {existente && (
          <Marcador
            id="ficha-ativa"
            rotulo="Ativa (desativada, não aparece para preencher; as respondidas ficam)"
            checked={ativo}
            onChange={(e) => setAtivo(e.target.checked)}
          />
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Botao type="submit" carregando={salvar.isPending}>
          {existente ? 'Salvar ficha' : 'Criar ficha'}
        </Botao>
      </form>
    </Dialogo>
  );
}

/** LGPD: quem da equipe abre as respostas. O dono sempre pode; os demais, se o dono liberar. */
function QuemPodeVer() {
  const lista = useQuery({
    queryKey: ['fichas', 'permissoes'],
    queryFn: () =>
      api<{ id: string; nome: string; dono: boolean; veFichaClinica: boolean }[]>(
        'fichas/permissoes',
      ),
  });
  const mudar = useAcao(
    (d: { id: string; ve: boolean }) =>
      api(`fichas/permissao/${d.id}`, { metodo: 'PUT', corpo: { veFichaClinica: d.ve } }),
    [['fichas', 'permissoes']],
  );
  return (
    <section className="flex max-w-xl flex-col gap-3 rounded-lg border border-borda bg-superficie p-4">
      <h2 className="text-lg font-semibold">Quem pode ver as respostas</h2>
      <p className="text-sm text-tinta-suave">
        Ficha de saúde é dado sensível. Libere só quem atende. Cada abertura fica registrada.
      </p>
      <Estado consulta={lista}>
        {() => (
          <ul className="flex flex-col gap-1">
            {lista.data!.map((u) => (
              <li key={u.id}>
                <Marcador
                  id={`ve-ficha-${u.id}`}
                  rotulo={u.dono ? `${u.nome} (dono, sempre pode)` : u.nome}
                  checked={u.veFichaClinica}
                  disabled={u.dono || mudar.isPending}
                  onChange={(e) => mudar.mutate({ id: u.id, ve: e.target.checked })}
                />
              </li>
            ))}
          </ul>
        )}
      </Estado>
    </section>
  );
}
