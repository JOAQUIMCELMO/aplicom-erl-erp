import { describe, expect, it } from 'vitest';
import {
  OUTBOX_EMAIL_EVENTO, OUTBOX_EMAIL_STATUS, chaveOutboxEmail,
  criarRegistroOutboxEmail, registroFalhado, registroPublicado,
} from '../src/index.js';

const tenantId = '11111111-1111-4111-8111-111111111111';
const params = {
  tenantId,
  aggregateType: 'notifications',
  aggregateId: '22222222-2222-4222-8222-222222222222',
  evento: OUTBOX_EMAIL_EVENTO,
} as const;

describe('outbox síncrono de email.send', () => {
  it('gera chave determinística por tenant, agregado e evento', () => {
    const chave = chaveOutboxEmail(params);
    expect(chave).toBe(chaveOutboxEmail(params));
    expect(chave).toContain(tenantId);
    expect(chave).toContain('email.send');
    expect(chaveOutboxEmail({ ...params, aggregateType: 'charges' })).not.toBe(chave);
  });

  it('recusa parâmetros inválidos antes de criar o registro', () => {
    expect(() => criarRegistroOutboxEmail({ ...params, tenantId: 'tenant' })).toThrow();
    expect(() => criarRegistroOutboxEmail({ ...params, aggregateType: 'Notificações' })).toThrow();
  });

  it('nasce pendente e registra publicação ou falha sem perder a chave', () => {
    const registro = criarRegistroOutboxEmail(params);
    expect(registro.status).toBe(OUTBOX_EMAIL_STATUS.pendente);
    expect(registro.idempotencyKey).toBe(chaveOutboxEmail(params));

    const publicado = registroPublicado(registro, {
      execution_id: 'exec-1', trace_id: 'rastro-1', connector_version: 'demo',
    });
    expect(publicado.status).toBe(OUTBOX_EMAIL_STATUS.publicado);
    expect(publicado.executionId).toBe('exec-1');
    expect(publicado.traceId).toBe('rastro-1');
    expect(publicado.idempotencyKey).toBe(registro.idempotencyKey);

    const falhado = registroFalhado(registro, 'CONNECTOR_UNAVAILABLE');
    expect(falhado.status).toBe(OUTBOX_EMAIL_STATUS.falhou);
    expect(falhado.erro).toBe('CONNECTOR_UNAVAILABLE');
    expect(falhado.idempotencyKey).toBe(registro.idempotencyKey);
  });
});
