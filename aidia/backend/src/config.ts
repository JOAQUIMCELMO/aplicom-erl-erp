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
} as const;

export function isProduction(): boolean {
  return config.appEnv === 'production';
}
