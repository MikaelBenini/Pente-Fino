// Vídeo da página inicial como vitrine (roteiro aprovado pelo dono em 04/12/2026): começa pelo bot
// de WhatsApp para qualquer negócio e termina no sistema completo e no teste grátis. Só telas reais
// (apps/web/public/site, de video/telas.mjs e video/fotos-vitrine.mjs); a conversa usa as frases do
// menu de fábrica do bot (menuBotPadrao sem a Agenda). Preços e "14 dias" de dados.json.
import React from 'react';
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { springTiming, TransitionSeries } from '@remotion/transitions';
import { aproximar } from './transicao';
import dados from './dados.json';
import ritmo from './ritmo-vitrine.json';
import { COR, TEXTO } from './marca';
import { Celular, JanelaNavegador, Texto, Titulo, useEntrada } from './partes';

const TRANSICAO = ritmo.transicao;

/** Gancho: a mensagem chega e fica sem resposta. */
function GanchoVitrine() {
  const msg = useEntrada(6);
  const pergunta = useEntrada(44);
  return (
    <AbsoluteFill
      style={{ background: COR.fundo, justifyContent: 'center', alignItems: 'center', gap: 56 }}
    >
      <div
        style={{
          opacity: msg,
          transform: `translateY(${(1 - msg) * 40}px)`,
          background: '#005c4b',
          color: '#fff',
          fontFamily: TEXTO,
          fontWeight: 500,
          fontSize: 56,
          padding: '24px 40px',
          borderRadius: 28,
        }}
      >
        oi, vocês têm horário hoje?
      </div>
      <div style={{ opacity: pergunta, transform: `translateY(${(1 - pergunta) * 30}px)` }}>
        <Titulo tamanho={130}>
          Seu cliente chamou.
          <br />
          <span style={{ color: COR.amarelo }}>Quem respondeu?</span>
        </Titulo>
      </div>
    </AbsoluteFill>
  );
}

type Msg = { de: 'cliente' | 'bot'; texto: string };

/** A conversa no WhatsApp, mensagem a mensagem, com as frases do menu de fábrica do bot. */
const CONVERSA: Msg[] = [
  { de: 'cliente', texto: 'oi, vcs fazem bolo por encomenda?' },
  {
    de: 'bot',
    texto:
      'Olá! Aqui é a Doces da Lia.\nComo posso ajudar?\n1. Produtos e preços\n2. Fazer um pedido ou orçamento\n3. Endereço e horário\n4. Falar com um atendente',
  },
  { de: 'cliente', texto: '2' },
  {
    de: 'bot',
    texto:
      'Ótimo! Escreva aqui o que você precisa (o que, quantidade e, se for entrega, o endereço). A nossa equipe responde por aqui.',
  },
];

function ConversaBot() {
  const frame = useCurrentFrame();
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 1080,
          top: 90,
          width: 640,
          height: 900,
          background: '#0b141a',
          border: `10px solid ${COR.bordaCelular}`,
          borderRadius: 48,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            background: '#1f2c34',
            color: '#fff',
            fontFamily: TEXTO,
            fontWeight: 600,
            fontSize: 30,
            padding: '24px 28px',
          }}
        >
          Doces da Lia
          <div style={{ fontSize: 22, fontWeight: 500, color: '#8696a0' }}>responde na hora</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 22 }}>
          {CONVERSA.map((m, i) => {
            const aparece = interpolate(frame, [10 + i * 28, 20 + i * 28], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            return (
              <div
                key={i}
                style={{
                  opacity: aparece,
                  transform: `translateY(${(1 - aparece) * 16}px)`,
                  alignSelf: m.de === 'cliente' ? 'flex-end' : 'flex-start',
                  maxWidth: '86%',
                  whiteSpace: 'pre-line',
                  background: m.de === 'cliente' ? '#005c4b' : '#202c33',
                  color: '#e9edef',
                  fontFamily: TEXTO,
                  fontWeight: 500,
                  fontSize: 25,
                  lineHeight: 1.3,
                  padding: '12px 16px',
                  borderRadius: 14,
                }}
              >
                {m.texto}
              </div>
            );
          })}
        </div>
      </div>
      <Texto
        titulo="Responde na hora"
        forte="na hora"
        apoio="Produtos, preços, pedido e orçamento. De dia e de noite."
        largura={820}
      />
    </>
  );
}

/** Para qualquer negócio: os ramos e o preço do bot. */
function QualquerNegocio() {
  const ramos = ['Loja', 'Restaurante', 'Oficina', 'Clínica', 'Barbearia', 'Salão'];
  const preco = useEntrada(40);
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{ background: COR.fundo, justifyContent: 'center', alignItems: 'center', gap: 60 }}
    >
      <Titulo tamanho={120}>
        Para <span style={{ color: COR.amarelo }}>qualquer negócio</span>
      </Titulo>
      <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', justifyContent: 'center' }}>
        {ramos.map((r, i) => {
          const a = interpolate(frame, [8 + i * 4, 18 + i * 4], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          return (
            <div
              key={r}
              style={{
                opacity: a,
                transform: `scale(${0.9 + 0.1 * a})`,
                fontFamily: TEXTO,
                fontWeight: 600,
                fontSize: 48,
                color: COR.texto,
                background: COR.cartao2,
                padding: '16px 34px',
                borderRadius: 999,
              }}
            >
              {r}
            </div>
          );
        })}
      </div>
      <div
        style={{
          opacity: preco,
          fontFamily: TEXTO,
          fontWeight: 600,
          fontSize: 58,
          color: COR.suave,
          textAlign: 'center',
        }}
      >
        Bot de WhatsApp: <span style={{ color: COR.texto }}>{dados.botMensal}</span> por mês, por
        número.
        <br />
        Sem custo por mensagem.
      </div>
    </AbsoluteFill>
  );
}

