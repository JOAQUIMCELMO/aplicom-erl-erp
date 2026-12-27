import { config } from './config.js';
import { fecharBanco } from './db/client.js';
import { app } from './server/app.js';

try {
  await app.listen({ host: '127.0.0.1', port: config.port });
  console.log(`[__SLUG__] __NOME__ disponível na porta ${config.port}.`);
} catch (erro) {
  console.error('[__SLUG__] falha ao iniciar', {
    mensagem: erro instanceof Error ? erro.message : 'erro desconhecido',
  });
  process.exitCode = 1;
  await fecharBanco();
}
