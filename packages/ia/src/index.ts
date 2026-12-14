// IA opcional do bot (Fase 4, ADR 0020). Um provedor só (Anthropic, escolha do dono em 01/12/2026)
// pela API de mensagens, com o laço das ferramentas aqui: cada barbearia usa a própria chave ou os
// nossos créditos, cada chamada é medida e o número de passos tem teto. Este pacote não conhece o
// banco: quem chama passa as ferramentas (já presas ao telefone do cliente) e grava o uso.
import Anthropic from '@anthropic-ai/sdk';
import { MODELO_IA_BOT, PASSOS_MAXIMOS_IA, type UsoTokens } from '@pente-fino/shared';
import { z } from 'zod';

/** Uma ferramenta que a IA pode chamar; a entrada é conferida aqui antes de executar. */
export interface FerramentaIa<T extends z.ZodType = z.ZodType> {
  nome: string;
  descricao: string;
  entrada: T;
  /**
   * `false` = a API não força o formato (a entrada continua conferida no zod). Um pedido aceita no
   * máximo `LIMITES_MODO_ESTRITO`: com muitas ferramentas, só as que mudam algo ficam estritas.
   */
  estrita?: boolean;
  executar: (entrada: z.infer<T>) => Promise<unknown>;
}

/** Atalho para declarar com o tipo da entrada inferido. */
export const ferramenta = <T extends z.ZodType>(f: FerramentaIa<T>): FerramentaIa =>
  f as FerramentaIa;

export interface MensagemDoHistorico {
  de: 'cliente' | 'bot';
  texto: string;
}

export interface PedidoIa {
  chave: string;
  sistema: string;
  historico: readonly MensagemDoHistorico[];
  ferramentas: readonly FerramentaIa[];
  modelo?: string;
  passosMaximos?: number;
  /** Teto de tokens de cada resposta (padrão: o da conversa curta do bot). */
  saidaMaxima?: number;
  /** Para os testes: um cliente falso no lugar do provedor. */
  cliente?: Pick<Anthropic, 'messages'>;
}

export interface ResultadoIa {
  /** O texto para o cliente; null quando não deu para responder (vai para a equipe). */
  texto: string | null;
  /** A IA pediu a equipe (ferramenta) ou recusou: a conversa passa para a recepção. */
  paraEquipe: boolean;
  uso: UsoTokens;
  /** Ferramentas chamadas, em ordem (para o registro e os testes). */
  chamadas: string[];
}

/** Erro do provedor que não é culpa da conversa: chave inválida, sem saldo, fora do ar. */
export class ErroProvedorIa extends Error {
  constructor(
    readonly motivo:
      'chave_invalida' | 'sem_credito' | 'limite_do_provedor' | 'pedido_recusado' | 'indisponivel',
    mensagem: string,
    /** O que o provedor respondeu (sem a chave), para o registro e o aviso. */
    readonly detalhe: string | null = null,
  ) {
    super(mensagem);
  }
}

/** O erro do SDK no motivo que o resto do sistema entende (o desconhecido volta como veio). */
export function traduzirErro(e: unknown): unknown {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return new ErroProvedorIa('chave_invalida', 'A chave da Anthropic foi recusada.');
  if (e instanceof Anthropic.RateLimitError)
    return new ErroProvedorIa('limite_do_provedor', 'A Anthropic limitou as chamadas agora.');
  // Conta da Anthropic sem crédito (teste de 01/12/2026: vinha como "não respondeu").
  if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message))
    return new ErroProvedorIa('sem_credito', 'A conta da Anthropic está sem crédito.');
  // Pedido recusado (teste de 06/12/2026: o schema das ferramentas tinha o que o modo estrito
  // não aceita e aparecia como "não respondeu", sem causa): erro nosso, com o detalhe.
  if (e instanceof Anthropic.BadRequestError)
    return new ErroProvedorIa('pedido_recusado', 'A Anthropic recusou o pedido.', e.message);
  if (e instanceof Anthropic.APIError || e instanceof Anthropic.APIConnectionError)
    return new ErroProvedorIa('indisponivel', 'A Anthropic não respondeu.', e.message);
  return e;
}

/**
 * Testa a chave com uma pergunta curtíssima ao mesmo modelo do bot (custa uma fração de centavo).
 * Diz em português o que aconteceu: funcionando, chave recusada, sem crédito ou fora do ar.
 */
