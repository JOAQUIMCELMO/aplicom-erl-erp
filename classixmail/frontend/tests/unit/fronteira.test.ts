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
  it('CA-MAI-004: não existem segredos em src, index.html ou .env.example', () => {
    const alvos = [
      ...arquivos(resolver('../../src'), '.ts'),
      resolver('../../index.html'),
      resolver('../../.env.example'),
    ];
    expect(alvos.length).toBeGreaterThan(0);
    for (const arquivo of alvos) {
      // Comentários explicam a ausência de segredos; só o código executável importa.
      const codigo = readFileSync(arquivo, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(codigo, arquivo).not.toMatch(
        /client_secret|api[_-]?key|smtp:\/\/|sendgrid|mailgun|resend\.com|BEGIN [A-Z ]*PRIVATE KEY/i,
      );
    }
  });

  it('a identidade pública do aplicativo está correta', () => {
    const config = readFileSync(resolver('../../src/config.ts'), 'utf8');
    const sessao = readFileSync(resolver('../../src/auth/session.ts'), 'utf8');
    expect(config).toContain("'APLICOM_CLASSIXMAIL'");
    expect(config).toContain("'/api/v1/classixmail'");
    expect(config).toContain("'aplicom.classixmail.token'");
    expect(sessao).toContain("CHAVE_SESSAO");
  });

  it('todo CSS do aplicativo vem do APLICOM Vision', () => {
    const cssLocal = arquivos(resolver('../../'), '.css')
      .filter((caminho) => !caminho.includes('node_modules') && !caminho.includes('dist'));
    expect(cssLocal).toEqual([]);
    const principal = readFileSync(resolver('../../src/main.ts'), 'utf8');
    expect(principal).toContain('@aplicom/vision/design/theme.css');
    expect(principal).toContain('@aplicom/vision/layout/shell.css');
  });

  it('APLICOM Vision não contém código de API, tenant ou autenticação', () => {
    // regras.ts contém metadados das regras proibidas como dados; não é código de integração.
    const arquivosVision = arquivos(resolver('../../../../aplicom-vision/src'), '.ts')
      .filter((caminho) => !caminho.endsWith('regras.ts'));
    expect(arquivosVision.length).toBeGreaterThan(0);
    for (const arquivo of arquivosVision) {
      const conteudo = readFileSync(arquivo, 'utf8');
      expect(conteudo, arquivo).not.toMatch(
        /fetch\(|tenantId|Authorization|client_secret|\/api\/v1|from 'pg'/,
      );
    }
  });
});
