import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  HASH_KERNEL_HTTP,
  LINHAS_KERNEL_HTTP,
  REPOSITORIOS_KERNEL_HTTP,
  arquivoKernelHttp,
  verificarKernelHttp,
} from '../src/extensoes/index.js';

const raiz = fileURLToPath(new URL('../../', import.meta.url));

describe('kernel HTTP único — 14 cópias conferidas por SHA-256', () => {
  it('mantém as 14 cópias idênticas, com 655 linhas e o hash canônico', () => {
    const relatorio = verificarKernelHttp({ raiz });
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.divergencias).toEqual([]);
    expect(relatorio.repositorios).toHaveLength(14);
    expect(relatorio.repositorios).toEqual(REPOSITORIOS_KERNEL_HTTP);
    expect(relatorio.hashEsperado).toBe(HASH_KERNEL_HTTP);
    expect(relatorio.linhas).toBeDefined();
    for (const repositorio of REPOSITORIOS_KERNEL_HTTP) {
      expect(relatorio.hashs[repositorio]).toBe(HASH_KERNEL_HTTP);
      expect(relatorio.linhas[repositorio]).toBe(LINHAS_KERNEL_HTTP);
    }
    expect(HASH_KERNEL_HTTP).toBe(
      '6104DF66443CFD825C16882487BC27ECC14F6600B30F2829D6E6AB9DB79DDAE4',
    );
  });

  it('mapeia o caminho certo por repositório (Core na raiz; demais em backend/src)', () => {
    expect(arquivoKernelHttp('aplicom-core')).toBe('aplicom-core/src/server/http.ts');
    expect(arquivoKernelHttp('Clinic')).toBe('Clinic/backend/src/server/http.ts');
    expect(arquivoKernelHttp('aplicom-aidia')).toBe('aplicom-aidia/backend/src/server/http.ts');
  });

  it('detecta drift de conteúdo/linhas e cópia ausente sem alterar o repositório', () => {
    const original = readFileSync(
      new URL('../../aplicom-core/src/server/http.ts', import.meta.url),
      'utf8',
    );
    const drift = verificarKernelHttp({
      raiz,
      substituicoes: { 'aplicom-core/src/server/http.ts': `${original}// drift\n` },
    });
    expect(drift.conforme).toBe(false);
    expect(drift.divergencias.some((d) => d.includes('SHA-256'))).toBe(true);
    expect(drift.divergencias.some((d) => d.includes('linhas'))).toBe(true);

    const ausente = verificarKernelHttp({
      raiz,
      substituicoes: { 'Clinic/backend/src/server/http.ts': null },
    });
    expect(ausente.conforme).toBe(false);
    expect(ausente.divergencias.join('\n')).toContain(
      'Clinic/backend/src/server/http.ts: arquivo ausente',
    );
  });
});
