import {
  modeloWhatsapp,
  nomeNaMeta,
  situacaoDoModelo,
  tipoDoNomeNaMeta,
  TIPOS_MODELO,
  type MensagemDeToque,
  type ModelosNaMeta,
  type UsoDeModelo,
  BOTAO_TELA_AGENDAMENTO,
  telasDoAgendamento,
  VERSAO_TELA_AGENDAMENTO,
  limiteDoNivel,
  qualidadeDaMeta,
  verificadaNaMeta,
  type SaudeDoNumero,
} from '@pente-fino/shared';
import { z } from 'zod';
import { ErroProvedorWhatsApp } from './provedor.js';

/** API oficial do WhatsApp (ADR 0038). Documentação conferida em 14/12/2026. */
export const VERSAO_API_WHATSAPP = 'v27.0';
const BASE = `https://graph.facebook.com/${VERSAO_API_WHATSAPP}`;
/** Legenda de foto da Meta; maior que isto vai num texto à parte. */
const LEGENDA_MAX = 1024;
const TEXTO_MAX = 4096;

/** O que abre o número da unidade na Meta. O token vem decifrado e nunca vai para log. */
export interface CredencialOficial {
  telefoneId: string;
  wabaId: string;
  token: string;
}
export interface NumeroOficial {
  telefoneId: string;
  /** Só dígitos. */
  numero: string;
  /** Continua no aplicativo WhatsApp Business do celular (coexistência). */
  noCelular: boolean;
  /** Já registrado na API de Nuvem. Número novo (inclusive o digital da Meta) chega sem isto. */
  registrado: boolean;
}
export interface AplicativoWhatsapp {
  id: string;
  segredo: string;
}

/**
 * Por que a Meta recusou, no que muda o que fazemos: `acesso` (token ou permissão: reconectar),
 * `pagamento` (cartão do cliente na Meta), `limite` (esperar), `janela` (passou das 24 horas),
 * `modelo`, `contato` (não recebe) e `restrita` (a Meta restringiu a conta).
 */
export type MotivoOficial =
  'acesso' | 'pagamento' | 'limite' | 'janela' | 'modelo' | 'contato' | 'restrita' | 'outro';

export function motivoDoCodigo(codigo: number | null): MotivoOficial {
  if (codigo === null) return 'outro';
  if (codigo === 190 || codigo === 10 || codigo === 131005 || (codigo >= 200 && codigo < 300))
    return 'acesso';
  if (codigo === 131042) return 'pagamento';
  if ([4, 80007, 130429, 131048, 131056, 131064].includes(codigo)) return 'limite';
  if (codigo === 131047) return 'janela';
  if (codigo >= 132000 && codigo < 133000) return 'modelo';
  if ([130403, 130472, 131026, 131049, 131050].includes(codigo)) return 'contato';
  if ([368, 130497, 131031].includes(codigo)) return 'restrita';
  return 'outro';
}

/** Em palavras de quem usa: aparece na conversa e na tela do Bot. */
export const TEXTO_MOTIVO_OFICIAL: Readonly<Record<MotivoOficial, string>> = {
  acesso: 'A Meta recusou o acesso. Conecte o número de novo em Bot → Conexão.',
  pagamento: 'A Meta não conseguiu cobrar. Confira o cartão no Gerenciador do WhatsApp.',
  limite: 'A Meta pediu para esperar: o número chegou ao limite de mensagens.',
  janela: 'Passaram 24 horas da última mensagem do cliente. Responda pelo WhatsApp do celular.',
  modelo: 'A Meta não aceitou o modelo da mensagem.',
  contato: 'O WhatsApp não entregou a mensagem para este contato.',
  restrita: 'A Meta restringiu este número. Veja o motivo no Gerenciador do WhatsApp.',
  outro: 'A Meta não aceitou a mensagem.',
};

/** O que só o dono resolve, na Meta ou conectando de novo: aparece na tela do Bot. */
export const MOTIVOS_DO_DONO: readonly MotivoOficial[] = ['acesso', 'pagamento', 'restrita'];

