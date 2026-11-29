import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import { preferencias } from '../db/schema.js';

export interface Preferencia {
  chave: string;
  valor: string;
}

export async function listarPreferencias(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
): Promise<Preferencia[]> {
  const registros = await tx.select().from(preferencias)
    .where(and(eq(preferencias.tenantId, tenantId), eq(preferencias.subjectId, subjectId)));
  return registros.map((registro) => ({ chave: registro.chave, valor: registro.valor }));
}

export async function definirPreferencia(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
  chave: string,
  valor: string,
): Promise<Preferencia> {
  const [atual] = await tx.select().from(preferencias)
    .where(and(
      eq(preferencias.tenantId, tenantId),
      eq(preferencias.subjectId, subjectId),
      eq(preferencias.chave, chave),
    ))
    .limit(1);
  if (atual) {
    const [registro] = await tx.update(preferencias)
      .set({ valor, updatedAt: new Date() })
      .where(and(eq(preferencias.tenantId, tenantId), eq(preferencias.id, atual.id)))
      .returning();
    return { chave: registro!.chave, valor: registro!.valor };
  }
  await tx.insert(preferencias).values({
    id: uuidv7(), tenantId, subjectId, chave, valor,
  });
  return { chave, valor };
}
