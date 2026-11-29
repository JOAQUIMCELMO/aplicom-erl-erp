import { Pool } from 'pg';

export async function resetClassixpayDb(): Promise<void> {
  const url = process.env.CLASSIXPAY_DATABASE_ADMIN_URL;
  if (!url) throw new Error('CLASSIXPAY_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        notifications, disputes, reconciliation_reviews, statements, refunds,
        subscription_events, subscriptions, charges, visual_preferences,
        email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
