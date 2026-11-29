import { describe, expect, it, vi } from 'vitest';

describe('PDP — camada de divergência', () => {
  it('gatilho de homologação só existe fora de produção', async () => {
    const anterior = process.env.APP_ENV;

    const dev = await import('../../src/modules/policy/fault-injection.js');
    expect(dev.injectarDivergencia({ message: 'divergencia' })).toBe(true);
    expect(dev.injectarDivergencia({ message: 'outro' })).toBe(false);

    process.env.APP_ENV = 'production';
    vi.resetModules();
    const prod = await import('../../src/modules/policy/fault-injection.js');
    expect(prod.injectarDivergencia({ message: 'divergencia' })).toBe(false);

    process.env.APP_ENV = anterior;
    vi.resetModules();
  });

  it('gatilho só existe na allowlist de ambientes', async () => {
    const anterior = process.env.APP_ENV;
    const casos: Array<[string, boolean]> = [
      ['development', true],
      ['test', true],
      ['homologacao', true],
      ['production', false],
      ['staging', false],
      ['sandbox', false],
    ];

    try {
      for (const [ambiente, esperado] of casos) {
        process.env.APP_ENV = ambiente;
        vi.resetModules();
        const modulo = await import('../../src/modules/policy/fault-injection.js');
        expect(modulo.injectarDivergencia({ message: 'divergencia' }))
          .toBe(esperado);
      }
    } finally {
      if (anterior === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = anterior;
      vi.resetModules();
    }
  });

  it('decisão final exige aprovação das duas camadas', async () => {
    const { avaliarPDP } = await import('../../src/modules/policy/pdp.js');
    const regras = await import('../../src/modules/policy/rules.layer.js');
    const tabelas = await import('../../src/modules/policy/tables.layer.js');
    const divergencias = await import('../../src/modules/policy/disagreement.service.js');

    const ctx = {
      tenantId: '018f3c2a-7b4e-7c11-9a03-4f2d8e1b6c90',
      appId: 'APLICOM_TESTE',
      appUuid: '018f3c2a-7b4e-7c11-9a03-000000000001',
      capabilityCode: 'email.send',
      capabilityId: '018f3c2a-7b4e-7c11-9a03-000000000002',
      connectorVersionId: '018f3c2a-7b4e-7c11-9a03-000000000003',
      parameters: {},
    };

    const spyRegras = vi.spyOn(regras, 'avaliarRegras')
      .mockResolvedValue({ aprovado: true, motivos: [] });
    const spyTabelas = vi.spyOn(tabelas, 'avaliarTabelas')
      .mockResolvedValue({ aprovado: true, motivos: [] });
    const spyDivergencia = vi.spyOn(divergencias, 'registrarDivergencia')
      .mockResolvedValue(undefined);

    const aprovado = await avaliarPDP(ctx);
    expect(aprovado.aprovado).toBe(true);

    spyTabelas.mockResolvedValue({
      aprovado: false,
      motivos: ['rls_sem_permissao'],
      code: 'NOT_ENTITLED',
    });

    const negado = await avaliarPDP(ctx);
    expect(negado.aprovado).toBe(false);
    expect(negado.code).toBe('PDP_DISAGREEMENT');
    expect(spyDivergencia).toHaveBeenCalledTimes(1);

    spyRegras.mockRestore();
    spyTabelas.mockRestore();
    spyDivergencia.mockRestore();
  });
});
