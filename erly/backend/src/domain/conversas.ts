import { and, asc, eq, gte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import { conversas, mensagens } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface Conversa {
  id: string;
  titulo: string;
  status: string;
  retentionDays: number;
  createdAt: Date;
  updatedAt: Date;
}

function mapear(registro: typeof conversas.$inferSelect): Conversa {
  return {
    id: registro.id,
    titulo: registro.titulo,
    status: registro.status,
    retentionDays: registro.retentionDays,
    createdAt: registro.createdAt,
    updatedAt: registro.updatedAt,
  };
}

export async function criarConversa(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
  titulo: string,
  retentionDays: number,
): Promise<Conversa> {
  const [registro] = await tx.insert(conversas).values({
    id: uuidv7(), tenantId, subjectId, titulo, retentionDays,
  }).returning();
  return mapear(registro!);
}

export async function listarConversas(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
): Promise<Conversa[]> {
  const registros = await tx.select().from(conversas)
    .where(and(eq(conversas.tenantId, tenantId), eq(conversas.subjectId, subjectId)))
    .orderBy(asc(conversas.createdAt));
  return registros.map(mapear);
}

export async function obterConversa(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
  id: string,
): Promise<Conversa> {
  const [registro] = await tx.select().from(conversas)
    .where(and(
      eq(conversas.tenantId, tenantId),
      eq(conversas.subjectId, subjectId),
      eq(conversas.id, id),
    ))
    .limit(1);
  if (!registro) throw new AppError('NOT_FOUND', 'Conversa não encontrada para este usuário.');
  return mapear(registro);
}

/** Mensagens só são aceitas em conversa aberta; leitura do histórico continua válida. */
export async function obterConversaAberta(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
  id: string,
): Promise<Conversa> {
  const conversa = await obterConversa(tx, tenantId, subjectId, id);
  if (conversa.status === 'encerrada') {
    throw new AppError('INVALID_STATE', 'A conversa está encerrada e não aceita mensagens.');
  }
  return conversa;
}

export async function encerrarConversa(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
  id: string,
): Promise<Conversa> {
  const conversa = await obterConversa(tx, tenantId, subjectId, id);
  if (conversa.status === 'encerrada') {
    throw new AppError('INVALID_STATE', 'A conversa já está encerrada.');
  }
  const [registro] = await tx.update(conversas)
    .set({ status: 'encerrada', updatedAt: new Date() })
    .where(and(eq(conversas.tenantId, tenantId), eq(conversas.id, id)))
    .returning();
  return mapear(registro!);
}

/** Histórico limitado pela política de retenção da própria conversa (RF-ERL-001). */
export async function historico(
  tx: BancoTenant,
  tenantId: string,
  conversa: Conversa,
): Promise<typeof mensagens.$inferSelect[]> {
  const limite = new Date(Date.now() - conversa.retentionDays * 86_400_000);
  return tx.select().from(mensagens)
    .where(and(
      eq(mensagens.tenantId, tenantId),
      eq(mensagens.conversationId, conversa.id),
      gte(mensagens.createdAt, limite),
    ))
    .orderBy(asc(mensagens.createdAt))
    .limit(100);
}
