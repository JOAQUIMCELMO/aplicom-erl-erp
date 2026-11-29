# APLICOM ENTREGAS — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM ENTREGAS |
| Família / categoria | Logística de última milha |
| Finalidade | Planejar, atribuir, acompanhar e comprovar entregas locais |
| Código de aplicativo | `APLICOM_ENTREGAS` |
| Repositório | `entregas/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend da APLICOM ENTREGAS (D6):** zonas por CEP, opções locais de
entrega, veículos e entregadores, atribuição sem sobreposição, rotas com paradas
ordenadas, checkpoints append-only, comprovante com metadado local, cancelamento
que libera atribuição e relatórios por período/status/zona.

**Fica no APLICOM Core:** identidade, `tenant_id`, autorização de capacidade,
envio de e-mail, segredos, idempotência de integração, auditoria, medição e quota.

**Fica no APLICOM Vision:** exclusivamente design e layout das telas de
planejamento, acompanhamento e comprovante.

**Proibido:** chamar transportadora ou serviço de rastreio diretamente; guardar
chave de API, token de rastreio ou URL de webhook; duplicar regra de identidade;
marcar entrega como paga; importar código de outro aplicativo.

## 3. Requisitos funcionais

- **RF-ENT-001 — Cobertura local.** Manter zonas (prefixo de CEP) e opções de
  entrega com valor em centavos, ambas por tenant e com código único.
- **RF-ENT-002 — Pedido idempotente.** Criar entrega com
  `UNIQUE(tenant_id, idempotency_key)` e referência opaca a pedido de outro
  aplicativo. Repetir a chave devolve a entrega original sem efeito externo.
- **RF-ENT-003 — Frota.** Cadastrar veículos (placa legada convertida para
  Mercosul localmente, sem serviço externo) e entregadores.
- **RF-ENT-004 — Atribuição sem sobreposição.** Reservar veículo e entregador em
  janela de tempo com `SELECT ... FOR UPDATE`, recusando sobreposição com
  `409 ROUTE_CONFLICT`. A posição da parada é única por rota.
- **RF-ENT-005 — Saída e conclusão.** Registrar saída e conclusão somente após
  transição de estado válida, com avisos via `email.send` do Core e chaves
  `entregas-saida-<id>` e `entregas-conclusao-<id>`, gravando
  `execution_id`/`trace_id` no banco local.
- **RF-ENT-006 — Checkpoints e comprovante.** Checkpoints append-only e
  comprovante com metadado textual local; nenhum upload ou binário é aceito.
- **RF-ENT-007 — Cancelamento.** Cancelar entrega ou rota libera a atribuição e
  registra checkpoint; nenhum aviso externo é disparado no cancelamento.
- **RF-ENT-008 — Relatórios.** Agregar entregas do tenant por período, status,
  zona ou dia a partir de registros locais.
- **RF-ENT-009 — Homologação (fail-closed).** `shipping.quote` e
  `tracking.query` devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar
  corpo, sem chamada ao Core, sem `executions` e sem mudança de estado.

## 4. Critérios de aceitação

- **CA-ENT-001** — Entrega, zona, veículo e rota de um tenant nunca aparecem
  para outro; role `entregas_app` roda sem `BYPASSRLS`.
- **CA-ENT-002** — Repetir a chave de idempotência devolve o mesmo registro, sem
  segundo checkpoint de criação e sem segundo e-mail.
- **CA-ENT-003** — Sobreposição de veículo ou entregador é recusada; rota
  cancelada libera ambos para nova janela.
- **CA-ENT-004** — Somente `email.send` gera `executions`; nenhuma cotação ou
  rastreio externo é tentado e nenhuma entrega é marcada como paga.
- **CA-ENT-005** — O frontend não contém chave de API, URL de transportadora,
  token de rastreio ou segredo de conector.
- **CA-ENT-006** — Todo aviso de saída/conclusão aparece com `trace_id`
  rastreável no detalhe da entrega.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.send` | Aviso de saída e de conclusão | Demo determinística do Core (echo), não é envio real |
| `shipping.quote` | Cotação com transportadora | A homologar com documentação oficial |
| `tracking.query` | Rastreio externo | A homologar com documentação oficial |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).
> As rotas correspondentes são negadas antes de qualquer leitura de corpo, sem
> chamar o Core, sem gravar `executions` e sem alterar estado.

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend/`. Banco próprio
`aplicom_entregas` com RLS por tenant; interface em APLICOM Vision; aviso
permanente de homologação nas telas. Ver `backend/README.md`,
`frontend/README.md` e o `GUIA_EXECUCAO.md` para comandos e portas.
