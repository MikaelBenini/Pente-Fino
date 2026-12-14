'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { trocarSenhaSchema, type TrocarSenhaEntrada } from '@pente-fino/shared';
import { Botao, Campo, cn, SecoesAgrupadas, type GrupoDeSecoes } from '@pente-fino/ui';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AgendaGoogle, useTemAgendaGoogle } from '@/componentes/agenda-google';
import { AssistenteEquipe, useTemAssistente } from '@/componentes/assistente-equipe';
import { MeusPrecos } from '@/componentes/meus-precos';
import { MinhasPasskeys } from '@/componentes/minhas-passkeys';
import { InstalarApp } from '@/componentes/instalar-app';
import { NotificacoesAparelho } from '@/componentes/notificacoes-aparelho';
import { PreferenciasDeAvisos } from '@/componentes/preferencias-avisos';
import { Aviso } from '@/componentes/aviso';
import { useApp } from '@/componentes/contexto-app';
import { api } from '@/lib/api';
import { aplicarErroDaApi } from '@/lib/formularios';
import { useHidratado } from '@/lib/hidratado';
import { useNomePapel } from '@/lib/vocabulario';
import { useTema } from '@/lib/tema';

// O estado vai nulo: com o do Next de volta, ele acha que já tratou a mudança e a tela não troca.
const trocarSecao = (aba: string) => window.history.replaceState(null, '', `/perfil?aba=${aba}`);

/** Links antigos, guardados em notificações e na conversa do assistente. */
const ABA_DO_TITULO: Record<string, string> = {
  '#titulo-google': 'integracoes',
  '#titulo-assistente': 'integracoes',
  '#titulo-notificacoes': 'notificacoes',
  '#titulo-senha': 'seguranca',
};

/**
 * Perfil separado por assunto (revisão do dono em 14/12/2026), no mesmo padrão de Configurações. A
 * seção fica no endereço (`?aba=`): recarregar e os links dos avisos abrem no lugar certo.
 */
export default function Perfil() {
  const { usuario } = useApp();
  const aba = useSearchParams().get('aba') ?? 'conta';
  const semGoogle = !useTemAgendaGoogle();
  const semAssistente = !useTemAssistente();
  useEffect(() => {
    const antiga = ABA_DO_TITULO[window.location.hash];
    if (antiga) trocarSecao(antiga);
  }, []);
  const grupos: GrupoDeSecoes[] = [
    {
      titulo: 'Meu perfil',
      secoes: [
        {
          id: 'conta',
          rotulo: 'Minha conta',
          descricao: 'O que você acessa, o tema da tela e, para quem atende, os seus preços.',
          conteudo: <MinhaConta />,
        },
        {
          id: 'notificacoes',
          rotulo: 'Notificações',
          descricao: 'Receber avisos neste aparelho e escolher quais.',
          conteudo: (
            <div className="flex flex-col gap-10">
              <NotificacoesAparelho />
              <InstalarApp />
              <PreferenciasDeAvisos />
            </div>
          ),
        },
        // Quem não atende não tem nenhuma das duas: a seção nem aparece.
        ...(semGoogle && semAssistente
          ? []
          : [
              {
                id: 'integracoes',
                rotulo: 'Integrações',
                descricao: 'A sua agenda no Google e no WhatsApp.',
                conteudo: (
                  <div className="flex flex-col gap-10">
                    <AgendaGoogle />
                    <AssistenteEquipe />
                  </div>
                ),
              },
            ]),
        {
          id: 'seguranca',
          rotulo: 'Segurança',
          descricao: 'Entrar sem senha e trocar a senha.',
          conteudo: (
            <div className="flex flex-col gap-10">
              <MinhasPasskeys />
              <TrocarSenha />
            </div>
          ),
        },
      ],
    },
  ];
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold">{usuario.nome}</h1>
        <p className="text-tinta-suave">{usuario.email}</p>
      </header>
      <SecoesAgrupadas rotulo="Meu perfil" atual={aba} onTrocar={trocarSecao} grupos={grupos} />
    </div>
  );
}

function MinhaConta() {
  const nomePapel = useNomePapel();
  const { usuario, unidades } = useApp();
  const [tema, definirTema] = useTema();
  const nomeUnidade = (id: string | null) =>
    id === null ? 'todas as unidades' : (unidades.find((u) => u.id === id)?.nome ?? 'unidade');
  return (
    <div className="flex max-w-2xl flex-col gap-10">
      <section className="flex flex-col gap-3" aria-labelledby="titulo-acessos">
        <h3 id="titulo-acessos" className="text-lg font-semibold">
          Acessos
        </h3>
        <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie">
          {usuario.papeis.map((p) => (
            <li
              key={`${p.papel}-${p.unidadeId}`}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <span className="font-semibold">{nomePapel(p.papel)}</span>
              <span className="text-tinta-suave">{nomeUnidade(p.unidadeId)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="titulo-tema">
        <h3 id="titulo-tema" className="text-lg font-semibold">
          Tema da tela
        </h3>
        <div
          role="radiogroup"
          aria-labelledby="titulo-tema"
          className="inline-flex self-start rounded-md border border-borda bg-superficie p-1"
        >
          {(['escuro', 'claro'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tema === t}
              onClick={() => definirTema(t)}
              className={cn(
                'min-h-11 rounded-sm px-5 font-semibold capitalize focus-visible:outline-2 focus-visible:outline-foco',
                tema === t ? 'bg-modulo text-sobre-modulo' : 'text-tinta-suave hover:text-tinta',
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="text-sm text-tinta-suave">
          O claro ajuda no balcão com muita luz. Vale só para este aparelho.
        </p>
      </section>

      <MeusPrecos />
    </div>
  );
}

function TrocarSenha() {
  const [ok, setOk] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const hidratado = useHidratado();
  const { register, handleSubmit, setError, reset, formState } = useForm<TrocarSenhaEntrada>({
    resolver: zodResolver(trocarSenhaSchema),
  });

  const enviar = handleSubmit(async (dados) => {
    setErroGeral(null);
    setOk(false);
    try {
      await api('auth/trocar-senha', { corpo: dados });
      reset();
      setOk(true);
    } catch (e) {
      setErroGeral(aplicarErroDaApi(e, setError));
    }
  });

  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-senha">
      <h3 id="titulo-senha" className="text-lg font-semibold">
        Trocar senha
      </h3>
      <form onSubmit={enviar} method="post" noValidate className="flex max-w-sm flex-col gap-4">
        {ok && (
          <Aviso tom="sucesso">
            Senha alterada. As sessões em outros aparelhos foram encerradas.
          </Aviso>
        )}
        {erroGeral && <Aviso tom="erro">{erroGeral}</Aviso>}
        <Campo
          id="senhaAtual"
          rotulo="Senha atual"
          type="password"
          autoComplete="current-password"
          erro={formState.errors.senhaAtual?.message}
          {...register('senhaAtual')}
        />
        <Campo
          id="novaSenha"
          rotulo="Senha nova"
          type="password"
          autoComplete="new-password"
          dica="Pelo menos 8 caracteres."
          erro={formState.errors.novaSenha?.message}
          {...register('novaSenha')}
        />
        <Botao
          type="submit"
          disabled={!hidratado}
          carregando={formState.isSubmitting}
          className="self-start"
        >
          Trocar senha
        </Botao>
      </form>
    </section>
  );
}
