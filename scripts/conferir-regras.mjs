#!/usr/bin/env node
// Regras do docs/CLAUDE.md conferidas no código, para não depender de alguém lembrar (sugestão
// aprovada pelo dono em 27/11/2026). Roda no CI (pnpm regras:conferir). Cada regra diz o que está
// errado, onde e como corrigir. Exceção legítima: some na lista PERMITIDO da regra, com o motivo.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { textosFixos } from './textos-fixos.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));

function arquivos(dirs, filtro) {
  const saida = [];
  const andar = (d) => {
    for (const nome of readdirSync(d).sort()) {
      const p = join(d, nome);
      if (statSync(p).isDirectory()) {
        if (['node_modules', 'generated', 'dist', '.next', 'test-results'].includes(nome)) continue;
        andar(p);
      } else if (filtro(p)) saida.push(p);
    }
  };
  for (const d of dirs) andar(join(RAIZ, d));
  return saida;
}

const ehTeste = (p) => /\.(test|spec)\.tsx?$|\/test\/|\/e2e\//.test(p);
const fontes = arquivos(
  ['apps/api/src', 'apps/web/src', 'apps/worker/src', 'packages/db/src', 'packages/shared/src'],
  (p) => /\.tsx?$/.test(p) && !ehTeste(p),
);
const ler = (p) => readFileSync(p, 'utf8');
const rel = (p) => relative(RAIZ, p);
const falhas = [];
const falhar = (regra, onde, como) => falhas.push({ regra, onde, como });