export class ErroWhatsappOficial extends ErroProvedorWhatsApp {
  constructor(
    readonly motivo: MotivoOficial,
    readonly codigo: number | null = null,
    status: number | null = null,
  ) {
    super(`${TEXTO_MOTIVO_OFICIAL[motivo]}${codigo === null ? '' : ` (código ${codigo})`}`, status);
    this.name = 'ErroWhatsappOficial';
  }
  /** Tentar de novo só vale para falha passageira. */
  get passageiro(): boolean {
    return this.motivo === 'limite' || this.motivo === 'outro';
  }
}

const enviada = z.object({ messages: z.array(z.object({ id: z.string().min(1) })).min(1) });
const comId = z.object({ id: z.string().min(1) });
const comToken = z.object({ access_token: z.string().min(1) });
const numerosDaConta = z.object({
  data: z.array(
    z.object({
      id: z.string().min(1),
      display_phone_number: z.string().min(1),
      is_on_biz_app: z.boolean().optional(),
      platform_type: z.string().optional(),
    }),
  ),
});
const telasDaConta = z.object({
  data: z.array(z.object({ id: z.string(), name: z.string(), status: z.string() })),
});
const modelosDaConta = z.object({
  data: z.array(
    z.object({ name: z.string(), status: z.string(), category: z.string().optional() }),
  ),
  paging: z
    .object({ cursors: z.object({ after: z.string() }).optional(), next: z.string() })
    .partial()
    .optional(),
});

export interface WhatsappOficial {
  readonly nome: string;
  /** Troca o código da janela da Meta (vale 5 minutos) pelo acesso à conta do cliente. */
  trocarCodigo(codigo: string): Promise<string>;
  numeros(wabaId: string, token: string): Promise<NumeroOficial[]>;
  /**
   * Liga na API de Nuvem um número que não está no celular (ADR 0038). O PIN vira a confirmação em
   * duas etapas do número; para registrar de novo, tem de ser o mesmo.
   */
  registrar(telefoneId: string, token: string, pin: string): Promise<void>;
  assinarWebhook(wabaId: string, token: string): Promise<void>;
  cancelarWebhook(wabaId: string, token: string): Promise<void>;
  enviarTexto(c: CredencialOficial, telefone: string, texto: string): Promise<Enviado>;
  enviarToque(c: CredencialOficial, telefone: string, m: MensagemDeToque): Promise<Enviado>;
  enviarImagem(
    c: CredencialOficial,
    telefone: string,
    jpeg: Buffer,
    legenda: string,
  ): Promise<Enviado>;
  enviarDocumento(
    c: CredencialOficial,
    telefone: string,
    pdf: Buffer,
    nomeArquivo: string,
  ): Promise<Enviado>;
  enviarModelo(c: CredencialOficial, telefone: string, m: UsoDeModelo): Promise<Enviado>;
  /** Manda para aprovação os modelos que faltam e devolve a situação de todos. */
  prepararModelos(wabaId: string, token: string): Promise<ModelosNaMeta>;
  modelos(wabaId: string, token: string): Promise<ModelosNaMeta>;
  /** Limite diário e qualidade do número, e se a empresa foi verificada. Só leitura. */
  saude(c: CredencialOficial): Promise<SaudeDoNumero>;
  /** Manda a chave pública e publica a tela de agendamento (ADR 0039); devolve o id dela. */
  prepararTela(
    c: CredencialOficial,
    d: { chavePublica: string; endereco: string },
  ): Promise<string>;
  enviarTela(
    c: CredencialOficial,
    telefone: string,
    d: { flowId: string; codigo: string; texto: string },
  ): Promise<Enviado>;
}
export interface Enviado {
  idExterno: string;
}

const so = (v: string) => encodeURIComponent(v);

export class WhatsappOficialMeta implements WhatsappOficial {
  readonly nome = 'oficial';
  constructor(
    private readonly aplicativo?: AplicativoWhatsapp,
    private readonly busca: typeof fetch = fetch,
    private readonly tempoMs = 15_000,
  ) {}

