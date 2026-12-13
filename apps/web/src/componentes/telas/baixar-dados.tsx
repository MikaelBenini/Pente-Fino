'use client';

import { Botao } from '@pente-fino/ui';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Aviso } from '../aviso';

/** Cópia completa da conta (Etapa 23). Serve também para quem cancelou, dentro dos 90 dias. */
export function BaixarDados() {
  const [estado, setEstado] = useState<'parado' | 'preparando' | 'pronto'>('parado');
  const [erro, setErro] = useState<string | null>(null);

  // Com fetch, e não com um link: uma conta grande demora, e um erro não pode trocar a tela.
  async function baixar() {
    setEstado('preparando');
    setErro(null);
    try {
      const r = await fetch('/api/exportacao/conta', { credentials: 'same-origin' });
      if (!r.ok) {
        const corpo = (await r.json().catch(() => null)) as { erro?: { mensagem?: string } } | null;
        throw new Error(corpo?.erro?.mensagem ?? 'Não deu para preparar o arquivo. Tente de novo.');
      }
      const nome =
        /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ??
        'pente-fino-dados.zip';
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = nome;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setEstado('pronto');
    } catch (e) {
      setErro(
        e instanceof TypeError
          ? 'Sem conexão. Confira a internet e tente de novo.'
          : (e as Error).message,
      );
      setEstado('parado');
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <p className="text-tinta-suave">
        Um arquivo ZIP com uma planilha por assunto: clientes, serviços, preços, equipe, agenda,
        comandas, pagamentos, despesas, clube, pacotes e avaliações. Abre no Excel e no Google
        Planilhas.
      </p>
      <p className="text-tinta-suave">
        Conversas, fichas clínicas e fotos não vão no arquivo. Ele tem dados pessoais dos seus
        clientes: guarde em lugar seguro.
      </p>
      <Botao
        className="self-start"
        onClick={() => void baixar()}
        disabled={estado === 'preparando'}
        aria-busy={estado === 'preparando'}
      >
        <Download aria-hidden className="size-5" />
        {estado === 'preparando' ? 'Preparando o arquivo…' : 'Baixar o arquivo'}
      </Botao>
      <p role="status" className="text-tinta-suave empty:hidden">
        {estado === 'pronto' ? 'Arquivo baixado. Confira na pasta de downloads.' : ''}
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}
