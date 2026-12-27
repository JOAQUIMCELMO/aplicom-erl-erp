import { Pool } from 'pg';

export async function resetErlquestyDb(): Promise<void> {
  const url = process.env.ERLQUESTY_DATABASE_ADMIN_URL;
  if (!url) throw new Error('ERLQUESTY_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        response_events, responses, form_events, invitations, questions,
        form_versions, forms, visual_preferences, email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
