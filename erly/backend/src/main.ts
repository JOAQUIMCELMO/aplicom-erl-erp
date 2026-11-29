import { config } from './config.js';
import { app } from './server/app.js';

try {
  await app.listen({ host: '127.0.0.1', port: config.port });
  console.log(`[erly] ouvindo na porta ${config.port}`);
} catch (erro) {
  console.error('[erly] falha ao iniciar:', erro);
  process.exitCode = 1;
}
