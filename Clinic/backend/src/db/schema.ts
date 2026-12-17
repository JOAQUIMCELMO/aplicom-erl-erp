import {
  boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id; a política RLS usa essa coluna. */
const tempo = { withTimezone: true } as const;

export const patients = pgTable('patients', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  fullName: text('full_name').notNull(),
  birthDate: text('birth_date'),
  contact: text('contact'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('patients_tenant_code_uq').on(t.tenantId, t.code),
  index('patients_tenant_name_idx').on(t.tenantId, t.fullName),
]);

export const appointments = pgTable('appointments', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  patientId: uuid('patient_id').notNull().references(() => patients.id),
  professionalName: text('professional_name').notNull(),
  startsAt: timestamp('starts_at', tempo).notNull(),
  endsAt: timestamp('ends_at', tempo).notNull(),
  status: text('status').notNull().default('scheduled'),
  notes: text('notes'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('appointments_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('appointments_tenant_patient_idx').on(t.tenantId, t.patientId),
  index('appointments_tenant_starts_idx').on(t.tenantId, t.startsAt),
  index('appointments_tenant_status_idx').on(t.tenantId, t.status),
]);

export const appointmentEvents = pgTable('appointment_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  appointmentId: uuid('appointment_id').notNull().references(() => appointments.id),
  type: text('type').notNull(),
  actor: text('actor'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('appointment_events_tenant_appointment_idx').on(t.tenantId, t.appointmentId),
]);

/**
 * Preferência visual do COLOR STUDIO. O tenant vem do token; subject_id é a
 * chave do escopo: tenant para aplicativo/empresa e usuário para usuario.
 */
export const visualPreferences = pgTable('visual_preferences', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  escopo: text('escopo').notNull(),
  appId: text('app_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  chave: text('chave').notNull(),
  valor: text('valor').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('visual_preferences_tenant_scope_subject_key_uq')
    .on(t.tenantId, t.escopo, t.subjectId, t.chave),
]);

/** Registro local do efeito externo `email.send`, com RLS por tenant. */
export const emailOutbox = pgTable('email_outbox', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  aggregateType: text('aggregate_type').notNull(),
  aggregateId: text('aggregate_id').notNull(),
  evento: text('evento').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  status: text('status').notNull(),
  executionId: uuid('execution_id'),
  traceId: text('trace_id'),
  connectorVersion: text('connector_version'),
  erro: text('erro'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('email_outbox_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('email_outbox_tenant_status_idx').on(t.tenantId, t.status),
]);

export const schema = {
  patients, appointments, appointmentEvents, visualPreferences, emailOutbox,
};
