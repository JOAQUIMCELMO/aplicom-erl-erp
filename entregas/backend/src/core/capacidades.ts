import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * Cotação com transportadora e rastreio externo estão a homologar (D17). Esta é
 * a única porta de entrada para elas na APLICOM ENTREGAS e SEMPRE nega: não
 * existe chamada ao Core, transportadora, gravação em `executions`, webhook nem
 * mudança de estado. A decisão acontece antes de qualquer leitura de corpo.
 */
export type CapacidadeAHomologar = 'shipping.quote' | 'tracking.query';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'shipping.quote': 'A cotação com transportadora',
  'tracking.query': 'A consulta de rastreio externo',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma consulta externa foi feita, nenhum pedido foi alterado e nenhuma execução foi registrada.`;
  throw new AppError('CAPABILITY_NOT_PUBLISHED', mensagem, {
    capability: codigo,
    situacao: disponivelNoCatalogo ? 'homologacao_pendente' : 'a_homologar',
  });
}
