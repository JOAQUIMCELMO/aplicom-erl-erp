import { Pool } from 'pg';

export async function resetOficinaDb(): Promise<void> {
  const url = process.env.OFICINA_DATABASE_ADMIN_URL;
  if (!url) throw new Error('OFICINA_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        notifications, service_order_events, inspections, appointments,
        service_order_items, budget_approvals, budgets, service_orders,
        plate_history, vehicles, bays, parts, visual_preferences, email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
