import { Pool } from 'pg';

export async function resetAidiaDb(): Promise<void> {
  const url = process.env.AIDIA_DATABASE_ADMIN_URL;
  if (!url) throw new Error('AIDIA_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        aidia_usage, aidia_project_quotas, aidia_subscriptions, aidia_plans,
        email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
