# Backend APLICOM CLASSIXPRESTO

Fatia vertical de despesas, aprovações, adiantamentos, fechamentos e lotes
contábeis. Segue o mesmo padrão do backend do CLASSIXQUESTY: TypeScript ESM
NodeNext, Fastify, Drizzle sobre node-postgres, JWKS remoto do APLICOM Core,
`zod` e erros normalizados por `@aplicom/base`.

O prefixo HTTP é `/api/v1/classixpresto`; somente `/health` é público. Cada
requisição usa o tenant do JWT. O banco é `aplicom_classixpresto`, com a role
`classixpresto_app` sem `BYPASSRLS` e RLS ENABLE/FORCE em todas as tabelas.

## Homologação (D17)

`fiscal.document_process` e `payment.refund` estão **a homologar**. As rotas
`process-document` e `reimburse` passam por `exigirHomologacao()` e devolvem
sempre `403 CAPABILITY_NOT_PUBLISHED`, sem validar corpo, sem chamar o Core,
sem gravar `executions`, sem alterar status e sem efeito externo. A única
capacidade executada de verdade é `email.send` (demo determinística do Core),
usada nas aprovações e rejeições. Não há webhook, API de nota fiscal, API
bancária nem credencial de provedor fiscal/bancário neste backend.

## COLOR STUDIO

As rotas `/api/v1/classixpresto/visual-preferences` (GET, PUT e DELETE) leem e
gravam a preferência visual em `visual_preferences`. Nenhum estado entra no
Vision ou no Core: `tenant_id`, `app_id` e `subject_id` vêm sempre do token.
A precedência é aplicativo > empresa > usuário > padrão oficial; escolher o
padrão remove os registros do sujeito. A migração
`drizzle/0001_preferencias_visuais.sql` aplica RLS ENABLE/FORCE e GRANT à role
`classixpresto_app`, no mesmo padrão fail-closed das demais tabelas.

## Comandos

```bash
npm install
npm run db:bootstrap   # uma vez, com CLASSIXPRESTO_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm run build
npm test
```

Variáveis de ambiente: veja `.env.example`.

## Inventário de rotas

Rotas registradas no backend (prefixo do aplicativo omitido; `/health` é público).

| Método | Rota |
|---|---|
| DELETE | `/visual-preferences` |
| GET | `/accounting-batches` |
| GET | `/advances` |
| GET | `/closings` |
| GET | `/expenses/:id/events` |
| GET | `/expenses/:id` |
| GET | `/expenses` |
| GET | `/health` |
| GET | `/policies` |
| GET | `/visual-preferences` |
| POST | `/accounting-batches` |
| POST | `/advances` |
| POST | `/closings/:id/close` |
| POST | `/closings/:id/reopen` |
| POST | `/closings` |
| POST | `/expenses/:id/approve` |
| POST | `/expenses/:id/process-document` |
| POST | `/expenses/:id/reimburse` |
| POST | `/expenses/:id/reject` |
| POST | `/expenses/:id/settle-advance` |
| POST | `/expenses/:id/submit` |
| POST | `/expenses` |
| POST | `/policies` |
| PUT | `/visual-preferences` |
