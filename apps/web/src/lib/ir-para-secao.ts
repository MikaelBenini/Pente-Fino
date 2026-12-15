// Atalho para uma parte da página que ainda está carregando: rola até ela e a segura no lugar
// enquanto o que está acima cresce (no celular, os números chegam depois e empurravam a parte
// escolhida para fora da tela). Solta quando a pessoa mexe na tela ou depois de 3 segundos.
const MEXEU = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

export function irParaSecao(id: string): void {
  const alvo = document.getElementById(id);
  if (!alvo) return;
  history.replaceState(null, '', `#${id}`);
  alvo.scrollIntoView({ block: 'start' });
  const segurar = new ResizeObserver(() =>
    alvo.scrollIntoView({ block: 'start', behavior: 'instant' }),
  );
  const soltar = () => {
    segurar.disconnect();
    clearTimeout(prazo);
    for (const e of MEXEU) removeEventListener(e, soltar);
  };
  const prazo = setTimeout(soltar, 3000);
  segurar.observe(document.body);
  for (const e of MEXEU) addEventListener(e, soltar, { passive: true });
}
