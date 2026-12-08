// "Perguntar e guardar" no menu do bot (ADR 0025, etapa 3): confere o que o cliente respondeu
// antes de ir para a ficha. Quem escreve "meu e-mail é ana@gmail.com" ou "123.456.789-09" também
// vale: o bot tira o dado do meio da frase.
import type { CampoGuardado } from './bot.js';

/** Depois de guardar: curto, e o cliente sabe que foi anotado. */
export const TEXTO_ANOTADO = 'Anotado, obrigado! ✅';

/** Quando a resposta não serve: o que mandar de novo, com um exemplo. */
export const DICA_CAMPO_GUARDADO: Readonly<Record<CampoGuardado, string>> = {
  nome: 'Me diga só o seu nome, por favor (ex.: Ana Souza).',
  email: 'Esse e-mail parece incompleto. Mande de novo, por favor (ex.: ana@gmail.com).',
  documento: 'Confira o número, por favor: o CPF tem 11 números e o CNPJ, 14.',
  texto: 'Escreva a sua resposta, por favor.',
};

export type RespostaLida = { ok: true; valor: string } | { ok: false; dica: string };

const so = (s: string) => s.replace(/\D/g, '');

/** CPF com os dois dígitos verificadores certos (e não "111.111.111-11"). */
export function cpfValido(cpf: string): boolean {
  const d = so(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

/** CNPJ com os dois dígitos verificadores certos. */
export function cnpjValido(cnpj: string): boolean {
  const d = so(cnpj);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const digito = (n: number) => {
    const pesos =
      n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return digito(12) === Number(d[12]) && digito(13) === Number(d[13]);
}

function formatarDocumento(d: string): string {
  return d.length === 11
    ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
    : d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

/** "ana souza" → "Ana Souza"; quem já escreveu com maiúscula fica como escreveu. */
function capitalizar(nome: string): string {
  if (nome !== nome.toLowerCase()) return nome;
  return nome.replace(
    /(^|\s)(\p{L})(\p{L}*)/gu,
    (_, espaco: string, primeira: string, resto: string) =>
      ['da', 'de', 'do', 'das', 'dos', 'e'].includes(primeira + resto)
        ? `${espaco}${primeira}${resto}`
        : `${espaco}${primeira.toUpperCase()}${resto}`,
  );
}

/** Confere a resposta do cliente para o campo. */
export function lerRespostaGuardada(campo: CampoGuardado, entrada: string): RespostaLida {
  const texto = entrada.trim().replace(/\s+/g, ' ');
  const falha = { ok: false, dica: DICA_CAMPO_GUARDADO[campo] } as const;
  switch (campo) {
    case 'nome': {
      const nome = texto
        .replace(/^(?:meu nome (?:e|é)|me chamo|sou (?:o|a)|sou|nome:?)\s+/i, '')
        .replace(/[.!]+$/, '')
        .trim();
      if (nome.length < 2 || nome.length > 80 || /\d|@/.test(nome) || !/\p{L}/u.test(nome))
        return falha;
      return { ok: true, valor: capitalizar(nome) };
    }
    case 'email': {
      const achado = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/i.exec(texto);
      return achado ? { ok: true, valor: achado[0].toLowerCase() } : falha;
    }
    case 'documento': {
      const numero = /\d[\d.\-/ ]{9,}\d/.exec(texto)?.[0] ?? '';
      const d = so(numero);
      if ((d.length === 11 && cpfValido(d)) || (d.length === 14 && cnpjValido(d)))
        return { ok: true, valor: formatarDocumento(d) };
      return falha;
    }
    case 'texto':
      return texto ? { ok: true, valor: texto.slice(0, 500) } : falha;
  }
}
