import { TEXTO_CONFIRMOU_NA_TELA, type EventoWhatsapp } from '@pente-fino/shared';

/** A instância do sistema para um número da API oficial (`bot_conexao.instancia`). */
export const instanciaOficial = (telefoneId: string) => `wa-${telefoneId}`;

/** O que a Meta contou num aviso: um mesmo aviso pode trazer vários números e assuntos. */
export interface AvisosDaMeta {
  eventos: Exclude<EventoWhatsapp, { tipo: 'conexao' }>[];
  /** Mensagens nossas que a Meta aceitou e depois não entregou. */
  falhas: { instancia: string; idExterno: string; codigo: number | null }[];
  /** Escreveu quem esconde o número (nome de usuário): o sistema não tem como responder. */
  semNumero: string[];
  /** Contas (WABA) em que algum modelo mudou de situação ou de categoria. */
  modelosMudaram: string[];
  /** Contas que tiraram o nosso acesso ou foram encerradas. */
  desligadas: string[];
  /** Telas de agendamento (Flows) que a Meta suspendeu ou devolveu (ADR 0039). */
  telas: { wabaId: string; flowId: string; situacao: string }[];
}

type Solto = Record<string, unknown>;
const objeto = (v: unknown): Solto | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Solto) : null;
const lista = (v: unknown): Solto[] =>
  Array.isArray(v) ? v.map(objeto).filter((x): x is Solto => !!x) : [];
const id = (v: unknown) => {
  const s = typeof v === 'number' ? String(v) : v;
  return typeof s === 'string' && s.trim() ? s.trim() : null;
};
const telefoneDe = (v: unknown) => {
  const d = (id(v) ?? '').replace(/\D/g, '');
  return d.length >= 10 && d.length <= 15 ? d : null;
};
const curto = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
const quando = (v: unknown, agora: Date) => {
  const s = Number(v);
  return (Number.isFinite(s) && s > 0 ? new Date(s * 1000) : agora).toISOString();
};

const MIDIA = ['image', 'video', 'sticker', 'document', 'location', 'contacts'];

interface Conteudo {
  texto: string;
  conteudo: 'texto' | 'audio' | 'midia' | 'ilegivel';
  toque: { rotulo: string; mensagemId: string | null } | null;
  tela?: string;
}

/** A resposta da tela vem como texto em JSON; o código é o que pusemos no botão. */
function codigoDaTela(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  try {
    return curto(objeto(JSON.parse(v))?.flow_token, 200);
  } catch {
    return null;
  }
}

/** Null: não é mensagem do cliente (reação, apagada, editada, aviso do sistema). */
function conteudoDe(m: Solto): Conteudo | null {
  const tipo = id(m.type) ?? '';
  const mensagemId = id(objeto(m.context)?.id);
  const tocou = (valor: unknown, rotulo: unknown): Conteudo | null => {
    const texto = curto(valor, 200);
    return texto
      ? {
          texto,
          conteudo: 'texto',
          toque: { rotulo: curto(rotulo, 200) ?? texto, mensagemId },
        }
      : null;
  };
  if (tipo === 'interactive') {
    const i = objeto(m.interactive);
    const tela = objeto(i?.nfm_reply);
    if (tela) {
      const codigo = codigoDaTela(tela.response_json);
      return codigo
        ? { texto: TEXTO_CONFIRMOU_NA_TELA, conteudo: 'texto', toque: null, tela: codigo }
        : null;
    }
    const r = objeto(i?.button_reply) ?? objeto(i?.list_reply);
    return tocou(r?.id, r?.title);
  }
  if (tipo === 'button') {
    const b = objeto(m.button);
    return tocou(b?.payload, b?.text);
  }
  const corpo = objeto(m[tipo]);
  const texto = curto(tipo === 'text' ? corpo?.body : corpo?.caption, 2000) ?? '';
  if (texto) return { texto, conteudo: 'texto', toque: null };
  if (tipo === 'audio') return { texto, conteudo: 'audio', toque: null };
  if (MIDIA.includes(tipo)) return { texto, conteudo: 'midia', toque: null };
  if (tipo === 'unsupported') return { texto, conteudo: 'ilegivel', toque: null };
  return null;
}

