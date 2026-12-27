# Changelog

O que muda no Pente Fino, do ponto de vista de quem usa e de quem opera. Formato baseado em
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); as datas são as da publicação em
produção (`https://seupentefino.com.br`). Detalhes técnicos e o porquê de cada item ficam na
[linha de desenvolvimento](docs/linha-de-desenvolvimento.md) e nos pull requests citados.

## [Não publicado]

### Mudou (27/12/2026)

- **Site de volta à barbearia e à beleza:** a página inicial e os planos falam só do sistema (barbearia, salão, estética e tatuagem), com a proposta "Saiba quanto sobra, não só quanto entrou". O bot de WhatsApp para qualquer negócio agora é o **Nomi** ([eusounomi.com](https://eusounomi.com)), parceiro: cartão na página inicial e nos planos, página nova **Parceiros** (`/parceiros`, no rodapé), e a antiga `/bot-de-whatsapp` leva ao Nomi. Quem já assina o bot pelo Pente Fino continua igual.

### Corrigido (23/12/2026)

- **Site fora do ar na atualização de 23/12:** a migração da API oficial por número parava no meio em bancos com dados (o RLS forçado escondia as linhas do preenchimento). Agora ela pode rodar de novo, marca a conexão principal de cada unidade, que tinha ficado sem marca, e a imagem de migrações libera sozinha a tentativa que falhou.

### Novo (19/12/2026)

- **Conversas por número:** com mais de um número de WhatsApp na unidade, cada conversa mostra por qual número chegou (na lista e no alto da conversa) e o filtro "Número" mostra só as conversas de um deles.
- **Mais de um número de WhatsApp na mesma unidade:** em Bot → Conexão, o dono põe outros números com nome (por exemplo, "Vendas" e "Pós-venda"), até 5 por unidade. Cada número conecta pelo próprio QR Code e tem as próprias conversas: quem escreve recebe a resposta, do bot, da IA ou da equipe, pelo número em que escreveu. Lembretes e mensagens automáticas continuam saindo só pelo principal. Cada número a mais soma R$ 10,00 por mês na assinatura (no Bot de WhatsApp, o preço de cada número a mais), aparece na Assinatura e na tabela de preços da administração. Se um deles cair, o aviso diz qual.
- **API oficial da Meta nos números a mais:** cada número a mais também conecta pela API oficial, não só pelo QR Code, e mostra o próprio gasto, o limite e os textos aprovados. Vários números podem ficar na mesma conta da Meta. A tela de agendamento continua só no número principal. Se a Meta ainda não verificou a empresa, o número avisa antes de abrir a janela dela que, sem a verificação, a Meta costuma aceitar só 2 números.

### Corrigido (19/12/2026)

- **Equipe do Bot de WhatsApp sem comissão:** o Bot de WhatsApp não trabalha com comissão, mas a Equipe pedia comissão em serviços e produtos ao cadastrar e mostrava comissão, valor fixo, "Mudar comissão" e "Ver ficha" (desempenho). Agora a Equipe mostra só quem atende, com horários, serviços e acesso; o Hoje de quem atende não mostra mais "Comissão hoje", e Serviços não mostra comissão nem sobra. Nas outras licenças, nada muda.

### Novo (18/12/2026)

- **Bot de WhatsApp para recepção e para vendas:** dois produtos novos pelo preço do Bot. "Atendimento com recepção" (clínica, consultório, escritório) já vem com a Agenda, sem cobrar por ela. "Atendimento de vendas" (loja, concessionária, imobiliária) já vem com cada vendedor cuidando dos seus clientes, o cliente novo no rodízio e o bot que pede orçamento e chama um vendedor. Aparecem no cadastro, na venda, em "Abrir outro negócio" e no site.
- **Agente de WhatsApp com cara própria:** no Bot de WhatsApp, o Início mostra os números do atendimento (quantas pessoas escreveram, quantas pela primeira vez, quanto o bot resolveu sozinho, quanto a equipe demorou para responder, pedidos sem resposta e quem atendeu), em Hoje, 7 ou 30 dias. O primeiro acesso passou a ser do agente: o negócio, o WhatsApp e quem responde as conversas; serviços só com a Agenda. O botão do primeiro acesso não fala mais "barbeiro" em outros negócios.
- **Conversas sem prazo para apagar:** em Bot → Conexão, o prazo das conversas ganhou "Não apagar". A unidade guarda o histórico do WhatsApp e do Direct até o dono mudar o prazo ou apagar o cliente. Só o texto fica guardado; a cópia de segurança do WhatsApp continua em 90 dias.

### Novo (16/12/2026)

- **Dividir as conversas do WhatsApp entre a equipe:** em Equipe → Conversas, o dono liga a divisão e marca quem atende. Cada pessoa vê só os próprios clientes (o barbeiro ou vendedor também, pelo menu), o cliente que volta cai com a mesma pessoa, e o cliente novo escolhe com quem falar, espera o dono passar ou entra no rodízio. Dono e gestor veem todas, com quem está cada conversa, "Passar para" e "Quem já respondeu". A pessoa recebe o aviso quando o cliente dela chama. Desligado, tudo fica como antes.
- **Administração: adicionais da conta:** na ficha da conta, a parte "Adicionais" mostra e muda a Agenda do Bot de WhatsApp (sem, cobrada ou de cortesia) e o Bot que marca sozinho no Básico, com motivo e a cobrança do Asaas atualizada.
- **Folga e feriado por período:** em Configurações → Folgas e feriados, o campo "Até" marca férias ou recesso de uma vez; a lista junta os dias seguidos numa linha e "Remover" tira o período inteiro.
- **Passar para atendente fora do horário:** mensagem própria ("Passar para atendente fora do horário"), editável em Bot → Mensagens, com {abertura} para dizer quando a equipe volta.
- **Variável {negocio}:** o nome do negócio nos textos do bot; {barbearia} continua valendo.

### Corrigido (16/12/2026)

- **Papel novo vale na hora:** quem ganhava um papel (por exemplo, Recepção) com o login aberto via a tela no menu, mas recebia "Você não tem permissão" por até 15 minutos. Agora a permissão confere os papéis de agora.
- **Aviso no Instagram:** até a Meta liberar, a aba Instagram avisa no topo que ainda não dá para conectar, para ninguém tentar à toa.
- **Uma saudação só fora do horário:** o aviso de fechado entra no lugar das boas-vindas (antes saíam as duas seguidas). O texto de fábrica ganhou a saudação.
- **"Equipe não respondeu" só conta com a unidade aberta:** quem pede atendente à noite não recebe a mensagem de madrugada nem logo cedo; o tempo começa a correr quando a unidade abre.
- **Palavra-chave no meio das mensagens de anúncio:** se o cliente responde com uma palavra-chave do bot, ela responde e a sequência para (antes a sequência seguia e passava para a equipe).
- **Mandar 0 enquanto espera a equipe:** volta ao menu, como MENU.
- **Frases do anúncio com mais de 120 caracteres:** o erro aparecia em inglês; agora explica que a frase é a que o cliente manda e que a saudação vai na Mensagem 1.
- **Clube escondido para quem não tem:** no Bot, os avisos do clube e a ação "Clube" só aparecem para quem tem o Clube no plano.

### Novo (15/12/2026)

- **WhatsApp pela API oficial da Meta para todos:** a Meta aprovou o Pente Fino. Em Bot → Conexão, cada unidade escolhe entre o QR Code e a conexão autorizada pela Meta, com botões e listas para o cliente tocar. O número continua no celular.
- **Como funciona, com prazos:** abaixo do botão "Conectar com a Meta" (e também depois de conectado), um resumo do que fica pronto na hora, do que leva até um dia (a aprovação dos textos dos avisos), do que leva alguns dias (a verificação da empresa) e do que a Meta cobra. Enquanto a Meta analisa os textos, a tela diz quais avisos ficam parados; se algum for recusado, avisa.
- **Ajuda:** artigo novo "WhatsApp pela API oficial da Meta: como funciona, prazos e custos".
- **Site e planos:** as dúvidas da página do bot, dos planos e do início explicam a escolha entre QR Code e API oficial, quanto tempo leva e quem cobra o quê.
- **Agendamento online, num lugar só:** link de agendamento, página pública, regras de horários e a opção "Marcar horário numa tela do WhatsApp" agora ficam juntos em Atendimento → Agendamento online. Saíram de Configurações e de Bot → Conexão; os endereços antigos levam para lá.
- **Como o cliente marca pelo WhatsApp, logo abaixo do link:** em Atendimento → Agendamento online, na primeira seção ("Link e WhatsApp"), cada unidade mostra "Marcar pela conversa, por mensagens" (vale no QR Code e na API oficial; antes ficava em Regras de horários) e "Marcar horário numa tela do WhatsApp" (só na API oficial). Enquanto a Meta não verifica a empresa, a tela aparece com "Aguardando a Meta" e o caminho para pedir a verificação.
- **Limite diário da Meta na tela:** em Bot → Conexão, na API oficial, aparece para quantas pessoas por dia o número pode mandar avisos e, se a qualidade do número cair, um alerta.
- **Responder depois das 24 horas na API oficial:** a equipe escreve em Conversas como sempre; o cliente recebe o aviso aprovado "Resposta da equipe" e a mensagem sai assim que ele tocar em "Ver resposta" ou escrever. Um aviso por dia, no máximo. O mesmo vale para os avisos do assistente da equipe ("Receber avisos"). Dois textos novos vão para a aprovação da Meta sozinhos.
- **QR Code ou API oficial:** artigo novo na Ajuda com todas as diferenças, aberto por um botão pequeno em Bot → Conexão.
- **Agenda do Google liberada:** o Google aprovou; quem atende conecta no Perfil sem tela de aviso nem limite de pessoas. Anunciada em Recursos.

### Corrigido (15/12/2026)

- **Trocar de parte no celular ficou claro:** nas telas divididas em partes (Perfil, Configurações, Agendamento online, Financeiro, Ajuda e outras), a lista de escolha fechada virou um botão que diz em qual parte você está, quantas são ("1 de 4") e "Ver as outras partes desta tela", com a descrição de cada uma. No fim de cada parte, um botão leva à próxima.
- WhatsApp pela API oficial: o número que não está no celular (chip novo ou o número digital que o
  Facebook oferece) agora manda e recebe mensagens. Ao conectar, o sistema faz sozinho o "registro"
  que a Meta pede. Se o número já tiver uma senha de confirmação em duas etapas, a tela diz como
  desligar e conectar de novo.
- **Resultados do mês, no celular:** o atalho "Clientes" (e os outros) levava até a parte certa, mas os números de cima chegavam depois e empurravam ela para fora da tela. Agora a parte escolhida fica no lugar até a página terminar de carregar.

### Novo (14/12/2026)

- **WhatsApp pela API oficial da Meta (em teste, ainda não liberado):** em Bot → Conexão, cada unidade vai poder escolher entre o QR Code e a conexão autorizada pela Meta. O menu do bot sai com botões e listas para o cliente tocar, o número continua no celular, e a tela mostra o gasto estimado do mês. Quem paga a Meta é o dono, no próprio cartão. Só aparece depois da aprovação da Meta.
- **Marcar horário numa tela dentro do WhatsApp (só na API oficial, em teste):** o cliente toca num botão e escolhe serviço, profissional, dia e horário sem sair da conversa. Cada unidade liga ou não em Bot → Conexão, e quem preferir continua marcando pela conversa.
- **Aviso do risco antes de conectar o WhatsApp:** a tela de conexão, a Ajuda e os termos dizem que o WhatsApp pode bloquear um número conectado por QR Code e qual número não conectar. Na Ajuda, o que fazer se o número for bloqueado.
- **Cancelar a assinatura sem falar com ninguém:** em Configurações → Assinatura, em "Plano e alterações". Vale só para aquele negócio: a cobrança para na hora, você usa tudo até o fim do período pago e pode desfazer até lá, com o mesmo preço. Depois, o sistema fica só para consulta e os dados ficam guardados por 90 dias. Quem volta é só assinar de novo. O dono recebe a confirmação por e-mail.
- **Excluir serviço:** em Serviços, abra o serviço e toque em "Excluir serviço". Ele sai da lista, da agenda, do bot e do site, e o nome fica livre. Horários já marcados, histórico e relatórios continuam. Se estiver no clube, num pacote à venda ou com sessões já pagas por clientes, o sistema avisa o que resolver antes.
- **A Agenda Google agora vale nos dois sentidos:** mover um horário no Google remarca no sistema, e apagar cancela, em até 3 minutos, com o aviso de sempre ao cliente. Se o novo horário estiver ocupado ou fora do expediente, o evento volta ao lugar e quem mexeu recebe o motivo. Apagar mais de 5 de uma vez não cancela nada.
- **O assistente do painel faz mais:** peça por escrito e ele prepara serviços, produtos, convites da equipe, clientes, horários (marcar, remarcar e cancelar), expediente, perguntas antes de marcar e mensagens do bot. Ele pergunta o que faltar, mostra como vai ficar, e nada muda sem você confirmar. O que não dá para desfazer é avisado antes.
- **O assistente abre a tela certa:** "quero conectar a Agenda Google" ou "como conecto o WhatsApp?" traz o botão na própria conversa.
- **Etiquetas do WhatsApp Business:** em Bot → Conexão, marque as etiquetas do seu WhatsApp Business que o sistema deve usar. Quem já tem a etiqueta no celular entra em Clientes com ela, sem precisar falar com o bot, e as mudanças feitas no celular chegam em até um minuto.
- **Perguntas antes de marcar:** em Configurações → Link e regras, monte quantas perguntas quiser (escrita, sim ou não, uma ou várias opções), para todos os serviços ou só alguns. O cliente responde na conversa do WhatsApp, uma por vez, ou só no link de agendamento, e depois escolhe o horário. As respostas aparecem no horário, na comanda e na ficha do cliente.
- **Você decide o que o bot escreve:** em Bot → Respostas → Mensagens prontas, cada mensagem da conversa pode ser editada ou desligada, inclusive as que eram fixas ("Digite 0 para ver o menu", "Anotado", "Por nada", a resposta a áudio e o aviso de bot pausado). A tela ficou separada por assunto.
- **Aviso do assistente com IA com o seu texto:** dá para escrever do seu jeito, desde que diga que é uma IA (regra de quem fornece o assistente). Quem já avisa os clientes por conta própria pode escolher não enviar, em Assistente com IA → "Quem avisa que é uma IA?"; perguntado, o assistente sempre diz que é uma IA. O convite para usar o assistente, embaixo do menu, pode ser desligado.

### Melhorado (14/12/2026)

- **Mudou o preço no painel, mudou no site inteiro:** o que você salva em Administração → Configurações → Planos e preços passa a valer também nas frases, nas dúvidas, nos comparativos e no resumo que aparece no Google. Antes só os cartões de preço acompanhavam. Comparação de preço com outro sistema some sozinha se deixar de ser verdade.
- **Ajuda por assunto:** a busca no topo e os assuntos no menu ao lado (no celular, numa lista de escolha), com um artigo novo sobre a Agenda Google.
- **Resultados do mês → Visão geral** ganhou atalhos para Metas, Faturamento, Clientes e Dia a dia.
- **Configurações → Assinatura mais direta:** o plano, a situação e o que falta pagar ficam no alto; embaixo, "Plano e alterações" separado de "Faturas".
- **Configurações → Agendamento online em três seções:** Link de agendamento, Página pública e Regras de horários (com os lembretes e as perguntas antes de marcar). Antes ficava tudo numa página comprida.
- **Bot de WhatsApp a R$ 79,99 por mês** (anual R$ 66,90 por mês) para quem assinar a partir de 15/12/2026. Quem já assinou continua pagando R$ 49,90.
- **O site pergunta o que você precisa:** "Responder no WhatsApp" mostra só o bot, e "Controlar o negócio" mostra só os planos do sistema. Antes os dois apareciam juntos e pareciam o mesmo produto.
- **"Bot que marca sozinho" é o novo nome das Automações contratadas à parte no Básico,** por R$ 30,00 por mês (anual R$ 24,90) para quem assinar ou trocar de plano a partir de 15/12/2026. Quem já tinha continua pagando R$ 10,00. No Pro e no Premium o bot continua incluído.
- **Vídeo da página inicial** com o preço novo do bot.
- **Administração → Planos e preços, com tudo num lugar:** um bloco para cada produto (bot, barbearia e beleza, estética, tatuagem e adicionais), com o mensal, o anual por mês e o total do ano. Antes o bot, a estética, a tatuagem e o Instagram não apareciam nem podiam ser mudados ali. "Mudar preços" abre os campos no mesmo lugar, marca o que mudou com o valor de antes e mostra um resumo para conferir. Mudança com data futura aparece como programada.
- **Perfil separado por assunto:** Minha conta, Notificações, Integrações e Segurança, no mesmo formato de Configurações. As notificações mostram no topo se estão ativas naquele aparelho, e a busca encontra senha, avisos, Agenda Google e tema.
- **Ficha do cliente por assunto:** Resumo, Histórico, Pacotes, Formulários, Conversa e Privacidade, com o telefone, "Mandar mensagem" e "Editar dados" sempre no topo. Só aparecem as partes que o seu negócio usa. Quem tem pacote mostra o saldo e a validade assim que a ficha abre, e baixar ou apagar os dados do cliente ficam separados, em Privacidade.
- **Quem atende sozinho não pergunta "Com quem?":** com uma pessoa só atendendo na unidade, o link de agendamento pula essa etapa, como o bot já fazia. É automático: entrou mais alguém na equipe, a pergunta volta. Os textos prontos também deixaram de pedir para escolher o profissional.

### Corrigido (14/12/2026)

- **Salvar preços novos em Administração → Planos e preços voltou a funcionar:** o botão "Salvar preços" fechava a janela sem gravar nada.
- **Abas no computador:** tocar numa aba logo depois de deixar um campo com erro (por exemplo, o CPF na Assinatura) não fazia nada, porque o aviso do campo empurrava a tela. Agora a aba abre no primeiro toque.
- **Site: o botão leva ao que foi anunciado.** Na página inicial, o cartão "a partir de R$ 10,00" abria o cadastro no plano Pro; agora abre no plano Agenda, e o cartão diz o que só entra no Básico. "Ativar desconto" e "Testar grátis" mantêm o ramo da página (na de estética, o cadastro abre para estética), e quem chega sem ramo escolhe o tipo de negócio no cadastro.
- **Site: o desconto de lançamento diz onde vale:** Bot de WhatsApp e sistema do Básico em diante. Antes dizia "em qualquer plano", e o plano Agenda não entra.
- **Administração → Visitas:** "Viu os planos" conta só quem teve os preços na tela ou abriu a página de planos (antes, toda ida ao cadastro somava um). Novo quadro "Como chegaram ao cadastro", com o botão e a página de onde a pessoa veio, ou "Direto".
- **Aparência da página de agendamento no Bot de WhatsApp com a Agenda:** o botão "Personalizar a página de agendamento" levava a uma tela sem acesso. Agora a cor, o logotipo, a capa, o recado e a prévia do link se ajustam ali mesmo, em Configurações → Link e regras.
- **Remarcar e cancelar pela Agenda em qualquer plano:** no Plano Agenda e no Bot de WhatsApp com a Agenda, tocar num horário dava "Esta tela não faz parte do seu acesso". Agora o horário abre na própria Agenda (e em Hoje, para quem atende), com mover, cancelar, marcar falta e confirmar o atendimento.

### Novo (13/12/2026)

- **Agenda Google (aparece quando a ligação com o Google for liberada no servidor):** em Perfil, quem atende conecta a própria conta e vê os horários no calendário do celular, com o serviço e o primeiro nome do cliente. Se quiser, os compromissos do Google fecham o horário na agenda do sistema.
- **Etiquetas de cliente:** crie etiquetas (Cliente, VIP, Atacado...) em Clientes, ponha na ficha e filtre a lista por elas.
- **O bot responde só a quem você escolher:** em Bot → Conexão, "A quem o bot responde" deixa o bot quieto com quem não tem a etiqueta, para quem usa o WhatsApp pessoal no negócio. A mensagem de quem não está em Clientes não é guardada: Conversas mostra só o nome e o número, com um botão para cadastrar e pôr a etiqueta.
- **Todos, menos quem é pessoal:** o bot também pode responder a todos, menos a quem tem uma etiqueta. Em Conversas, "É contato pessoal" marca a pessoa, apaga a conversa do sistema, e as próximas mensagens ficam só no celular.
- **Quanto tempo as conversas ficam guardadas:** em Bot → Conexão, por unidade, 90 dias (como hoje), 30, 7 ou não guardar. Sem guardar, a conversa sai uma hora depois de terminar, e lembretes, pesquisa e convites automáticos ficam desligados naquela unidade.
- **A cópia das mensagens na Evolution, que liga o sistema ao WhatsApp, segue o mesmo prazo:** 90 dias em todas as contas, ou os 30 ou 7 escolhidos. Em "não guardar" e no bot por etiqueta, sai em 24 horas.
- **Não cadastrar quem escreve:** dá para deixar em Clientes só quem marca horário, entra na lista de espera ou responde a uma pergunta do bot.
- **Fluxo próprio por etiqueta:** em Bot → Editando, escolha a etiqueta e monte um menu só para ela.
- **Administração: conta interna de uma vez.** Marcar ou desmarcar uma conta vale também para os outros negócios do mesmo e-mail (dá para desligar na hora). Negócio novo aberto a partir de uma conta interna já nasce interno.
- **Baixar meus dados:** em Configurações, o dono baixa um arquivo com uma planilha por assunto (clientes, agenda, comandas, pagamentos, despesas, clube, pacotes, avaliações e o resto). Funciona também com a conta cancelada, dentro dos 90 dias.
- **A página de agendamento vira um app no celular do cliente**, com o nome e a logo do negócio, sem loja. Ela mostra os horários que o cliente marcou por aquele aparelho, para ver, remarcar ou cancelar.
- **Reservar a vaga da turma pelo WhatsApp:** nova opção do menu do bot (com a função Turmas ligada): o aluno vê as aulas dos próximos 7 dias, reserva e cancela pela conversa.
- **Clube → Em risco:** quem teve o cartão recusado, está com a mensalidade vencida ou parou de vir, com a mensagem pronta para o WhatsApp e o link para pagar ou trocar o cartão. No topo, a previsão de mensalidades do mês. A equipe recebe um aviso quando uma cobrança do link não passa.
- **Planos do clube por semana ou a cada 2 semanas**, além do mensal, no balcão e no link.
- **Trazer os dados de outro sistema:** a importação aceita Excel (.xlsx) e CSV, reconhece as colunas da planilha do outro sistema e mostra para conferir antes de gravar. Serviços podem vir com o preço na mesma planilha, e arquivos grandes (até 20 mil linhas) vão de uma vez.
- **Ajuda: botão de agendar no Google e no Maps**, o passo a passo para pôr o link no Perfil da Empresa.

### Corrigido (13/12/2026)

- **Mensagens do Instagram que não apareciam:** depois da primeira mensagem de uma conversa do Direct, as seguintes eram descartadas como repetidas. Agora todas entram em Conversas e o bot responde a cada uma.
- **Conversa que você começa pelo aplicativo do Instagram:** a mensagem que a conta mandava primeiro não aparecia no painel. Agora entra em Conversas, marcada como enviada pelo celular, e o bot não responde por cima.
- **Devolver ao bot no Instagram:** o botão agora aparece também nas conversas do Direct, quando o bot está ligado no Instagram. O bot volta a responder na próxima mensagem do cliente.
- **Vencimentos no dia certo:** o vencimento do clube, do pacote e da assinatura aparecia um dia antes em algumas telas.
- **Quem assina o clube pelo link não recebe mais o Pix do balcão** no aviso de renovação: a cobrança já é feita pelo Asaas, e a pessoa poderia pagar duas vezes.
- **Conta bloqueada ou cancelada volta a entrar para consultar e levar os dados**, como as telas e a política de privacidade já diziam. O login recusava a senha certa.
- **Cancelar uma conta pela administração para também as mensalidades do clube** dos clientes dela no Asaas. A ficha mostra antes quantos clientes deixam de ser cobrados.

### Novo (12/12/2026)

- **Assistente no painel, para dono e gestor:** pergunte "como está o mês?" ou "quem está com a agenda vazia?" e ele responde com os números que você já pode ver. Também prepara mudanças de preço, despesa, folga, bloqueio e meta, com o antes e o depois: nada muda sem você confirmar, e dá para desfazer. Vem desligado; o dono liga em Bot → Assistente com IA, com a mesma chave ou créditos e o mesmo limite do mês.
- **Relatório do mês no dia 1º, para quem quiser receber:** em Perfil → Avisos, o dono escolhe receber pelo WhatsApp ou por e-mail o PDF do mês que acabou, com até três frases do que melhorou e piorou. Vem desligado.
- **Raio-X da semana, para quem quiser receber:** às segundas, no WhatsApp, quanto entrou e sobrou, o serviço que mais deu lucro, onde vazou (faltas, descontos, extras) e o destaque da equipe. Vem desligado; precisa do Assistente no WhatsApp ligado.
- **Unidades lado a lado no PDF e na planilha** do relatório do mês, com a melhor de cada indicador marcada (Premium, com a rede inteira).

- **Uma página para cada ramo no site:** salão de beleza, clínica de estética, estúdio de tatuagem e Bot de WhatsApp, cada uma com a conversa e a rotina daquele negócio, o preço dele e o cadastro já no ramo certo.

### Melhorado (12/12/2026)

- **Telas mais diretas no celular:** os primeiros passos ocupam uma linha só, Serviços mostra o preço logo depois do nome, Conversas abre direto nas conversas e, quando uma função está desligada (pacotes, fichas, check-in, turmas), a tela diz onde ligar.
- **E-mails do sistema nas palavras de cada ramo:** salão, clínica, estúdio e os outros não leem mais "barbearia" e "barbeiro", e quem assina só o Bot de WhatsApp recebe boas-vindas, convite e fim do teste sobre o bot. Na administração, "Ver como chega para" mostra o e-mail de cada ramo.
- **Convite de retorno pela unidade que o cliente mais frequenta**, e não mais pela da última visita.

### Melhorado (site, 12/12/2026)

- **Recursos com tudo o que o sistema já faz:** Pix e cartão conferidos, lançamento rápido, fluxo de caixa de três meses, saúde dos clientes, quanto cobrar, arquivo para o contador, menu do bot desenhado como conversa, foto e PDF na resposta, perguntar e guardar, aviso de atraso, avisos no celular, entrar com a digital e busca rápida. Os principais também na página da barbearia, na inicial e nas páginas de busca.
- **Planos descritos como são:** a comissão vem a partir do Básico (o site dizia "em todos os planos"), o retorno e o aniversário vêm do Pro em diante (dizia só Premium), as Automações não são mais oferecidas no Agenda e a troca de plano é feita pelo dono, na tela Assinatura.

### Corrigido (12/12/2026)

- Estúdio de tatuagem novo já começa com a ficha ligada: o termo de consentimento é assinado nela e, sem isso, o link não saía.
- Aba Instagram: recarregar a página ou abrir pelo endereço leva ao Direct quando a conta já está conectada (abria em "Conta e bot").
- A atualização do sistema no servidor insiste na conexão quando a rede falha (a do dia 12/12 parou por isso).

### Novo

- Conectar o Instagram com um botão: o dono entra na página da Meta, escolhe a conta e volta para o painel, sem ver nem copiar token. O botão aparece quando o aplicativo estiver configurado no servidor; até lá, a tela mostra o campo do token, só para teste.
- Direct do Instagram: a conversa mostra o @ de quem escreveu também nas contas conectadas pelo botão de login (aparecia "Contato do Instagram"), e o aviso de clientes esperando não conta a mesma conversa duas vezes.
- Login do Instagram: a página da Meta mostra sempre as opções de entrar com o Instagram e com o Facebook. Antes, quem já estava no Facebook seguia direto com aquela conta.
- Exclusão de dados do Instagram: o pedido que chega pela Meta apaga as conversas da pessoa e dá um código para acompanhar em `/exclusao-instagram`.
- Postagens no Instagram: na aba Instagram, dono e gestor montam a postagem (de 1 a 10 fotos e legenda) vendo como fica no feed, publicam na hora, escolhem dia e hora ou guardam o rascunho. A foto fora do formato do Instagram é cortada no meio. Se não sair, dono e gestor recebem o aviso com o motivo; se o limite diário do Instagram estiver cheio, a postagem espera e sai depois.
- Fluxo do bot separado para o Instagram: na aba Instagram, o dono escolhe "Usar o do WhatsApp" ou "Criar um diferente para o Instagram". O diferente começa como cópia, é editado na tela Bot e não muda nada no WhatsApp.
- Planos e páginas de venda com tudo o que o sistema faz: o Instagram (já vem no Pro e no Premium; nos outros, adicional por conta; marcado "em breve" até a Meta aprovar o aplicativo), o site sem pagar hospedagem (com domínio próprio, se quiser), o assistente com IA, sinal, preço por profissional, pacotes, ficha, termo e fotos. A tabela dos planos mostra "Adicional" no que vem pagando à parte (Automações no Básico, Instagram), e a página Recursos ganhou os setores Ficha, fotos e termo e Sua conta.
- Aba Instagram no menu: o Direct, a conta conectada e quando o bot responde (antes em Configurações e na tela Bot) e as regras da Meta explicadas. O dono escolhe se as conversas do Direct aparecem também em Conversas ou só na aba Instagram, para não misturar com o WhatsApp.
- Configurações separadas por setores (O negócio, Agendamento online, Sua conta), cada opção com uma linha dizendo o que tem dentro; no celular, uma lista de escolha.
- Bot no Instagram: na tela Bot, aba Conexão, o dono escolhe se o bot responde também no Direct (não, sempre ou só fora do horário; começa desligado). É o mesmo menu do WhatsApp, só para quem escreveu e até 24 horas depois; pelo Instagram o bot manda o link de agendamento em vez de marcar pela conversa, e foto e PDF do menu vão como link. O assistente com IA, se ligado, responde preços e chama a equipe. O simulador ganhou "Como no Instagram".
- Configurações → Instagram: o dono conecta o Instagram de cada unidade colando o token gerado no aplicativo da Meta (o token fica cifrado e não aparece de novo) e vê quando chegou o último aviso da Meta. O webhook do aplicativo do Pente Fino na Meta fica em `/webhooks/instagram` (verificação e assinatura). Ler e responder o Direct vem na próxima etapa.
- Instagram adicional na assinatura: cada conta conectada soma R$ 10,00 por mês (incluído no Pro e no Premium). A tela mostra o preço antes de conectar, a Assinatura mostra "Com o Instagram", e conectar ou desconectar muda o valor da cobrança automática na hora.
- Administração: coluna Instagram na lista de contas; o MRR passa a contar os adicionais (Automações, Agenda e Instagram), como a assinatura cobra, e mostra quanto o Instagram soma.
- Direct do Instagram na tela Conversas: as mensagens chegam com o ícone do Instagram e o @ do contato, com filtro por canal (Todos, WhatsApp, Instagram). A equipe responde pelo painel dentro da regra da Meta (até 24 horas depois da última mensagem do cliente; depois disso a caixa trava e diz por quê), vê o que foi respondido pelo aplicativo do Instagram e pode "Vincular a um cliente" (existente ou novo). Com o Instagram conectado, Conversas aparece mesmo em plano sem o bot.
- Política de privacidade: seção Instagram (o que recebemos da Meta, para que serve e como excluir os dados), exigida pela Meta para publicar o aplicativo.
- O token do Instagram é renovado sozinho antes de vencer (ele dura 60 dias). Se a Meta não aceitar mais o token, o dono recebe o aviso "Instagram desconectado" para conectar de novo.

### Corrigido (revisão de 08/12/2026)

- No celular, apertar Esc logo depois de abrir "Mais ações" agora fecha o menu.
- O token de verificação do webhook do Instagram não aparece mais no registro de acessos da API.
- Mensagem que chega ilegível no WhatsApp ("Aguardando esta mensagem") não fica mais sem resposta: o bot pede para o cliente mandar de novo, uma vez, sem perder o passo da conversa.
- PDF de até 4 MB no menu do bot: o painel recusava qualquer arquivo acima de cerca de 750 KB.
- Nome de PDF comprido não impede mais salvar o menu (fica em até 80 letras).
- O eco do PDF que o bot manda não é mais confundido com uma resposta da equipe pelo celular (o bot parava de responder o cliente).
- A resposta da equipe pelo painel reinicia o tempo para a conversa voltar ao bot (antes, a conversa podia voltar logo depois de a equipe responder).
- A conversa parada só volta ao bot se nada mudou no mesmo instante (a equipe ou o cliente escrevendo).
- "Me mostra um horário para corte amanhã às 15h" volta a marcar; só "foto" ou "imagem" (ou "mostra" sem dia e hora) pedem a foto.
- Na pergunta de resposta livre, "atendente" ou "menu" sozinhos saem da pergunta em vez de serem guardados.
- A foto do serviço não fica solta no disco se a gravação falhar; Conversas carrega o último atendimento sem trazer todas as comandas de cada cliente.

### Melhorado (conversas, 08/12/2026)

- **Conversa parada volta ao bot sozinha:** a conversa que a equipe assumiu e ficou sem mensagem dos dois lados volta ao bot no tempo escolhido, sem mandar nada ao cliente. Ela sai de "Em atendimento" e, se o cliente escrever, o bot responde.
- **O dono escolhe o tempo:** em Bot → Respostas → Mensagens prontas, "Devolver a conversa parada ao bot depois de" 30 minutos, 1, 2 ou 4 horas (padrão: 2 horas, como antes). O mesmo tempo vale para quem pediu atendente e ninguém respondeu: o bot volta e avisa.

### Novo (bot do WhatsApp, 08/12/2026)

- **Foto ou PDF junto da resposta:** cada opção do menu pode mandar um arquivo depois do texto, como um cardápio ou uma tabela em PDF (até 4 MB). O PDF chega como documento, com o nome do arquivo.
- **Perguntar e guardar:** uma opção pode perguntar o nome, o e-mail, o CPF ou CNPJ, ou uma resposta livre. O bot confere a resposta (o CPF e o CNPJ pelos dígitos) e pede de novo se não servir. O nome e o e-mail atualizam a ficha do cliente, e toda resposta fica nas anotações.
- **Ir para um menu que já existe:** uma opção pode levar a outro submenu sem copiar. Mudou lá, muda aqui.
- O Testar mostra o arquivo e diz o que seria guardado na ficha, sem gravar nada.

### Melhorado (conversas, 08/12/2026)

- **Quem é o cliente, no topo da conversa:** quem atende vê na hora se é "Cliente novo" (ou "Cliente novo, veio do anúncio"), quantos atendimentos a pessoa já teve, o último (data e serviços) e o próximo horário marcado. Quem não tem atendimento mas já conversou antes aparece como "Já conversou antes", com a data da primeira conversa. Na lista, as conversas de cliente novo têm a marca "Novo".
- **Ficha do cliente sem sair da conversa:** "Ver cliente" abre a ficha (histórico, anotações, clube, pacotes) por cima da conversa; ao fechar, a conversa continua ali.

### Novo (bot do WhatsApp, 08/12/2026)

- **Menu do bot como fluxo:** em Bot → Respostas → Menu e palavras-chave, o menu aparece desenhado, do jeito que o cliente recebe: balões com as opções numeradas, o que cada opção faz e os submenus logo abaixo. Para editar, basta tocar no balão ou na opção (no celular, abre numa janela). O painel tem o nome, "o que acontece" em cartões com ícone e o texto com as variáveis em botões. Também dá para adicionar, subir, descer e apagar (com desfazer). O que falta arrumar aparece no próprio bloco.
- **Testar daqui:** cada opção abre o Testar já com a conversa até ela.
- **Recomeçar do modelo:** volta ao menu pronto do tipo de negócio, só como rascunho.
- **A lista continua:** "Ver como: Fluxo | Lista" troca a visão. As duas editam o mesmo rascunho.

### Melhorado (cadastro e assistente com IA, 07/12/2026)

- **Cadastro mais curto e com a mesma promessa do botão:** quem vem de "Testar o bot grátis" vê "Teste o bot no seu WhatsApp", não mais "a barbearia está configurada". O título vem com três garantias: sem cartão, dias grátis e no fim você decide se assina. O plano, o ciclo e o cupom viram um resumo ("Depois do teste: Pro, R$ 149,90/mês. Só se você assinar."), e as opções abrem em "Trocar plano" (abrem sozinhas se houver erro). O botão agora diz "Começar teste grátis".
- **Cadastro medido no funil do admin:** novas etapas "Começou a preencher", "Tentou criar a conta" e "Criou a conta", com o mesmo id anônimo da visita. Quem chega direto ao cadastro, por um link de anúncio, também conta em "Foi ao cadastro".
- **Nome e jeito de falar do assistente:** na ficha do negócio, o dono dá um nome ao assistente (ex.: Bia), que se apresenta assim no primeiro aviso e continua dizendo que é um atendimento automático (IA). Além de descontraído e formal, há os tons objetivo e acolhedor.

### Novo (bot do WhatsApp, 07/12/2026)

- **Foto do item no WhatsApp:** em Serviços, cada item pode ter uma foto. Quando o cliente pergunta do item ("tem foto da progressiva?", "quanto custa o corte?"), o bot manda o preço e a foto, com a legenda "Nome: preço". O assistente com IA também pode mandar a foto. Vem ligado e o dono desliga em Bot → Mensagens ("Mandar a foto do item quando o cliente pedir").
- **Sem a Agenda, o preço não oferece marcar:** a resposta do preço de um item não fala mais em MARCAR nem na duração quando o negócio não marca horário pelo WhatsApp.

### Corrigido (revisão de defeitos do bot, 07/12/2026)

- **Resposta igual barrada:** se o cliente pedia o menu, os preços ou o mesmo item duas vezes em 10 minutos, a segunda resposta era descartada pela proteção do número e ele ficava sem nada. Agora só cai como repetida o texto que já saiu depois da última mensagem do cliente (envio em dobro); quem escreve de novo sempre recebe resposta.
- **Foto, figurinha ou áudio na conversa com a IA** (modos "conversando" e "sempre") não vão mais para a IA, que respondia de novo à pergunta anterior.

### Corrigido (assistente com IA no WhatsApp, 07/12/2026)

- **A IA parava de responder quando a conversa começava sem texto** (clique num anúncio, foto ou figurinha): a mensagem vazia ia para a IA e o provedor recusava a conversa inteira por 24 h. Mensagens sem texto agora ficam fora do histórico.
- **O cliente ficava sem resposta quando a IA falhava:** o mesmo aviso "não está disponível" repetido era barrado pela proteção do número. Agora o bot avisa que chamou a equipe e a conversa passa para o atendimento.
- **Sem precisar digitar ASSISTENTE:** o menu diz "escreva sua dúvida do seu jeito, que o nosso assistente automático responde". O que o menu não entende já ia para a IA; só o texto do convite confundia.

### Melhorado (conversão do site, 07/12/2026)

- **Primeira tela no celular:** título direto ("Seu WhatsApp responde sozinho"), "Testar o bot grátis" como ação principal (antes, "Ver os produtos" só descia a página) e a conversa de exemplo logo abaixo. Os botões de teste já levam o cupom da oferta.
- **Faixa da oferta e aviso de cookies menores no celular:** a faixa cabe numa linha. O aviso de cookies virou uma barra baixa e só aparece depois da primeira rolagem ou de 4 s, sem cobrir o botão principal na chegada.
- **Medição das visitas mais fiel:** a entrada é enviada na hora e o resto logo depois; na saída, o envio usa o `sendBeacon`. Antes os eventos saíam em lotes de 5 s, que se perdiam quando o navegador do Instagram fechava. Novo "Quanto tempo ficaram" (10, 30 e 60 s com a página à vista) e a etapa "Ficou 10 s ou mais" no funil do admin.

### Corrigido (documentação e planos, 07/12/2026)

- Bot de WhatsApp: o cadastro mostra também o limite de 3 profissionais por número. As mensagens de limite e de plano errado dizem "Bot de WhatsApp", não "Licença Atendimento".
- Documentação revista (produto, glossário, fluxos, papéis): licenças, Bot de WhatsApp com Agenda adicional, IA opcional e Automações fora do Agenda. Gerados: a Agenda adicional aparece em `planos.md`, e o menu do Bot de WhatsApp em `menu-por-papel.md`.

### Corrigido (planos por produto, 07/12/2026)

- **Cadastro do Bot de WhatsApp:** o plano aparece como "Bot de WhatsApp · R$ 49,90/mês · 1 número de WhatsApp", não mais como "Agenda, 1 unidade, até 2 profissionais". A economia no anual conta só o Bot de WhatsApp. A Agenda aparece como adicional, com o que o bot faz sem ela.
- **Cupom no plano Agenda:** o cadastro avisa que o cupom não vale no Agenda. Antes dizia que valia com as Automações, que deixaram de ser vendidas nesse plano.
- **Site (Planos e perguntas):** "Licença Atendimento" virou Bot de WhatsApp, com o preço tirado da tabela. O site dizia que o bot marcava horário sem a Agenda; agora diz que, para marcar, é preciso somar a Agenda. Também troca "barbeiro" por "profissional" e "WhatsApp da barbearia" por "do negócio" nos textos gerais.
- **Nome do plano em toda parte:** Configurações, Assinatura, troca de negócio, admin (lista, ficha, nova venda, exportação), mensagens da API e descrição da cobrança mostram "Bot de WhatsApp" nas contas desse produto, não "Agenda".

### Corrigido (link de agendamento, 07/12/2026)

- **Horário tomado por outra pessoa:** quando o horário escolhido é ocupado antes de enviar, o link tira a escolha, atualiza a lista sem esse horário e mostra, junto dos horários, o aviso para escolher outro. Antes, "Agendar 14h" continuava ativo depois da recusa.

### Melhorado (Configurações do admin, 07/12/2026)

- **Cinco áreas no lugar de uma página só:** Comercial (preços, cupons, teste grátis), Comunicação (aviso geral, modelos de e-mail, WhatsApp comercial), Financeiro e fiscal (nota fiscal, taxa do clube), Atendimento (respostas prontas) e Integrações (SMTP, IA). Cada área mostra primeiro o que está em vigor; "Nova tabela", "Novo cupom", "Editar SMTP" e "Trocar a chave" abrem sob demanda. No celular, preços e cupons viram cartões, sem rolagem lateral.
- **Aviso geral:** data e hora inteiras, fim antes do início (ou já passado) mostra o erro e desliga "Publicar aviso"; antes de publicar, a confirmação mostra o texto, o período e quantas contas veem.
- **Preço, cupom e taxa validados no campo:** valor em reais ("abc" não passa), anual por mês não passa do mensal, cupom de 1 a 100%, taxa de 0 a 20%. O botão diz o que falta corrigir. A nova tabela mostra o valor atual e o novo, a vigência e quem é afetado antes de salvar. Cupom tem "Criar" e "Editar" separados.
- **Busca do serviço da prefeitura:** por código ("1.05"), o código exato e os subitens vêm primeiro, separados das descrições que só citam o número; o serviço escolhido aparece com código, descrição e o ISS que vai para o Asaas. "Aplicar às assinaturas atuais" diz quantas serão afetadas e pede confirmação.
- **Modelos de e-mail:** variável que o e-mail não preenche aparece na prévia e trava o salvar; as válidas entram no texto com um clique; o teste avisa quando vai a versão salva e não a da prévia.
- **Respostas prontas:** lista com busca e uma resposta aberta por vez.

### Corrigido (reteste após o deploy, 07/12/2026)

- **"Mais ações" da agenda no celular:** escolher uma ação recolhe o menu antes de abrir a janela; tocar fora ou apertar Esc também recolhe. Ao fechar a janela, o foco volta ao "Mais ações", e "Próximo" e "Novo agendamento" ficam livres. Antes, depois da Lista de espera o menu ficava aberto por cima da agenda, e tocar em "Próximo" abria "Bloquear horário".
- **Primeiro teste de notificação:** o Perfil confirma no servidor a inscrição deste aparelho antes de liberar o teste e mostra separado a permissão do navegador e a inscrição. O teste vai só para este aparelho; se o servidor não o tiver, a inscrição é refeita e o teste é repetido sozinho. Novo botão "Refazer a inscrição". A inscrição passou a usar o app já instalado no aparelho.
- **Planos para outros negócios:** "Site do negócio" e "Avisos no WhatsApp do negócio" no plano Agenda.

### Melhorado (Ajuda, 07/12/2026)

- **Assistente com IA:** artigo novo e resposta frequente corrigida. O bot responde pelo menu, e o assistente é opcional: quando entra e onde ver se está ligado.
- **Artigos novos:** pacote de sessões (venda, uso e devolução), ficha por link, turmas, check-in, conversa passada para uma pessoa, e atraso, cancelamento e exportação dos dados (o que bloqueia, o que apaga e quando).
- **Artigos revistos:** comanda de R$ 0,00 coberta pelo clube ou pacote, caixa aberto e comissão sobre a tabela; "Mover horário" e o aviso que depende do WhatsApp conectado; "Sem preferência" no link; teste de notificação e permissão bloqueada.
- **Ajuda do seu negócio:** só aparecem os artigos das telas que a conta tem (sem Comandas na Licença Atendimento, sem Pacotes sem a função), também na busca rápida. Comissões e Ficha do profissional ganharam "Ir para a tela" de cada papel, e os exemplos deixaram de falar em pomada e sobrancelha.

### Corrigido (auditoria consolidada, 06/12/2026)

- **Fechar duas vezes conta uma vez só:** dois cliques em "Fechar" (ou repetir depois de uma falha de rede) deixam uma comanda fechada e um uso do clube ou do pacote; o segundo pedido é recusado sem mexer em nada. Vale também para cancelar e reabrir.
- **Faixa de horário da IA igual à Agenda:** "das 14h às 16h" oferece de 14h a 15h45 (8 horários); 16h ficava de fora na Agenda e entrava na IA.
- **Ficha do cliente que não abre:** em vez de só "Cliente não encontrado", a ficha confere se a sessão mudou de negócio (e recarrega no certo), atualiza a lista e pede para procurar de novo antes de cadastrar outro.
- **Oferta de lançamento em Planos:** o aviso mostra o preço que fica com o desconto (ex.: "R$ 104,93/mês em vez de R$ 149,90") e o preço cheio aparece riscado.
- **Teclado nas janelas:** fechar com Esc devolve o foco ao botão que abriu (ex.: "Novo agendamento"); o Tab continua dentro da janela.
- **Site novo de salão, estética, unhas e tatuagem:** os textos iniciais deixaram de falar em corte e barba.
- **Admin:** a busca de contas sem resultado explica que procura pelo nome do negócio e como voltar a ver todas.

### Corrigido (Clube, 06/12/2026)

- **Comanda de R$ 0,00 coberta pelo clube ou pelo pacote fecha sem pagamento:** em "Receber e fechar", o "Continuar" ficava desabilitado porque a tela pedia uma forma de pagamento com valor. Agora a tela diz "Nada a receber" e fecha; o uso do clube ou a sessão do pacote contam uma vez e a comissão sai sobre a tabela.

### Corrigido (reteste de ponta a ponta, 06/12/2026)

- **Negócio trocado em outra aba:** as outras abas recarregam já no negócio novo. Antes, a lista continuava a do negócio anterior, e abrir um cadastro dava "Cliente não encontrado".
- **Tela de erro também na raiz do painel:** uma falha no carregamento (como logo depois de uma atualização) mostra a tela do sistema, com recarga automática, no lugar de "This page couldn't load".
- **"Barbeiro" fixo em outros negócios:** a nova comanda, o novo agendamento, mover horário, bloqueios e lista de espera usam o nome do profissional do segmento (ex.: "Manicure"); nas avaliações, a nota do negócio deixou de se chamar "Barbearia"; no editor do site, o bloco "Barbeiros" virou "Equipe". O conferidor de textos fixos passou a pegar palavra sozinha com maiúscula.

### Melhorado (reteste por segmento, 06/12/2026)

- **Oferta de outro plano** (ex.: Comandas no plano Agenda): mostra o que o plano atual já tem e diz qual plano libera a tela ("Mudar para o Básico").
- **Pacotes e Clube conferidos de ponta a ponta:** os testes automáticos comprovam que a sessão sai uma vez só, volta quando a comanda é cancelada e não sai de novo quando a comanda é reaberta e fechada outra vez.

### Corrigido (reteste dos seis tipos de negócio, 06/12/2026)

- **Pacotes:** os exemplos da tela vazia e do campo "Nome" seguem o tipo de negócio (unhas: "4 manutenções de unha por R$ 240" e "Ex.: 4 manutenções"); antes, todo negócio via "drenagem".
- **Tela que não abre logo depois de uma atualização do sistema:** o painel recarrega sozinho uma vez e carrega a versão nova. Nos outros erros, aparece "Esta tela não abriu" com "Tentar de novo" no lugar da mensagem genérica do navegador.

### Adicionado (o que pede ação e retorno por serviço, 06/12/2026)

- **"Precisa de você agora" no Início** ganhou dois avisos: os horários de hoje que o cliente ainda não confirmou e as vagas livres de hoje daqui em diante. Quando há gente na lista de espera, o aviso das vagas sugere oferecer o horário a ela.
- **Retorno por serviço:** no cadastro de serviço, "Convidar a voltar depois de (dias)" (ex.: manutenção de unhas a cada 21 dias). Se o cliente fez esse serviço na última visita, o convite de retorno e a lista "Para recuperar" usam esse prazo. Vazio, continua valendo o tempo de costume de cada cliente.

### Corrigido (agendamento pelo WhatsApp, auditoria de 06/12/2026)

- **A IA não nega mais horário que a Agenda mostra livre:** quando o cliente pede um período ("das 14h às 16h", "de tarde"), a IA consulta só esse período; antes ela via apenas os primeiros horários do dia e dizia que a tarde estava cheia. Ela só diz que não há vaga depois de uma consulta completa; se a consulta falhar, diz que não conseguiu consultar.
- **Confirmação com o jeito de remarcar ou cancelar:** depois de marcar ou remarcar pela IA, o cliente recebe o resumo do horário com o link para remarcar ou cancelar (ou, sem link, "responda MEUS HORÁRIOS"). A confirmação de remarcação pelo menu também passou a trazer essa linha.
- **"Sem preferência" com regra fixa:** quando mais de um profissional está livre no horário, fica com quem tem menos atendimentos marcados no dia (empate: sempre a mesma ordem), no bot, na IA e no link de agendamento. Se o profissional mostrado foi ocupado enquanto o cliente confirmava, o horário passa para outro livre na mesma hora.
- **Histórico de mensagens do cliente:** as mensagens enviadas aparecem como "Equipe" (quem respondeu pelo painel ou pelo celular) ou "Bot" (automáticas), no lugar de "Barbearia".

### Adicionado (assistente com IA, 06/12/2026)

- **Ficha do negócio:** antes de ligar o assistente, o dono conta o que o negócio faz, o jeito de falar, as perguntas que os clientes sempre fazem (com a resposta), as regras da casa e o que a IA nunca deve prometer. Sem o "o que o negócio faz", o assistente não liga. O recado virou "Observações".
- **A IA sabe mais sem o dono digitar:** o tipo de negócio, as respostas do menu do bot e a descrição de cada serviço (campo novo, opcional, no cadastro de serviços).
- **Sem a Agenda,** a IA não tenta marcar horário: fala de preços e chama a equipe.
- **Teste antes de ligar:** a ficha sugere 3 perguntas para testar como cliente, com o atalho para Bot → Testar.

### Corrigido (assistente com IA, 06/12/2026)

- **O assistente com IA não respondia** ("O assistente não está disponível agora" mesmo com a chave testada; no modo em que só a IA responde, o cliente ficava sem resposta): as ferramentas de ver horários e marcar mandavam à Anthropic um limite de lista que ela não aceita. Agora vão só as regras aceitas, e o tamanho da lista continua conferido antes de executar.
- **Causa visível:** quando a Anthropic recusa o pedido, o painel mostra o aviso com a resposta dela e o registro do servidor guarda o motivo (antes aparecia só "não respondeu").
- **Testar a chave da IA** (administração, créditos) manda as ferramentas do bot, como na conversa: um pedido que a Anthropic recusaria aparece no teste, não no cliente.
- **Saudação sem endereço:** a unidade sem endereço não mostra mais "Estamos em."; a frase sai inteira.

### Mudado (conta só para consulta e créditos de IA, 06/12/2026)

- **Conta só para consulta** (teste grátis vencido sem pagamento, fatura vencida há mais de 5 dias, conta suspensa ou cancelada): o bot do WhatsApp para de responder, as mensagens automáticas (lembretes, retorno, aniversário, avisos) não saem e a IA não entra. A mensagem que a equipe escreve na conversa continua saindo. O aviso no painel diz isso.
- **E-mail ao dono quando a conta para:** no dia seguinte ao fim do teste sem pagamento e no dia em que a fatura vencida passa dos 5 dias de tolerância, o dono recebe "A {conta} está só para consulta: o bot do WhatsApp parou", com o que deixou de funcionar e o botão para a assinatura. O texto pode ser editado em /admin → Configurações → Modelos de e-mail.
- **Créditos de IA a partir de R$ 5:** pacote novo para experimentar o assistente (rende cerca de 2 mil respostas), ao lado dos de R$ 20, R$ 50 e R$ 100.
- **IA com os créditos do Pente Fino:** só responde com saldo de pelo menos R$ 0,50, para a última resposta nunca passar do que foi pago.

### Corrigido (licença Bot de WhatsApp, 06/12/2026)

- **Automações e assistente com IA:** salvar retorno, aniversário, aviso do clube e o assistente dava "vem com as Automações... Seu plano é o Agenda", embora a licença já inclua as Automações. A rotina diária de retorno e aniversário também não rodava para essa licença.
- **Assinatura:** o plano aparece como "Bot de WhatsApp", não mais "Agenda".

### Corrigido (reteste de 05/12/2026)

- **Início da licença Bot sem Agenda:** mostra o WhatsApp (conectado ou não), quem espera atendente, as conversas de hoje e o que dá para fazer; a Agenda aparece só como adicional, com o preço. Antes mostrava calendário e "Agenda ocupada".
- **Diálogos:** o Shift+Tab no Fechar não sai mais da janela em nenhuma largura de tela.
- **Agenda sem ninguém para atender:** o botão vira "Cadastrar a equipe", em vez de abrir um formulário que não dá para concluir.
- **Textos por segmento:** as sugestões de categoria e o exemplo de combo do cadastro de serviço e do assistente com IA seguem o tipo de negócio (unhas: "mão + pé"); o link do horário oferece falar com o nome do negócio; "Abrir outro negócio" fala de todos os negócios e do desconto em cada um a mais.

### Corrigido (WhatsApp, 05/12/2026)

- **Desconectar e conectar com a sessão quebrada:** o "sair da sessão" falhava no serviço do WhatsApp e o painel mostrava "O serviço do WhatsApp não respondeu". Agora a sessão é apagada mesmo assim e o Conectar mostra o QR Code.
- **Sessão encerrada pelo celular que o serviço do WhatsApp não solta:** se ele não apagar a sessão antiga, a unidade passa a usar uma sessão nova; o Conectar mostra o QR Code em vez de voltar "conectado" ao mesmo número.

### Corrigido (testes da conta de QA, 05/12/2026)

- **WhatsApp travado em "conectado":** desconectar agora apaga a sessão no serviço do WhatsApp, e conectar depois de uma queda começa uma sessão nova com QR Code (antes voltava "conectado" sem QR e nada saía).
- **Painel e conversas dizem a mesma coisa:** envio que falha porque a sessão caiu marca o número como desconectado (com o aviso de queda). A tela Bot mostra quando o estado foi conferido e avisa se as mensagens não estão saindo.
- **Situação de cada mensagem:** o histórico mostra "na fila para enviar", "enviada", "falha no envio" ou "não enviada", com o motivo (por exemplo, "O WhatsApp da unidade estava desconectado").
- **Atalho do 0 no bot:** vai numa linha à parte ("Digite 0 para escolher o horário", "Digite 0 para voltar ao menu"...), porque o WhatsApp mostrava o "0." como o próximo número da lista.
- **Novo agendamento** abre no dia que está na agenda, e não sempre em hoje.
- **Telas de outros planos:** abertas pelo endereço, o menu diz que é a apresentação das telas de outros planos e marca a tela aberta.

### Corrigido (auditoria do site de 04/12/2026)

- **Diálogos prendem o foco:** com o teclado, o Tab não sai mais do Novo agendamento (nem dos outros diálogos); do último campo volta ao primeiro, e o leitor de tela entende que é uma janela modal.
- **Planos com o preço da promoção:** enquanto a oferta vale, cada plano mostra o valor com o cupom ao lado do preço cheio, e a calculadora de unidades explica que o desconto vale sobre o total, também no anual e nas unidades extras.
- **Admin → Contas:** busca sem resultado mostra "Nenhuma conta corresponde à busca e aos filtros" e o botão "Limpar busca e filtros"; no celular, a tabela é uma região de rolagem identificada, com a dica de arrastar.

### Corrigido (financeiro)

- **Porcentagem dos custos com faturamento baixo:** com menos de R$ 500 de faturamento (ou acima de 200%), o Financeiro e os Resultados mostram os custos em reais, em vez de porcentagens como 17.182,9%.

### Mudado (site)

- **"Ver tudo do sistema"** leva à página Recursos, que agora começa pelas telas do sistema em slides, tem os itens novos do bot (pedido e orçamento, assistente com IA opcional) e o título geral.
- **Comparações:** entram Avec e Cash Barber (só o que a página oficial de cada um diz, conferido em 04/12/2026). As linhas de nota fiscal e de app nas lojas saíram das tabelas.
- Os textos do site que diziam "sem inteligência artificial" foram atualizados: o menu continua o caminho principal e o assistente com IA é opcional.

### Mudado (pedidos de 04/12/2026 e auditoria funcional)

- **Avisos num painel:** o sino abre os avisos por cima da tela, como o chat do suporte, sem ir para outra página.
- **Trocar de negócio:** a tela de carregamento tem a cara do sistema e diz para qual negócio está indo; na lista, cada negócio mostra o produto e o plano (três "teste" não ficam mais iguais).
- **Administração → Contas:** os negócios do mesmo dono numa linha só; "+ N negócios do mesmo dono" abre os outros, cada um com a ficha. A lista ficou mais rápida. No filtro da Auditoria, nomes repetidos mostram produto, plano e data.
- **Sessão do admin expirada:** a tela avisa e pede para entrar de novo; depois do login, volta para a mesma aba.
- **Simulador do bot:** depois de ATENDENTE, mandar MENU volta ao menu e o cliente segue (como no WhatsApp, enquanto ninguém assumiu). O teste abre no menu publicado e explica o rascunho vazio; os atalhos de resposta mostram só o número (a lista já está na mensagem).
- **Bot com várias unidades:** o painel mostra o que cada unidade precisa para o bot atender, com o atalho para resolver.
- **Miniatura dos links:** a prévia da página inicial no WhatsApp e nas redes mostra a proposta nova (bot para qualquer negócio e o sistema completo); a de barbearia ficou na página /barbearia. A página de Planos mostra o Bot de WhatsApp antes dos sistemas.

### Mudado (site)

- **Vídeo novo na página inicial:** cerca de 50 s mostrando o bot de WhatsApp para qualquer negócio (a conversa, o menu, as conversas, o preço e a Agenda adicional) e o sistema completo para barbearia e beleza, com as telas atuais (topo de abas). As fotos do slideshow da página também foram refeitas com o topo novo.
- **Política de privacidade:** seção nova sobre o assistente com IA (opcional): o que vai para a Anthropic e o que não vai (o telefone do cliente não vai), sem uso para treinar modelos, chave própria ou créditos.

### Mudado (painel no computador)

- **Menu em abas no topo:** no computador, os mesmos grupos do celular (Lançar o dia, Atendimento, Financeiro, Relatórios, Configurações) viram abas grandes no alto, e as telas do grupo aparecem logo abaixo. A barra lateral saiu e a tela ficou mais larga. Telas de outros planos ficam na aba "Em outros planos", com cadeado.
- **Troca de negócio no nome do negócio:** clique no nome, no alto, para ver os outros negócios do mesmo login e "Abrir outro negócio" (antes, essa lista ocupava a barra lateral). Perfil, tema, ajuda e sair ficam no seu nome, à direita.
- **Identidade de cada modelo no topo:** faixa na cor do negócio; barbearia e tatuagem com abas em letra condensada, salão e unhas em pílulas, academia com a aba cheia na cor.

### Corrigido (administração)

- **Negócios do mesmo dono agrupados de verdade:** a lista de contas e a ficha da conta não juntavam as contas abertas com "Abrir outro negócio" (a consulta da administração não conseguia comparar o e-mail do dono). Agora aparecem juntas, com "Outro negócio de..." na lista e os outros negócios no alto da ficha.

### Corrigido (relatório de testes em produção, parte 2)

- **Cada unidade diz o que falta para atender:** em Configurações → Unidades, cada unidade mostra "Pronta para atender" ou os passos que faltam (serviços com preço, profissional, horário, link de agendamento, WhatsApp), cada um com o atalho para resolver.
- **Copiar preços de outra unidade:** em Serviços, a unidade com serviço sem preço mostra quantos estão sem preço e a opção de copiar serviços e preços de outra unidade (antes, só aparecia com a unidade vazia).
- **Mudar de plano:** enquanto calcula o preço do plano novo, a tela diz "Calculando…"; se não der, mostra o motivo e "Tentar de novo" (antes, ficava sem nada, como no Agenda → Premium do relatório).
- **"O cliente não veio"** ao cancelar uma comanda começa sempre desmarcado.

### Mudado (site)

- **Página inicial como vitrine dos produtos:** a abertura fala de atendimento no WhatsApp para qualquer negócio, com os cartões do Bot de WhatsApp (R$ 49,90 por número, Agenda por mais R$ 10), do sistema para barbearia e do sistema para beleza, estética e tatuagem. As telas do sistema aparecem em cartões que deslizam (slideshow), com fotos novas do bot e das conversas. O conteúdo de barbearia de antes está em `/barbearia`.
- A prévia do link (WhatsApp e redes) deixou de falar só de barbearia.

### Mudado (painel no computador e administração)

- **Menu do computador em grupos, como no celular:** Lançar o dia, Atendimento, Financeiro, Relatórios e Configurações abrem e fecham; o grupo da tela atual começa aberto e o que você abrir fica lembrado. Com Atendimento fechado, o número de quem espera atendente aparece no grupo.
- **Administração → Contas:** os negócios do mesmo dono ("Abrir outro negócio", mesmo login) aparecem juntos, embaixo do primeiro, com "Outro negócio de...". Na ficha da conta, os outros negócios do mesmo dono aparecem no alto, com link direto.
- **Ficha da conta → Ações:** as ações viram uma lista em dois grupos (Cobrança e plano; Conta), cada uma com como está hoje; só a escolhida abre o formulário.

### Corrigido (palavras do segmento)

- "Cadeiras" virou "profissionais ao mesmo tempo" em Configurações, na configuração inicial e na ocupação; na recepção, "Na cadeira" virou "Em atendimento".
- Conta que muda de produto pela administração (ou contrata/cancela a Agenda do bot) recebe o menu do bot e as mensagens prontas no vocabulário novo, se ninguém editou. Antes, ficava "barbeiro" num negócio que não é barbearia.
- Os avisos prontos de retorno e aniversário deixaram de falar como barbearia ("último corte", "ficar no grau") para todo negócio; o site pronto de quem não é barbearia não fala mais de corte e barba; o 💈 saiu do resumo do agendamento pela conversa.
- Fora do horário, o bot não promete "agendar a qualquer hora" quando a unidade não tem link nem agendamento pela conversa.

### Corrigido (menus seguem o plano)

- **Bot, Conversas do bot e Clube** só aparecem no menu no plano que os traz (Pro em diante; no Básico, Bot e Conversas com as Automações). Nos outros, ficam no grupo "Em outros planos" com cadeado e, ao abrir, mostram o que fazem e em que plano estão, sem abrir formulário.
- A tela de convite diz o plano certo ("Faz parte do plano Pro"), não sempre o Básico; experimentar 7 dias continua só para as telas do Básico.
- A **Lista de espera** da agenda só aparece com o recurso; a coluna **Margem** dos produtos, só no plano com o lucro real (Premium).
- Responder, assumir e devolver conversas passam a ser conferidos pelo plano também no servidor.

### Mudado (bot de WhatsApp para qualquer negócio)

- **O bot de WhatsApp serve a qualquer negócio**, não só a quem marca horário. A conta nova recebe um menu geral: "Produtos e preços", "Fazer um pedido ou orçamento" (vai direto para a equipe), "Endereço e horário" e "Falar com um atendente". Continua R$ 49,90 por número.
- **Agenda adicional (R$ 10/mês):** quem quer que o cliente marque horário contrata a Agenda em Configurações → Assinatura. Sem ela, o bot não oferece "Agendar" e o link de agendamento não abre. Quem já tinha o bot continua com a Agenda, sem pagar a mais.
- **Serviços e Equipe opcionais:** no bot sem a Agenda, essas telas saem do menu; dá para ligar em Configurações → Funções.
- "Agendar" numa unidade que ainda não marca horário agora responde "Ainda não dá para marcar horário por aqui", em vez de mandar para a fila do atendente como se o cliente tivesse pedido.

### Adicionado (administração)

- **Chave da IA no admin:** em Administração → Configurações, a seção "IA do bot (créditos)" recebe a chave da API da Anthropic, guarda cifrada e testa na hora ("A chave funciona", "chave recusada" ou "conta sem crédito"). Vale na mesma hora para o bot, sem reiniciar o servidor; sem chave aqui, continua valendo a do `.env`.

### Corrigido (relatório de testes em produção)

- **Um número de WhatsApp, um lugar só:** ler o QR Code com um número que já está conectado em outra unidade ou em outro negócio não conecta mais (antes as conversas apareciam nos dois). A conexão nova é desfeita na hora e a tela avisa: "Este número já está conectado em outro lugar do Pente Fino. Desconecte lá primeiro ou use outro número."

### Corrigido (conectar o WhatsApp)

- **QR Code que expira:** se ninguém lê o QR a tempo, a tela gera outro sozinha (até 4 vezes) e avisa "O QR Code expirou e já geramos outro". Depois disso, pede com calma para gerar outro com o celular na mão, no botão "Gerar outro QR Code". Antes, a tela parava sem QR e às vezes mostrava "a conexão caiu" com a data de uma queda antiga.
- Um tropeço passageiro do serviço do WhatsApp com o QR na tela vira "Tentando de novo…", sem alarme.

### Adicionado (implantação guiada)

- **Modo implantação:** quem acabou de contratar vê, no alto de toda tela, o próximo passo para atender hoje ("Para atender hoje: passo 2 de 4 · Cadastrar os barbeiros") com o botão "Fazer agora". Na tela do passo, a faixa explica o que fazer ali e quando fica pronto; o passo se marca sozinho e aparece "Feito!". São quatro passos: serviços com preço, equipe, WhatsApp e o primeiro horário.
- **Roteiro do primeiro dia:** ao terminar, o sistema mostra como usar no dia a dia: abrir o caixa, atender pela agenda, fechar a comanda e fechar o caixa.
- Os passos seguintes (convidar a equipe, meta, avisos...) continuam no cartão do Início e aparecem na tela de cada um, sem faixa nas outras.

### Adicionado (assistente com IA)

- **Recado para o assistente:** no painel do assistente, o dono escreve em poucas frases o jeito do negócio ("sempre ofereça o combo corte + barba", "não atendemos criança") e o assistente segue nas conversas. O recado nunca passa por cima das regras de segurança.

### Mudado (assistente com IA mais fácil de configurar)

- **Painel em perguntas simples:** usar ou não, quando ele responde (só quando o bot não entender, também quando o cliente pedir, ou sempre, no lugar do menu), em que horário (a qualquer hora, só fora ou só dentro do horário de funcionamento), quem paga e até quanto gastar. No topo, uma frase resume como vai ficar antes de salvar, e cada opção de "quando" mostra quanto deve custar pelo movimento da conta.

### Corrigido (assistente com IA)

- **Chave recusada ou conta da Anthropic sem crédito:** o bot volta ao menu e o dono e o gestor recebem um aviso na central dizendo o que fazer (antes, a falha ficava silenciosa).

### Adicionado (assistente com IA no bot, opcional)

- **Assistente com IA** em Bot → Respostas, desligado por padrão e só nos planos em que o bot responde sozinho: entra quando o bot não entende a mensagem (no lugar do "não entendi") e quando o cliente responde ASSISTENTE para conversar do jeito dele. Ele vê serviços e horários, marca, remarca e cancela só os horários de quem está conversando, e passa para a equipe quando não sabe. Na primeira resposta, o cliente vê que fala com uma IA e como voltar ao menu.
- **Quem paga:** a chave própria da Anthropic (guardada protegida; a barbearia paga direto a ela) ou os créditos do Pente Fino, comprados na mesma tela por Pix, boleto ou cartão.
- **Gasto sob controle:** limite do mês escolhido pelo dono, avisos na central em 50%, 80% e 100%, e a volta ao menu de sempre quando o limite ou o saldo acaba. Antes de ligar, a tela mostra quanto deve custar pelo volume de mensagens da própria conta.

### Adicionado e corrigido (bot de resposta automática, segunda rodada)

- **O cliente avisa que vai atrasar:** "vou atrasar uns 10 minutos", "tô chegando" ou "estou a caminho", com horário perto, recebem "Avisei a equipe…" com a tolerância, e a agenda e a tela Hoje do profissional mostram "A caminho · 10 min" no horário.
- **"Quero marcar com o Bruno sábado" e "tem vaga hoje?":** o bot guarda o profissional e o dia ditos e, depois do serviço, vai direto aos horários desse dia com esse profissional.
- **Dia escrito fora da lista:** "16/12" no passo do dia vale mesmo quando o dia não está entre os primeiros da lista.
- "Horários livres **no** sábado" (era "na sábado").

### Corrigido (bot de resposta automática, testado de ponta a ponta)

- **O bot não fica mais mudo:** no terceiro "não entendi" seguido, ele avisa que vai chamar alguém da equipe e passa a conversa para a recepção (com o aviso de cliente esperando). Antes, simplesmente parava de responder.
- **Mensagens na ordem:** o convite para receber lembretes vem no fim da resposta, não no meio do agendamento, e a frase "Para agendar, escolha… por aqui:" saiu da conversa (ela era para vir antes do link).
- **"sair" no meio do agendamento** só para o agendamento; para deixar de receber lembretes, o cliente responde SAIR de novo.
- **Entende mais do jeito que o cliente escreve:** "amanhã de tarde" mostra os horários a partir das 12h ("de manhã" e "à noite" também); só o nome do serviço ("corte", "quero fazer a barba") já começa o agendamento; na lista, "hoje", "sexta" ou "17h" valem como o número; "vocês abrem domingo?" responde o endereço e o horário.
- **Depois de marcar**, "obrigado" ou "ok" não trazem o menu inteiro de volta.
- **Combo repetido:** escolhidos Barba e Corte, o bot não oferece mais o "Corte + Barba" para somar (e, com o combo, tira Corte e Barba sozinhos).

### Adicionado (academia: plano de acesso e check-in)

- **Check-in na entrada** (função "Check-in", padrão de academia e personal; qualquer conta liga em Configurações → Funções): a recepção procura o aluno e toca em "Fazer check-in". A tela mostra quem entrou hoje e quantas entradas restam no mês.
- **Plano de acesso no Clube:** o tipo "Acesso (check-in)" é a mensalidade que dá entrada, sem serviços na comanda, com limite opcional de entradas por mês.
- **O aluno faz o próprio check-in:** em Check-in → "QR do balcão", o dono baixa o QR da unidade para imprimir e colar na recepção. O aluno aponta a câmera, digita o celular do cadastro e entra, com a mesma conferência do plano; o celular fica guardado no aparelho para a próxima vez.
- **Frequência do aluno:** na ficha do cliente, as entradas dos últimos 30 dias, a média por semana e as últimas 8 semanas. O aluno que parou de vir aparece em Clientes → "Para recuperar" e no "clientes em risco" dos Resultados.
- **Turmas** (função "Turmas", padrão da academia): cadastro com dias, horário, instrutor e vagas; em "Aulas do dia", a recepção reserva a vaga (também de quem chega para aula experimental), tira e marca na lista quem veio e quem faltou. Cada turma mostra a presença dos últimos 30 dias.
- **O aluno reserva pelo link:** em Turmas → "Copiar link para os alunos", o link da unidade vai pelo WhatsApp; o aluno digita o celular, vê as aulas dos próximos 7 dias com as vagas e reserva ou cancela (com o plano em dia).
- **Mensalidade vencida:** em Configurações → Funções, o dono escolhe quantos dias de tolerância o aluno ainda entra depois do vencimento (padrão: nenhum). Na tolerância, a recepção vê o aviso para cobrar e o aluno, no QR, o pedido para acertar. Todo dia, a central de avisos lista os alunos com a mensalidade vencida.
- **Liberar com motivo:** sem plano, com a mensalidade vencida ou sem entradas sobrando, a entrada é recusada com o motivo, e o balcão pode liberar contando por quê (por exemplo, aula experimental). Fica registrado.

### Mudado (telas do dia a dia mais simples no celular)

- **Unidade da tela em uma linha:** com "Todas as unidades" no topo, Agenda, Comandas e Caixa mostram "Nesta tela: [Centro] [Jardins]" no lugar do campo grande com explicação.
- **Uma ação principal por tela:** na Agenda, "Novo agendamento"; em Comandas, "Abrir comanda". As outras ações (lista de espera, bloquear horário, modo recepção e impressão) ficam discretas no computador e em "Mais ações" no celular.
- **Clientes no celular:** uma lista com o nome, o telefone, as visitas e a última visita; tocar abre a ficha.
- **Menos avisos no alto:** o convite "Instale o Pente Fino no celular" aparece só na tela de entrada e no Perfil, e não mais em cima de todas as telas.
- **Baixar arquivos numa linha:** em Resultados do mês e no Financeiro, PDF e planilha viram links discretos numa linha só.
- **Tela vazia leva ao próximo passo:** Agenda sem equipe ganha "Ir para Equipe"; Lançamento rápido sem serviço com preço, "Ir para Serviços"; a comparação de unidades sem unidade ativa, "Ir para Configurações" (só para quem tem a tela).

### Mudado (primeiros passos por tipo de negócio)

- **Primeiros passos do Início conforme o negócio:** na Licença Atendimento saem "Fechar a primeira comanda" e "Definir a meta do mês"; com a ficha e anamnese ligada entra "Montar a ficha do cliente"; com pacotes, "Cadastrar o primeiro pacote".

### Adicionado (saúde dos clientes)

- **Saúde dos clientes** (Resultados do mês → Visão geral): quantos clientes voltam no prazo, a taxa de faltas, quem está sumindo e quanto o clube rende por mês. Cada cartão diz o que o número significa e, quando pede atenção, o que fazer ("Ligar o lembrete de retorno", "Ver quem sumiu").
- **"Ver quem sumiu"** abre direto a aba Para recuperar da tela Clientes.

### Adicionado (fluxo de caixa)

- **Fluxo de caixa dos próximos 3 meses** (Financeiro → Fluxo de caixa): quanto deve entrar, as comissões, as despesas já lançadas (com as parcelas) e as fixas e salários que ainda vão entrar, a sobra de cada mês e o total somando os meses. Avisa se algum mês fecha no vermelho e mostra a reserva sugerida: um mês de custo fixo.

### Adicionado (despesa parcelada)

- **Despesa parcelada** (Financeiro → Nova despesa → Parcelas): digite o valor total e em quantas vezes (até 36). Cada mês recebe a sua parcela, com "(1/3)", "(2/3)"… na descrição e o vencimento no mesmo dia do mês seguinte. A divisão fecha nos centavos.

### Adicionado (caixa conferido)

- **Fechar o caixa conferindo Pix e cartão:** além do dinheiro da gaveta, dá para digitar o total que o banco (Pix) e a maquininha (débito e crédito) mostram. Cada um diz na hora se bateu, quanto falta ou quanto sobra, antes de fechar.
- **O aviso de caixa com diferença cita a forma que não bateu** ("a gaveta bateu. Pix: faltam R$ 15,00"). A conferência fica guardada no caixa do dia e aparece depois de fechado; reabrir o caixa descarta a conferência.

### Adicionado (lançamento rápido)

- **Lançamento rápido** (Lançar o dia, para o balcão): toque no + de cada serviço feito, escolha quem atendeu e a forma de pagamento e lance tudo de uma vez. Cada atendimento vira uma comanda fechada sem cliente, com a comissão e o caixa do dia certos. Para lançar com o nome do cliente, continua a tela Comandas.

### Adicionado (logo do negócio)

- **Logo do negócio no topo do menu:** em Configurações, o dono envia (ou troca, ou tira) a logo. Ela aparece no topo do menu, no computador e no celular, para toda a equipe. Sem logo, fica a inicial na cor do tipo de negócio.

### Mudado (menu em bolinhas e o visual de cada negócio)

- **Menu em bolinhas:** as telas ficam agrupadas por assunto (dono e gestor: Lançar o dia, Atendimento, Financeiro, Relatórios e Configurações; recepção: Lançar o dia e Atendimento; profissional: Meu dia, Minha comissão e Minha meta). No celular, a barra de baixo mostra as bolinhas e cada uma abre as telas dela; perfil, tema e "Sair" ficam no botão "Sua conta" do topo. Os endereços continuam os mesmos, e um aviso "Menu novo" aparece na primeira vez.
- **Cada tipo de negócio com o seu visual:** a cor de destaque e a forma do menu mudam (barbearia em amarelo, salão em rosa, unhas em coral, estética em verde-água, tatuagem em vermelho, academia em laranja).
- **O seu negócio no topo do menu:** a inicial na cor do negócio e o nome, no lugar da marca Pente Fino.

### Adicionado (mentoria: alertas)

- **Alertas da mentoria na central de avisos** (dono e gestor), conferidos toda segunda de manhã: serviço no prejuízo, plano do clube arriscado com o uso real dos assinantes e despesa que subiu 3 meses seguidos (com os valores). Cada um chega no máximo uma vez por mês e leva direto à Mentoria ou ao Financeiro.

### Adicionado (mentoria: e se eu…?)

- **"E se eu…?"** (Mentoria): escolha aumentar o preço, contratar alguém, mudar a comissão ou dar desconto, ajuste os números e veja o lucro de um mês como o passado antes e depois, com a conta linha a linha. Ao contratar, mostra quantos atendimentos a pessoa precisa fazer para se pagar.

### Adicionado (mentoria: meu clube dá lucro?)

- **"Meu clube dá lucro?"** (Mentoria): um simulador por plano. Parte do uso real dos assinantes nos últimos 3 meses e do custo real de cada atendimento (tempo, comissão e produto). Mostra quanto entra, quanto custa, quanto sobra por mês e com quantos atendimentos por assinante a mensalidade empata.
- **Risco em uma frase:** seguro, atenção ou arriscado, com a explicação ("cada assinante usa 4 vezes, mas a mensalidade só paga 3"). Mude a mensalidade, os assinantes ou o uso e veja na hora.

### Adicionado (mentoria financeira: quanto cobrar)

- **Mentoria** (menu Gestão, dono e gestor): as contas que respondem às dúvidas do dono, sempre com a conta aberta. Primeira pergunta: **"Quanto cobrar?"**.
- **Custo da sua hora:** as despesas fixas e de manutenção (média dos últimos 3 meses, com os salários) divididas pelas horas de trabalho da equipe no mês. Se falta lançar despesa ou horário, a tela diz o que e leva até lá.
- **Preço de cada serviço:** custo real (tempo + comissão + produto), quanto sobra hoje, o preço que só empata e o preço para sobrar a margem que você escolher. Os mais vendidos aparecem primeiro, e cada um tem a situação: no prejuízo, abaixo da margem ou saudável.

### Adicionado (fotos de antes e depois)

- **Fotos de antes e depois na ficha do cliente** (função "Fotos de antes e depois", em Configurações → Funções; já vem na estética e na tatuagem): quem atende tira ou escolhe a foto pelo celular, marca se é antes, depois ou outra, e ela fica guardada.
- **Protegidas:** as fotos ficam cifradas no servidor, sem os dados da câmera (como a localização), e nunca têm endereço público. Só o dono e quem ele liberou em Fichas veem; abrir a foto fica registrado. Apagar os dados do cliente apaga as fotos.

### Adicionado (termo de consentimento)

- **Termo de consentimento na ficha:** o dono escreve o termo no modelo da ficha (estética e tatuagem já vêm com um rascunho). Quem responde, pelo link ou na recepção, precisa marcar "Li e concordo".
- **Prova do aceite:** a ficha guarda o texto aceito, a data e a hora e um código do texto (SHA-256). Mudar o termo depois não muda o que o cliente já aceitou. Aparece ao abrir a ficha e no arquivo "Dados do cliente".
- **Projeção do mês soma os pacotes já recebidos** (como as mensalidades do clube), e os indicadores do mês ficaram mais rápidos na rede com várias unidades.

### Adicionado (ficha no agendamento)

- **A ficha vai junto quando marcam:** pelo bot, a confirmação do horário traz o link da ficha; pelo site, a tela de "horário marcado" mostra "Responder agora". Só quando o serviço pede ficha e o cliente ainda não respondeu no último ano; o link ainda válido é reaproveitado.
- **"Dados do cliente" (LGPD) traz as fichas** com as perguntas e respostas, e a exportação fica no registro de quem viu.

### Adicionado (ficha e anamnese)

- **Fichas** (função "Ficha e anamnese", em Configurações → Funções; já vem na estética): o dono monta as perguntas (sim ou não, texto ou opções) e diz quais serviços pedem a ficha.
- **Fichas prontas por tipo de negócio:** estética, tatuagem, unhas, salão e barbearia já têm as perguntas de sempre; é escolher, ajustar e salvar. As de saúde estão marcadas como rascunho até a revisão.
- **O cliente responde sozinho:** na ficha do cliente, "Mandar link" prepara a mensagem com um link que vale 7 dias e uma vez só; ou a recepção usa "Preencher agora".
- **Proteção do dado de saúde:** as respostas ficam cifradas; só o dono e quem ele liberar em Fichas → "Quem pode ver as respostas" abrem; cada abertura fica registrada. O "sim" de alergia, gestação etc. aparece em destaque no topo.
- **Apagar dados do cliente (LGPD)** apaga também as fichas.

### Adicionado (pacotes de sessões)

- **Pacotes de sessões** (função "Pacotes", ligada de saída na estética e em unhas; qualquer conta liga em Configurações → Funções): o dono ou o gestor cadastra o pacote ("10 drenagens por R$ 1.000, válidas por 180 dias") na nova tela **Pacotes**; a recepção vende ali ou na ficha do cliente.
- **Na comanda, a sessão entra sem cobrar** (selo "Pacote") e desconta do saldo; acabou ou venceu, o serviço volta ao preço normal. Cancelar a comanda devolve a sessão.
- **Nos números, igual ao clube:** o valor do pacote entra no faturamento no dia da venda, numa linha "Pacotes" (Resultados, Financeiro, relatório em PDF e CSV); a sessão conta como cliente e atendimento, fica fora do ticket médio e paga comissão sobre o preço de tabela.
- **Na ficha do cliente:** os pacotes com o saldo e a validade, "Vender pacote" e cancelar com motivo.

### Mudado (um campo "Produto")

- **Um campo só, "Produto", no lugar de "Licença" e "Tipo de negócio":** Barbearia, Salão de beleza, Unhas e sobrancelhas, Clínica de estética, Tatuagem e piercing ou Atendimento (só o bot). Vale na ficha da conta, na venda presencial, em "Abrir outro negócio", em Configurações e na lista de contas.
- **Administração organizada por assunto:** no lugar das 9 abas soltas, um menu lateral em três grupos (Atendimento: Início, Chat, Contas; Dinheiro: Cobrança, Vendas e site; Sistema: Equipe, Auditoria, Configurações, Saúde do sistema), com "Nova venda" no topo. No celular, uma lista "Ir para".
- **Ficha da conta em abas:** Resumo (situação, produto e plano, próxima cobrança, quem paga), Ações (cada uma com motivo e registro no histórico, e o modo suporte), Cobranças e Histórico e notas.
- **Ficha da conta: "Produto e plano" num bloco só** (antes eram "Mudar plano" e "Mudar licença"), com uma confirmação e uma atualização no Asaas.

### Adicionado (primeiro acesso por tipo de negócio)

- **Serviços prontos por tipo de negócio:** a configuração inicial sugere os serviços certos, com duração e preço de referência: salão (corte feminino, escova, coloração...), unhas (manicure, pedicure, alongamento...), estética (limpeza de pele, drenagem, peeling...), tatuagem, academia, personal e outros. Barbearia continua com os de sempre.
- **"Qual é o seu negócio?" no primeiro acesso:** nas licenças com mais de um tipo (Beleza: salão ou unhas; Atendimento: qualquer um), o dono confirma no primeiro passo. As palavras do sistema, os serviços sugeridos e os textos prontos do bot que ninguém editou passam a ser os do negócio. Depois de concluir, só o suporte troca.

### Mudado (licença na administração)

- **Receita mensal (MRR) pela licença:** as métricas da administração somam o preço da licença de cada conta (Estética, Tatuagem, Atendimento), não mais o da Barbearia para todas.
- **Lista de contas com a licença:** a coluna do plano mostra a licença quando não é Barbearia, e a exportação em planilha ganhou a coluna "Licença".
- **E-mail "Ajuda com o próximo passo" no vocabulário do negócio:** fala de esteticista, tatuador e clínica conforme a conta.

### Adicionado (duas contas, um login)

- **Abrir outro negócio com o mesmo login:** o dono cria mais um negócio pelo menu ("Abrir outro negócio"), de qualquer licença, com o mesmo e-mail e a mesma senha e 20% de desconto na mensalidade dele. Cada negócio tem a sua agenda, clientes, equipe e assinatura.
- **Trocar de negócio pelo menu:** "Seus outros negócios" aparece no menu lateral e no "Mais" do celular; o login entra no negócio usado por último no aparelho.
- **"Seus negócios" no Início:** para quem é dono em mais de um, o faturamento do mês e os horários de hoje de cada negócio lado a lado, com "Ir para" para trocar.
- **Faixa "Você está em":** quem tem mais de um negócio vê no topo o nome do negócio atual, para não lançar nada no negócio errado.
- **A senha vale em todos os negócios do e-mail:** trocar ou redefinir num vale no outro. Quem trabalha em dois lugares pode ser convidado pelos dois com o mesmo e-mail.

### Mudado (Licença Atendimento e plano Agenda)

- **Licença Atendimento com o menu enxuto:** só o que o bot usa (Início, Agenda, Clientes, Equipe, Serviços, Bot, Conversas, Configurações e Ajuda). Comanda, caixa, resultados, financeiro, comissões, produtos, clube e site não aparecem, nem com cadeado.
- **Plano Agenda volta a ser só agenda, link, site e lembretes:** as Automações deixaram de ser vendidas nele. Quem quer o bot sem o sistema completo assina a Licença Atendimento (R$ 49,90). Quem já tem Agenda com Automações continua igual. O cupom não vale no Agenda. O site de vendas foi ajustado.

### Adicionado (proteção dos números de WhatsApp)

- **O sistema protege o número contra restrição do WhatsApp:** número recém-conectado manda poucas mensagens automáticas por dia e o limite sobe aos poucos (20, 50, 100 e 200); entre duas automáticas do mesmo número há de 25 a 45 segundos; toda automática mostra "digitando..." antes; o mesmo texto para o mesmo número em menos de 10 minutos não sai de novo.
- **Pausa automática por sinal de risco:** se os envios começam a falhar ou muitos clientes respondem SAIR, lembretes, retorno e aniversário param por algumas horas e o dono recebe o aviso "Mensagens automáticas pausadas". O bot continua respondendo quem escreve.
- **Bot → WhatsApp** mostra quantas mensagens automáticas saíram hoje, o limite do dia e até quando o número novo está em aquecimento. Ao conectar, a tela explica que número novo começa devagar e sobe em duas semanas.
- **O lembrete do horário marcado tem prioridade:** retorno, aniversário, aviso do clube e pesquisa usam só 70% do limite do dia; o resto fica para lembretes, vaga da lista de espera e horário mudado.
- **Mensagens automáticas com abertura variada** ("Oi, Ana!", "Olá, Ana!", "Oi, Ana, tudo bem?"), para não saírem idênticas em massa.
- **"Retomar agora"** em Bot → Conexão: depois de resolver a causa (chip novo, celular com internet), dono ou gestor encerram a pausa contando o que foi resolvido.
- **A semana do número por e-mail**, às segundas de manhã, para dono e gestor: automáticas enviadas, SAIR, pausas e um conselho. Desliga em Perfil → Avisos.
- **Retorno, aniversário e aviso do clube na hora do cliente:** saem perto da hora em que cada cliente costuma escrever no WhatsApp (entre 10 h e 20 h), em vez de todos às 10 h.
- **Administração → Saúde do sistema → WhatsApp: "SAIR por semana"**, somando todas as contas: automáticas, SAIR, a parte que virou pedido de parar e as pausas das últimas 8 semanas.
- **Administração → Saúde do sistema → WhatsApp:** "Números em risco" lista as contas com as automáticas pausadas ou com muitos SAIR ou falhas nas últimas 24 horas, para o suporte agir antes de o WhatsApp restringir o número.

### Adicionado (licenças)

- **Pente Fino passa a vender licenças por tipo de negócio:** Barbearia, Beleza (salão, unhas e sobrancelhas), Estética, Tatuagem e Atendimento (só o bot de WhatsApp, R$ 49,90 por número, para qualquer negócio). Cada licença tem os seus planos e preços; o link de cadastro já traz a licença da página de vendas (`/cadastro?licenca=estetica`) e a venda presencial escolhe na administração. Quem já usa continua na Licença Barbearia, com os mesmos preços.
- **Configurações mostra a licença e o tipo de negócio**, sem o seletor: para trocar, o suporte muda pela administração (Ficha da conta → Mudar licença), com motivo e o novo preço no Asaas.

### Adicionado (tipo de negócio)

- **Configurações → Tipo de negócio** (só o dono): barbearia, salão de beleza, clínica de estética, unhas e sobrancelhas, tatuagem e piercing, academia e estúdio, personal trainer ou outro. O sistema passa a chamar quem atende pelo nome do negócio (barbeiro, esteticista, tatuador, instrutor...) em Configurações, Equipe, Perfil, Resultados e Resumo do dia; as demais telas vêm na sequência. Quem já usa continua como barbearia, sem nenhuma mudança.
- **O tipo de negócio vale no sistema todo:** o menu e as mensagens prontas do bot, a Ajuda, os primeiros passos, a busca, o site e a página de agendamento, o relatório do mês e a comanda impressa falam "esteticista", "clínica", "tatuador"... conforme o negócio. Para a barbearia o texto do bot, da Ajuda e do relatório continua o mesmo. A página de agendamento avisa o Google do tipo certo (salão de beleza, estética, estúdio de tatuagem, academia).
- **Textos neutros onde não precisa do nome do negócio:** avisos e erros para o cliente dizem "fale com a equipe", "esta unidade" e "quem atendeu" em vez de "a barbearia" e "o barbeiro"; os planos falam em "profissionais" e "equipe".

### Mudado (por baixo, sem mudança na tela)

- **Papel "barbeiro" passa a se chamar "profissional" no sistema**, primeiro passo para atender outros segmentos (salão, estética, tatuagem, academia). Na tela continua "Barbeiro". Quem estiver logado no deploy não é desconectado: o nome antigo ainda é aceito.

### Documentação

- **Documentação para IA e automação:** mapa em `docs/README.md`, arquitetura com diagrama, regras de negócio com exemplos conferidos por teste, fluxos, permissões, glossário e registro de decisões. Modelo de dados, rotas da API, telas, planos e menu agora saem do código (`pnpm docs:gerar`) e o CI confere. `CLAUDE.md` e `AGENTS.md` na raiz para outras ferramentas de IA. Plano das próximas fases em `docs/plano-multissegmento.md`.

### Corrigido (cópia externa do backup)

- **A cópia externa do backup voltou a ser conferida todo dia:** de 13/11 a 24/11 o backup local rodou às 3h, mas a cópia para o armazenamento externo falhou todos os dias. A configuração do rclone tinha sido criada com `sudo` e o backup automático, que roda como `deploy`, não conseguia ler. A falha ainda passava em silêncio: a Saúde do sistema continuava mostrando o último sucesso. Agora o erro aparece na Saúde com o comando para corrigir, `backup-externo.sh` e `backup.sh` rodados com `sudo` usam o dono da pasta, e o `diagnostico-backup.sh` aponta esse caso.
- **Backup rodado como root não trava mais a cópia externa:** a pasta `backups/baixados`, criada pelo `restaurar.sh` como root, fazia o rclone falhar (`permission denied`). Ela deixou de ser enviada para fora, e o `restaurar.sh` com `sudo` também passa a rodar como o dono da pasta.

### Corrigido (ligar as notificações no aparelho)

- **"Ligar notificações" diz o que deu errado:** antes, qualquer falha virava "Não foi possível ligar neste aparelho". Agora aparece o motivo e o que fazer: notificações bloqueadas no cadeado, o Brave com o push do Google desligado, aba anônima, iPhone fora do app instalado, ou o app ainda instalando. Vale no Perfil, em Avisos e na administração.
- **Aparelho com inscrição antiga se refaz sozinho:** se as chaves do servidor mudaram, ligar de novo troca a inscrição em vez de falhar.
- **"Mandar um teste" fala a verdade:** diz para quantos aparelhos mandou, ou que nenhum está ligado, em vez de "Teste enviado" mesmo quando nada saía.
- **Deploy sem falso erro no fim:** o job "Implantar na VPS" acusava `syntax error near unexpected token 'do'` depois de já ter implantado tudo, porque o script de deploy se trocava pela versão nova enquanto rodava. Agora ele entra como arquivo novo e termina sem ler o resto.

### Corrigido (testes de 19/11 no WhatsApp)

- **O bot volta a atender de verdade depois de "Devolver ao bot":** o cliente manda AGENDAR, escolhe o serviço e o horário até o fim, mesmo que mande logo depois da devolução ou depois de a mensagem de encerramento chegar. A causa era a trava contra loop, que contava as respostas de antes da devolução e, num teste longo, pausava a conversa sem avisar. Agora ela só pega loop de verdade (muitas mensagens dos dois lados em 2 minutos) e conta a partir da devolução.
- **Os botões de WhatsApp levam todos ao mesmo número:** "Prefere marcar pelo WhatsApp?", "Confirmar pelo WhatsApp" depois de reservar, "Falar com a barbearia" na gestão da reserva (inclusive depois de cancelar) e o WhatsApp do site usam o número conectado ao bot da unidade da reserva; sem bot conectado, o telefone da unidade.
- **Conversas diz por que o bot parou:** "Aguardando atendente · bot pausado", "Em atendimento humano · bot pausado" ou "Bot respondendo", com o motivo ("O cliente pediu atendente", "Assumiu pelo painel", "A equipe respondeu pelo WhatsApp do celular", "Trava contra loop"...). "Histórico do estado" mostra cada mudança com horário, de onde para onde, a origem e quem fez. Depois de "Devolver ao bot", a tela mostra o estado que ficou gravado.
- **O cliente sabe que o bot pausou:** ao pedir atendente, recebe o aviso de que as respostas automáticas ficam pausadas e de que pode mandar MENU para voltar antes de alguém responder. Já em atendimento com a equipe, MENU não tira a conversa dela.
- **Mapa na cidade certa:** a unidade ganhou Cidade, UF e "Link do Google Maps". O link que o bot, a página de agendamento e o site mandam leva o endereço completo (ou o link escolhido), e o cadastro avisa quando faltam dados.
- **Nada automático de madrugada:** lembretes, pesquisa, avisos e o "ninguém respondeu" não saem entre 22h e 7h. O lembrete que cairia de madrugada sai às 21h59 da véspera; a pesquisa de quem fechou à noite vai às 9h; o que perderia o sentido até a manhã é descartado. Resposta a quem acabou de escrever sai na hora.

### Corrigido (cadastro, Asaas e backup)

- **Um telefone, um cliente:** o mesmo celular com ou sem o nono dígito não vira mais dois cadastros (balcão, site, bot, lista de espera, clube e planilha). Os cadastros que já existiam passam para a forma com o 9; os pares repetidos que já existem ficam para a recepção juntar.
- **Webhook do Asaas:** a Saúde do sistema mostra por que cada aviso foi recusado (sem token, token diferente, servidor sem token) e qual evento era. Os avisos da chave de API (o "Webhook para chaves de API" do Asaas) são aceitos quando chegam com o token.
- **Backup diário mais garantido:** o agendamento é reposto em todo deploy, mesmo quando a atualização falha, e o vigia de 5 minutos roda o backup se não houver um das últimas 26 horas. Novo `infra/diagnostico-backup.sh` mostra na VPS o que impede o backup automático.

### Adicionado (painel e Minha página)

- **Procurar acha opções e ajuda:** além de telas, clientes e comandas, a busca (Ctrl+K) acha opções dentro das telas (Instagram, cidade da unidade, feriados, lembretes, domínio, QR Code...) e artigos da Ajuda.
- **"Link e agendamento" numa aba só** em Configurações: o link de cada unidade, como a página aparece e as regras do agendamento.
- **Instagram junto das outras redes,** em Minha página → Cabeçalho e rodapé.
- **Prévia do link nas redes:** em Minha página → Página de agendamento, a barbearia escolhe o título, o texto e o fundo (cor ou foto de capa) do cartão que aparece quando o link é enviado no WhatsApp, no Instagram e no Facebook, com o logotipo dela. Vale para o link de agendamento e para o site, com simulação na tela.
- **Administração troca o WhatsApp do dono** na ficha da conta, com motivo e auditoria.
- **Minha página sem CSS:** banner com a foto atrás, à direita ou à esquerda do texto, e o recorte (o ponto que fica sempre à vista); galeria em cartões numerados rolando para o lado; bloco "Colunas" (foto, título, texto e botão, até 4); paleta própria (destaque, cor escura e fundo) com 6 paletas prontas, salva só se tudo continuar legível.
- **Caixas de marcação com o visual do sistema** em todas as telas.

### Corrigido (respostas que o bot dava e não devia)

- **Reação (👍), mensagem apagada ou editada** não são mais tratadas como mensagem do cliente: o bot não responde nada (antes, "Não entendi" com as opções).
- **Figurinha ou foto sem texto** no meio da conversa: o bot fica quieto. **Áudio:** avisa uma vez que só lê texto e oferece falar com a equipe.
- **"Obrigado", "valeu":** "Por nada! Qualquer coisa, é só chamar." uma vez por conversa; **"ok", "beleza", "tchau"**: o bot não responde.
- **"Oi" duas vezes seguidas:** o menu vai uma vez só.
- **"Sim", "confirmo", "ok"** confirmam o horário na conversa e o lembrete; **"não", "cancela"** desistem (antes, só os números).

### Corrigido (mensagem de anúncio indo para quem não veio de anúncio)

- **O fluxo do anúncio só vai para quem veio de anúncio:** vale a marca que o próprio WhatsApp manda no anúncio de verdade (o cartão marcado como anúncio, o clique no anúncio ou a origem "FB_Ads"/"ctwa"). Cartão de link, publicação compartilhada e outras origens não contam mais.
- **A frase pronta vem vazia** (antes, "Olá! Quero saber mais.", que é também a frase do botão do WhatsApp no Instagram e no Facebook) e, quando usada, só vale para número que nunca escreveu para a barbearia, com a frase inteira (3 palavras ou mais). Frase curta salva antes sai sozinha; o resto da configuração continua.
- **Uma vez por número:** quem passou pelo fluxo do anúncio não recebe de novo por 30 dias.
- **O bot não responde número conectado ao sistema:** se o número de uma unidade (sua ou de outra barbearia que usa o sistema) escreve para outra, a mensagem fica em Conversas e o bot não responde, para os dois bots não ficarem se respondendo. Nada automático (lembrete, automação) sai para esses números; a resposta escrita pela equipe continua saindo.
- **Trava contra conversa em loop:** muitas mensagens dos dois lados em poucos minutos (sinal de outro robô do outro lado) param o bot, e a conversa vai para a fila da equipe em Conversas (refeita nos testes de 19/11, acima).

### Corrigido (aviso na unidade certa e reserva com o serviço escolhido)

- **Aviso abre a unidade e o dia certos:** o link de cada aviso leva a unidade dele, e o painel passa para ela ao abrir (só se a pessoa tiver acesso). O resumo do dia abre o Resumo daquele dia, não o Início de hoje. Vale também para os avisos antigos e para a notificação do celular.
- **Agendar pelo site com o serviço já marcado:** "Agendar corte infantil" (e os outros serviços) abre a reserva com aquele serviço escolhido, e os horários já saem pela duração dele; "Agendar com <barbeiro>" abre com o barbeiro escolhido.

### Adicionado (central de avisos mais útil)

- **Avisos novos:** cliente esperando resposta no WhatsApp há mais de 10 minutos (para a recepção; sem recepção, o gestor; sem ele, o dono; só no expediente), contato novo que veio de anúncio (recepção, gestor e dono) e avaliação baixa (nota 1 ou 2, para dono e gestor, com o comentário). Os três vão também para o celular, e cada um pode ser desligado no Perfil.
- **Tela de Avisos:** filtro "Só os não lidos" e por assunto (Caixa, WhatsApp, Anúncio, Avaliação…), avisos agrupados por dia (Hoje, Ontem…) e a etiqueta do assunto em cada um.

### Corrigido e reorganizado (anúncio, tela do Bot e Saúde do sistema)

- **Cliente comum não cai mais no fluxo de anúncio:** o que separa os dois é a marca que o próprio WhatsApp manda quando a pessoa toca no anúncio; sem ela, só a frase pronta do anúncio como **primeira** mensagem de uma conversa nova (antes, a frase em qualquer ponto de qualquer mensagem, a qualquer momento, contava).
- **Testar:** "Chegou por anúncio" só aparece com as mensagens de anúncio ligadas para a unidade; desligadas, a tela diz onde ligar.
- **Tela do Bot em 4 abas, na ordem de uso:** 1. Conexão · 2. Respostas (menu e palavras-chave, mensagens prontas, horário do bot) · 3. Automáticas (quem vem de anúncio; retorno, aniversário e clube) · 4. Testar.
- **Saúde do sistema (administração):** no alto, "Tudo certo" ou a lista do que pede atenção, cada item levando à aba certa; embaixo, as abas Servidor · WhatsApp e rotinas · Erros e e-mails · Integrações.

### Mudado (salário como despesa fixa)

- **O salário do barbeiro já aparece nas despesas fixas do mês**, a pagar, sem precisar do "Copiar fixas do mês anterior": basta o valor fixo em Equipe. Mudar o valor em Equipe atualiza o salário do mês ainda não pago, e zerar tira. Nunca duplica, e quem já lançou o salário à mão (categoria "Salários e encargos" com o nome do barbeiro) não ganha outro.

### Adicionado (sites no sitemap, Search Console na Saúde e quem respondeu)

- **Sites das barbearias no sitemap:** o site publicado (/s/…) das unidades com "Aparecer no Google" entra no `sitemap.xml` (antes, só a página de agendamento).
- **Saúde do sistema → "Google Search Console":** diz se o domínio já tem o registro de verificação do Google no DNS e, se não tiver, aponta o passo a passo.
- **Conversas mostra quem respondeu:** "Diego respondeu há 5 min" ou "Respondida pelo celular há 5 min", na lista e no topo da conversa, para ninguém responder em dobro.

### Adicionado (SEO: IndexNow)

- **Buscadores avisados na hora (IndexNow):** a cada deploy, o site avisa Bing, Yandex e os outros buscadores do IndexNow de todas as páginas do sitemap; quando uma barbearia liga "Aparecer no Google" ou publica o site com ele ligado, o endereço dela é avisado no mesmo instante. O arquivo da chave fica publicado no site.

### Adicionado (anúncios: origem do cliente, relatório e agendar o pedido)

- **Clientes de anúncio:** quem chega pelo anúncio fica com a origem "Anúncio (WhatsApp)" na ficha. Em Resultados do mês → Canais, o bloco "Clientes de anúncio" mostra as conversas de anúncio, os clientes novos, quantos compraram, quanto gastaram e o ticket, com as conversas por anúncio.
- **Agendar o que o cliente pediu:** em Conversas, "Agendar o que pediu" abre o novo agendamento já com os serviços, o profissional e o horário que o cliente escolheu no bot; o agendamento conta no canal WhatsApp.
- **Respondeu pelo celular, o bot sai:** quando alguém da equipe responde o cliente direto pelo WhatsApp do celular da barbearia, a conversa passa para "Com a equipe" e o bot fica quieto (volta sozinho depois de 2 horas sem o cliente escrever, ou quando a equipe devolver em Conversas). A mensagem do celular também aparece no histórico da conversa.
- **Mensagens de anúncio por unidade:** com uma unidade escolhida em "Editando", a aba Mensagens automáticas grava as mensagens só dela; "Voltar ao padrão" faz a unidade usar de novo as da barbearia.

### Adicionado (bot do WhatsApp por unidade, mais esperto e anúncios)

- **Bot por unidade:** em Bot, "Editando" escolhe o padrão da barbearia ou uma unidade. A unidade usa o padrão até personalizar o menu e as mensagens dela; "Voltar ao padrão" desfaz.
- **Avisos antes de publicar:** unidade sem número conectado, sem serviço com preço ou sem link de agendamento aparece no alto da tela do bot.
- **Simulador explica o que carregou:** de onde veio o menu (rascunho ou publicado, da unidade ou do padrão), as opções e, se não houver rascunho ou o menu estiver sem opções, o motivo.
- **Pedido numa frase:** "quero cortar amanhã às 15h" já anota o serviço, o dia e a hora; livre, vai para a confirmação; ocupado, mostra os horários livres mais perto.
- **Preço direto:** "quanto é a barba?" responde "Barba custa R$ 35,00 e leva 30 min. Quer marcar?"; a tabela inteira fica para quem pedir.
- **VOLTAR e MENU previsíveis** no agendamento pela conversa, e "Trocar o profissional" na confirmação, mantendo o serviço.
- **Passagem para a recepção:** fora do horário, o bot diz quando a recepção volta; em Conversas, a equipe vê o que o cliente já tinha escolhido (serviço, profissional, dia e hora).
- **Mensagens automáticas de anúncio** (aba nova no Bot): quem vem de anúncio do Facebook/Instagram recebe uma conversa própria, em sequência, e passa para a equipe; a conversa fica marcada "Veio de anúncio", com as respostas.
- **Conversas:** filtro por unidade (com "Todas as unidades" no alto) e "Só quem veio de anúncio".
- **Convite "RECEBER" desligável:** em Mensagens prontas, uma chave liga ou desliga o convite para receber lembretes, que chegava logo depois do "oi".
- **Palavras-chave:** até 40 palavras por grupo (antes 20, sem aviso); passando disso, o problema aparece com o grupo e o limite, e o erro do bot diz o lugar e o motivo em vez de "Confira os campos destacados".
- **{horario} do bot** usa o horário de funcionamento da unidade (antes, o expediente dos barbeiros; sem barbeiro, aparecia "a combinar").

### Corrigido e melhorado (cadastro, unidade em uso e login — revisão de 16/11)

- **Cupom que sumia:** quem navegava por algumas páginas do site estourava o limite de consultas do login (10 por minuto), e aí os botões levavam ao cadastro sem o cupom e o cadastro apagava o LANCAMENTO em silêncio. A consulta do cupom saiu desse limite, e só a recusa do cupom (não existe, venceu, sem vagas) encerra a oferta na tela; falha passageira mantém o cupom, que a API confere de novo ao criar a conta.
- **Cadastro mostra o que será cobrado:** no anual, cada plano mostra o total do ano; um resumo diz quanto será cobrado depois do teste (por mês ou por ano, com as Automações e o cupom aplicado). No Agenda, o desconto só aparece com as Automações, como na cobrança.
- **Unidade em uso:** com "Todas as unidades" no alto, Agenda, Comandas e Caixa mostram "Unidade desta tela" e dizem que o que for lançado fica nela; a escolha vale ao passar de uma tela para outra.
- **Avisos, bot e Automações lado a lado** na página de planos: o que vem em todo plano (confirmação e lembrete), o que marca pela conversa e o que o adicional libera.
- **Login:** "Mostrar senha", como no cadastro; enviar vazio pede o e-mail e a senha, em vez de dizer "E-mail inválido".
- **Copiar de outra unidade** (Configurações → Unidades, para o dono): escolha a unidade de origem e marque o que vem — horário de funcionamento, folgas e feriados (de hoje em diante, sem mexer no que a unidade já marcou), regras de agendamento, horário do bot, site (vai para o rascunho), visual da página de agendamento e metas do mês. Endereço, endereço do site, domínio, link do Google e o WhatsApp nunca são copiados; mensagens do WhatsApp, menu do bot, equipe e clube já valem para todas as unidades.

### Adicionado (salário dos barbeiros nas despesas fixas)

- **Financeiro → Despesas → "Copiar fixas do mês anterior"** agora traz também o salário de cada barbeiro que tem valor fixo em Equipe ("Mudar valor fixo"): uma linha "Salário: nome", na categoria "Salários e encargos", com o valor do cadastro para conferir ou mudar antes de gravar. Assim o salário entra nas despesas fixas e no resultado do mês. Nunca duplica: um salário por barbeiro e mês, e o lançado à mão com o nome dele vem desmarcado.

### Corrigido (bot do WhatsApp parado)

- **O worker (bot do WhatsApp, lembretes e rotinas) parou em 16/11 às 13:32**, no deploy da atualização automática do `web-push` 3 → 4: a versão nova não tem mais a exportação padrão e o worker caía ao iniciar. O import foi corrigido e o bot, os lembretes e as rotinas voltam ao subir esta versão.
- **Para não repetir:** o CI de todo PR e a construção das imagens abrem cada módulo da API e do worker como em produção (`scripts/conferir-modulos.mjs`); imagem que não abre não é enviada nem implantada. E o deploy agora espera a API, o painel **e o worker** ficarem saudáveis; antes esperava só o painel e saía verde com o worker caído.
- **WhatsApp em duas unidades:** teste novo prova que cada unidade conecta o próprio número ao mesmo tempo (instância própria, QR próprio) e que a mensagem de cada número vai para a unidade certa.

### Acessibilidade (nome lido = texto visto)

- Botões e links cujo nome para o leitor de tela não continha o texto que aparece (regra WCAG 2.5.3, cobrada pela versão nova do axe nos testes): sino de avisos, troca de unidade, blocos da agenda, lista do dia, mês dia a dia, "Testar 14 dias grátis" dos planos e o "Fale com a gente" do site. Agora quem usa comando de voz pode dizer o que vê; o detalhe extra continua para o leitor de tela.

### Segurança (deploy)

- Valor do `.env` com `$` (como a chave do Asaas) era lido como vazio pelo Docker Compose e aparecia inteiro no log público do deploy. O `atualizar.sh` agora esconde o valor do aviso e diz qual variável pôr entre aspas simples.

### Mudado (site da barbearia mais fino e suporte em todo o painel)

- **Site da barbearia:**
  - a troca entre as páginas (Início, Serviços, Equipe...) tem um esmaecer curto, com o cabeçalho parado; quem pediu menos movimento no aparelho não vê animação;
  - os títulos com a fonte "Moderna condensada" não pulam mais enquanto a fonte carrega;
  - no celular, a barra do navegador fica na cor do cabeçalho do tema, e a seleção de texto na cor da barbearia.
- **Textos que respeitam o tamanho de letra do celular:** quem aumenta a letra nas configurações do aparelho vê o site da barbearia e o painel maiores (Chrome no Android, a partir da versão 146).
- **Página de vendas:**
  - as perguntas frequentes, no fim, só são desenhadas quando chegam perto da tela;
  - os parágrafos não deixam mais uma palavra sozinha na última linha;
  - as tabelas que rolam para o lado esmaecem a borda enquanto há mais para ver.
- **Suporte por chat em todo o painel:** um botão ao lado do sino de avisos abre a conversa com a equipe em qualquer tela (antes, só na Ajuda). A Ajuda não mostra mais o WhatsApp do suporte: o chat o substitui, e o e-mail continua.
- Na comparação da página de vendas, "Bot de WhatsApp que agenda, incluso no plano" virou "sem custo por mensagem": o bot vem no Pro e no Premium, e no Agenda e no Básico com as Automações.

### Corrigido (verificação final)

- **Backup diário:** não estava agendado no servidor (só rodavam os backups feitos à mão). Agora o próprio deploy garante o backup todo dia às 3h e o vigia de disco e memória a cada 5 minutos.
- **Bot do WhatsApp mais rápido com muitas barbearias:** as rotinas que passam por todas as contas (avisos, automações e avisos da assinatura) não seguram mais a resposta às mensagens dos clientes.
- **Feriado no calendário:** a central de avisos não manda mais o resumo do dia nem o aviso de caixa aberto num dia marcado como fechado.
- **Saúde do sistema:** mostra a última execução dos alertas da equipe, as filas de rotinas, de alertas e de limpeza, e quantas contas deram erro em cada rotina.

### Mudado (indique e ganhe mais visível)

- A página inicial tem a chamada "Não tem barbearia? Ganhe indicando" logo abaixo do botão de teste, que leva até a seção, e o menu do topo ganhou "Indique e ganhe" (no computador). Antes a seção só aparecia perto do fim da página.

### Adicionado (entrar com passkey)

- **Entrar sem senha, com a digital, o rosto ou o PIN do aparelho (passkey).** No Perfil, em "Entrar sem senha", cada pessoa cria a passkey no celular ou no computador, vê as que tem e apaga. No login, a passkey aparece na sugestão do campo de e-mail e no botão "Usar passkey". A senha continua valendo. A passkey não funciona num site falso, então protege contra golpe de link.

### Mudado (Minha página organizada e página de agendamento com tema)

- **Minha página** em três abas: **Site** (o editor com a prévia, que antes ficava lá embaixo), **Página de agendamento** e **Endereço e domínio**. A barra de publicar continua no topo.
- A página de agendamento veste o **tema inteiro**: fundo, cartões, texto, fonte dos títulos e o canto dos botões, não só a cor. Dá para escolher "Igual ao site" (o padrão) ou um dos quatro temas.
- Nova opção: **"Mostrar 'Agendamento pelo Pente Fino' no fim da página"**. A barbearia pode desligar.
- **Aba Clube do site:** os planos aparecem assim que estão cadastrados, sem esperar o recebimento online. Até o Asaas aprovar o cadastro, o botão vira "Assinar pelo WhatsApp" (ou "Assine na barbearia", sem WhatsApp); aprovado, assina pelo link. Sem planos, o Clube sai do menu e a página mostra "Perguntar pelo WhatsApp" no lugar do aviso interno de antes.

### Corrigido

- O botão "Assinar" do site aparecia com o cadastro no Asaas ainda em análise ou recusado, e a assinatura falhava. Agora só aparece com o cadastro aprovado.

### Adicionado (instalar o app no celular)

- **"Instalar o app"**: no Perfil e num convite no topo do app (só no celular, até instalar ou fechar). No Android, o botão instala direto; no iPhone, aparece o passo a passo do Safari (Compartilhar → Adicionar à Tela de Início). Onde o navegador não deixa instalar, o botão não aparece.

### Mudado (telas mais leves e fáceis de usar)

- Janelas só de leitura (Procurar, extrato do barbeiro, ficha do cliente, "Acesso pronto" e o aviso de caixa fechado) fecham tocando fora delas. As de formulário continuam só no X, para não perder o que foi digitado.
- Telefone, CPF/CNPJ e CEP pela metade mostram o aviso quando a pessoa sai do campo ("Número incompleto", "CEP incompleto"), nunca enquanto digita. O erro que aparece é lido pelo leitor de tela.
- O vídeo da página inicial só baixa quando a pessoa chega perto dele (Chrome e Edge).
- No celular, as tabelas das comparações viram um cartão por linha, com o nome de cada coluna; a tabela da página inicial mantém a primeira coluna presa ao rolar.

### Mudado (comparações mais curtas e visíveis na página inicial)

- A tabela de "Como escolher o sistema" ficou de bater o olho: um sistema por linha e, em cada célula, um sinal (sim, em parte, não) com no máximo duas palavras. O nome do sistema leva ao detalhe. Onde o site do sistema não informa aparece um traço, com uma legenda, no lugar de "Não citado" e "A página não mostra o preço"; vale também nas páginas de cada sistema.
- As páginas de comparação não fazem propaganda do concorrente: saíram "Onde o … é melhor" e "Para quem é cada um", e as fontes ficam citadas sem link.

- O menu do topo ganhou **Comparar**, no computador. Embaixo da tabela "Mais que uma agenda bonita", a página inicial mostra **"Compare com o sistema que você usa"**, com um botão para cada comparação (AppBarber, Trinks, Booksy, GENDA, Barbeiro.app e BestBarbers) e o link para ver todos lado a lado. Antes, só o rodapé levava a elas.

### Adicionado (anúncios em vídeo)

- Seis anúncios de 15 segundos para Reels, Status, TikTok e o feed: "Sobrou R$ 10.477", "O cliente marca sozinho" e "Seu WhatsApp marcando horário", cada um em 9:16 e quadrado, com o gancho, a função e o encerramento do vídeo do site e a mesma trilha.

### Adicionado (indique e ganhe na página inicial)

- A página inicial ganhou a seção **"Não tem barbearia? Ganhe indicando"**, para quem conhece barbeiros e quer divulgar. A pessoa escolhe quantas barbearias conhece e vê quanto ganharia por mês e em 12 meses (20% da mensalidade do Pro). O botão "Quero o meu link" leva ao cadastro de indicador. O FAQ ganhou a pergunta "Posso ganhar indicando sem ter barbearia?".

### Corrigido (simulador do bot ao marcar pela conversa)

- No painel do bot, aba Testar, escolher "1. Por aqui, na conversa" dava "Confira os campos destacados." e a conversa parava. Agora o simulador segue todos os passos do agendamento, inclusive "quer adicionar mais algum serviço?", "avisar se vagar antes" e o aniversário.

### Mudado (vídeo da página inicial com som)

- O vídeo da página inicial começa sozinho quando aparece na tela e pausa quando sai. Ele começa mudo, porque o navegador só deixa o autoplay sem som, e tem um botão **"Ativar som"** que volta ao começo com a trilha.

### Adicionado (aniversário pela conversa do WhatsApp)

- Depois de marcar pelo WhatsApp, quem ainda não tem o aniversário na ficha recebe a pergunta "Quer receber um parabéns no seu aniversário?". O cliente responde o dia e o mês (por exemplo, 15/03) ou 0 para pular, e a data vai para a ficha. Quando o bot oferece o "avisar se vagar antes", a pergunta vem logo depois dessa resposta.

### Adicionado (foto da unidade no fundo do link de agendamento)

- No visual do link de agendamento (Minha página), a foto de capa ganhou a opção **"No fundo da página inteira"**: a foto da unidade fica atrás de tudo, com uma camada escura por cima para o texto continuar legível. "No topo da página" continua como antes.

### Mudado (página de vendas atualizada)

- Destaques da página inicial com o que entrou nos últimos meses: sinal adiantado, preço por barbeiro, despesas fixas e preço livre; o lembrete no WhatsApp aparece sem selo, porque vem em todos os planos.
- Capturas de tela novas do Financeiro, dos Resultados do mês e de Serviços e produtos (outubro fechado da demonstração).

### Adicionado (comparativo com mais sistemas)

- Três sistemas novos no comparativo, com a página oficial e a data da consulta (14/11): **GENDA**, **Barbeiro.app** e **BestBarbers**. Cada um tem a própria página (`/comparativo/...`), com onde ele é melhor e onde o Pente Fino é melhor, e todos entram na tabela de "Como escolher o sistema".
- Quando o sistema não mostra o preço no site, a tabela diz "A página não mostra o preço".
- O rodapé leva para a tabela com todos os sistemas.

### Adicionado (indique e ganhe)

- Página **Indique e ganhe** (`/indique`): qualquer pessoa (barbeiro, cliente de barbearia, fornecedor, quem tem amigo barbeiro) gera um link com o CPF e a chave Pix e ganha **20% de cada mensalidade** que a barbearia indicada pagar, nos **12 primeiros meses** dela.
- A barbearia que entra pelo link ganha **30 dias de teste** e vê o aviso no cadastro.
- A comissão libera 30 dias depois do pagamento (se houver estorno antes, ela é cancelada); o Pix sai uma vez por mês, a partir de R$ 50 liberados.
- Painel de quem indica, aberto pelo link secreto mostrado no cadastro: barbearias indicadas, liberado, a liberar e já recebido.
- Quem já é cliente encontra o link em **Configurações → Indique e ganhe** e escolhe entre o Pix e **1 mês grátis** na assinatura por barbearia que pagar.
- Na administração (aba Vendas), a lista de quem indica, com o Pix liberado, a chave e os botões "Marcar Pix pago" e "Marcar mês aplicado".

### Adicionado (página de vendas nova, parte 1)

- Seção "Se você se identifica com algum desses problemas", logo depois da abertura: seis dores do dia a dia da barbearia, cada uma com o que o Pente Fino faz.
- Página **Recursos** (`/recursos`), com tudo o que o sistema faz, por assunto, e o selo do plano quando o recurso começa acima do Básico; link no cabeçalho e no rodapé.
- **Depoimentos em carrossel** na página inicial, cadastrados na administração (aba Vendas): o dono cola o link do Instagram, o sistema tenta puxar o nome e a foto do perfil (ou o dono envia a foto), escreve o que a pessoa disse e escolhe a data; dá para esconder e apagar.
- Rodapé com Cascavel/PR, o CNPJ e o Instagram @nossopentefino, e os links de Recursos e do comparativo.

### Melhorado (campos dos formulários)

- CPF e CNPJ com máscara e conferência do dígito na hora, sem esperar o envio: assinatura do Pente Fino, recebimento do clube online e assinatura do clube pelo cliente.
- WhatsApp e telefone com máscara "(11) 98888-7777" e aviso de DDD ou número errado em todos os formulários (clientes, equipe, convite, link de agendamento, configuração inicial, unidade, clube e administração); CEP com máscara.
- "Agendar pela conversa do WhatsApp" ligado sem as Automações mostra na hora que o bot vem com elas.

### Adicionado (plano Agenda no site)

- Em `/planos`, a faixa "Só precisa da agenda?" logo abaixo dos três planos, com o preço do Agenda e o botão de teste grátis; a tabela de recursos ganhou a coluna do Agenda.
- Página nova para quem procura "agenda para barbeiro" no Google (`/agenda-para-barbeiro`).
- No cadastro, com o Agenda ou o Básico escolhido, aparece a opção das Automações.
- Textos do site atualizados: os avisos no WhatsApp vêm em todos os planos, e o bot vem incluso no Pro e no Premium (no Agenda e no Básico, com as Automações).

### Adicionado (plano Agenda: convites na hora certa)

- O Início do Agenda mostra a agenda do mês no lugar do faturamento: atendidos, o que ainda vem, clientes novos, faltas, cancelados e marcados pelo próprio cliente (link ou WhatsApp).
- Comanda, Caixa, Resultados, Financeiro e Comissões aparecem no menu com um cadeado, na seção "No plano Básico". Tocando, o dono vê o que a tela faz e pode **experimentar o Básico por 7 dias**, uma vez por conta, sem mudar o plano.
- Convites que aparecem só quando ajudam, no Início:
  - muitas faltas no mês: as Automações (lembrete com confirmação e lista de espera);
  - depois de 30 dias: "Você atendeu N horários este mês. No Básico você vê quanto isso deu de faturamento e de lucro";
  - quem paga as Automações vê a conta do Básico.
- O aviso de limite aponta o plano que resolve: o 3º barbeiro leva ao Básico, e a 2ª unidade, ao Premium.

### Adicionado (WhatsApp comercial no site)

- Na administração, em Configurações, o campo "WhatsApp comercial do site": o número aparece no rodapé das páginas e no botão "Falar no WhatsApp" do fim da página de vendas, com a mensagem pronta. Os cliques contam no quadro "Visitantes da página de vendas". Vazio tira o WhatsApp do site.

### Adicionado (plano Agenda)

- Plano novo, o **Agenda**: R$ 10 por mês (R$ 99 no ano), com 1 unidade e até 2 barbeiros. Traz a agenda, o link de agendamento, o site da barbearia, o cadastro de clientes e os avisos no WhatsApp da barbearia (confirmação, lembrete e remarcar).
- No Agenda, a comanda, o caixa, as despesas, os resultados e as comissões ficam de fora do menu (vêm do Básico em diante). O que for lançado depois de subir de plano aparece normalmente.
- **Automações**, por mais R$ 10 por mês, no Agenda e no Básico: o bot que responde e marca pela conversa, a lista de espera, a pesquisa depois do atendimento, o convite de retorno e a mensagem de aniversário. Do Pro em diante elas já vêm no plano.
- Na Assinatura, o dono escolhe o plano e liga ou desliga as Automações. No Agenda, o cupom de desconto só vale com as Automações juntas.
- A administração cadastra o preço do Agenda e o das Automações nas tabelas de preço.

### Mudado (WhatsApp e Automações nos planos)

- Todo plano conecta o WhatsApp da barbearia para os avisos do agendamento (antes, só do Pro em diante). Sem as Automações, o WhatsApp só manda os avisos: as mensagens dos clientes ficam em Conversas e o bot não responde sozinho.
- O convite de retorno, a mensagem de aniversário e o aviso do clube passam a vir no Pro (antes, só no Premium).
- Descer de plano com o WhatsApp conectado não pede mais para desconectar.

### Adicionado (visitantes da página de vendas)

- Na administração, a aba Vendas ganhou o quadro "Visitantes da página de vendas", de hoje ou dos últimos 7 dias:
  - o funil: entrou, rolou até a metade, viu os planos e foi ao cadastro;
  - até onde rolaram a página (25%, 50%, 75% e 100%);
  - em que clicaram (planos, cadastro, WhatsApp, vídeo e chat);
  - de onde vieram (campanha ou site de origem);
  - as visitas por dia e quantas são de quem veio pela primeira vez.
- A medição é nossa e sem dado pessoal: um número anônimo por visita, que some ao fechar a aba. "Primeira vez" só conta para quem aceitou os cookies, e quem liga o "não rastrear" do navegador fica de fora.
- Os eventos com mais de 90 dias saem na limpeza diária ("Visitas à página de vendas" na Saúde do sistema).

### Adicionado (busca global)

- Novo botão "Procurar" no menu (e na barra de cima, no celular), que também abre com Ctrl+K (⌘K no Mac). Numa caixa só, acha:
  - uma tela pelo nome ou por uma palavra do dia a dia ("despesa" leva ao Financeiro, "site" à Minha página);
  - um cliente pelo nome ou pelo telefone;
  - uma comanda de hoje pelo nome do cliente.
- As setas escolhem, Enter abre e Esc fecha. Só aparecem as telas que o papel da pessoa abre.
- Correção: abrir um cliente pela busca com a tela de Clientes já aberta agora abre a ficha dele.

### Adicionado (modo recepção)

- A tela de Comandas ganhou o botão "Modo recepção", para o monitor do balcão. Em letra grande, mostra a fila do dia:
  - o próximo cliente em destaque, com horário, barbeiro e serviços, e o botão "Chegou: começar atendimento";
  - a coluna "Chegando", com quem vem depois e quem está atrasado;
  - a coluna "Na cadeira", com quem está sendo atendido;
  - a coluna "Para receber", com o valor e o botão "Receber".
- A tela se atualiza sozinha a cada 30 segundos, mostra a hora e tem o botão "Tela cheia" para esconder o menu.

### Adicionado (histórico por comanda)

- A tela da comanda ganhou a seção "Histórico", que abre com um toque e mostra em ordem tudo o que aconteceu com ela:
  - quando foi aberta, quando o atendimento começou e quando o barbeiro confirmou;
  - cada item lançado e cada pagamento, inclusive o sinal e a devolução;
  - fechar, reabrir (com o motivo), cancelar, falta e preço fora da tabela, com quem fez.

### Adicionado (resumo do fechamento do caixa para o dono)

- Quando a recepção fecha o caixa, o dono e o gestor recebem o resumo na central de avisos e no celular: quanto entrou, em quantas comandas e quanto em cada forma de pagamento (Pix, dinheiro, cartão), e quem fechou.
- Com diferença na gaveta, sai o aviso de diferença, agora com os mesmos totais: um aviso só por fechamento.
- O resumo do dia e o aviso de caixa sem fechar passam a sair no fechamento da unidade quando ela tem horário de funcionamento cadastrado (antes, só pelo expediente da equipe).
- O novo aviso pode ser ligado ou desligado no celular, no Perfil, como os outros.

### Adicionado (saúde da conta no Início)

- O quadro "Precisa de você agora", no Início, passou a avisar também:
  - o caixa de um dia anterior que ficou aberto, com o caminho para fechar;
  - as comandas de dias anteriores que não foram fechadas nem canceladas;
  - a unidade com o link de agendamento desligado, onde o cliente não consegue marcar sozinho.
- O que já aparecia continua: WhatsApp desconectado, clientes esperando atendente, comandas para confirmar e fechar e o caixa de hoje.

### Adicionado (temas do site: Clube, Letreiro e Estúdio)

- Na aba Tema de "Minha página", o dono escolhe o estilo do site entre quatro:
  - Tradicional: verde-garrafa e papel;
  - Clube: escuro, couro e marfim, elegante;
  - Letreiro: claro, azul-marinho, com a faixa listrada de barbearia no topo e fonte de letreiro;
  - Estúdio: concreto e preto, títulos condensados, moderno.
- Os quatro usam os mesmos blocos, textos e fotos: trocar de estilo não apaga nada. A cor de destaque, a fonte e o formato dos botões continuam ajustáveis.

### Adicionado (páginas extras no site: Galeria e Clube)

- Em "Minha página", o quadro "Páginas extras" liga duas páginas novas no site, que entram no menu:
  - Galeria: as fotos dos trabalhos, com legenda;
  - Clube: os planos de assinatura cadastrados no sistema, com o valor, o que cada um inclui e o botão "Assinar", que leva ao link de assinatura do clube online.
- As duas começam desligadas e funcionam também no domínio próprio (`/galeria` e `/clube`).

### Adicionado (quem faz cada serviço)

- Em Equipe, o botão "Serviços que faz": o dono marca os serviços de cada barbeiro. Com tudo marcado, ele faz todos, inclusive os serviços criados depois.
- Na página de agendamento, ao escolher o serviço, só aparecem os barbeiros que fazem esse serviço, com a foto de cada um (a mesma do site). Os horários livres seguem a mesma regra, e o bot do WhatsApp também.
- No site, cada barbeiro mostra os serviços que faz, e a lista de serviços diz com quem é, quando não são todos que fazem.
- Sem nada marcado, tudo continua como antes: todos fazem tudo.

### Adicionado (horário de funcionamento da unidade)

- Em Configurações, Unidades, o botão "Horário de funcionamento" (dono e gestor): para cada dia, a hora em que a unidade abre e fecha, com intervalo para o almoço, se quiser. Há o atalho "Usar este horário nos outros dias abertos".
- O cliente só consegue marcar dentro desse horário, pelo link, pelo WhatsApp ou no balcão, mesmo que o barbeiro tenha expediente maior. Os dias de trabalho da unidade passam a seguir o horário.
- O site da barbearia mostra esse horário, por exemplo "Terça a sexta, 9h às 12h e 13h às 20h".
- Sem horário cadastrado, tudo continua como antes: vale o expediente da equipe.

### Adicionado (página de agendamento com a cara da barbearia)

- Em "Minha página", o bloco "Página de agendamento": o dono liga o visual da barbearia no link de agendamento, com a cor dos botões, o logotipo, uma foto de capa, um título e um recado, e o link "Ver o site da barbearia" quando o site está publicado.
- Fica separado do site: vale assim que salva, sem precisar publicar. Desligado, a página fica como sempre.

### Adicionado (cabeçalho e rodapé editáveis, botões com link e CSS no site)

- "Minha página" ganhou a aba "Cabeçalho e rodapé":
  - no cabeçalho: mostrar logotipo e nome, só o logotipo ou só o nome; renomear, esconder e mudar a ordem dos itens do menu; o texto do botão principal (por exemplo, "Marcar agora"); até 3 links próprios no menu;
  - no rodapé: ligar e desligar endereço, horário e contatos; um texto livre (CNPJ, formas de pagamento); Facebook, TikTok e YouTube além do Instagram; até 6 links próprios; e a linha "Site e agenda pelo Pente Fino", que o dono pode tirar.
- Bloco novo "Botões com link", em qualquer página: botões para o cardápio, a loja, o Instagram ou o que o dono quiser.
- Na aba Tema, em "Avançado", um CSS personalizado para quem quer ir além do tema. Ele vale só no site da barbearia e não aceita buscar nada de fora.

### Corrigido (ficha do cliente)

- A ficha do cliente ganhou "Editar dados" (dono, gestor e recepção): nome, WhatsApp, e-mail e aniversário. Quem chega pelo bot vem só com nome e WhatsApp, e o aniversário, que dispara a mensagem de aniversário, ficava sem como pôr.

### Alterado (site sem o link de agendamento)

- O site da barbearia pode ser publicado e funciona mesmo com o link de agendamento desligado. Nesse caso, no lugar de "Agendar horário" aparece "Falar no WhatsApp", com o telefone da unidade; os "Agendar" de cada serviço e barbeiro somem. Ligando o link depois, os botões voltam sozinhos.

### Alterado (site da barbearia mais moderno, com movimento)

- O banner entra em etapas (título, texto e botões), com um zoom lento na foto. Embaixo, uma faixa com os serviços e preços corre devagar e para no toque, no mouse ou no botão "Pausar".
- As faixas da página surgem conforme o cliente rola. O cabeçalho fica fixo e ganha um fundo translúcido ao rolar.
- Os cartões de serviço e os depoimentos sobem de leve ao passar o mouse. As fotos dos barbeiros ganham cor, as da galeria aproximam, e os botões têm um brilho que passa.
- Tudo feito só com CSS, sem deixar a página mais pesada, e desligado quando o aparelho pede "reduzir movimento".

### Adicionado (domínio próprio no site da barbearia)

- Em "Minha página", o dono liga o domínio da barbearia (por exemplo, barbeariadocarlos.com.br). O painel mostra o registro que ele cria no DNS, onde comprou o domínio, e confere sozinho quando está apontado.
- Conferido, o site abre no domínio com o cadeado de site seguro, emitido na hora. No domínio, `/servicos`, `/equipe` e `/contato` são as páginas, e `/agendar` é o agendamento.
- O site continua também no endereço do Pente Fino (`/s/<endereço>`).

### Corrigido (site e link de agendamento em endereços separados)

- O site da barbearia ganhou endereço próprio, `/s/<endereço>`, separado do link de agendamento (`/b/<link>`). Trocar o link em Configurações não muda mais o site, e os botões "Agendar" do site sempre levam ao link atual.
- O dono escolhe o endereço do site em "Minha página", que agora mostra os dois endereços para copiar.
- Endereço trocado não quebra mais: quem chega pelo link de agendamento antigo, ou pelo endereço antigo do site, é levado ao novo, inclusive pelo link do bot e pelo que já está impresso ou no Instagram.
- O `/b/<link>` volta a ser sempre a página de agendamento.

### Adicionado (fotos no site da barbearia)

- Em "Minha página", o dono põe fotos no site: o logotipo no topo, a foto do banner, a de "Sobre a casa", a de cada barbeiro e uma galeria nova com os trabalhos, com legenda.
- A foto é reduzida no próprio celular antes de enviar (sobe rápido no 4G) e sai sem os dados da câmera, como a localização.
- No site, as fotos carregam no tamanho certo para a tela e não fazem a página pular. O texto do banner fica legível sobre qualquer foto.

### Adicionado (site da barbearia e "Minha página")

- Cada barbearia ganha um site próprio no endereço do link (`/b/<endereço>`), com quatro páginas: Início, Serviços, Equipe e Contato. O cliente vê a barbearia, os preços, os barbeiros, o endereço com mapa, o horário e as perguntas frequentes; o "Agendar horário" leva ao agendamento de sempre.
- A página já nasce montada, com textos sugeridos. Preços, equipe, horário e nota dos clientes vêm do próprio sistema; a nota só aparece com 5 avaliações ou mais.
- No menu, em Cadastros, a nova tela "Minha página" (dono e gestor) monta o site com blocos:
  - muda a ordem, esconde, tira e põe de volta cada faixa da página, e edita os textos;
  - escreve a especialidade e a apresentação de cada barbeiro, os depoimentos e as perguntas frequentes;
  - escolhe a cor de destaque, a fonte dos títulos, o formato dos botões, a frase do rodapé e o Instagram;
  - vê a prévia ao vivo, no computador e no celular;
  - o rascunho salva sozinho e o cliente só vê a mudança em "Publicar"; "Tirar do ar" volta o link a abrir só o agendamento.
- Enquanto a página não é publicada, o link da barbearia continua abrindo a página de agendamento, como hoje.

### Alterado (menu do painel)

- O atalho "Falar com o suporte" saiu do rodapé do menu (ao lado do nome) e da gaveta do celular. O suporte continua no item Ajuda, que já estava no menu.

### Corrigido (página de agendamento)

- A página de agendamento de barbearia com muitos barbeiros abre bem mais rápido e não falha mais quando vários clientes entram ao mesmo tempo. O preço de cada barbeiro agora sai de uma consulta só.

### Adicionado (administração: resultado dos cupons)

- Em Configurações → Cupons, a nova tabela "Resultado dos cupons" mostra para cada cupom:
  - quantas contas se cadastraram com ele e quantas pagam;
  - a receita das faturas pagas dessas contas;
  - o desconto concedido nelas;
  - o uso por mês nos últimos 6 meses, em barras.
- O cupom com vagas aparece como "Perto de esgotar" ao usar 80% delas e como "Esgotou" no fim. O alerta por e-mail para a equipe continua valendo.

### Adicionado (administração: aviso geral segmentado)

- O aviso geral pode ir só para parte das barbearias: por plano (Básico, Pro, Premium), por situação (em teste ou pagantes) e para contas escolhidas. Os filtros se combinam, por exemplo "Pro e Premium em teste".
- O formulário mostra para quem vai e quantas contas veem hoje. Sem marcar nada, vai para todas.
- A barbearia fora do público não recebe o aviso nem o texto dele.

### Adicionado (administração: métricas de SaaS)

- Os números do negócio ganharam o bloco "Métricas de SaaS", calculado das faturas pagas e só com meses fechados:
  - MRR do último mês, ARPA (média por conta pagante), churn mensal (média de 6 meses) e LTV;
  - tabela do MRR mês a mês, com o que entrou (novo, upgrade) e o que saiu (downgrade, perdido), os pagantes e o churn;
  - MRR e ticket por plano;
  - coortes por mês de cadastro: a fatia das contas que estava pagando em cada mês seguinte.

### Adicionado (chat: aviso no celular da equipe)

- Na aba Chat da administração, o botão "Avisar no celular" liga a notificação no aparelho. Conversa nova e mensagem nova de visitante ou de cliente chegam no celular de quem atende, mesmo com o navegador fechado, uma notificação por conversa.
- Tocar na notificação abre a aba Chat.
- Recebe quem atende o chat (admin, vendedor e suporte). No iPhone, é preciso ter o Pente Fino instalado na tela de início.

### Adicionado (chat: contexto do cliente, avaliação e respostas editáveis)

- Na conversa de um cliente que veio pela Ajuda, quem atende vê o plano, a situação e a nota de saúde da conta, com o botão "Abrir ficha da conta".
- Ao fim da conversa, o visitante ou o cliente responde "Foi útil?". O resumo da aba Chat mostra a porcentagem dos que acharam útil, e cada conversa mostra a avaliação.
- As respostas prontas do chat podem ser editadas em Configurações → Respostas prontas do chat. É possível criar, mudar e tirar respostas, ou voltar às de fábrica. Os marcadores {basico}, {pro}, {premium} e {dias} viram o preço e os dias de teste atuais.

### Adicionado (chat: Ajuda, respostas prontas, conversão e avisos)

- O chat com o suporte agora também fica na Ajuda do painel, para quem já é cliente. Não pede nome nem contato, e a conversa fica ligada à conta. Na administração, essas conversas aparecem com a etiqueta "Cliente".
- Respostas prontas na conversa da administração: preço dos planos, como funciona o teste, importar planilha, comissão, bot e encerrar. Um clique põe o texto na caixa, para ajustar antes de mandar. Os preços vêm da mesma tabela do site.
- Quem conversa no chat do site e depois se cadastra aparece como "Virou cadastro", com o nome da barbearia.
- A aba Chat mostra os últimos 30 dias:
  - conversas;
  - quantas viraram cadastro, em número e porcentagem;
  - o tempo médio da primeira resposta, só das conversas começadas no horário de atendimento;
  - quantas ainda estão sem resposta.
- Avisos do chat em qualquer aba da administração:
  - um bipe e, se o navegador permitir, uma notificação quando chega conversa nova ou mensagem nova de visitante;
  - o número de conversas esperando no título da aba do navegador e na aba Chat;
  - o botão "Ativar avisos do navegador".
- O visitante vê "(1) Nova mensagem" no título da aba do site quando a equipe responde com o chat fechado.

### Adicionado (chat do site com a equipe)

- O site ganhou o chat "Fale com a gente", no lugar do botão do WhatsApp. O visitante deixa o nome e o WhatsApp ou e-mail, escreve a dúvida e entra na fila.
- O visitante vê a posição na fila, quem está atendendo e as respostas, que chegam a cada poucos segundos. A conversa fica guardada no navegador dele.
- Fora do horário (segunda a sexta das 9h às 18h, sábado das 9h às 13h), a mensagem fica guardada, e a equipe responde pelo contato deixado.
- Na administração, a aba "Chat" mostra a fila e as conversas em atendimento. Quem atende assume, responde, encerra e consulta as encerradas. O botão "Chamar no WhatsApp" aparece quando o contato é um telefone.
- O novo alerta "Conversa nova no chat" chega por e-mail na hora para quem marcar em Meus alertas.

### Adicionado (acesso de suporte com a permissão do dono)

- Em Configurações → Acesso do suporte, o dono libera a equipe do Pente Fino a ver o painel por 24 horas, sem passar a senha, e pode cancelar antes.
- Na administração, o admin ou o suporte abre o painel pela ficha da conta ("Abrir painel em modo suporte"), em outra aba.
- No modo suporte:
  - a sessão dura até 1 hora e nunca passa do fim da liberação;
  - é só leitura, e a API recusa qualquer gravação;
  - os telefones e WhatsApp dos clientes ficam escondidos, e as conversas do bot ficam fechadas;
  - uma faixa no topo avisa quem está vendo e até quando.
- Cada liberação e cada entrada ficam na auditoria da barbearia e na da administração.

### Adicionado (administração: nota de saúde da conta)

- Cada conta da lista tem uma nota de saúde de 0 a 100: verde a partir de 70, amarela de 40 a 69 e vermelha abaixo de 40. Embaixo da nota aparece o que mais tira pontos.
- A nota pesa:
  - acessos nos últimos 7 dias;
  - comandas fechadas na semana;
  - primeiros passos da configuração;
  - cobrança em dia;
  - WhatsApp conectado.
- A lista pode ser ordenada por "Risco de cancelamento", com a menor nota primeiro. A planilha exportada leva a nota e os motivos.

### Alterado (administração: listas de Contas e Equipe)

- A lista de Contas ganhou o filtro "Parou em", para achar as barbearias paradas numa etapa do funil (por exemplo, no 1º agendamento) e ligar para elas.
- Na Equipe, quem foi desativado sai da lista. A caixa "Mostrar desativados" mostra de novo e diz quantos são.

### Adicionado (ajuda para a barbearia que parou na configuração)

- Quando a barbearia fica 3 dias parada na mesma etapa da configuração, o dono recebe o e-mail "Ajuda com o próximo passo". Ele tem o título e o porquê do passo e um botão direto para a tela certa.
- As etapas que contam são: serviços com preço, barbeiros, 1º agendamento, 1ª comanda fechada e WhatsApp. O WhatsApp só conta nos planos com o bot.
- O e-mail sai uma vez por etapa, das 9 h às 20 h, e só para contas em teste ou ativas.
- O texto pode ser editado na administração, em Configurações → Modelos de e-mail.

### Adicionado (administração: alertas para a equipe)

- Alertas por e-mail para a equipe da plataforma, conferidos de hora em hora:
  - cadastro novo;
  - teste acabando em até 3 dias sem nenhuma comanda fechada;
  - cobrança vencida;
  - WhatsApp de uma barbearia caído há mais de 2 horas;
  - e-mail que não saiu;
  - nota fiscal recusada;
  - cupom perto de esgotar (80% das vagas) ou esgotado.
- Cada alerta chega uma vez só, e cada pessoa recebe um e-mail só com os tipos que marcou.
- Cada pessoa escolhe os seus em "Meus alertas por e-mail", no fim do Início da administração. Os admins começam recebendo todos.
- Contas internas não geram alerta.

### Adicionado (administração: origem das contas novas)

- Os números do negócio mostram as contas novas do período por origem do cadastro (Google Ads com a campanha, Instagram, direto…), da que mais trouxe para a que menos trouxe. As contas internas ficam de fora.

### Adicionado (administração: funil de ativação)

- Nos números do negócio, o novo bloco "Funil de ativação" mostra quantas contas já fizeram cada etapa e a porcentagem dos cadastros. As etapas são: cadastro, serviços com preço, barbeiros, 1º agendamento, 1ª comanda fechada, WhatsApp conectado e 1º pagamento.
- O funil filtra por período (desde o início ou cadastros dos últimos 30 e 90 dias) e deixa de fora as contas internas.
- Na ficha de cada conta aparece a próxima etapa do funil, para saber onde ajudar.

### Adicionado (site: blog)

- Blog no site (`/blog`). O primeiro post é "Faturamento não é lucro: como saber quanto sobra na barbearia", com as contas de um mês de barbearia.
- Cada post tem data, tempo de leitura, chamada para o teste grátis no meio e no fim e "Leia também".
- Mais cinco posts ficaram como rascunho (título e tópicos), sem ir ao ar.
- O blog entra no sitemap e no rodapé.

### Adicionado (site: calculadoras)

- Três calculadoras grátis, cada uma no seu endereço:
  - lucro por corte;
  - comissão de barbeiro (sobre o preço cheio ou descontando o produto);
  - quanto cobrar pelo corte (preço mínimo com custos fixos, comissão, produto e margem).
- Cada uma explica a conta e mostra um exemplo.
- A home continua com a calculadora de lucro e agora tem link para as outras duas.
- As páginas entram no sitemap e no rodapé.

### Adicionado (site: comparações)

- Novas páginas de comparação: "Pente Fino ou AppBarber?", "Pente Fino ou Trinks?" e "Pente Fino ou Booksy?".
- Cada página mostra:
  - quanto custa para 1, 3 e 5 barbeiros;
  - teste grátis, WhatsApp, comissão, lucro por serviço, nota fiscal e app nas lojas;
  - onde o outro sistema é melhor.
- Todo dado tem a fonte oficial e a data da conferência.
- Nova página "Melhor sistema para barbearia", com cinco perguntas para escolher e a tabela com os quatro sistemas.
- As páginas entram no sitemap e no rodapé.

### Adicionado (site)

- Sete páginas novas no site, uma por assunto que o barbeiro procura no Google:
  - sistema para barbearia;
  - agenda online;
  - controle financeiro;
  - comissão de barbeiro;
  - comanda digital;
  - WhatsApp;
  - aplicativo.
- Cada página tem:
  - uma resposta direta;
  - as telas do sistema;
  - quanto custa (lido da tabela de preços);
  - dúvidas frequentes;
  - o botão para o teste grátis.
- As páginas entram no sitemap e no rodapé ("Recursos").

### Alterado (planos)

- Comissão automática por item e extrato do barbeiro agora fazem parte de todos os planos, inclusive o Básico. Quem já assina o Básico ganha na hora, sem mudar de plano. A página de planos, os selos do site e a comparação de planos foram atualizados.

### Adicionado (saúde do sistema)

- Saúde do sistema → "Servidor": versão em produção e desde quando está no ar, último backup (com
  tamanho, cópia externa e o erro quando falha; fica em destaque se passar de um dia sem backup),
  uso de disco e memória, validade do certificado HTTPS e o último aviso de cobrança que chegou do
  Asaas.
- Limpeza de dados: deixa claro que conta que paga e conta em cortesia nunca são apagadas, e mostra
  quais contas saem nos próximos 7 dias.

### Alterado (configurações da administração)

- Aviso geral: os campos de data e hora dizem que são no horário de Brasília, e uma prévia mostra o
  aviso exatamente como a barbearia vai ver no topo do painel.
- Modelos de e-mail: "Mandar teste para mim" envia o modelo salvo, com dados de exemplo, para o seu
  e-mail, para conferir como chega.
- Planos e preços e Cupons mostram as últimas mudanças, com o link para o histórico completo na
  auditoria (já filtrado).

### Adicionado (equipe da administração)

- Dois papéis novos na Equipe: **Suporte** (lê as contas e a saúde do sistema, sem cobrança nem
  configurações) e **Financeiro** (cobranças, pagamentos e nota fiscal de todas as contas, sem
  equipe nem configurações). Cada um vê só as abas e os botões do seu papel.
- A Equipe mostra quando cada pessoa trocou a senha pela última vez, e desativar alguém pede o
  motivo (fica na auditoria). O papel muda direto na lista.

### Alterado (administração mais legível)

- Auditoria em português: o detalhe de cada ação mostra nomes, valores em reais, datas no horário
  de Brasília e "sim/não", no lugar do código. Dá para carregar mais do que 300 ações e exportar
  em CSV (até 2000, com o mesmo filtro).
- Início da administração: escolha do período nos números (mês atual, últimos 30 dias, mês
  anterior), textos que explicam quando ainda não há dados ("Nenhuma conta paga ainda · contas em
  teste: 3") e números que levam direto para a lista de contas já filtrada.

### Adicionado (sinal)

- "Receber sinal (adiantado)" na comanda: a recepção registra um pagamento antes do atendimento.
  Ele entra no caixa do dia em que foi recebido e é descontado na hora de fechar (se cobrir tudo,
  fecha sem receber mais nada). Ao cancelar, dá para devolver o sinal na hora ou deixar retido; a
  comanda cancelada mostra "Devolver" para depois. O caixa do dia mostra os sinais recebidos e os
  devolvidos.

### Adicionado (preço por barbeiro)

- Perfil → "Meus preços": o barbeiro que cobra diferente da tabela escreve o próprio preço de cada
  serviço. Vale de hoje em diante na comanda dele e quando marcam com ele, pela agenda, pelo
  WhatsApp e pelo link de agendamento (que mostra o preço do barbeiro escolhido). Vazio volta
  para o preço da unidade.

### Alterado (catálogo por unidade)

- Serviços e produtos agora são de cada unidade: no cadastro, "Disponível em" escolhe as unidades.
  Ao trocar a unidade no topo, Serviços, Produtos, a tabela de preços, a comanda, a agenda, o bot
  e o link de agendamento mostram só o que está nela. Unidade nova começa vazia, com o botão
  "Copiar catálogo de outra unidade" (traz os serviços com os preços de hoje e os produtos). O que
  já estava cadastrado continua em todas as unidades de antes.

### Adicionado (escolhas da planilha)

- Preço livre para serviços como química: em Serviços, marque "Preço livre" e, se quiser, o valor
  mínimo e o máximo. Na comanda, o item ganha o botão "Valor" para digitar o que foi cobrado. A
  recepção, o gestor e o dono digitam; o barbeiro só se o dono liberar. A comissão sai do valor
  digitado, e cada valor diferente da tabela fica registrado na comanda.
- Despesas fixas no mês novo: "Copiar fixas do mês anterior" (Financeiro → Despesas) mostra as
  fixas do mês passado para conferir e ajustar o valor antes de copiar; a que já foi lançada à mão
  vem desmarcada. E "Repetir todo mês" na despesa faz ela entrar sozinha no mês seguinte, a pagar.
  Nada é lançado duas vezes.

### Segurança e confiabilidade

- Pagamentos e notas fiscais avisados pelo Asaas são conferidos no próprio Asaas antes de valer:
  um aviso falso, mesmo com o token certo, não marca pagamento nem cria mensalidade do clube.
- O endereço do bot do WhatsApp não fica mais aberto na internet (só a Evolution, por dentro, chama).
- Saúde do sistema: tentativas com o segredo errado (com o IP), worker parado, a última execução de
  cada rotina automática (com "Atrasada") e aviso de segredo curto. Quem erra demais é bloqueado
  por 10 minutos.
- Mensagem do cliente e lembrete do horário não se perdem mais num tropeço do banco: o sistema
  tenta de novo. Lembrete que não entrou na fila volta na rotina de 15 minutos.
- O worker travado é reiniciado sozinho pelo vigia do servidor, com aviso no monitoramento.

### Alterado (clube no resultado do mês)

- A mensalidade do clube entra no faturamento no dia em que é paga (o valor que chega na conta),
  na linha "Clube (mensalidades)": Início, Resultados do mês, meta, projeção, Resumo do dia,
  Financeiro, painel da rede e arquivo do contador (CSV e PDF). Antes, o assinante aparecia como
  cliente sem receita e puxava o ticket para baixo.
- Ticket médio agora conta só o cliente avulso (serviços + produtos ÷ clientes que pagaram na
  hora). Novo cartão "Clube" com mensalidades, atendimentos cobertos e valor por atendimento.

### Adicionado (administração mais prática)

- Ficha da conta: no topo, a próxima cobrança (valor, data e cupom, ou a fatura em aberto), os
  dias que faltam do teste e a ativação ("5 de 8 primeiros passos"). Botão "Chamar no WhatsApp"
  ao lado do telefone do dono, com saudação pronta.
- Notas da equipe em cada conta (o que foi combinado, ligações), com autor e data. A barbearia não
  vê; só o admin escreve, e o vendedor da conta lê.
- Lista de contas com as colunas Ativação e Origem (também na planilha exportada), o nome da
  barbearia preso à esquerda ao rolar para o lado e a ordem "Menos configuradas".
- Vendas por origem: cadastros, quantos ainda estão em teste, pagantes, conversão do teste em
  pagante e receita paga de cada origem (anúncio, campanha, site). Contas internas ficam fora.
- Nova venda: WhatsApp e CPF/CNPJ com máscara, CPF/CNPJ conferido (opcional, o Asaas pede antes da
  cobrança automática), erro em cada campo, dias de teste de 0 a 60 e um resumo do que vai ser
  criado (plano, valor e quando começa a cobrança).

### Corrigido (serviços e administração)

- Serviços: editar o serviço pelo próprio nome (com o lápis), na primeira coluna. Antes o botão
  "Editar" ficava no fim da tabela, fora da tela no notebook, e parecia que não dava para editar.
  Preços e durações não quebram mais em duas linhas.
- Administração → Estender teste: a data sugerida nunca passa do limite de 60 dias.

### Adicionado (medição dos anúncios)

- Conversão do cadastro com o valor do plano (com o cupom) e a moeda, só no sucesso: o Google Ads
  passa a poder dar lance por valor. Sai também com o nome padrão `sign_up`.
- De onde veio cada cadastro: quem chega por anúncio ou campanha (gclid, utm) tem a origem guardada
  (com o aceite de cookies, por 90 dias) e enviada no cadastro. A ficha da conta na
  administração mostra "Veio de: Google Ads · campanha" (ou o site de origem).
- Eventos do funil para os anúncios: planos vistos, troca entre mensal e anual, clique nas chamadas
  para o cadastro (com a posição na página) e começo do preenchimento.

### Alterado (SEO)

- Trilha de navegação para o Google em Planos, Termos e Privacidade.
- `robots.txt` sem regras repetidas; links pessoais de horário fora dos buscadores.
- Política de privacidade explica a origem do cadastro guardada.

### Adicionado (página de agendamento)

- Endereço curto da página da unidade: `/b/<endereço>` (bom para o Instagram). O antigo
  `/agendar?u=<endereço>` redireciona sozinho (301), então link já divulgado continua valendo,
  inclusive o do bot.
- Link compartilhado no WhatsApp e no Instagram mostra a barbearia: "Agende na {barbearia} ·
  {unidade}", os serviços, o preço inicial e uma imagem com o nome.
- Configurações → Link de agendamento → "Aparecer no Google": ligado, a página entra nas buscas
  com os dados da barbearia; desligado (padrão), fica fora do Google.
- Confirmação do agendamento com "Adicionar ao calendário" (arquivo do celular, com lembrete 1 h
  antes).

### Corrigido (acessibilidade)

- Textos secundários (horários da grade da agenda, títulos do menu, metas) com contraste AA nos
  dois temas; antes ficavam abaixo do mínimo no fundo escuro.
- Gráfico de 12 meses: cada barra é alcançável pelo leitor de tela, com o mês e o valor.
- "Como fazer", "Fazer agora" e "Ver como reconectar" com área de toque de 44 px no celular.
- Auditoria automática (axe, WCAG 2.2 AA) em todas as telas do painel, no computador e no
  celular, e nos diálogos abertos.

### Adicionado (painel no dia a dia)

- Serviços: preço de cada serviço (a faixa, quando muda entre unidades), comissão média dos
  barbeiros e quanto sobra por atendimento, com a mesma conta da comanda; ordenar por nome, preço
  ou sobra. Comissão e sobra são do lucro real (Premium) e não aparecem para o barbeiro.
- Agenda: depois de agendar no balcão, a tela fica na Agenda com "Agendado para … · Abrir
  comanda" (antes ia direto para a comanda).
- Comanda: tirar um item tem 5 segundos para "Desfazer".
- Agenda: horário curto (30 min) aparece numa linha só, "10:00 Vitor M. · Corte", com o texto
  inteiro ao passar o mouse; antes o nome do cliente era cortado.
- Assinatura: "Próxima cobrança" diz a data, o valor e a forma de pagamento (ou quantos dias de
  teste faltam), no lugar de "Nada em aberto".
- Ajuda: "Falar com o suporte" no rodapé do menu, levando ao contato da Ajuda, que mostra o
  WhatsApp e o horário do suporte assim que forem cadastrados.

### Corrigido (informação no painel)

- Início: sem meta de faturamento, o card mostra as metas de serviço que existem ("Corte · 0 de 12
  · abaixo do ritmo", ou "2 de 3 no ritmo"); antes dizia "Defina a meta do mês" mesmo com meta.
- Resultados do mês: os 12 meses começam no mês em que a conta foi criada (ou no primeiro mês com
  atendimento, quando o histórico foi importado), sem meses vazios antes, e, com os dois meses
  zerados, a variação diz "sem dados ainda" no lugar de "0% (estável)", também no PDF e na
  planilha.
- Serviços: a coluna "Atendimentos" virou "Conta como" (1 atendimento, 2 atendimentos, 0 extra),
  com a explicação embaixo: é quanto cada serviço soma, não quantas vezes foi feito.
- Financeiro e Início: "Custos operacionais" mostra a comissão e as despesas separadas
  ("comissões 40% · despesas 0%"); antes, "Despesas operacionais: 40%" com as despesas zeradas.
- Comandas: "Imprimir" fica desativado, com o aviso, quando não há comanda no dia.

### Corrigido (falhas invisíveis na administração)

- E-mails que não saíram aparecem na Saúde do sistema: quando, para quem (endereço mascarado),
  qual e-mail, o motivo do servidor de e-mail e as tentativas, com "Reenviar" e "Descartar" (com
  motivo, na auditoria). Falha nas últimas 24 h entra no "Precisa de atenção"; se for de
  boas-vindas ou confirmação de cadastro, como urgente.
- WhatsApp caído há mais de 2 horas entra no "Precisa de atenção" como urgente. Antes, a Saúde
  mostrava a queda e o Início dizia "Tudo em dia por aqui".
- As abas da administração seguem o endereço: abrir um link com `#contas`, digitar o endereço ou
  voltar no navegador troca a aba (antes só valia ao recarregar).
- IP de quem acessa a administração: um jeito só de ler, sem o prefixo `::ffff:`. A Saúde do
  sistema avisa quando os acessos chegam com IP interno (em geral, IPv6 com a rede do Docker só em
  IPv4); o passo a passo para corrigir está em `docs/producao.md`.

### Operação

- CI: a instalação do navegador dos testes tenta de novo quando o espelho do Ubuntu não responde.

### Corrigido (números da administração)

- "Em dia" só para conta que já pagou e não está atrasada. Conta ativa que nunca pagou aparece
  como "Ativa sem cobrança" e entra no "Precisa de atenção" como urgente; cortesia é contada à
  parte e fica fora do MRR. Antes, o Início mostrava ao mesmo tempo MRR R$ 0, "0 pagantes" e
  "Em dia 1".
- Teste que vai além de 60 dias aparece em "Precisa de atenção".

### Adicionado (conta interna)

- Ficha da conta → "Conta interna" (com motivo): contas da própria equipe (testes,
  demonstração, implantação) saem do MRR, dos números, dos gráficos, do "Precisa de atenção" e
  da cobrança manual. A lista de contas mostra o selo, filtra por "Conta interna" e a planilha
  traz a coluna. A barbearia não vê diferença.

### Corrigido (situação da conta na administração)

- Cancelar uma conta agora também cancela a cobrança automática no Asaas. Antes, a barbearia
  cancelada continuava sendo cobrada. Se o Asaas não responder, a conta não é cancelada pela
  metade e a tela pede para tentar de novo.
- "Desbloquear" volta a conta exatamente ao que ela era (o teste mantém a data de fim). Conta
  cancelada não "desbloqueia" mais para ativa sem cobrança: ela é reativada com o próximo passo
  (voltar ao teste até uma data, cobrar a partir de uma data ou cortesia até uma data).
- Teste com limite de 60 dias a partir de hoje. Para mais tempo sem pagar existe a cortesia,
  com motivo e data de fim (no máximo um ano por vez).
- Cobrança manual: a cobrança prevista nasce também para a conta ativa que nunca pagou, a partir
  da data marcada pela administração, e nunca dentro da cortesia.

### Adicionado (cortesia)

- Durante a cortesia, a barbearia vê "Cortesia do Pente Fino até dd/mm/aaaa". No dia seguinte ao
  fim, a cobrança começa sozinha.

### Alterado (oferta de lançamento)

- O cupom `LANCAMENTO` não tem mais limite de vagas: vale para toda barbearia que assinar até
  31/01/2027, como o site e os anúncios prometem. Desconto, prazo e quem já usa continuam iguais.
- Cupom que esgota (os criados com vagas na administração) diz "Este cupom esgotou: as vagas
  acabaram." no cadastro e na assinatura.

### Alterado (nota fiscal das mensalidades)

- A emissão da nota fiscal só liga com os dados fiscais da empresa conferidos no Asaas: sem
  dados fiscais, com inscrição municipal de exemplo (como 123456) ou sem o acesso à prefeitura,
  a tela diz exatamente o que falta (inclusive qual acesso a prefeitura exige, por exemplo o
  certificado digital) e a emissão continua desligada. Dá para deixar tudo preenchido e salvo
  com a emissão desligada; enquanto isso, as mensalidades seguem cobradas como sempre.
- Barbearia: com a emissão ligada, a nota de cada mensalidade aparece na fatura (Configurações
  → Assinatura), com "Baixar" quando emitida.
- Administração: Saúde do sistema mostra se a emissão está ligada, a última nota emitida, as
  que estão a caminho da prefeitura e as que não saíram, com o motivo.

### Corrigido (bot do WhatsApp)

- "Qual o horário de funcionamento?" responde com o endereço e o horário; antes, o bot começava
  um agendamento. Quando a mensagem cita palavras de dois grupos, vale a frase mais longa
  ("horário de funcionamento" ganha de "horário"). As palavras de fábrica de Agendar e Endereço
  mudaram, inclusive nas contas que não tinham mexido nelas.
- O editor do bot avisa quando uma palavra de um grupo está dentro da frase de outro grupo.
- Conversas: com o WhatsApp da unidade desconectado, a conversa mostra "Bot parado: WhatsApp
  desconectado" (vermelho) e o link "Conectar", em vez de "Bot respondendo".

### Corrigido (caixa e comanda)

- O dinheiro entra no caixa do dia em que foi recebido. Antes, receber hoje uma comanda marcada
  para amanhã jogava o valor no caixa de amanhã e abria esse caixa sozinho.
- O caixa não abre mais sozinho: sem caixa aberto, a comanda não é recebida, e a tela oferece
  abrir o caixa com o troco na hora.
- Atendimento de outro dia (ou de hoje que ainda não começou) não pode ser recebido antes de
  acontecer.
- Comanda reaberta pode ser cancelada (com motivo), marcada como falta, remarcada, começada e
  confirmada de novo; antes ficava presa.
- Comanda sem itens não fecha mais com R$ 0,00.

### Corrigido (celular)

- Serviços e Produtos não passam mais da largura do celular: a barra de baixo ficava larga demais
  e saía da tela. Todas as telas do painel são conferidas em 375 px.

### Corrigido (link de agendamento)

- O link de agendamento só liga com pelo menos um serviço com preço e um profissional com
  horário na unidade; a tela diz o que falta, com o atalho para cadastrar.
- Página de agendamento sem serviço disponível: em vez do formulário que não agenda, "Agendamento
  online indisponível" com o WhatsApp, o telefone e o mapa da barbearia.
- O editor do bot avisa quando o link está desligado numa unidade ("Agendar" passaria para um
  atendente quando o bot não consegue marcar pela conversa).

### Adicionado (agendamento)

- Link de agendamento com mais de uma unidade: "Agendar em outra unidade", discreto, abaixo do
  endereço (quem veio pela conversa do WhatsApp da unidade nem vê). O cliente troca sem perder o
  que já escolheu (serviços que a outra unidade faz, nome e WhatsApp) e é avisado do que mudou:
  serviço que lá não tem, preço diferente e barbeiro a escolher de novo.

### Alterado (site)

- Oferta de lançamento visível em todo o site (faixa no topo, fechável) e nos botões de teste;
  some sozinha depois de 31/01/2027 ou quando as vagas acabam.
- Cadastro com o cupom do link já aplicado: preço cheio riscado e preço com desconto; cupom
  inválido avisa. Campo de WhatsApp opcional, "Mostrar senha" e campos obrigatórios marcados.
- Cada promessa que não vem em todos os planos mostra o selo "Pro e Premium" ou "Premium".
- "Economize até R$ 504/ano" (calculado) no lugar de "2 meses grátis", que não batia com a conta.
- "Planos" no topo também no celular; "Ver em 1 minuto" já dá o play no vídeo; a calculadora
  aceita "1.234,56" e leva ao teste.
- Endereço que não existe mostra "Página não encontrada" (404) em vez da tela de login.

### Corrigido (site)

- /planos dizia que o bot de WhatsApp estava "em construção": ele já funciona no Pro e no
  Premium.
- Preços para o Google (dados estruturados) batem com os da página.

### Alterado (resultados do mês)

- **Resultados do mês** no lugar de Métricas e metas, Relatório do mês e Painel da rede: cada
  número do mês num lugar só, em abas (Visão geral, Barbeiros, Serviços e produtos, Canais,
  Agenda e avaliações). Os endereços antigos levam para a página nova.
- O mês sempre comparado do mesmo jeito: no mês corrente, com os mesmos dias do mês anterior
  (o Início comparava com "os 30 dias antes" e mostrava números diferentes do relatório).
- Início mais curto: o dia, as metas e o resumo do mês, com "Ver resultados do mês".
- Resumo do dia só com o dia; a tabela do mês dia a dia está em Resultados do mês e abre o dia.
- Equipe só com profissionais e acessos; o desempenho de cada barbeiro está em Resultados do
  mês → Barbeiros, com a agenda ocupada, a confirmação no prazo e o link para a ficha.
- Barbeiro: as metas ficam em "Hoje" (o item "Metas" saiu do menu).
- Mapa da agenda hora a hora acompanha o mês escolhido (antes, sempre as últimas 4 semanas).

### Corrigido (resultados do mês)

- Lucro negativo que piorou aparecia como alta (de −R$ 10.648 para −R$ 13.732 mostrava
  "+29%" em verde).

### Adicionado (relatório do mês)

- "Relatório do mês" (dono e gestor): o mês contra o anterior em números e em frases (o que
  melhorou, o que piorou), faturamento dos últimos 12 meses, por onde os clientes chegaram,
  quanto cada barbeiro custa e quanto rende (com pontos fortes e fracos) e quanto cada serviço e
  produto pesa no faturamento. No mês corrente, compara com os mesmos dias do mês anterior.
- Relatório do mês: "Agenda ocupada" entre os números comparados com o mês anterior, e "Baixar
  este relatório" em PDF (para imprimir ou mandar ao sócio) e em planilha (CSV, abre no Excel),
  com o mesmo conteúdo da tela.
- Equipe: "Mudar valor fixo" para cadastrar salário ou ajuda de custo além da comissão.

### Adicionado (painel do dia)

- Início com o bloco "Hoje": quanto entrou e quanto ainda vai entrar, atendidos, agenda ocupada,
  quanto precisa entrar por dia para bater a meta, "Precisa de você agora" (cada item leva à tela
  de resolver) e os próximos horários — o dono vê o dia sem trocar de aba.

### Alterado (oferta)

- Plano fundador virou **oferta de lançamento**: cupom `LANCAMENTO`, 30% para sempre para quem
  assinar até 31/01/2027. O contador de vagas só aparece quando restam 5 ou menos, e o bloco some
  quando a oferta acaba. O cupom `FUNDADOR` foi desativado.

### Corrigido (planos)

- `/planos`: clube com cobrança automática pelo link aparece como disponível no Pro (estava "em
  breve" no Premium), e o cartão do Pro não diz mais que clube e bot estão "em breve".

### Adicionado (ajuda)

- Central de ajuda (menu "Ajuda"): busca, artigos passo a passo (WhatsApp, bot, agenda, comanda,
  caixa, lucro, comissões, clube, assinatura, LGPD) e perguntas frequentes.
- Tutorial "Primeiros passos" no Início: 8 passos que se marcam sozinhos conforme a barbearia
  usa o sistema, cada um com "Como fazer" e "Fazer agora".

### Adicionado (LGPD)

- Ficha do cliente (dono): "Baixar os dados" entrega tudo o que o sistema guarda do cliente, e
  "Apagar os dados pessoais" atende o pedido de eliminação (atendimentos e caixa ficam, sem o
  nome).
- Termos com a seção "Dados dos clientes da barbearia" (quem controla, quem opera, fornecedores,
  incidentes); Privacidade cita os fornecedores (versão 2026-11-09).

### Segurança

- Teste que confere a regra de acesso de todas as rotas da API e a separação entre unidades;
  rota nova sem regra não passa no CI.
- Dependabot também para as imagens do servidor (Evolution API, PostgreSQL, Redis, Caddy).

### Operação

- Backup diário também no Backblaze B2 (criptografado), com restauração a partir de lá testada.
- Página pública de status no ar: `https://status.seupentefino.com.br/status/pente-fino`.

### Corrigido (deploy)

- Deploy automático quebrava quando o próprio `implantar.sh` mudava (#125); pasta `status.css`
  criada pelo Docker travava o `status.sh` (#124).

### Adicionado (operação)

- Página pública de status com o visual do Pente Fino (cores, fonte e logo), aplicado pelo
  `status.sh`.
- `infra/backup-externo.sh`: liga a cópia do backup no Backblaze B2 ou no Cloudflare R2 passo a
  passo; `restaurar.sh --externo` restaura direto de lá. O envio passou a ser por cópia com
  retenção por idade (um servidor novo nunca apaga o backup guardado lá fora).

### Adicionado (alerta do WhatsApp)

- WhatsApp da unidade que cai sozinho avisa na hora: aviso na central para dono e gestor,
  notificação no celular e e-mail para os donos com o botão "Reconectar o WhatsApp" (modelo
  editável na administração).

### Adicionado (status)

- `infra/status.sh`: configura o Uptime Kuma de uma vez — monitores do site, API, painel do
  WhatsApp, backup e disco/memória, alerta por e-mail e página pública
  `status.seudominio/status/pente-fino`; grava as URLs push no `.env`.

### Adicionado (limpeza de dados)

- Limpeza automática de dados, todo dia às 3h30: conversas do bot, logins e links vencidos, avisos
  lidos e trabalhos das filas com mais de 90 dias saem; avaliações perdem o comentário (a nota
  fica). Conta criada pelo site sem confirmar o e-mail sai em 7 dias (aviso 2 dias antes); conta
  cancelada ou com o teste vencido sem pagamento sai 90 dias depois (avisos 15 e 3 dias antes).
  Conta com cobrança ativa no Asaas fica retida. Saúde do sistema mostra o que cada execução
  apagou.
- Privacidade e termos com os prazos de guarda (versão 2026-11-08).

### Adicionado (nota fiscal)

- Nota fiscal de serviço (NFS-e) das mensalidades do Pente Fino, emitida pelo Asaas: configuração
  em `/admin` → Configurações (serviço da prefeitura ou código, ISS, retenções, emitir no pagamento
  ou no vencimento), conferência dos dados fiscais no Asaas e "Aplicar às assinaturas atuais". As
  assinaturas novas já saem com a nota ligada.

### Adicionado (clube online)

- Clube online: a barbearia ativa em Clube → "Receber online" uma conta no Asaas; cada plano ganha
  "Copiar link" e "Mandar pelo WhatsApp"; o cliente assina pela página `/assinar` no Pix ou no
  cartão e a mensalidade é cobrada todo mês, caindo direto na conta da barbearia (split). A
  adesão nasce e renova sozinha a cada pagamento; repasses, taxas e saldo na mesma aba; aviso de
  novo assinante na central. "Criar planos sugeridos" monta os planos a partir dos preços.
- Administração: taxa da plataforma sobre o clube online, ajustável em Configurações.

### Segurança

- Cadastro pelo site protegido contra robôs: campo isca invisível, tempo mínimo de preenchimento,
  limite de 3 contas por hora e 10 por dia por conexão e recusa de e-mail descartável.
- Confirmação de e-mail no cadastro pelo site: até clicar no link do e-mail de boas-vindas, a conta
  não agenda, não convida a equipe nem conecta o WhatsApp; aviso no painel com "Reenviar e-mail".

### Alterado

- Página inicial nova: telas reais do sistema no topo (computador e celular), "Faturamento não é
  lucro", vídeo, recursos em mosaico com as telas, calculadora "Quanto sobra de cada corte?",
  comparação com app de agenda comum e planilha, perguntas frequentes atualizadas. Seção de
  depoimentos pronta para quando houver depoimentos reais autorizados.

### Adicionado

- Site público: Google Tag Manager e tag do Google Ads com aviso de cookies e Consent Mode —
  sem "Aceitar", nada de cookie de anúncio; evento `cadastro_concluido` para medir conversão.
  Privacidade atualizada.
- Home: vídeo de 1 minuto do sistema funcionando (agenda, comanda no celular, fechamento, lucro do
  mês e agendamento pelo WhatsApp), gravado da conta de demonstração por roteiro (`apps/web/video`).
- Bot do WhatsApp: depois de escolher um serviço, o cliente pode adicionar outro (corte + barba)
  antes de ir para o horário; o bot mostra o total anotado (Etapa 15.3).
- Cancelar comanda: caixa "Avisar o cliente pelo WhatsApp", que manda o cancelamento com o
  convite para marcar outro horário (Etapa 15.3).
- Mover horário: caixa "Avisar o cliente" também quando muda o horário (antes o aviso saía
  sempre); desmarcada, o cliente não recebe nada (Etapa 15.3).
- Sino de avisos: o primeiro toque pede a permissão do navegador e liga as notificações no
  aparelho; a tela de Avisos mostra o convite enquanto não estiverem ligadas (#109).
- Segurança: 5 senhas erradas seguidas bloqueiam o login daquele e-mail por 15 minutos
  (barbearias e administração); política de conteúdo (CSP) no site (#108, Etapa 21).

### Corrigido

- Arquivos de `/video` eram tratados como página com login e redirecionavam para `/entrar`.
- Teste da administração prática que quebrava o CI do `main` (#108).

## 2026-11-08

### Adicionado

- Administração por abas: Início com "Precisa de atenção" (cobrança vencida, teste acabando,
  dono que não ativou, conta parada), Cobrança de todas as contas, Equipe (dar e tirar acesso
  sem o servidor), Auditoria com filtros, contas com ordenação e planilha (#107, Etapa 15.2).
- Backup diário criptografado do banco e das sessões do WhatsApp, com restauração testada;
  monitoramento (Uptime Kuma em `status.`) e vigia de disco e memória; deploy automático a cada
  merge, com chave restrita (#106, Etapas 17 a 19).
- E-mails com a marca (cabeçalho com a logo, botão amarelo, rodapé com o site), textos novos em
  todos os modelos, e-mail de boas-vindas no cadastro pelo site e aviso de senha alterada
  editável (#105).

## 2026-11-07

### Adicionado

- Sistema no ar em `https://seupentefino.com.br` (o site e o painel no domínio principal; `www`
  e `app.` redirecionam), com HTTPS automático (#100, #103).
- E-mail: botão "Testar conexão" do SMTP e e-mail de teste que mostra a resposta do servidor
  (#101, #103).
- Ícone da aba e do app instalado iguais à logo (#101).

### Corrigido

- Sitemap, robots e prévia de link saíam com `localhost` (#104).
- Imagens Docker de volta ao Node 24 LTS: o Node 25 não traz o `corepack` (#94).