export async function testarChaveIa(
  chave: string,
  cliente?: Pick<Anthropic, 'messages'>,
  /** As ferramentas do bot: o teste manda o mesmo pedido da conversa e pega schema recusado. */
  ferramentas: readonly FerramentaIa[] = [],
): Promise<{ ok: boolean; mensagem: string; resposta: string | null; ms: number }> {
  const c = cliente ?? new Anthropic({ apiKey: chave, maxRetries: 0, timeout: 20_000 });
  const inicio = Date.now();
  try {
    const r = await c.messages.create({
      model: MODELO_IA_BOT,
      max_tokens: 20,
      ...(ferramentas.length ? { tools: ferramentas.map(definicao) } : {}),
      messages: [{ role: 'user', content: 'Responda só: funcionando' }],
    });
    const texto = r.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join(' ')
      .trim();
    return {
      ok: true,
      mensagem: 'A chave funciona: a IA respondeu.',
      resposta: texto || null,
      ms: Date.now() - inicio,
    };
  } catch (e) {
    const t = traduzirErro(e);
    const mensagem =
      t instanceof ErroProvedorIa
        ? {
            chave_invalida:
              'A Anthropic recusou esta chave. Confira se copiou inteira e se ela não foi revogada.',
            sem_credito:
              'A chave é válida, mas a conta da Anthropic está sem crédito. Coloque crédito em console.anthropic.com (Billing).',
            limite_do_provedor:
              'A chave é válida, mas a Anthropic limitou as chamadas agora. Tente de novo em instantes.',
            pedido_recusado: `A Anthropic recusou o pedido: ${t.detalhe ?? 'sem detalhe'}`,
            indisponivel: 'A Anthropic não respondeu. Tente de novo em instantes.',
          }[t.motivo]
        : 'Não foi possível testar a chave agora.';
    return { ok: false, mensagem, resposta: null, ms: Date.now() - inicio };
  }
}

/**
 * O histórico no formato da API: começa no cliente; mensagens seguidas do mesmo lado se juntam.
 * Mensagem sem texto (foto, figurinha, clique num anúncio) fica de fora: a API recusa conteúdo
 * vazio, e uma só derrubava a IA da conversa por 24 h (07/12/2026).
 */
export function mensagensDoHistorico(
  historico: readonly MensagemDoHistorico[],
): Anthropic.MessageParam[] {
  const r: Anthropic.MessageParam[] = [];
  for (const m of historico) {
    if (!m.texto.trim()) continue;
    const role = m.de === 'cliente' ? 'user' : 'assistant';
    if (r.length === 0 && role === 'assistant') continue;
    const ultima = r.at(-1);
    if (ultima?.role === role) ultima.content = `${ultima.content as string}\n${m.texto}`;
    else r.push({ role, content: m.texto });
  }
  // A API pede que a conversa termine no cliente (é a ele que a IA responde).
  while (r.at(-1)?.role === 'assistant') r.pop();
  return r;
}

const somar = (u: UsoTokens, r: Anthropic.Usage): UsoTokens => ({
  entrada: u.entrada + r.input_tokens,
  saida: u.saida + r.output_tokens,
  cacheLeitura: u.cacheLeitura + (r.cache_read_input_tokens ?? 0),
  cacheEscrita: u.cacheEscrita + (r.cache_creation_input_tokens ?? 0),
});

/** Palavras do JSON Schema que o modo estrito (`strict: true`) recusa com erro 400. */
const FORA_DO_MODO_ESTRITO = new Set([
  '$schema',
  'pattern',
  'maxItems',
  'uniqueItems',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minProperties',
  'maxProperties',
]);

/**
 * O schema para a API: só o subconjunto do JSON Schema que o modo estrito aceita (`minItems` só 0
 * ou 1). A conferência completa (tamanho da lista, formato) continua no zod, antes de executar.
 */
export function schemaParaApi(valor: unknown, nomesDeCampos = false): unknown {
  if (Array.isArray(valor)) return valor.map((v) => schemaParaApi(v));
  if (!valor || typeof valor !== 'object') return valor;
  return Object.fromEntries(
    Object.entries(valor)
      // Dentro de `properties` as chaves são nomes de campos, não palavras do schema.
      .filter(
        ([k, v]) =>
          nomesDeCampos || (!FORA_DO_MODO_ESTRITO.has(k) && !(k === 'minItems' && Number(v) > 1)),
      )
      .map(([k, v]) => [k, schemaParaApi(v, !nomesDeCampos && k === 'properties')]),
  );
}

/** O que a API aceita por pedido no modo estrito; acima disso, o pedido inteiro volta com 400. */
export const LIMITES_MODO_ESTRITO = { ferramentas: 20, opcionais: 24, unioes: 16 } as const;

