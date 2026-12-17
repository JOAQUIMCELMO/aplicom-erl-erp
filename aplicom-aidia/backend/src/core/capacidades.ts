import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * Única porta de entrada para capacidades a homologar. Nega ANTES de ler corpo,
 * chamar o Core, gravar `executions`, registrar consumo ou mudar estado.
 */
export const CAPACIDADES_A_HOMOLOGAR = [
  'ai.completion',
  'embedding.create',
  'payment.charge',
] as const;

export type CapacidadeAHomologar = (typeof CAPACIDADES_A_HOMOLOGAR)[number];

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'ai.completion': 'A geração de texto',
  'embedding.create': 'A geração de vetores',
  'payment.charge': 'A cobrança',
};

export function ehCapacidadeAHomologar(
  codigo: string,
): codigo is CapacidadeAHomologar {
  return (CAPACIDADES_A_HOMOLOGAR as readonly string[]).includes(codigo);
}

export function exigirHomologacao(codigo: string): never {
  if (!ehCapacidadeAHomologar(codigo)) {
    throw new AppError('NOT_FOUND', 'Capacidade desconhecida no catálogo da AIDIA.');
  }
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma chamada foi feita, nenhum modelo foi usado, nenhuma execução foi registrada e nenhum estado foi alterado.`;
  throw new AppError('CAPABILITY_NOT_PUBLISHED', mensagem, {
    capability: codigo,
    situacao: disponivelNoCatalogo ? 'homologacao_pendente' : 'a_homologar',
  });
}

/**
 * CA-AID-003: não existe modelo publicado sem documentação oficial e
 * homologação ERL. Esta lista permanece vazia até autorização específica.
 */
export function listarModelosPublicados(): readonly { code: string; status: string }[] {
  return [];
}
