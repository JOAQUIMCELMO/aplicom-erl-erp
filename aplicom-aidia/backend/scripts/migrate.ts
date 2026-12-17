import { readdir, readFile } from 'node:fs/promises';
import { Pool } from 'pg';

/** Migrações com tabela de controle: reexecutar é seguro. */
export async function migrate(): Promise<void> {
  const url = process.env.AIDIA_DATABASE_ADMIN_URL;
  if (!url) throw new Error('AIDIA_DATABASE_ADMIN_URL é obrigatório.');
  const pool = new Pool({ connectionString: url, max: 1 });
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS aidia_schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const arquivos = (await readdir(new URL('../drizzle/', import.meta.url)))
      .filter((nome) => nome.endsWith('.sql'))
      .sort();

    for (const arquivo of arquivos) {
      const { rows } = await client.query(
        'SELECT 1 FROM aidia_schema_migrations WHERE filename = $1',
        [arquivo],
      );
      if (rows.length > 0) {
        console.log(`[aidia] já aplicada: ${arquivo}`);
        continue;
      }
      const sql = await readFile(new URL(`../drizzle/${arquivo}`, import.meta.url), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO aidia_schema_migrations (filename) VALUES ($1)',
          [arquivo],
        );
        await client.query('COMMIT');
        console.log(`[aidia] aplicando ${arquivo}`);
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
  await migrate();
}