/** Quanto um conjunto de ferramentas gasta dos `LIMITES_MODO_ESTRITO`. */
export function usoDoModoEstrito(ferramentas: readonly FerramentaIa[]) {
  const uso = { ferramentas: 0, opcionais: 0, unioes: 0 };
  const contar = (v: unknown): void => {
    if (!v || typeof v !== 'object') return;
    const s = v as { properties?: Record<string, unknown>; required?: string[]; type?: unknown };
    if ('anyOf' in s || Array.isArray(s.type)) uso.unioes++;
    if (s.properties && !Array.isArray(s.properties))
      uso.opcionais += Object.keys(s.properties).filter((k) => !s.required?.includes(k)).length;
    Object.values(v).forEach(contar);
  };
  for (const f of ferramentas) {
    if (f.estrita === false) continue;
    uso.ferramentas++;
    contar(definicao(f).input_schema);
  }
  return uso;
}

const motivoDaRecusa = (erro: z.ZodError | undefined): string =>
  erro
    ? ` ${erro.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    : '';

const definicao = (f: FerramentaIa): Anthropic.Tool => ({
  name: f.nome,
  description: f.descricao,
  input_schema: schemaParaApi(z.toJSONSchema(f.entrada)) as Anthropic.Tool.InputSchema,
  ...(f.estrita === false ? {} : { strict: true }),
});

/**
 * Responde a última mensagem do cliente. A IA só age pelas ferramentas (o limite está nelas, não no
 * texto do prompt): ver horários, marcar, remarcar e cancelar só o que é daquele telefone.
 */
export async function responderComIa(p: PedidoIa): Promise<ResultadoIa> {
  const cliente = p.cliente ?? new Anthropic({ apiKey: p.chave, maxRetries: 1, timeout: 30_000 });
  const ferramentas = new Map(p.ferramentas.map((f) => [f.nome, f]));
  const tools = p.ferramentas.map(definicao);
  const mensagens = mensagensDoHistorico(p.historico);
  let uso: UsoTokens = { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 };
  const chamadas: string[] = [];
  let pediuEquipe = false;
  if (mensagens.length === 0) return { texto: null, paraEquipe: false, uso, chamadas };

  for (let passo = 0; passo < (p.passosMaximos ?? PASSOS_MAXIMOS_IA); passo++) {
    let resposta: Anthropic.Message;
    try {
      resposta = await cliente.messages.create({
        model: p.modelo ?? MODELO_IA_BOT,
        // Teto por custo: a resposta no WhatsApp é curta.
        max_tokens: p.saidaMaxima ?? 2048,
        // Conversa simples: pouco raciocínio, resposta rápida e barata.
        output_config: { effort: 'low' },
        // O prompt fixo da barbearia e as ferramentas ficam no cache entre as mensagens.
        system: [{ type: 'text', text: p.sistema, cache_control: { type: 'ephemeral' } }],
        tools,
        messages: mensagens,
      });
    } catch (e) {
      throw traduzirErro(e);
    }
    uso = somar(uso, resposta.usage);

    // A IA recusou (segurança): a equipe responde.
    if (resposta.stop_reason === 'refusal') return { texto: null, paraEquipe: true, uso, chamadas };

    const usos = resposta.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    if (resposta.stop_reason !== 'tool_use' || usos.length === 0) {
      const texto = resposta.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();
      return { texto: texto || null, paraEquipe: pediuEquipe || !texto, uso, chamadas };
    }

    mensagens.push({ role: 'assistant', content: resposta.content });
    const resultados: Anthropic.ToolResultBlockParam[] = [];
    for (const u of usos) {
      chamadas.push(u.name);
      const f = ferramentas.get(u.name);
      const entrada = f?.entrada.safeParse(u.input);
      if (!f || !entrada?.success) {
        resultados.push({
          type: 'tool_result',
          tool_use_id: u.id,
          is_error: true,
          // O motivo vai junto: sem ele, a IA repetia o mesmo erro até acabar os passos.
          content: `Entrada inválida para esta ferramenta.${motivoDaRecusa(entrada?.error)}`,
        });
        continue;
      }
      try {
        const r = await f.executar(entrada.data);
        if (u.name === 'chamar_equipe') pediuEquipe = true;
        resultados.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(r) });
      } catch (e) {
        // Regra de negócio recusada (horário ocupado, fora da janela): a IA explica ao cliente.
        resultados.push({
          type: 'tool_result',
          tool_use_id: u.id,
          is_error: true,
          content: e instanceof Error ? e.message : 'Não deu certo.',
        });
      }
    }
    // Passou para a equipe: mais uma volta só para a IA se despedir em uma frase.
    mensagens.push({ role: 'user', content: resultados });
  }
  // Passou do teto de passos sem terminar: a equipe assume.
  return { texto: null, paraEquipe: true, uso, chamadas };
}
