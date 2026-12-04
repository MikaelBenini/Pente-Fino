import { ImageResponse } from 'next/og';

export const alt = 'Pente Fino: atenda no WhatsApp e organize o seu negócio.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Uma mensagem da conversa de exemplo (as frases do menu de fábrica do bot). */
function Bolha({ de, texto }: { de: 'cliente' | 'bot'; texto: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignSelf: de === 'cliente' ? 'flex-end' : 'flex-start',
        maxWidth: '86%',
        background: de === 'cliente' ? '#005c4b' : '#202c33',
        color: '#e9edef',
        fontSize: 21,
        lineHeight: 1.3,
        padding: '10px 14px',
        borderRadius: 12,
        whiteSpace: 'pre-wrap',
      }}
    >
      {texto}
    </div>
  );
}

/**
 * Cartão de compartilhamento (WhatsApp, redes) da página inicial: a vitrine dos produtos (pedido
 * do dono em 04/12/2026). A promessa à esquerda e o bot atendendo um negócio qualquer à direita.
 */
export default function Imagem() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        background: '#0b0b0b',
        color: '#f4f4ef',
        padding: 64,
        justifyContent: 'space-between',
        alignItems: 'center',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26, maxWidth: 600 }}>
        <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 4, color: '#f5d33b' }}>
          PENTE FINO
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            fontSize: 70,
            fontWeight: 800,
            lineHeight: 1,
            textTransform: 'uppercase',
          }}
        >
          <span>Atenda no WhatsApp</span>
          <span style={{ color: '#f5d33b' }}>e organize o seu negócio</span>
        </div>
        <div style={{ fontSize: 28, color: '#aaaaa1' }}>
          Bot para qualquer negócio. Sistema completo para barbearia, salão e estética.
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: 400,
          background: '#0b141a',
          border: '8px solid #26262b',
          borderRadius: 32,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            background: '#1f2c34',
            padding: '16px 20px',
            fontSize: 22,
            fontWeight: 700,
          }}
        >
          Doces da Lia
          <span style={{ fontSize: 16, fontWeight: 400, color: '#8696a0' }}>responde na hora</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
          <Bolha de="cliente" texto="vcs fazem bolo por encomenda?" />
          <Bolha
            de="bot"
            texto={
              'Como posso ajudar?\n1. Produtos e preços\n2. Fazer um pedido ou orçamento\n3. Endereço e horário'
            }
          />
          <Bolha de="cliente" texto="2" />
        </div>
      </div>
    </div>,
    size,
  );
}
