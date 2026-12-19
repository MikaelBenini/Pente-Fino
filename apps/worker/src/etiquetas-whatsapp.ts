// Etiquetas do WhatsApp Business (ADR 0032): a Evolution já guarda as etiquetas do número e quem tem
// cada uma. De minuto em minuto, o worker lê de lá (nunca grava) e repete nos clientes as que o dono
// ligou.
import { contasParaAvisos, naConta, NOME_PADRAO_CLIENTE, type PrismaClient } from '@pente-fino/db';
import {
  contatosDaEtiqueta,
  ehLid,
  mudancasDaEtiqueta,
  ORIGEM_ETIQUETA_WHATSAPP,
  usuarioDoJid,
  type ConversaEtiquetada,
} from '@pente-fino/shared';
import type { Redis } from 'ioredis';
import { createHash } from 'node:crypto';

/** Contatos por transação: uma etiqueta com milhares não segura o banco. */
const LOTE = 100;

export interface LeituraDoNumero {
  etiquetas: { labelId: string; nome: string }[];
  conversas: ConversaEtiquetada[];
  /** Número escondido (@lid) → telefone. */
  telefonePorLid: ReadonlyMap<string, string>;
  /** Endereço no WhatsApp → nome do contato. */
  nomes: ReadonlyMap<string, string>;
}

/** O que a Evolution sabe da instância; nulo = a instância não existe lá. */
export type LerNumero = (instancia: string) => Promise<LeituraDoNumero | null>;

/** Lê do banco da Evolution e, para os números escondidos, do Redis dela. */
export function leitorDaEvolution(evolution: PrismaClient, redis: Redis | null): LerNumero {
  return async (instancia) => {
    const [i] = await evolution.$queryRaw<{ id: string }[]>`
      SELECT id FROM evolution_api."Instance" WHERE name = ${instancia}`;
    if (!i) return null;
    const etiquetas = await evolution.$queryRaw<{ labelId: string; nome: string }[]>`
      SELECT "labelId", name AS nome FROM evolution_api."Label" WHERE "instanceId" = ${i.id}`;
    const chats = await evolution.$queryRaw<{ jid: string; labels: unknown }[]>`
      SELECT "remoteJid" AS jid, labels FROM evolution_api."Chat"
      WHERE "instanceId" = ${i.id} AND jsonb_typeof(labels) = 'array'`;
    const conversas = chats.map((c) => ({
      jid: c.jid,
      etiquetas: (c.labels as unknown[]).map(String),
    }));

    const telefonePorLid = new Map<string, string>();
    const lids = [
      ...new Set(
        conversas
          .map((c) => c.jid)
          .filter(ehLid)
          .map(usuarioDoJid),
      ),
    ];
    if (redis)
      for (let n = 0; n < lids.length; n += 500) {
        const parte = lids.slice(n, n + 500);
        const r = await redis.hmget(
          `evolution:baileys:${i.id}`,
          ...parte.map((l) => `lid-mapping-${l}_reverse`),
        );
        parte.forEach((l, k) => {
          const telefone = /^"?(\d{8,15})/.exec(r[k] ?? '')?.[1];
          if (telefone) telefonePorLid.set(l, telefone);
        });
      }
    // O que o Redis não soube, as mensagens da conversa podem dizer.
    const faltam = lids.filter((l) => !telefonePorLid.has(l)).map((l) => `${l}@lid`);
    if (faltam.length) {
      const achados = await evolution.$queryRaw<{ lid: string; pn: string }[]>`
        SELECT DISTINCT key->>'remoteJid' AS lid, key->>'remoteJidAlt' AS pn
        FROM evolution_api."Message"
        WHERE "instanceId" = ${i.id} AND key->>'remoteJid' = ANY(${faltam}::text[])
          AND key->>'remoteJidAlt' LIKE '%@s.whatsapp.net'`;
      for (const a of achados) telefonePorLid.set(usuarioDoJid(a.lid), usuarioDoJid(a.pn));
    }

    const jids = conversas.filter((c) => c.etiquetas.length).map((c) => c.jid);
    const contatos = await evolution.$queryRaw<{ jid: string; nome: string | null }[]>`
      SELECT "remoteJid" AS jid, "pushName" AS nome FROM evolution_api."Contact"
      WHERE "instanceId" = ${i.id} AND "remoteJid" = ANY(${jids}::text[])`;
    const nomes = new Map<string, string>();
    for (const c of contatos) {
      const nome = c.nome?.trim().slice(0, 80);
      // Sem nome, a Evolution repete o número.
      if (nome && /\p{L}/u.test(nome)) nomes.set(c.jid, nome);
    }
    return { etiquetas, conversas, telefonePorLid, nomes };
  };
}

