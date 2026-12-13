// Horários que o cliente marcou por este aparelho: só o código do link de cada um, guardado no
// próprio celular, para a página (instalada ou não) mostrar "Seus horários" sem login.
const CHAVE = 'pf-meus-horarios';
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;
/** Guarda até um dia depois da hora marcada. */
const SOBRA_MS = 24 * 3_600_000;

export interface HorarioGuardado {
  slug: string;
  token: string;
  inicio: string;
}

/** Só o que ainda vale, do mais próximo ao mais distante; texto estragado vira lista vazia. */
export function lerGuardados(texto: string | null, agora: number): HorarioGuardado[] {
  try {
    const l: unknown = JSON.parse(texto ?? '[]');
    if (!Array.isArray(l)) return [];
    return l
      .filter(
        (h): h is HorarioGuardado =>
          typeof h?.slug === 'string' &&
          typeof h.token === 'string' &&
          TOKEN.test(h.token) &&
          Date.parse(h.inicio) > agora - SOBRA_MS,
      )
      .sort((a, b) => a.inicio.localeCompare(b.inicio))
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function horariosDaqui(slug: string): HorarioGuardado[] {
  try {
    return lerGuardados(localStorage.getItem(CHAVE), Date.now()).filter((h) => h.slug === slug);
  } catch {
    return [];
  }
}

function gravar(mudar: (l: HorarioGuardado[]) => HorarioGuardado[]) {
  try {
    const l = lerGuardados(localStorage.getItem(CHAVE), Date.now());
    localStorage.setItem(CHAVE, JSON.stringify(mudar(l)));
  } catch {
    // Sem armazenamento (navegação anônima): o cliente ainda tem o link do horário.
  }
}

export const guardarHorario = (h: HorarioGuardado) =>
  gravar((l) => [...l.filter((x) => x.token !== h.token), h]);
export const esquecerHorarios = (slug: string) => gravar((l) => l.filter((h) => h.slug !== slug));