  private async pedir(caminho: string, token: string | null, init: RequestInit = {}) {
    let r: Response;
    try {
      r = await this.busca(`${BASE}/${caminho}`, {
        ...init,
        headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...init.headers },
        signal: AbortSignal.timeout(this.tempoMs),
      });
    } catch {
      // Sem o endereço no erro: na troca do código ele leva o segredo do aplicativo.
      throw new ErroWhatsappOficial('outro');
    }
    const corpo: unknown = await r.json().catch(() => null);
    if (r.ok) return corpo;
    const codigo = (corpo as { error?: { code?: unknown } } | null)?.error?.code;
    const n = typeof codigo === 'number' ? codigo : null;
    const motivo = r.status === 401 ? 'acesso' : r.status === 429 ? 'limite' : motivoDoCodigo(n);
    throw new ErroWhatsappOficial(motivo, n, r.status);
  }

  private json(caminho: string, token: string, corpo: unknown) {
    return this.pedir(caminho, token, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  }

  private async enviar(c: CredencialOficial, telefone: string, conteudo: Record<string, unknown>) {
    const r = enviada.safeParse(
      await this.json(`${so(c.telefoneId)}/messages`, c.token, {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: telefone,
        ...conteudo,
      }),
    );
    if (!r.success) throw new ErroWhatsappOficial('outro');
    return { idExterno: r.data.messages[0]!.id };
  }

  async trocarCodigo(codigo: string): Promise<string> {
    if (!this.aplicativo) throw new ErroWhatsappOficial('acesso');
    const q = new URLSearchParams({
      client_id: this.aplicativo.id,
      client_secret: this.aplicativo.segredo,
      code: codigo,
    });
    const r = comToken.safeParse(await this.pedir(`oauth/access_token?${q}`, null));
    if (!r.success) throw new ErroWhatsappOficial('acesso');
    return r.data.access_token;
  }

  async numeros(wabaId: string, token: string): Promise<NumeroOficial[]> {
    const r = numerosDaConta.safeParse(
      await this.pedir(
        `${so(wabaId)}/phone_numbers?fields=id,display_phone_number,is_on_biz_app,platform_type`,
        token,
      ),
    );
    if (!r.success) throw new ErroWhatsappOficial('outro');
    return r.data.data.map((n) => ({
      telefoneId: n.id,
      numero: n.display_phone_number.replace(/\D/g, ''),
      noCelular: n.is_on_biz_app === true,
      registrado: n.platform_type === 'CLOUD_API',
    }));
  }

  async registrar(telefoneId: string, token: string, pin: string): Promise<void> {
    await this.json(`${so(telefoneId)}/register`, token, { messaging_product: 'whatsapp', pin });
  }

  async assinarWebhook(wabaId: string, token: string): Promise<void> {
    await this.pedir(`${so(wabaId)}/subscribed_apps`, token, { method: 'POST' });
  }
  async cancelarWebhook(wabaId: string, token: string): Promise<void> {
    await this.pedir(`${so(wabaId)}/subscribed_apps`, token, { method: 'DELETE' });
  }

  async enviarTexto(c: CredencialOficial, telefone: string, texto: string): Promise<Enviado> {
    let ultimo: Enviado | null = null;
    for (const body of partes(texto))
      ultimo = await this.enviar(c, telefone, { type: 'text', text: { body } });
    if (!ultimo) throw new ErroWhatsappOficial('outro');
    return ultimo;
  }

  enviarToque(c: CredencialOficial, telefone: string, m: MensagemDeToque): Promise<Enviado> {
    const action =
      m.tipo === 'botoes'
        ? {
            buttons: m.opcoes.map((o) => ({ type: 'reply', reply: { id: o.id, title: o.titulo } })),
          }
        : {
            button: 'Ver opções',
            sections: [
              {
                title: 'Opções',
                rows: m.opcoes.map((o) => ({
                  id: o.id,
                  title: o.titulo,
                  ...(o.descricao ? { description: o.descricao } : {}),
                })),
              },
            ],
          };
    return this.enviar(c, telefone, {
      type: 'interactive',
      interactive: {
        type: m.tipo === 'botoes' ? 'button' : 'list',
        body: { text: m.texto },
        action,
      },
    });
  }

  /** Guarda o arquivo na Meta e devolve o id (nada fica em endereço público nosso). */
  private async guardar(c: CredencialOficial, arquivo: Buffer, tipo: string, nome: string) {
    const f = new FormData();
    f.set('messaging_product', 'whatsapp');
    f.set('type', tipo);
    f.set('file', new Blob([new Uint8Array(arquivo)], { type: tipo }), nome);
    const r = comId.safeParse(
      await this.pedir(`${so(c.telefoneId)}/media`, c.token, { method: 'POST', body: f }),
    );
    if (!r.success) throw new ErroWhatsappOficial('outro');
    return r.data.id;
  }

  async enviarImagem(
    c: CredencialOficial,
    telefone: string,
    jpeg: Buffer,
    legenda: string,
  ): Promise<Enviado> {
    const id = await this.guardar(c, jpeg, 'image/jpeg', 'foto.jpg');
    const cabe = [...legenda].length <= LEGENDA_MAX;
    const foto = await this.enviar(c, telefone, {
      type: 'image',
      image: { id, ...(cabe && legenda.trim() ? { caption: legenda } : {}) },
    });
    return cabe ? foto : this.enviarTexto(c, telefone, legenda);
  }

  async enviarDocumento(
    c: CredencialOficial,
    telefone: string,
    pdf: Buffer,
    nomeArquivo: string,
  ): Promise<Enviado> {
    const filename = /\.pdf$/i.test(nomeArquivo) ? nomeArquivo : `${nomeArquivo}.pdf`;
    const id = await this.guardar(c, pdf, 'application/pdf', filename);
    return this.enviar(c, telefone, { type: 'document', document: { id, filename } });
  }

  enviarModelo(c: CredencialOficial, telefone: string, m: UsoDeModelo): Promise<Enviado> {
    return this.enviar(c, telefone, {
      type: 'template',
      template: {
        name: nomeNaMeta(m.tipo),
        language: { code: 'pt_BR' },
        components: [
          { type: 'body', parameters: m.valores.map((text) => ({ type: 'text', text })) },
          ...modeloWhatsapp(m.tipo).botoes.map((b, i) => ({
            type: 'button',
            sub_type: 'quick_reply',
            index: String(i),
            parameters: [{ type: 'payload', payload: b.valor }],
          })),
        ],
      },
    });
  }

  async modelos(wabaId: string, token: string): Promise<ModelosNaMeta> {
    const saida: ModelosNaMeta = {};
    let depois = '';
    // Cliente que já usava a API pode ter muitos modelos dele: lê em páginas, com um teto.
    for (let pagina = 0; pagina < 10; pagina++) {
      const r = modelosDaConta.safeParse(
        await this.pedir(
          `${so(wabaId)}/message_templates?fields=name,status,category&limit=100${depois && `&after=${so(depois)}`}`,
          token,
        ),
      );
      if (!r.success) throw new ErroWhatsappOficial('outro');
      for (const m of r.data.data) {
        const tipo = tipoDoNomeNaMeta(m.name);
        if (tipo)
          saida[tipo] = {
            situacao: situacaoDoModelo(m.status),
            categoria: m.category === 'MARKETING' ? 'MARKETING' : 'UTILITY',
          };
      }
      const proximo = r.data.paging?.cursors?.after;
      if (!r.data.paging?.next || !proximo) break;
      depois = proximo;
    }
    return saida;
  }

  async saude(c: CredencialOficial): Promise<SaudeDoNumero> {
    // Cada leitura vale sozinha: sem uma, a outra ainda serve.
    const [numero, conta] = await Promise.all([
      this.pedir(`${so(c.telefoneId)}?fields=quality_rating,messaging_limit_tier`, c.token).catch(
        () => null,
      ),
      this.pedir(`${so(c.wabaId)}?fields=business_verification_status`, c.token).catch(() => null),
    ]);
    const n = (numero ?? {}) as Record<string, unknown>;
    const w = (conta ?? {}) as Record<string, unknown>;
    return {
      empresaVerificada: verificadaNaMeta(w.business_verification_status),
      limite: limiteDoNivel(n.messaging_limit_tier),
      qualidade: qualidadeDaMeta(n.quality_rating),
    };
  }

  async prepararModelos(wabaId: string, token: string): Promise<ModelosNaMeta> {
    const saida = await this.modelos(wabaId, token);
    for (const tipo of TIPOS_MODELO) {
      if (saida[tipo]) continue;
      const m = modeloWhatsapp(tipo);
      try {
        const r = (await this.json(`${so(wabaId)}/message_templates`, token, {
          name: nomeNaMeta(tipo),
          language: 'pt_BR',
          category: m.categoria,
          components: [
            { type: 'BODY', text: m.texto, example: { body_text: [m.exemplos] } },
            ...(m.botoes.length
              ? [
                  {
                    type: 'BUTTONS',
                    buttons: m.botoes.map((b) => ({ type: 'QUICK_REPLY', text: b.rotulo })),
                  },
                ]
              : []),
          ],
        })) as { status?: unknown; category?: unknown } | null;
        saida[tipo] = {
          situacao: situacaoDoModelo(String(r?.status ?? 'PENDING')),
          categoria: r?.category === 'MARKETING' ? 'MARKETING' : m.categoria,
        };
      } catch (e) {
        // Sem acesso ou no limite: não adianta insistir nos outros. O resto tenta de novo depois.
        if (e instanceof ErroWhatsappOficial && ['acesso', 'limite'].includes(e.motivo)) throw e;
      }
    }
    return saida;
  }

  async prepararTela(
    c: CredencialOficial,
    d: { chavePublica: string; endereco: string },
  ): Promise<string> {
    await this.pedir(`${so(c.telefoneId)}/whatsapp_business_encryption`, c.token, {
      method: 'POST',
      body: new URLSearchParams({ business_public_key: d.chavePublica }),
    });
    const nome = `pente_fino_agendar_v${VERSAO_TELA_AGENDAMENTO}_${c.telefoneId}`;
    const r = telasDaConta.safeParse(
      await this.pedir(`${so(c.wabaId)}/flows?fields=id,name,status&limit=100`, c.token),
    );
    const nossas = r.success ? r.data.data.filter((t) => t.name.startsWith(nome)) : [];
    const pronta = nossas.find((t) => t.status === 'PUBLISHED');
    if (pronta) return pronta.id;
    // Ficou pela metade numa tentativa anterior: começa de novo (só rascunho pode ser apagado).
    for (const t of nossas.filter((x) => x.status === 'DRAFT'))
      await this.pedir(so(t.id), c.token, { method: 'DELETE' });
    const criada = comId.safeParse(
      await this.json(`${so(c.wabaId)}/flows`, c.token, {
        // O nome não pode repetir o de uma tela suspensa ou encerrada, que fica lá.
        name: nossas.some((t) => t.status !== 'DRAFT') ? `${nome}_${Date.now()}` : nome,
        categories: ['APPOINTMENT_BOOKING'],
        endpoint_uri: d.endereco,
        flow_json: JSON.stringify(telasDoAgendamento()),
      }),
    );
    if (!criada.success) throw new ErroWhatsappOficial('outro');
    const flow = so(criada.data.id);
    if (this.aplicativo) await this.json(flow, c.token, { application_id: this.aplicativo.id });
    await this.pedir(`${flow}/publish`, c.token, { method: 'POST' });
    return criada.data.id;
  }

  enviarTela(
    c: CredencialOficial,
    telefone: string,
    d: { flowId: string; codigo: string; texto: string },
  ): Promise<Enviado> {
    return this.enviar(c, telefone, {
      type: 'interactive',
      interactive: {
        type: 'flow',
        body: { text: d.texto },
        action: {
          name: 'flow',
          parameters: {
            flow_message_version: '3',
            flow_id: d.flowId,
            flow_token: d.codigo,
            flow_cta: BOTAO_TELA_AGENDAMENTO,
            flow_action: 'data_exchange',
          },
        },
      },
    });
  }
}

