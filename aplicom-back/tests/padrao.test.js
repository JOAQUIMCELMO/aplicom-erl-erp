import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { validarDados } from '../bin/validar.js';

const modelo = fileURLToPath(new URL('../padrao', import.meta.url));
const padrao = JSON.parse(
  readFileSync(fileURLToPath(new URL('../padrao/padrao.json', import.meta.url)), 'utf8'),
);

function diretorioCom(sql) {
  const diretorio = mkdtempSync(join(tmpdir(), 'aplicom-back-'));
  writeFileSync(join(diretorio, 'migracao.sql'), sql, 'utf8');
  return diretorio;
}

const rls = `
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['registro'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
  END LOOP;
END $$;
`;

test('o padrão universal tem regras identificadas e sem duplicidade', () => {
  assert.equal(padrao.codigo, 'APLICOM_DADOS_V1');
  assert.equal(padrao.regras.length, 12);
  const ids = padrao.regras.map((regra) => regra.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('DB-003'));
  assert.ok(ids.includes('DB-012'));
});

test('o modelo publicado pelo Back está dentro do padrão', () => {
  const relatorio = validarDados(modelo);
  assert.deepEqual(relatorio.violacoes, []);
  assert.deepEqual(relatorio.naoVerificaveis, []);
  assert.equal(relatorio.conforme, true);
  assert.equal(relatorio.tabelas, 1);
});

test('tabela sem tenant_id é reprovada', () => {
  const diretorio = diretorioCom(`
    CREATE TABLE registro (
      id uuid PRIMARY KEY,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ${rls}
  `);
  try {
    const relatorio = validarDados(diretorio);
    assert.equal(relatorio.conforme, false);
    assert.ok(relatorio.violacoes.some((item) => item.includes('tenant_id')));
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('desativar RLS é proibido', () => {
  const diretorio = diretorioCom(`
    CREATE TABLE registro (
      id uuid PRIMARY KEY,
      tenant_id uuid NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ${rls}
    ALTER TABLE registro DISABLE ROW LEVEL SECURITY;
  `);
  try {
    const relatorio = validarDados(diretorio);
    assert.ok(relatorio.violacoes.some((item) => item.includes('RLS desativado')));
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('tabela append-only sem updated_at recebe recomendação, não violação', () => {
  const diretorio = diretorioCom(`
    CREATE TABLE registro (
      id uuid PRIMARY KEY,
      tenant_id uuid NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ${rls}
  `);
  try {
    const relatorio = validarDados(diretorio);
    assert.deepEqual(relatorio.violacoes, []);
    assert.equal(relatorio.recomendacoes.length, 1);
    assert.equal(relatorio.conforme, true);
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});

test('diretório vazio nunca é aprovado', () => {
  const diretorio = mkdtempSync(join(tmpdir(), 'aplicom-back-vazio-'));
  try {
    const relatorio = validarDados(diretorio);
    assert.equal(relatorio.conforme, false);
    assert.equal(relatorio.violacoes.length, 0);
    assert.equal(relatorio.naoVerificaveis.length, 1);
  } finally {
    rmSync(diretorio, { recursive: true, force: true });
  }
});
