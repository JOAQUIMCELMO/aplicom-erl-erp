import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const MIGRACOES = ['0000_init.sql', '0001_email_outbox.sql'] as const;
const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'drizzle');

export async function migrar(): Promise<void> {
  const url = process.env.CLINIC_DATABASE_ADMIN_URL;
  if (!url) throw new Error('CLINIC_DATABASE_ADMIN_URL é obrigatório.');
  const pool = new Pool({ connectionString: url, max: 1 });
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    for (const arquivo of MIGRACOES) {
      const { rows } = await client.query('SELECT 1 FROM _migrations WHERE id = $1', [arquivo]);
      if (rows.length > 0) continue;
      const sql = readFileSync(join(DIR, arquivo), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO _migrations (id) VALUES ($1)', [arquivo]);
        await client.query('COMMIT');
        console.log(`[clinic] migração aplicada: ${arquivo}`);
      } catch (erro) {
        await client.query('ROLLBACK');
        throw erro;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith('migrate.ts')) {
  await migrar();
}
