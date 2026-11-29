import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Vitest executa com a raiz do pacote como diretório corrente. */
const raiz = process.cwd();

function arquivos(diretorio: string): string[] {
  return readdirSync(diretorio, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = join(diretorio, entrada.name);
    if (entrada.isDirectory()) return arquivos(caminho);
    return /\.(ts|html|json)$/.test(entrada.name) ? [caminho] : [];
  });
}

describe('AIDIA frontend — fronteira', () => {
  const codigo = arquivos(join(raiz, 'src'))
    .map((caminho) => readFileSync(caminho, 'utf8'))
    .join('\n');

  it('não contém credenciais, provedores de IA nem catálogo externo', () => {
    const proibidos = [
      'client_secret', 'apiKey', 'api_key', 'openai', 'anthropic',
      'freellmapi', 'api.freellmapi.co', 'Authorization: Bearer sk-',
    ];
    for (const termo of proibidos) {
      expect(codigo.toLowerCase()).not.toContain(termo.toLowerCase());
    }
  });

  it('não define CSS próprio e consome somente os artefatos do Vision', () => {
    expect(arquivos(join(raiz, 'src')).some((caminho) => caminho.endsWith('.css'))).toBe(false);
    const principal = readFileSync(join(raiz, 'src/main.ts'), 'utf8');
    expect(principal).toContain('@aplicom/vision/design/theme.css');
    expect(principal).toContain('@aplicom/vision/layout/shell.css');
  });
});
