import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const raizKit = join(raiz, 'aplicom', 'kit');

const ARQUIVOS_OBRIGATORIOS = [
  'README.md',
  'manifesto-aplicacao.ts',
  'backend/src/config.ts',
  'backend/src/errors.ts',
  'backend/src/main.ts',
  'backend/src/auth/guard.ts',
  'backend/src/core/client.ts',
  'backend/src/db/client.ts',
  'backend/src/db/schema.ts',
  'backend/src/domain/service.ts',
  'backend/src/outbox/email.ts',
  'backend/src/server/app.ts',
  'backend/src/server/middleware.ts',
  'backend/src/server/routes.ts',
  'backend/src/server/types.ts',
  'backend/drizzle/0001_init.sql',
  'backend/tests/boundary.test.ts',
  'backend/tests/contract.test.ts',
  'backend/tests/fail-closed.test.ts',
  'frontend/src/config.ts',
];

function listarArquivos(dir: string): string[] {
  const out: string[] = [];
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) out.push(...listarArquivos(caminho));
    else if (entrada.isFile()) out.push(caminho);
  }
  return out.sort();
}

function lerKit(rel: string): string {
  return readFileSync(join(raizKit, rel), 'utf8');
}

const arquivosKit = listarArquivos(raizKit);
const relativosKit = arquivosKit.map((abs) => relative(raizKit, abs).replace(/\\/g, '/'));

describe('kit canônico de aplicativo — estrutura e conteúdo', () => {
  it('contém todos os arquivos obrigatórios do molde', () => {
    for (const rel of ARQUIVOS_OBRIGATORIOS) {
      expect(existsSync(join(raizKit, rel)), `ausente: ${rel}`).toBe(true);
    }
    expect(existsSync(join(raizKit, 'backend/src/server/http.ts'))).toBe(false);
  });

  it('usa somente tokens de substituição documentados no README', () => {
    const readme = lerKit('README.md');
    const documentados = new Set(
      [...readme.matchAll(/__[A-Z_]+__/g)].map((m) => m[0]),
    );
    expect(documentados.size).toBeGreaterThanOrEqual(11);
    for (const rel of relativosKit) {
      const texto = readFileSync(join(raizKit, rel), 'utf8');
      for (const token of texto.match(/__[A-Z_]+__/g) ?? []) {
        expect(documentados.has(token), `${rel}: token não documentado ${token}`).toBe(true);
      }
    }
  });

  it('declara role sem BYPASSRLS, RLS forçada, política por tenant e GRANT no SQL', () => {
    const sql = lerKit('backend/drizzle/0001_init.sql');
    expect(sql).toContain('ALTER ROLE __ROLE__ NOBYPASSRLS;');
    expect(sql).not.toMatch(/ALTER\s+ROLE\s+__ROLE__\s+BYPASSRLS/);
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain("current_setting('app.current_tenant', true)::uuid");
    expect(sql).toContain('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO __ROLE__');
    expect(sql).toContain('CREATE TABLE email_outbox');
    expect(sql).toContain("CHECK (status IN ('pendente', 'publicado', 'falhou'))");
    expect(sql).toContain("CHECK (evento = 'email.send')");
  });

  it('reutiliza o contrato universal do outbox e falha fechado em capacidade não publicada', () => {
    const outbox = lerKit('backend/src/outbox/email.ts');
    expect(outbox).toContain("from '@aplicom/base'");
    expect(outbox).toContain('criarRegistroOutboxEmail');
    expect(outbox).toContain('publicarEmailComOutbox');
    expect(outbox).toContain('registroFalhado');
    expect(outbox).not.toMatch(/postgres(?:ql)?:\/\//i);

    const cliente = lerKit('backend/src/core/client.ts');
    const guarda = cliente.indexOf("capacidadeExecutavel('email.send')");
    const chamada = cliente.indexOf('/api/v1/services/execute');
    expect(guarda).toBeGreaterThan(-1);
    expect(chamada).toBeGreaterThan(guarda);
    expect(cliente).toContain("CAPABILITY_NOT_PUBLISHED");
    expect(cliente).not.toMatch(/openai|anthropic|gemini|mistral|cohere|groq/i);

    const failClosed = lerKit('backend/tests/fail-closed.test.ts');
    expect(failClosed).toContain('CAPABILITY_NOT_PUBLISHED');
    expect(failClosed).toContain('capacidadeExecutavel');
  });

  it('mantém o MA modelo com isolamento no backend e runtime próprio', () => {
    const manifesto = lerKit('manifesto-aplicacao.ts');
    for (const campo of [
      'codigo:', 'nomeOficial:', 'categoria:', 'repositorio:', 'publico:',
      'fatiasBase:', 'particularidades:', 'backendProprio: true', 'bancoProprio: true',
      "isolamento: 'backend_do_aplicativo'", 'runtime:', 'portaPadrao: __PORTA__',
      "varPorta: '__VAR_PORTA__'", "prefixoHttp: '__PREFIXO__'",
      "databaseUrlVar: '__VAR_BANCO__'", "banco: '__BANCO__'", "role: '__ROLE__'",
    ]) {
      expect(manifesto).toContain(campo);
    }
  });

  it('não contém segredo, URL de banco, PEM, SDK de provedor nem import de app irmão', () => {
    const proibidos = [
      /postgres(?:ql)?:\/\/[^\s'"`]*/i,
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /\bsk-[A-Za-z0-9_-]{20,}\b/,
    ];
    for (const rel of relativosKit) {
      if (rel === 'README.md' || rel.endsWith('.test.ts')) continue;
      const texto = lerKit(rel);
      for (const padrao of proibidos) {
        expect(padrao.test(texto), `${rel} contém segredo/URL proibida`).toBe(false);
      }
      for (const m of texto.matchAll(/from\s+['"](@aplicom\/[^'"]+)['"]/g)) {
        expect(['@aplicom/base', '@aplicom/vision'], `${rel}: import cruzado ${m[1]}`)
          .toContain(m[1]);
      }
    }
  });

  it('o frontend modelo não expõe segredo e aponta para o Core e para a própria porta', () => {
    const fe = lerKit('frontend/src/config.ts');
    expect(fe).toContain("APP_ID = '__CODIGO__'");
    expect(fe).toContain("BASE_API = '__PREFIXO__'");
    expect(fe).toContain('http://127.0.0.1:3000');
    expect(fe).toContain('http://127.0.0.1:__PORTA__');
    expect(fe).not.toMatch(/VITE_[A-Z0-9_]*(?:SECRET|PASSWORD|TOKEN|API_KEY|DATABASE)/);
    expect(fe).not.toMatch(/postgres(?:ql)?:\/\//i);
  });
});
