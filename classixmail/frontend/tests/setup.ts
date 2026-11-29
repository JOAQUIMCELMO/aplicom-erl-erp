/**
 * Bancos de teste isolados. A suíte E2E sobe o Core real na porta 55439 e o
 * backend do CLASSIXMAIL na 55440. Nunca apontar para banco de produção: as
 * rotinas de limpeza truncam tabelas.
 */
process.env.APP_ENV = 'development';
process.env.DATABASE_URL = 'postgres://aplicom_app:dev@127.0.0.1:55432/aplicom';
process.env.DATABASE_ADMIN_URL = 'postgres://aplicom_operator:dev@127.0.0.1:55432/aplicom';
process.env.SECRETS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.JWT_ISSUER = 'aplicom';
process.env.JWT_AUDIENCE = 'aplicom-core';

process.env.CLASSIXMAIL_DATABASE_URL =
  'postgres://classixmail_app:dev@127.0.0.1:55432/aplicom_classixmail';
process.env.CLASSIXMAIL_DATABASE_ADMIN_URL =
  'postgres://postgres@127.0.0.1:55432/aplicom_classixmail';
process.env.CLASSIXMAIL_PORT = '55440';
process.env.APLICOM_CORE_URL = 'http://127.0.0.1:55439';
process.env.APLICOM_CLIENT_ID = 'classixmail.empresa-a';
process.env.APLICOM_CLIENT_SECRET = 'segredo-teste';
