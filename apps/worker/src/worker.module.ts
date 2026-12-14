import { Module } from '@nestjs/common';
import { CONFIGURACAO_WORKER, carregarConfiguracaoWorker } from './config.js';
import { EmailsProcessor } from './emails.processor.js';
import { EventosProcessor } from './eventos.processor.js';
import { NotificacoesProcessor } from './notificacoes.processor.js';
import { Banco } from './banco.js';
import { Batimento } from './batimento.js';
import { AlertasProcessor } from './alertas.processor.js';
import { LimpezaProcessor } from './limpeza.processor.js';
import { WhatsappProcessor } from './whatsapp.processor.js';
import { AgendaGoogleProcessor } from './agenda-google.processor.js';
import { EtiquetasWhatsappProcessor } from './etiquetas-whatsapp.processor.js';
import { InstagramProcessor } from './instagram.processor.js';

@Module({
  providers: [
    { provide: CONFIGURACAO_WORKER, useFactory: () => carregarConfiguracaoWorker() },
    EmailsProcessor,
    EventosProcessor,
    NotificacoesProcessor,
    Banco,
    Batimento,
    LimpezaProcessor,
    AlertasProcessor,
    WhatsappProcessor,
    InstagramProcessor,
    AgendaGoogleProcessor,
    EtiquetasWhatsappProcessor,
  ],
})
export class WorkerModule {}
