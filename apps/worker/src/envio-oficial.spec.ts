import { chaveDaConta, cifrar, type EnvioOficial } from '@pente-fino/db';
import { paraToque, usarModelo } from '@pente-fino/shared';
import { ErroWhatsappOficial, WhatsappOficialFalso } from '@pente-fino/whatsapp';
import { describe, expect, it, vi } from 'vitest';
import { enviarPelaOficial } from './envio-oficial.js';

const chave = Buffer.alloc(32, 7);
const contaId = '11111111-1111-4111-8111-111111111111';
const oficial = (d: Partial<EnvioOficial> = {}): EnvioOficial => ({
  contaId,
  telefoneId: '99',
  wabaId: '77',
  tokenCifrado: cifrar('token-x', chaveDaConta(chave, contaId, 'whatsapp-oficial')),
  modelo: null,
  toque: null,
  tarifa: 'resposta',
  ...d,
});
const base = { telefone: '5511988887777', jpeg: null, pdf: null };
const opcoes = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1}. Opção ${i + 1}`);

describe('enviarPelaOficial', () => {
  it('menu numerado sai em botões, com o acesso da conta', async () => {
    const meta = new WhatsappOficialFalso();
    const toque = vi.spyOn(meta, 'enviarToque');
    const texto = ['Como posso ajudar?', '', ...opcoes(2)].join('\n');
    await enviarPelaOficial(meta, chave, {
      ...base,
      texto,
      oficial: oficial({ toque: paraToque(texto) }),
    });
    expect(meta.enviados.map((e) => e.tipo)).toEqual(['toque']);
    expect(toque.mock.calls[0]![0].token).toBe('token-x');
  });

  it('fora das 24 horas sai o modelo, e não o texto', async () => {
    const meta = new WhatsappOficialFalso();
    const modelo = usarModelo('horario_mudou', ['Ana', 'Centro', 'Hoje', '15:00', 'Rafael']);
    await enviarPelaOficial(meta, chave, {
      ...base,
      texto: 'texto livre',
      oficial: oficial({ modelo }),
    });
    expect(meta.enviados).toMatchObject([{ tipo: 'modelo', conteudo: modelo }]);
  });

  it('falhou na segunda lista: não repete a primeira', async () => {
    const meta = new WhatsappOficialFalso();
    const m = { tipo: 'botoes' as const, texto: 'a', opcoes: [{ id: '1', titulo: 'Um' }] };
    const enviar = meta.enviarToque.bind(meta);
    let vez = 0;
    vi.spyOn(meta, 'enviarToque').mockImplementation((...a) => {
      if (++vez === 2) meta.falharCom = 'limite';
      return enviar(...a);
    });
    const d = { ...base, texto: 'a', oficial: oficial({ toque: [m, m] }) };
    await expect(enviarPelaOficial(meta, chave, d)).resolves.toHaveProperty('idExterno');
    meta.falharCom = 'limite';
    await expect(enviarPelaOficial(meta, chave, d)).rejects.toBeInstanceOf(ErroWhatsappOficial);
  });

  it('tela de agendamento: se a Meta recusar a tela, vai o botão da conversa', async () => {
    const meta = new WhatsappOficialFalso();
    const tela = { flowId: 'f1', codigo: 'c1' };
    const d = { ...base, texto: 'Escolha', oficial: oficial({ tela }) };
    await enviarPelaOficial(meta, chave, d);
    expect(meta.enviados).toMatchObject([
      { tipo: 'tela', conteudo: { ...tela, texto: 'Escolha' } },
    ]);

    const recusa = vi.spyOn(meta, 'enviarTela');
    recusa.mockRejectedValueOnce(new ErroWhatsappOficial('modelo', 132068, 400));
    await enviarPelaOficial(meta, chave, d);
    expect(meta.enviados[1]).toMatchObject({
      tipo: 'toque',
      conteudo: { opcoes: [{ id: 'AGENDAR POR AQUI' }] },
    });
    // Fora do ar ou sem cartão não é problema da tela: segue o caminho normal de erro.
    for (const e of [
      new ErroWhatsappOficial('outro'),
      new ErroWhatsappOficial('pagamento', 131042),
    ]) {
      recusa.mockRejectedValueOnce(e);
      await expect(enviarPelaOficial(meta, chave, d)).rejects.toBe(e);
    }
  });
});
