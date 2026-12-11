import { Logger } from '@nestjs/common';
import {
  ProvedorInstagramFalso,
  ProvedorInstagramMeta,
  type ProvedorInstagram,
} from '@pente-fino/instagram';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';

export const PROVEDOR_INSTAGRAM = Symbol('PROVEDOR_INSTAGRAM');

export function criarProvedorInstagram(c: Configuracao): ProvedorInstagram {
  if (c.instagram.provedor === 'falso') {
    if (c.ambiente !== 'test')
      new Logger('Instagram').warn('INSTAGRAM_PROVEDOR=falso: nada vai para a Meta de verdade.');
    return new ProvedorInstagramFalso();
  }
  return new ProvedorInstagramMeta();
}

export const provedorInstagram = {
  provide: PROVEDOR_INSTAGRAM,
  inject: [CONFIGURACAO],
  useFactory: criarProvedorInstagram,
};