/** Texto maior que o limite da Meta sai em partes, quebrando na linha ou no espaço. */
export function partes(texto: string, max = TEXTO_MAX): string[] {
  const saida: string[] = [];
  let resto = texto.trim();
  while (resto.length > max) {
    const trecho = resto.slice(0, max);
    const em = Math.max(trecho.lastIndexOf('\n'), trecho.lastIndexOf(' '));
    const fim = em > max / 2 ? em : max;
    saida.push(resto.slice(0, fim).trim());
    resto = resto.slice(fim).trim();
  }
  if (resto) saida.push(resto);
  return saida;
}

/**
 * A Meta de mentira, para testes e desenvolvimento: o código "codigo-<número>" abre uma conta com
 * aquele número; os modelos saem aprovados na hora.
 */
export class WhatsappOficialFalso implements WhatsappOficial {
  readonly nome = 'falso';
  readonly enviados: {
    telefoneId: string;
    telefone: string;
    tipo: 'texto' | 'toque' | 'imagem' | 'documento' | 'modelo' | 'tela';
    conteudo: unknown;
    idExterno: string;
  }[] = [];
  readonly assinados = new Set<string>();
  /** O PIN de cada número registrado, e os que estão ligados agora na API de Nuvem. */
  readonly registrados = new Map<string, string>();
  readonly naNuvem = new Set<string>();
  /** Próximo envio falha com este motivo. */
  falharCom: MotivoOficial | null = null;

