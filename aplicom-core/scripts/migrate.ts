import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { adminPool } from '../src/db/client.js';

const TABELA_CONTROLE = 'aplicom_schema_migrations';
const MARCADOR_BASELINE = '__baseline_0009__';

/** Migrações SQL artesanais, executadas em ordem e fora de transação de tenant. */
export async function migrate() {
  const dir = join(process.cwd(), 'drizzle');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const client = await adminPool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${TABELA_CONTROLE} (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const { rows: marcador } = await client.query<{ filename: string }>(
      `SELECT filename FROM ${TABELA_CONTROLE} WHERE filename = $1`,
      [MARCADOR_BASELINE],
    );

    if (marcador.length === 0) {
      const { rows: anterior } = await client.query<{ existe: boolean }>(`
        SELECT EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'executions'
            AND column_name = 'capability_code'
        ) AS existe
      `);

      if (anterior[0]?.existe) {
        await client.query('BEGIN');
        try {
          for (const file of files) {
            await client.query(
              `INSERT INTO ${TABELA_CONTROLE} (filename) VALUES ($1)
               ON CONFLICT (filename) DO NOTHING`,
              [file],
            );
          }
          await client.query(
            `INSERT INTO ${TABELA_CONTROLE} (filename) VALUES ($1)
             ON CONFLICT (filename) DO NOTHING`,
            [MARCADOR_BASELINE],
          );
          await client.query('COMMIT');
        } catch (erro) {
          await client.query('ROLLBACK');
          throw erro;
        }
        console.log('[aplicom] baseline das migrações 0000–0009 registrado.');
      }
    }

    for (const file of files) {
      const { rows } = await client.query<{ filename: string }>(
        `SELECT filename FROM ${TABELA_CONTROLE} WHERE filename = $1`,
        [file],
      );
      if (rows.length > 0) {
        console.log(`[aplicom] já aplicada: ${file}`);
        continue;
      }

      const sql = await readFile(join(dir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO ${TABELA_CONTROLE} (filename) VALUES ($1)`,
          [file],
        );
        await client.query('COMMIT');
      } catch (erro) {
        await client.query('ROLLBACK');
        throw erro;
      }
      console.log(`[aplicom] aplicando ${file}`);
    }

    await client.query(
      `INSERT INTO ${TABELA_CONTROLE} (filename) VALUES ($1)
       ON CONFLICT (filename) DO NOTHING`,
      [MARCADOR_BASELINE],
    );
  } finally {
    client.release();
  }
}

if (process.argv[1]?.endsWith('migrate.ts')) {
  await migrate().then(() => adminPool.end());
}
