import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';

const CHAVES = ['PORT', 'AUDIT_RETENTION_DAYS'] as const;
const originais: Record<string, string | undefined> = {};

async function importarEnv() {
  vi.resetModules();
  return import('../../src/config/env.js');
}

describe('Validação do ambiente', () => {
  beforeEach(() => {
    for (const chave of CHAVES) originais[chave] = process.env[chave];
  });

  afterEach(() => {
    for (const chave of CHAVES) {
      if (originais[chave] === undefined) delete process.env[chave];
      else process.env[chave] = originais[chave];
    }
    vi.resetModules();
  });

  it('usa padrões quando não há configuração', async () => {
    for (const chave of CHAVES) delete process.env[chave];
    const { env } = await importarEnv();
    expect(env.port).toBe(3000);
    expect(env.auditRetentionDays).toBe(1825);
  });

  it('aceita valores dentro dos limites', async () => {
    process.env.PORT = '8080';
    process.env.AUDIT_RETENTION_DAYS = '2000';
    const { env } = await importarEnv();
    expect(env.port).toBe(8080);
    expect(env.auditRetentionDays).toBe(2000);
  });

  it.each(['0', '-1', '65536', 'abc', '1.5'])(
    'rejeita PORT inválido: %s',
    async (valor) => {
      process.env.PORT = valor;
      await expect(importarEnv()).rejects.toThrow(/PORT/);
    },
  );

  it.each(['0', '1824', '-5', 'abc'])(
    'rejeita retenção abaixo de 5 anos: %s',
    async (valor) => {
      process.env.AUDIT_RETENTION_DAYS = valor;
      await expect(importarEnv()).rejects.toThrow(/AUDIT_RETENTION_DAYS/);
    },
  );
});
