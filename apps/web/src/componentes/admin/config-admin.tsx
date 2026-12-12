'use client';

import {
  formatarDataHora,
  type ConfiguracaoPublica,
  type FalhaDeEmail,
  type SaudeDoSistema,
  type IaCreditosNaTela,
  type ResultadoTesteIa,
  type ResultadoTesteSmtp,
  type SmtpNaTela,
  emailDoModelo,
  modeloPersonalizadoSchema,
  montarEmail,
  variaveisDesconhecidas,
  EXEMPLO_VARIAVEIS,
  SEGMENTOS,
  vocabulario,
  type ChaveModeloEmail,
  type ModeloEmailNaTela,
  formatarData,
  lerMoeda,
  type TabelaPrecosPlanos,
  type CupomNaTela,
  type EventoDaAuditoria,
  type PublicoAviso,
  mascararTelefone,
  NOME_PLANO,
  PLANOS,
  TEXTO_MOTIVO_RECUSA,
  avisoGeralSchema,
  configClubeOnlineSchema,
  configTesteSchema,
  cupomSchema,
  tabelaPrecosPlanosSchema,
} from '@pente-fino/shared';
import { Abas, Botao, Campo, CampoTexto, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useRef, useState, type ReactNode } from 'react';
import { ErroApi } from '@/lib/api';
import { errosPorCampo } from '@/lib/validacao';
import { Aviso } from '../aviso';
import { Estado, Ficha, Tabela, td, th } from '../pagina';
import { adminApi } from './admin-api';
import { FaixaAvisoGeral } from '../faixa-aviso-geral';
import { PublicoDoAviso, publicoLimpo, useAlcanceDoAviso } from './publico-aviso';
import { LimpezaNaSaude } from './limpeza-admin';
import { NotaFiscalAdmin, NotasNaSaude } from './nota-fiscal-admin';
import { useTabelasAdmin } from './precos-admin';
import { RespostasChatAdmin } from './respostas-chat-admin';
import { ResultadoCupons } from './resultado-cupons';
import { deCampoSeguro, paraCampo } from '@/lib/campo-data-hora';
import { CampoTelefone } from '../campos';

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível salvar.';
function Salvar({
  rotulo,
  enviar,
  bloqueado = null,
  variante,
}: {
  rotulo: string;
  enviar: () => Promise<void>;
  /** O que falta corrigir: desabilita o botão e diz o motivo ao lado. */
  bloqueado?: string | null;
  variante?: 'secundario';
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Botao
        className="self-start"
        variante={variante}
        disabled={!!bloqueado}
        carregando={enviando}
        onClick={async () => {
          setErro(null);
          setOk(false);
          setEnviando(true);
          try {
            await enviar();
            setOk(true);
          } catch (e) {
            setErro(mensagemDe(e));
          } finally {
            setEnviando(false);
          }
        }}
      >
        {rotulo}
      </Botao>
      {bloqueado && <p className="text-sm text-tinta-suave">Para salvar: {bloqueado}</p>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {ok && (
        <p role="status" className="text-sm text-acao-texto">
          Salvo.
        </p>
      )}
    </div>
  );
}

type AreaConfig = 'comercial' | 'comunicacao' | 'financeiro' | 'atendimento' | 'integracoes';

/**
 * Configurações da plataforma em cinco áreas (reteste de 07/12/2026: 11 seções numa página só,
 * com uns 12.800 px no celular). Cada área mostra primeiro o que está em vigor; os formulários de
 * criar abrem sob demanda.
 */
export function ConfiguracoesAdmin({ onIrPara }: { onIrPara: (aba: string) => void }) {
  const config = useQuery({
    queryKey: ['admin', 'configuracoes'],
    queryFn: () => adminApi<ConfiguracaoPublica>('configuracoes'),
  });
  const [area, setArea] = useState<AreaConfig>('comercial');
  const comConfig = (f: (c: ConfiguracaoPublica) => ReactNode) => (
    <Estado consulta={config}>{() => f(config.data!)}</Estado>
  );
  const coluna = (...filhos: ReactNode[]) => <div className="flex flex-col gap-6">{filhos}</div>;
  return (
    <Abas
      rotulo="Configurações"
      atual={area}
      onTrocar={(id) => setArea(id as AreaConfig)}
      abas={[
        {
          id: 'comercial',
          rotulo: 'Comercial',
          conteudo: coluna(
            <PrecosAdmin key="precos" onIrPara={onIrPara} />,
            <CuponsAdmin key="cupons" onIrPara={onIrPara} />,
            comConfig((c) => <TesteGratis key="teste" c={c} />),
          ),
        },
        {
          id: 'comunicacao',
          rotulo: 'Comunicação',
          conteudo: coluna(
            comConfig((c) => <AvisoGeralAdmin key="aviso" c={c} />),
            <ModelosEmailAdmin key="modelos" />,
            comConfig((c) => <WhatsappComercial key="whatsapp" c={c} />),
          ),
        },
        {
          id: 'financeiro',
          rotulo: 'Financeiro e fiscal',
          conteudo: coluna(
            comConfig((c) => <NotaFiscalAdmin key="nota" atual={c.notaFiscal} />),
            comConfig((c) => <TaxaClube key="taxa" c={c} />),
          ),
        },
        { id: 'atendimento', rotulo: 'Atendimento', conteudo: <RespostasChatAdmin /> },
        {
          id: 'integracoes',
          rotulo: 'Integrações',
          conteudo: coluna(<SmtpAdmin key="smtp" />, <IaCreditosAdmin key="ia" />),
        },
      ]}
    />
  );
}

const cartao = 'flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4';

function useAtualizarConfig() {
  const cliente = useQueryClient();
  return () => cliente.invalidateQueries({ queryKey: ['admin', 'configuracoes'] });
}

/** Aviso no topo do painel: período validado na edição, prévia e confirmação com o alcance. */
function AvisoGeralAdmin({ c }: { c: ConfiguracaoPublica }) {
  const atualizar = useAtualizarConfig();
  const agora = new Date();
  const [texto, setTexto] = useState(c.avisoGeral?.texto ?? '');
  const [tom, setTom] = useState(c.avisoGeral?.tom ?? 'info');
  const [inicio, setInicio] = useState(paraCampo(c.avisoGeral?.inicio ?? agora.toISOString()));
  const [fim, setFim] = useState(
    paraCampo(c.avisoGeral?.fim ?? new Date(agora.getTime() + 86_400_000).toISOString()),
  );
  // Admin F8: para quem vai o aviso (nada marcado = todas as contas).
  const [publico, setPublico] = useState<PublicoAviso>(c.avisoGeral?.publico ?? {});
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [publicado, setPublicado] = useState(false);
  const alcance = useAlcanceDoAviso(publico);

  // Reteste de 07/12/2026: com o fim antes do início, "Publicar aviso" continuava ativo.
  const corpo = {
    texto,
    tom,
    inicio: deCampoSeguro(inicio),
    fim: deCampoSeguro(fim),
    publico: publicoLimpo(publico),
  };
  const erros = errosPorCampo(avisoGeralSchema, corpo);
  if (!erros.fim && corpo.fim && Date.parse(corpo.fim) <= agora.getTime())
    erros.fim = 'O fim já passou: escolha uma data futura.';
  const falta = texto.trim().length < 5 ? 'Escreva o aviso (pelo menos 5 letras).' : null;
  const pode = !falta && Object.keys(erros).length === 0;

  async function publicar() {
    setEnviando(true);
    setErroEnvio(null);
    try {
      await adminApi('configuracoes/aviso-geral', { metodo: 'PUT', corpo: { aviso: corpo } });
      await atualizar();
      setPublicado(true);
      setConfirmando(false);
    } catch (e) {
      setErroEnvio(mensagemDe(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-labelledby="titulo-aviso-geral" className={cartao}>
      <h2 id="titulo-aviso-geral" className="text-lg font-semibold">
        Aviso geral
      </h2>
      <p className="text-sm text-tinta-suave">
        {c.avisoGeral
          ? `No ar de ${formatarDataHora(c.avisoGeral.inicio)} a ${formatarDataHora(c.avisoGeral.fim)}.`
          : 'Nenhum aviso no ar.'}{' '}
        Aparece no topo do painel entre o início e o fim, para todas as contas ou só para o público
        escolhido.
      </p>
      <Campo
        id="aviso-texto"
        rotulo="Texto"
        value={texto}
        erro={texto && falta ? falta : undefined}
        onChange={(e) => {
          setTexto(e.target.value);
          setPublicado(false);
        }}
      />
      <div className="max-w-xs">
        <Selecao
          id="aviso-tom"
          rotulo="Tipo"
          value={tom}
          onChange={(e) => setTom(e.target.value as typeof tom)}
          opcoes={[
            { valor: 'info', rotulo: 'Novidade' },
            { valor: 'manutencao', rotulo: 'Manutenção' },
          ]}
        />
      </div>
      {/* Duas colunas largas: no computador a hora cabia cortada em três colunas. */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          id="aviso-inicio"
          rotulo="De"
          type="datetime-local"
          dica="Horário de Brasília"
          value={inicio}
          erro={erros.inicio}
          onChange={(e) => setInicio(e.target.value)}
        />
        <Campo
          id="aviso-fim"
          rotulo="Até"
          type="datetime-local"
          dica="Horário de Brasília"
          min={inicio || undefined}
          value={fim}
          erro={erros.fim}
          onChange={(e) => setFim(e.target.value)}
        />
      </div>
      <PublicoDoAviso publico={publico} onMudar={setPublico} />
      {texto.trim() && corpo.inicio && corpo.fim && (
        <figure aria-label="Prévia do aviso" className="flex flex-col gap-1">
          <figcaption className="text-sm font-semibold text-tinta-suave">
            Prévia: como a conta vê no topo do painel
          </figcaption>
          <div className="overflow-hidden rounded-md border border-borda">
            <FaixaAvisoGeral aviso={{ texto, tom, inicio: corpo.inicio, fim: corpo.fim }} previa />
          </div>
        </figure>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Botao disabled={!pode} onClick={() => setConfirmando(true)}>
          Publicar aviso
        </Botao>
        {c.avisoGeral && (
          <Salvar
            rotulo="Tirar o aviso"
            variante="secundario"
            enviar={async () => {
              await adminApi('configuracoes/aviso-geral', {
                metodo: 'PUT',
                corpo: { aviso: null },
              });
              setTexto('');
              await atualizar();
            }}
          />
        )}
      </div>
      {!pode && (
        <p className="text-sm text-tinta-suave" role="status">
          Para publicar: {falta ?? erros.inicio ?? erros.fim ?? Object.values(erros)[0]}
        </p>
      )}
      {publicado && (
        <p role="status" className="text-sm text-acao-texto">
          Aviso publicado.
        </p>
      )}
      <ModalConfirmacao
        aberto={confirmando}
        titulo="Publicar o aviso?"
        textoConfirmar="Publicar aviso"
        carregando={enviando}
        onCancelar={() => setConfirmando(false)}
        onConfirmar={() => void publicar()}
        descricao={
          <span className="flex flex-col gap-2">
            <span>
              <strong>{alcance.descricao}</strong>
              {alcance.veem !== null &&
                ` · ${alcance.veem} ${alcance.veem === 1 ? 'conta vê' : 'contas veem'} hoje`}
            </span>
            {corpo.inicio && corpo.fim && (
              <span>
                De {formatarDataHora(corpo.inicio)} a {formatarDataHora(corpo.fim)}.
              </span>
            )}
            <span className="rounded-md border border-borda p-2">{texto}</span>
            {erroEnvio && <span className="text-perigo-texto">{erroEnvio}</span>}
          </span>
        }
      />
    </section>
  );
}

function TesteGratis({ c }: { c: ConfiguracaoPublica }) {
  const atualizar = useAtualizarConfig();
  const [dias, setDias] = useState(String(c.teste.dias));
  const [versao, setVersao] = useState(c.teste.versaoTermos);
  const corpo = { dias: Number(dias) || 0, versaoTermos: versao };
  const erros = errosPorCampo(configTesteSchema, corpo);
  return (
    <section aria-labelledby="titulo-teste-gratis" className={cartao}>
      <h2 id="titulo-teste-gratis" className="text-lg font-semibold">
        Teste grátis e termos
      </h2>
      <p className="text-sm text-tinta-suave">
        Em vigor: {c.teste.dias} dias de teste, termos de{' '}
        {formatarData(`${c.teste.versaoTermos}T12:00:00Z`)}. Vale para quem se cadastra pelo site a
        partir de agora; quem já está em teste não muda.
      </p>
      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <Campo
          id="teste-dias"
          rotulo="Dias de teste"
          inputMode="numeric"
          dica="De 1 a 60."
          value={dias}
          erro={erros.dias}
          onChange={(e) => setDias(e.target.value.replace(/\D/g, ''))}
        />
        <Campo
          id="teste-versao"
          rotulo="Versão dos termos em vigor"
          type="date"
          dica="O cadastro grava o aceite desta versão."
          value={versao}
          erro={erros.versaoTermos}
          onChange={(e) => setVersao(e.target.value)}
        />
      </div>
      <Salvar
        rotulo="Salvar teste e termos"
        bloqueado={Object.values(erros)[0] ?? null}
        enviar={async () => {
          await adminApi('configuracoes/teste', { metodo: 'PUT', corpo });
          await atualizar();
        }}
      />
    </section>
  );
}

function TaxaClube({ c }: { c: ConfiguracaoPublica }) {
  const atualizar = useAtualizarConfig();
  const [taxa, setTaxa] = useState(
    (c.clubeOnline.taxaBp / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }),
  );
  const pct = taxa.trim() === '' ? Number.NaN : Number(taxa.replace(',', '.'));
  const taxaBp = Number.isFinite(pct) ? Math.round(pct * 100) : Number.NaN;
  const erro = Number.isNaN(taxaBp)
    ? 'Digite a taxa em %, ex.: 5 ou 2,5.'
    : errosPorCampo(configClubeOnlineSchema, { taxaBp }).taxaBp;
  return (
    <section aria-labelledby="titulo-clube-online" className={cartao}>
      <h2 id="titulo-clube-online" className="text-lg font-semibold">
        Clube online: taxa da plataforma
      </h2>
      <p className="text-sm text-tinta-suave">
        Em vigor: {(c.clubeOnline.taxaBp / 100).toLocaleString('pt-BR')}% de cada mensalidade do
        clube paga pelo link (o resto vai direto para a conta do negócio no Asaas). Vale para as
        assinaturas novas; as que já existem seguem com a taxa de quando o cliente assinou.
      </p>
      <div className="max-w-56">
        <Campo
          id="clube-taxa"
          rotulo="Taxa (%)"
          inputMode="decimal"
          dica="De 0 a 20%. 0 zera."
          value={taxa}
          erro={erro}
          onChange={(e) => setTaxa(e.target.value.replace(/[^\d,.]/g, ''))}
        />
      </div>
      <Salvar
        rotulo="Salvar taxa do clube"
        bloqueado={erro ?? null}
        enviar={async () => {
          await adminApi('configuracoes/clube-online', { metodo: 'PUT', corpo: { taxaBp } });
          await atualizar();
        }}
      />
    </section>
  );
}

function WhatsappComercial({ c }: { c: ConfiguracaoPublica }) {
  const atualizar = useAtualizarConfig();
  const [whatsapp, setWhatsapp] = useState(mascararTelefone(c.contatoSite.whatsapp));
  return (
    <section aria-labelledby="titulo-contato-site" className={cartao}>
      <h2 id="titulo-contato-site" className="text-lg font-semibold">
        WhatsApp comercial do site
      </h2>
      <p className="text-sm text-tinta-suave">
        Aparece no rodapé e no fim da página de vendas, com a mensagem pronta. Os cliques contam em
        &ldquo;Visitantes da página de vendas&rdquo;. Vazio tira o WhatsApp do site.
      </p>
      <div className="max-w-xs">
        <CampoTelefone
          id="contato-site-whatsapp"
          rotulo="WhatsApp com DDD"
          valor={whatsapp}
          onValor={setWhatsapp}
        />
      </div>
      <Salvar
        rotulo="Salvar WhatsApp"
        enviar={async () => {
          await adminApi('configuracoes/contato-site', { metodo: 'PUT', corpo: { whatsapp } });
          await atualizar();
        }}
      />
    </section>
  );
}

/** Saúde do sistema: banco, filas, WhatsApp que caiu e erros das últimas 24 h. */
/** Um número do servidor (admin U9), em destaque quando pede atenção. */
function ItemServidor({
  rotulo,
  valor,
  detalhe,
  alerta = false,
}: {
  rotulo: string;
  valor: string;
  detalhe: string;
  alerta?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-1 rounded-lg border bg-superficie p-3 ${alerta ? 'border-perigo' : 'border-borda'}`}
    >
      <dt className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">{rotulo}</dt>
      <dd className={`font-semibold ${alerta ? 'text-perigo-texto' : ''}`}>{valor}</dd>
      <dd className="text-sm text-tinta-suave">{detalhe}</dd>
    </div>
  );
}

type AbaSaude = 'servidor' | 'whatsapp' | 'erros' | 'integracoes';

/** O que pede atenção agora, com a aba onde está o detalhe (reorganizado em 16/11/2026). */
function problemasDaSaude(d: SaudeDoSistema): { texto: string; aba: AbaSaude }[] {
  const p: { texto: string; aba: AbaSaude }[] = [];
  if (d.banco !== 'ok') p.push({ texto: 'Banco de dados com falha', aba: 'servidor' });
  if (d.worker.parado)
    p.push({ texto: 'Worker parado: o bot, os lembretes e as rotinas não saem', aba: 'servidor' });
  if (!d.backup) p.push({ texto: 'O backup ainda não rodou', aba: 'servidor' });
  else if (!d.backup.ok) p.push({ texto: 'O último backup falhou', aba: 'servidor' });
  else if (d.backup.atrasado) p.push({ texto: 'Backup atrasado (mais de 26 h)', aba: 'servidor' });
  if (d.servidor && (d.servidor.discoPct > 80 || d.servidor.memoriaPct > 90))
    p.push({ texto: 'Disco ou memória quase cheios', aba: 'servidor' });
  if (d.servidor?.tlsDias != null && d.servidor.tlsDias < 14)
    p.push({ texto: 'Certificado HTTPS vence em menos de 14 dias', aba: 'servidor' });
  if (d.ipsInternos.acessos > 0)
    p.push({ texto: 'Acessos à administração com IP interno', aba: 'servidor' });
  if (d.conexoesCaidas.length)
    p.push({ texto: `${d.conexoesCaidas.length} WhatsApp desconectado(s)`, aba: 'whatsapp' });
  const pausados = (d.numerosEmRisco ?? []).filter((n) => n.pausadoAte).length;
  if (pausados)
    p.push({
      texto: `${pausados} número(s) com as automáticas pausadas por risco`,
      aba: 'whatsapp',
    });
  const atrasadas = d.rotinas.filter((r) => r.atrasada).length;
  if (atrasadas) p.push({ texto: `${atrasadas} rotina(s) atrasada(s)`, aba: 'whatsapp' });
  if (d.errosRecentes.length)
    p.push({ texto: `${d.errosRecentes.length} erro(s) nas últimas 24 h`, aba: 'erros' });
  if (d.segredosCurtos.length) p.push({ texto: 'Segredo de webhook curto', aba: 'integracoes' });
  if (d.buscadores && !d.buscadores.googleVerificado)
    p.push({ texto: 'Google Search Console não verificado', aba: 'integracoes' });
  return p;
}

export function SaudeAdmin() {
  const s = useQuery({
    queryKey: ['admin', 'saude'],
    queryFn: () => adminApi<SaudeDoSistema>('saude'),
    refetchInterval: 30_000,
  });
  const [aba, setAba] = useState<AbaSaude>('servidor');
  return (
    <Estado consulta={s}>
      {() => {
        const d = s.data!;
        const problemas = problemasDaSaude(d);
        return (
          <div className="flex flex-col gap-6">
            {/* Resumo: tudo certo, ou só o que pede atenção, com o caminho para o detalhe. */}
            {problemas.length === 0 ? (
              <Aviso tom="sucesso">
                <p className="font-semibold">Tudo certo.</p>
                <p className="mt-1">Banco, worker, backup, servidor e integrações sem problema.</p>
              </Aviso>
            ) : (
              <Aviso tom="aviso">
                <p className="font-semibold">
                  {problemas.length === 1
                    ? '1 ponto pede atenção:'
                    : `${problemas.length} pontos pedem atenção:`}
                </p>
                <ul className="mt-1 flex flex-col gap-1">
                  {problemas.map((x) => (
                    <li key={x.texto} className="flex flex-wrap items-center gap-2">
                      <span>• {x.texto}</span>
                      <button
                        type="button"
                        onClick={() => setAba(x.aba)}
                        className="min-h-11 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
                      >
                        ver
                      </button>
                    </li>
                  ))}
                </ul>
              </Aviso>
            )}
            <Abas
              rotulo="Saúde do sistema"
              atual={aba}
              onTrocar={(id) => setAba(id as AbaSaude)}
              abas={[
                { id: 'servidor', rotulo: 'Servidor', conteudo: <SaudeServidor d={d} /> },
                {
                  id: 'whatsapp',
                  rotulo: 'WhatsApp e rotinas',
                  conteudo: <SaudeWhatsappERotinas d={d} />,
                },
                { id: 'erros', rotulo: 'Erros e e-mails', conteudo: <SaudeErros d={d} /> },
                { id: 'integracoes', rotulo: 'Integrações', conteudo: <SaudeIntegracoes d={d} /> },
              ]}
            />
          </div>
        );
      }}
    </Estado>
  );
}

/** Banco, worker, versão, backup, disco e certificado. */
function SaudeServidor({ d }: { d: SaudeDoSistema }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-2">
        Banco de dados:{' '}
        <Ficha tom={d.banco === 'ok' ? 'acao' : 'perigo'}>
          {d.banco === 'ok' ? 'No ar' : 'Falha'}
        </Ficha>
      </p>
      <p className="flex flex-wrap items-center gap-2">
        Worker (bot, lembretes e rotinas):{' '}
        <Ficha tom={d.worker.parado ? 'perigo' : 'acao'}>
          {d.worker.parado ? 'Parado' : 'No ar'}
        </Ficha>
        {d.worker.ultimoBatimento && (
          <span className="text-sm text-tinta-suave">
            último sinal {formatarDataHora(d.worker.ultimoBatimento)}
          </span>
        )}
      </p>
      {d.worker.parado && (
        <Aviso tom="erro">
          O worker não dá sinal há mais de 2 minutos: o bot não responde e lembretes e rotinas não
          saem. Veja os logs do contêiner worker na VPS (docs/producao.md).
        </Aviso>
      )}
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ItemServidor
          rotulo="Versão em produção"
          valor={d.versao.versao}
          detalhe={`no ar desde ${formatarDataHora(d.versao.iniciadaEm)}`}
        />
        <ItemServidor
          rotulo="Último backup"
          valor={
            !d.backup
              ? 'Ainda não rodou'
              : d.backup.ok
                ? `${formatarDataHora(d.backup.quando)}${d.backup.tamanho ? ` · ${d.backup.tamanho}` : ''}`
                : 'Falhou'
          }
          detalhe={
            !d.backup
              ? 'O backup.sh grava aqui a cada execução (docs/restaurar.md).'
              : !d.backup.ok
                ? (d.backup.erro ?? 'Veja o log do cron na VPS.')
                : d.backup.externo
                  ? 'Cópia também no armazenamento externo'
                  : 'Só na VPS (sem armazenamento externo)'
          }
          alerta={!d.backup || !d.backup.ok || d.backup.atrasado}
        />
        <ItemServidor
          rotulo="Disco"
          valor={d.servidor ? `${d.servidor.discoPct}% usado` : 'Sem leitura'}
          detalhe={
            d.servidor
              ? `memória ${d.servidor.memoriaPct}% · lido ${formatarDataHora(d.servidor.quando)}`
              : 'O vigia.sh grava aqui a cada 5 minutos.'
          }
          alerta={!!d.servidor && (d.servidor.discoPct > 80 || d.servidor.memoriaPct > 90)}
        />
        <ItemServidor
          rotulo="Certificado HTTPS"
          valor={d.servidor?.tlsAte ? `até ${formatarData(d.servidor.tlsAte)}` : 'Sem leitura'}
          detalhe="O Caddy renova sozinho uns 30 dias antes."
          alerta={d.servidor?.tlsDias != null && d.servidor.tlsDias < 14}
        />
      </dl>
      {d.ipsInternos.acessos > 0 && (
        <Aviso tom="aviso">
          {d.ipsInternos.acessos} acesso(s) à administração nos últimos 7 dias chegaram com IP
          interno (rede do Docker)
          {d.ipsInternos.ultimo ? `, o último em ${formatarDataHora(d.ipsInternos.ultimo)}` : ''}: a
          auditoria não guarda o IP real de quem entrou. Em geral, é acesso por IPv6 com a rede do
          Docker só em IPv4. Veja &quot;IP real na auditoria&quot; em docs/producao.md.
        </Aviso>
      )}
      <LimpezaNaSaude execucoes={d.limpeza} />
    </div>
  );
}

const pctSair = (s: { proativas: number; saidas: number }) =>
  s.proativas ? (s.saidas / s.proativas) * 100 : 0;

/**
 * SAIR por semana somando as contas (sugestão aprovada em 27/11/2026): a parte das automáticas
 * que virou pedido de parar. Subiu de repente: algum texto padrão do bot pode estar incomodando.
 */
function RiscoSemanal({ semanas }: { semanas: NonNullable<SaudeDoSistema['riscoSemanal']> }) {
  const maximo = Math.max(3, ...semanas.map(pctSair));
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return (
    <figure className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4">
      <figcaption className="text-lg font-semibold">SAIR por semana, todas as contas</figcaption>
      <p className="text-sm text-tinta-suave">
        A parte das mensagens automáticas que virou pedido de parar. Acima de 3% pausa o número; se
        subir para todo mundo de uma vez, revise os textos padrão do bot.
      </p>
      <div className="flex h-28 items-end gap-2 border-b border-borda" aria-hidden>
        {semanas.map((s) => (
          <div
            key={s.semana}
            className="group relative flex h-full flex-1 items-end"
            title={`Semana de ${dm(s.semana)}: ${pctSair(s).toFixed(1).replace('.', ',')}% (${s.saidas} SAIR em ${s.proativas} automáticas, ${s.pausas} pausas)`}
          >
            <div
              className={`w-full rounded-t-[4px] group-hover:opacity-80 ${pctSair(s) >= 3 ? 'bg-perigo' : 'bg-acao'}`}
              style={{ height: pctSair(s) ? `${(pctSair(s) / maximo) * 100}%` : 0 }}
            />
          </div>
        ))}
      </div>
      <table className="text-sm">
        <caption className="sr-only">Automáticas, SAIR e pausas por semana</caption>
        <thead>
          <tr className="text-left text-tinta-suave">
            <th scope="col" className="font-medium">
              Semana de
            </th>
            <th scope="col" className="text-right font-medium">
              Automáticas
            </th>
            <th scope="col" className="text-right font-medium">
              SAIR
            </th>
            <th scope="col" className="text-right font-medium">
              %
            </th>
            <th scope="col" className="text-right font-medium">
              Pausas
            </th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {semanas.map((s) => (
            <tr key={s.semana} className="border-t border-borda">
              <th scope="row" className="py-1 text-left font-normal">
                {dm(s.semana)}
              </th>
              <td className="text-right">{s.proativas}</td>
              <td className="text-right">{s.saidas}</td>
              <td className="text-right">{pctSair(s).toFixed(1).replace('.', ',')}%</td>
              <td className="text-right">{s.pausas}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** WhatsApp que caiu, rotinas automáticas, filas e webhooks recusados. */
function SaudeWhatsappERotinas({ d }: { d: SaudeDoSistema }) {
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="titulo-caidas" className="flex flex-col gap-2">
        <h2 id="titulo-caidas" className="text-lg font-semibold">
          WhatsApp que caiu
        </h2>
        {d.conexoesCaidas.length === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhuma conexão caída.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm" aria-label="Conexões caídas">
            {d.conexoesCaidas.map((c) => (
              <li
                key={`${c.contaId}-${c.unidade}`}
                className="flex justify-between gap-3 border-b border-borda py-1"
              >
                <span>
                  {c.conta} · {c.unidade}
                  {c.numero ? ` · ${c.numero}` : ''}
                </span>
                <span className="tabular-nums text-tinta-suave">
                  desde {formatarDataHora(c.caiuEm)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="titulo-risco" className="flex flex-col gap-2">
        <h2 id="titulo-risco" className="text-lg font-semibold">
          Números em risco
        </h2>
        <p className="text-sm text-tinta-suave">
          Automáticas pausadas pela proteção, ou 3 ou mais SAIR ou falhas de envio nas últimas 24 h.
          Fale com a conta antes que o WhatsApp restrinja o número (chip só para o bot, menos
          mensagens automáticas, texto mais pessoal).
        </p>
        {(d.numerosEmRisco ?? []).length === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhum número em risco.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm" aria-label="Números em risco">
            {d.numerosEmRisco!.map((n) => (
              <li
                key={`${n.contaId}-${n.unidade}`}
                className="flex flex-wrap justify-between gap-x-3 border-b border-borda py-1"
              >
                <span className="flex items-center gap-2">
                  {n.conta} · {n.unidade}
                  {n.numero ? ` · ${n.numero}` : ''}
                  {n.pausadoAte && (
                    <Ficha tom="perigo">Pausado até {formatarDataHora(n.pausadoAte)}</Ficha>
                  )}
                </span>
                <span className="tabular-nums text-tinta-suave">
                  {n.saidas24h} SAIR · {n.falhas24h} falhas · {n.proativas24h} automáticas em 24 h
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {d.riscoSemanal && d.riscoSemanal.length > 0 && <RiscoSemanal semanas={d.riscoSemanal} />}
      <section aria-labelledby="titulo-rotinas" className="flex flex-col gap-2">
        <h2 id="titulo-rotinas" className="text-lg font-semibold">
          Rotinas automáticas
        </h2>
        <ul className="flex flex-col gap-1 text-sm" aria-label="Rotinas automáticas">
          {d.rotinas.map((r) => (
            <li
              key={r.rotina}
              className="flex flex-wrap justify-between gap-x-3 border-b border-borda py-1"
            >
              <span className="flex items-center gap-2">
                {r.nome}
                {r.atrasada && <Ficha tom="perigo">Atrasada</Ficha>}
              </span>
              <span className="tabular-nums text-tinta-suave">
                {r.ultima
                  ? `${formatarDataHora(r.ultima)}${r.resultado ? ` · ${r.resultado}` : ''}`
                  : 'ainda não rodou desde a atualização'}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <Tabela rotulo="Filas">
        <thead>
          <tr className="border-b border-borda">
            {['Fila', 'Esperando', 'Agendados', 'Rodando', 'Falhas guardadas'].map((c) => (
              <th key={c} scope="col" className={th}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.filas.map((f) => (
            <tr key={f.fila} className="border-b border-borda">
              <th scope="row" className={`${td} font-semibold`}>
                {f.fila}
              </th>
              <td className={`${td} tabular-nums`}>{f.esperando}</td>
              <td className={`${td} tabular-nums`}>{f.agendados}</td>
              <td className={`${td} tabular-nums`}>{f.ativos}</td>
              <td className={`${td} tabular-nums`}>{f.falhas}</td>
            </tr>
          ))}
        </tbody>
      </Tabela>
      <section aria-labelledby="titulo-webhooks" className="flex flex-col gap-2">
        <h2 id="titulo-webhooks" className="text-lg font-semibold">
          Webhooks recusados
        </h2>
        <p className="text-sm text-tinta-suave">
          Chamadas ao Asaas ou ao WhatsApp com o segredo errado nos últimos 7 dias:{' '}
          <strong className="tabular-nums text-tinta">{d.webhooksRecusados.total7Dias}</strong>.
          Depois de 20 erros em 10 minutos, o endereço fica bloqueado por 10 minutos.
        </p>
        {d.webhooksRecusados.ultimos.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm" aria-label="Últimas recusas">
            {d.webhooksRecusados.ultimos.map((w, i) => (
              <li key={i} className="flex justify-between gap-3 border-b border-borda py-1">
                <span>
                  {w.rota === 'asaas' ? 'Asaas' : 'WhatsApp'} · {w.ip ?? 'IP desconhecido'}
                  {w.evento && ` · ${w.evento}`}
                  {w.motivo && (
                    <span className="block text-tinta-suave">{TEXTO_MOTIVO_RECUSA[w.motivo]}</span>
                  )}
                </span>
                <span className="tabular-nums text-tinta-suave">{formatarDataHora(w.quando)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Erros das filas nas últimas 24 h e os e-mails que não saíram. */
function SaudeErros({ d }: { d: SaudeDoSistema }) {
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="titulo-erros" className="flex flex-col gap-2">
        <h2 id="titulo-erros" className="text-lg font-semibold">
          Erros das últimas 24 h
        </h2>
        {d.errosRecentes.length === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhum erro.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm" aria-label="Erros recentes">
            {d.errosRecentes.map((e, i) => (
              <li key={i} className="flex flex-col border-b border-borda py-1">
                <span>
                  <strong>{e.fila}</strong> · {e.tipo} ·{' '}
                  <span className="tabular-nums text-tinta-suave">
                    {formatarDataHora(e.quando)}
                  </span>
                </span>
                <span className="text-tinta-suave">{e.motivo}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <EmailsQueNaoSairam />
    </div>
  );
}

/** Asaas, Google Search Console, nota fiscal e segredos dos webhooks. */
function SaudeIntegracoes({ d }: { d: SaudeDoSistema }) {
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ItemServidor
          rotulo="Webhook do Asaas"
          valor={d.webhookAsaas ? formatarDataHora(d.webhookAsaas.quando) : 'Nenhum aviso ainda'}
          detalhe={
            d.webhookAsaas
              ? `${d.webhookAsaas.evento} · ${d.webhookAsaas.resultado}`
              : 'Último aviso de cobrança que chegou do Asaas'
          }
        />
        {d.buscadores && (
          <ItemServidor
            rotulo="Google Search Console"
            valor={d.buscadores.googleVerificado ? 'Verificado' : 'Não verificado'}
            detalhe={
              d.buscadores.googleVerificado
                ? `${d.buscadores.dominio}: o Google lê o sitemap; o Bing pode importar dele.`
                : `Sem o TXT do Google no DNS de ${d.buscadores.dominio}. Passo a passo em docs/producao.md, "Buscadores".`
            }
            alerta={!d.buscadores.googleVerificado}
          />
        )}
      </dl>
      {d.segredosCurtos.length > 0 && (
        <Aviso tom="aviso">
          Segredo de webhook com menos de 32 caracteres: {d.segredosCurtos.join(', ')}. Gere um novo
          (openssl rand -hex 32), troque no .env do servidor e, no caso do Asaas, também no webhook
          do painel do Asaas.
        </Aviso>
      )}
      <NotasNaSaude n={d.notasFiscais} />
    </div>
  );
}

/** SMTP da administração: a senha vai cifrada e nunca volta; sem configuração, vale o .env. */
export function SmtpAdmin() {
  const q = useQuery({
    queryKey: ['admin', 'smtp'],
    queryFn: () => adminApi<{ smtp: SmtpNaTela | null }>('configuracoes/smtp'),
  });
  return <Estado consulta={q}>{() => <FormSmtp atual={q.data!.smtp} />}</Estado>;
}

interface Resultado {
  ok: boolean;
  texto: string;
  detalhe?: string | undefined;
}

function FormSmtp({ atual }: { atual: SmtpNaTela | null }) {
  const cliente = useQueryClient();
  const [host, setHost] = useState(atual?.host ?? '');
  const [porta, setPorta] = useState(String(atual?.porta ?? 587));
  const [seguro, setSeguro] = useState(atual?.seguro ?? false);
  const [usuario, setUsuario] = useState(atual?.usuario ?? '');
  const [senha, setSenha] = useState('');
  const [remetente, setRemetente] = useState(
    atual?.remetente ?? 'Pente Fino <nao-responda@seupentefino.com.br>',
  );
  const [acao, setAcao] = useState<'salvar' | 'conexao' | 'email' | 'env' | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // Fechado até escolher editar (reteste do admin de 07/12/2026); o teste fica à mão.
  const [editando, setEditando] = useState(false);
  const atualizar = () => cliente.invalidateQueries({ queryKey: ['admin', 'smtp'] });
  const dados = () => ({
    host,
    porta: Number(porta) || 0,
    seguro,
    usuario,
    remetente,
    senha: senha === '' ? (atual?.temSenha ? null : '') : senha,
  });

  async function executar(qual: NonNullable<typeof acao>, f: () => Promise<Resultado>) {
    setAcao(qual);
    setResultado(null);
    try {
      setResultado(await f());
    } catch (e) {
      setResultado({ ok: false, texto: mensagemDe(e) });
    } finally {
      setAcao(null);
    }
  }
  const salvar = async (): Promise<Resultado> => {
    await adminApi('configuracoes/smtp', { metodo: 'PUT', corpo: dados() });
    setSenha('');
    setEditando(false);
    await atualizar();
    return { ok: true, texto: 'SMTP salvo. Os próximos e-mails já saem por ele.' };
  };
  const testarConexao = async (): Promise<Resultado> => {
    const r = await adminApi<ResultadoTesteSmtp>('configuracoes/smtp/conexao', {
      corpo: dados(),
    });
    return {
      ok: r.ok,
      texto: r.mensagem,
      detalhe: [
        r.resposta && `Resposta do servidor: ${r.resposta}`,
        `${(r.ms / 1000).toFixed(1)} s`,
      ]
        .filter(Boolean)
        .join(' · '),
    };
  };
  const mandarTeste = async (): Promise<Resultado> => {
    const r = await adminApi<ResultadoTesteSmtp>('configuracoes/smtp/teste', { corpo: {} });
    return {
      ok: r.ok,
      texto: atual || r.ok ? r.mensagem : `${r.mensagem} (usando o SMTP do .env)`,
      detalhe: r.resposta ? `Resposta do servidor: ${r.resposta}` : undefined,
    };
  };
  const voltarAoEnv = async (): Promise<Resultado> => {
    await adminApi('configuracoes/smtp', { metodo: 'DELETE' });
    await atualizar();
    return { ok: true, texto: 'Voltou a usar o SMTP do .env do servidor.' };
  };
  return (
    <section aria-labelledby="titulo-smtp" className={cartao}>
      <h2 id="titulo-smtp" className="text-lg font-semibold">
        E-mail (SMTP)
      </h2>
      <p className="text-sm text-tinta-suave">
        {atual
          ? `Enviando por ${atual.host}:${atual.porta}, como ${atual.remetente}.`
          : 'Sem configuração aqui: os e-mails saem pelo SMTP do .env do servidor.'}{' '}
        A senha fica cifrada e não aparece de novo.
      </p>
      <div className="flex flex-wrap gap-3">
        <Botao
          variante="secundario"
          carregando={acao === 'email'}
          disabled={!!acao}
          onClick={() => executar('email', mandarTeste)}
        >
          Mandar e-mail de teste
        </Botao>
        {!editando && (
          <Botao variante="secundario" onClick={() => setEditando(true)}>
            {atual ? 'Editar SMTP' : 'Configurar SMTP aqui'}
          </Botao>
        )}
        {atual && (
          <Botao
            variante="fantasma"
            carregando={acao === 'env'}
            disabled={!!acao}
            onClick={() => executar('env', voltarAoEnv)}
          >
            Voltar ao SMTP do .env
          </Botao>
        )}
      </div>
      {editando && (
        <form
          aria-label="Editar SMTP"
          className="flex flex-col gap-3 rounded-md border border-borda-forte p-3"
          onSubmit={(e) => e.preventDefault()}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo
              id="smtp-host"
              rotulo="Servidor"
              value={host}
              onChange={(e) => setHost(e.target.value)}
            />
            <Campo
              id="smtp-porta"
              rotulo="Porta"
              inputMode="numeric"
              value={porta}
              onChange={(e) => setPorta(e.target.value.replace(/\D/g, ''))}
            />
            <label className="flex min-h-11 items-center gap-2 self-end">
              <input
                type="checkbox"
                checked={seguro}
                onChange={(e) => setSeguro(e.target.checked)}
                className="size-5 accent-[var(--modulo)]"
              />
              TLS desde o início (porta 465)
            </label>
            <Campo
              id="smtp-usuario"
              rotulo="Usuário"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
            />
            <Campo
              id="smtp-senha"
              rotulo="Senha"
              type="password"
              autoComplete="new-password"
              dica={atual?.temSenha ? 'Em branco: mantém a senha guardada.' : undefined}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
            <Campo
              id="smtp-remetente"
              rotulo="Remetente"
              value={remetente}
              onChange={(e) => setRemetente(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Botao
              carregando={acao === 'salvar'}
              disabled={!!acao}
              onClick={() => executar('salvar', salvar)}
            >
              Salvar SMTP
            </Botao>
            <Botao
              variante="secundario"
              carregando={acao === 'conexao'}
              disabled={!!acao}
              onClick={() => executar('conexao', testarConexao)}
            >
              Testar conexão
            </Botao>
            <Botao variante="fantasma" disabled={!!acao} onClick={() => setEditando(false)}>
              Cancelar
            </Botao>
          </div>
        </form>
      )}
      <div aria-live="polite">
        {acao === 'conexao' && (
          <p className="text-sm text-tinta-suave">Conectando ao servidor (até 10 segundos)…</p>
        )}
        {acao === 'email' && <p className="text-sm text-tinta-suave">Enviando…</p>}
        {!acao && resultado && (
          <Aviso tom={resultado.ok ? 'sucesso' : 'erro'}>
            <span className="flex flex-col gap-1">
              <span>{resultado.texto}</span>
              {resultado.detalhe && (
                <span className="font-mono text-xs text-tinta-suave">{resultado.detalhe}</span>
              )}
            </span>
          </Aviso>
        )}
      </div>
    </section>
  );
}

/** Chave da Anthropic dos créditos de IA: colar, testar e salvar (o worker usa na hora). */
export function IaCreditosAdmin() {
  const q = useQuery({
    queryKey: ['admin', 'ia'],
    queryFn: () => adminApi<IaCreditosNaTela>('configuracoes/ia'),
  });
  return <Estado consulta={q}>{() => <FormIaCreditos atual={q.data!} />}</Estado>;
}

const ORIGEM_IA: Record<IaCreditosNaTela['origem'], (final: string | null) => string> = {
  administracao: (f) => `Usando a chave salva aqui (termina em ${f}).`,
  servidor: (f) => `Usando a chave do .env do servidor (termina em ${f}).`,
  nenhuma: () =>
    'Nenhuma chave: quem escolheu "créditos do Pente Fino" fica sem IA. Quem usa a chave própria não é afetado.',
};

function FormIaCreditos({ atual }: { atual: IaCreditosNaTela }) {
  const cliente = useQueryClient();
  const [chave, setChave] = useState('');
  const [acao, setAcao] = useState<'testar' | 'salvar' | 'tirar' | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [trocando, setTrocando] = useState(false);
  const atualizar = () => cliente.invalidateQueries({ queryKey: ['admin', 'ia'] });
  const doTeste = (r: ResultadoTesteIa): Resultado => ({
    ok: r.ok,
    texto: r.mensagem,
    detalhe:
      [r.resposta && `Resposta: ${r.resposta}`, r.ms ? `${(r.ms / 1000).toFixed(1)} s` : null]
        .filter(Boolean)
        .join(' · ') || undefined,
  });

  async function executar(qual: NonNullable<typeof acao>, f: () => Promise<Resultado>) {
    setAcao(qual);
    setResultado(null);
    try {
      setResultado(await f());
    } catch (e) {
      setResultado({ ok: false, texto: mensagemDe(e) });
    } finally {
      setAcao(null);
    }
  }
  const testar = async () =>
    doTeste(
      await adminApi<ResultadoTesteIa>('configuracoes/ia/teste', {
        corpo: chave.trim() ? { chave: chave.trim() } : {},
      }),
    );
  // Salva e já testa: o admin vê na hora se a chave serve.
  const salvar = async (): Promise<Resultado> => {
    await adminApi('configuracoes/ia', { metodo: 'PUT', corpo: { chave: chave.trim() } });
    setChave('');
    setTrocando(false);
    await atualizar();
    const r = await adminApi<ResultadoTesteIa>('configuracoes/ia/teste', { corpo: {} });
    const t = doTeste(r);
    return { ...t, texto: `Chave salva. ${t.texto}` };
  };
  const tirar = async (): Promise<Resultado> => {
    await adminApi('configuracoes/ia', { metodo: 'DELETE' });
    await atualizar();
    return { ok: true, texto: 'Chave tirada daqui.' };
  };
  return (
    <section aria-labelledby="titulo-ia-creditos" className={cartao}>
      <h2 id="titulo-ia-creditos" className="text-lg font-semibold">
        IA do bot (créditos)
      </h2>
      <p className="text-sm text-tinta-suave">
        {ORIGEM_IA[atual.origem](atual.final)} A chave fica cifrada e não aparece de novo. Crie a
        chave em console.anthropic.com (API Keys).
      </p>
      <div className="flex flex-wrap gap-3">
        <Botao
          variante="secundario"
          carregando={acao === 'testar' && !trocando}
          disabled={!!acao || atual.origem === 'nenhuma'}
          onClick={() => executar('testar', testar)}
        >
          Testar a chave atual
        </Botao>
        {!trocando && (
          <Botao variante="secundario" onClick={() => setTrocando(true)}>
            {atual.origem === 'nenhuma' ? 'Colocar uma chave' : 'Trocar a chave'}
          </Botao>
        )}
        {atual.origem === 'administracao' && (
          <Botao
            variante="fantasma"
            carregando={acao === 'tirar'}
            disabled={!!acao}
            onClick={() => executar('tirar', tirar)}
          >
            Tirar a chave
          </Botao>
        )}
      </div>
      {trocando && (
        <form
          aria-label="Trocar a chave da IA"
          className="flex flex-col gap-3 rounded-md border border-borda-forte p-3"
          onSubmit={(e) => e.preventDefault()}
        >
          <Campo
            id="ia-chave"
            rotulo="Chave da API da Anthropic"
            type="password"
            autoComplete="off"
            placeholder="sk-ant-..."
            value={chave}
            onChange={(e) => setChave(e.target.value)}
          />
          <div className="flex flex-wrap gap-3">
            <Botao
              carregando={acao === 'salvar'}
              disabled={!!acao || !chave.trim()}
              onClick={() => executar('salvar', salvar)}
            >
              Salvar e testar
            </Botao>
            <Botao
              variante="secundario"
              carregando={acao === 'testar'}
              disabled={!!acao || !chave.trim()}
              onClick={() => executar('testar', testar)}
            >
              Testar esta chave
            </Botao>
            <Botao
              variante="fantasma"
              disabled={!!acao}
              onClick={() => {
                setTrocando(false);
                setChave('');
              }}
            >
              Cancelar
            </Botao>
          </div>
        </form>
      )}
      <div aria-live="polite">
        {acao && acao !== 'tirar' && (
          <p className="text-sm text-tinta-suave">Perguntando à IA (até 20 segundos)…</p>
        )}
        {!acao && resultado && (
          <Aviso tom={resultado.ok ? 'sucesso' : 'erro'}>
            <span className="flex flex-col gap-1">
              <span>{resultado.texto}</span>
              {resultado.detalhe && (
                <span className="text-xs text-tinta-suave">{resultado.detalhe}</span>
              )}
            </span>
          </Aviso>
        )}
      </div>
    </section>
  );
}

/** Modelos de e-mail: texto com variáveis, pré-visualização ao vivo e volta ao padrão. */
export function ModelosEmailAdmin() {
  const q = useQuery({
    queryKey: ['admin', 'modelos-email'],
    queryFn: () => adminApi<ModeloEmailNaTela[]>('configuracoes/modelos-email'),
  });
  const [chave, setChave] = useState<ChaveModeloEmail>('ativacao_conta');
  return (
    <section
      aria-labelledby="titulo-modelos-email"
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
    >
      <h2 id="titulo-modelos-email" className="text-lg font-semibold">
        Modelos de e-mail
      </h2>
      <Estado consulta={q}>
        {() => {
          const m = q.data!.find((x) => x.chave === chave)!;
          return (
            <>
              <Selecao
                id="modelo-email"
                rotulo="E-mail"
                value={chave}
                onChange={(e) => setChave(e.target.value as ChaveModeloEmail)}
                opcoes={q.data!.map((x) => ({
                  valor: x.chave,
                  rotulo: `${x.nome}${x.personalizado ? ' (personalizado)' : ''}`,
                }))}
              />
              <EditorModelo key={`${chave}-${m.personalizado ? 'p' : 'd'}`} m={m} />
            </>
          );
        }}
      </Estado>
    </section>
  );
}

/** Admin U8: manda o modelo salvo, com dados de exemplo, para quem está na administração. */
function TesteDoModelo({ chave, mudou }: { chave: ChaveModeloEmail; mudou: boolean }) {
  const [r, setR] = useState<ResultadoTesteSmtp | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2 border-t border-borda pt-3">
      <Botao
        variante="secundario"
        className="self-start"
        carregando={enviando}
        onClick={async () => {
          setErro(null);
          setR(null);
          setEnviando(true);
          try {
            setR(
              await adminApi<ResultadoTesteSmtp>(`configuracoes/modelos-email/${chave}/teste`, {
                corpo: {},
              }),
            );
          } catch (e) {
            setErro(mensagemDe(e));
          } finally {
            setEnviando(false);
          }
        }}
      >
        {mudou ? 'Mandar teste da versão salva' : 'Mandar teste para mim'}
      </Botao>
      {/* Reteste de 07/12/2026: a prévia mostra a edição, e o teste manda a versão salva. */}
      <p className={`text-sm ${mudou ? 'text-aviso-texto' : 'text-tinta-suave'}`}>
        {mudou
          ? 'Você tem mudanças não salvas: o teste manda a versão salva, não a que está na prévia. Salve antes para testar a nova.'
          : 'Vai a versão salva (igual à prévia), com dados de exemplo, para o seu e-mail.'}
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {r && <Aviso tom={r.ok ? 'sucesso' : 'erro'}>{r.mensagem}</Aviso>}
    </div>
  );
}

function EditorModelo({ m }: { m: ModeloEmailNaTela }) {
  const cliente = useQueryClient();
  const base = m.personalizado ?? m.padrao;
  const [assunto, setAssunto] = useState(base.assunto);
  const [corpo, setCorpo] = useState(base.corpo);
  const [botao, setBotao] = useState(base.botao ?? '');
  const [verComo, setVerComo] = useState('barbearia');
  const atualizar = () => cliente.invalidateQueries({ queryKey: ['admin', 'modelos-email'] });
  const texto = { assunto, corpo, botao: m.padrao.botao === null ? null : botao || m.padrao.botao };
  const mudou =
    assunto !== base.assunto || corpo !== base.corpo || (botao || null) !== (base.botao || null);
  // Reteste de 07/12/2026: variável desconhecida sumia da prévia e o Salvar ficava ativo.
  const desconhecidas = variaveisDesconhecidas(m.chave, texto);
  const erros = errosPorCampo(modeloPersonalizadoSchema(m.chave), texto);
  const corpoRef = useRef<HTMLTextAreaElement>(null);
  const inserir = (v: string) => {
    const el = corpoRef.current;
    const marca = `{{${v}}}`;
    const ini = el?.selectionStart ?? corpo.length;
    const fim = el?.selectionEnd ?? corpo.length;
    setCorpo(corpo.slice(0, ini) + marca + corpo.slice(fim));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + marca.length, ini + marca.length);
    });
  };
  // Na prévia, a variável desconhecida aparece como está, em vez de sumir.
  // "Ver como": as palavras entre colchetes mudam com o ramo, e o Bot tem texto padrão próprio.
  const ramoDaPrevia =
    verComo === 'bot' ? { segmento: 'outro', licenca: 'atendimento' } : { segmento: verComo };
  const previa = emailDoModelo(
    m.chave,
    m.personalizado || mudou ? texto : undefined,
    {
      ...Object.fromEntries(desconhecidas.map((v) => [v, `{{${v}}}`])),
      ...EXEMPLO_VARIAVEIS,
    },
    ramoDaPrevia,
  );
  // O mesmo HTML que chega na caixa de entrada.
  const html = montarEmail(
    'exemplo@pentefino.dev',
    previa.assunto,
    previa.paragrafos,
    previa.botao ? { texto: previa.botao, link: 'https://seupentefino.com.br/…' } : null,
    { site: typeof window === 'undefined' ? undefined : window.location.origin },
  ).html;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-tinta-suave">{m.quando}</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Inserir no texto:</span>
          {m.variaveis.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => inserir(v)}
              className="min-h-9 rounded-sm bg-superficie-2 px-2 font-denso hover:bg-superficie-3 focus-visible:outline-2 focus-visible:outline-foco"
            >
              {`{{${v}}}`}
            </button>
          ))}
        </div>
        {desconhecidas.length > 0 && (
          <Aviso tom="erro">
            Este e-mail não preenche {desconhecidas.map((v) => `{{${v}}}`).join(', ')}. Troque por
            uma das variáveis acima ou apague.
          </Aviso>
        )}
        <Campo
          id="modelo-assunto"
          rotulo="Assunto"
          value={assunto}
          erro={erros.assunto}
          onChange={(e) => setAssunto(e.target.value)}
        />
        <CampoTexto
          id="modelo-corpo"
          rotulo="Texto"
          dica='Uma linha em branco separa os parágrafos; linhas que começam com "- " viram lista. O que está entre colchetes, como [[profissional]], sai na palavra de cada ramo.'
          rows={12}
          ref={corpoRef}
          value={corpo}
          erro={erros.corpo}
          onChange={(e) => setCorpo(e.target.value)}
        />
        {m.padrao.botao !== null && (
          <Campo
            id="modelo-botao"
            rotulo="Texto do botão"
            value={botao}
            onChange={(e) => setBotao(e.target.value)}
          />
        )}
        <div className="flex flex-wrap gap-3">
          <Salvar
            rotulo="Salvar modelo"
            bloqueado={erros.corpo ?? erros.assunto ?? erros.botao ?? null}
            enviar={async () => {
              await adminApi(`configuracoes/modelos-email/${m.chave}`, {
                metodo: 'PUT',
                corpo: {
                  assunto,
                  corpo,
                  botao: m.padrao.botao === null ? null : botao || m.padrao.botao,
                },
              });
              await atualizar();
            }}
          />
          {m.personalizado && (
            <Salvar
              rotulo="Voltar ao padrão"
              variante="secundario"
              enviar={async () => {
                await adminApi(`configuracoes/modelos-email/${m.chave}`, { metodo: 'DELETE' });
                await atualizar();
              }}
            />
          )}
        </div>
        <TesteDoModelo chave={m.chave} mudou={mudou} />
      </div>
      <figure aria-label="Pré-visualização" className="flex flex-col gap-2">
        <Selecao
          id="modelo-ver-como"
          rotulo="Ver como chega para"
          value={verComo}
          onChange={(e) => setVerComo(e.target.value)}
          opcoes={[
            ...SEGMENTOS.map((s) => ({ valor: s, rotulo: vocabulario(s).nomeSegmento })),
            { valor: 'bot', rotulo: 'Bot de WhatsApp' },
          ]}
        />
        {verComo === 'bot' && m.padraoBot && (m.personalizado || mudou) && (
          <p className="text-sm text-tinta-suave">
            O texto personalizado vale para todos. Sem personalizar, o Bot de WhatsApp recebe um
            texto próprio.
          </p>
        )}
        <figcaption className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
          Pré-visualização da edição atual (com dados de exemplo). Assunto: {previa.assunto}
        </figcaption>
        <iframe
          title="Pré-visualização do e-mail"
          sandbox=""
          srcDoc={html}
          className="h-[34rem] w-full rounded-md border border-borda bg-white"
        />
      </figure>
    </div>
  );
}

const reais = (centavos: number) => (centavos / 100).toFixed(2).replace('.', ',');

/** Admin U8: as últimas mudanças (da auditoria), com o link para ver todas lá. */
function HistoricoDaConfiguracao({
  acao,
  onIrPara,
}: {
  acao: string;
  onIrPara: (aba: string) => void;
}) {
  const q = useQuery({
    queryKey: ['admin', 'auditoria', `acao=${acao}&limite=3`],
    queryFn: () => adminApi<EventoDaAuditoria[]>(`auditoria?acao=${acao}&limite=3`),
  });
  const lista = q.data ?? [];
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
        Últimas mudanças
      </span>
      {lista.length === 0 ? (
        <span className="text-tinta-suave">{q.isPending ? 'Carregando…' : 'Nenhuma ainda.'}</span>
      ) : (
        <ul className="flex flex-col gap-0.5" aria-label="Últimas mudanças">
          {lista.map((e) => (
            <li key={e.id} className="text-tinta-suave">
              <span className="tabular-nums">{formatarDataHora(e.quando)}</span> · {e.quem ?? '—'}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => onIrPara(`auditoria?acao=${acao}`)}
        className="self-start font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
      >
        Ver o histórico na auditoria
      </button>
    </div>
  );
}

/** Linha de preço "R$ 79,90 · anual 66,90". */
const precoTexto = (p: { mensal: number; anualPorMes: number }) =>
  `R$ ${reais(p.mensal)} · anual ${reais(p.anualPorMes)}`;

/** Planos e preços: as tabelas (a em vigor primeiro) e a nova tabela sob demanda. */
export function PrecosAdmin({ onIrPara }: { onIrPara: (aba: string) => void }) {
  const cliente = useQueryClient();
  const { consulta, vigente } = useTabelasAdmin();
  const [nova, setNova] = useState(false);
  const atualizar = async () => {
    await cliente.invalidateQueries({ queryKey: ['admin', 'precos'] });
    await cliente.invalidateQueries({ queryKey: ['admin', 'auditoria'] });
  };
  const linhas = (t: TabelaPrecosPlanos) => [
    ...PLANOS.map((p) => ({ rotulo: NOME_PLANO[p], valor: precoTexto(t.planos[p]) })),
    { rotulo: 'Unidade extra', valor: precoTexto(t.unidadeExtra) },
    { rotulo: 'Automações', valor: precoTexto(t.automacoes) },
  ];
  return (
    <section aria-labelledby="titulo-precos" className={cartao}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="titulo-precos" className="text-lg font-semibold">
          Planos e preços
        </h2>
        {!nova && (
          <Botao variante="secundario" onClick={() => setNova(true)}>
            Nova tabela
          </Botao>
        )}
      </div>
      <p className="text-sm text-tinta-suave">
        Uma tabela nova vale a partir da data escolhida para quem assina ou troca de plano. Quem já
        assinou continua pagando a tabela que contratou.
      </p>
      <HistoricoDaConfiguracao acao="configurar_precos" onIrPara={onIrPara} />
      <Estado consulta={consulta}>
        {() => {
          const { tabelas, hoje } = consulta.data!;
          const atual = vigente()!;
          // A em vigor primeiro, depois as futuras e as antigas.
          const ordem = [...tabelas].sort((x, y) =>
            x.desde === atual.desde
              ? -1
              : y.desde === atual.desde
                ? 1
                : y.desde.localeCompare(x.desde),
          );
          const selo = (t: TabelaPrecosPlanos) =>
            t.desde === atual.desde ? (
              <Ficha tom="acao">Em vigor</Ficha>
            ) : t.desde > hoje ? (
              <Ficha tom="aviso">Futura</Ficha>
            ) : null;
          const desistir = (t: TabelaPrecosPlanos) =>
            t.desde > hoje && (
              <Botao
                variante="fantasma"
                onClick={async () => {
                  await adminApi(`configuracoes/precos/${t.desde}`, { metodo: 'DELETE' });
                  await atualizar();
                }}
              >
                Desistir
              </Botao>
            );
          return (
            <>
              {nova && (
                <NovaTabela
                  base={atual}
                  hoje={hoje}
                  onFechar={() => setNova(false)}
                  onSalvo={async () => {
                    await atualizar();
                    setNova(false);
                  }}
                />
              )}
              {/* Celular: um cartão por tabela, sem rolagem lateral. */}
              <ul aria-label="Tabelas de preço" className="flex flex-col gap-3 md:hidden">
                {ordem.map((t) => (
                  <li
                    key={t.desde}
                    className="flex flex-col gap-2 rounded-md border border-borda p-3"
                  >
                    <p className="flex flex-wrap items-center gap-2 font-semibold tabular-nums">
                      Vale desde {formatarData(`${t.desde}T12:00:00Z`)} {selo(t)}
                    </p>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                      {linhas(t).map((l) => (
                        <Fragment key={l.rotulo}>
                          <dt className="text-tinta-suave">{l.rotulo}</dt>
                          <dd className="tabular-nums">{l.valor}</dd>
                        </Fragment>
                      ))}
                    </dl>
                    {desistir(t)}
                  </li>
                ))}
              </ul>
              <div className="hidden md:block">
                <Tabela rotulo="Tabelas de preço">
                  <thead>
                    <tr className="border-b border-borda">
                      {['Vale desde', ...linhas(atual).map((l) => l.rotulo), ''].map((c) => (
                        <th key={c} scope="col" className={th}>
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ordem.map((t) => (
                      <tr key={t.desde} className="border-b border-borda">
                        <th scope="row" className={`${td} font-semibold tabular-nums`}>
                          {formatarData(`${t.desde}T12:00:00Z`)}
                          <span className="ml-2">{selo(t)}</span>
                        </th>
                        {linhas(t).map((l) => (
                          <td key={l.rotulo} className={`${td} tabular-nums`}>
                            {l.valor}
                          </td>
                        ))}
                        <td className={td}>{desistir(t)}</td>
                      </tr>
                    ))}
                  </tbody>
                </Tabela>
              </div>
            </>
          );
        }}
      </Estado>
    </section>
  );
}

const CAMPOS_PRECO = [
  ...PLANOS.map((p) => ({ chave: p, caminho: `planos.${p}`, rotulo: NOME_PLANO[p] })),
  { chave: 'extra', caminho: 'unidadeExtra', rotulo: 'Unidade extra' },
  { chave: 'automacoes', caminho: 'automacoes', rotulo: 'Automações' },
] as const;

/**
 * Nova tabela de preços: valor em reais validado no campo (reteste de 07/12/2026: "abc" deixava
 * salvar) e confirmação com o valor atual, o novo, a vigência e quem é afetado.
 */
function NovaTabela({
  base,
  hoje,
  onFechar,
  onSalvo,
}: {
  base: TabelaPrecosPlanos;
  hoje: string;
  onFechar: () => void;
  onSalvo: () => Promise<void>;
}) {
  const precoDe = (chave: string) =>
    chave === 'extra'
      ? base.unidadeExtra
      : chave === 'automacoes'
        ? base.automacoes
        : base.planos[chave as (typeof PLANOS)[number]];
  const [desde, setDesde] = useState(hoje);
  const [valores, setValores] = useState(() => {
    const v: Record<string, string> = {};
    for (const c of CAMPOS_PRECO) {
      v[`${c.chave}.mensal`] = reais(precoDe(c.chave).mensal);
      v[`${c.chave}.anualPorMes`] = reais(precoDe(c.chave).anualPorMes);
    }
    return v;
  });
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  const lidos = Object.fromEntries(
    Object.entries(valores).map(([k, v]) => [k, lerMoeda(v)]),
  ) as Record<string, number | null>;
  const plano = (chave: string) => ({
    mensal: lidos[`${chave}.mensal`] ?? 0,
    anualPorMes: lidos[`${chave}.anualPorMes`] ?? 0,
  });
  const corpo = {
    desde,
    planos: Object.fromEntries(PLANOS.map((p) => [p, plano(p)])),
    unidadeExtra: plano('extra'),
    automacoes: plano('automacoes'),
  };
  const doEsquema = errosPorCampo(tabelaPrecosPlanosSchema, corpo);
  const erros: Record<string, string> = {};
  if (desde < hoje) erros.desde = 'Escolha hoje ou uma data futura.';
  else if (doEsquema.desde) erros.desde = doEsquema.desde;
  for (const c of CAMPOS_PRECO)
    for (const tipo of ['mensal', 'anualPorMes'] as const) {
      const k = `${c.chave}.${tipo}`;
      const e =
        lidos[k] === null ? 'Digite em reais, ex.: 79,90.' : doEsquema[`${c.caminho}.${tipo}`];
      if (e) erros[k] = e;
    }
  const primeiro = Object.values(erros)[0] ?? null;
  const mudancas = CAMPOS_PRECO.filter((c) => {
    const a = precoDe(c.chave);
    const n = plano(c.chave);
    return a.mensal !== n.mensal || a.anualPorMes !== n.anualPorMes;
  });

  const campo = (k: string, rotulo: string) => (
    <Campo
      key={k}
      id={`preco-${k.replace('.', '-')}`}
      rotulo={rotulo}
      inputMode="decimal"
      value={valores[k] ?? ''}
      erro={erros[k]}
      onChange={(e) => setValores((v) => ({ ...v, [k]: e.target.value }))}
    />
  );

  async function salvar() {
    setEnviando(true);
    setErroEnvio(null);
    try {
      await adminApi('configuracoes/precos', { metodo: 'PUT', corpo });
      setConfirmando(false);
      await onSalvo();
    } catch (e) {
      setErroEnvio(mensagemDe(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      aria-label="Nova tabela de preços"
      className="flex flex-col gap-3 rounded-md border border-borda-forte p-3"
      onSubmit={(e) => e.preventDefault()}
    >
      <h3 className="font-semibold">Nova tabela</h3>
      <p className="text-sm text-tinta-suave">Valores em reais. Começa com a tabela em vigor.</p>
      <div className="w-48">
        <Campo
          id="preco-desde"
          rotulo="Vale a partir de"
          type="date"
          min={hoje}
          value={desde}
          erro={erros.desde}
          onChange={(e) => setDesde(e.target.value)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CAMPOS_PRECO.flatMap((c) => [
          campo(`${c.chave}.mensal`, `${c.rotulo} mensal (R$)`),
          campo(`${c.chave}.anualPorMes`, `${c.rotulo} anual, por mês (R$)`),
        ])}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Botao disabled={!!primeiro || mudancas.length === 0} onClick={() => setConfirmando(true)}>
          Revisar e salvar
        </Botao>
        <Botao variante="fantasma" onClick={onFechar}>
          Cancelar
        </Botao>
      </div>
      {(primeiro || mudancas.length === 0) && (
        <p className="text-sm text-tinta-suave" role="status">
          Para salvar: {primeiro ?? 'mude pelo menos um preço.'}
        </p>
      )}
      <ModalConfirmacao
        aberto={confirmando}
        titulo="Salvar a nova tabela?"
        textoConfirmar="Salvar tabela"
        carregando={enviando}
        onCancelar={() => setConfirmando(false)}
        onConfirmar={() => void salvar()}
        descricao={
          <span className="flex flex-col gap-2">
            <span>
              Vale a partir de <strong>{formatarData(`${desde}T12:00:00Z`)}</strong> para quem
              assinar ou trocar de plano. Quem já assinou continua com a tabela que contratou.
            </span>
            <span className="flex flex-col gap-1">
              {mudancas.map((c) => (
                <span key={c.chave} className="tabular-nums">
                  <strong>{c.rotulo}:</strong> {precoTexto(precoDe(c.chave))} →{' '}
                  {precoTexto(plano(c.chave))}
                </span>
              ))}
            </span>
            {erroEnvio && <span className="text-perigo-texto">{erroEnvio}</span>}
          </span>
        }
      />
    </form>
  );
}

/** Cupons: os que existem primeiro; criar e editar abrem sob demanda, validados no campo. */
export function CuponsAdmin({ onIrPara }: { onIrPara: (aba: string) => void }) {
  const cliente = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'cupons'],
    queryFn: () => adminApi<CupomNaTela[]>('configuracoes/cupons'),
  });
  // null = fechado; 'novo' = criar; código = editar aquele.
  const [editando, setEditando] = useState<string | null>(null);
  const atualizar = async () => {
    await cliente.invalidateQueries({ queryKey: ['admin', 'cupons'] });
    await cliente.invalidateQueries({ queryKey: ['admin', 'auditoria'] });
  };
  const salvar = (c: Partial<CupomNaTela> & { codigo: string }) =>
    adminApi('configuracoes/cupons', { metodo: 'PUT', corpo: c }).then(atualizar);
  const usados = (c: CupomNaTela) => (
    <>
      {c.usados}
      {c.vagas !== null ? ` de ${c.vagas}` : ''}
      {/* Admin F9: alerta de vagas (o mesmo limite do alerta da equipe, 80%). */}
      {c.vagas !== null && c.usados >= c.vagas ? (
        <span className="ml-2">
          <Ficha tom="perigo">Esgotou</Ficha>
        </span>
      ) : c.vagas !== null && c.usados >= Math.ceil(c.vagas * 0.8) ? (
        <span className="ml-2">
          <Ficha tom="aviso">Perto de esgotar</Ficha>
        </span>
      ) : null}
    </>
  );
  const acoes = (c: CupomNaTela) => (
    <span className="flex flex-wrap gap-1">
      <Botao variante="fantasma" onClick={() => setEditando(c.codigo)}>
        Editar
      </Botao>
      <Botao variante="fantasma" onClick={() => salvar({ ...c, ativo: !c.ativo })}>
        {c.ativo ? 'Desativar' : 'Ativar'}
      </Botao>
    </span>
  );
  const prazo = (c: CupomNaTela) =>
    c.validoAte ? formatarData(`${c.validoAte}T12:00:00Z`) : 'Sem prazo';
  const situacao = (c: CupomNaTela) => (
    <Ficha tom={c.ativo ? 'acao' : 'neutro'}>{c.ativo ? 'Ativo' : 'Desativado'}</Ficha>
  );
  const emEdicao = q.data?.find((c) => c.codigo === editando) ?? null;
  return (
    <section aria-labelledby="titulo-cupons" className={cartao}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="titulo-cupons" className="text-lg font-semibold">
          Cupons
        </h2>
        {editando === null && (
          <Botao variante="secundario" onClick={() => setEditando('novo')}>
            Novo cupom
          </Botao>
        )}
      </div>
      <p className="text-sm text-tinta-suave">
        Valem no cadastro pelo site (campo ou link com <code>?cupom=</code>) e na venda presencial.
        Desativar não tira o desconto de quem já usa.
      </p>
      <HistoricoDaConfiguracao acao="configurar_cupons" onIrPara={onIrPara} />
      {editando !== null && (
        <FormCupom
          key={editando}
          atual={emEdicao}
          codigosExistentes={(q.data ?? []).map((c) => c.codigo)}
          onFechar={() => setEditando(null)}
          onSalvar={async (c) => {
            await salvar(c);
            setEditando(null);
          }}
        />
      )}
      <Estado consulta={q}>
        {() =>
          q.data!.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhum cupom.</p>
          ) : (
            <>
              <ul aria-label="Cupons" className="flex flex-col gap-3 md:hidden">
                {q.data!.map((c) => (
                  <li
                    key={c.codigo}
                    className="flex flex-col gap-1 rounded-md border border-borda p-3"
                  >
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {c.codigo} {situacao(c)}
                    </p>
                    {c.descricao && <p className="text-sm text-tinta-suave">{c.descricao}</p>}
                    <p className="text-sm tabular-nums">
                      {c.descontoBp / 100}% · usados {usados(c)} · até {prazo(c)}
                    </p>
                    {acoes(c)}
                  </li>
                ))}
              </ul>
              <div className="hidden md:block">
                <Tabela rotulo="Cupons">
                  <thead>
                    <tr className="border-b border-borda">
                      {['Código', 'Desconto', 'Usados', 'Vale até', 'Situação', ''].map((c) => (
                        <th key={c} scope="col" className={th}>
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {q.data!.map((c) => (
                      <tr key={c.codigo} className="border-b border-borda">
                        <th scope="row" className={`${td} font-semibold`}>
                          {c.codigo}
                          {c.descricao && (
                            <span className="block text-xs font-normal text-tinta-suave">
                              {c.descricao}
                            </span>
                          )}
                        </th>
                        <td className={`${td} tabular-nums`}>{c.descontoBp / 100}%</td>
                        <td className={`${td} tabular-nums`}>{usados(c)}</td>
                        <td className={`${td} tabular-nums`}>{prazo(c)}</td>
                        <td className={td}>{situacao(c)}</td>
                        <td className={td}>{acoes(c)}</td>
                      </tr>
                    ))}
                  </tbody>
                </Tabela>
              </div>
            </>
          )
        }
      </Estado>
      <ResultadoCupons />
    </section>
  );
}

/** Criar (código livre) ou editar (código fixo) um cupom, com erro em cada campo. */
function FormCupom({
  atual,
  codigosExistentes,
  onFechar,
  onSalvar,
}: {
  atual: CupomNaTela | null;
  codigosExistentes: readonly string[];
  onFechar: () => void;
  onSalvar: (c: Partial<CupomNaTela> & { codigo: string }) => Promise<void>;
}) {
  const [codigo, setCodigo] = useState(atual?.codigo ?? '');
  const [descricao, setDescricao] = useState(atual?.descricao ?? '');
  const [desconto, setDesconto] = useState(atual ? String(atual.descontoBp / 100) : '30');
  const [validoAte, setValidoAte] = useState(atual?.validoAte ?? '');
  const [vagas, setVagas] = useState(atual?.vagas ? String(atual.vagas) : '');
  const corpo = {
    codigo,
    descricao,
    descontoBp: Math.round(Number(desconto.replace(',', '.') || 0) * 100),
    validoAte: validoAte || null,
    vagas: vagas ? Number(vagas) : null,
    ativo: atual?.ativo ?? true,
  };
  const erros = errosPorCampo(cupomSchema, corpo);
  // Criar com um código que já existe mudaria o outro cupom: pede para editar aquele.
  if (!atual && codigosExistentes.includes(codigo.trim().toUpperCase()))
    erros.codigo = 'Já existe um cupom com este código. Use "Editar" na lista.';
  const primeiro = Object.values(erros)[0] ?? null;
  return (
    <form
      aria-label={atual ? `Editar cupom ${atual.codigo}` : 'Novo cupom'}
      className="flex flex-col gap-3 rounded-md border border-borda-forte p-3"
      onSubmit={(e) => e.preventDefault()}
    >
      <h3 className="font-semibold">{atual ? `Editar ${atual.codigo}` : 'Novo cupom'}</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Campo
          id="cupom-codigo"
          rotulo="Código"
          value={codigo}
          readOnly={!!atual}
          erro={codigo ? erros.codigo : undefined}
          onChange={(e) => setCodigo(e.target.value.toUpperCase())}
        />
        <Campo
          id="cupom-descricao"
          rotulo="Descrição"
          value={descricao}
          erro={erros.descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
        <Campo
          id="cupom-desconto"
          rotulo="Desconto (%)"
          inputMode="numeric"
          dica="De 1 a 100."
          value={desconto}
          erro={erros.descontoBp}
          onChange={(e) => setDesconto(e.target.value.replace(/[^\d,]/g, ''))}
        />
        <Campo
          id="cupom-ate"
          rotulo="Vale até (opcional)"
          type="date"
          value={validoAte}
          erro={erros.validoAte}
          onChange={(e) => setValidoAte(e.target.value)}
        />
        <Campo
          id="cupom-vagas"
          rotulo="Vagas (opcional)"
          inputMode="numeric"
          value={vagas}
          erro={erros.vagas}
          onChange={(e) => setVagas(e.target.value.replace(/\D/g, ''))}
        />
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <Salvar
          rotulo={atual ? 'Salvar mudanças' : 'Criar cupom'}
          bloqueado={primeiro}
          enviar={() => onSalvar(corpo)}
        />
        <Botao variante="fantasma" onClick={onFechar}>
          Cancelar
        </Botao>
      </div>
    </form>
  );
}

/**
 * Admin R7: os e-mails que falharam, com o motivo do servidor de e-mail. Reenviar volta para a
 * fila; descartar pede o motivo (os dois ficam na auditoria). Sem conteúdo nem endereço inteiro.
 */
function EmailsQueNaoSairam() {
  const cliente = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'saude', 'emails'],
    queryFn: () => adminApi<FalhaDeEmail[]>('saude/emails'),
  });
  const [descartando, setDescartando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function agir(id: string, f: () => Promise<unknown>, feito: string) {
    setOcupado(id);
    setErro(null);
    setOk(null);
    try {
      await f();
      setOk(feito);
      setDescartando(null);
      setMotivo('');
      await cliente.invalidateQueries({ queryKey: ['admin', 'saude'] });
      await cliente.invalidateQueries({ queryKey: ['admin', 'pendencias'] });
    } catch (e) {
      setErro(
        e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível concluir.',
      );
    } finally {
      setOcupado(null);
    }
  }

  return (
    <section aria-labelledby="titulo-emails-falhos" className="flex flex-col gap-2">
      <h2 id="titulo-emails-falhos" className="text-lg font-semibold">
        E-mails que não saíram
      </h2>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {ok && (
        <p role="status" className="text-sm text-acao-texto">
          {ok}
        </p>
      )}
      <Estado consulta={q}>
        {() =>
          q.data!.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhum e-mail com falha.</p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="E-mails que não saíram">
              {q.data!.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{f.modelo ?? f.assunto}</strong> · {f.para} ·{' '}
                      <span className="tabular-nums text-tinta-suave">
                        {formatarDataHora(f.quando)}
                      </span>
                      {f.critico && (
                        <span className="ml-2">
                          <Ficha tom="perigo">Cadastro</Ficha>
                        </span>
                      )}
                    </span>
                    <span className="flex flex-wrap gap-2">
                      <Botao
                        variante="secundario"
                        carregando={ocupado === f.id && descartando !== f.id}
                        onClick={() =>
                          agir(
                            f.id,
                            () => adminApi(`saude/emails/${f.id}/reenviar`, { metodo: 'POST' }),
                            `Reenviado para ${f.para}.`,
                          )
                        }
                      >
                        Reenviar
                      </Botao>
                      <Botao variante="fantasma" onClick={() => setDescartando(f.id)}>
                        Descartar
                      </Botao>
                    </span>
                  </div>
                  <span className="text-perigo-texto">{f.motivo}</span>
                  <span className="text-tinta-suave">
                    {f.tentativas} tentativa{f.tentativas === 1 ? '' : 's'}
                  </span>
                  {descartando === f.id && (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-56 flex-1">
                        <Campo
                          id={`descartar-${f.id}`}
                          rotulo="Motivo para descartar"
                          dica='Ex.: "e-mail digitado errado; o dono já entrou".'
                          value={motivo}
                          onChange={(e) => setMotivo(e.target.value)}
                        />
                      </div>
                      <Botao
                        variante="perigo"
                        disabled={motivo.trim().length < 5}
                        carregando={ocupado === f.id}
                        onClick={() =>
                          agir(
                            f.id,
                            () =>
                              adminApi(`saude/emails/${f.id}/descartar`, {
                                metodo: 'POST',
                                corpo: { motivo },
                              }),
                            'Descartado. Ficou registrado na auditoria.',
                          )
                        }
                      >
                        Descartar e-mail
                      </Botao>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </Estado>
    </section>
  );
}
