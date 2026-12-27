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
| `manifestos/` | MA, MF e ME declarativos; catálogos do motor derivados sem duplicação manual |
| `extensoes/` | Validador único de extensão: manifestos, derivados e drift contra o repositório |

## 7. Critério de aceite

- `npm run build`, `npm run typecheck` e `npm test` aprovados.
- Core e RCAFácil continuam compilando e passando na suíte completa após a migração.
- As duas cópias do OpenAPI mantêm o mesmo hash SHA-256.
- `npm run validar:extensao` aprovado sem violações (manifestos, derivados e drift).
- `npm run verificar:kernel-http` confirma as 14 cópias de `src/server/http.ts` com o mesmo SHA-256 e 655 linhas.
- Os catálogos públicos permanecem equivalentes ao snapshot `tests/fixtures/catalogo-baseline.json` (12 apps, 6 Base, 15 capacidades universais, 13 dependências, aliases).

## 8. Termos de Uso e Conformidade

- Termos de uso claros com regras de uso da plataforma, responsabilidades do app e do usuário, limitações de serviço e foro competente, conforme CDC (Código de Defesa do Consumidor).
- Divulgação transparente de preços e cobranças antes da compra.
- Política de reembolso explícita, respeitando o direito de arrependimento de 7 dias para compras online.
- Identificação visível do fornecedor: razão social ou nome, CNPJ/CPF, endereço físico e canal oficial de contato.
- Uso exclusivo de depoimentos e avaliações autênticas de clientes; nunca gerar depoimentos fictícios ou inventados por IA.

## 9. Segurança e Conformidade de Base

- Dados sensíveis devem ser criptografados usando o provedor `secret-provider.ts` do núcleo (AES-256-GCM), nunca armazenados em texto puro, MD5 ou SHA1.
- Fornecedor/órgão responsável deve ser identificado com razão social, CNPJ/CPF, endereço físico e canal oficial de contato — esses dados devem constar da documentação do projeto e não de arquivos de versão.
- Revisão humana rigorosa deve ser realizada em todo código gerado por IA antes de produção, com checklist de conformidade aos 40 requisitos obrigatórios.
- Contas administrativas devem observar o princípio do menor privilégio; 2FA é recomendado para administradores e operações críticas.
