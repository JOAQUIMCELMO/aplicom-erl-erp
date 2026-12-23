// Type imports
import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
// import rateLimit from 'fastify-rate-limit'; -- Removido temporariamente por issue de tipo TypeScript
import './types';
// Import type declarations for fastify plugins
import type { FastifyPluginAsync } from 'fastify';
import type { FastifyPluginCallback } from 'fastify';

// Security: Helmet and CORS (Items 7 e 8 da checklist)
// Obrigatórios antes de conectar em produção ou Supabase free tier.
export const app = Fastify({
  logger: false,
  bodyLimit: 1_048_576,
  trustProxy: false,
});

// Helmet e CORS configuration
await app.register(helmet, {
  contentSecurityPolicy: false, // Desabilitado por enquanto — substituir por policy própria
});
await app.register(cors, {
  origin: true, // Permitir origens configuradas via env; ajustar em produção
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
});

// TODO: Reabilitar rateLimit quando issue de tipo for resolvido.
// await app.register(rateLimitPlugin as FastifyPluginAsync<any>);

// ... resto do código
installErrorHandler(app);
app.addHook('onRequest', traceHook);
app.addHook('preHandler', authHook);

app.get('/health', async () => ({ status: 'ok' }));
app.get('/api/v1/health', async () => ({ status: 'ok' }));

await authRoutes;
await jwksRoutes;
await executeRoutes;
await executionsRoutes;
await connectorsRoutes;