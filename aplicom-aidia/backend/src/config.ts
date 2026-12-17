/** Configuração validada na inicialização. Nenhum valor inválido é "corrigido". */
function obrigatorio(nome: string): string {
  const valor = process.env[nome];
  if (!valor || valor.trim() === '') {
    throw new Error(`${nome} é obrigatório.`);
  }
  return valor;
}

function intEnv(nome: string, fallback: number, min: number, max: number): number {
  const raw = process.env[nome];
  if (raw === undefined || raw.trim() === '') return fallback;
  const texto = raw.trim();
  if (!/^\d+$/.test(texto)) throw new Error(`${nome} deve ser inteiro entre ${min} e ${max}.`);
  const valor = Number(texto);
  if (!Number.isSafeInteger(valor) || valor < min || valor > max) {
    throw new Error(`${nome} deve ser inteiro entre ${min} e ${max}.`);
  }
  return valor;
}

export const config = {
  appEnv: process.env.APP_ENV ?? 'development',
  databaseUrl: obrigatorio('AIDIA_DATABASE_URL'),
  coreUrl: (process.env.APLICOM_CORE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, ''),
  clientId: obrigatorio('APLICOM_CLIENT_ID'),
  clientSecret: obrigatorio('APLICOM_CLIENT_SECRET'),
  appCode: 'APLICOM_AIDIA' as const,
  issuer: process.env.JWT_ISSUER ?? 'aplicom',
  audience: process.env.JWT_AUDIENCE ?? 'aplicom-core',
  port: intEnv('AIDIA_PORT', 3011, 1, 65_535),
  maxStepsPerWorkflow: intEnv('AIDIA_MAX_STEPS_PER_WORKFLOW', 12, 1, 1_000),
  maxCostCentsPerWorkflow: intEnv('AIDIA_MAX_COST_CENTS_PER_WORKFLOW', 500, 1, 100_000_000),
  alertThresholdPct: intEnv('AIDIA_ALERT_THRESHOLD_PCT', 80, 1, 100),
  /** A4: abaixo desta média de quality_score informada pelo Core, há drift. */
  qualityMinScore: intEnv('AIDIA_QUALITY_MIN_SCORE', 70, 1, 100),
  /**
   * Capacidade do Core usada pelo adaptador do OpenCode. Enquanto não houver
   * homologação ERL, capacidade de IA permanece bloqueada pelo Core.
   */
  openCodeCapability: process.env.AIDIA_OPENCODE_CAPABILITY ?? 'ai.completion',
} as const;

if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/.test(config.openCodeCapability)) {
  throw new Error('AIDIA_OPENCODE_CAPABILITY deve ser uma capacidade canônica.');
}

export interface LimiteTask {
  maxSteps: number;
  maxCostCents: number;
  alertPct: number;
}

/** Tetos de engenharia por tipo de tarefa: limites, nunca preço de modelo. */
export const limitesTask: Readonly<Record<string, LimiteTask>> = {
  opencode_fast_search: { maxSteps: 8, maxCostCents: 150, alertPct: 70 },
  opencode_plan: { maxSteps: 16, maxCostCents: 250, alertPct: 80 },
  opencode_bash_fix: { maxSteps: 24, maxCostCents: 250, alertPct: 80 },
  opencode_code_edit: { maxSteps: 40, maxCostCents: 350, alertPct: 80 },
};

export function isProduction(): boolean {
  return config.appEnv === 'production';
}
