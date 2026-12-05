/** UM-024: auditoria retida por cinco anos, sem segredo no texto. */
export const PRAZO_AUDITORIA_ANOS = 5;

const SENSITIVE = [
  'password',
  'secret',
  'secret_ref',
  'secretref',
  'token',
  'api_key',
  'apikey',
  'authorization',
  'access_token',
  'refresh_token',
  'client_secret',
  'credential',
];

/** Grava `input_redacted`: remove campos sensíveis antes de qualquer auditoria. */
export function redactParameters(
  parameters: Record<string, unknown>,
): Record<string, unknown> {
  const resultado: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(parameters)) {
    if (SENSITIVE.includes(chave.toLowerCase())) {
      resultado[chave] = '[REDACTED]';
    } else if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
      resultado[chave] = redactParameters(valor as Record<string, unknown>);
    } else {
      resultado[chave] = valor;
    }
  }
  return resultado;
}

export function prazoAuditoriaMs(agora: Date = new Date()): number {
  const fim = new Date(agora);
  fim.setFullYear(fim.getFullYear() + PRAZO_AUDITORIA_ANOS);
  return fim.getTime();
}
