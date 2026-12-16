'use client';

// Aba Instagram (ADR 0026): tudo do Instagram num lugar só. O Direct (o mesmo painel da tela
// Conversas, só com o Instagram), a conta e o bot de cada unidade (só o dono) e as regras da Meta.
// As postagens (I4) ficam na própria aba, para dono e gestor.
import { INSTAGRAM_LIBERADO } from '@pente-fino/shared';
import { Abas, EstadoVazio } from '@pente-fino/ui';
import { AtSign } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useSituacaoConta } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { CabecalhoPagina } from '../pagina';
import { PainelConversas } from './conversas';
import { InstagramConexao } from './instagram-conexao';
import { PostagensInstagram } from './instagram-postagens';

export function TelaInstagram() {
  const { papeis } = useApp();
  const ehDono = papeis.includes('dono');
  const gestao = ehDono || papeis.includes('gestor');
  const situacao = useSituacaoConta().data;
  const conectado = situacao?.instagram === true;
  const pedida = useSearchParams().get('aba');
  const [escolhida, setAba] = useState(
    pedida === 'postagens' && gestao ? 'postagens' : pedida === 'conta' && ehDono ? 'conta' : null,
  );
  // Sem conta conectada, o dono começa por conectar; com ela, pelo Direct. Só decide depois de a
  // situação chegar: decidir ao montar abria "Conta e bot" para quem recarregava a página.
  const aba = escolhida ?? (situacao && !conectado && ehDono ? 'conta' : 'direct');
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina titulo="Instagram" pergunta="Quem escreveu no Direct e espera resposta?" />
      {/* Pedido do dono em 16/12/2026: clientes tentavam conectar antes da liberação da Meta. */}
      {!INSTAGRAM_LIBERADO && !conectado && (
        <Aviso tom="aviso">
          <strong>O Instagram ainda não está liberado.</strong> A Meta está analisando o Pente Fino
          e, até aprovar, não dá para conectar a conta nem usar o Direct e as postagens por aqui.
          Avisamos assim que liberar. O WhatsApp funciona normalmente.
        </Aviso>
      )}
      <Abas
        rotulo="Instagram"
        atual={aba}
        onTrocar={setAba}
        abas={[
          {
            id: 'direct',
            rotulo: 'Direct',
            conteudo: !situacao ? null : conectado ? (
              <PainelConversas canal="instagram" />
            ) : (
              <EstadoVazio
                icone={AtSign}
                titulo="Nenhuma conta do Instagram conectada"
                texto={
                  ehDono
                    ? 'Conecte o Instagram da unidade na aba Conta e bot: as mensagens do Direct aparecem aqui.'
                    : 'Peça ao dono para conectar o Instagram da unidade: as mensagens do Direct aparecem aqui.'
                }
              />
            ),
          },
          ...(gestao
            ? [{ id: 'postagens', rotulo: 'Postagens', conteudo: <PostagensInstagram /> }]
            : []),
          ...(ehDono
            ? [{ id: 'conta', rotulo: 'Conta e bot', conteudo: <InstagramConexao /> }]
            : []),
          {
            id: 'regras',
            rotulo: 'Como funciona',
            conteudo: <ComoFunciona gestao={gestao} />,
          },
        ]}
      />
    </div>
  );
}

/** As regras da Meta em palavras de quem atende (o sistema já segue todas sozinho). */
function ComoFunciona({ gestao }: { gestao: boolean }) {
  return (
    <section aria-labelledby="titulo-regras-instagram" className="flex max-w-2xl flex-col gap-4">
      <h2 id="titulo-regras-instagram" className="text-xl font-semibold">
        Regras do Instagram
      </h2>
      <p className="text-tinta-suave">
        A Meta só deixa empresas responderem quem escreveu primeiro. O Pente Fino segue essas regras
        sozinho, para a conta da sua empresa não ser bloqueada.
      </p>
      <ul className="flex list-disc flex-col gap-2 pl-5">
        <li>
          <strong>Ninguém escreve primeiro.</strong> Não dá para mandar mensagem para quem nunca
          chamou no Direct, nem promoção.
        </li>
        <li>
          <strong>Até 24 horas para responder.</strong> Depois de 24 horas da última mensagem do
          cliente, a caixa de resposta trava até ele escrever de novo.
        </li>
        <li>
          <strong>O bot só responde quem acabou de escrever.</strong> Ele usa o menu do WhatsApp ou
          um fluxo só do Instagram, como você escolher, e manda o link de agendamento para marcar
          horário.
        </li>
        <li>
          <strong>Resposta pelo celular aparece aqui.</strong> O que você responde pelo aplicativo
          do Instagram entra na conversa como &quot;pelo celular&quot;.
        </li>
        <li>
          <strong>Juntar com o cliente.</strong> O contato do Direct não tem telefone: use
          &quot;Vincular a um cliente&quot; na conversa para ver o histórico na ficha dele.
        </li>
      </ul>
      {gestao && (
        <>
          <h3 className="text-lg font-semibold">Regras para postagens</h3>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li>
              <strong>Só fotos, de 1 a 10.</strong> Vídeo, Reels e Stories continuam no aplicativo
              do Instagram.
            </li>
            <li>
              <strong>A foto fica entre 4:5 e 1,91:1.</strong> A que passa disso é cortada no meio.
              No carrossel, todas saem na proporção da primeira.
            </li>
            <li>
              <strong>Legenda até 2.200 letras.</strong> Com até 30 hashtags e 20 menções.
            </li>
            <li>
              <strong>Limite por dia.</strong> O Instagram limita as postagens em 24 horas. Se
              encher, a postagem espera e sai assim que ele liberar.
            </li>
            <li>
              <strong>Publicou, está no Instagram.</strong> Para editar ou apagar o que já saiu, use
              o aplicativo do Instagram.
            </li>
          </ul>
        </>
      )}
      {gestao && (
        <p className="text-sm text-tinta-suave">
          O menu que o bot usa fica na tela{' '}
          <Link href="/bot" className="font-semibold underline underline-offset-4">
            Bot
          </Link>
          .
        </p>
      )}
    </section>
  );
}
