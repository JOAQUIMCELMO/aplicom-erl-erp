# Kit canônico de aplicativo APLICOM

Estrutura mínima e verificável para uma aplicação filha nova do ecossistema
APLICOM (6 Base + 12 filhas). O kit **não altera** nenhuma aplicação existente:
é um molde declarativo para copiar para um repositório próprio.

## Regras invioláveis

1. Cada app tem **backend, banco e role próprios** (`backendProprio` e
   `bancoProprio`), com RLS habilitada e forçada por `tenant_id`.
2. Nenhum import cruzado entre apps: integração acontece só pelo Core
   (`/api/v1/auth`, `/api/v1/services`, `/api/v1/executions`) ou por metadado
   declarado na base (`@aplicom/base`).
3. Nenhuma chave de fornecedor, segredo, PEM ou URL de banco no código, no
   frontend, em logs ou nos manifestos. O Core é o único guardião de segredos.
4. Capacidade só executa quando o manifesto MF está `implementada`, com
   `documentacaoOficial` e `autorizacaoErel` verdadeiros (D17). Caso contrário,
   falha fechada com `403 CAPABILITY_NOT_PUBLISHED`.
5. Eventos de outbox usam o contrato universal de `@aplicom/base`
   (`criarRegistroOutboxEmail`), gravam antes do efeito externo e preservam o
   fail-closed.
6. A AIDIA é a 6ª Base: não aparece como app, não guarda segredo de provedor,
   não escolhe provedor e não executa capacidade.
7. Toda mudança de comportamento precisa de teste executado; falha de
   teste/build reverte a tentativa antes de outra rota (AAAA).

## Estrutura

<<novo-repo>/                     # estrutura canônica de uma aplicação filha
  README.md
  manifesto-aplicacao.ts          # modelo de MA para aplicom/src/motor/manifestos/aplicacoes
  backend/
    src/
      config.ts                   # env validada na inicialização
      errors.ts                   # somente códigos de erro universais
      main.ts
      auth/guard.ts               # valida JWT pelo JWKS do Core
      core/client.ts              # único caminho até capacidades no Core
      db/client.ts                # withTenant + set_config local à transação
      db/schema.ts                # tabelas com tenant_id
      domain/service.ts           # domínio isolado do app
      outbox/email.ts             # outbox síncrono de email.send
      server/app.ts
      server/middleware.ts        # trace, CORS, rate limit e autenticação
      server/routes.ts            # PREFIXO = '/api/v1/<slug>'
      server/types.ts
      server/http.ts              # cópia do kernel de aplicom-core/src/server/http.ts
    drizzle/0001_init.sql         # role NOBYPASSRLS, tabelas, RLS forçada, GRANT
    tests/
      boundary.test.ts            # fronteira de imports e RLS
      contract.test.ts            # contrato HTTP/OpenAPI
      fail-closed.test.ts         # CAPABILITY_NOT_PUBLISHED
  frontend/src/config.ts          # VITE_* sem segredo, URL do Core e do próprio app
```

`server/http.ts` não é copiado no kit: use sempre a versão vigente de
`aplicom-core/src/server/http.ts`, conferida por SHA-256 e linhas em
`npm run verificar:kernel-http --prefix aplicom`. O validador cobre os arquivos
do kit (exceto o kernel compartilhado) e o teste `aplicom/tests/kit.test.ts`
verifica estrutura e conteúdo.

## Substituições obrigatórias

| Token | Significado | Exemplo |
| --- | --- | --- |
| `__CODIGO__` | código oficial do app | `APLICOM_EXEMPLO` |
| `__SLUG__` | segmento minúsculo de rota, banco e pacote | `exemplo` |
| `__NOME__` | nome oficial exibido | `APLICOM Exemplo` |
| `__CATEGORIA__` | categoria universal | `gestao_empresarial` |
| `__PARTICULARIDADE__` | nome curto da regra de domínio isolada | `Ordens de serviço` |
| `__VAR_FE__` | variável pública Vite do backend do app | `VITE_EXEMPLO_API_URL` |
| `__PORTA__` | porta padrão própria (fora de 3000 e 3011 e das demais apps) | `3014` |
| `__VAR_PORTA__` | variável de porta | `EXEMPLO_PORT` |
| `__VAR_BANCO__` | variável da URL do banco | `EXEMPLO_DATABASE_URL` |
| `__BANCO__` | banco próprio | `aplicom_exemplo` |
| `__ROLE__` | role própria do app | `exemplo_app` |
| `__PREFIXO__` | prefixo HTTP exclusivo | `/api/v1/exemplo` |

## Checklist antes de publicar

1. Copiar `manifesto-aplicacao.ts` substituindo os tokens e registrar em
   `aplicom/src/motor/manifestos/aplicacoes/` + `indice.ts` (`ORDEM_PERFIS`).
2. Declarar capacidades em MF (`aplicom/src/motor/manifestos/ferramentas/`) e
   eventos em ME (`aplicom/src/motor/manifestos/eventos/`).
3. Ajustar `drizzle/0001_init.sql` com as tabelas de domínio, mantendo
   `ALTER ROLE __ROLE__ NOBYPASSRLS`, `ENABLE/FORCE ROW LEVEL SECURITY`,
   política por `current_setting('app.current_tenant', true)::uuid` e `GRANT`.
4. Rodar `npm run build --prefix aplicom`, `npm test --prefix aplicom` e
   `npm run validar:extensao --prefix aplicom` com o repositório novo ao lado
   dos demais.
5. Testar o backend com PostgreSQL temporário (E2E nunca no 5432 do sistema).

## Limitações conhecidas (P1)

O kit é um molde de referência: não gera código, não cria migrações
automaticamente e não substitui os testes de integração reais contra o Core e o
PostgreSQL do app. A publicação real de capacidades depende de homologação
futura (P2: MCP exposto, guardrails de IA, FinOps granular).
