import { criarHttpApp } from '../../src/server/http.js';
import { describe, expect, it, vi } from 'vitest';
import { installErrorHandler } from '../../src/server/middleware/error-normalizer.js';

describe('Normalizador de erros', () => {
  it('content-type inválido vira 400 INVALID_REQUEST', async () => {
    const app = criarHttpApp();
    installErrorHandler(app);
    app.post('/rota', async () => ({ ok: true }));

    try {
      const res = await app.inject({
        method: 'POST',
        url: '/rota',
        headers: { 'content-type': 'application/xml' },
        payload: '<texto/>',
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('INVALID_REQUEST');
    } finally {
      await app.close();
    }
  });

  it('bodyLimit excedido vira 400 INVALID_REQUEST', async () => {
    const app = criarHttpApp({ bodyLimit: 32 });
    installErrorHandler(app);
    app.post('/rota', async () => ({ ok: true }));

    try {
      const res = await app.inject({
        method: 'POST',
        url: '/rota',
        payload: { dado: 'x'.repeat(128) },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('INVALID_REQUEST');
    } finally {
      await app.close();
    }
  });

  it('erro desconhecido não expõe nem registra mensagem bruta', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = criarHttpApp();
    installErrorHandler(app);
    app.get('/falha', async () => {
      throw new Error('senha=segredo-local');
    });

    try {
      const res = await app.inject({ method: 'GET', url: '/falha' });
      expect(res.statusCode).toBe(500);
      expect(res.json().error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.json())).not.toContain('segredo-local');
      expect(JSON.stringify(log.mock.calls)).not.toContain('segredo-local');
    } finally {
      log.mockRestore();
      await app.close();
    }
  });
});
