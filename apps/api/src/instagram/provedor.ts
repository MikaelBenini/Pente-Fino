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
  const { appId, loginConfigId, appSecret } = c.instagram;
  return new ProvedorInstagramMeta(
    fetch,
    undefined,
    appId && loginConfigId && appSecret
      ? { id: appId, segredo: appSecret, configId: loginConfigId }
      : undefined,
  );
}

export const provedorInstagram = {
  provide: PROVEDOR_INSTAGRAM,
  inject: [CONFIGURACAO],
  useFactory: criarProvedorInstagram,
};
