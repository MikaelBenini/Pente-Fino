// Etapa 3 do fluxo do bot (ADR 0025, 08/12/2026): foto ou PDF junto da resposta, perguntar e
// guardar, ir para outro menu. A API guarda o arquivo; o Testar mostra o anexo e o dado.
import type { INestApplication } from '@nestjs/common';
import type { AnexoOpcao, MenuBot, RespostaSimulacao } from '@pente-fino/shared';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

const pasta = resolve(process.env.FOTOS_DIR ?? '.dados/fotos');
let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

const pdf = Buffer.from('%PDF-1.4\n%fim\n').toString('base64');

describe('anexo da opção do menu', () => {
  it('só o dono envia; PDF fica fora da rota pública; foto ganha o JPEG; o que não é PDF volta', async () => {
    await gestor
      .post('/bot/anexos', { tipo: 'application/pdf', nome: 'Cardápio', dados: pdf })
      .expect(403);
    const doc = (
      await dono
        .post('/bot/anexos', { tipo: 'application/pdf', nome: 'C:\\docs\\Cardápio', dados: pdf })
        .expect(200)
    ).body as AnexoOpcao;
    expect(doc).toMatchObject({ tipo: 'pdf', nome: 'Cardápio.pdf' });
    // Nome comprido: fica em 80 letras com o ".pdf", e o menu salva (revisão de 08/12/2026).
    const longo = (
      await dono
        .post('/bot/anexos', { tipo: 'application/pdf', nome: 'x'.repeat(80), dados: pdf })
        .expect(200)
    ).body as AnexoOpcao;
    expect(longo.nome).toHaveLength(80);
    expect(longo.nome.endsWith('.pdf')).toBe(true);
    expect(existsSync(join(pasta, `${doc.id}.pdf`))).toBe(true);

    const png = (
      await sharp({ create: { width: 32, height: 32, channels: 3, background: '#a70' } })
        .png()
        .toBuffer()
    ).toString('base64');
    const foto = (await dono.post('/bot/anexos', { tipo: 'image/png', dados: png }).expect(200))
      .body as AnexoOpcao;
    expect(foto.tipo).toBe('imagem');
    expect(existsSync(join(pasta, `${foto.id}-wa.jpg`))).toBe(true);

    const falso = Buffer.from('não sou pdf').toString('base64');
    const erro = await dono
      .post('/bot/anexos', { tipo: 'application/pdf', nome: 'x', dados: falso })
      .expect(400);
    expect(erro.body.erro.mensagem).toMatch(/não é um PDF/);
  });

  it('PDF de 3 MB passa (a rota aceita mais que o limite de 1 MB)', async () => {
    const grande = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(3 * 1024 * 1024, 32)]);
    await dono
      .post('/bot/anexos', {
        tipo: 'application/pdf',
        nome: 'Tabela',
        dados: grande.toString('base64'),
      })
      .expect(200);
  });
});

describe('no Testar', () => {
  it('mostra o anexo, segue a pergunta até guardar e vai para o menu que já existe', async () => {
    const doc = (
      await dono
        .post('/bot/anexos', { tipo: 'application/pdf', nome: 'Cardápio', dados: pdf })
        .expect(200)
    ).body as AnexoOpcao;
    const menu: MenuBot = {
      menu: {
        texto: 'Como posso ajudar?',
        opcoes: [
          {
            id: 'cardapio',
            rotulo: 'Cardápio',
            resposta: 'Segue:',
            acao: null,
            submenu: null,
            anexo: doc,
          },
          {
            id: 'cadastro',
            rotulo: 'Cadastro',
            resposta: 'Qual o seu CPF?',
            acao: null,
            submenu: null,
            guardar: 'documento',
          },
          {
            id: 'bolos',
            rotulo: 'Bolos',
            resposta: '',
            acao: null,
            submenu: {
              texto: 'Bolos:',
              opcoes: [
                { id: 'choc', rotulo: 'Chocolate', resposta: 'Hum!', acao: null, submenu: null },
              ],
            },
          },
          {
            id: 'atalho',
            rotulo: 'Ver bolos',
            resposta: '',
            acao: null,
            submenu: null,
            irPara: 'bolos',
          },
        ],
      },
      palavrasChave: [],
    };
    const salvo = (await dono.put('/bot/menu', menu).expect(200)).body as { problemas: unknown[] };
    expect(salvo.problemas).toEqual([]);

    const simular = async (entrada: string, sessao: RespostaSimulacao['sessao'] | null) =>
      (await dono.post('/bot/simular', { unidadeId: a.unidadeA, entrada, sessao }).expect(200))
        .body as RespostaSimulacao;
    const oi = await simular('oi', null);
    const c = await simular('1', oi.sessao);
    expect(c.respostas).toEqual(['Segue:']);
    expect(c.anexos).toEqual([doc]);
    expect(c.respostasDepois).toEqual(['Digite 0 para ver o menu.']);

    const p = await simular('2', oi.sessao);
    expect(p.respostas).toEqual(['Qual o seu CPF?']);
    const g = await simular('529.982.247-25', p.sessao);
    expect(g.dado).toEqual({ campo: 'documento', valor: '529.982.247-25', rotulo: 'Cadastro' });

    const ir = await simular('4', oi.sessao);
    expect(ir.respostas.at(-1)).toMatch(/^Bolos:/);
    expect(ir.sessao.caminho).toEqual(['bolos']);
  });
});
