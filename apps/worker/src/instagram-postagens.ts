// Postagens do Instagram (ADR 0026, I4). Cada passada reserva a postagem, confere a cota da Meta,
// prepara as fotos, espera ficarem prontas e publica. Todas as chamadas à Meta ficam fora da
// transação. O contêiner é guardado antes de publicar e conferido antes de tentar de novo: se a
// resposta da Meta se perdeu, a postagem não sai duas vezes.
import {
  adiarPostagem,
  chaveDaConta,
  decifrar,
  guardarMidiaDaPostagem,
  postagensNaHora,
  registrarFalhaDaPostagem,
  registrarPublicada,
  reservarPostagem,
  TEXTO_DESISTIU_DA_POSTAGEM,
  type PostagemReservada,
  type PrismaClient,
} from '@pente-fino/db';
import { ErroInstagram, type ProvedorInstagram } from '@pente-fino/instagram';
import {
  desistiuDaPostagem,
  ESPERA_LIMITE_POSTAGEM_MIN,
  MAXIMO_PREPARO_POSTAGEM_MIN,
  TENTATIVAS_POSTAGEM,
  type TrabalhoNotificacao,
} from '@pente-fino/shared';

export interface DependenciasPostagens {
  prisma: PrismaClient;
  provedor: ProvedorInstagram;
  chavePlataforma: Buffer;
  /** Endereço público do sistema: a Meta busca as fotos nele. */
  appUrl: string;
  avisar: (n: TrabalhoNotificacao[]) => Promise<unknown>;
  agora?: () => Date;
  /** Espera curta enquanto a Meta prepara as fotos (os testes não esperam). */
  esperar?: (ms: number) => Promise<void>;
  log: (texto: string) => void;
}

export type ResultadoPostagem = 'nada' | 'publicada' | 'esperando' | 'falhou';

const CONFERENCIAS = 5;
const ENTRE_CONFERENCIAS_MS = 3_000;
const minutos = (d: Date, n: number) => new Date(d.getTime() + n * 60_000);

