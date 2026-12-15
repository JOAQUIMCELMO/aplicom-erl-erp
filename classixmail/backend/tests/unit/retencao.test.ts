import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Congela a lista branca do manifesto `classixmail/RETENCAO.md`.
 *
 * Este teste não valida comportamento de negócio: ele falha se um arquivo,
 * export, rota, migração, gate ou vínculo protegido desaparecer. Assim, a
 * remoção do legado de campanha não pode levar junto a base do arquivador.
 */
const raiz = fileURLToPath(new URL('../../../../', import.meta.url));

function caminho(relativo: string): string {
  return join(raiz, relativo);
}

function ler(relativo: string): string {
  return readFileSync(caminho(relativo), 'utf8');
}

const arquivosCongelados = [
  'classixmail/backend/src/domain/arquivador.ts',
  'classixmail/backend/src/domain/preferenciasVisuais.ts',
  'classixmail/backend/src/db/schema.ts',
  'classixmail/backend/src/db/client.ts',
  'classixmail/backend/src/auth/token.ts',
  'classixmail/backend/src/server/app.ts',
  'classixmail/backend/src/server/middleware.ts',
  'classixmail/backend/src/server/types.ts',
  'classixmail/backend/src/server/routes.ts',
  'classixmail/backend/src/config.ts',
  'classixmail/backend/src/errors.ts',
  'classixmail/backend/src/main.ts',
  'classixmail/backend/scripts/bootstrap.ts',
  'classixmail/backend/scripts/migrate.ts',
  'classixmail/backend/tests/e2e/arquivador.test.ts',
  'classixmail/backend/drizzle/0000_init.sql',
  'classixmail/backend/drizzle/0001_preferencias_visuais.sql',
  'classixmail/backend/drizzle/0002_email_outbox.sql',
  'classixmail/backend/drizzle/0003_arquivador.sql',
  'classixmail/backend/drizzle/0004_corte_legado.sql',
  'classixmail/backend/tests/unit/corte.test.ts',
  'classixmail/frontend/src/api/http.ts',
  'classixmail/frontend/src/api/classixmail.ts',
  'classixmail/frontend/src/auth/core-auth.ts',
  'classixmail/frontend/src/auth/session.ts',
  'classixmail/frontend/src/config.ts',
  'classixmail/frontend/src/main.ts',
  'classixmail/frontend/src/ui/render.ts',
  'classixmail/frontend/src/ui/app.ts',
  'classixmail/frontend/src/ui/format.ts',
  'classixmail/frontend/src/types.ts',
  'classixmail/frontend/tests/setup.ts',
  'classixmail/frontend/tests/unit/auth.test.ts',
  'classixmail/frontend/tests/unit/http.test.ts',
  'classixmail/frontend/tests/unit/fronteira.test.ts',
  'classixmail/frontend/tests/unit/padrao.test.ts',
] as const;

