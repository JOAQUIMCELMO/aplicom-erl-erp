import Fastify from 'fastify';
import './types.js';
import { installMiddlewares } from './middleware.js';
import { installErrorHandler, rotasClassixQuesty } from './routes.js';

export const app = Fastify({
  logger: false,
  bodyLimit: 1_048_576,
  trustProxy: false,
});

installErrorHandler(app);
installMiddlewares(app);

await app.register(rotasClassixQuesty);
