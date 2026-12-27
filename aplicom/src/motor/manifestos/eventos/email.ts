import type { ManifestoEvento } from '../tipos.js';

/**
 * Evento de outbox síncrono dos aplicativos para `email.send`. O registro é
 * gravado na tabela do próprio app antes do efeito externo e a publicação
 * acontece no mesmo request (sem fila assíncrona entre app e Core).
 */
export const manifestoEvento: ManifestoEvento = {
  codigo: 'email.send',
  descricao: 'Evento de outbox local do efeito externo email.send.',
  produtor: 'APLICOM_BASE',
  contrato: 'aplicom/src/contratos/outbox/email.ts',
  entrega: 'outbox_sincrono_app',
  tabela: 'email_outbox',
  status: ['pendente', 'publicado', 'falhou'],
  observacao: 'Cada app mantém a própria tabela email_outbox com RLS por tenant; falha do Core marca falhou e preserva o fail-closed.',
};
