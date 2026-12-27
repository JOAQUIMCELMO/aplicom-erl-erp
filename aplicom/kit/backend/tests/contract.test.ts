import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const rotas = readFileSync(new URL('../src/server/routes.ts', import.meta.url), 'utf8');

describe('kit __NOME__ — contrato HTTP', () => {
  it('expõe somente o prefixo próprio e health', () => {
    expect(rotas).toContain("const PREFIXO = '__PREFIXO__'");
    expect(rotas).toContain("app.get('/health'");
    const literais = [...rotas.matchAll(/['"`](\/api\/v1\/[a-zA-Z0-9_/-]+)['"`]/g)]
      .map((m) => m[1]);
    expect(literais.length).toBeGreaterThan(0);
    for (const literal of literais) {
      expect(literal).toBe('__PREFIXO__');
    }
  });

  it('valida entrada com schema estrito e usa o tenant do token', () => {
    expect(rotas).toContain('.strict()');
    expect(rotas).toContain('autenticacao(request)');
    expect(rotas).not.toContain('tenant_id: z.');
  });
});
