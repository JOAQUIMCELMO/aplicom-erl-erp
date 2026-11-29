import { readdir, readFile } from 'node:fs/promises';
import { Pool } from 'pg';

/** Migrações com tabela de controle: reexecutar é seguro. */
export async function migrate(): Promise<void> {
  const url = process.env.ERLY_DATABASE_ADMIN_URL;
  if (!url) throw new Error('ERLY_DATABASE_ADMIN_URL é obrigatório.');
  const pool = new Pool({ connectionString: url, max: 1 });
  const cliente = await pool.connect();
  try {
    await cliente.query(`
      CREATE TABLE IF NOT EXISTS erly_schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const arquivos = (await readdir(new URL('../drizzle/', import.meta.url)))
      .filter((nome) => nome.endsWith('.sql'))
      .sort();

    for (const arquivo of arquivos) {
      const { rows } = await cliente.query(
        'SELECT 1 FROM erly_schema_migrations WHERE filename = $1',
        [arquivo],
      );
      if (rows.length > 0) {
        console.log(`[erly] já aplicada: ${arquivo}`);
        continue;
      }
      const sql = await readFile(new URL(`../drizzle/${arquivo}`, import.meta.url), 'utf8');
      await cliente.query('BEGIN');
      try {
        await cliente.query(sql);
        await cliente.query('INSERT INTO erly_schema_migrations (filename) VALUES ($1)', [arquivo]);
        await cliente.query('COMMIT');
        console.log(`[erly] aplicada: ${arquivo}`);
      } catch (erro) {
        await cliente.query('ROLLBACK');
        throw erro;
      }
    }
  } finally {
    cliente.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith('migrate.ts')) {
  await migrate();
}
