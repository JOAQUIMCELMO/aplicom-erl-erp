# Revisão da Fase 2 — aplicativos e APLICOM Vision

- **Data:** 26/11/2026
- **Escopo:** 12 repositórios de aplicativos, `aplicom-vision/`, `aplicom-back/`, `README.md` raiz e README do Core; fatias verticais de RCAFácil, CLASSIXMAIL, CLASSIXPAY, CONVENS, CLASSIXQUESTY, CLASSIXPRESTO, OFICINA, IAVENDAI, WEBNETSHOP e APLICOM ENTREGAS
- **Critério:** D6 (função específica no backend do aplicativo), D17 (nada fictício como real),
  D19 (catálogo global no Core), nome oficial exato e fronteira "design e layout, nada mais"

> Documento histórico de 26/11/2026. O estado vigente é o do
> `PROTOCOLO_OPERACIONAL.md` e do `README.md` na raiz: a AIDIA-1 e a ERLy-1 foram
> implementadas e validadas em 27/11/2026, com a cadeia v9 em 94 etapas e 0 falhas.

## Resultado

Nenhuma dívida aberta. Foram encontradas e corrigidas 4 divergências documentais/de empacotamento.

| ID | Local | Achado | Correção |
|---|---|---|---|
| C46 | `README.md`, `aplicom-core/README.md` | Instruções desatualizadas: `.env` carregado automaticamente, `db:migrate` sem bootstrap, SHA-256 no seed, npm quebrado como estado permanente | Bootstrap no comando, Argon2id como padrão, variáveis exportadas no shell, validação real registrada |
| C47 | `SPEC.md` dos 11 aplicativos | `email.send` descrito como "Disponível em homologação (demo)" podia ser lido como integração real | Texto passa a "Demo determinística do Core (echo), não é envio real"; capacidades "a homologar" continuam explícitas |
| C48 | `aplicom-vision/` | `main` apontava para `src/index.js` inexistente; não havia build; import relativo sem `.js` | Pacote com `tsconfig.json`, `npm run build`, `dist/`, `exports` e import NodeNext |
| C49 | 4 `SPEC.md` e `aplicom-vision/layout/README.md` | Pontuação, nome de aplicativo e grafia | Correções textuais |

## Conformidade conferida

- Nomes e códigos oficiais exatos, incluindo `WEBNETSHOP` e `APLICOM ERLy`.
- Todo aplicativo declara: regra de domínio no `backend/`, capacidade universal no Core,
  somente layout no APLICOM Vision.
- Nenhum aplicativo acessa fornecedor diretamente e nenhum guarda credencial no frontend.
- Nenhuma integração "a homologar" é apresentada como real; todas exigem documentação
  oficial e autorização ERL (D17).
- O APLICOM Vision segue sem registro, permissão, tenant, conector, segredo ou orquestração.
- Os repositórios seguem separados e os contratos compartilhados ficam em `@aplicom/base`.

## Estado dos artefatos

Na classificação vigente, os 12 aplicativos seguem como catálogo canônico:
os 11 implementados têm `README.md`, `SPEC.md` e diretórios `backend/` e
`frontend/` preparados, e APLICOM CLINIC é o 12º app, registrado na pasta
`Clinic/` com código, banco e documentação de fatia (agenda e pacientes). A AIDIA sai da
contagem e passa a constar como quinto serviço universal; o texto histórico
deste relatório conserva a contagem da época da revisão. Oito fatias verticais estão implementadas:
`rcafacil/` (representantes comerciais), `classixmail/` (caixas, domínios, templates
e campanhas), `classixpay/` (cobranças, assinaturas, reembolsos e conciliação),
`convens/` (contatos, conversas, catálogo e pedidos com LGPD), `classixquesty/`
(formulários, respostas, anonimato e relatórios), `classixpresto/` (despesas,
alçadas, adiantamentos e lotes contábeis), `oficina/` (veículos com placa
canônica, ordens de serviço, orçamento, agenda e estoque) e `iavendai/`
(contabilidade, inventário, fechamento e relatórios). Todas têm domínio isolado, banco próprio
com RLS e interface usando somente o APLICOM Vision — ver os READMEs de cada
aplicativo. CLASSIXPAY, CONVENS, CLASSIXQUESTY, CLASSIXPRESTO, OFICINA e IAVENDAI
são deliberadamente fail-closed: `payment.charge`, `payment.refund`,
`payment.webhook_ingest`, `whatsapp.send`, `survey.create`, `notification.push`,
`fiscal.document_process` e `vehicle.data_query` continuam a homologar e não são
chamados; apenas `email.send` é executado. As dependências entre apps são
metadado/capacidade via Core, sem importação de código. Os demais seguem sem
regra de domínio implementada, como declara cada `SPEC.md`.

