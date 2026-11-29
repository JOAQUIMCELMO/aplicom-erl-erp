import { Pool } from 'pg';

export async function resetAidiaDb(): Promise<void> {
  const url = process.env.AIDIA_DATABASE_ADMIN_URL;
  if (!url) throw new Error('AIDIA_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(`
      TRUNCATE TABLE
        aidia_usage, aidia_guard_events, aidia_task_policies, aidia_tenant_limits,
        aidia_project_quotas, aidia_subscriptions, aidia_plans, email_outbox
      RESTART IDENTITY CASCADE
    `);
    await pool.query('REFRESH MATERIALIZED VIEW mv_aidia_weekly_finops');
  } finally {
    await pool.end();
  }
}

export async function atualizarFinops(): Promise<void> {
  const url = process.env.AIDIA_DATABASE_ADMIN_URL;
  if (!url) throw new Error('AIDIA_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query('REFRESH MATERIALIZED VIEW mv_aidia_weekly_finops');
  } finally {
    await pool.end();
  }
}

/** A tabela de eventos é append-only para a role de runtime; a limpeza é administrativa. */
export async function limparEventosGuard(workflowRef: string): Promise<void> {
  const url = process.env.AIDIA_DATABASE_ADMIN_URL;
  if (!url) throw new Error('AIDIA_DATABASE_ADMIN_URL não configurado.');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query('DELETE FROM aidia_guard_events WHERE workflow_ref = $1', [workflowRef]);
    await pool.query('DELETE FROM aidia_usage WHERE workflow_ref = $1', [workflowRef]);
  } finally {
    await pool.end();
  }
}
