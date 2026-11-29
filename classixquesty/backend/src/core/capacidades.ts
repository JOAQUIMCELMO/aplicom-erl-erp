import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * D17: `survey.create` e `notification.push` estão a homologar. Esta é a única
 * porta de entrada para elas no CLASSIXQUESTY e ela SEMPRE nega: não existe
 * chamada ao Core, gravação em `executions`, publicação externa, lembrete,
 * webhook nem mudança de status. `capacidadeExecutavel` é consultado antes de
 * qualquer tentativa, para confirmar que a capacidade não está publicada.
 */
export type CapacidadeAHomologar = 'survey.create' | 'notification.push';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'survey.create': 'A publicação da pesquisa em serviço externo',
  'notification.push': 'O lembrete de prazo por notificação push',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma pesquisa foi publicada externamente, nenhum lembrete foi enviado e nenhuma execução foi registrada.`;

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
