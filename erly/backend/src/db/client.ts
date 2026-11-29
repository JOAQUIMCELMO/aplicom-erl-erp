import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { config } from '../config.js';
import { schema } from './schema.js';

export const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });

export type BancoTenant = NodePgDatabase<typeof schema>;

/** Contexto de tenant por parâmetro, válido somente dentro da transação. */
export async function comTenant<T>(
  tenantId: string,
  operacao: (tx: BancoTenant) => Promise<T>,
): Promise<T> {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('SELECT set_config($1, $2, true)', ['app.current_tenant', tenantId]);
    const tx = drizzle(cliente, { schema });
    const resultado = await operacao(tx);
    await cliente.query('COMMIT');
    return resultado;
  } catch (erro) {
    await cliente.query('ROLLBACK');
    throw erro;
  } finally {
    cliente.release();
  }
}

/** Serializa operações com a mesma chave dentro da transação de tenant. */
export async function travarChave(tx: BancoTenant, chave: string): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${chave}))`);
}

export async function fecharBanco(): Promise<void> {
  await pool.end();
}
