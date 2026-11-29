import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * D17: `payment.charge`, `payment.refund` e `payment.webhook_ingest` estão a
 * homologar. Esta é a única porta de entrada para elas no CLASSIXPAY e ela
 * SEMPRE nega: não existe chamada ao Core, gravação em `executions` nem
 * mudança de status de cobrança. `capacidadeExecutavel` é consultado antes de
 * qualquer tentativa, para confirmar que a capacidade não está publicada.
 */
export type CapacidadePagamentoAHomologar =
  | 'payment.charge'
  | 'payment.refund'
  | 'payment.webhook_ingest';

const DESCRICOES: Record<CapacidadePagamentoAHomologar, string> = {
  'payment.charge': 'A autorização da cobrança',
  'payment.refund': 'A autorização do reembolso',
  'payment.webhook_ingest': 'A ingestão de eventos de pagamento',
};

export function exigirHomologacao(
  codigo: CapacidadePagamentoAHomologar,
): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma operação de pagamento foi executada e nenhuma cobrança foi paga.`;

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
