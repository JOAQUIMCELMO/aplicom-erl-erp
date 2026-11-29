import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

function resolver(caminho: string): string {
  return fileURLToPath(new URL(caminho, import.meta.url));
}

function arquivos(diretorio: string, extensao: string): string[] {
  const encontrados: string[] = [];
  const visitar = (atual: string) => {
    for (const entrada of readdirSync(atual, { withFileTypes: true })) {
      if (entrada.name === 'node_modules' || entrada.name === 'dist') continue;
      const completo = `${atual}/${entrada.name}`;
      if (entrada.isDirectory()) visitar(completo);
      else if (entrada.name.endsWith(extensao)) encontrados.push(completo);
    }
  };
  visitar(diretorio);
  return encontrados;
}

describe('fronteira arquitetural', () => {
  it('CA-RCAFACIL-006: o frontend não contém chave de API nem endereço de provedor', () => {
    const alvos = [
      ...arquivos(resolver('../../src'), '.ts'),
      resolver('../../index.html'),
      resolver('../../.env.example'),
    ];
    for (const arquivo of alvos) {
      // Comentários explicam a ausência de segredos; só o código executável importa.
      const codigo = readFileSync(arquivo, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(codigo, arquivo).not.toMatch(
        /client_secret|api[_-]?key|smtp:\/\/|sendgrid|mailgun|resend\.com/i,
      );
    }
  });

  it('todo CSS do aplicativo vem do APLICOM Vision', () => {
    const cssLocal = arquivos(resolver('../../'), '.css')
      .filter((caminho) => !caminho.includes('node_modules') && !caminho.includes('dist'));
    expect(cssLocal).toEqual([]);
    const principal = readFileSync(resolver('../../src/main.ts'), 'utf8');
    expect(principal).toContain("@aplicom/vision/design/theme.css");
    expect(principal).toContain("@aplicom/vision/layout/shell.css");
  });

  it('APLICOM Vision não contém código de API, tenant ou autenticação', () => {
    // regras.ts contém metadados das regras proibidas como dados; não é código de integração.
    const arquivosClassix = arquivos(resolver('../../../../aplicom-vision/src'), '.ts')
      .filter((caminho) => !caminho.endsWith('regras.ts'));
    expect(arquivosClassix.length).toBeGreaterThan(0);
    for (const arquivo of arquivosClassix) {
      const conteudo = readFileSync(arquivo, 'utf8');
      expect(conteudo, arquivo).not.toMatch(
        /fetch\(|tenantId|Authorization|client_secret|\/api\/v1|from 'pg'/,
      );
    }
  });
});