  private guardar(
    c: CredencialOficial,
    telefone: string,
    tipo: (typeof this.enviados)[number]['tipo'],
    conteudo: unknown,
  ): Promise<Enviado> {
    if (this.falharCom) {
      const motivo = this.falharCom;
      this.falharCom = null;
      return Promise.reject(new ErroWhatsappOficial(motivo));
    }
    const idExterno = `wamid.falso.${this.enviados.length + 1}.${Date.now()}`;
    this.enviados.push({ telefoneId: c.telefoneId, telefone, tipo, conteudo, idExterno });
    return Promise.resolve({ idExterno });
  }

  async trocarCodigo(codigo: string): Promise<string> {
    // codigo-novo-<número>: um número fora do celular, que ainda precisa ser registrado.
    if (!/^codigo-(novo-)?\d{10,15}$/.test(codigo)) throw new ErroWhatsappOficial('acesso');
    return `token-${codigo.slice('codigo-'.length)}`;
  }
  async numeros(_wabaId: string, token: string): Promise<NumeroOficial[]> {
    const novo = token.startsWith('token-novo-');
    const numero = token.replace(/^token-(novo-)?/, '');
    const telefoneId = `9${numero}`;
    return [
      {
        telefoneId,
        numero,
        noCelular: !novo,
        registrado: !novo || this.naNuvem.has(telefoneId),
      },
    ];
  }
  async registrar(telefoneId: string, _token: string, pin: string): Promise<void> {
    const antes = this.registrados.get(telefoneId);
    if (antes && antes !== pin) throw new ErroWhatsappOficial('outro', 133005);
    this.registrados.set(telefoneId, pin);
    this.naNuvem.add(telefoneId);
  }
  async assinarWebhook(wabaId: string): Promise<void> {
    this.assinados.add(wabaId);
  }
  async cancelarWebhook(wabaId: string): Promise<void> {
    this.assinados.delete(wabaId);
  }
  enviarTexto(c: CredencialOficial, telefone: string, texto: string) {
    return this.guardar(c, telefone, 'texto', texto);
  }
  enviarToque(c: CredencialOficial, telefone: string, m: MensagemDeToque) {
    return this.guardar(c, telefone, 'toque', m);
  }
  enviarImagem(c: CredencialOficial, telefone: string, _jpeg: Buffer, legenda: string) {
    return this.guardar(c, telefone, 'imagem', legenda);
  }
  enviarDocumento(c: CredencialOficial, telefone: string, _pdf: Buffer, nome: string) {
    return this.guardar(c, telefone, 'documento', nome);
  }
  enviarModelo(c: CredencialOficial, telefone: string, m: UsoDeModelo) {
    return this.guardar(c, telefone, 'modelo', m);
  }
  /** Chave pública de cada número, para o teste fazer o papel do WhatsApp do cliente. */
  readonly chaves = new Map<string, string>();
  async prepararTela(c: CredencialOficial, d: { chavePublica: string }) {
    this.chaves.set(c.telefoneId, d.chavePublica);
    return `tela-${c.telefoneId}`;
  }
  enviarTela(c: CredencialOficial, telefone: string, d: unknown) {
    return this.guardar(c, telefone, 'tela', d);
  }
  async modelos(): Promise<ModelosNaMeta> {
    return Object.fromEntries(
      TIPOS_MODELO.map((t) => [
        t,
        { situacao: 'aprovado', categoria: modeloWhatsapp(t).categoria } as const,
      ]),
    );
  }
  prepararModelos() {
    return this.modelos();
  }
  /** O teste muda para simular empresa sem verificação. */
  saudeFalsa: SaudeDoNumero = { empresaVerificada: true, limite: 1000, qualidade: 'alta' };
  async saude(): Promise<SaudeDoNumero> {
    return this.saudeFalsa;
  }
}
