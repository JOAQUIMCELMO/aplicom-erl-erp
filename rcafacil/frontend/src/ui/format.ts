import type { Etapa, StatusProposta } from '../types.js';

const moeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatarMoeda(cents: number): string {
  return moeda.format(cents / 100);
}

export function formatarData(valor: string | null | undefined): string {
  if (!valor) return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '—' : dataHora.format(data);
}

const ETAPAS: Record<Etapa, string> = {
  prospecting: 'Prospecção',
  qualification: 'Qualificação',
  proposal: 'Proposta',
  negotiation: 'Negociação',
  closed_won: 'Fechada ganha',
  closed_lost: 'Fechada perdida',
};

export function rotuloEtapa(etapa: Etapa | string): string {
  return ETAPAS[etapa as Etapa] ?? etapa;
}

const STATUS: Record<StatusProposta, string> = {
  draft: 'Rascunho',
  pending_approval: 'Aguardando aprovação',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
  sent: 'Enviada',
};

export function rotuloStatus(status: StatusProposta | string): string {
  return STATUS[status as StatusProposta] ?? status;
}

const ATIVIDADES: Record<string, string> = {
  call: 'Ligação',
  meeting: 'Reunião',
  task: 'Tarefa',
};

export function rotuloAtividade(kind: string): string {
  return ATIVIDADES[kind] ?? kind;
}
