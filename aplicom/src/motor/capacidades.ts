/**
 * Catálogo universal de capacidades. `email.send` (demo determinístico/echo) e
 * `email.inbox_sync` (conector imap_readonly, homologado pela ERL no catálogo)
 * estão marcadas como implementadas. As demais ficam "a homologar": sem
 * documentação oficial e autorização ERL não entram no catálogo executável do
 * Core (D17). A publicação/execução real no ambiente depende do Core/admin.
 */
export type StatusCapacidade = 'implementada' | 'a_homologar';

export interface CapacidadeUniversal {
  codigo: string;
  status: StatusCapacidade;
  descricao: string;
  documentacaoOficial: boolean;
}

export const CAPACIDADES_UNIVERSAIS: readonly CapacidadeUniversal[] = [
  {
    codigo: 'email.send',
    status: 'implementada',
    descricao: 'Envio de e-mail pelo conector demo determinístico (echo).',
    documentacaoOficial: true,
  },
  { codigo: 'email.inbox_sync', status: 'implementada', descricao: 'Leitura e sincronização de mensagens para arquivamento via conector imap_readonly, homologada pela ERL.', documentacaoOficial: true },
  { codigo: 'email.event_ingest', status: 'a_homologar', descricao: 'Ingestão de eventos de abertura, clique e bounce; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'payment.charge', status: 'a_homologar', descricao: 'Cobrança em gateway; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'payment.refund', status: 'a_homologar', descricao: 'Estorno em gateway; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'fiscal.document_process', status: 'a_homologar', descricao: 'Processamento de documento fiscal.', documentacaoOficial: false },
  { codigo: 'tracking.query', status: 'a_homologar', descricao: 'Consulta de rastreio externo; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'shipping.quote', status: 'a_homologar', descricao: 'Cotação de frete com transportadora; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'ai.completion', status: 'a_homologar', descricao: 'Conclusão de modelo de IA; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'embedding.create', status: 'a_homologar', descricao: 'Geração de embedding; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'moderation.check', status: 'a_homologar', descricao: 'Verificação de conteúdo pelo APLICOM ERLy; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'survey.create', status: 'a_homologar', descricao: 'Publicação de pesquisa em serviço externo pelo APLICOM CLASSIXQUESTY.', documentacaoOficial: false },
  { codigo: 'notification.push', status: 'a_homologar', descricao: 'Lembrete de prazo por notificação push; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'whatsapp.send', status: 'a_homologar', descricao: 'Mensageria para o APLICOM CONVENS; integração tipo Bolten exige documentação oficial e autorização ERL.', documentacaoOficial: false },
  { codigo: 'vehicle.data_query', status: 'a_homologar', descricao: 'Consulta de placa, frota ou fornecedor para o APLICOM OFICINA; exige documentação oficial e autorização ERL.', documentacaoOficial: false },
] as const;

export function obterCapacidade(codigo: string): CapacidadeUniversal | undefined {
  return CAPACIDADES_UNIVERSAIS.find((capacidade) => capacidade.codigo === codigo);
}

/** Capacidade "a homologar" nunca é apresentada como disponível. */
export function capacidadeExecutavel(codigo: string): boolean {
  return obterCapacidade(codigo)?.status === 'implementada';
}

export function capacidadesExecutaveis(): readonly string[] {
  return CAPACIDADES_UNIVERSAIS
    .filter((capacidade) => capacidade.status === 'implementada')
    .map((capacidade) => capacidade.codigo);
}
