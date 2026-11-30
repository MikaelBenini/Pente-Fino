'use client';

// Bot → Respostas → Assistente com IA (Fase 4, ADR 0020): desligado por padrão. O dono escolhe
// quem paga (a própria chave da Anthropic ou os créditos), quando a IA entra e o teto do mês,
// vendo antes a estimativa pelo volume de mensagens da própria conta. O gestor só vê.
import {
  formatarMoeda,
  lerMoeda,
  MODOS_IA,
  PACOTES_CREDITOS_IA,
  NOME_MODO_IA,
  valorParaCampo,
  type ModoIa,
  type SalvarConfigIa,
  type SituacaoIa,
} from '@pente-fino/shared';
import { Botao, Campo, Marcador, Selecao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { useAcao } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { Estado } from '../pagina';

const chave = ['conta', 'ia'];

export function AssistenteIa() {
  const s = useQuery({ queryKey: chave, queryFn: () => api<SituacaoIa>('conta/ia') });
  return <Estado consulta={s}>{() => <Formulario s={s.data!} />}</Estado>;
}

function Formulario({ s }: { s: SituacaoIa }) {
  const { papeis } = useApp();
  const dono = papeis.includes('dono');
  const [modo, setModo] = useState<ModoIa>(s.config.modo);
  const [naoEntender, setNaoEntender] = useState(s.config.quandoNaoEntender);
  const [pedido, setPedido] = useState(s.config.quandoClientePedir);
  const [limite, setLimite] = useState(valorParaCampo(s.config.limiteMensalCentavos));
  const [novaChave, setNovaChave] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const salvar = useAcao(
    (corpo: SalvarConfigIa) => api<SituacaoIa>('conta/ia', { metodo: 'PUT', corpo }),
    [chave],
  );
  const apagar = useAcao(() => api<SituacaoIa>('conta/ia/chave', { metodo: 'DELETE' }), [chave]);
  const ligada = s.config.modo !== 'desligada';
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <section aria-label="Situação do assistente" className="flex flex-col gap-1">
        <p className="text-lg font-semibold">
          {ligada ? `Ligado · ${NOME_MODO_IA[s.config.modo]}` : 'Desligado'}
        </p>
        <p className="text-sm text-tinta-suave">
          Gasto neste mês:{' '}
          <span className="font-semibold text-tinta tabular-nums">
            {formatarMoeda(s.gastoMesCentavos)}
          </span>{' '}
          de {formatarMoeda(s.config.limiteMensalCentavos)}
          {s.config.modo === 'creditos' && (
            <>
              {' '}
              · Saldo de créditos:{' '}
              <span className="font-semibold text-tinta tabular-nums">
                {formatarMoeda(s.saldoCentavos)}
              </span>
            </>
          )}
        </p>
      </section>

      {s.config.modo === 'creditos' && dono && <ComprarCreditos />}

      <p className="text-tinta-suave">
        O menu continua sendo o caminho principal. O assistente entra quando o bot não entende a
        mensagem ou quando o cliente pede para conversar. Ele vê horários, marca, remarca e cancela
        só os horários de quem está conversando, e passa para a equipe quando não sabe.
      </p>

      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          setSalvo(false);
          const centavos = lerMoeda(limite);
          if (centavos === null) return setErro('Informe o limite do mês.');
          try {
            await salvar.mutateAsync({
              modo,
              quandoNaoEntender: naoEntender,
              quandoClientePedir: pedido,
              limiteMensalCentavos: centavos,
              ...(novaChave.trim() ? { chave: novaChave.trim() } : {}),
            });
            setNovaChave('');
            setSalvo(true);
          } catch (er) {
            setErro(er instanceof ErroApi ? er.message : 'Não foi possível salvar agora.');
          }
        }}
      >
        <fieldset disabled={!dono} className="flex flex-col gap-4">
          <Selecao
            id="ia-modo"
            rotulo="Quem paga o assistente"
            value={modo}
            onChange={(e) => setModo(e.target.value as ModoIa)}
            opcoes={MODOS_IA.map((m) => ({ valor: m, rotulo: NOME_MODO_IA[m] }))}
          />
          {modo === 'chave_propria' && (
            <div className="flex flex-col gap-2">
              {s.temChave && !novaChave ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm">Chave da Anthropic guardada (protegida).</p>
                  {dono && (
                    <Botao
                      type="button"
                      variante="fantasma"
                      carregando={apagar.isPending}
                      onClick={() => apagar.mutate()}
                    >
                      Apagar a chave
                    </Botao>
                  )}
                </div>
              ) : null}
              <Campo
                id="ia-chave"
                rotulo={s.temChave ? 'Trocar a chave (opcional)' : 'Chave da Anthropic'}
                dica="Crie em console.anthropic.com → API Keys. Ela fica cifrada e não aparece de novo."
                type="password"
                autoComplete="off"
                value={novaChave}
                onChange={(e) => setNovaChave(e.target.value)}
              />
            </div>
          )}
          {modo !== 'desligada' && (
            <>
              <Marcador
                id="ia-nao-entender"
                rotulo="Responder quando o bot não entender a mensagem (no lugar do “não entendi”)"
                checked={naoEntender}
                onChange={(e) => setNaoEntender(e.target.checked)}
              />
              <Marcador
                id="ia-pedido"
                rotulo="O cliente pode pedir para conversar com o assistente (responde ASSISTENTE)"
                checked={pedido}
                onChange={(e) => setPedido(e.target.checked)}
              />
              <Campo
                id="ia-limite"
                rotulo="Limite de gasto no mês (R$)"
                dica="Ao chegar nele, o bot volta ao menu de sempre até o mês virar. Avisamos em 50%, 80% e 100%."
                inputMode="decimal"
                className="w-48"
                value={limite}
                onChange={(e) => setLimite(e.target.value)}
              />
            </>
          )}
        </fieldset>

        <section
          aria-label="Estimativa de gasto"
          className="rounded-md border border-borda p-3 text-sm"
        >
          <p className="font-semibold">Quanto deve custar por mês</p>
          <p className="text-tinta-suave">
            Pelas {s.mensagensMes} mensagens que o bot recebeu nos últimos 30 dias: só no “não
            entendi”, cerca de {formatarMoeda(s.estimativa.soNaoEntender)}; com muitos clientes
            conversando com o assistente, cerca de {formatarMoeda(s.estimativa.conversa)}.
          </p>
        </section>

        <p className="text-sm text-tinta-suave">
          As mensagens que chegam ao assistente são enviadas à Anthropic para gerar a resposta. Na
          primeira resposta, o cliente vê que está falando com uma IA e como voltar ao menu ou falar
          com a equipe.
        </p>
        {salvo && <Aviso tom="sucesso">Assistente salvo.</Aviso>}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        {dono && (
          <Botao type="submit" className="self-start" carregando={salvar.isPending}>
            Salvar assistente
          </Botao>
        )}
      </form>
    </div>
  );
}

