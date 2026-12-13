import { describe, expect, it } from 'vitest';
import { lerZip } from '../../test/ler-zip.js';
import { Zip } from './zip.js';

describe('zip', () => {
  const zip = new Zip(new Date('2026-12-13T15:30:00Z'));
  zip.adicionar('clientes.csv', Buffer.from('nome;telefone\r\nJosé;1\r\n'));
  zip.adicionar('anotações.txt', Buffer.from('ação '.repeat(5000)));
  zip.adicionar('vazio.csv', Buffer.alloc(0));
  const pronto = zip.fechar();

  it('devolve cada arquivo como entrou, com nome acentuado', () => {
    const lido = lerZip(pronto);
    expect([...lido.keys()]).toEqual(['clientes.csv', 'anotações.txt', 'vazio.csv']);
    expect(lido.get('clientes.csv')).toContain('José');
    expect(lido.get('anotações.txt')).toBe('ação '.repeat(5000));
    expect(lido.get('vazio.csv')).toBe('');
    expect(pronto.length).toBeLessThan(2000);
  });
});