export async function publicarPostagem(
  d: DependenciasPostagens,
  contaId: string,
  id: string,
): Promise<ResultadoPostagem> {
  const relogio = d.agora ?? (() => new Date());
  const esperar = d.esperar ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  const p = await reservarPostagem(d.prisma, contaId, id, d.chavePlataforma, relogio());
  if (!p) return 'nada';
  const falhar = async (erro: string): Promise<ResultadoPostagem> => {
    const avisos = await registrarFalhaDaPostagem(d.prisma, contaId, id, erro, relogio());
    if (avisos.length) await d.avisar(avisos);
    return 'falhou';
  };
  if ('impedida' in p) return falhar(p.impedida);

  let pedidoDePublicar = false;
  const publicada = async (publicacaoId: string | null, token: string) => {
    const link = publicacaoId ? await d.provedor.linkDaPostagem(publicacaoId, token) : null;
    await registrarPublicada(d.prisma, contaId, id, { publicacaoId, link }, relogio());
    return 'publicada' as const;
  };
  /** Mais uma tentativa em 2 minutos; na última, falha com o motivo. */
  const tentarDeNovo = async (erro: string): Promise<ResultadoPostagem> => {
    if (p.tentativas + 1 >= TENTATIVAS_POSTAGEM) return falhar(erro);
    await adiarPostagem(d.prisma, contaId, id, {
      status: pedidoDePublicar ? 'publicando' : 'agendada',
      proximaEm: minutos(relogio(), 2),
      erro: 'O Instagram não respondeu. Vamos tentar de novo em instantes.',
      contarTentativa: true,
    });
    return 'esperando';
  };
  const esperarLimite = async (): Promise<ResultadoPostagem> => {
    if (desistiuDaPostagem(p.agendadaPara, relogio())) return falhar(TEXTO_DESISTIU_DA_POSTAGEM);
    await adiarPostagem(d.prisma, contaId, id, {
      status: 'agendada',
      proximaEm: minutos(relogio(), ESPERA_LIMITE_POSTAGEM_MIN),
      erro: 'O Instagram pediu para esperar (limite de postagens). Sai assim que ele liberar.',
    });
    return 'esperando';
  };

  if (!p.midiaId && desistiuDaPostagem(p.agendadaPara, relogio()))
    return falhar(TEXTO_DESISTIU_DA_POSTAGEM);

  let token = '';
  let midiaId = p.midiaId;
  try {
    token = decifrar(p.tokenCifrado, chaveDaConta(d.chavePlataforma, contaId, 'instagram'));
    let midiaEm = p.midiaEm ?? relogio();
    let situacao = midiaId ? await d.provedor.situacaoDaMidia(midiaId, token) : null;
    if (situacao === 'publicada') return await publicada(null, token);
    if (situacao === 'erro' || situacao === 'vencida') {
      await guardarMidiaDaPostagem(d.prisma, contaId, id, null);
      midiaId = null;
    }
    if (!midiaId) {
      const cota = await d.provedor.cotaDePostagens(p.contaIg, token);
      if (cota && cota.usadas >= cota.total) return await esperarLimite();
      midiaId = await prepararMidia(d, p, token);
      midiaEm = relogio();
      await guardarMidiaDaPostagem(d.prisma, contaId, id, midiaId, midiaEm);
      situacao = await d.provedor.situacaoDaMidia(midiaId, token);
    }
    for (let i = 0; situacao === 'processando' && i < CONFERENCIAS; i++) {
      await esperar(ENTRE_CONFERENCIAS_MS);
      situacao = await d.provedor.situacaoDaMidia(midiaId, token);
    }
    if (situacao === 'processando') {
      // As fotos ainda estão sendo preparadas: a próxima passada continua daqui.
      if (relogio() > minutos(midiaEm, MAXIMO_PREPARO_POSTAGEM_MIN)) {
        await guardarMidiaDaPostagem(d.prisma, contaId, id, null);
        return await tentarDeNovo('O Instagram não conseguiu preparar as fotos. Tente de novo.');
      }
      await adiarPostagem(d.prisma, contaId, id, {
        status: 'publicando',
        proximaEm: minutos(relogio(), 1),
      });
      return 'esperando';
    }
    if (situacao !== 'pronta') {
      await guardarMidiaDaPostagem(d.prisma, contaId, id, null);
      return await tentarDeNovo(
        'O Instagram não aceitou as fotos. Troque as fotos e tente de novo.',
      );
    }
    pedidoDePublicar = true;
    return await publicada(await d.provedor.publicarMidia(p.contaIg, midiaId, token), token);
  } catch (e) {
    if (!(e instanceof ErroInstagram)) {
      // Problema nosso (banco, chave): a reserva vence e outra passada tenta; um dia depois, para.
      if (desistiuDaPostagem(p.agendadaPara, relogio())) return falhar(TEXTO_DESISTIU_DA_POSTAGEM);
      throw e;
    }
    d.log(`postagem ${id}: ${e.message}`);
    if (e.limite) return esperarLimite();
    if (e.tokenRecusado)
      return falhar('A Meta recusou o acesso. Conecte o Instagram de novo em Conta e bot.');
    if (pedidoDePublicar && p.tentativas + 1 >= TENTATIVAS_POSTAGEM) {
      // Última tentativa com a resposta perdida: confere se não saiu antes de dizer que falhou.
      const situacao = midiaId
        ? await d.provedor.situacaoDaMidia(midiaId, token).catch(() => null)
        : null;
      if (situacao === 'publicada') return publicada(null, token);
      return falhar(
        'O Instagram não confirmou a publicação. Confira no seu perfil antes de tentar de novo.',
      );
    }
    return tentarDeNovo('O Instagram não aceitou a postagem. Confira as fotos e a legenda.');
  }
}

async function prepararMidia(
  d: DependenciasPostagens,
  p: PostagemReservada,
  token: string,
): Promise<string> {
  const base = d.appUrl.replace(/\/+$/, '');
  return d.provedor.prepararPostagem({
    contaIg: p.contaIg,
    token,
    legenda: p.legenda,
    fotos: p.fotos.map((f) => `${base}${f}`),
  });
}

/** A passada de minuto em minuto: tudo o que chegou na hora, uma postagem de cada vez. */
export async function publicarAgendadas(d: DependenciasPostagens): Promise<string> {
  const contas = { publicada: 0, esperando: 0, falhou: 0, nada: 0 };
  for (const p of await postagensNaHora(d.prisma, (d.agora ?? (() => new Date()))())) {
    try {
      contas[await publicarPostagem(d, p.contaId, p.id)]++;
    } catch (e) {
      // Uma postagem com problema não segura as das outras contas (a reserva vence em 15 min).
      d.log(`postagem ${p.id}: ${(e as Error).message}`);
    }
  }
  return `instagram_postagens: ${contas.publicada} publicada(s), ${contas.esperando} esperando, ${contas.falhou} com falha`;
}
