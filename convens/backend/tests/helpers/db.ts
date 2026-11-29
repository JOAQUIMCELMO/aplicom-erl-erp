import { Pool } from 'pg';

export async function resetConvensDb(): Promise<void> {
  const url = process.env.CONVENS_DATABASE_ADMIN_URL;
  if (!url) throw new Error('CONVENS_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        order_items, orders, notifications, messages, conversation_tags,
        conversation_events, conversations, contact_events, contacts,
        catalog_items, visual_preferences, email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
