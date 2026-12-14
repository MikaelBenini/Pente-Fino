// Direitos do titular (LGPD, art. 18), Etapa 21: a barbearia (controladora) exporta tudo o que o
// sistema guarda de um cliente e, a pedido dele, apaga os dados pessoais. Comandas e caixa ficam
// (histórico financeiro da barbearia), mas sem nome, telefone ou e-mail.
import { z } from 'zod';

export const NOME_CLIENTE_REMOVIDO = 'Cliente removido (LGPD)';

export const anonimizarClienteSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, { error: 'Conte o motivo (ex.: pedido do cliente pelo WhatsApp em 10/11).' })
    .max(300),
  /** Confirmação digitada na tela: o nome do cliente como está no cadastro. */
  confirmacao: z.string().trim().min(1, { error: 'Digite o nome do cliente para confirmar.' }),
});
export type AnonimizarClienteEntrada = z.infer<typeof anonimizarClienteSchema>;

/** O que o sistema guarda de um cliente, para entregar a ele (arquivo JSON). */
export interface DadosDoCliente {
  geradoEm: string;
  barbearia: string;
  cliente: {
    nome: string;
    telefone: string | null;
    email: string | null;
    aniversario: string | null;
    aceitaMensagens: boolean;
    escolheuEm: string | null;
    cadastradoEm: string;
  };
  anotacoes: { texto: string; criadaEm: string }[];
  horarios: {
    inicio: string;
    unidade: string;
    status: string;
    observacao: string | null;
    respostas: { pergunta: string; resposta: string }[];
  }[];
  atendimentos: {
    data: string;
    unidade: string;
    status: string;
    total: number;
    itens: { descricao: string; quantidade: number; valor: number }[];
  }[];
  clube: { plano: string; status: string; inicio: string; vencimento: string }[];
  avaliacoes: { data: string; nota: number | null; comentario: string | null }[];
  mensagens: { data: string; unidade: string; direcao: string; texto: string }[];
  /** Fichas e anamneses respondidas (Fase 1d), com as respostas. */
  fichas?: {
    nome: string;
    data: string;
    respostas: { pergunta: string; resposta: string }[];
    /** Termo aceito com a ficha (texto e quando), se havia. */
    termo: { texto: string; aceitoEm: string } | null;
  }[];
  /** Fotos de antes e depois guardadas (as imagens são entregues à parte, a pedido). */
  fotos?: { momento: string; legenda: string | null; data: string }[];
}

export interface ResultadoAnonimizar {
  mensagens: number;
  anotacoes: number;
  sessoesBot: number;
  listaEspera: number;
  avaliacoes: number;
  /** Fichas clínicas apagadas (Fase 1d). */
  fichas: number;
  /** Fotos de antes e depois apagadas, com os arquivos (Fase 1d). */
  fotos: number;
}
