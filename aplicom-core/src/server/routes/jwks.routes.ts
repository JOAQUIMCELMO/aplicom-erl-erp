import type { HttpApp } from '../http.js';
import { publicJwk } from '../../config/keys.js';

/** Chaves públicas do Core. Nunca expõe a chave privada. */
export async function jwksRoutes(app: HttpApp): Promise<void> {
  app.get('/.well-known/jwks.json', async (_request, reply) => {
    return reply.send({ keys: [publicJwk()] });
  });
}
