import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const arquivoSql = new URL('../drizzle/0001_init.sql', import.meta.url);

describe('kit __NOME__ — fronteira e RLS', () => {
  it('declara role sem BYPASSRLS e RLS forçada por tenant em todas as tabelas', () => {
    const sql = readFileSync(arquivoSql, 'utf8');
    expect(sql).toContain('ALTER ROLE __ROLE__ NOBYPASSRLS');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain("current_setting('app.current_tenant', true)::uuid");
    expect(sql).toContain('TO __ROLE__');
    expect(sql).not.toMatch(/ALTER\s+ROLE\s+__ROLE__\s+BYPASSRLS/);
    expect(sql).toContain('ALTER ROLE __ROLE__ NOBYPASSRLS');
  });

  it('não importa outro app irmão nem segredo de provedor', () => {
    const config = readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8');
    expect(config).toContain("appCode: '__CODIGO__'");
    expect(config).not.toContain('postgres://');
    const core = readFileSync(new URL('../src/core/client.ts', import.meta.url), 'utf8');
    expect(core).not.toMatch(/openai|anthropic|gemini/i);
    expect(core).toContain('CAPABILITY_NOT_PUBLISHED');
  });
});
