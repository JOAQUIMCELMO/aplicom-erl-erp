# APLICOM Core

Motor central do ecossistema APLICOM. Tudo o que é padrão universal vive aqui.

## Regra de ouro

> O que é padrão universal, o APLICOM faz uma vez para todos.
> O que é único de um aplicativo, fica no backend do aplicativo.
> O APLICOM Vision contém somente design e layout.

## Documentos base

- `openapi/applicom-core.v2.yaml` — contrato de execução
- `src/db/schema.ts` — modelo de dados
- `drizzle/*.sql` — DDL gerado, verificação de roles, RLS, grants, triggers e índices
- `tests/e2e/fase1.test.ts` — suíte de aceitação da Fase 1

## Executar

```bash
npm install
npm run db:bootstrap   # uma vez, com DATABASE_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm test
```

> Os testes são a especificação executável da Fase 1 e devem passar com
> PostgreSQL, as roles descritas em `.env.example` e as migrações aplicadas.

## Fronteiras de segurança

- `DATABASE_URL` → role `aplicom_app`, sem `BYPASSRLS`: todo dado de tenant passa por `tenantDb()`.
- `DATABASE_ADMIN_URL` → role `aplicom_operator`, com `BYPASSRLS`: apenas seeds, migrações, catálogo global e verificação de credenciais.
- Chaves JWT assimétricas: `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY`. Em desenvolvimento, chaves efêmeras são geradas com aviso.
- Senhas e segredos de aplicativo usam Argon2id (`@node-rs/argon2`); hashes SHA-256 legados são rejeitados, sem fallback inseguro.
- Segredos de conector e TOTP usam AES-256-GCM com chave HKDF por tenant e AAD.