// 1. WhatsApp nos botões do cliente: nunca wa.me com o telefone da unidade (testes de 19/11/2026:
//    os três botões levavam a números diferentes). Use whatsappDaUnidade / numeroWhatsappDaUnidade.
for (const p of fontes) {
  ler(p)
    .split('\n')
    .forEach((linha, i) => {
      if (/wa\.me/.test(linha) && /\b(u|unidade|ag\.unidade|unidadeAtual)\.telefone\b/.test(linha))
        falhar(
          'WhatsApp do cliente com o telefone da unidade',
          `${rel(p)}:${i + 1}`,
          'use whatsappDaUnidade(tx, unidade) e linkWaMe(numero, mensagem)',
        );
      if (/linkWhatsapp(DaUnidade)?\(\s*(u|unidade)\.telefone\b/.test(linha))
        falhar(
          'WhatsApp do cliente com o telefone da unidade',
          `${rel(p)}:${i + 1}`,
          'use o campo whatsapp que a API entrega (numeroWhatsappDaUnidade)',
        );
    });
}

// 2. Um telefone, um cliente: buscar cliente por telefone sempre com variantesTelefone (com e sem o
//    nono dígito), nunca pelo valor exato.
for (const p of fontes.filter((f) => /apps\/api|packages\/db/.test(f))) {
  const fonte = ler(p);
  for (const m of fonte.matchAll(
    /cliente\.(findFirst|findUnique|findMany|count)\(\s*\{\s*where:\s*\{\s*telefone(\s*:\s*([^,}\n]+))?/g,
  )) {
    const valor = (m[3] ?? '').trim();
    if (valor.startsWith('{')) continue; // { in: variantesTelefone(...) }
    const linha = fonte.slice(0, m.index).split('\n').length;
    falhar(
      'Cliente buscado pelo telefone exato',
      `${rel(p)}:${linha}`,
      'use where: { telefone: { in: variantesTelefone(telefone) } }',
    );
  }
}

// 3. Multiempresa: toda tabela criada com conta_id precisa de habilitar_isolamento_conta (RLS).
{
  const migracoes = arquivos(['packages/db/prisma/migrations'], (p) => p.endsWith('.sql'));
  const todas = migracoes.map(ler).join('\n');
  const PERMITIDO = new Set([
    // Tabelas criadas antes da função: a migração de RLS liga o isolamento em todas de uma vez.
  ]);
  const antesDaFuncao = todas.indexOf('CREATE FUNCTION habilitar_isolamento_conta');
  for (const m of todas.matchAll(/CREATE TABLE "(\w+)" \(([\s\S]*?)\n\);/g)) {
    const [, tabela, corpo] = m;
    if (!/"conta_id"/.test(corpo) || PERMITIDO.has(tabela)) continue;
    if (m.index < antesDaFuncao) continue; // cobertas pelo laço da migração de RLS
    if (!todas.includes(`habilitar_isolamento_conta('${tabela}')`))
      falhar(
        'Tabela com conta_id sem isolamento por conta (RLS)',
        tabela,
        `acrescente SELECT habilitar_isolamento_conta('${tabela}'); na migração`,
      );
  }
}

// 4. IA (ADR 0007, substituída pela 0020): sem a ADR nova, nenhum SDK de IA; com ela, o SDK só em
//    packages/ia.
{
  const adrSubstituida = /Status:\*\*\s*Substituída/.test(
    ler(join(RAIZ, 'docs/decisoes/0007-bot-sem-ia.md')),
  );
  const pacotes = arquivos(
    ['apps', 'packages'],
    (p) => p.endsWith('package.json') && !p.includes('node_modules'),
  );
  const sdk =
    /"(openai|@anthropic-ai\/[\w-]+|@google\/(genai|generative-ai)|ai|@ai-sdk\/[\w-]+)"\s*:/;
  for (const p of pacotes) {
    if (!sdk.test(ler(p))) continue;
    if (!adrSubstituida)
      falhar(
        'SDK de IA com a ADR 0007 (bot sem IA) em vigor',
        rel(p),
        'a IA entra na Fase 4: aceite a ADR nova (que substitui a 0007) antes',
      );
    // ADR 0020: o SDK de IA fica só em packages/ia (o resto usa o pacote, com as ferramentas).
    else if (!rel(p).startsWith('packages/ia/'))
      falhar(
        'SDK de IA fora de packages/ia',
        rel(p),
        'use o @pente-fino/ia (ADR 0020): o provedor fica atrás dele, com o limite e a medição',
      );
  }
}

// 5. Dinheiro em centavos: nada de parseFloat/toFixed sobre valores monetários nas regras e na API.
for (const p of fontes.filter((f) => /packages\/shared|apps\/api/.test(f))) {
  ler(p)
    .split('\n')
    .forEach((linha, i) => {
      if (/parseFloat\(/.test(linha) && /(valor|preco|preço|total|centavos|reais)/i.test(linha))
        falhar(
          'Dinheiro com ponto flutuante',
          `${rel(p)}:${i + 1}`,
          'trabalhe em centavos (inteiro); para ler o que o usuário digita, use lerMoeda',
        );
    });
}

// 6. Vocabulário por segmento (ADR 0014): texto que a pessoa vê não fixa "barbeiro" nem "barbearia".
for (const a of textosFixos())
  falhar(
    'Texto fixo de barbearia',
    `${a.arquivo}:${a.linha}`,
    'use o vocabulário do segmento: useVocabulario() na tela (v.t("[[o profissional]]")), vocabularioDaConta(tx) na API, ou um texto neutro (equipe, unidade)',
  );

// 7. Instagram (ADR 0026): a Meta só é chamada de dentro de packages/instagram, e o envio de
//    mensagem no Direct exige a AutorizacaoInstagram de podeEnviarNoInstagram (janela de 24 horas,
//    ninguém escreve primeiro). Vale só para o Instagram; o WhatsApp tem as regras dele, e a API
//    oficial (ADR 0038) só é chamada de packages/whatsapp.
{
  const META = /graph\.(facebook|instagram)\.com|rupload\.facebook\.com|api\.instagram\.com/;
  const foraDoPacote = arquivos(
    ['apps/api/src', 'apps/web/src', 'apps/worker/src', 'packages/db/src', 'packages/shared/src'],
    (p) => /\.(tsx?|mjs|js)$/.test(p) && !ehTeste(p),
  );
  for (const p of foraDoPacote)
    ler(p)
      .split('\n')
      .forEach((linha, i) => {
        if (META.test(linha))
          falhar(
            'Chamada à Meta fora de packages/instagram e packages/whatsapp',
            `${rel(p)}:${i + 1}`,
            'use o ProvedorInstagram (@pente-fino/instagram) ou o WhatsappOficial (@pente-fino/whatsapp): limites, erros e regras ficam num lugar só',
          );
      });
  // Todo método que manda mensagem no provedor recebe a autorização da regra.
  for (const p of arquivos(['packages/instagram/src'], (f) => /\.ts$/.test(f) && !ehTeste(f)))
    ler(p)
      .split('\n')
      .forEach((linha, i) => {
        if (/^\s*(async\s+)?enviar\w*\s*\(/.test(linha) && !/AutorizacaoInstagram/.test(linha))
          falhar(
            'Envio no Instagram sem a autorização da regra',
            `${rel(p)}:${i + 1}`,
            'o método recebe autorizacao: AutorizacaoInstagram (de podeEnviarNoInstagram) na mesma linha',
          );
      });
}

// 8. Agenda Google (ADR 0030): o Google só é chamado de dentro de packages/google-agenda.
for (const p of arquivos(
  ['apps/api/src', 'apps/web/src', 'apps/worker/src', 'packages/db/src', 'packages/shared/src'],
  (f) => /\.(tsx?|mjs|js)$/.test(f) && !ehTeste(f),
))
  ler(p)
    .split('\n')
    .forEach((linha, i) => {
      if (
        /googleapis\.com\/(calendar|auth)|oauth2\.googleapis\.com|accounts\.google\.com/.test(linha)
      )
        falhar(
          'Chamada à Agenda Google fora de packages/google-agenda',
          `${rel(p)}:${i + 1}`,
          'use o ProvedorAgendaGoogle (@pente-fino/google-agenda): permissões, limites e erros ficam num lugar só',
        );
    });

// 9. Preço do Pente Fino (ADR 0035): no site e nas telas, sempre o da tabela que vale hoje
//    (tabelaDoSite no servidor, useTabelaPrecos no navegador, marcador de comPrecos no texto).
{
  // Onde a tabela de fábrica pode aparecer: o valor de partida, até a resposta chegar.
  const PARTIDA = /lib\/precos-do-servidor\.tsx$|componentes\/admin\/tabela-precos-admin\.tsx$/;
  const CONSTANTES = /\b(TABELA_ATUAL|TABELA_PADRAO|PRECOS_PLANO|PRECOS_LICENCA|PRECO_[A-Z_]+)\b/;
  const SEM_TABELA =
    /\bprecoPorMes\([^(),]+,[^(),]+(,[^(),]+)?\)|\btextoEconomiaAnual\(\)|\bofertasJsonLd\(\)/;
  for (const p of arquivos(['apps/web/src'], (f) => /\.tsx?$/.test(f) && !ehTeste(f)))
    if (!PARTIDA.test(p))
      ler(p)
        .split('\n')
        .forEach((linha, i) => {
          if (CONSTANTES.test(linha) || SEM_TABELA.test(linha))
            falhar(
              'Preço fixo no código',
              `${rel(p)}:${i + 1}`,
              'use a tabela que vale hoje: tabelaDoSite() no servidor, useTabelaPrecos() no navegador ou o marcador {{bot.mensal}} no texto (comPrecos)',
            );
        });
}

if (falhas.length) {
  console.error(`\n${falhas.length} regra(s) do docs/CLAUDE.md quebrada(s):\n`);
  for (const f of falhas)
    console.error(`- ${f.regra}\n  onde: ${f.onde}\n  como corrigir: ${f.como}\n`);
  process.exit(1);
}
console.log(
  'Regras do docs/CLAUDE.md: tudo certo (WhatsApp do cliente, telefone, RLS, IA, centavos, vocabulário, Instagram, Agenda Google, preços).',
);
