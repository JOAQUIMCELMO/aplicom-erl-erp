import './types.js';
import {
  criarHttpApp, instalarCabecalhosSeguranca, instalarCors,
} from './http.js';
import { installErrorHandler } from './middleware/error-normalizer.js';
import { traceHook } from './middleware/trace.middleware.js';
import { authHook } from './middleware/auth.middleware.js';
import { authRoutes } from './routes/auth.routes.js';
import { jwksRoutes } from './routes/jwks.routes.js';
import { executeRoutes } from './routes/execute.routes.js';
import { executionsRoutes } from './routes/executions.routes.js';
import { connectorsRoutes } from './routes/connectors.routes.js';

export const app = criarHttpApp({ bodyLimit: 1_048_576 });

instalarCabecalhosSeguranca(app);
instalarCors(app, {
  origin: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
});

installErrorHandler(app);
app.addHook('onRequest', traceHook);
app.addHook('preHandler', authHook);

app.get('/health', async () => ({ status: 'ok' }));
app.get('/api/v1/health', async () => ({ status: 'ok' }));

await authRoutes(app);
await jwksRoutes(app);
await executeRoutes(app);
await executionsRoutes(app);
await connectorsRoutes(app);