O rename para APLICOM RCAFácil foi aplicado em catálogo, código, pacotes, pasta, rotas,
variáveis e documentação. `APLICOM_RCA`, `rca/`, banco `aplicom_rca`, role `rca_app`,
tabela `rca_schema_migrations` e credencial legada são aliases preservados apenas para
migração. O Core e o backend do RCAFácil canonicalizam `APLICOM_RCA` em tokens e
requisições antigas; o catálogo expõe `codigoCanonicoAplicativo`.

O APLICOM Vision deixou de ser apenas fundação: publica padrão pré-definido
`APLICOM_V1`, 17 regras por detalhe, validador `aplicom-vision-validar` e artefatos
de design/layout consumidos pelos dez frontends implementados. O verificador
resolve CSS importado e classes interpoladas, sem aprovar regra por ausência de
evidência. Nenhuma regra de negócio entrou no pacote.

## Validação

- `aplicom-vision`: `npm install`, `npm run build`, `npm test` (9/9) e
  `npm run validar` aprovados.
- `aplicom-core`: `npm run build` aprovado; 84/84 testes, inclusive 36 E2E com PostgreSQL.
- `aplicom`: `npm run build` aprovado; `npm test` 20/20 no motor universal.
- `aplicom-back`: `npm test` 6/6 e `npm run validar` aprovado; migrações de Core,
  RCAFácil, CLASSIXMAIL, CLASSIXPAY, CONVENS, CLASSIXQUESTY, CLASSIXPRESTO, OFICINA,
  IAVENDAI, WEBNETSHOP e APLICOM ENTREGAS sem violações.
- `rcafacil/backend`: `npm run build` aprovado; 10/10 testes E2E com Core real.
- `rcafacil/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (30/30, incluindo 1 E2E com
  Core e RCAFácil reais).
- `classixmail/backend`: `npm run build` aprovado; 9/9 testes E2E com Core real —
  validação de domínio e template, opt-out, idempotência, isolamento por tenant e
  registro de `execution_id`/`trace_id`.
- `classixmail/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (35/35, incluindo 1 E2E com
  Core e CLASSIXMAIL reais).
- `classixpay/backend`: `npm run build` aprovado; 13/13 testes E2E com Core real —
  bloqueio fail-closed de `payment.charge`/`payment.refund` sem `executions`,
  idempotência, reembolso limitado, aviso por `email.send`, isolamento por tenant,
  conciliação, disputas e ausência de webhook.
- `classixpay/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (43/43, incluindo 1 E2E com
  Core e CLASSIXPAY reais).
- `convens/backend`: `npm run build` aprovado; 10/10 testes E2E com Core real —
  consentimento e anonimização LGPD, vínculo de oportunidade por metadado, eventos e
  tags de conversa, bloqueio fail-closed de `whatsapp.send` e `payment.charge` sem
  `executions`, aviso por `email.send`, catálogo, pedido com total calculado,
  isolamento por tenant e ausência de webhook.
- `convens/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (43/43, incluindo 1 E2E com
  Core e CONVENS reais).
