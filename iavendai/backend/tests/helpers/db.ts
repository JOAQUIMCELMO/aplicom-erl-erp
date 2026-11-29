import { Pool } from 'pg';

export async function resetIavendaiDb(): Promise<void> {
  const url = process.env.IAVENDAI_DATABASE_ADMIN_URL;
  if (!url) throw new Error('IAVENDAI_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        iavendai_events, notifications, reconciliations, statement_lines,
        inventory_movements, inventory_balances, inventory_locations,
        inventory_items, journal_lines, journal_entries,
        account_reclassifications, accounts, periods,
        departments, cost_centers, branches, organizations, visual_preferences,
        email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
