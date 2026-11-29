# APLICOM OFICINA — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM OFICINA |
| Família / categoria | Gestão especializada |
| Finalidade | Gestão de oficinas |
| Código de aplicativo | `APLICOM_OFICINA` |
| Repositório | `oficina/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do APLICOM OFICINA (D6):** ordens de serviço, veículos, peças, mão de
obra, agendamento, inspeções e orçamentos.

**Fica no APLICOM Core:** identidade, permissão de capacidade, notificações,
segredos, auditoria e integração com consultas externas homologadas.

**Fica no APLICOM Vision:** exclusivamente layout das telas de ordem de serviço
e agenda.

**Proibido:** consultar placa, frota ou fornecedor em serviço externo diretamente
do app; nenhuma credencial no navegador. A normalização, validação e conversão
locais da placa são regras do domínio da oficina, não consulta a fornecedor.

## 3. Requisitos funcionais

- **RF-OFI-001 — Veículos.** Cadastrar veículo por placa, marca, modelo e proprietário, com histórico de entradas. A placa é canônica: Mercosul `LLLNLNN` ou cinza `LLLNNNN`; a conversão legada→Mercosul aplica 0→A…9→J apenas ao 2º número (`ABC1234` → `ABC1C34`). A origem fica registrada com regra e data; letras A–J na 5ª posição indicam conversão, K–Z são nativas. Placas têm vigência, são únicas por tenant e nunca são reaproveitadas; busca aceita forma antiga, nova e histórica. Nenhuma marca/modelo é inferido da placa.
- **RF-OFI-002 — Ordem de serviço.** Abrir OS com diagnóstico, peças e mão de obra, controlando status de execução.
- **RF-OFI-003 — Orçamento.** Gerar orçamento a partir da OS com aprovação do cliente registrada.
- **RF-OFI-004 — Agendamento.** Reservar data e box por equipe, evitando sobreposição de horários.
- **RF-OFI-005 — Estoque de peças.** Baixar peça no momento da execução e bloquear OS se não houver saldo.
- **RF-OFI-006 — Inspeção.** Registrar checklist de entrada e saída com fotos armazenadas fora do navegador.
- **RF-OFI-007 — Notificação.** Avisar cliente por e-mail quando a OS estiver pronta, usando `email.send` do Core.
- **RF-OFI-008 — Faturamento.** A rota de documento fiscal existe apenas para negar com segurança: `fiscal.document_process` está a homologar (D17), devolve `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamar o Core, sem gravar `executions` e sem mudar status. O vínculo contábil com IAVENDAI é somente metadado/capacidade via Core.

## 4. Critérios de aceitação

- **CA-OFI-001** — Veículo e OS de um tenant não são visíveis para outro tenant.
- **CA-OFI-002** — OS sem peça em estoque não pode ser iniciada; o saldo não fica negativo.
- **CA-OFI-003** — Ao concluir, o aviso ao cliente é enviado pelo Core e aparece com `trace_id` na OS.
- **CA-OFI-004** — Dois agendamentos não ocupam o mesmo box e horário simultaneamente.
- **CA-OFI-005** — Nenhuma consulta a serviço externo de placa sai diretamente do frontend ou do backend da OFICINA.
- **CA-OFI-006** — Falha de fornecedor retorna mensagem segura, sem detalhe técnico na tela.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.send` | Aviso de OS pronta | Demo determinística do Core (echo), não é envio real |
| `vehicle.data_query` | Consulta de dados de placa | A homologar com documentação oficial |
| `fiscal.document_process` | Faturamento da OS | A homologar com documentação oficial |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).
> `vehicle.data_query` e `fiscal.document_process` são bloqueados antes de
> qualquer leitura de corpo, sem chamar o Core, sem gravar `executions` e sem
> alterar estado. Somente `email.send` (demo determinística) é executado.

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend/`. Banco próprio
`aplicom_oficina` com RLS por tenant; interface em APLICOM Vision; aviso
permanente de homologação nas telas. Ver `backend/README.md`,
`frontend/README.md` e o `GUIA_EXECUCAO.md` para comandos e portas.
