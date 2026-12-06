import { describe, expect, it } from 'vitest';
import { ehVersaoAntiga } from './versao-nova';

describe('ehVersaoAntiga', () => {
  it('reconhece pedaço da página que sumiu com o deploy', () => {
    expect(ehVersaoAntiga({ name: 'ChunkLoadError', message: '' })).toBe(true);
    expect(ehVersaoAntiga({ message: 'Loading chunk 6123 failed.' })).toBe(true);
    expect(ehVersaoAntiga({ message: 'Loading CSS chunk app-layout failed' })).toBe(true);
    expect(
      ehVersaoAntiga({ message: 'Failed to fetch dynamically imported module: /_next/x.js' }),
    ).toBe(true);
  });

  it('outros erros não recarregam sozinhos', () => {
    expect(ehVersaoAntiga({ message: "Cannot read properties of undefined (reading 'x')" })).toBe(
      false,
    );
    expect(ehVersaoAntiga(null)).toBe(false);
  });
});
