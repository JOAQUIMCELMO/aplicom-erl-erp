-- Schema de domínio da APLICOM CLINIC (fatia Agenda e pacientes).
-- Nenhuma regra universal reside aqui: identidade, capacidade, segredos,
-- conectores, idempotência, auditoria e medição ficam no APLICOM Core.
-- Nenhuma tabela guarda segredo, anexo, binário, prontuário ou dado clínico
-- sensível: apenas cadastro mínimo de paciente e agenda por tenant.

CREATE TABLE patients (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  full_name text NOT NULL,
  birth_date date,
  contact text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX patients_tenant_code_uq ON patients (tenant_id, code);
CREATE INDEX patients_tenant_name_idx ON patients (tenant_id, full_name);

CREATE TABLE appointments (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  idempotency_key text NOT NULL,
  patient_id uuid NOT NULL REFERENCES patients(id),
  professional_name text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appointments_janela_chk CHECK (ends_at > starts_at)
);
CREATE UNIQUE INDEX appointments_tenant_idempotency_key_uq ON appointments (tenant_id, idempotency_key);
CREATE INDEX appointments_tenant_patient_idx ON appointments (tenant_id, patient_id);
CREATE INDEX appointments_tenant_starts_idx ON appointments (tenant_id, starts_at);
CREATE INDEX appointments_tenant_status_idx ON appointments (tenant_id, status);

CREATE TABLE appointment_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  appointment_id uuid NOT NULL REFERENCES appointments(id),
  type text NOT NULL,
  actor text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX appointment_events_tenant_appointment_idx ON appointment_events (tenant_id, appointment_id);

CREATE TABLE visual_preferences (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  escopo text NOT NULL CHECK (escopo IN ('aplicativo', 'empresa', 'usuario')),
  app_id text NOT NULL,
  subject_id uuid NOT NULL,
  chave text NOT NULL CHECK (chave IN ('ambiente', 'modo')),
  valor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX visual_preferences_tenant_scope_subject_key_uq
  ON visual_preferences (tenant_id, escopo, subject_id, chave);

-- RLS com defesa em profundidade: o contexto vem de set_config local na transação.
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE visual_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients FORCE ROW LEVEL SECURITY;
ALTER TABLE appointments FORCE ROW LEVEL SECURITY;
ALTER TABLE appointment_events FORCE ROW LEVEL SECURITY;
ALTER TABLE visual_preferences FORCE ROW LEVEL SECURITY;

CREATE POLICY p_tenant ON patients
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);
CREATE POLICY p_tenant ON appointments
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);
CREATE POLICY p_tenant ON appointment_events
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);
CREATE POLICY p_tenant ON visual_preferences
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON patients TO clinic_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON appointments TO clinic_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON appointment_events TO clinic_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON visual_preferences TO clinic_app;
