import { Pool } from 'pg';

export async function resetEntregasDb(): Promise<void> {
  const url = process.env.ENTREGAS_DATABASE_ADMIN_URL;
  if (!url) throw new Error('ENTREGAS_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        entregas_events, notifications, proofs, checkpoints, deliveries,
        routes, drivers, vehicles, delivery_options, zones, visual_preferences,
        email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
