/**
 * Configuração é validada no bootstrap: valor ausente usa o padrão, valor
 * presente mas inválido aborta a inicialização. Nunca "corrigir" silenciosamente
 * uma porta negativa ou uma retenção abaixo dos 5 anos exigidos (D20).
 */
function intEnv(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;

  const texto = raw.trim();
  if (!/^\d+$/.test(texto)) {
    throw new Error(`${name} deve ser um inteiro entre ${min} e ${max}.`);
  }

  const parsed = Number(texto);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} deve ser um inteiro entre ${min} e ${max}.`);
  }
  return parsed;
}

export const env = {
  appEnv: process.env.APP_ENV ?? 'development',
  issuer: process.env.JWT_ISSUER ?? 'aplicom',
  audience: process.env.JWT_AUDIENCE ?? 'aplicom-core',
  auditRetentionDays: intEnv('AUDIT_RETENTION_DAYS', 1825, 1825, 36_500),
  outboxPublisherUrl: process.env.OUTBOX_PUBLISHER_URL,
  outboxPublisherSecret: process.env.OUTBOX_PUBLISHER_SECRET,
  port: intEnv('PORT', 3000, 1, 65_535),
} as const;

export function isProduction(): boolean {
  return env.appEnv === 'production';
}
