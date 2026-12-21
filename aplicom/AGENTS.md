# AGENTS — @aplicom/base (aplicom)

## 1. Papel do pacote
Base TypeScript do ecossistema: contratos, regras universais e motor compartilhado.
Pacote de biblioteca (`@aplicom/base`), não é aplicação filha nem servidor.

## 2. Fronteira
- Entra: contratos (erros/claims/execução/email.send), motor (identidade, política, execução, auditoria, capacidades, apps, perfis, regras) e cópia canônica `openapi/applicom-core.v2.yaml`.
- Não entra: regra de domínio de app, credencial, CSS, integração com fornecedor, banco ou HTTP.

## 3. Comandos
Diretório: `D:\Aplicom\Aplicom ERL\aplicom`
- `npm run build` — compila TS (`tsc -p tsconfig.json`).
- `npm run typecheck` — checagem de tipos sem emitir.
- `npm test` — `vitest run`.

## 4. Armadilhas conhecidas
- `email.inbox_sync`: catálogo base (`src/motor/capacidades.ts`) marca como `implementada` no catálogo (VERIFICADO). Decisão registrada nesta sessão: usar catálogo base como fonte de verdade. A execução real no ambiente depende de publicação/configuração no Core/admin (estado de DB/runtime = DESCONHECIDO). Alinhar docs externas ao catálogo base quando autorizado; não afirmar publicação em produção sem evidência.
- `payment.webhook_ingest` não consta em `CAPACIDADES_UNIVERSAIS` (VERIFICADO); `capacidadeExecutavel()` retorna `false` por ausência.
- Consumidores importam de `dist/`; rodar `npm run build` após mudar contratos/motor.

## 5. Estado atual
- VERIFICADO (2026-12-15, nesta sessão): `npm test` => 2 arquivos, 26 testes, 26 passaram.
- VERIFICADO: `npm run typecheck` e `npm run build` passaram na validação consolidada anterior desta sessão.
- DECLARADO: `openapi/applicom-core.v2.yaml` é cópia canônica do contrato do Core.

Revisado em: 2026-12-15