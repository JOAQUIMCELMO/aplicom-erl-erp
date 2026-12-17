import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * Capacidades clínicas externas (prontuário/integração) não estão homologadas.
 * Esta é a única porta de entrada para elas na APLICOM CLINIC e SEMPRE nega:
 * não existe chamada ao Core, leitura de corpo clínico, gravação em `executions`,
 * webhook nem mudança de estado. A decisão acontece antes de qualquer leitura.
 */
export type CapacidadeClinicaNaoPublicada = 'clinical.record.read';

const DESCRICOES: Record<CapacidadeClinicaNaoPublicada, string> = {
  'clinical.record.read': 'A consulta de prontuário clínico externo',
};

export function exigirCapacidadePublicada(codigo: CapacidadeClinicaNaoPublicada): never {
  // A decisão é tomada antes de qualquer leitura de corpo/efeito externo.
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma consulta externa foi feita, nenhum dado clínico foi lido e nenhuma execução foi registrada.`;
  throw new AppError('CAPABILITY_NOT_PUBLISHED', mensagem, {
    capability: codigo,
    situacao: disponivelNoCatalogo ? 'homologacao_pendente' : 'nao_publicada',
  });
}
