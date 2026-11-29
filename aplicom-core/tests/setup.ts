/**
 * Configuração de teste. Chave determinística apenas para a suíte local:
 * em produção, SECRETS_ENCRYPTION_KEY vem do cofre da E R L.
 */
if (!process.env.SECRETS_ENCRYPTION_KEY) {
  process.env.SECRETS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
}
