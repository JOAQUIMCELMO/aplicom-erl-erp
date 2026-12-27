# Backend ERLQuesty

Fatia vertical de pesquisas e formulários. Segue o mesmo padrão do backend do
CONVENS: TypeScript ESM NodeNext, servidor HTTP nativo (`node:http`) sem framework externo, Drizzle sobre node-postgres, JWKS
remoto do APLICOM Core, `zod` e erros normalizados por `@aplicom/base`.

O prefixo HTTP é `/api/v1/erlquesty`; somente `/health` é público. Cada
requisição usa o tenant do JWT. O banco é `aplicom_erlquesty`, com a role
`erlquesty_app` sem `BYPASSRLS` e RLS ENABLE/FORCE em todas as tabelas.

## Homologação (D17)

`survey.create` e `notification.push` estão **a homologar**. As rotas
`publish-external` e `remind` passam por `exigirHomologacao()` e devolvem
sempre `403 CAPABILITY_NOT_PUBLISHED`, sem chamar o Core, sem gravar
`executions`, sem alterar status e sem efeito externo. A única capacidade
executada de verdade é `email.send` (demo determinística do Core), usada nos
convites. Não há webhook, serviço externo de pesquisa ou credencial de
provedor neste backend.

## COLOR STUDIO

As rotas `/api/v1/erlquesty/visual-preferences` (GET, PUT e DELETE) leem e
gravam a preferência visual em `visual_preferences`. Nenhum estado entra no
Vision ou no Core: `tenant_id`, `app_id` e `subject_id` vêm sempre do token.
A precedência é aplicativo > empresa > usuário > padrão oficial; escolher o
padrão remove os registros do sujeito. A migração
`drizzle/0001_preferencias_visuais.sql` aplica RLS ENABLE/FORCE e GRANT à role
`erlquesty_app`, no mesmo padrão fail-closed das demais tabelas.

## Comandos

```bash
npm install
npm run db:bootstrap   # uma vez, com ERLQuesty_BOOTSTRAP_URL de superusuário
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
| GET | `/forms/:id/events` |
| GET | `/forms/:id/questions` |
| GET | `/forms/:id/report` |
| GET | `/forms/:id/responses` |
| GET | `/forms/:id` |
| GET | `/forms` |
| GET | `/health` |
| GET | `/visual-preferences` |
| POST | `/forms/:id/close` |
| POST | `/forms/:id/invite` |
| POST | `/forms/:id/publish-external` |
| POST | `/forms/:id/publish` |
| POST | `/forms/:id/questions` |
| POST | `/forms/:id/remind` |
| POST | `/forms/:id/responses` |
| POST | `/forms` |
| POST | `/responses/:id/anonymize` |
| POST | `/responses/:id/exclude` |
| PUT | `/visual-preferences` |
