import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * D17: `email.inbox_sync` está a homologar. A sincronização de contas é a única
 * porta de entrada de mensagens externas e SEMPRE nega nesta fatia: não há
 * chamada ao Core, leitura de provedor, gravação de mensagem ou execução
 * registrada. O CLASSIXMAIL também não envia e não entrega caixa de entrada.
 */
export type CapacidadeAHomologar = 'email.inbox_sync';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'email.inbox_sync':
    'A sincronização de contas de e-mail para arquivamento',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma conta foi lida, nenhuma mensagem foi arquivada e nenhuma execução foi registrada.`;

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
