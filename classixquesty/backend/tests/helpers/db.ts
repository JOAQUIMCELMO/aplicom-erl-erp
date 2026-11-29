import { Pool } from 'pg';

export async function resetClassixquestyDb(): Promise<void> {
  const url = process.env.CLASSIXQUESTY_DATABASE_ADMIN_URL;
  if (!url) throw new Error('CLASSIXQUESTY_DATABASE_ADMIN_URL não configurado.');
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
