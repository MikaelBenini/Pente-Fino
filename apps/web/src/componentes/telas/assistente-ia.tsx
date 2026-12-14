'use client';

// Bot → Respostas → Assistente com IA (Fase 4, ADR 0020; painel simples, pedido do dono em
// 01/12/2026): perguntas em linguagem simples, uma de cada vez — usar ou não, quando responde, em
// que horário, quem paga e até quanto gastar —, com o resumo em uma frase no topo. O gestor só vê.
import {
  exemplosDoSegmento,
  faltaNaFichaIa,
  formatarMoeda,
  formatarNumero,
  lerMoeda,
  PACOTES_CREDITOS_IA,
  respostasNoPacoteIa,
  PERGUNTAS_FICHA_IA_MAXIMO,
  NOME_ASSISTENTE_MAXIMO,
  perguntasDeTesteIa,
  RECADO_IA_MAXIMO,
  resumoDaConfigIa,
  temAgenda,
  valorParaCampo,
  type ConfigIa,
  type FichaIa,
  type HorarioIa,
  type ModoIa,
  type QuandoIa,
  type SalvarConfigIa,
  type SituacaoIa,
} from '@pente-fino/shared';
import { Botao, Campo, CampoTexto, cn } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { api, ErroApi } from '@/lib/api';
import { useAcao } from '@/lib/consultas';
import { useVocabulario } from '@/lib/vocabulario';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { Estado } from '../pagina';

const chave = ['conta', 'ia'];

export function AssistenteIa() {
  const s = useQuery({ queryKey: chave, queryFn: () => api<SituacaoIa>('conta/ia') });
  return <Estado consulta={s}>{() => <Painel s={s.data!} />}</Estado>;
}

