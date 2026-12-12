import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const lab = readFileSync(
  fileURLToPath(new URL('../lab/index.html', import.meta.url)),
  'utf8',
);

describe('laboratório visual', () => {
  it('cobre 51 ambientes nos dois modos', () => {
    expect(lab.match(/data-apc-ambiente="/g)).toHaveLength(102);
    expect(lab.match(/data-apc-modo="claro"/g)).toHaveLength(51);
    expect(lab.match(/data-apc-modo="escuro"/g)).toHaveLength(51);
  });

  it('usa o CSS publicado e as quatro receitas, sem API', () => {
    for (const arquivo of [
      '../design/theme.css',
      '../design/color-studio.css',
      '../layout/shell.css',
    ]) expect(lab).toContain(arquivo);
    for (const receita of ['Faturas', 'Conta', 'Novo cliente', 'Resumo']) {
      expect(lab).toContain(receita);
    }
    expect(lab).not.toMatch(/fetch\(|https?:\/\/|Authorization/);
  });
});
