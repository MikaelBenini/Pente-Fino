'use client';

// Etiquetas do WhatsApp Business (ADR 0032): o dono escolhe quais o sistema repete nos clientes.
import type { EtiquetaWhatsapp, UnidadeDoBot } from '@pente-fino/shared';
import { Marcador } from '@pente-fino/ui';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chaveBot,
  chaveEtiquetas,
  chaveEtiquetasWhatsapp,
  chavesOperacao,
  useAcao,
  useEtiquetasWhatsapp,
} from '@/lib/consultas';
import { Aviso } from '../aviso';

const contatos = (n: number) => `${n} ${n === 1 ? 'contato' : 'contatos'}`;

function situacao(e: EtiquetaWhatsapp): string {
  if (!e.encontrada) return 'Não existe mais no WhatsApp. Quem já tem continua com a etiqueta.';
  const partes = [contatos(e.contatos)];
  if (e.etiqueta && e.etiqueta.nome.toLowerCase() !== e.nome.toLowerCase())
    partes.push(`no sistema, "${e.etiqueta.nome}"`);
  if (e.semNumero)
    partes.push(
      `${e.semNumero} com o número escondido, ${e.semNumero === 1 ? 'entra' : 'entram'} na próxima mensagem`,
    );
  return partes.join('; ');
}

export function EtiquetasDoWhatsapp({ u, podeEditar }: { u: UnidadeDoBot; podeEditar: boolean }) {
  const lista = useEtiquetasWhatsapp(u.id);
  const [erro, setErro] = useState('');
  const [ligou, setLigou] = useState(false);
  const ligar = useAcao(
    (d: { id: string; ligada: boolean }) =>
      api(`bot/etiquetas-whatsapp/${u.id}/${d.id}`, {
        metodo: 'PUT',
        corpo: { ligada: d.ligada },
      }),
    [chaveEtiquetasWhatsapp(u.id), chaveEtiquetas, chaveBot, chavesOperacao.clientes],
  );
  const mudar = async (e: EtiquetaWhatsapp, ligada: boolean) => {
    setErro('');
    setLigou(false);
    try {
      await ligar.mutateAsync({ id: e.id, ligada });
      setLigou(ligada);
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível concluir. Tente de novo.');
    }
  };
  return (
    <fieldset className="flex flex-col gap-3 border-t border-borda pt-4">
      <legend className="sr-only">Etiquetas do WhatsApp Business</legend>
      <p aria-hidden className="font-semibold text-tinta">
        Etiquetas do WhatsApp Business
      </p>
      <p className="max-w-prose text-sm text-tinta-suave">
        Marque as que o sistema deve usar. Quem tem a etiqueta no WhatsApp ganha a mesma aqui, e
        quem ainda não está em Clientes é cadastrado com o nome e o número. Tirou no WhatsApp, sai
        daqui também. O que você muda aqui não altera o WhatsApp.
      </p>
      {lista.isError ? (
        <Aviso tom="erro">Não foi possível carregar as etiquetas. Recarregue a página.</Aviso>
      ) : !lista.data ? (
        <p className="text-sm text-tinta-suave">Carregando…</p>
      ) : lista.data.etiquetas.length === 0 ? (
        <p className="max-w-prose text-sm text-tinta">
          Nenhuma etiqueta encontrada neste número. Elas só existem no aplicativo WhatsApp Business.
          Se você criou uma agora, ela aparece aqui em até um minuto.
        </p>
      ) : (
        <ul className="flex flex-col">
          {lista.data.etiquetas.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3">
              <Marcador
                id={`etiqueta-whatsapp-${e.id}`}
                rotulo={e.nome}
                aria-describedby={`etiqueta-whatsapp-${e.id}-situacao`}
                checked={!!e.etiqueta}
                disabled={!podeEditar || ligar.isPending}
                onChange={(ev) => void mudar(e, ev.target.checked)}
              />
              <span id={`etiqueta-whatsapp-${e.id}-situacao`} className="text-sm text-tinta-suave">
                {situacao(e)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {ligou && (
        <Aviso tom="sucesso">Ligada. Os contatos entram em Clientes em até um minuto.</Aviso>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </fieldset>
  );
}
