import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

/**
 * D8/UM-008: o AIDIA não promove capacidade. Mesmo que o catálogo universal
 * passe a marcar uma capacidade como executável, a autorização de homologação
 * pertence à Admin ERL no Core — nunca a este backend.
 */
vi.mock('@aplicom/base', async (importOriginal) => {
  const atual = await importOriginal<typeof import('@aplicom/base')>();
  return { ...atual, capacidadeExecutavel: () => true };
});

function listarTs(diretorio: string): string[] {
  const entrada = statSync(diretorio, { throwIfNoEntry: false });
  if (!entrada?.isDirectory()) return [];
  return readdirSync(diretorio).flatMap((nome) => {
    const caminho = join(diretorio, nome);
    return statSync(caminho).isDirectory()
      ? listarTs(caminho)
      : caminho.endsWith('.ts') ? [caminho] : [];
  });
}

describe('D8 — reforço da UM-008 no AIDIA', () => {
  it('nega mesmo se o catálogo universal marcar a capacidade como executável', async () => {
    const {
      CAPACIDADES_A_HOMOLOGAR, exigirHomologacao, listarModelosPublicados,
    } = await import('../../src/core/capacidades.js');
    const { AppError } = await import('../../src/errors.js');

    for (const codigo of CAPACIDADES_A_HOMOLOGAR) {
      try {
        exigirHomologacao(codigo);
        throw new Error(`A capacidade ${codigo} não foi bloqueada.`);
      } catch (erro) {
        expect(erro).toBeInstanceOf(AppError);
        expect((erro as AppError).code).toBe('CAPABILITY_NOT_PUBLISHED');
        expect((erro as AppError).statusCode).toBe(403);
        expect((erro as AppError).details).toMatchObject({
          capability: codigo,
          situacao: 'homologacao_pendente',
        });
      }
    }
    expect(listarModelosPublicados()).toEqual([]);
  });

  it('nenhum módulo de produção promove capacidade no catálogo do Core', () => {
    const raiz = dirname(fileURLToPath(import.meta.url));
    const diretorios = [
      resolve(raiz, '../../src'),
      resolve(raiz, '../../../frontend/src'),
    ];
    const proibidos = [
      'registrarConector(',
      'from(capabilities)',
      'connectorVersions',
      'appCapabilities',
      'servicePermissions',
      'servicePlans',
      "status: 'published'",
    ];

    for (const diretorio of diretorios) {
      for (const arquivo of listarTs(diretorio)) {
        const conteudo = readFileSync(arquivo, 'utf8');
        for (const padrao of proibidos) {
          expect(conteudo, `${arquivo} não deve conter ${padrao}`).not.toContain(padrao);
        }
      }
    }
  });
});