describe('retenção do CLASSIXMAIL', () => {
  it.each(arquivosCongelados)('mantém o arquivo %s', (arquivo) => {
    expect(existsSync(caminho(arquivo)), `Arquivo protegido ausente: ${arquivo}`).toBe(true);
  });

  it('mantém as tabelas do arquivador e a preferência visual no schema', () => {
    const schema = ler('classixmail/backend/src/db/schema.ts');
    const tabelas = [
      ['emailAccounts', 'email_accounts'],
      ['classifications', 'classifications'],
      ['archivedMessages', 'archived_messages'],
      ['attachments', 'attachments'],
      ['messageAnnotations', 'message_annotations'],
      ['visualPreferences', 'visual_preferences'],
    ] as const;

    for (const [exportado, tabela] of tabelas) {
      expect(schema).toMatch(
        new RegExp(`export const ${exportado} = pgTable\\('${tabela}'`),
      );
    }
  });

  it('mantém as funções e os contratos do domínio do arquivador', () => {
    const dominio = ler('classixmail/backend/src/domain/arquivador.ts');
    const funcoes = [
      'normalizarEtiqueta',
      'normalizarProvider',
      'correspondeRegras',
      'classificarMensagem',
      'criarConta',
      'listarContas',
      'criarClassificacao',
      'atualizarClassificacao',
      'listarClassificacoes',
      'registrarMensagem',
      'listarMensagens',
      'buscarMensagem',
      'obterMensagemCrua',
      'listarAnexos',
      'obterAnexo',
      'anotarMensagem',
    ];

    for (const nome of funcoes) {
      expect(dominio).toMatch(
        new RegExp(`export\\s+(async\\s+)?function\\s+${nome}\\b`),
      );
    }
    expect(dominio).toContain('export interface MensagemArquivavel');
    expect(dominio).toContain('export interface AnexoArquivavel');
    expect(dominio).toContain('export interface FiltrosMensagens');
  });

  it('mantém as rotas do produto e a sincronização real sem gate local', () => {
    const rotas = ler('classixmail/backend/src/server/routes.ts');
    const rotasProtegidas = [
      "app.get('/health'",
      '/api/v1/classixmail/email-accounts',
      '/api/v1/classixmail/email-accounts/:id/sync',
      '/api/v1/classixmail/classifications',
      '/api/v1/classixmail/messages',
      '/api/v1/classixmail/messages/:id',
      '/api/v1/classixmail/messages/:id/raw',
      '/api/v1/classixmail/messages/:id/attachments',
      '/api/v1/classixmail/messages/:id/attachments/:attachmentId',
      '/api/v1/classixmail/messages/:id/annotation',
      '/api/v1/classixmail/visual-preferences',
    ];

    for (const rota of rotasProtegidas) {
      expect(rotas).toContain(rota);
    }

    // A decisão de publicar a capacidade é do Core/PDP; o app não tem gate local.
    expect(rotas).toContain('provisionarSegredoImap');
    expect(rotas).toContain('garantirDono');
    expect(rotas).toContain('/api/v1/classixmail/email-accounts/:id/viewers');

    const middleware = ler('classixmail/backend/src/server/middleware.ts');
    expect(middleware).not.toContain("exigirHomologacao('email.inbox_sync')");
  });

  it('mantém a imutabilidade e as migrações já aplicadas', () => {
    const init = ler('classixmail/backend/drizzle/0000_init.sql');
    expect(init).toContain('fn_classixmail_immutable');

    const arquivador = ler('classixmail/backend/drizzle/0003_arquivador.sql');
    expect(arquivador).toContain('fn_classixmail_immutable');
    for (const tabela of [
      'email_accounts',
      'classifications',
      'archived_messages',
      'attachments',
      'message_annotations',
    ]) {
      expect(arquivador).toContain(tabela);
    }
  });

  it('mantém as primitivas de autenticação, shell e apresentação no frontend', () => {
    const render = ler('classixmail/frontend/src/ui/render.ts');
    // `escapar` e o seletor de campo vieram do kit do Vision; o app os reexporta/usa.
    for (const simbolo of [
      'export { escapar }',
      'export function renderLogin',
      'export function renderMfa',
      'export function renderShell',
      'selecao(',
    ]) {
      expect(render).toContain(simbolo);
    }

    const app = ler('classixmail/frontend/src/ui/app.ts');
    expect(app).toContain('export function criarApp');

    const formatacao = ler('classixmail/frontend/src/ui/format.ts');
    expect(formatacao).toContain('export function formatarData');

    const tipos = ler('classixmail/frontend/src/types.ts');
    expect(tipos).toContain('export interface Saude');
    expect(tipos).toContain('export interface PreferenciaVisual');
  });

  it('mantém as capacidades universais e a credencial do CLASSIXMAIL no Core', () => {
    const capacidades = ler('aplicom/src/motor/capacidades.ts');
    expect(capacidades).toContain("codigo: 'email.send'");
    expect(capacidades).toContain("codigo: 'email.inbox_sync'");

    const seed = ler('aplicom-core/tests/helpers/seed.ts');
    expect(seed).toContain("classixmailClientId: 'classixmail.empresa-a'");
    expect(seed).toContain('classixmailClientSecret');
  });
});
