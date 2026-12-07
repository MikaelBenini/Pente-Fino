'use client';

// Sugestão aprovada em 13/11: a equipe edita as respostas prontas do chat. Os marcadores {basico},
// {pro}, {premium} e {dias} viram o preço e os dias de teste atuais na hora de usar.
import { MARCADORES_RESPOSTA, type RespostaPronta } from '@pente-fino/shared';
import { Botao, Campo, CampoTexto } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Aviso } from '../aviso';
import { Estado } from '../pagina';
import { adminApi } from './admin-api';

export function RespostasChatAdmin() {
  const cliente = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'config', 'respostas-chat'],
    queryFn: () => adminApi<RespostaPronta[]>('configuracoes/respostas-chat'),
  });
  return (
    <section
      aria-labelledby="titulo-respostas-chat"
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
    >
      <div>
        <h2 id="titulo-respostas-chat" className="text-lg font-semibold">
          Respostas prontas do chat
        </h2>
        <p className="text-sm text-tinta-suave">
          A equipe usa na aba Chat e ajusta antes de mandar. Use {MARCADORES_RESPOSTA.join(', ')}{' '}
          para o preço e os dias de teste atuais.
        </p>
      </div>
      <Estado consulta={q}>
        {() => (
          <Editor
            inicial={q.data!}
            onSalvo={() => cliente.invalidateQueries({ queryKey: ['admin'] })}
          />
        )}
      </Estado>
    </section>
  );
}

/**
 * Lista pesquisável, uma resposta aberta por vez (reteste do admin de 07/12/2026: as nove
 * respostas apareciam como nove formulários completos). Salvar grava a lista toda.
 */
function Editor({ inicial, onSalvo }: { inicial: RespostaPronta[]; onSalvo: () => void }) {
  const [itens, setItens] = useState(inicial);
  const [aberta, setAberta] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [aviso, setAviso] = useState<{ tom: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const mudou = JSON.stringify(itens) !== JSON.stringify(inicial);
  const mudar = (i: number, campo: keyof RespostaPronta, valor: string) =>
    setItens((xs) => xs.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)));
  const termo = busca.trim().toLowerCase();
  const visiveis = itens
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r, i }) =>
        i === aberta ||
        !termo ||
        r.titulo.toLowerCase().includes(termo) ||
        r.texto.toLowerCase().includes(termo),
    );
  const incompleta = itens.findIndex((r) => !r.titulo.trim() || !r.texto.trim());

  async function salvar(lista: RespostaPronta[], mensagem: string) {
    setAviso(null);
    setSalvando(true);
    try {
      await adminApi('configuracoes/respostas-chat', { metodo: 'PUT', corpo: lista });
      setAviso({ tom: 'sucesso', texto: mensagem });
      setAberta(null);
      onSalvo();
    } catch (e) {
      setAviso({ tom: 'erro', texto: e instanceof Error ? e.message : 'Não deu para salvar.' });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-md">
        <Campo
          id="respostas-busca"
          rotulo="Buscar resposta"
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      {visiveis.length === 0 && (
        <p className="text-sm text-tinta-suave">
          Nenhuma resposta com &ldquo;{busca}&rdquo; no título ou no texto.
        </p>
      )}
      <ol
        className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie"
        aria-label="Respostas prontas"
      >
        {visiveis.map(({ r, i }) =>
          aberta === i ? (
            <li key={i} className="flex flex-col gap-2 p-3">
              <Campo
                id={`resposta-titulo-${i}`}
                rotulo="Título"
                value={r.titulo}
                maxLength={40}
                erro={r.titulo.trim() ? undefined : 'Dê um título.'}
                onChange={(e) => mudar(i, 'titulo', e.target.value)}
              />
              <CampoTexto
                id={`resposta-texto-${i}`}
                rotulo="Texto"
                value={r.texto}
                maxLength={1000}
                rows={4}
                erro={r.texto.trim() ? undefined : 'Escreva o texto.'}
                onChange={(e) => mudar(i, 'texto', e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Botao variante="secundario" onClick={() => setAberta(null)}>
                  Fechar
                </Botao>
                <Botao
                  variante="fantasma"
                  onClick={() => {
                    setItens((xs) => xs.filter((_, j) => j !== i));
                    setAberta(null);
                  }}
                >
                  Tirar esta resposta
                </Botao>
              </div>
            </li>
          ) : (
            <li key={i} className="flex items-center justify-between gap-3 p-3">
              <span className="min-w-0">
                <span className="block font-semibold">{r.titulo || 'Sem título'}</span>
                <span className="block truncate text-sm text-tinta-suave">{r.texto}</span>
              </span>
              <Botao
                variante="fantasma"
                aria-label={`Editar ${r.titulo || 'resposta sem título'}`}
                onClick={() => setAberta(i)}
              >
                Editar
              </Botao>
            </li>
          ),
        )}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Botao
          variante="secundario"
          disabled={itens.length >= 20}
          onClick={() => {
            setItens((xs) => [...xs, { titulo: '', texto: '' }]);
            setAberta(itens.length);
            setBusca('');
          }}
        >
          Nova resposta
        </Botao>
        <Botao
          carregando={salvando}
          disabled={!mudou || incompleta >= 0}
          onClick={() => void salvar(itens, 'Respostas salvas.')}
        >
          Salvar respostas
        </Botao>
        <Botao
          variante="fantasma"
          carregando={salvando}
          onClick={() => void salvar([], 'Voltaram as respostas de fábrica.')}
        >
          Voltar às de fábrica
        </Botao>
      </div>
      {incompleta >= 0 ? (
        <p className="text-sm text-tinta-suave">
          Para salvar: complete o título e o texto da resposta {incompleta + 1}.
        </p>
      ) : (
        mudou && <p className="text-sm text-aviso-texto">Mudanças ainda não salvas.</p>
      )}
      <div role="status">{aviso && <Aviso tom={aviso.tom}>{aviso.texto}</Aviso>}</div>
    </div>
  );
}
