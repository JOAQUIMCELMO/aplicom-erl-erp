import { Pool } from 'pg';

export async function resetWebnetshopDb(): Promise<void> {
  const url = process.env.WEBNETSHOP_DATABASE_ADMIN_URL;
  if (!url) throw new Error('WEBNETSHOP_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        webnetshop_events, stock_movements, notifications, return_items, returns,
        order_items, orders, cart_items, carts, shipping_options, prices,
        variants, products, categories, visual_preferences, email_outbox
      RESTART IDENTITY CASCADE
    `);
  } finally {
    await pool.end();
  }
}
