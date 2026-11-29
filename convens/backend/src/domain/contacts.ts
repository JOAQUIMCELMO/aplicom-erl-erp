import { and, desc, eq, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { contactEvents, contacts } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoContato {
  name: string;
  email: string;
  phone: string;
  tipo: 'cliente' | 'empresa_compradora';
  origem: string;
  consentimento: boolean;
}

function condicaoEmail(tenantId: string, email: string) {
  return and(
    eq(contacts.tenantId, tenantId),
    sql`lower(${contacts.email}) = ${email.toLowerCase()}`,
  );
}

export async function criarContato(
  tx: TenantDb,
  tenantId: string,
  input: NovoContato,
) {
  const email = input.email.trim().toLowerCase();
  const condicao = condicaoEmail(tenantId, email);

  const [existente] = await tx.select().from(contacts).where(condicao).limit(1);
  if (existente) return existente;

  const [criado] = await tx.insert(contacts).values({
    id: uuidv7(),
    tenantId,
    name: input.name,
    email,
    phone: input.phone,
    tipo: input.tipo,
    origem: input.origem,
    oportunidadeRef: null,
    consentimento: input.consentimento,
    anonimizado: false,
  }).onConflictDoNothing().returning();
  if (criado) return criado;

  const [concorrente] = await tx.select().from(contacts).where(condicao).limit(1);
  if (!concorrente) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o contato.');
  }
  return concorrente;
}

export async function listarContatos(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(contacts)
    .where(eq(contacts.tenantId, tenantId))
    .orderBy(desc(contacts.createdAt));
}

export async function buscarContato(
  tx: TenantDb,
  tenantId: string,
  contactId: string,
) {
  const [contato] = await tx
    .select()
    .from(contacts)
    .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, contactId)))
    .limit(1);
  if (!contato) throw new AppError('NOT_FOUND', 'Contato não encontrado.');
  return contato;
}

export async function anonimizarContato(
  tx: TenantDb,
  tenantId: string,
  contactId: string,
  actor: string,
) {
  const contato = await buscarContato(tx, tenantId, contactId);
  const [atualizado] = await tx.update(contacts).set({
    name: '[anonimizado]',
    email: `anonimizado+${contato.id}@invalido.local`,
    phone: '[anonimizado]',
    oportunidadeRef: null,
    consentimento: false,
    anonimizado: true,
    updatedAt: new Date(),
  }).where(and(
    eq(contacts.tenantId, tenantId),
    eq(contacts.id, contactId),
  )).returning();
  if (!atualizado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível anonimizar o contato.');
  }

  await tx.insert(contactEvents).values({
    id: uuidv7(),
    tenantId,
    contactId,
    type: 'anonymized',
    actor,
  });
  return atualizado;
}

export async function vincularOportunidade(
  tx: TenantDb,
  tenantId: string,
  contactId: string,
  oportunidadeRef: string,
  actor: string,
) {
  await buscarContato(tx, tenantId, contactId);
  const [atualizado] = await tx.update(contacts).set({
    oportunidadeRef,
    updatedAt: new Date(),
  }).where(and(
    eq(contacts.tenantId, tenantId),
    eq(contacts.id, contactId),
  )).returning();
  if (!atualizado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível vincular a oportunidade.');
  }

  // Somente metadado: nenhuma chamada de rede e nenhum código do RCAFácil.
  await tx.insert(contactEvents).values({
    id: uuidv7(),
    tenantId,
    contactId,
    type: 'opportunity_linked',
    actor,
  });
  return atualizado;
}
