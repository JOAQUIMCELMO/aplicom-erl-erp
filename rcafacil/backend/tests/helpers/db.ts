import { Pool } from 'pg';

export async function resetRcafacilDb(): Promise<void> {
  const url = process.env.RCAFACIL_DATABASE_ADMIN_URL;
  if (!url) throw new Error('RCAFACIL_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        commissions, goals, proposals, activities, stage_history,
        opportunities, contacts, visual_preferences, email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
