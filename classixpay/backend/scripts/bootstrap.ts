import { Pool } from 'pg';

/** Roda UMA vez por banco, com CLASSIXPAY_BOOTSTRAP_URL apontando para superusuário. */
function literal(valor: string): string {
  if (valor.includes('\u0000')) throw new Error('Senha contém caractere inválido.');
  return `'${valor.replace(/'/g, "''")}'`;
}

function senha(): string {
  const valor = process.env.CLASSIXPAY_APP_PASSWORD;
  if (!valor || valor.trim() === '') {
    throw new Error('CLASSIXPAY_APP_PASSWORD é obrigatório.');
  }
  return valor;
}

export async function bootstrap(): Promise<void> {
  const url = process.env.CLASSIXPAY_BOOTSTRAP_URL;
  if (!url) throw new Error('CLASSIXPAY_BOOTSTRAP_URL é obrigatório.');
  const pool = new Pool({ connectionString: url, max: 1 });
  const client = await pool.connect();
  try {
    const { rows } = await client.query<{ super: boolean }>(
      'SELECT rolsuper AS super FROM pg_roles WHERE rolname = current_user',
    );
    if (rows[0]?.super !== true) {
      throw new Error('CLASSIXPAY_BOOTSTRAP_URL deve apontar para um superusuário.');
    }

    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'classixpay_app') THEN
          CREATE ROLE classixpay_app LOGIN;
        END IF;
      END $$;
    `);
    await client.query(`ALTER ROLE classixpay_app PASSWORD ${literal(senha())}`);
    await client.query(`
      ALTER ROLE classixpay_app NOBYPASSRLS;
      GRANT USAGE ON SCHEMA public TO classixpay_app;
    `);

    const { rows: conferencia } = await client.query<{ bypassrls: boolean }>(
      "SELECT rolbypassrls AS bypassrls FROM pg_roles WHERE rolname = 'classixpay_app'",
    );
    if (conferencia[0]?.bypassrls !== false) {
      throw new Error('Conferência de BYPASSRLS falhou: classixpay_app não pode ter o privilégio.');
    }
    console.log('[classixpay] bootstrap concluído: classixpay_app sem BYPASSRLS.');
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith('bootstrap.ts')) {
  await bootstrap();
}
