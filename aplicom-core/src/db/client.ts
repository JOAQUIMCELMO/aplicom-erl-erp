import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

const globalForDb = globalThis as unknown as {
  aplicomRuntimePool?: Pool;
  aplicomAdminPool?: Pool;
};

function makePool(connectionString: string): Pool {
  return new Pool({ connectionString, max: 10 });
}

/**
 * Pool de runtime: role aplicom_app, herda aplicom_runtime, SEM BYPASSRLS.
 * Toda leitura/escrita de tenant usa este pool dentro de tenantDb().
 */
export const runtimePool =
  globalForDb.aplicomRuntimePool ??
  makePool(
    process.env.DATABASE_URL ??
      'postgres://aplicom_app:dev@127.0.0.1:5432/aplicom',
  );

/**
 * Pool administrativo: role aplicom_operator, herda aplicom_admin e possui
 * BYPASSRLS. Uso restrito a seeds, migrações, catálogo global e verificação
 * de credenciais — nunca ao caminho de dados de tenant.
 */
export const adminPool =
  globalForDb.aplicomAdminPool ??
  makePool(
    process.env.DATABASE_ADMIN_URL ??
      'postgres://aplicom_operator:dev@127.0.0.1:5432/aplicom',
  );

if (process.env.NODE_ENV !== 'production') {
  globalForDb.aplicomRuntimePool = runtimePool;
  globalForDb.aplicomAdminPool = adminPool;
}

export const runtimeDb = drizzle(runtimePool, { schema });
export const adminDb = drizzle(adminPool, { schema });
