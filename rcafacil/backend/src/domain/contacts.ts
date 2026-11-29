import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { contacts } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoContato {
  name: string;
  email: string;
  kind: 'person' | 'organization';
}

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function criarContato(
  tx: TenantDb,
  tenantId: string,
  input: NovoContato,
) {
  const email = normalizarEmail(input.email);
  const [existente] = await tx
    .select({ id: contacts.id })
    .from(contacts)
    .where(and(eq(contacts.tenantId, tenantId), eq(contacts.email, email)))
    .limit(1);
  if (existente) {
    throw new AppError('INVALID_REQUEST', 'E-mail já cadastrado neste tenant.');
  }

  const [contato] = await tx.insert(contacts).values({
    id: uuidv7(),
    tenantId,
    name: input.name.trim(),
    email,
    kind: input.kind,
  }).returning();
  return contato;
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
