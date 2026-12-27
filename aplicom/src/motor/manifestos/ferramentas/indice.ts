import type { ManifestoFerramenta } from '../tipos.js';
import { manifestoFerramenta as emailSend } from './email-send.js';
import { manifestoFerramenta as emailInboxSync } from './email-inbox_sync.js';
import { manifestoFerramenta as emailEventIngest } from './email-event_ingest.js';
import { manifestoFerramenta as paymentCharge } from './payment-charge.js';
import { manifestoFerramenta as paymentRefund } from './payment-refund.js';
import { manifestoFerramenta as fiscalDocumentProcess } from './fiscal-document_process.js';
import { manifestoFerramenta as trackingQuery } from './tracking-query.js';
import { manifestoFerramenta as shippingQuote } from './shipping-quote.js';
import { manifestoFerramenta as aiCompletion } from './ai-completion.js';
import { manifestoFerramenta as embeddingCreate } from './embedding-create.js';
import { manifestoFerramenta as moderationCheck } from './moderation-check.js';
import { manifestoFerramenta as surveyCreate } from './survey-create.js';
import { manifestoFerramenta as notificationPush } from './notification-push.js';
import { manifestoFerramenta as whatsappSend } from './whatsapp-send.js';
import { manifestoFerramenta as vehicleDataQuery } from './vehicle-data_query.js';
import { manifestoFerramenta as emailVersionProbe } from './email-version-probe.js';

/**
 * MF declarados: primeiro as ferramentas universais na ordem do catálogo,
 * depois ferramentas de universo teste (nunca exportadas no catálogo universal).
 */
export const MANIFESTOS_FERRAMENTAS: readonly ManifestoFerramenta[] = [
  emailSend,
  emailInboxSync,
  emailEventIngest,
  paymentCharge,
  paymentRefund,
  fiscalDocumentProcess,
  trackingQuery,
  shippingQuote,
  aiCompletion,
  embeddingCreate,
  moderationCheck,
  surveyCreate,
  notificationPush,
  whatsappSend,
  vehicleDataQuery,
  emailVersionProbe,
] as const;

export function obterManifestoFerramenta(codigo: string): ManifestoFerramenta | undefined {
  return MANIFESTOS_FERRAMENTAS.find((manifesto) => manifesto.codigo === codigo);
}
