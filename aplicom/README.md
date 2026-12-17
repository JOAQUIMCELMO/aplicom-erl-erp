# APLICOM — base e motor universal

Pacote `@aplicom/base`. É a base única do ecossistema: contém os contratos e as
regras universais que valem para todos os aplicativos. Não contém regra de
domínio de nenhum app, credencial, CSS ou integração com fornecedor.

```text
aplicativo específico → @aplicom/base → APLICOM Core → capability/conector
```

A base não importa apps; aplicativos específicos são classificados aqui apenas
como metadado (código, nome oficial e dependências funcionais).

## Conteúdo

| Área | Arquivo | Finalidade |
|---|---|---|
| Contratos | `src/contratos/` | Códigos de erro, claims, envelope de execução, schema de `email.send` |
| Motor | `src/motor/identidade.ts` | Tenant do token, escopo MFA, sujeitos |
| Motor | `src/motor/politica.ts` | Decisão final das duas camadas: AND, divergência nega e registra |
| Motor | `src/motor/execucao.ts` | Idempotência SHA-256, Ajv, timeout, versão publicada, outbox |
| Motor | `src/motor/auditoria.ts` | Redação de segredos e retenção de cinco anos |
| Motor | `src/motor/capacidades.ts` | Catálogo universal; `email.send` e `email.inbox_sync` executáveis no catálogo; demais `a_homologar` |
| Motor | `src/motor/aplicativos.ts` | 12 apps oficiais (11 implementados e APLICOM CLINIC registrado) e dependências app → serviço como metadado |
| Motor | `src/motor/perfis.ts` | Fatias da base consumidas por cada app e particularidades isoladas |
| Motor | `src/motor/regras.ts` | Registro normativo `UM-001` a `UM-024` |
| API | `openapi/applicom-core.v2.yaml` | Cópia canônica do contrato HTTP do Core |

## Orquestradores

Core, Vision, Fiscaly, Back e AIDIA **não são aplicativos**. São organizações de
instruções, funções, design, layout, norma, dados e governança de IA do
ecossistema:

| Orquestrador | Organiza |
|---|---|
| APLICOM (esta base) | instruções e padrões universais |
| APLICOM Core | funções |
| APLICOM Vision | design e layout |
| APLICOM Fiscaly | norma fiscal (catálogos e validação) |
| APLICOM Back | dados |
| APLICOM AIDIA | governança de IA (orquestração, política e custo) |

O registro público fica em `src/motor/orquestradores.ts`. Aplicativos consomem
os orquestradores; nenhum orquestrador é um aplicativo e nenhum aplicativo é
confundido com um orquestrador.

Cada aplicativo recebe da base geral somente o que lhe pertence. O que é
particular — como as representadas, prepostos e tabelas de comissão do RCAFácil —
fica isolado no backend do próprio aplicativo, com banco próprio e RLS. O Core
é o primeiro backend; o backend do app é o segundo.

`@aplicom/contracts` foi absorvido: não existe mais como pacote separado.

## Uso

```ts
import {
  comporDecisao,
  avaliarTenant,
  executeRequestSchema,
} from '@aplicom/base';
```

## Executar

```powershell
npm install
npm run build
npm test
npm run typecheck
```

## Fronteira

- **Fica na base:** regra universal, contrato compartilhado, classificação dos apps.
- **Fica no Core:** HTTP, PostgreSQL, autenticação, PDP com banco, conectores, segredos.
- **Fica no app:** regra de domínio, RLS do próprio banco e telas.
- **Fica na camada visual:** apenas design e layout.
