import type { Metadata } from 'next';
import { TrilhaGoogle } from '@/componentes/site/trilha-google';
import { DocumentoLegal, type SecaoLegal } from '@/componentes/site/documento-legal';
import { EMAIL_PRIVACIDADE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Política de privacidade',
  description:
    'Como o Pente Fino trata dados pessoais segundo a LGPD: papéis, finalidades, segurança, prazos e direitos.',
  alternates: { canonical: '/privacidade' },
};

const SECOES: readonly SecaoLegal[] = [
  {
    id: 'papeis',
    titulo: 'Quem é responsável pelos dados',
    conteudo: (
      <>
        <p>
          <strong>Dados dos clientes da barbearia</strong> (nome, telefone, histórico de
          atendimentos): a barbearia é a <strong>controladora</strong> e o Pente Fino é o{' '}
          <strong>operador</strong>, tratando esses dados só para prestar o serviço e conforme as
          instruções da barbearia.
        </p>
        <p>
          <strong>Dados de quem usa o sistema</strong> (dono, gestor, recepção, barbeiros) e de
          cadastro da conta: o Pente Fino é o controlador.
        </p>
      </>
    ),
  },
  {
    id: 'dados',
    titulo: 'Quais dados tratamos',
    conteudo: (
      <ul>
        <li>
          Conta: nome da barbearia, nome, e-mail, senha (guardada só como hash) e, se informado, o
          WhatsApp do dono, usado só para ajudar na configuração e no suporte.
        </li>
        <li>Operação: agenda, comandas, pagamentos, comissões, despesas e metas.</li>
        <li>Clientes da barbearia: nome, telefone e, se informados, e-mail e aniversário.</li>
        <li>Segurança: registro de acessos, endereço IP e ações sensíveis (auditoria).</li>
      </ul>
    ),
  },
  {
    id: 'finalidades',
    titulo: 'Para que usamos e com qual base legal',
    conteudo: (
      <ul>
        <li>Prestar o serviço contratado (execução de contrato).</li>
        <li>Segurança, prevenção a fraude e auditoria (legítimo interesse).</li>
        <li>Obrigações fiscais e de cobrança (obrigação legal).</li>
        <li>
          Avisos sobre a conta e o serviço. Não vendemos dados nem usamos dados dos clientes da
          barbearia para publicidade.
        </li>
      </ul>
    ),
  },
  {
    id: 'compartilhamento',
    titulo: 'Com quem compartilhamos',
    conteudo: (
      <p>
        Só com fornecedores necessários ao serviço: hospedagem do servidor (Hostinger), cópia de
        segurança criptografada (Backblaze, nos Estados Unidos; o arquivo sai do servidor já cifrado
        e o fornecedor não consegue ler), envio de e-mail (Brevo) e cobrança (Asaas); e, só para o
        negócio que liga o assistente com IA, a Anthropic (veja abaixo). O WhatsApp usado pelo bot é
        o da própria barbearia. Nenhum dado é vendido ou usado para publicidade de terceiros.
      </p>
    ),
  },
  {
    id: 'assistente-ia',
    titulo: 'Assistente com IA no WhatsApp (opcional)',
    conteudo: (
      <>
        <p>
          O bot responde pelo menu que o negócio escreve. O assistente com inteligência artificial
          vem desligado e só funciona quando o próprio negócio liga, em Bot → Assistente com IA.
          Ligado, ele responde quando o menu não entende ou quando o cliente pede.
        </p>
        <p>
          Para cada resposta, enviamos à Anthropic (empresa que fornece o modelo, nos Estados
          Unidos) só o necessário para responder: o nome do negócio, o endereço e o horário de
          funcionamento, o primeiro nome do cliente, as últimas mensagens daquela conversa e, quando
          o cliente pergunta, os serviços, os preços e os horários livres. O telefone do cliente não
          é enviado. O assistente só consegue ver e mudar os horários daquele cliente.
        </p>
        <p>
          Pelos termos comerciais da Anthropic, o que é enviado pela API não é usado para treinar os
          modelos dela. Quando o negócio usa a própria chave da Anthropic, ele contrata a Anthropic
          diretamente; quando usa os créditos do Pente Fino, a chamada sai pela nossa conta. A chave
          própria fica guardada cifrada e nunca é mostrada de novo. O negócio desliga o assistente
          quando quiser, e as conversas continuam com o menu.
        </p>
      </>
    ),
  },
  {
    id: 'whatsapp-oficial',
    titulo: 'WhatsApp pela API oficial da Meta (opcional)',
    conteudo: (
      <>
        <p>
          O negócio pode ligar o número dele pela API oficial da Meta, pela janela da própria Meta.
          Ligado, o Pente Fino recebe da Meta as mensagens enviadas para esse número (o telefone, o
          nome do perfil e o texto) e envia por ela as respostas, os lembretes e os avisos do
          negócio. A Meta trata esses dados conforme os termos que o negócio aceita com ela.
        </p>
        <p>
          O acesso que a Meta gera fica guardado cifrado, nunca é mostrado e serve só para essa
          conexão. Desconectar no Pente Fino apaga o acesso na hora. As mensagens seguem o prazo que
          o negócio escolhe em Bot → Conexão. A tela de conexão carrega um programa da Meta, que
          pode gravar cookies dela, só quando o dono escolhe essa opção.
        </p>
      </>
    ),
  },
  {
    id: 'instagram',
    titulo: 'Instagram (opcional)',
    conteudo: (
      <>
        <p>
          O negócio pode conectar a conta profissional do Instagram dele na aba Instagram do painel.
          Conectada, o Pente Fino recebe da Meta as mensagens do Direct enviadas para essa conta (o
          texto, o identificador do contato no Instagram e o nome de usuário) e mostra tudo no
          painel do negócio, para a equipe responder; se o negócio ligar, o bot de respostas
          programadas por ele também responde. As respostas saem pela mesma conta, sempre dentro das
          regras da Meta: só para quem escreveu antes e só no prazo que a Meta permite. Não enviamos
          mensagens promocionais nem escrevemos primeiro para ninguém.
        </p>
        <p>
          O negócio também pode publicar fotos com legenda pelo painel, na hora ou em horário
          marcado. As fotos ficam guardadas no Pente Fino, sem os dados da câmera, e a Meta as busca
          num endereço assinado com prazo de cerca de um dia. Só publicamos o que o negócio mandou
          publicar.
        </p>
        <p>
          O token de acesso que a Meta gera fica guardado cifrado, nunca é mostrado de novo e serve
          só para receber e responder as mensagens e publicar as fotos daquela conta. Não vendemos
          nem usamos esses dados para anúncios. As mensagens seguem o mesmo prazo de guarda das
          conversas do WhatsApp (veja &quot;Por quanto tempo guardamos&quot;).
        </p>
        <p>
          <strong>Como excluir os dados do Instagram:</strong> o negócio desconecta a conta na aba
          Instagram do painel, e o token é apagado na hora. Para apagar também as mensagens já
          recebidas, ou se você escreveu para um negócio pelo Instagram e quer que suas mensagens
          sejam apagadas, mande um e-mail para{' '}
          <a href={`mailto:${EMAIL_PRIVACIDADE}`} className="underline">
            {EMAIL_PRIVACIDADE}
          </a>{' '}
          com o seu nome de usuário no Instagram. Apagamos em até 15 dias e confirmamos por e-mail.
          Você também pode remover o acesso do Pente Fino no próprio Instagram, em Configurações →
          Apps e sites. Se o pedido de exclusão for feito pela Meta, ela mostra um código para
          acompanhar o andamento numa página nossa.
        </p>
      </>
    ),
  },
  {
    id: 'agenda-google',
    titulo: 'Agenda Google (opcional)',
    conteudo: (
      <>
        <p>
          Quem atende num negócio que usa o Pente Fino pode conectar a própria conta Google no
          Perfil. Com a permissão dessa pessoa, criamos um calendário do Pente Fino na conta dela e
          colocamos nele os horários marcados, com o serviço, o primeiro nome do cliente e o nome da
          unidade. Não lemos nem mudamos os outros calendários.
        </p>
        <p>
          Se a pessoa ligar a opção, lemos também os períodos ocupados do calendário principal, só o
          início e o fim, para fechar esses horários na agenda do sistema. Nunca recebemos o título,
          os convidados nem o conteúdo dos compromissos.
        </p>
        <p>
          O acesso fica guardado cifrado e serve só para isso. Não vendemos esses dados, não os
          usamos para anúncios nem para treinar inteligência artificial, e ninguém da nossa equipe
          os lê, salvo com a autorização da pessoa, por segurança ou por obrigação legal. O uso das
          informações recebidas das APIs do Google segue a{' '}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            className="underline"
          >
            Política de Dados do Usuário dos Serviços de API do Google
          </a>
          , inclusive os requisitos de uso limitado.
        </p>
        <p>
          <strong>Como desconectar:</strong> no Perfil, em Agenda Google, toque em Desconectar. O
          acesso e os períodos ocupados futuros são apagados daqui, e o calendário do Pente Fino sai
          da conta Google. A pessoa também pode remover o acesso do Pente Fino na página de
          segurança da própria conta Google.
        </p>
      </>
    ),
  },
  {
    id: 'seguranca',
    titulo: 'Segurança',
    conteudo: (
      <ul>
        <li>Conexão sempre criptografada (HTTPS).</li>
        <li>
          Cada barbearia isolada no banco de dados por regra do próprio banco (Row Level Security),
          além das permissões por papel.
        </li>
        <li>Senhas com hash forte; sessões em cookie protegido, renovadas e revogáveis.</li>
        <li>Cópias de segurança diárias, guardadas fora do servidor principal.</li>
        <li>O barbeiro vê só os próprios dados e o telefone do cliente pode ser ocultado dele.</li>
      </ul>
    ),
  },
  {
    id: 'prazos',
    titulo: 'Por quanto tempo guardamos',
    conteudo: (
      <>
        <p>
          Os dados da barbearia ficam enquanto a conta estiver ativa. Para o banco não guardar o que
          não serve mais, uma rotina diária apaga sozinha:
        </p>
        <ul>
          <li>
            <strong>Depois de 90 dias</strong>, em todas as contas: conversas do WhatsApp com o robô
            (o negócio pode escolher 30 dias, 7 dias, não guardar ou não apagar; com &quot;não
            apagar&quot;, a conversa fica até o negócio mudar o prazo ou apagar o cliente), sessões
            e links de acesso vencidos, avisos já lidos e registros técnicos de envio. Avaliações
            perdem o comentário escrito; a nota fica, para a média do profissional.
          </li>
          <li>
            <strong>Conta criada pelo site sem confirmar o e-mail</strong>: apagada em 7 dias, com
            aviso por e-mail 2 dias antes.
          </li>
          <li>
            <strong>Conta cancelada, ou com o teste grátis vencido sem nenhum pagamento</strong>:
            apagada 90 dias depois do cancelamento ou do fim do teste, com aviso por e-mail 15 e 3
            dias antes, para dar tempo de exportar os dados.
          </li>
        </ul>
        <p>
          Comandas, caixa e o histórico de alterações das contas ativas não saem: são registros
          financeiros da barbearia. Ficam guardados também o que a lei obriga (por exemplo,
          registros de cobrança e de acesso) e, quando uma conta é apagada, só a informação de que
          ela existiu e quando saiu. As cópias de segurança são substituídas em até 12 meses.
        </p>
      </>
    ),
  },
  {
    id: 'direitos',
    titulo: 'Seus direitos',
    conteudo: (
      <>
        <p>
          Pela LGPD (art. 18), você pode pedir confirmação, acesso, correção, portabilidade,
          anonimização ou eliminação dos seus dados, e informações sobre compartilhamento.
        </p>
        <p>
          <strong>Cliente de uma barbearia?</strong> Fale primeiro com ela, que é a controladora dos
          seus dados; se precisar, nós ajudamos a barbearia a atender o pedido.
        </p>
        <p>
          O dono da conta exporta os dados da barbearia em planilha pelo próprio sistema e, na ficha
          de cada cliente, baixa tudo o que o sistema guarda dele ou apaga os dados pessoais a
          pedido.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    titulo: 'Cookies',
    conteudo: (
      <>
        <p>
          Dentro do sistema (painel, app do barbeiro e administração), usamos apenas cookies
          necessários: a sessão de quem entra e a preferência de tema.
        </p>
        <p>
          No site público (página inicial, planos e cadastro), usamos o Google Tag Manager para
          medir de onde vêm as visitas e o resultado dos nossos anúncios no Google. Esses cookies só
          são gravados se você clicar em &quot;Aceitar&quot; no aviso de cookies; recusando, o site
          funciona igual. Para mudar a escolha, limpe os dados do site no navegador e o aviso
          aparece de novo.
        </p>
        <p>
          Quando você chega por um anúncio ou campanha, guardamos os parâmetros do endereço (como
          gclid e utm_source) e o site de onde veio, nunca dados pessoais. Com o aceite, ficam num
          cookie nosso por 90 dias; sem o aceite, só durante a visita. Se você criar a conta, eles
          vão junto, para sabermos qual campanha trouxe a barbearia.
        </p>
      </>
    ),
  },
  {
    id: 'contato',
    titulo: 'Encarregado (DPO) e contato',
    conteudo: (
      <p>
        Pedidos e dúvidas sobre privacidade:{' '}
        <a href={`mailto:${EMAIL_PRIVACIDADE}`} className="text-tinta underline underline-offset-4">
          {EMAIL_PRIVACIDADE}
        </a>
        . Respondemos em até 15 dias. Você também pode reclamar à Autoridade Nacional de Proteção de
        Dados (ANPD).
      </p>
    ),
  },
];

export default function Pagina() {
  return (
    <>
      <TrilhaGoogle pagina="Política de privacidade" caminho="/privacidade" />
      <DocumentoLegal
        titulo="Política de privacidade"
        resumo="A barbearia é dona dos dados dos clientes dela; nós cuidamos deles para prestar o serviço, com isolamento por conta e sem vender nada a ninguém."
        secoes={SECOES}
      />
    </>
  );
}