/** Compra de créditos pelo Asaas: o pagamento abre numa aba; o saldo entra quando o Asaas confirma. */
function ComprarCreditos() {
  const [pedirDocumento, setPedirDocumento] = useState(false);
  const [documento, setDocumento] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const comprar = useAcao(
    (corpo: { valorCentavos: number; documento?: string }) =>
      api<{ link: string | null }>('conta/ia/creditos', { corpo }),
    [],
  );
  const pedir = async (valorCentavos: number) => {
    setErro(null);
    setLink(null);
    try {
      const r = await comprar.mutateAsync({
        valorCentavos,
        ...(documento.trim() ? { documento: documento.trim() } : {}),
      });
      setLink(r.link);
      if (r.link) window.open(r.link, '_blank', 'noopener');
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'documento') setPedirDocumento(true);
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível criar a cobrança agora.');
    }
  };
  return (
    <section
      aria-labelledby="ia-comprar"
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
    >
      <h3 id="ia-comprar" className="font-semibold">
        Comprar créditos
      </h3>
      <p className="text-sm text-tinta-suave">
        Pix, boleto ou cartão, pelo Asaas. O saldo entra assim que o pagamento é confirmado.
      </p>
      {pedirDocumento && (
        <Campo
          id="ia-documento"
          rotulo="CPF ou CNPJ de quem paga"
          inputMode="numeric"
          className="w-64"
          value={documento}
          onChange={(e) => setDocumento(e.target.value)}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {PACOTES_CREDITOS_IA.map((v) => (
          <Botao
            key={v}
            variante="secundario"
            carregando={comprar.isPending && comprar.variables?.valorCentavos === v}
            onClick={() => void pedir(v)}
          >
            {formatarMoeda(v)}
          </Botao>
        ))}
      </div>
      {link && (
        <Aviso tom="sucesso">
          Cobrança criada.{' '}
          <a href={link} target="_blank" rel="noopener" className="underline">
            Abrir o pagamento
          </a>
          .
        </Aviso>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </section>
  );
}
