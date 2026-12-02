import { Pool } from 'pg';

export async function resetClassixmailDb(): Promise<void> {
  const url = process.env.CLASSIXMAIL_DATABASE_ADMIN_URL;
  if (!url) throw new Error('CLASSIXMAIL_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        attachments, message_annotations, archived_messages,
        classifications, email_accounts,
        sends, recipients, campaigns, templates, domains, mailboxes,
        visual_preferences, email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
