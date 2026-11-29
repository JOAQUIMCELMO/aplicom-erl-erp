import Fastify from 'fastify';
import './types.js';
import { instalarMiddlewares } from './middleware.js';
import { instalarTratamentoErros, rotasErly } from './routes.js';

export const app = Fastify({ logger: false, bodyLimit: 1_048_576, trustProxy: false });

instalarTratamentoErros(app);
instalarMiddlewares(app);

await app.register(rotasErly);
