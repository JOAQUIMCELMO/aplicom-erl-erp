import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import { avaliacoes, mensagens } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovaAvaliacao {
  messageId: string;
  nota: number;
  correcao: string;
  motivo: string;
}

export interface Avaliacao {
  id: string;
  messageId: string;
  nota: number;
  correcao: string;
  motivo: string;
  createdAt: Date;
}

export async function registrarAvaliacao(
  tx: BancoTenant,
  tenantId: string,
  entrada: NovaAvaliacao,
): Promise<Avaliacao> {
  if (!Number.isInteger(entrada.nota) || entrada.nota < 1 || entrada.nota > 5) {
    throw new AppError('INVALID_REQUEST', 'A nota deve ser inteira de 1 a 5.');
  }
  if (entrada.motivo.trim().length < 3) {
    throw new AppError('INVALID_REQUEST', 'O motivo da avaliação é obrigatório.');
  }
  const [mensagem] = await tx.select({ id: mensagens.id }).from(mensagens)
    .where(and(eq(mensagens.tenantId, tenantId), eq(mensagens.id, entrada.messageId)))
    .limit(1);
  if (!mensagem) throw new AppError('NOT_FOUND', 'Mensagem não encontrada para avaliação.');

  const [anterior] = await tx.select({ id: avaliacoes.id }).from(avaliacoes)
    .where(and(eq(avaliacoes.tenantId, tenantId), eq(avaliacoes.messageId, entrada.messageId)))
    .limit(1);
  if (anterior) throw new AppError('CODE_CONFLICT', 'Esta mensagem já foi avaliada.');

  const [registro] = await tx.insert(avaliacoes).values({
    id: uuidv7(),
    tenantId,
    messageId: entrada.messageId,
    nota: entrada.nota,
    correcao: entrada.correcao,
    motivo: entrada.motivo,
  }).returning();
  return {
    id: registro!.id,
    messageId: registro!.messageId,
    nota: registro!.nota,
    correcao: registro!.correcao,
    motivo: registro!.motivo,
    createdAt: registro!.createdAt,
  };
}

export async function listarAvaliacoes(
  tx: BancoTenant,
  tenantId: string,
  conversationId: string,
): Promise<(Avaliacao & { messageId: string })[]> {
  const registros = await tx.select({
    id: avaliacoes.id,
    messageId: avaliacoes.messageId,
    nota: avaliacoes.nota,
    correcao: avaliacoes.correcao,
    motivo: avaliacoes.motivo,
    createdAt: avaliacoes.createdAt,
  }).from(avaliacoes)
    .innerJoin(mensagens, eq(avaliacoes.messageId, mensagens.id))
    .where(and(
      eq(avaliacoes.tenantId, tenantId),
      eq(mensagens.conversationId, conversationId),
    ));
  return registros;
}
