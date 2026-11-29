import { Pool } from 'pg';

export async function resetErlyDb(): Promise<void> {
  const url = process.env.ERLY_DATABASE_ADMIN_URL;
  if (!url) throw new Error('ERLY_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        erly_notifications, erly_privacy_events, erly_preferences,
        erly_evaluations, erly_context_selections, erly_messages,
        erly_context_documents, erly_prompt_templates, erly_conversations,
        email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
