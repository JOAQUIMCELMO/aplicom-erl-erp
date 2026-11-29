import { config } from './config.js';
import { app } from './server/app.js';

try {
  await app.listen({ host: '127.0.0.1', port: config.port });
  console.log(`[convens] APLICOM CONVENS disponível na porta ${config.port}.`);
} catch (erro) {
  console.error('[convens] falha ao iniciar', {
    mensagem: erro instanceof Error ? erro.message : 'erro desconhecido',
  });
  process.exitCode = 1;
}
