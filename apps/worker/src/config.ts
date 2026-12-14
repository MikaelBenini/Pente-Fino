// Configuração do worker, validada na subida.
import { z } from 'zod';

const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  REDIS_URL: z.string().startsWith('redis://'),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  EMAIL_FROM: z.string().min(3),
  /** Decifra a senha do SMTP configurado na administração; sem ela, só vale o SMTP do .env. */
  PLATAFORMA_CHAVE: z
    .string()
    .default('')
    .refine((v) => v === '' || Buffer.from(v, 'base64').length === 32, {
      error: 'precisa de 32 bytes em base64',
    }),
  DATABASE_URL: z.string().startsWith('postgresql://'),
  /** Admin F3: conexão da administração, para os alertas da equipe; sem ela, sem alertas. */
  DATABASE_PLATAFORMA_URL: z.string().startsWith('postgresql://').optional(),
  /**
   * Fase 4 (ADR 0020): nossa chave da Anthropic, para as contas que usam os créditos do Pente Fino.
   * Sem ela, só a chave própria de cada barbearia funciona.
   */
  ANTHROPIC_API_KEY_CREDITOS: z.string().default(''),
  /** Endereço do painel, para o link de agendamento nas respostas do bot. */
  APP_URL: z.url().transform((u) => u.replace(/\/$/, '')),
  /** Instagram adicional (ADR 0026): renovação diária dos tokens; falso nos testes. */
  INSTAGRAM_PROVEDOR: z.enum(['meta', 'falso']).default('meta'),
  /** Agenda Google (ADR 0030): as chaves do aplicativo; sem elas, nada é sincronizado. */
  GOOGLE_AGENDA_PROVEDOR: z.enum(['google', 'falso']).default('google'),
  GOOGLE_AGENDA_CLIENT_ID: z.string().trim().default(''),
  GOOGLE_AGENDA_CLIENT_SECRET: z.string().trim().default(''),
  WHATSAPP_PROVEDOR: z.enum(['evolution', 'falso']).default('evolution'),
  /** API oficial do WhatsApp (ADR 0038): o acesso de cada unidade fica cifrado no banco. */
  WHATSAPP_OFICIAL_PROVEDOR: z.enum(['meta', 'falso']).default('meta'),
  EVOLUTION_API_URL: z.url().default('http://localhost:8080'),
  EVOLUTION_API_KEY: z.string().default(''),
  /**
   * Banco da Evolution (ADR 0029): a cópia que ela guarda das conversas sai no prazo de cada
   * unidade (90 dias, o padrão). Sem ele (desenvolvimento), nada é apagado lá.
   */
  EVOLUTION_DATABASE_URL: z.string().startsWith('postgresql://').optional(),
  /** Redis da Evolution (ADR 0032), só para leitura: o telefone por trás do número escondido. */
  EVOLUTION_REDIS_URL: z.string().startsWith('redis://').optional(),
  /**
   * Pasta das fotos (a mesma da API): a foto do item sai daqui no WhatsApp. Em produção, o volume
   * das fotos montado só para leitura; em desenvolvimento, a pasta padrão da API.
   */
  FOTOS_DIR: z.string().min(1).default('../api/.dados/fotos'),
  /** Push do PWA; sem as chaves, as notificações no celular ficam desligadas. */
  VAPID_CHAVE_PUBLICA: z.string().default(''),
  VAPID_CHAVE_PRIVADA: z.string().default(''),
  VAPID_CONTATO: z.string().default('mailto:suporte@pentefino.dev'),
});

export type ConfiguracaoWorker = z.infer<typeof esquema>;
export const CONFIGURACAO_WORKER = Symbol('CONFIGURACAO_WORKER');

export function carregarConfiguracaoWorker(
  env: NodeJS.ProcessEnv = process.env,
): ConfiguracaoWorker {
  const r = esquema.safeParse(env);
  if (!r.success) {
    const linhas = r.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Configuração do worker inválida. Confira o .env:\n${linhas.join('\n')}`);
  }
  return r.data;
}
