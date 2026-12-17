import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { enviarEmail } from '../core/client.js';
import { exigirCapacidadePublicada } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import { cancelarAgendamento, criarAgendamento, listarAgendamentos } from '../domain/agendamentos.js';
import { criarPaciente, listarPacientes } from '../domain/pacientes.js';
import { resolverPreferenciaVisual, salvarPreferenciaVisual } from '../domain/preferenciasVisuais.js';
import { AppError, envelopeErro, isAppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/clinic';
const idParam = z.object({ id: z.uuid() }).strict();

const dataIso = z.string().min(1)
  .refine((valor) => !Number.isNaN(Date.parse(valor)), {
    message: 'A data deve ser uma string ISO válida.',
  })
  .transform((valor) => new Date(valor));

/** Nenhum schema aceita dado clínico sensível, anexo, prontuário ou segredo. */
const pacienteSchema = z.object({
  code: z.string().min(1).max(40),
  fullName: z.string().min(2).max(160),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  contact: z.string().min(1).max(160).optional(),
}).strict();

const agendamentoSchema = z.object({
  idempotencyKey: z.string().min(4).max(160),
  patientId: z.uuid(),
  professionalName: z.string().min(2).max(160),
  startsAt: dataIso,
  endsAt: dataIso,
  notes: z.string().max(500).optional(),
}).strict().refine((valor) => valor.endsAt > valor.startsAt, {
  message: 'O fim do agendamento deve ser posterior ao início.',
});

const cancelarSchema = z.object({ actor: z.string().min(1).max(120) }).strict();

const preferenciaVisualSchema = z.object({
  ambiente: z.string()
    .regex(/^APC-COLOR-(00[1-9]|0[1-4][0-9]|050)$/)
    .nullable(),
  modo: z.enum(['claro', 'escuro']),
}).strict();

const avisoAgendaSchema = z.object({
  recipient: z.string().email().max(320),
  subject: z.string().min(1).max(200),
  message: z.string().min(1).max(2000),
  aggregateId: z.uuid().optional(),
}).strict();

function erroDoCliente(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidato = error as { statusCode?: unknown; code?: unknown };
  return (
    typeof candidato.statusCode === 'number'
    && candidato.statusCode >= 400
    && candidato.statusCode < 500
  ) || (
    typeof candidato.code === 'string' && candidato.code.startsWith('FST_')
  );
}

export function installErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    let appError: AppError;
    if (isAppError(error)) {
      appError = error;
    } else if (error instanceof z.ZodError) {
      appError = new AppError('INVALID_REQUEST', undefined, {
        campos: error.issues.map((issue) => issue.path.join('.')),
      });
    } else if (erroDoCliente(error)) {
      appError = new AppError('INVALID_REQUEST');
    } else {
      console.error('[clinic] erro interno não classificado', {
        traceId: request.traceId ?? '',
      });
      appError = new AppError('INTERNAL_ERROR');
    }
    return reply.code(appError.statusCode).send(
      envelopeErro(appError, request.traceId ?? ''),
    );
  });

  app.setNotFoundHandler((request, reply) => reply.code(404).send(
    envelopeErro(new AppError('NOT_FOUND'), request.traceId ?? ''),
  ));
}

export async function rotasClinic(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM CLINIC' }));

  // Pacientes ----------------------------------------------------------------
  app.post(`${PREFIXO}/patients`, async (request, reply) => {
    const body = pacienteSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarPaciente(tenantId, body));
  });
  app.get(`${PREFIXO}/patients`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarPacientes(tenantId);
  });

  // Agendamentos -------------------------------------------------------------
  app.post(`${PREFIXO}/appointments`, async (request, reply) => {
    const body = agendamentoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const resultado = await criarAgendamento(tenantId, body);
    return reply.code(resultado.replay ? 200 : 201).send(resultado.agendamento);
  });
  app.get(`${PREFIXO}/appointments`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarAgendamentos(tenantId);
  });
  app.post(`${PREFIXO}/appointments/:id/cancel`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = cancelarSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return cancelarAgendamento(tenantId, id, actor);
  });

  // Preferências visuais -----------------------------------------------------
  app.get(`${PREFIXO}/preferences/visual`, async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => resolverPreferenciaVisual(tx, auth));
  });
  app.put(`${PREFIXO}/preferences/visual`, async (request) => {
    const auth = autenticacao(request);
    const body = preferenciaVisualSchema.parse(request.body);
    return withTenant(auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, body));
  });
  app.delete(`${PREFIXO}/preferences/visual`, async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, {
      ambiente: null,
      modo: 'claro',
    }));
  });

  // Aviso por e-mail (capacidade demo email.send) ----------------------------
  app.post(`${PREFIXO}/agenda/notify`, async (request) => {
    const auth = autenticacao(request);
    const body = avisoAgendaSchema.parse(request.body);
    const aggregateId = body.aggregateId ?? auth.tenantId;
    const envio = await publicarEmailComOutbox({
      tenantId: auth.tenantId,
      aggregateType: 'appointment_notice',
      aggregateId,
      recipient: body.recipient,
      subject: body.subject,
      message: body.message,
      traceId: request.traceId ?? '',
    }, enviarEmail);
    return {
      sent: true,
      execution_id: envio.execution_id,
      trace_id: envio.trace_id,
    };
  });

  // Capacidade clínica não publicada: fail-closed antes de ler corpo/efeito. -
  app.post(`${PREFIXO}/clinical-record/query`, async () => {
    // Sem parse de corpo: a decisão acontece antes de qualquer leitura.
    return exigirCapacidadePublicada('clinical.record.read');
  });
}
