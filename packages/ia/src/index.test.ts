import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  ErroProvedorIa,
  ferramenta,
  mensagensDoHistorico,
  responderComIa,
  schemaParaApi,
  testarChaveIa,
  traduzirErro,
  usoDoModoEstrito,
} from './index.js';

const usage = { input_tokens: 100, output_tokens: 20 } as Anthropic.Usage;
const msg = (content: unknown[], stop_reason: Anthropic.StopReason): Anthropic.Message =>
  ({
    id: 'm',
    type: 'message',
    role: 'assistant',
    model: 'x',
    content,
    stop_reason,
    usage,
  }) as never;

/** Um provedor falso que devolve as respostas na ordem e guarda o que recebeu. */
function falso(respostas: Anthropic.Message[]) {
  const create = vi.fn(async (_p: Anthropic.MessageCreateParams) => respostas.shift()!);
  return { cliente: { messages: { create } } as never, create };
}

const horarios = ferramenta({
  nome: 'horarios_livres',
  descricao: 'Horários livres do dia',
  entrada: z.object({ dia: z.iso.date() }),
  executar: async ({ dia }) => ({ dia, livres: ['10:00', '10:30'] }),
});

describe('responderComIa', () => {
  it('histórico: começa no cliente, junta mensagens seguidas e termina no cliente', () => {
    expect(
      mensagensDoHistorico([
        { de: 'bot', texto: 'Olá!' },
        { de: 'cliente', texto: 'oi' },
        { de: 'cliente', texto: 'tem horário?' },
        { de: 'bot', texto: 'Qual dia?' },
        { de: 'cliente', texto: 'amanhã' },
        { de: 'bot', texto: 'resposta que sobrou' },
      ]),
    ).toEqual([
      { role: 'user', content: 'oi\ntem horário?' },
      { role: 'assistant', content: 'Qual dia?' },
      { role: 'user', content: 'amanhã' },
    ]);
  });

  it('histórico: mensagem sem texto (foto, figurinha, anúncio) fica de fora', () => {
    // 07/12/2026: a primeira mensagem vazia (clique no anúncio) derrubava a IA com erro 400.
    expect(
      mensagensDoHistorico([
        { de: 'cliente', texto: '' },
        { de: 'bot', texto: 'Olá! Como posso ajudar?' },
        { de: 'cliente', texto: '   ' },
        { de: 'cliente', texto: 'quero ver os preços' },
      ]),
    ).toEqual([{ role: 'user', content: 'quero ver os preços' }]);
  });

  it('chama a ferramenta, devolve o resultado e soma o uso das duas chamadas', async () => {
    const { cliente, create } = falso([
      msg(
        [{ type: 'tool_use', id: 't1', name: 'horarios_livres', input: { dia: '2026-12-02' } }],
        'tool_use',
      ),
      msg([{ type: 'text', text: 'Tenho 10:00 e 10:30.' }], 'end_turn'),
    ]);
    const r = await responderComIa({
      chave: 'k',
      sistema: 'Você atende a Barbearia Navalha.',
      historico: [{ de: 'cliente', texto: 'tem horário amanhã?' }],
      ferramentas: [horarios],
      cliente,
    });
    expect(r).toMatchObject({
      texto: 'Tenho 10:00 e 10:30.',
      paraEquipe: false,
      chamadas: ['horarios_livres'],
    });
    expect(r.uso.entrada).toBe(200);
    const segunda = (create.mock.calls as unknown as Anthropic.MessageCreateParams[][])[1]![0]!;
    const resultado = (segunda.messages.at(-1)!.content as Anthropic.ToolResultBlockParam[])[0]!;
    expect(resultado).toMatchObject({
      tool_use_id: 't1',
      content: JSON.stringify({ dia: '2026-12-02', livres: ['10:00', '10:30'] }),
    });
  });

  it('entrada inválida volta como erro para a IA, sem executar', async () => {
    const executar = vi.fn();
    const { cliente } = falso([
      msg(
        [{ type: 'tool_use', id: 't1', name: 'horarios_livres', input: { dia: 'amanhã' } }],
        'tool_use',
      ),
      msg([{ type: 'text', text: 'Qual dia?' }], 'end_turn'),
    ]);
    await responderComIa({
      chave: 'k',
      sistema: 's',
      historico: [{ de: 'cliente', texto: 'oi' }],
      ferramentas: [ferramenta({ ...horarios, executar })],
      cliente,
    });
    expect(executar).not.toHaveBeenCalled();
  });

  it('recusa ou passo demais: a equipe assume', async () => {
    const recusa = falso([msg([], 'refusal')]);
    expect(
      (
        await responderComIa({
          chave: 'k',
          sistema: 's',
          historico: [{ de: 'cliente', texto: 'x' }],
          ferramentas: [],
          cliente: recusa.cliente,
        })
      ).paraEquipe,
    ).toBe(true);
    const laco = falso(
      Array.from({ length: 3 }, () =>
        msg(
          [{ type: 'tool_use', id: 't', name: 'horarios_livres', input: { dia: '2026-12-02' } }],
          'tool_use',
        ),
      ),
    );
    const r = await responderComIa({
      chave: 'k',
      sistema: 's',
      historico: [{ de: 'cliente', texto: 'x' }],
      ferramentas: [horarios],
      passosMaximos: 3,
      cliente: laco.cliente,
    });
    expect(r).toMatchObject({ texto: null, paraEquipe: true });
  });

  it('testar a chave (administração): funciona, recusada ou sem crédito, em português', async () => {
    const ok = falso([msg([{ type: 'text', text: 'funcionando' }], 'end_turn')]);
    expect(await testarChaveIa('k', ok.cliente)).toMatchObject({
      ok: true,
      resposta: 'funcionando',
    });
    expect(ok.create.mock.calls[0]![0].max_tokens).toBeLessThanOrEqual(20);
    const erro = (e: Error) =>
      ({ messages: { create: vi.fn(async () => Promise.reject(e)) } }) as never;
    const recusada = await testarChaveIa(
      'k',
      erro(new Anthropic.AuthenticationError(401, undefined, 'invalid x-api-key', new Headers())),
    );
    expect(recusada).toMatchObject({ ok: false, mensagem: expect.stringMatching(/recusou/) });
    const semCredito = await testarChaveIa(
      'k',
      erro(
        new Anthropic.BadRequestError(
          400,
          undefined,
          'Your credit balance is too low',
          new Headers(),
        ),
      ),
    );
    expect(semCredito.mensagem).toMatch(/sem crédito/);
  });

  it('schema no modo estrito: sem maxItems, tamanho de texto e números; campos com esses nomes ficam', () => {
    const api = schemaParaApi(
      z.toJSONSchema(
        z.object({
          servico_ids: z.array(z.uuid()).min(1).max(5),
          dia: z.iso.date(),
          nome: z.string().min(2).max(40),
          pattern: z.number().int().min(0).max(9),
          lista: z.array(z.string()).min(2),
        }),
      ),
    );
    const texto = JSON.stringify(api);
    for (const proibida of [
      'maxItems',
      'minLength',
      'maxLength',
      'minimum',
      'maximum',
      '$schema',
      '"pattern":"',
    ])
      expect(texto).not.toContain(proibida);
    expect(texto).toContain('"minItems":1');
    expect(texto).not.toContain('"minItems":2');
    expect((api as { properties: Record<string, unknown> }).properties).toHaveProperty('pattern');
    expect(texto).toContain('"format":"date"');
  });

  it('pedido recusado (400) não vira "não respondeu": motivo próprio com o detalhe', () => {
    const e = traduzirErro(
      new Anthropic.BadRequestError(
        400,
        undefined,
        'tools.0: maxItems is not supported',
        new Headers(),
      ),
    );
    expect(e).toBeInstanceOf(ErroProvedorIa);
    expect(e).toMatchObject({
      motivo: 'pedido_recusado',
      detalhe: expect.stringContaining('maxItems'),
    });
  });

  it('testar a chave com as ferramentas do bot: manda o mesmo pedido da conversa, no modo estrito', async () => {
    const ok = falso([msg([{ type: 'text', text: 'funcionando' }], 'end_turn')]);
    const marcar = ferramenta({
      nome: 'marcar',
      descricao: 'Marca o horário',
      entrada: z.object({ servico_ids: z.array(z.uuid()).min(1).max(5) }),
      executar: async () => ({ ok: true }),
    });
    await testarChaveIa('k', ok.cliente, [marcar]);
    const pedido = ok.create.mock.calls[0]![0];
    expect(pedido.tools).toHaveLength(1);
    expect(JSON.stringify(pedido.tools)).not.toContain('maxItems');
    expect(pedido.tools![0]).toMatchObject({ name: 'marcar', strict: true });
  });

  it('com muitas ferramentas, as não estritas ficam fora dos limites e vão sem `strict`', async () => {
    const consulta = (n: number) =>
      ferramenta({
        nome: `consulta_${n}`,
        descricao: 'Consulta',
        entrada: z.object({ unidadeId: z.uuid().nullable(), mes: z.string().optional() }),
        estrita: false,
        executar: async () => ({}),
      });
    const propor = ferramenta({
      nome: 'propor',
      descricao: 'Propõe',
      entrada: z.object({ unidadeId: z.uuid().nullable(), motivo: z.string().optional() }),
      executar: async () => ({}),
    });
    const todas = [...Array.from({ length: 25 }, (_, n) => consulta(n)), propor];
    expect(usoDoModoEstrito(todas)).toEqual({ ferramentas: 1, opcionais: 1, unioes: 1 });
    const ok = falso([msg([{ type: 'text', text: 'oi' }], 'end_turn')]);
    await testarChaveIa('k', ok.cliente, todas);
    const { tools } = ok.create.mock.calls[0]![0];
    expect(tools![0]).not.toHaveProperty('strict');
    expect(tools!.at(-1)).toMatchObject({ name: 'propor', strict: true });
  });
});