/** Encerramento da vitrine. */
function EncerramentoVitrine() {
  const a = useEntrada(0);
  const b = useEntrada(30);
  const c = useEntrada(60);
  return (
    <AbsoluteFill
      style={{
        background: COR.fundo,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 48,
        padding: '0 6%',
      }}
    >
      <div style={{ opacity: a, transform: `translateY(${(1 - a) * 30}px)` }}>
        <Titulo tamanho={124}>
          Atenda no WhatsApp
          <br />
          <span style={{ color: COR.amarelo }}>e organize o seu negócio.</span>
        </Titulo>
      </div>
      <div
        style={{
          opacity: b,
          fontFamily: TEXTO,
          fontWeight: 600,
          fontSize: 56,
          color: COR.suave,
          textAlign: 'center',
        }}
      >
        seupentefino.com.br
        <br />
        {dados.diasTeste} dias grátis, sem cartão
      </div>
      <div
        style={{
          opacity: c,
          transform: `scale(${0.9 + 0.1 * c})`,
          background: COR.verde,
          color: COR.fundo,
          fontFamily: TEXTO,
          fontWeight: 600,
          fontSize: 60,
          padding: '24px 64px',
          borderRadius: 18,
        }}
      >
        Testar grátis
      </div>
    </AbsoluteFill>
  );
}

const CENAS: React.ReactNode[] = [
  <GanchoVitrine key="gancho" />,
  <ConversaBot key="conversa" />,
  <>
    <JanelaNavegador
      foto="telas/v-bot.webp"
      larguraFoto={1600}
      alturaFoto={1000}
      esquerda={700}
      largura={1140}
      destaque={{ x: 100, y: 640, w: 1440, h: 340 }}
    />
    <Texto
      titulo="O menu do seu jeito"
      forte="seu jeito"
      apoio="Opções, respostas e palavras-chave. Mudou o preço, o bot já sabe."
    />
  </>,
  <>
    <JanelaNavegador
      foto="telas/v-conversas.webp"
      larguraFoto={1600}
      alturaFoto={1000}
      esquerda={700}
      largura={1140}
      destaque={{ x: 110, y: 560, w: 420, h: 200 }}
    />
    <Texto
      titulo="Conversas num lugar só"
      forte="num lugar só"
      apoio="Quem pediu atendente aparece primeiro. A equipe assume e devolve ao bot."
    />
  </>,
  <QualquerNegocio key="negocio" />,
  <>
    <JanelaNavegador
      foto="telas/v-agenda.webp"
      larguraFoto={1600}
      alturaFoto={1000}
      esquerda={700}
      largura={1140}
    />
    <Texto
      titulo="Marca horário? Some a Agenda"
      forte="Agenda"
      apoio={`O cliente marca pela conversa e recebe lembrete. Mais ${dados.agendaAdicional} por mês.`}
    />
  </>,
  <>
    <Celular foto="telas/v-celular-comanda.webp" alturaFoto={1328} esquerda={1060} />
    <Texto
      titulo="Barbearia e beleza: o sistema completo"
      forte="sistema completo"
      apoio="A comanda nasce do horário. O profissional lança no celular."
      selo="Básico, Pro e Premium"
    />
  </>,
  <>
    <JanelaNavegador
      foto="telas/v-financeiro.webp"
      larguraFoto={1600}
      alturaFoto={844}
      esquerda={700}
      largura={1140}
    />
    <Texto
      titulo="Saiba quanto sobra"
      forte="sobra"
      apoio="Não só quanto entrou: comissão, produto e despesas descontados."
      selo="Básico, Pro e Premium"
    />
  </>,
  <>
    <JanelaNavegador
      foto="telas/v-metas.webp"
      larguraFoto={1600}
      alturaFoto={844}
      esquerda={700}
      largura={1140}
    />
    <Texto
      titulo="Metas da equipe"
      forte="Metas"
      apoio="Ritmo do mês e quanto falta, para cada um."
      selo="Pro e Premium"
    />
  </>,
  <EncerramentoVitrine key="fim" />,
];

if (ritmo.segundos.length !== CENAS.length)
  throw new Error('ritmo-vitrine.json fora do número de cenas');
const quadros = (i: number) => ritmo.segundos[i] * ritmo.fps;

export const DURACAO_VITRINE =
  CENAS.reduce<number>((s, _c, i) => s + quadros(i), 0) - (CENAS.length - 1) * TRANSICAO;

export const Vitrine: React.FC = () => (
  <>
    <Audio src={staticFile('trilha-vitrine.wav')} />
    <TransitionSeries>
      {CENAS.flatMap((c, i) => [
        <TransitionSeries.Sequence key={`c${i}`} durationInFrames={quadros(i)}>
          <AbsoluteFill style={{ background: COR.fundo }}>{c}</AbsoluteFill>
        </TransitionSeries.Sequence>,
        ...(i < CENAS.length - 1
          ? [
              <TransitionSeries.Transition
                key={`t${i}`}
                presentation={aproximar()}
                timing={springTiming({ config: { damping: 200 }, durationInFrames: TRANSICAO })}
              />,
            ]
          : []),
      ])}
    </TransitionSeries>
  </>
);
