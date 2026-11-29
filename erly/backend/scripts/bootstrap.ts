import { Pool } from 'pg';

/** Roda UMA vez por banco, com ERLY_BOOTSTRAP_URL apontando para superusuário. */
function literal(valor: string): string {
  if (valor.includes('\u0000')) throw new Error('Senha contém caractere inválido.');
  return `'${valor.replace(/'/g, "''")}'`;
}

function senhaDaAplicacao(): string {
  const valor = process.env.ERLY_APP_PASSWORD;
  if (!valor || valor.trim() === '') throw new Error('ERLY_APP_PASSWORD é obrigatório.');
  return valor;
}

export async function bootstrap(): Promise<void> {
  const url = process.env.ERLY_BOOTSTRAP_URL;
  if (!url) throw new Error('ERLY_BOOTSTRAP_URL é obrigatório.');
  const pool = new Pool({ connectionString: url, max: 1 });
  const cliente = await pool.connect();
  try {
    const { rows } = await cliente.query<{ super: boolean }>(
      'SELECT rolsuper AS super FROM pg_roles WHERE rolname = current_user',
    );
    if (rows[0]?.super !== true) {
      throw new Error('ERLY_BOOTSTRAP_URL deve apontar para um superusuário.');
    }

    await cliente.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erly_app') THEN
          CREATE ROLE erly_app LOGIN;
        END IF;
      END $$;
    `);
    await cliente.query(`ALTER ROLE erly_app PASSWORD ${literal(senhaDaAplicacao())}`);
    await cliente.query(`
      ALTER ROLE erly_app NOBYPASSRLS;
      GRANT USAGE ON SCHEMA public TO erly_app;
    `);

    const { rows: conferencia } = await cliente.query<{ bypassrls: boolean }>(
      "SELECT rolbypassrls AS bypassrls FROM pg_roles WHERE rolname = 'erly_app'",
    );
    if (conferencia[0]?.bypassrls !== false) {
      throw new Error('Conferência de privilégio falhou: erly_app não pode desativar RLS.');
    }
    console.log('[erly] bootstrap concluído: erly_app sem privilégio de desativação de RLS.');
  } finally {
    cliente.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith('bootstrap.ts')) {
  await bootstrap();
}
