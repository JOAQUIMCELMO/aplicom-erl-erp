# APLICOM ENTREGAS

- **Nome oficial:** APLICOM ENTREGAS
- **Família:** Logística
- **Finalidade:** Gestão de entregas
- **Código de aplicativo:** `APLICOM_ENTREGAS`
- **Repositório:** `entregas/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este aplicativo é externo ao APLICOM Core. Roteirização, rastreamento e prova de entrega ficam em `backend/`; a interface consome `@aplicom/vision`; capacidades universais passam pelo Core via `@aplicom/base`.

Nenhuma transportadora é acessada diretamente e nenhuma credencial existe no frontend.

Implementação: `@aplicom/entregas-backend` em [`backend/`](./backend/README.md) e
`@aplicom/entregas-frontend` em [`frontend/`](./frontend/README.md). Banco próprio
`aplicom_entregas`, role `entregas_app` sem `BYPASSRLS` e RLS por tenant.

Validação final: backend **12/12 E2E** com Core real e frontend **47/47** (46
unitários e 1 E2E real), `typecheck`/`build` aprovados e APLICOM Vision com
0 violações e 0 não verificáveis. A cadeia completa fechou em **80 etapas,
0 falhas**, com as duas cópias do OpenAPI idênticas.`
