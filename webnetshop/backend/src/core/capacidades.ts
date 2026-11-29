import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * Cobrança, estorno e cotação externa de frete estão a homologar (D17). Esta é a
 * única porta de entrada para elas na WEBNETSHOP e SEMPRE nega: não existe
 * chamada ao Core, gateway, transportadora, gravação em `executions`, webhook
 * nem mudança de status. A decisão acontece antes de qualquer leitura de corpo.
 */
export type CapacidadeAHomologar = 'payment.charge' | 'payment.refund' | 'shipping.quote';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'payment.charge': 'A cobrança do pedido',
  'payment.refund': 'O estorno do pedido',
  'shipping.quote': 'A cotação com transportadora',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma consulta externa foi feita, nenhuma cobrança ou estorno foi efetuado e nenhuma execução foi registrada.`;
  throw new AppError('CAPABILITY_NOT_PUBLISHED', mensagem, {
    capability: codigo,
    situacao: disponivelNoCatalogo ? 'homologacao_pendente' : 'a_homologar',
  });
}
