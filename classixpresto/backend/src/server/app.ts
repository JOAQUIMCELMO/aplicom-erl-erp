import Fastify from 'fastify';
import './types.js';
import { installMiddlewares } from './middleware.js';
import { installErrorHandler, rotasClassixPresto } from './routes.js';

export const app = Fastify({
  logger: false,
  bodyLimit: 1_048_576,
  trustProxy: false,
});

installErrorHandler(app);
installMiddlewares(app);

await app.register(rotasClassixPresto);
