import Fastify from 'fastify';
import './types';
import { traceHook } from './middleware/trace.middleware.js';
import { authHook } from './middleware/auth.middleware.js';
import { installErrorHandler } from './middleware/error-normalizer.js';
import { authRoutes } from './routes/auth.routes.js';
import { jwksRoutes } from './routes/jwks.routes.js';
import { executeRoutes } from './routes/execute.routes.js';
import { executionsRoutes } from './routes/executions.routes.js';
import { connectorsRoutes } from './routes/connectors.routes.js';

export const app = Fastify({
  logger: false,
  bodyLimit: 1_048_576,
  trustProxy: false,
});

installErrorHandler(app);
app.addHook('onRequest', traceHook);
app.addHook('preHandler', authHook);

app.get('/health', async () => ({ status: 'ok' }));
app.get('/api/v1/health', async () => ({ status: 'ok' }));

await app.register(authRoutes);
await app.register(jwksRoutes);
await app.register(executeRoutes);
await app.register(executionsRoutes);
await app.register(connectorsRoutes);
