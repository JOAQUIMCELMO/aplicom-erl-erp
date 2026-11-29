import { Pool } from 'pg';

/**
 * Bootstrap privilegiado: cria as roles e as concessões que exigem superusuário.
 * Roda ANTES das migrações, com DATABASE_BOOTSTRAP_URL apontando para o banco
 * de destino. As migrações seguem usando DATABASE_ADMIN_URL (aplicom_operator).
 */
function literal(value: string): string {
  if (value.includes('\u0000')) {
    throw new Error('Senha contém caractere inválido.');
  }
  return `'${value.replace(/'/g, "''")}'`;
}

function senha(nome: string, producao: boolean): string {
  const valor = process.env[nome];
  if (valor) return valor;
  if (producao) {
    throw new Error(`${nome} é obrigatório em produção.`);
  }
  return 'dev';
}

export async function bootstrap(): Promise<void> {
  const url =
    process.env.DATABASE_BOOTSTRAP_URL ??
    'postgres://postgres@127.0.0.1:5432/aplicom';
  const pool = new Pool({ connectionString: url, max: 1 });
  const client = await pool.connect();

  try {
    const { rows } = await client.query<{ super: boolean }>(
      'SELECT rolsuper AS super FROM pg_roles WHERE rolname = current_user',
    );
    if (rows[0]?.super !== true) {
      throw new Error(
        'DATABASE_BOOTSTRAP_URL deve apontar para um superusuário: ' +
        'a criação de roles e a concessão de BYPASSRLS exigem esse privilégio.',
      );
    }

    const producao = (process.env.APP_ENV ?? 'development') === 'production';
    const senhaApp = senha('APLICOM_APP_PASSWORD', producao);
    const senhaOperador = senha('APLICOM_OPERATOR_PASSWORD', producao);

    // CREATE ROLE não aceita parâmetros; o literal é escapado explicitamente.
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_app') THEN
          CREATE ROLE aplicom_app LOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_operator') THEN
          CREATE ROLE aplicom_operator LOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_runtime') THEN
          CREATE ROLE aplicom_runtime NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aplicom_admin') THEN
          CREATE ROLE aplicom_admin NOLOGIN;
        END IF;
      END $$;
    `);

    await client.query(`ALTER ROLE aplicom_app PASSWORD ${literal(senhaApp)}`);
    await client.query(
      `ALTER ROLE aplicom_operator PASSWORD ${literal(senhaOperador)}`,
    );

    // D3: a role de runtime herda permissões, mas NUNCA BYPASSRLS.
    await client.query(`
      GRANT aplicom_runtime TO aplicom_app;
      GRANT aplicom_admin TO aplicom_operator;
      ALTER ROLE aplicom_app NOBYPASSRLS;
      ALTER ROLE aplicom_operator BYPASSRLS;
      GRANT CREATE, USAGE ON SCHEMA public TO aplicom_operator;
      GRANT USAGE ON SCHEMA public TO aplicom_app;
    `);

    const { rows: conferencia } = await client.query<{
      rolname: string;
      bypassrls: boolean;
    }>(
      `SELECT rolname, rolbypassrls AS bypassrls FROM pg_roles
       WHERE rolname IN ('aplicom_app', 'aplicom_operator')
       ORDER BY rolname`,
    );
    const app = conferencia.find((r) => r.rolname === 'aplicom_app');
    const operador = conferencia.find((r) => r.rolname === 'aplicom_operator');
    if (app?.bypassrls !== false || operador?.bypassrls !== true) {
      throw new Error('Conferência de BYPASSRLS falhou após o bootstrap.');
    }

    console.log('[aplicom] bootstrap concluído: aplicom_app sem BYPASSRLS, aplicom_operator com BYPASSRLS.');
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith('bootstrap.ts')) {
  await bootstrap();
}
