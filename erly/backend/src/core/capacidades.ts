/**
 * Única porta de entrada para capacidades a homologar. Nega ANTES de ler corpo,
 * chamar o Core, gravar execução ou mudar estado (D17). A resposta não expõe
 * detalhe técnico nem o código da capacidade (CA-ERL-006).
 */
import { AppError } from '../errors.js';

export const CAPACIDADES_A_HOMOLOGAR = [
  'ai.completion',
  'embedding.create',
  'moderation.check',
] as const;

export type CapacidadeAHomologar = (typeof CAPACIDADES_A_HOMOLOGAR)[number];

export function ehCapacidadeAHomologar(codigo: string): codigo is CapacidadeAHomologar {
  return (CAPACIDADES_A_HOMOLOGAR as readonly string[]).includes(codigo);
}

export function situacaoDaCapacidade(_codigo: CapacidadeAHomologar): 'a_homologar' {
  return 'a_homologar';
}

export function exigirHomologacao(codigo: string): never {
  if (!ehCapacidadeAHomologar(codigo)) {
    throw new AppError('NOT_FOUND', 'Capacidade desconhecida no catálogo do agente ERLy.');
  }
  throw new AppError(
    'CAPABILITY_NOT_PUBLISHED',
    'Esta capacidade ainda não foi publicada. Nenhuma chamada foi feita, nenhum modelo '
      + 'foi usado, nenhuma execução foi registrada e nenhum estado foi alterado.',
  );
}

/** Nenhum modelo é publicado sem documentação oficial e homologação ERL. */
export function modelosPublicados(): readonly { code: string; status: string }[] {
  return [];
}
