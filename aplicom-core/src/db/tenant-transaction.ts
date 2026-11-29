import { sql } from 'drizzle-orm';
import { runtimeDb } from './client.js';

/**
 * Toda leitura/escrita de dados de tenant passa por aqui.
 * SET LOCAL exige transação: sem isso o contexto RLS vaza entre requisições.
 * A role de runtime não tem BYPASSRLS — sem contexto, zero linhas.
 */
export type TenantTransaction = Parameters<
  Parameters<typeof runtimeDb.transaction>[0]
>[0];

export async function tenantDb<T>(
  tenantId: string,
  fn: (tx: TenantTransaction) => Promise<T>,
): Promise<T> {
  return runtimeDb.transaction(async (tx) => {
    // SET LOCAL não aceita parâmetros; set_config(..., true) é o equivalente
    // parametrizado e mantém o escopo da transação.
    await tx.execute(sql`SELECT set_config('app.current_tenant', ${tenantId}, true)`);
    return fn(tx);
  });
}
