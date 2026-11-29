import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validarUso } from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import { PADRAO_ESCOLHIDO } from '../../src/config.js';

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

const alvos = () => [
  ...arquivos(resolver('../../src'), '.ts'),
  resolver('../../index.html'),
  resolver('../../.env.example'),
];

describe('fronteira arquitetural do ERLy', () => {
  it('não existem segredos em src, index.html ou .env.example', () => {
    const lista = alvos();
    expect(lista.length).toBeGreaterThan(0);
    for (const arquivo of lista) {
      const codigo = readFileSync(arquivo, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(codigo, arquivo).not.toMatch(
        /client_secret|api[_-]?key|smtp:\/\/|sendgrid|mailgun|resend\.com|BEGIN [A-Z ]*PRIVATE KEY|gateway[_-]?secret|provider[_-]?token/i,
      );
    }
  });

  it('nenhum campo de credencial proibida existe no código-fonte', () => {
    const proibido = /clientSecret|providerUrl|modelKey|plateToken|bankToken|cardNumber/i;
    for (const arquivo of alvos()) {
      expect(readFileSync(arquivo, 'utf8'), arquivo).not.toMatch(proibido);
    }
  });

  it('não importa nem copia código da AIDIA', () => {
    for (const arquivo of alvos()) {
      const conteudo = readFileSync(arquivo, 'utf8');
      expect(conteudo, arquivo).not.toMatch(/aidia\/(backend|frontend|src|tests)/i);
      expect(conteudo, arquivo).not.toMatch(/from ['"][^'"]*aidia/i);
    }
  });

  it('identidade pública e chave de sessão são próprias do ERLy', () => {
    const config = readFileSync(resolver('../../src/config.ts'), 'utf8');
    const sessao = readFileSync(resolver('../../src/auth/session.ts'), 'utf8');
    expect(config).toContain("'APLICOM_ERLY'");
    expect(config).toContain("'/api/v1/erly'");
    expect(config).toContain("'aplicom.erly.token'");
    expect(config).toContain("'http://127.0.0.1:3000'");
    expect(config).toContain("'http://127.0.0.1:3012'");
    expect(sessao).toContain('CHAVE_SESSAO');
  });

  it('todo CSS vem do Vision; nenhum CSS local ou import proibido', () => {
    const cssLocal = arquivos(resolver('../../'), '.css')
      .filter((caminho) => !caminho.includes('node_modules') && !caminho.includes('dist'));
    expect(cssLocal).toEqual([]);

    const principal = readFileSync(resolver('../../src/main.ts'), 'utf8');
    expect(principal).toContain('@aplicom/vision/design/theme.css');
    expect(principal).toContain('@aplicom/vision/layout/shell.css');

    for (const arquivo of alvos()) {
      const conteudo = readFileSync(arquivo, 'utf8');
      expect(conteudo, arquivo).not.toMatch(
        /from ['"](?!\.\.?\/|@aplicom\/vision|node:|vitest|vite)[^'"]+['"]/,
      );
    }
  });

  it('aplica as 17 regras do padrão pré-definido sem violações', () => {
    expect(PADRAO_ESCOLHIDO.codigo).toBe('APLICOM_V1');
    expect(PADRAO_ESCOLHIDO.regras.length).toBe(17);

    const declarado = JSON.parse(
      readFileSync(resolver('../../aplicom-vision.config.json'), 'utf8'),
    ) as Record<string, unknown>;
    const relatorio = validarUso(declarado, PADRAO_ESCOLHIDO);
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.violacoes).toEqual([]);
  });

  it('o validador oficial encontra 0 violações e 0 não verificáveis', () => {
    const script = resolver('../../../../aplicom-vision/bin/validar.js');
    const saida = execFileSync(process.execPath, [script, '.'], {
      cwd: resolver('../../'),
      encoding: 'utf8',
    });
    expect(saida).toMatch(/cor\(es\).*classe\(s\).*2 CSS do padrão/);
    expect(saida).toMatch(/17 regras/);
    expect(saida).toMatch(/0 viola[^\n]*0 n/);
    expect(saida).toMatch(/DENTRO DO PADR/);
  });
});
