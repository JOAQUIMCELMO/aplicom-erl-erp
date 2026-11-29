import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import { notificacoes } from '../db/schema.js';

export interface NovaNotificacao {
  conversationId: string;
  recipient: string;
  subject: string;
  executionId: string;
  idempotencyKey: string;
  traceId: string;
}

export async function buscarNotificacao(
  tx: BancoTenant,
  tenantId: string,
  chave: string,
): Promise<typeof notificacoes.$inferSelect | undefined> {
  const [registro] = await tx.select().from(notificacoes)
    .where(and(eq(notificacoes.tenantId, tenantId), eq(notificacoes.idempotencyKey, chave)))
    .limit(1);
  return registro;
}

export async function registrarNotificacao(
  tx: BancoTenant,
  tenantId: string,
  entrada: NovaNotificacao,
): Promise<typeof notificacoes.$inferSelect> {
  const [registro] = await tx.insert(notificacoes).values({
    id: uuidv7(),
    tenantId,
    ...entrada,
  }).returning();
  return registro!;
}
