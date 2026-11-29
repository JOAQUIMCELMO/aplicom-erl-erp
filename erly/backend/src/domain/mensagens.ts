import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import { conversas, mensagens } from '../db/schema.js';

export interface NovaMensagem {
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  origin?: string;
  templateId?: string | null;
  templateVersion?: number | null;
  moderation?: string;
  executionId?: string | null;
  traceId?: string | null;
}

export async function registrarMensagem(
  tx: BancoTenant,
  tenantId: string,
  entrada: NovaMensagem,
): Promise<typeof mensagens.$inferSelect> {
  const [registro] = await tx.insert(mensagens).values({
    id: uuidv7(),
    tenantId,
    conversationId: entrada.conversationId,
    role: entrada.role,
    content: entrada.content,
    origem: entrada.origin ?? 'consulta_oficial',
    templateId: entrada.templateId ?? null,
    templateVersion: entrada.templateVersion ?? null,
    moderacao: entrada.moderation ?? 'aprovado',
    executionId: entrada.executionId ?? null,
    traceId: entrada.traceId ?? null,
  }).returning();
  await tx.update(conversas)
    .set({ updatedAt: new Date() })
    .where(and(eq(conversas.tenantId, tenantId), eq(conversas.id, entrada.conversationId)));
  return registro!;
}
