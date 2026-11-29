import { Pool } from 'pg';

export async function resetClassixPrestoDb(): Promise<void> {
  const url = process.env.CLASSIXPRESTO_DATABASE_ADMIN_URL;
  if (!url) throw new Error('CLASSIXPRESTO_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        notifications, expense_events, accounting_batches, closing_exceptions,
        closings, approvals, advances, expenses, policies, visual_preferences,
        email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
