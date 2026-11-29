import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validarUso } from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import { PADRAO_ESCOLHIDO } from '../../src/config.js';

describe('padrão escolhido pelo CLASSIXPRESTO', () => {
  it('aplica as 17 regras do padrão pré-definido APLICOM_V1', () => {
    expect(PADRAO_ESCOLHIDO.codigo).toBe('APLICOM_V1');
    expect(PADRAO_ESCOLHIDO.regras.length).toBe(17);
  });

  it('a declaração do frontend está dentro do padrão', () => {
    const arquivo = fileURLToPath(
      new URL('../../aplicom-vision.config.json', import.meta.url),
    );
    const declarado = JSON.parse(readFileSync(arquivo, 'utf8')) as Record<string, unknown>;
    const relatorio = validarUso(declarado, PADRAO_ESCOLHIDO);
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.violacoes).toEqual([]);
  });

  it('o validador resolve CSS importado e classes interpoladas', () => {
    const script = fileURLToPath(
      new URL('../../../../aplicom-vision/bin/validar.js', import.meta.url),
    );
    const cwd = fileURLToPath(new URL('../../', import.meta.url));
    const saida = execFileSync(process.execPath, [script, '.'], {
      cwd,
      encoding: 'utf8',
    });

    expect(saida).toMatch(/cor\(es\).*classe\(s\).*3 CSS do padrão/);
    expect(saida).toMatch(/17 regras/);
    expect(saida).toMatch(/0 viola[^\n]*0 n/);
    expect(saida).toMatch(/DENTRO DO PADR/);
  });
});
