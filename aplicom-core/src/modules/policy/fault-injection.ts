import { env } from '../../config/env.js';

/**
 * Gatilho determinístico de homologação. Existe para exercitar a divergência
 * do PDP sem depender de falha real de infraestrutura. Não é integração, não
 * chama fornecedor e não altera resposta fora deste cenário.
 *
 * B09: allowlist explícita. Produção e ambientes não listados nunca disparam,
 * mesmo que recebam `message: 'divergencia'`.
 */
const AMBIENTES_COM_GATILHO = new Set([
  'development', 'test', 'homologacao',
]);

export function injectarDivergencia(
  parameters: Record<string, unknown>,
): boolean {
  if (!AMBIENTES_COM_GATILHO.has(env.appEnv)) return false;
  return parameters.message === 'divergencia';
}
