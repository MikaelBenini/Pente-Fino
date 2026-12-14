// O ramo da página em que o visitante está (14/12/2026): na página de estética, "Ativar desconto" e
// "Testar grátis" abriam o cadastro de barbearia ("Nome da barbearia"). Mapa curto, para a faixa e o
// cabeçalho não carregarem os textos de todas as páginas (conferido em contexto-ramo.test.ts).
const RAMO_DA_PAGINA: Readonly<Record<string, string>> = {
  '/barbearia': 'licenca=barbearia',
  '/sistema-para-salao-de-beleza': 'licenca=beleza&segmento=salao',
  '/sistema-para-clinica-de-estetica': 'licenca=estetica&segmento=estetica',
  '/sistema-para-estudio-de-tatuagem': 'licenca=tatuagem&segmento=tatuagem',
  '/bot-de-whatsapp': 'licenca=atendimento',
};

/** O fim do link do cadastro com o ramo da página; o que o botão já diz vale primeiro. */
export function comRamoDaPagina(extra: string, caminho: string | null): string {
  if (/(?:^|&)licenca=/.test(extra)) return extra;
  const ramo = RAMO_DA_PAGINA[caminho ?? ''];
  if (!ramo) return extra;
  return extra ? `${ramo}&${extra}` : ramo;
}
