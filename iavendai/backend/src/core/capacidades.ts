import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * `fiscal.document_process` e `payment.charge` estão a homologar. Esta é a
 * única porta de entrada para elas no APLICOM IAVENDAI e ela SEMPRE nega: não
 * existe chamada ao Core, consulta a fornecedor, documento fiscal, cobrança,
 * gravação em `executions`, webhook nem mudança de status. `capacidadeExecutavel`
 * é consultado antes de qualquer tentativa, para confirmar que a capacidade não
 * está publicada no catálogo universal.
 */
export type CapacidadeAHomologar = 'fiscal.document_process' | 'payment.charge';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'fiscal.document_process': 'O processamento do documento fiscal',
  'payment.charge': 'A cobrança do recebimento',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma consulta externa foi feita, nenhum documento foi processado, nenhuma cobrança foi efetuada e nenhuma execução foi registrada.`;

  // Mesmo se o catálogo universal mudar, a autorização continua bloqueada até
  // que a homologação documentada seja concluída neste aplicativo.
  if (disponivelNoCatalogo) {
    throw new AppError('CAPABILITY_NOT_PUBLISHED', mensagem, {
      capability: codigo,
      situacao: 'homologacao_pendente',
    });
  }
  throw new AppError('CAPABILITY_NOT_PUBLISHED', mensagem, {
    capability: codigo,
    situacao: 'a_homologar',
  });
}