- `classixquesty/backend`: `npm run build` e `npm test` (10/10 E2E), com migração
  reexecutável, RLS por tenant, convite real por `email.send` e bloqueio de
  `survey.create`/`notification.push` sem chamada ao Core nem gravação em
  `executions`.
- `classixquesty/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (43/43, incluindo 1 E2E com
  Core e CLASSIXQUESTY reais).
- `classixpresto/backend`: `npm run build` e `npm test` (10/10 E2E), com migração
  reexecutável, RLS por tenant, alçadas, adiantamento, fechamento com exceção, lote
  contábil, aviso real por `email.send` e bloqueio de `fiscal.document_process` e
  `payment.refund` sem chamada ao Core nem gravação em `executions`.
- `classixpresto/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (44/44, incluindo 1 E2E com
  Core e CLASSIXPRESTO reais).
- `oficina/backend`: `npm run build` e `npm test` (12/12 E2E), com migração
  reexecutável, RLS por tenant, placa canônica LLLNLNN e conversão 0→A…9→J com
  histórico, OS com orçamento aprovado, baixa atômica de estoque, agenda sem
  sobreposição, aviso real por `email.send` e bloqueio de `vehicle.data_query`/`fiscal.document_process`
  antes de validar corpo, sem chamada ao Core nem gravação em `executions`.
- `oficina/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (39/39, incluindo 1 E2E com
  Core e OFICINA reais).
- `iavendai/backend`: `npm run build` e `npm test` (12/12 E2E), com migração
  reexecutável, RLS por tenant, reclassificação histórica, lançamentos
  balanceados append-only com estorno compensatório, inventário sem saldo
  negativo sob `FOR UPDATE`, conciliação com revisão humana, fechamento com aviso
  real por `email.send` e bloqueio de `fiscal.document_process`/`payment.charge`
  antes de validar corpo, sem chamada ao Core nem gravação em `executions`.
- `iavendai/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (47/47, incluindo 1 E2E com
  Core e IAVENDAI reais).
- `webnetshop/backend`: `npm run build` e `npm test` (12/12 E2E), com migração
  reexecutável, RLS por tenant, publicação controlada, preço vigente, checkout
  atômico/idempotente com estoque sob `FOR UPDATE`, pedido `pending_payment`,
  cancelamento/devolução com estoque compensatório, frete local e confirmação real
  por `email.send`. `payment.charge`, `payment.refund` e `shipping.quote` devolvem
  `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamada ao Core nem
  gravação em `executions`.
- `webnetshop/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (47/47, incluindo 1 E2E com
  Core e WEBNETSHOP reais).
- `entregas/backend`: `npm run build` e `npm test` (12/12 E2E), com migração
  reexecutável, RLS por tenant, cobertura por CEP, frota, rotas sem sobreposição
  sob `FOR UPDATE`, entrega idempotente, checkpoints, comprovante, cancelamento,
  relatórios e avisos reais por `email.send`. `shipping.quote` e `tracking.query`
  devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamada ao
  Core nem gravação em `executions`.
- `entregas/frontend`: `npm run typecheck`, `npm run build`, `npm run validar`
  (0 violações e 0 não verificáveis) e `npm test` (47/47, incluindo 1 E2E com
  Core e APLICOM ENTREGAS reais).
- Cadeia completa em 27/11/2026: 80 etapas, 0 falhas. Duas cópias do OpenAPI com
  hash SHA-256 idêntico `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`.
- Varredura final em 27/11/2026: 82 correções (C00–C81) e 0 dívidas abertas —
  quatro módulos órfãos removidos, migrações do Core idempotentes, descrições de
  capacidades corrigidas e dependências de execução/teste sem vulnerabilidades
  (`npm audit --audit-level=low`: 0 nos 24 pacotes). Cadeia revalidada após as
  correções com 80 etapas e 0 falhas. AIDIA e ERLy foram concluídas e validadas em
  seguida (87 e 94 etapas, respectivamente, 0 falhas em ambas).