/** Uma passada por todas as contas. Um número com problema não para os outros. */
export async function lerEtiquetasDoWhatsapp(
  prisma: PrismaClient,
  ler: LerNumero,
  log: (texto: string) => void,
): Promise<string> {
  let numeros = 0;
  let falhas = 0;
  for (const contaId of await contasParaAvisos(prisma)) {
    const conexoes = await naConta(prisma, contaId, (tx) =>
      tx.botConexao.findMany({
        // As etiquetas do WhatsApp Business não passam pela API oficial (ADR 0038). São guardadas
        // por unidade: só as do número principal (ADR 0042).
        where: {
          status: 'conectado',
          numero: { not: null },
          provedor: { not: 'oficial' },
          unidadePrincipalId: { not: null },
        },
        select: { unidadeId: true, instancia: true, numero: true },
      }),
    );
    for (const c of conexoes)
      try {
        const leitura = await ler(c.instancia);
        if (!leitura) continue;
        await aplicarEtiquetas(prisma, contaId, { ...c, numero: c.numero! }, leitura);
        numeros++;
      } catch (e) {
        falhas++;
        log(`Unidade ${c.unidadeId}: ${(e as Error).message}`);
      }
  }
  return `${numeros} números lidos${falhas ? `, ${falhas} com falha` : ''}`;
}

