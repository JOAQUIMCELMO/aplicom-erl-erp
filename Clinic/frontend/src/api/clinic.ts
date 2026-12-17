import type { Agendamento, Paciente, PreferenciaVisual, Saude } from '../types.js';
import { requisitarJson, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';

export interface ClienteClinic {
  saude(): Promise<Saude>;
  listarPacientes(): Promise<Paciente[]>;
  criarPaciente(input: { code: string; fullName: string; birthDate?: string; contact?: string }): Promise<Paciente>;
  listarAgendamentos(): Promise<Agendamento[]>;
  criarAgendamento(input: {
    idempotencyKey: string; patientId: string; professionalName: string;
    startsAt: string; endsAt: string; notes?: string;
  }): Promise<Agendamento>;
  cancelarAgendamento(id: string, actor: string): Promise<Agendamento>;
  obterPreferenciaVisual(): Promise<PreferenciaVisual>;
  salvarPreferenciaVisual(input: { ambiente: string | null; modo: 'claro' | 'escuro' }): Promise<PreferenciaVisual>;
}

export function criarClienteClinic(
  baseUrl: string,
  token: string,
  fetchImpl: FetchImpl = fetch,
): ClienteClinic {
  const base = baseUrl.replace(/\/+$/, '') + BASE_API;
  const headers = () => ({
    'content-type': 'application/json',
    authorization: `Bearer ${token}`,
  });

  return {
    saude: () => requisitarJson<Saude>(fetchImpl, `${base.replace(BASE_API, '')}/health`),
    listarPacientes: () => requisitarJson<Paciente[]>(fetchImpl, `${base}/patients`, { headers: headers() }),
    criarPaciente: (input) => requisitarJson<Paciente>(fetchImpl, `${base}/patients`, {
      method: 'POST', headers: headers(), body: JSON.stringify(input),
    }),
    listarAgendamentos: () => requisitarJson<Agendamento[]>(fetchImpl, `${base}/appointments`, { headers: headers() }),
    criarAgendamento: (input) => requisitarJson<Agendamento>(fetchImpl, `${base}/appointments`, {
      method: 'POST', headers: headers(), body: JSON.stringify(input),
    }),
    cancelarAgendamento: (id, actor) => requisitarJson<Agendamento>(fetchImpl, `${base}/appointments/${id}/cancel`, {
      method: 'POST', headers: headers(), body: JSON.stringify({ actor }),
    }),
    obterPreferenciaVisual: () => requisitarJson<PreferenciaVisual>(fetchImpl, `${base}/preferences/visual`, { headers: headers() }),
    salvarPreferenciaVisual: (input) => requisitarJson<PreferenciaVisual>(fetchImpl, `${base}/preferences/visual`, {
      method: 'PUT', headers: headers(), body: JSON.stringify(input),
    }),
  };
}
