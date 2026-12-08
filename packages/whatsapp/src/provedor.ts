import type { StatusConexaoWhatsapp } from '@pente-fino/shared';

export interface EstadoConexao {
  status: StatusConexaoWhatsapp;
  /** Número conectado, só dígitos. */
  numero: string | null;
  /** QR Code para ler no celular (data URL de imagem), só enquanto aguarda a leitura. */
  qr: string | null;
}

/**
 * O que o sistema precisa de um provedor de WhatsApp. Trocar a Evolution API por outro
 * provedor é escrever outra implementação desta interface; o fluxo não muda.
 * Uma instância = um número = uma unidade.
 */
export interface ProvedorWhatsApp {
  readonly nome: string;
  /** Cria a instância se precisar, aponta o webhook e devolve o estado (com QR para ler). */
  conectar(instancia: string, webhookUrl: string): Promise<EstadoConexao>;
  estado(instancia: string): Promise<EstadoConexao>;
  /** Desliga o número da instância (o celular sai de "Aparelhos conectados"). */
  /** Sai da sessão e apaga a instância; falha se ela continuar existindo no provedor. */
  desconectar(instancia: string): Promise<void>;
  enviarTexto(
    instancia: string,
    telefone: string,
    texto: string,
    /** "Digitando..." por este tempo antes de enviar (proteção do número). */
    opcoes?: { digitandoMs?: number },
  ): Promise<{ idExterno: string | null }>;
  /** Foto (JPEG em base64) com a legenda: a foto do item que o cliente perguntou (07/12/2026). */
  enviarImagem(
    instancia: string,
    telefone: string,
    jpegBase64: string,
    legenda: string,
    opcoes?: { digitandoMs?: number },
  ): Promise<{ idExterno: string | null }>;
  /** PDF (base64) como documento, com o nome do arquivo: o anexo da opção do menu (ADR 0025). */
  enviarDocumento(
    instancia: string,
    telefone: string,
    pdfBase64: string,
    nomeArquivo: string,
    opcoes?: { digitandoMs?: number },
  ): Promise<{ idExterno: string | null }>;
}

/** Provedor fora do ar ou recusou o pedido. A mensagem é para o log, não para o cliente. */
export class ErroProvedorWhatsApp extends Error {
  constructor(
    mensagem: string,
    readonly status: number | null = null,
  ) {
    super(mensagem);
    this.name = 'ErroProvedorWhatsApp';
  }
}
