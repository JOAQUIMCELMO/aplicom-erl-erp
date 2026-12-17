import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant } from '../db/client.js';
import { appointmentEvents, appointments } from '../db/schema.js';
import { AppError } from '../errors.js';
import { buscarPaciente } from './pacientes.js';

export interface AgendamentoResposta {
  id: string;
  idempotencyKey: string;
  patientId: string;
  professionalName: string;
  startsAt: Date;
  endsAt: Date;
  status: 'scheduled' | 'cancelled';
  notes: string | null;
  createdAt: Date;
}

export interface CriarAgendamentoInput {
  idempotencyKey: string;
  patientId: string;
  professionalName: string;
  startsAt: Date;
  endsAt: Date;
  notes?: string | null;
}

export interface ResultadoAgendamento {
  agendamento: AgendamentoResposta;
  replay: boolean;
}

function conflitoDeCodigo(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null && (erro as { code?: string }).code === '23505';
}

export function validarJanela(startsAt: Date, endsAt: Date): void {
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw new AppError('INVALID_REQUEST', 'A janela do agendamento é inválida.');
  }
  if (endsAt <= startsAt) {
    throw new AppError('INVALID_REQUEST', 'O fim do agendamento deve ser posterior ao início.');
  }
}

export function normalizarProfissional(nome: string): string {
  const texto = nome.trim().replace(/\s+/g, ' ');
  if (texto.length < 2 || texto.length > 160) {
    throw new AppError('INVALID_REQUEST', 'O nome do profissional é obrigatório.');
  }
  return texto;
}

export function normalizarNotas(notas: string | null | undefined): string | null {
  if (notas === undefined || notas === null || notas.trim() === '') return null;
  const texto = notas.trim();
  if (texto.length > 500) throw new AppError('INVALID_REQUEST', 'A observação é muito longa.');
  return texto;
}

function mapear(linha: typeof appointments.$inferSelect): AgendamentoResposta {
  const status = linha.status === 'cancelled' ? 'cancelled' : 'scheduled';
  return {
    id: linha.id,
    idempotencyKey: linha.idempotencyKey,
    patientId: linha.patientId,
    professionalName: linha.professionalName,
    startsAt: linha.startsAt,
    endsAt: linha.endsAt,
    status,
    notes: linha.notes,
    createdAt: linha.createdAt,
  };
}

export async function listarAgendamentos(tenantId: string): Promise<AgendamentoResposta[]> {
  return withTenant(tenantId, async (tx) => {
    const linhas = await tx.select().from(appointments)
      .where(eq(appointments.tenantId, tenantId))
      .orderBy(asc(appointments.startsAt), asc(appointments.createdAt));
    return linhas.map(mapear);
  });
}

export async function buscarAgendamento(tenantId: string, agendamentoId: string): Promise<AgendamentoResposta> {
  return withTenant(tenantId, async (tx) => {
    const [linha] = await tx.select().from(appointments).where(and(
      eq(appointments.tenantId, tenantId), eq(appointments.id, agendamentoId),
    )).limit(1);
    if (!linha) throw new AppError('NOT_FOUND', 'Agendamento não encontrado neste tenant.');
    return mapear(linha);
  });
}

export async function criarAgendamento(
  tenantId: string, input: CriarAgendamentoInput,
): Promise<ResultadoAgendamento> {
  validarJanela(input.startsAt, input.endsAt);
  const professionalName = normalizarProfissional(input.professionalName);
  const notes = normalizarNotas(input.notes);
  const idempotencyKey = input.idempotencyKey.trim();
  if (idempotencyKey.length < 4 || idempotencyKey.length > 160) {
    throw new AppError('INVALID_REQUEST', 'A chave de idempotência é obrigatória.');
  }

  const existente = await withTenant(tenantId, async (tx) => {
    const [linha] = await tx.select({ id: appointments.id }).from(appointments).where(and(
      eq(appointments.tenantId, tenantId),
      eq(appointments.idempotencyKey, idempotencyKey),
    )).limit(1);
    return linha?.id ?? null;
  });
  if (existente) return { agendamento: await buscarAgendamento(tenantId, existente), replay: true };

  const agendamentoId = uuidv7();
  try {
    await withTenant(tenantId, async (tx) => {
      const paciente = await buscarPaciente(tx, tenantId, input.patientId);
      if (!paciente.active) {
        throw new AppError('INVALID_STATE', 'Não é possível agendar para paciente inativo.');
      }
      await tx.insert(appointments).values({
        id: agendamentoId,
        tenantId,
        idempotencyKey,
        patientId: input.patientId,
        professionalName,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        status: 'scheduled',
        notes,
      });
      await tx.insert(appointmentEvents).values({
        id: uuidv7(), tenantId, appointmentId: agendamentoId,
        type: 'scheduled', actor: 'sistema',
        metadata: { idempotencyKey },
      });
    });
  } catch (erro) {
    if (conflitoDeCodigo(erro)) {
      const replay = await withTenant(tenantId, async (tx) => {
        const [linha] = await tx.select({ id: appointments.id }).from(appointments).where(and(
          eq(appointments.tenantId, tenantId),
          eq(appointments.idempotencyKey, idempotencyKey),
        )).limit(1);
        return linha?.id ?? null;
      });
      if (replay) return { agendamento: await buscarAgendamento(tenantId, replay), replay: true };
    }
    throw erro;
  }

  return { agendamento: await buscarAgendamento(tenantId, agendamentoId), replay: false };
}

export async function cancelarAgendamento(
  tenantId: string, agendamentoId: string, actor: string,
): Promise<AgendamentoResposta> {
  return withTenant(tenantId, async (tx) => {
    const [linha] = await tx.select().from(appointments).where(and(
      eq(appointments.tenantId, tenantId), eq(appointments.id, agendamentoId),
    )).for('update').limit(1);
    if (!linha) throw new AppError('NOT_FOUND', 'Agendamento não encontrado neste tenant.');
    if (linha.status === 'cancelled') return mapear(linha);

    const [atualizado] = await tx.update(appointments).set({ status: 'cancelled' }).where(and(
      eq(appointments.tenantId, tenantId), eq(appointments.id, agendamentoId),
    )).returning();
    await tx.insert(appointmentEvents).values({
      id: uuidv7(), tenantId, appointmentId: agendamentoId,
      type: 'cancelled', actor, metadata: { anterior: linha.status },
    });
    if (!atualizado) throw new AppError('INTERNAL_ERROR');
    return mapear(atualizado);
  });
}
