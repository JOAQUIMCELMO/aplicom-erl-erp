import { capacidadeExecutavel } from '@aplicom/base';
import { AppError } from '../errors.js';

/**
 * `vehicle.data_query` e `fiscal.document_process` estão a homologar. Esta é a
 * única porta de entrada para elas no APLICOM OFICINA e ela SEMPRE nega: não
 * existe chamada ao Core, consulta a placa/frota/fornecedor, documento fiscal,
 * gravação em `executions`, webhook nem mudança de status. `capacidadeExecutavel`
 * é consultado antes de qualquer tentativa, para confirmar que a capacidade não
 * está publicada no catálogo universal.
 */
export type CapacidadeAHomologar = 'vehicle.data_query' | 'fiscal.document_process';

const DESCRICOES: Record<CapacidadeAHomologar, string> = {
  'vehicle.data_query': 'A consulta de dados de placa',
  'fiscal.document_process': 'O processamento do documento fiscal',
};

export function exigirHomologacao(codigo: CapacidadeAHomologar): never {
  const disponivelNoCatalogo = capacidadeExecutavel(codigo);
  const mensagem = `${DESCRICOES[codigo]} depende da homologação da capacidade ${codigo}. Nenhuma consulta externa foi feita, nenhum documento foi processado e nenhuma execução foi registrada.`;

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
