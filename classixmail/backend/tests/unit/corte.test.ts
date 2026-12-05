import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Prova da Etapa C: o legado de campanha e envio saiu, a base do arquivador
 * ficou. Complementa `retencao.test.ts` (lista branca) com a lista negativa e
 * os vínculos de ecossistema que mudaram no corte.
 */
const raiz = fileURLToPath(new URL('../../../../', import.meta.url));

function caminho(relativo: string): string {
  return join(raiz, relativo);
}

function ler(relativo: string): string {
  return readFileSync(caminho(relativo), 'utf8');
}

function tiposEm(diretorio: string): string[] {
  const absoluto = caminho(diretorio);
  const encontrados: string[] = [];
  for (const entrada of readdirSync(absoluto, { withFileTypes: true })) {
    const relativo = `${diretorio}/${entrada.name}`;
    if (entrada.isDirectory()) {
      encontrados.push(...tiposEm(relativo));
    } else if (entrada.name.endsWith('.ts')) {
      encontrados.push(relativo);
    }
  }
  return encontrados;
}

describe('corte do legado de campanha e envio', () => {
  it('remove os arquivos que só existiam para campanha e envio', () => {
    for (const arquivo of [
      'classixmail/backend/src/domain/campaigns.ts',
      'classixmail/backend/src/domain/domains.ts',
      'classixmail/backend/src/domain/mailboxes.ts',
      'classixmail/backend/src/domain/templates.ts',
      'classixmail/backend/src/outbox/email.ts',
      'classixmail/backend/tests/e2e/classixmail.test.ts',
    ]) {
      expect(existsSync(caminho(arquivo)), `legado ainda presente: ${arquivo}`)
        .toBe(false);
    }
  });

  it('não exporta nem consulta as tabelas legadas', () => {
    const schema = ler('classixmail/backend/src/db/schema.ts');
    for (const exportado of [
      'mailboxes', 'domains', 'templates', 'campaigns', 'recipients', 'sends',
      'emailOutbox',
    ]) {
      expect(schema).not.toMatch(
        new RegExp(`export const ${exportado} = pgTable`),
      );
    }

    const dominio = tiposEm('classixmail/backend/src/domain');
    expect(dominio).not.toContain('classixmail/backend/src/domain/campaigns.ts');
  });

  it('não expõe rotas de caixa, domínio, template, campanha ou destinatário', () => {
    const rotas = ler('classixmail/backend/src/server/routes.ts');
    for (const legado of [
      '/mailboxes', '/domains', '/templates', '/campaigns', '/recipients',
    ]) {
      expect(rotas).not.toContain(legado);
    }
  });

  it('remove o contrato de envio e preserva a credencial de máquina', () => {
    const cliente = ler('classixmail/backend/src/core/client.ts');
    expect(cliente).not.toContain('enviarEmail');
    expect(cliente).not.toContain('email.send');
    // O execute do Core agora é usado só para sincronização IMAP (capability
    // publicada/decidida pelo Core), não para envio.
    expect(cliente).toContain("capability: 'email.inbox_sync'");
    expect(cliente).toContain('/api/v1/services/execute');
    expect(cliente).toContain('/api/v1/connectors/email-accounts/secret');
    expect(cliente).toContain('export async function tokenDaMaquina');
    expect(cliente).toContain('export async function provisionarSegredoImap');
    expect(cliente).toContain('export async function sincronizarImapNoCore');
  });

  it('não deixa referência de envio no código de produção do CLASSIXMAIL', () => {
    for (const arquivo of tiposEm('classixmail/backend/src')) {
      const conteudo = ler(arquivo);
      expect(conteudo, `${arquivo} ainda cita email.send`)
        .not.toContain('email.send');
    }
  });

  it('aplica a migração 0004 com guarda de dados e sem CASCADE', () => {
    const migracao = ler('classixmail/backend/drizzle/0004_corte_legado.sql');
    expect(migracao).toContain('corte do legado abortado');
    expect(migracao).toContain('to_regprocedure');
    expect(migracao).not.toMatch(/DROP\s+TABLE[^;]*CASCADE/i);
    for (const tabela of [
      'sends', 'recipients', 'campaigns', 'templates', 'domains', 'mailboxes',
      'email_outbox',
    ]) {
      expect(migracao).toContain(`DROP TABLE IF EXISTS ${tabela}`);
    }
  });

  it('mantém o ecossistema coerente com um CLASSIXMAIL que só arquiva', () => {
    const capacidades = ler('aplicom/src/motor/capacidades.ts');
    expect(capacidades).toContain("codigo: 'email.send'");
    expect(capacidades).toContain("codigo: 'email.inbox_sync'");

    const aplicativos = ler('aplicom/src/motor/aplicativos.ts');
    expect(aplicativos).not.toMatch(/destino: 'APLICOM_CLASSIXMAIL'/);

    const seed = ler('aplicom-core/tests/helpers/seed.ts');
    expect(seed).toContain("classixmailClientId: 'classixmail.empresa-a'");
    expect(seed).not.toMatch(/appId: classixmail\.id,\s*capabilityId/);
  });
});
