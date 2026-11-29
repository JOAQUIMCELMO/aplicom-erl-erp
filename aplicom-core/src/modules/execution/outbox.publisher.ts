import { createHmac } from 'node:crypto';
import { AppError } from '../../shared/errors.js';

/** Evento já persistido, entregue ao publicador depois do commit. */
export interface OutboxPublishEvent {
  id: string;
  tenantId: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: unknown;
  attempts: number;
}

export interface OutboxPublisher {
  publicar(evento: OutboxPublishEvent): Promise<void>;
}

/**
 * Publicação HTTP configurável. É infraestrutura do Core, não integração com
 * fornecedor: a URL é definida pela E R L e o segredo nunca sai do backend.
 * Sem URL, nenhum publicador é criado e os eventos permanecem `pending`.
 */
export function criarPublicador(config: {
  url?: string;
  secret?: string;
}): OutboxPublisher | null {
  const url = config.url;
  if (!url) return null;

  const secret = config.secret;
  if (!secret) {
    throw new AppError('INTERNAL_ERROR', {
      message: 'OUTBOX_PUBLISHER_SECRET é obrigatório quando a URL é definida.',
    });
  }

  return {
    async publicar(evento) {
      const corpo = JSON.stringify({
        event_id: evento.id,
        tenant_id: evento.tenantId,
        aggregate_type: evento.aggregateType,
        aggregate_id: evento.aggregateId,
        event_type: evento.eventType,
        payload: evento.payload,
        attempts: evento.attempts + 1,
      });
      const assinatura = createHmac('sha256', secret).update(corpo).digest('hex');

      let resposta: Response;
      try {
        resposta = await fetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-aplicom-signature': `sha256=${assinatura}`,
            'x-aplicom-event-id': evento.id,
            'x-idempotency-key': evento.id,
          },
          body: corpo,
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        throw new AppError('CONNECTOR_UNAVAILABLE', {
          message: 'Publicador de eventos indisponível.',
        });
      }

      if (!resposta.ok) {
        throw new AppError('PROVIDER_ERROR', {
          message: `Publicador recusou o evento (HTTP ${resposta.status}).`,
        });
      }
    },
  };
}
