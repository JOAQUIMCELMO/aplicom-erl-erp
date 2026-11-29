import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * D17: `fiscal.document_process` e `payment.refund` estão a homologar. Esta é a
 * única porta de entrada para elas no CLASSIXPRESTO e ela SEMPRE nega: não existe
 * chamada ao Core, gravação em `executions`, API de nota fiscal, API bancária,
 * webhook nem mudança de status. `capacidadeExecutavel` é consultado antes de
 * qualquer tentativa, para confirmar que a capacidade não está publicada.
 */
export type CapacidadeAHomologar = 'fiscal.document_process' | 'payment.refund';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'fiscal.document_process': 'O processamento do documento fiscal',
  'payment.refund': 'O reembolso da despesa',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhum documento fiscal foi processado, nenhum reembolso foi solicitado e nenhuma execução foi registrada.`;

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
