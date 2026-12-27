import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { obterCapacidade } from '@aplicom/base';

/**
 * Congela a lista branca do manifesto `erlmail/RETENCAO.md`.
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
  'erlmail/backend/src/domain/arquivador.ts',
  'erlmail/backend/src/domain/preferenciasVisuais.ts',
  'erlmail/backend/src/db/schema.ts',
  'erlmail/backend/src/db/client.ts',
  'erlmail/backend/src/auth/token.ts',
  'erlmail/backend/src/server/app.ts',
  'erlmail/backend/src/server/middleware.ts',
  'erlmail/backend/src/server/types.ts',
  'erlmail/backend/src/server/routes.ts',
  'erlmail/backend/src/config.ts',
  'erlmail/backend/src/errors.ts',
  'erlmail/backend/src/main.ts',
  'erlmail/backend/scripts/bootstrap.ts',
  'erlmail/backend/scripts/migrate.ts',
  'erlmail/backend/tests/e2e/arquivador.test.ts',
  'erlmail/backend/drizzle/0000_init.sql',
  'erlmail/backend/drizzle/0001_preferencias_visuais.sql',
  'erlmail/backend/drizzle/0002_email_outbox.sql',
  'erlmail/backend/drizzle/0003_arquivador.sql',
  'erlmail/backend/drizzle/0004_corte_legado.sql',
  'erlmail/backend/tests/unit/corte.test.ts',
  'erlmail/frontend/src/api/http.ts',
  'erlmail/frontend/src/api/erlmail.ts',
  'erlmail/frontend/src/auth/core-auth.ts',
  'erlmail/frontend/src/auth/session.ts',
  'erlmail/frontend/src/config.ts',
  'erlmail/frontend/src/main.ts',
  'erlmail/frontend/src/ui/render.ts',
  'erlmail/frontend/src/ui/app.ts',
  'erlmail/frontend/src/ui/format.ts',
  'erlmail/frontend/src/types.ts',
  'erlmail/frontend/tests/setup.ts',
  'erlmail/frontend/tests/unit/auth.test.ts',
  'erlmail/frontend/tests/unit/http.test.ts',
  'erlmail/frontend/tests/unit/fronteira.test.ts',
  'erlmail/frontend/tests/unit/padrao.test.ts',
] as const;

describe('retenção do ERLMail', () => {
  it.each(arquivosCongelados)('mantém o arquivo %s', (arquivo) => {
    expect(existsSync(caminho(arquivo)), `Arquivo protegido ausente: ${arquivo}`).toBe(true);
  });

  it('mantém as tabelas do arquivador e a preferência visual no schema', () => {
    const schema = ler('erlmail/backend/src/db/schema.ts');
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
    const dominio = ler('erlmail/backend/src/domain/arquivador.ts');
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
    const rotas = ler('erlmail/backend/src/server/routes.ts');
    const rotasProtegidas = [
      "app.get('/health'",
      '/api/v1/erlmail/email-accounts',
      '/api/v1/erlmail/email-accounts/:id/sync',
      '/api/v1/erlmail/classifications',
      '/api/v1/erlmail/messages',
      '/api/v1/erlmail/messages/:id',
      '/api/v1/erlmail/messages/:id/raw',
      '/api/v1/erlmail/messages/:id/attachments',
      '/api/v1/erlmail/messages/:id/attachments/:attachmentId',
      '/api/v1/erlmail/messages/:id/annotation',
      '/api/v1/erlmail/visual-preferences',
    ];

    for (const rota of rotasProtegidas) {
      expect(rotas).toContain(rota);
    }

    // A decisão de publicar a capacidade é do Core/PDP; o app não tem gate local.
    expect(rotas).toContain('provisionarSegredoImap');
    expect(rotas).toContain('garantirDono');
    expect(rotas).toContain('/api/v1/erlmail/email-accounts/:id/viewers');

    const middleware = ler('erlmail/backend/src/server/middleware.ts');
    expect(middleware).not.toContain("exigirHomologacao('email.inbox_sync')");
  });

  it('mantém a imutabilidade e as migrações já aplicadas', () => {
    const init = ler('erlmail/backend/drizzle/0000_init.sql');
    expect(init).toContain('fn_erlmail_immutable');

    const arquivador = ler('erlmail/backend/drizzle/0003_arquivador.sql');
    expect(arquivador).toContain('fn_erlmail_immutable');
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
    const render = ler('erlmail/frontend/src/ui/render.ts');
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

    const app = ler('erlmail/frontend/src/ui/app.ts');
    expect(app).toContain('export function criarApp');

    const formatacao = ler('erlmail/frontend/src/ui/format.ts');
    expect(formatacao).toContain('export function formatarData');

    const tipos = ler('erlmail/frontend/src/types.ts');
    expect(tipos).toContain('export interface Saude');
    expect(tipos).toContain('export interface PreferenciaVisual');
  });

  it('mantém as capacidades universais e a credencial do ERLMail no Core', () => {
    expect(obterCapacidade('email.send')).toBeDefined();
    expect(obterCapacidade('email.inbox_sync')).toBeDefined();

    const seed = ler('aplicom-core/tests/helpers/seed.ts');
    expect(seed).toContain("erlmailClientId: 'erlmail.empresa-a'");
    expect(seed).toContain('erlmailClientSecret');
  });
});