/** Uma pergunta com as opções em linhas grandes (fáceis de tocar no celular). */
function Pergunta<T extends string>({
  id,
  titulo,
  opcoes,
  valor,
  onEscolher,
  desabilitada,
}: {
  id: string;
  titulo: string;
  opcoes: { valor: T; titulo: string; detalhe: ReactNode }[];
  valor: T;
  onEscolher: (v: T) => void;
  desabilitada?: boolean;
}) {
  return (
    <fieldset disabled={desabilitada} className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-lg font-semibold">{titulo}</legend>
      {opcoes.map((o) => (
        <label
          key={o.valor}
          className={cn(
            'flex min-h-14 cursor-pointer items-start gap-3 rounded-md border px-3 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco has-[:disabled]:cursor-default',
            valor === o.valor ? 'border-modulo bg-superficie-2' : 'border-borda',
          )}
        >
          <input
            type="radio"
            name={id}
            value={o.valor}
            checked={valor === o.valor}
            onChange={() => onEscolher(o.valor)}
            className="mt-0.5 size-5 accent-[var(--modulo)]"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-semibold">{o.titulo}</span>
            <span className="text-sm text-tinta-suave">{o.detalhe}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Painel({ s }: { s: SituacaoIa }) {
  const { papeis } = useApp();
  const v = useVocabulario();
  const dono = papeis.includes('dono');
  const [usar, setUsar] = useState<'sim' | 'nao'>(s.config.modo === 'desligada' ? 'nao' : 'sim');
  const [pagamento, setPagamento] = useState<Exclude<ModoIa, 'desligada'>>(
    s.config.modo === 'chave_propria' ? 'chave_propria' : 'creditos',
  );
  const [quando, setQuando] = useState<QuandoIa>(s.config.quando);
  const [horario, setHorario] = useState<HorarioIa>(s.config.horario);
  const [recado, setRecado] = useState(s.config.recado);
  const [noPainel, setNoPainel] = useState<'sim' | 'nao'>(s.config.painel ? 'sim' : 'nao');
  const [quemAvisa, setQuemAvisa] = useState<'assistente' | 'dono'>(
    s.config.avisoPorConta ? 'dono' : 'assistente',
  );
  const [ficha, setFicha] = useState<FichaIa>(s.config.ficha);
  const [limite, setLimite] = useState(valorParaCampo(s.config.limiteMensalCentavos));
  const [novaChave, setNovaChave] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const salvar = useAcao(
    (corpo: SalvarConfigIa) => api<SituacaoIa>('conta/ia', { metodo: 'PUT', corpo }),
    [chave],
  );
  const apagar = useAcao(() => api<SituacaoIa>('conta/ia/chave', { metodo: 'DELETE' }), [chave]);

  const limiteCentavos = lerMoeda(limite);
  const rascunho: ConfigIa = {
    modo: usar === 'nao' ? 'desligada' : pagamento,
    quando,
    horario,
    recado: recado.trim(),
    ficha: {
      ...ficha,
      sobre: ficha.sobre.trim(),
      regras: ficha.regras.trim(),
      naoFazer: ficha.naoFazer.trim(),
      perguntas: ficha.perguntas
        .map((p) => ({ pergunta: p.pergunta.trim(), resposta: p.resposta.trim() }))
        .filter((p) => p.pergunta || p.resposta),
    },
    limiteMensalCentavos: limiteCentavos ?? s.config.limiteMensalCentavos,
    painel: noPainel === 'sim',
    avisoPorConta: quemAvisa === 'dono',
  };
  const ligado = usar === 'sim';
  const mudou = JSON.stringify(rascunho) !== JSON.stringify(s.config) || !!novaChave.trim();
  // Estimativa pelo movimento da conta; abaixo de R$ 1, "R$ 0,00" confundia (teste de 01/12/2026).
  const custo = (q: QuandoIa) =>
    s.mensagensMes === 0
      ? ''
      : s.estimativa[q] < 100
        ? 'Pelo seu movimento, menos de R$ 1 por mês.'
        : `Pelo seu movimento, cerca de ${formatarMoeda(s.estimativa[q])} por mês.`;

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <section
        aria-label="Como o assistente está agora"
        className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
      >
        <p className="text-lg font-semibold text-balance">
          {resumoDaConfigIa(rascunho, formatarMoeda(rascunho.limiteMensalCentavos))}
        </p>
        {s.config.modo !== 'desligada' && (
          <p className="text-sm text-tinta-suave">
            Gasto neste mês: {formatarMoeda(s.gastoMesCentavos)} de{' '}
            {formatarMoeda(s.config.limiteMensalCentavos)}
            {s.config.modo === 'creditos' && <> · Créditos: {formatarMoeda(s.saldoCentavos)}</>}
          </p>
        )}
        {mudou && dono && <p className="text-sm font-semibold">Salve para valer.</p>}
      </section>

      <form
        method="post"
        noValidate
        className="flex flex-col gap-8"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          setSalvo(false);
          if (limiteCentavos === null) return setErro('Informe até quanto gastar por mês.');
          const falta = ligado ? faltaNaFichaIa(rascunho.ficha) : null;
          if (falta) {
            document.getElementById('ia-sobre')?.focus();
            return setErro(falta);
          }
          try {
            await salvar.mutateAsync({
              ...rascunho,
              ...(novaChave.trim() ? { chave: novaChave.trim() } : {}),
            });
            setNovaChave('');
            setSalvo(true);
          } catch (er) {
            setErro(er instanceof ErroApi ? er.message : 'Não foi possível salvar agora.');
          }
        }}
      >
        <Pergunta
          id="ia-usar"
          titulo="Usar o assistente com IA?"
          desabilitada={!dono}
          valor={usar}
          onEscolher={setUsar}
          opcoes={[
            {
              valor: 'nao',
              titulo: 'Não, só o menu',
              detalhe: 'O bot responde com as opções que você escreveu. Sem custo.',
            },
            {
              valor: 'sim',
              titulo: 'Sim, usar o assistente',
              detalhe: `Ele entende o que o cliente escreve, mostra horários, marca, remarca e cancela. Quando não sabe, chama a equipe ${v.t('[[do estabelecimento]]')}.`,
            },
          ]}
        />

        {ligado && (
          <>
            <FichaDoNegocio ficha={ficha} onMudar={setFicha} desabilitada={!dono} />

            <Pergunta
              id="ia-quando"
              titulo="Quando ele responde?"
              desabilitada={!dono}
              valor={quando}
              onEscolher={setQuando}
              opcoes={[
                {
                  valor: 'nao_entender',
                  titulo: 'Só quando o bot não entender',
                  detalhe: (
                    <>
                      No lugar do “não entendi”. O menu continua igual. Mais barato.{' '}
                      {custo('nao_entender')}
                    </>
                  ),
                },
                {
                  valor: 'nao_entender_ou_pedido',
                  titulo: 'Quando o bot não entender ou o cliente pedir',
                  detalhe: (
                    <>
                      O menu ganha a opção de conversar com o assistente (o cliente responde
                      ASSISTENTE). {custo('nao_entender_ou_pedido')}
                    </>
                  ),
                },
                {
                  valor: 'sempre',
                  titulo: 'Sempre, no lugar do menu',
                  detalhe: (
                    <>
                      Toda conversa começa com o assistente; o cliente ainda pode mandar MENU. Gasta
                      mais. {custo('sempre')}
                    </>
                  ),
                },
              ]}
            />

            <Pergunta
              id="ia-horario"
              titulo="Em que horário?"
              desabilitada={!dono}
              valor={horario}
              onEscolher={setHorario}
              opcoes={[
                {
                  valor: 'qualquer',
                  titulo: 'A qualquer hora',
                  detalhe: 'De dia e de noite, aberto ou fechado.',
                },
                {
                  valor: 'fechado',
                  titulo: 'Só fora do horário de funcionamento',
                  detalhe:
                    'À noite, nas folgas e nos feriados. No horário de funcionamento, o bot de sempre.',
                },
                {
                  valor: 'aberto',
                  titulo: 'Só no horário de funcionamento',
                  detalhe: 'Fora do horário de funcionamento, o bot de sempre.',
                },
              ]}
            />

            <Pergunta
              id="ia-aviso"
              titulo="Quem avisa que é uma IA?"
              desabilitada={!dono}
              valor={quemAvisa}
              onEscolher={setQuemAvisa}
              opcoes={[
                {
                  valor: 'assistente',
                  titulo: 'O assistente, na primeira resposta',
                  detalhe: 'O texto do aviso é seu, em Mensagens prontas.',
                },
                {
                  valor: 'dono',
                  titulo: 'Eu já aviso meus clientes na conversa',
                  detalhe:
                    'O assistente responde direto, sem a mensagem de aviso. O cliente precisa saber que fala com uma IA (regra da Anthropic, que fornece o assistente): ao escolher esta opção, você declara que faz esse aviso. Se alguém perguntar, o assistente diz que é uma IA.',
                },
              ]}
            />

            <Pergunta
              id="ia-painel"
              titulo="Usar também no painel, para a gestão?"
              desabilitada={!dono}
              valor={noPainel}
              onEscolher={setNoPainel}
              opcoes={[
                {
                  valor: 'nao',
                  titulo: 'Não, só com os clientes',
                  detalhe: 'O assistente fica só na conversa do WhatsApp.',
                },
                {
                  valor: 'sim',
                  titulo: 'Sim, quero perguntar sobre o negócio',
                  detalhe:
                    'Um botão no topo do painel, para dono e gestor: “como está o mês?”, “quem está com a agenda vazia?”. Também prepara mudanças (preço, despesa, folga, meta), que só valem depois que você confirma. Para responder, os números do negócio vão para a Anthropic, sem telefone, e-mail nem documento de ninguém. Conta no mesmo limite do mês.',
                },
              ]}
            />

            <Pergunta
              id="ia-pagamento"
              titulo="Quem paga?"
              desabilitada={!dono}
              valor={pagamento}
              onEscolher={setPagamento}
              opcoes={[
                {
                  valor: 'creditos',
                  titulo: 'Créditos do Pente Fino',
                  detalhe: 'O jeito mais fácil: compre créditos aqui, por Pix, boleto ou cartão.',
                },
                {
                  valor: 'chave_propria',
                  titulo: 'Minha chave da Anthropic',
                  detalhe:
                    'Para quem já tem conta na Anthropic: o consumo é cobrado direto por ela.',
                },
              ]}
            />

            {pagamento === 'chave_propria' && (
              <div className="flex flex-col gap-2">
                {s.temChave && (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm">Sua chave está guardada e protegida.</p>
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
                )}
                <Campo
                  id="ia-chave"
                  rotulo={s.temChave ? 'Trocar a chave (opcional)' : 'Chave da Anthropic'}
                  dica="Em console.anthropic.com → API Keys. Ela não aparece de novo depois de salva."
                  type="password"
                  autoComplete="off"
                  disabled={!dono}
                  value={novaChave}
                  onChange={(e) => setNovaChave(e.target.value)}
                />
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Campo
                id="ia-limite"
                rotulo="Gastar no máximo, por mês (R$)"
                dica="Chegou nele, o bot volta ao menu até o mês virar. Avisamos em 50%, 80% e 100%."
                inputMode="decimal"
                className="w-48"
                disabled={!dono}
                value={limite}
                onChange={(e) => setLimite(e.target.value)}
              />
            </div>

            <CampoTexto
              id="ia-recado"
              rotulo="Observações para o assistente (opcional)"
              dica={`O jeito do seu negócio, em poucas frases. Ex.: “Sempre ofereça o combo ${exemplosDoSegmento(v.segmento).combo}.” “Não atendemos criança.” Até ${RECADO_IA_MAXIMO} letras.`}
              rows={3}
              maxLength={RECADO_IA_MAXIMO}
              disabled={!dono}
              value={recado}
              onChange={(e) => setRecado(e.target.value)}
            />

            <p className="text-sm text-tinta-suave">
              As mensagens que chegam ao assistente vão para a Anthropic para gerar a resposta.
              {quemAvisa === 'assistente' &&
                ' Na primeira resposta, o cliente vê que fala com uma IA e como voltar ao menu ou chamar a equipe.'}
            </p>
          </>
        )}

        {salvo && <Aviso tom="sucesso">Assistente salvo.</Aviso>}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        {dono && (
          <Botao type="submit" className="self-start" carregando={salvar.isPending}>
            Salvar assistente
          </Botao>
        )}
      </form>

      {s.config.modo === 'creditos' && dono && <ComprarCreditos />}
    </div>
  );
}

/**
 * Ficha do negócio (pedido do dono em 06/12/2026): o que só o dono sabe, para a IA não frustrar o
 * cliente. O resto (tipo de negócio, serviços, endereço, horário, menu do bot) ela já recebe.
 */
function FichaDoNegocio({
  ficha,
  onMudar,
  desabilitada,
}: {
  ficha: FichaIa;
  onMudar: (f: FichaIa) => void;
  desabilitada: boolean;
}) {
  const v = useVocabulario();
  const { usuario } = useApp();
  const comAgenda = temAgenda(usuario.licenca, !!usuario.agenda);
  const mudar = (parte: Partial<FichaIa>) => onMudar({ ...ficha, ...parte });
  const mudarPergunta = (i: number, parte: Partial<FichaIa['perguntas'][number]>) =>
    mudar({ perguntas: ficha.perguntas.map((p, j) => (j === i ? { ...p, ...parte } : p)) });
  const testes = perguntasDeTesteIa(ficha, comAgenda);

  return (
    <fieldset disabled={desabilitada} className="flex min-w-0 flex-col gap-4">
      <legend className="mb-1 text-lg font-semibold">Ficha do negócio</legend>
      <p className="text-sm text-tinta-suave">
        O assistente já sabe o tipo de negócio ({v.nomeSegmento.toLowerCase()}), os serviços e
        preços, o endereço, o horário e as respostas do menu do bot. Conte aqui o que só você sabe:
        é o que evita resposta vaga para o cliente.
      </p>
      <Campo
        id="ia-nome"
        rotulo="Nome do assistente (opcional)"
        dica="Ex.: Bia. Ele se apresenta com esse nome e sempre avisa que é um atendimento automático."
        maxLength={NOME_ASSISTENTE_MAXIMO}
        value={ficha.nome}
        onChange={(e) => mudar({ nome: e.target.value })}
      />
      <CampoTexto
        id="ia-sobre"
        rotulo="O que o negócio faz"
        dica="Uma ou duas frases: o que você oferece, para quem e o que tem de diferente."
        rows={2}
        maxLength={400}
        required
        value={ficha.sobre}
        onChange={(e) => mudar({ sobre: e.target.value })}
      />
      <Pergunta
        id="ia-tom"
        titulo="Jeito de falar"
        desabilitada={desabilitada}
        valor={ficha.tom}
        onEscolher={(tom) => mudar({ tom })}
        opcoes={[
          {
            valor: 'descontraido',
            titulo: 'Descontraído',
            detalhe: 'Simpático, como uma conversa de WhatsApp.',
          },
          { valor: 'formal', titulo: 'Formal', detalhe: 'Educado, sem gírias nem emojis.' },
          {
            valor: 'objetivo',
            titulo: 'Objetivo',
            detalhe: 'Curto e direto: uma ou duas frases por resposta.',
          },
          {
            valor: 'acolhedor',
            titulo: 'Acolhedor',
            detalhe: 'Caloroso e paciente, bom para quem chega com dúvida ou receio.',
          },
        ]}
      />

      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">Perguntas que os clientes sempre fazem</h3>
        {ficha.perguntas.length === 0 && (
          <p className="text-sm text-tinta-suave">
            Ex.: “O que preciso levar?”, “Aceita cartão?”, “Tem estacionamento?”
          </p>
        )}
        {ficha.perguntas.map((p, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-md border border-borda p-3">
            <Campo
              id={`ia-pergunta-${i}`}
              rotulo={`Pergunta ${i + 1}`}
              maxLength={150}
              value={p.pergunta}
              onChange={(e) => mudarPergunta(i, { pergunta: e.target.value })}
            />
            <CampoTexto
              id={`ia-resposta-${i}`}
              rotulo={`Resposta ${i + 1}`}
              rows={2}
              maxLength={400}
              value={p.resposta}
              onChange={(e) => mudarPergunta(i, { resposta: e.target.value })}
            />
            <Botao
              type="button"
              variante="fantasma"
              className="self-start"
              onClick={() => mudar({ perguntas: ficha.perguntas.filter((_, j) => j !== i) })}
            >
              Tirar a pergunta {i + 1}
            </Botao>
          </div>
        ))}
        {ficha.perguntas.length < PERGUNTAS_FICHA_IA_MAXIMO && (
          <Botao
            type="button"
            variante="secundario"
            className="self-start"
            onClick={() =>
              mudar({ perguntas: [...ficha.perguntas, { pergunta: '', resposta: '' }] })
            }
          >
            Adicionar pergunta
          </Botao>
        )}
      </div>

      <CampoTexto
        id="ia-regras"
        rotulo="Regras da casa (opcional)"
        dica="Atraso, cancelamento, formas de pagamento, sinal."
        rows={2}
        maxLength={600}
        value={ficha.regras}
        onChange={(e) => mudar({ regras: e.target.value })}
      />
      <CampoTexto
        id="ia-nao-fazer"
        rotulo="O que o assistente nunca deve prometer (opcional)"
        dica="Ex.: dar desconto, garantir resultado, atender sem horário."
        rows={2}
        maxLength={400}
        value={ficha.naoFazer}
        onChange={(e) => mudar({ naoFazer: e.target.value })}
      />

      <div className="flex flex-col gap-1 rounded-md border border-borda bg-superficie-2 p-3 text-sm">
        <p className="font-semibold">Depois de salvar, teste como cliente</p>
        <ul className="list-disc pl-5">
          {testes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <Link
          href="/bot?aba=testar"
          className="self-start font-semibold underline underline-offset-4 hover:decoration-modulo"
        >
          Testar o bot
        </Link>
      </div>
    </fieldset>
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
      <h3 id="ia-comprar" className="text-lg font-semibold">
        Comprar créditos
      </h3>
      <p className="text-sm text-tinta-suave">
        Pix, boleto ou cartão, pelo Asaas. O saldo entra assim que o pagamento é confirmado.
      </p>
      <p>
        Para experimentar, {formatarMoeda(PACOTES_CREDITOS_IA[0])} rendem cerca de{' '}
        {formatarNumero(respostasNoPacoteIa(PACOTES_CREDITOS_IA[0]))} respostas do assistente.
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
        {PACOTES_CREDITOS_IA.map((valor) => (
          <Botao
            key={valor}
            variante="secundario"
            carregando={comprar.isPending && comprar.variables?.valorCentavos === valor}
            onClick={() => void pedir(valor)}
          >
            {formatarMoeda(valor)}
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