export async function aplicarEtiquetas(
  prisma: PrismaClient,
  contaId: string,
  { unidadeId, numero }: { unidadeId: string; numero: string },
  leitura: LeituraDoNumero,
): Promise<void> {
  // Só a marca do telefone fica guardada: quem foi apagado do sistema não deixa o número aqui.
  const marca = (telefone: string) =>
    createHash('sha256').update(`${contaId}:${telefone}`).digest('base64url').slice(0, 22);
  const contatos = new Map(
    leitura.etiquetas.map((e) => [
      e.labelId,
      contatosDaEtiqueta(e.labelId, leitura.conversas, leitura.telefonePorLid),
    ]),
  );

  const ligadas = await naConta(prisma, contaId, async (tx) => {
    // Outro número na unidade: as etiquetas são outras, mesmo com o mesmo código.
    await tx.etiquetaWhatsapp.deleteMany({ where: { unidadeId, numero: { not: numero } } });
    const sumiu = { unidadeId, labelId: { notIn: leitura.etiquetas.map((e) => e.labelId) } };
    await tx.etiquetaWhatsapp.deleteMany({ where: { ...sumiu, etiquetaId: null } });
    await tx.etiquetaWhatsapp.updateMany({
      where: { ...sumiu, encontrada: true },
      data: { encontrada: false, contatos: 0, semNumero: 0 },
    });
    const atuais = new Map(
      (await tx.etiquetaWhatsapp.findMany({ where: { unidadeId } })).map((e) => [e.labelId, e]),
    );
    for (const { labelId, nome } of leitura.etiquetas) {
      const c = contatos.get(labelId)!;
      const data = {
        nome,
        contatos: c.com.size + c.semNumero,
        semNumero: c.semNumero,
        encontrada: true,
      };
      const a = atuais.get(labelId);
      if (!a) await tx.etiquetaWhatsapp.create({ data: { ...data, unidadeId, numero, labelId } });
      else if (
        a.nome !== nome ||
        a.contatos !== data.contatos ||
        a.semNumero !== data.semNumero ||
        !a.encontrada
      )
        await tx.etiquetaWhatsapp.update({ where: { id: a.id }, data });
    }
    return [...atuais.values()].filter((a) => a.etiquetaId && contatos.has(a.labelId));
  });

  for (const l of ligadas) {
    const atual = contatos.get(l.labelId)!;
    const { por, tirar } = mudancasDaEtiqueta(atual, new Set(l.vistos), marca);
    const passos = [
      ...por.map((telefone) => ({ telefone, por: true })),
      ...tirar.map((telefone) => ({ telefone, por: false })),
    ];
    for (let n = 0; n < passos.length; n += LOTE) {
      const parte = passos.slice(n, n + LOTE);
      const novos = parte.filter((p) => p.por).map((p) => p.telefone);
      const saem = parte.filter((p) => !p.por).map((p) => p.telefone);
      const segue = await naConta(prisma, contaId, async (tx) => {
        // O dono pode ter desligado no meio da leitura. A trava segura o "desligar" até o fim do lote.
        const [v] = await tx.$queryRaw<{ etiquetaId: string | null; vistos: string[] }[]>`
          SELECT etiqueta_id AS "etiquetaId", vistos FROM etiqueta_whatsapp
          WHERE id = ${l.id}::uuid FOR UPDATE`;
        if (!v || v.etiquetaId !== l.etiquetaId) return false;
        const etiquetaId = v.etiquetaId!;
        if (novos.length) {
          const doTelefone = { telefone: { in: novos } };
          const ja = new Set(
            (await tx.cliente.findMany({ where: doTelefone, select: { telefone: true } })).map(
              (c) => c.telefone,
            ),
          );
          await tx.cliente.createMany({
            data: novos
              .filter((t) => !ja.has(t))
              .map((telefone) => ({
                nome:
                  atual.com
                    .get(telefone)!
                    .map((j) => leitura.nomes.get(j))
                    .find(Boolean) ?? NOME_PADRAO_CLIENTE,
                telefone,
                unidadeOrigemId: unidadeId,
                origemLead: ORIGEM_ETIQUETA_WHATSAPP,
              })),
            skipDuplicates: true,
          });
          const clientes = await tx.cliente.findMany({
            where: doTelefone,
            select: { id: true },
          });
          // Quem já tinha a etiqueta, posta pela equipe, continua com ela mesmo se sair de lá.
          await tx.clienteEtiqueta.createMany({
            data: clientes.map((c) => ({ clienteId: c.id, etiquetaId, doWhatsappId: l.id })),
            skipDuplicates: true,
          });
        }
        if (saem.length) {
          const marcas = saem.map(marca);
          // Outra unidade com a mesma etiqueta ainda a vê no WhatsApp dela: fica.
          const outras = await tx.etiquetaWhatsapp.findMany({
            where: { etiquetaId, id: { not: l.id }, vistos: { hasSome: marcas } },
            select: { vistos: true },
          });
          const ficam = new Set(outras.flatMap((o) => o.vistos));
          await tx.clienteEtiqueta.deleteMany({
            where: {
              etiquetaId,
              doWhatsappId: { not: null },
              cliente: { telefone: { in: saem.filter((t) => !ficam.has(marca(t))) } },
            },
          });
        }
        const vistos = new Set(v.vistos);
        for (const t of novos) vistos.add(marca(t));
        for (const t of saem) vistos.delete(marca(t));
        await tx.etiquetaWhatsapp.update({ where: { id: l.id }, data: { vistos: [...vistos] } });
        return true;
      });
      if (!segue) break;
    }
  }
}
