import { and, asc, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  conversationEvents, conversationTags, conversations, messages,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { buscarContato } from './contacts.js';

export interface NovaConversa {
  contactId: string;
  channel: 'whatsapp' | 'email';
  assunto: string;
}

export async function criarConversa(
  tx: TenantDb,
  tenantId: string,
  input: NovaConversa,
) {
  await buscarContato(tx, tenantId, input.contactId);
  const [criada] = await tx.insert(conversations).values({
    id: uuidv7(),
    tenantId,
    contactId: input.contactId,
    channel: input.channel,
    assunto: input.assunto,
    status: 'aberta',
    operator: null,
  }).returning();
  if (!criada) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar a conversa.');
  }
  return criada;
}

export async function listarConversas(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(conversations)
    .where(eq(conversations.tenantId, tenantId))
    .orderBy(desc(conversations.createdAt));
}

export async function buscarConversa(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
) {
  const [conversa] = await tx
    .select()
    .from(conversations)
    .where(and(
      eq(conversations.tenantId, tenantId),
      eq(conversations.id, conversationId),
    ))
    .limit(1);
  if (!conversa) throw new AppError('NOT_FOUND', 'Conversa não encontrada.');
  return conversa;
}

async function atualizarConversa(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
  valores: { status?: string; operator?: string | null },
  tipoEvento: string,
  actor: string,
) {
  await buscarConversa(tx, tenantId, conversationId);
  const [atualizada] = await tx.update(conversations).set({
    ...valores,
    updatedAt: new Date(),
  }).where(and(
    eq(conversations.tenantId, tenantId),
    eq(conversations.id, conversationId),
  )).returning();
  if (!atualizada) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível atualizar a conversa.');
  }

  await tx.insert(conversationEvents).values({
    id: uuidv7(),
    tenantId,
    conversationId,
    type: tipoEvento,
    actor,
  });
  return atualizada;
}

export function atribuirConversa(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
  operator: string,
  actor: string,
) {
  return atualizarConversa(
    tx,
    tenantId,
    conversationId,
    { status: 'em_atendimento', operator },
    'assigned',
    actor,
  );
}

export function encerrarConversa(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
  actor: string,
) {
  return atualizarConversa(
    tx,
    tenantId,
    conversationId,
    { status: 'encerrada' },
    'closed',
    actor,
  );
}

export async function listarEventos(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
) {
  await buscarConversa(tx, tenantId, conversationId);
  const eventos = await tx
    .select()
    .from(conversationEvents)
    .where(and(
      eq(conversationEvents.tenantId, tenantId),
      eq(conversationEvents.conversationId, conversationId),
    ))
    .orderBy(asc(conversationEvents.createdAt), asc(conversationEvents.id));
  return eventos.map((evento) => ({
    type: evento.type,
    actor: evento.actor,
    createdAt: evento.createdAt,
  }));
}

export async function adicionarTag(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
  tag: string,
  actor: string,
) {
  await buscarConversa(tx, tenantId, conversationId);
  const condicao = and(
    eq(conversationTags.tenantId, tenantId),
    eq(conversationTags.conversationId, conversationId),
    eq(conversationTags.tag, tag),
  );

  const [existente] = await tx.select().from(conversationTags)
    .where(condicao).limit(1);
  if (existente) return existente;

  const [criada] = await tx.insert(conversationTags).values({
    id: uuidv7(),
    tenantId,
    conversationId,
    tag,
    actor,
  }).onConflictDoNothing().returning();
  if (criada) return criada;

  const [concorrente] = await tx.select().from(conversationTags)
    .where(condicao).limit(1);
  if (!concorrente) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar a tag.');
  }
  return concorrente;
}

export async function listarTags(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
) {
  await buscarConversa(tx, tenantId, conversationId);
  return tx
    .select()
    .from(conversationTags)
    .where(and(
      eq(conversationTags.tenantId, tenantId),
      eq(conversationTags.conversationId, conversationId),
    ))
    .orderBy(asc(conversationTags.createdAt), asc(conversationTags.id));
}

/** Gravação append-only de mensagem inbound. Nenhum provedor é contactado. */
export async function registrarMensagem(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
  body: string,
) {
  await buscarConversa(tx, tenantId, conversationId);
  const [gravada] = await tx.insert(messages).values({
    id: uuidv7(),
    tenantId,
    conversationId,
    direction: 'inbound',
    body,
    status: 'registrada',
  }).returning();
  if (!gravada) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar a mensagem.');
  }
  return {
    id: gravada.id,
    conversationId: gravada.conversationId,
    direction: gravada.direction,
    body: gravada.body,
    status: gravada.status,
    createdAt: gravada.createdAt,
  };
}

export async function listarMensagens(
  tx: TenantDb,
  tenantId: string,
  conversationId: string,
) {
  await buscarConversa(tx, tenantId, conversationId);
  const gravadas = await tx
    .select()
    .from(messages)
    .where(and(
      eq(messages.tenantId, tenantId),
      eq(messages.conversationId, conversationId),
    ))
    .orderBy(asc(messages.createdAt), asc(messages.id));
  return gravadas.map((mensagem) => ({
    id: mensagem.id,
    conversationId: mensagem.conversationId,
    direction: mensagem.direction,
    body: mensagem.body,
    status: mensagem.status,
    createdAt: mensagem.createdAt,
  }));
}