const ENCERROU = [
  'PARTNER_REMOVED',
  'PARTNER_APP_UNINSTALLED',
  'ACCOUNT_DELETED',
  'ACCOUNT_OFFBOARDED',
];

export function lerWebhookOficial(corpo: unknown, agora = new Date()): AvisosDaMeta {
  const saida: AvisosDaMeta = {
    eventos: [],
    falhas: [],
    semNumero: [],
    modelosMudaram: [],
    desligadas: [],
    telas: [],
  };
  const c = objeto(corpo);
  if (!c || c.object !== 'whatsapp_business_account') return saida;
  for (const entrada of lista(c.entry)) {
    const waba = id(entrada.id);
    for (const mudanca of lista(entrada.changes)) {
      const v = objeto(mudanca.value);
      if (!v) continue;
      if (mudanca.field === 'account_update') {
        const conta = id(objeto(v.waba_info)?.waba_id) ?? waba;
        if (conta && ENCERROU.includes(id(v.event) ?? '')) saida.desligadas.push(conta);
        continue;
      }
      if (mudanca.field === 'flows') {
        const flowId = id(v.flow_id);
        const situacao = id(v.new_status);
        if (waba && flowId && situacao && v.event === 'FLOW_STATUS_CHANGE')
          saida.telas.push({ wabaId: waba, flowId, situacao: situacao.toUpperCase() });
        continue;
      }
      if (
        mudanca.field === 'message_template_status_update' ||
        mudanca.field === 'template_category_update'
      ) {
        if (waba) saida.modelosMudaram.push(waba);
        continue;
      }
      const telefoneId = id(objeto(v.metadata)?.phone_number_id);
      if (!telefoneId) continue;
      const instancia = instanciaOficial(telefoneId);
      if (mudanca.field === 'smb_message_echoes') {
        // A equipe respondeu pelo celular: o bot sai da conversa.
        for (const m of lista(v.message_echoes)) {
          const telefone = telefoneDe(m.to);
          const idExterno = id(m.id);
          const lido = conteudoDe(m);
          if (!telefone || !idExterno || !lido || lido.conteudo === 'ilegivel') continue;
          saida.eventos.push({
            tipo: 'propria',
            instancia,
            idExterno,
            telefone,
            texto: lido.texto,
            recebidaEm: quando(m.timestamp, agora),
          });
        }
        continue;
      }
      if (mudanca.field !== 'messages') continue;
      const contatos = lista(v.contacts);
      for (const m of lista(v.messages)) {
        const idExterno = id(m.id);
        const lido = conteudoDe(m);
        if (!idExterno || !lido) continue;
        const doContato =
          contatos.find((x) => id(x.user_id) && id(x.user_id) === id(m.from_user_id)) ??
          contatos.find((x) => id(x.wa_id) && id(x.wa_id) === id(m.from)) ??
          (contatos.length === 1 ? contatos[0] : undefined);
        const telefone = telefoneDe(m.from) ?? telefoneDe(doContato?.wa_id);
        if (!telefone) {
          saida.semNumero.push(instancia);
          continue;
        }
        const r = objeto(m.referral);
        saida.eventos.push({
          tipo: 'mensagem',
          instancia,
          idExterno,
          telefone,
          nome: curto(objeto(doContato?.profile)?.name, 80),
          texto: lido.texto,
          conteudo: lido.conteudo,
          toque: lido.toque,
          ...(lido.tela ? { tela: lido.tela } : {}),
          // Clique para o WhatsApp num anúncio; publicação compartilhada não conta.
          anuncio:
            r && id(r.source_type) === 'ad'
              ? { titulo: curto(r.headline, 200) ?? curto(r.body, 200), origemId: id(r.source_id) }
              : null,
          recebidaEm: quando(m.timestamp, agora),
        });
      }
      for (const s of lista(v.statuses)) {
        const idExterno = id(s.id);
        if (s.status !== 'failed' || !idExterno) continue;
        const codigo = Number(lista(s.errors)[0]?.code);
        saida.falhas.push({
          instancia,
          idExterno,
          codigo: Number.isFinite(codigo) && codigo > 0 ? codigo : null,
        });
      }
    }
  }
  saida.semNumero = [...new Set(saida.semNumero)];
  saida.modelosMudaram = [...new Set(saida.modelosMudaram)];
  saida.desligadas = [...new Set(saida.desligadas)];
  return saida;
}
