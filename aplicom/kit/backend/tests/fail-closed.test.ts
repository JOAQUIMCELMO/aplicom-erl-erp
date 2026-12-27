import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const cliente = readFileSync(new URL('../src/core/client.ts', import.meta.url), 'utf8');
const rotas = readFileSync(new URL('../src/server/routes.ts', import.meta.url), 'utf8');

describe('kit __NOME__ — fail-closed', () => {
  it('falha com CAPABILITY_NOT_PUBLISHED antes de chamar o Core quando a capacidade não está publicada', () => {
    expect(cliente).toContain("capacidadeExecutavel('email.send')");
    expect(cliente).toContain("new AppError(\n      'CAPABILITY_NOT_PUBLISHED'");
    const posicaoGuarda = cliente.indexOf("capacidadeExecutavel('email.send')");
    const posicaoFetch = cliente.indexOf('/api/v1/services/execute');
    expect(posicaoGuarda).toBeGreaterThan(-1);
    expect(posicaoFetch).toBeGreaterThan(posicaoGuarda);
  });

  it('não mascara erro do Core como sucesso', () => {
    expect(rotas).toContain('publicarEmailComOutbox');
    expect(cliente).toContain("corpo.status !== 'completed'");
    expect(cliente).toContain("throw new AppError");
  });
});
