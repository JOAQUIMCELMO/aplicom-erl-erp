import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { config } from '../config.js';
import { schema } from './schema.js';

export const pool = new Pool({
  connectionString: config.classixprestoDatabaseUrl,
  max: 10,
});

export type TenantDb = NodePgDatabase<typeof schema>;

/**
 * Transação de tenant (D3). O contexto é definido por parâmetro — nunca por
 * interpolação — e vale somente dentro da transação (set_config(..., true)).
 * Sem ele, as políticas fail-closed devolvem zero linhas.
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: TenantDb) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', [
      'app.current_tenant',
      tenantId,
    ]);
    const tx = drizzle(client, { schema });
    const resultado = await fn(tx);
    await client.query('COMMIT');
    return resultado;
  } catch (erro) {
    await client.query('ROLLBACK');
    throw erro;
  } finally {
    client.release();
  }
}

export async function fecharBanco(): Promise<void> {
  await pool.end();
}
