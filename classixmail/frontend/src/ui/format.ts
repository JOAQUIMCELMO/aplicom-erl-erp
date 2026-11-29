import type {
  Campanha, Destinatario, Dominio, Template,
} from '../types.js';

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatarData(valor: string | null | undefined): string {
  if (!valor) return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '—' : dataHora.format(data);
}

const STATUS_DOMINIO: Record<string, string> = {
  pending: 'Aguardando verificação',
  verified: 'Verificado',
  failed: 'Falha na verificação',
};

const STATUS_TEMPLATE: Record<string, string> = {
  draft: 'Rascunho',
  approved: 'Aprovado',
};

const STATUS_CAMPANHA: Record<string, string> = {
  draft: 'Rascunho',
  scheduled: 'Agendada',
  sending: 'Em envio',
  sent: 'Enviada',
  cancelled: 'Cancelada',
};

const STATUS_ENVIO: Record<string, string> = {
  pending: 'Pendente',
  sent: 'Enviado',
  failed: 'Falhou',
  skipped: 'Ignorado',
};

function rotulo(tabela: Record<string, string>, valor: string): string {
  return tabela[valor] ?? valor;
}

export function rotuloStatusDominio(status: string): string {
  return rotulo(STATUS_DOMINIO, status);
}

export function rotuloStatusTemplate(status: string): string {
  return rotulo(STATUS_TEMPLATE, status);
}

export function rotuloStatusCampanha(status: string): string {
  return rotulo(STATUS_CAMPANHA, status);
}

export function rotuloStatusEnvio(status: string | null | undefined): string {
  return rotulo(STATUS_ENVIO, status ?? 'pending');
}

export function dominioVerificado(dominio: Dominio): boolean {
  return dominio.verified === true
    || dominio.status === 'verified'
    || Boolean(dominio.verifiedAt);
}

export function templateAprovado(template: Template): boolean {
  return template.approved === true
    || template.status === 'approved'
    || Boolean(template.approvedAt);
}

export function campanhaEnviada(campanha: Campanha): boolean {
  return campanha.sent === true
    || campanha.status === 'sent'
    || Boolean(campanha.sentAt);
}

export function destinatarioOptOut(destinatario: Destinatario): boolean {
  return destinatario.optOut === true
    || destinatario.optedOut === true
    || Boolean(destinatario.optedOutAt);
}
