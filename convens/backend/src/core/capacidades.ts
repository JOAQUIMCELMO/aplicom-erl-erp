import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * D17: `whatsapp.send` (incluindo a integração "tipo Bolten") e
 * `payment.charge` estão a homologar. Esta é a única porta de entrada para
 * elas no CONVENS e ela SEMPRE nega: não existe chamada ao Core, gravação em
 * `executions`, envio de mensagem, cobrança confirmada nem mudança de status.
 * `capacidadeExecutavel` é consultado antes de qualquer tentativa, para
 * confirmar que a capacidade não está publicada.
 */
export type CapacidadeAHomologar = 'whatsapp.send' | 'payment.charge';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'whatsapp.send': 'O envio de mensagens pelo WhatsApp (integração tipo Bolten)',
  'payment.charge': 'A autorização da cobrança',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma mensagem foi enviada, nenhuma cobrança foi confirmada e nenhuma execução foi registrada.`;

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
