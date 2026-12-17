/** Tipos públicos devolvidos pela API da APLICOM CLINIC. Nenhum segredo aqui. */

export interface Saude { status: string; app: string; }

export interface Paciente {
  id: string;
  code: string;
  fullName: string;
  birthDate: string | null;
  contact: string | null;
  active: boolean;
  createdAt: string;
}

export interface Agendamento {
  id: string;
  idempotencyKey: string;
  patientId: string;
  professionalName: string;
  startsAt: string;
  endsAt: string;
  status: 'scheduled' | 'cancelled';
  notes: string | null;
  createdAt: string;
}

export interface Contadores {
  pacientes: number;
  agendamentos: number;
  agendados: number;
  cancelados: number;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
