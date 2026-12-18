# APLICOM CLINIC — Backend

Backend da fatia **Agenda e pacientes** da APLICOM CLINIC.

## Escopo

- Cadastro de pacientes por tenant (código único, dados mínimos sem prontuário).
- Agendamento e cancelamento de consultas por tenant.
- Preferências visuais do COLOR STUDIO (resolução por tenant/usuário).
- Aviso de agenda por e-mail via Core (`email.send`, com outbox local).
- Capacidade clínica externa `clinical.record.read` bloqueada com `403 CAPABILITY_NOT_PUBLISHED` antes de qualquer leitura/efeito.

## Fora do escopo

- Prontuário, anamnese, diagnóstico, prescrição, exame, documento clínico.
- Faturamento, convênio, integração hospitalar, telemedicina.
- Qualquer capacidade além de `email.send`.

## Rodar local (dev)

```powershell
npm install
npm run db:bootstrap
npm run db:migrate
npm run dev
```

## Especialidades suportadas

Este módulo inicial foca em **agenda e pacientes**. As seguintes especialidades
são suportadas na fatia clínica (com RLS por tenant):

- Clínica Geral
- Pediatria
- Cardiologia
- Ortopedia
- Dermatologia
- Ginecologia
- Urologia
- Neurologia
- Oncologia
- Oftalmologia
- Otorrinolaringologia
- Radiologia
- Geriatria
- Medicina do Trabalho
- Medicina Preventiva

> **Nota:** Novas especialidades podem ser adicionadas nas versões seguintes. Cada
> especialidade opera dentro do seu tenant isolado; dados de um tenant não vaziam
> para outro. Capacidades clínicas externas (ex.: prontuário, faturamento, convênios)
> permanecem bloqueadas (403 CAPABILITY_NOT_PUBLISHED) até homologação explícita.

Banco esperado: `aplicom_clinic` em `127.0.0.1:55432`, role runtime `clinic_app` sem BYPASSRLS.
