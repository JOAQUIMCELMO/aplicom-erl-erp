# Catálogo oficial dos aplicativos

Fonte: `PROTOCOLO_OPERACIONAL.md` §4 (estado de 29/11/2026). Confirme no diretório do app
antes de usar; o catálogo pode evoluir sem esta skill ser atualizada.

## 6 Base

Hierarquia canônica: 6 Base (aplicom, aplicom-core, aplicom-back, aplicom-vision, aplicom-fiscaly, aplicom-aidia) e 12 aplicações filhas. Todas são aplicações filhas; não existe categoria orquestrador. A AIDIA é a 6ª Base, de governança de IA; o Core continua executor, guardião de segredos e fonte de custo.

| Nível | Diretório | Pacote | Papel |
|---|---|---|---|
| Base | `aplicom/` | `@aplicom/base` | Instruções, padrões, motor, perfis, catálogo de capacidades |
| Base | `aplicom-core/` | `@aplicom/core` | Funções, autenticação, catálogo global, outbox, execuções, segredos e custo |
| Base | `aplicom-back/` | `@aplicom/back` | Padrão de dados, migrações, repositórios, RLS |
| Base | `aplicom-vision/` | `@aplicom/vision` | Design, layout, tokens, validação visual |
| Base | `aplicom-fiscaly/` | `@aplicom/fiscaly` | Catálogos fiscais versionados, domínios e validação |
| Base | `aplicom-aidia/` | `@aplicom/aidia-backend`, `@aplicom/aidia-frontend` | Governança de IA: planos, cotas, avaliação e controle de consumo; sem segredo de provedor e sem execução |

## Aplicações filhas

| # | Nome oficial | Código | Diretório | Banco | Role | Contrato |
|---|---|---|---|---|---|---|
| 1 | APLICOM RCAFácil | `APLICOM_RCAFACIL` | `rcafacil/` | `aplicom_rca` | `rca_app` | conferir `SPEC.md` |
| 2 | APLICOM CLASSIXMAIL | `APLICOM_CLASSIXMAIL` | `classixmail/` | `aplicom_classixmail` | `classixmail_app` | conferir `SPEC.md` |
| 3 | APLICOM CLASSIXPAY | `APLICOM_CLASSIXPAY` | `classixpay/` | `aplicom_classixpay` | `classixpay_app` | conferir `SPEC.md` |
| 4 | APLICOM CONVENS | `APLICOM_CONVENS` | `convens/` | `aplicom_convens` | `convens_app` | conferir `SPEC.md` |
| 5 | APLICOM CLASSIXQUESTY | `APLICOM_CLASSIXQUESTY` | `classixquesty/` | `aplicom_classixquesty` | `classixquesty_app` | conferir `SPEC.md` |
| 6 | APLICOM CLASSIXPRESTO | `APLICOM_CLASSIXPRESTO` | `classixpresto/` | `aplicom_classixpresto` | `classixpresto_app` | conferir `SPEC.md` |
| 7 | APLICOM OFICINA | `APLICOM_OFICINA` | `oficina/` | `aplicom_oficina` | `oficina_app` | conferir `SPEC.md` |
| 8 | APLICOM IAVENDAI | `APLICOM_IAVENDAI` | `iavendai/` | `aplicom_iavendai` | `iavendai_app` | conferir `SPEC.md` |
| 9 | WEBNETSHOP | `WEBNETSHOP` | `webnetshop/` | `aplicom_webnetshop` | `webnetshop_app` | conferir `SPEC.md` |
| 10 | APLICOM ENTREGAS | `APLICOM_ENTREGAS` | `entregas/` | `aplicom_entregas` | `entregas_app` | `/api/v1/entregas` |
| 11 | APLICOM ERLy | `APLICOM_ERLY` | `erly/` | `aplicom_erly` | `erly_app` | `/api/v1/erly` |
| 12 | APLICOM CLINIC | `APLICOM_CLINIC` | `Clinic/` | `aplicom_clinic` | `clinic_app` | `/api/v1/clinic` |

A AIDIA é a 6ª Base, de governança de IA; identificadores de contrato
(`APLICOM_AIDIA`, `/api/v1/aidia/*`, `aplicom_aidia`, `aidia_app`) permanecem.

Os 11 apps implementados usam `npm run validar` no frontend (17 regras `APLICOM_V1`); APLICOM CLINIC tem validação backend (agenda e pacientes) e frontend simplificado (renderização de lista e formulário de agendamento).

## Aliases e exceções

- **RCA** → APLICOM RCAFácil. Aliases aceitos: `APLICOM_RCA`, `rca/`, `aplicom_rca`, role `rca_app`, `rca_schema_migrations`, credencial `rca.empresa-a`.
- **WEBNETSHOP** não usa prefixo `APLICOM` no nome oficial. Credencial `webnetshop.empresa-a`.
- **ENTREGAS** usa `entregas_schema_migrations` e credencial `entregas.empresa-a`.
- **AIDIA** usa credencial de máquina `aidia.empresa-a`, tabela `aidia_schema_migrations` e role sem `BYPASSRLS`.
- **ERLy** mantém `ERLy` como nome oficial; o código interno é `APLICOM_ERLY`.
- RCAFácil não tem backend separado: backend e frontend são o mesmo aplicativo.

## Regra de leitura

Se o diretório não existir, ou se o banco/role observado divergir da tabela, **pare e reporte**
como `DESCONHECIDO` — não deduza pelo nome do pacote e não crie estrutura nova para "fechar"
a diferença. APLICOM CLINIC é exceção registrada: o diretório `Clinic/` existe e contém
backend, frontend, migrações e `.env.example`; banco `aplicom_clinic`, role `clinic_app`
sem `BYPASSRLS`, RLS `ENABLE`/`FORCE` por tenant, contrato `/api/v1/clinic` e padrão
`email.send` demo executável via Core. Validação `npm run validar` cobre regras de domínio
de agenda e pacientes.
