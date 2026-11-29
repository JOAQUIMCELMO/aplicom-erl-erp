import { env } from './config/env.js';
import { app } from './server/app.js';
import { startOutboxWorker } from './modules/execution/outbox.worker.js';
import { startCleanupWorker } from './modules/maintenance/cleanup.worker.js';

async function main() {
  startOutboxWorker();
  startCleanupWorker();
  await app.listen({ port: env.port, host: '0.0.0.0' });
}

main().catch((error: unknown) => {
  console.error('[aplicom] falha no bootstrap:', error instanceof Error ? error.message : 'erro desconhecido');
  process.exitCode = 1;
});
