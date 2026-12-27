import type { ManifestoEvento } from '../tipos.js';

/**
 * Evento persistido pelo Core na tabela global `outbox_events`, na mesma
 * transação da execução, e entregue depois do commit por HTTP com assinatura
 * HMAC-SHA256 (`OutboxPublisher`). Sem URL configurada, permanece `pending`.
 */
export const manifestoEvento: ManifestoEvento = {
  codigo: 'execution.completed',
  descricao: 'Evento de conclusão de execução persistido pelo APLICOM Core.',
  produtor: 'APLICOM_CORE',
  contrato: 'aplicom-core/src/modules/execution/execute.service.ts',
  entrega: 'outbox_http_hmac',
  tabela: 'outbox_events',
  status: ['pending', 'published', 'failed', 'dead'],
  observacao: 'Entrega HTTP assinada com x-aplicom-signature; tentativas limitadas com backoff e estado dead ao esgotar.',
};
