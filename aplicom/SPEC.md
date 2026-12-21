# APLICOM Base — especificação técnica

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome | APLICOM — base e motor universal |
| Pacote | `@aplicom/base` |
| Repositório | `aplicom/` |
| Camada | Fundação; consumida por Core e aplicativos |

## 2. Responsabilidade

A base é a única fonte das regras universais e dos contratos compartilhados.
Toda regra que se aplica a mais de um aplicativo é candidata a entrar aqui; toda
regra de um único domínio fica no backend do aplicativo.

## 3. Fronteira proibida

A base não contém:

- `DATABASE_URL`, segredo, PEM, chave de fornecedor ou credencial;
- Fastify, Drizzle, PostgreSQL ou qualquer adaptador de transporte;
- CSS, token visual ou validador de padrão;
- import de `rcafacil/`, `iavendai/`, `erly/` ou de qualquer aplicativo;
- integração externa não homologada.

## 4. 6 Base

Os 6 componentes da Base não são aplicações filhas: organizam as capacidades
estruturais do ecossistema. Registro canônico em `src/motor/base.ts`.
A APLICOM AIDIA é a 6ª Base, de governança de IA, sem guardar segredo nem executar capacidade.

| Base | Tipo | Papel |
|---|---|---|
| APLICOM | `instrucoes_e_padroes` | base e motor universal |
| APLICOM Core | `funcoes` | runtime de identidade, política e execução |
| APLICOM Vision | `design_e_layout` | tokens, componentes e validação visual |
| APLICOM Fiscaly | `norma_fiscal` | catálogos fiscais versionados, domínios e validação |
| APLICOM Back | `dados` | esquemas, migrações, repositórios e RLS |
| APLICOM AIDIA | `governanca_ia` | planos, cotas, avaliação e controle de consumo, sem segredo nem execução |

A classificação de aplicação é distinta: `APLICOM_RCAFACIL`, `APLICOM_IAVENDAI` etc.
são aplicações filhas e nunca componentes da Base.

## 5. Contratos universais absorvidos

O antigo `@aplicom/contracts` passou a viver em `src/contratos/`, sem mudança
de API pública. O pacote antigo foi removido; Core e RCAFácil consomem `@aplicom/base`.

## 6. Motor

| Módulo | Regras atendidas |
|---|---|
| `identidade.ts` | UM-001, UM-002, UM-009, UM-019 |
| `politica.ts` | UM-007 |
| `execucao.ts` | UM-004, UM-008, UM-018, UM-019, UM-021 |
| `auditoria.ts` | UM-024 |
| `capacidades.ts` | D17 — capacidade a homologar nunca é disponível |
| `aplicativos.ts` | UM-010 — apps como repositórios irmãos, sem import cruzado |
| `perfis.ts` | UM-006 — fatias universais consumidas pelo app; particularidade isolada no backend do app |
| `regras.ts` | Registro normativo das decisões universais |
| `base.ts` | Catálogo dos 6 componentes da Base e distinção em relação às aplicações filhas |

## 7. Critério de aceite

- `npm run build`, `npm run typecheck` e `npm test` aprovados.
- Core e RCAFácil continuam compilando e passando na suíte completa após a migração.
- As duas cópias do OpenAPI mantêm o mesmo hash SHA-256.
