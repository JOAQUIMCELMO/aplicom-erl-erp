import { dependenciasDe } from '@aplicom/base';
import { and, asc, desc, eq, gt, lt } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail, type EnvioEmailResultado } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  appointments, bays, budgetApprovals, budgets, inspections, notifications,
  parts, serviceOrderEvents, serviceOrderItems, serviceOrders,
  type MetadadoContabil,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { buscarPeca } from './parts.js';
import { buscarVeiculo, resolverPlacaNaData } from './vehicles.js';

export interface CriarOrdemInput {
  vehicleId: string;
  diagnostic: string;
  entryAt?: Date;
  customerEmail?: string;
}

export type ItemInput =
  | { kind: 'part'; partId: string; quantity: number }
  | { kind: 'labor'; description: string; quantity: number; unitPriceCents: number };

export interface AgendamentoInput {
  bayId: string;
  team: string;
  startsAt: Date;
  endsAt: Date;
}

export interface InspencaoInput {
  phase: 'entry' | 'exit';
  checklist: Array<{ item: string; ok: boolean; observacao?: string }>;
  photoKeys: string[];
}

async function exigirOrcamentoAprovado(tx: TenantDb, tenantId: string, orderId: string) {
  const [budget] = await tx.select().from(budgets).where(and(
    eq(budgets.tenantId, tenantId),
    eq(budgets.serviceOrderId, orderId),
  )).limit(1);
  if (!budget || budget.status !== 'approved') {
    throw new AppError('BUDGET_NOT_APPROVED');
  }
  return budget;
}

export async function listarOrdens(tx: TenantDb, tenantId: string) {
  return tx.select().from(serviceOrders)
    .where(eq(serviceOrders.tenantId, tenantId))
    .orderBy(desc(serviceOrders.createdAt));
}

export async function buscarOrdem(tx: TenantDb, tenantId: string, id: string) {
  const [ordem] = await tx.select().from(serviceOrders).where(and(
    eq(serviceOrders.tenantId, tenantId),
    eq(serviceOrders.id, id),
  )).limit(1);
  if (!ordem) throw new AppError('NOT_FOUND', 'Ordem de serviço não encontrada.');
  return ordem;
}

export async function listarEventos(tx: TenantDb, tenantId: string, orderId: string) {
  return tx.select().from(serviceOrderEvents).where(and(
    eq(serviceOrderEvents.tenantId, tenantId),
    eq(serviceOrderEvents.serviceOrderId, orderId),
  )).orderBy(asc(serviceOrderEvents.createdAt));
}

export async function listarNotificacoes(tx: TenantDb, tenantId: string, orderId: string) {
  return tx.select().from(notifications).where(and(
    eq(notifications.tenantId, tenantId),
    eq(notifications.serviceOrderId, orderId),
  )).orderBy(asc(notifications.createdAt));
}

export async function criarOrdem(tenantId: string, input: CriarOrdemInput) {
  return withTenant(tenantId, async (tx) => {
    const veiculo = await buscarVeiculo(tx, tenantId, input.vehicleId);
    const entryAt = input.entryAt ?? new Date();
    // A placa vigente na data de entrada é resolvida no banco, nunca inferida.
    const placa = await resolverPlacaNaData(tx, tenantId, input.vehicleId, entryAt);

    const [ordem] = await tx.insert(serviceOrders).values({
      id: uuidv7(),
      tenantId,
      vehicleId: veiculo.id,
      plateHistoryId: placa.id,
      plate: placa.plate,
      diagnostic: input.diagnostic,
      entryAt,
      customerEmail: input.customerEmail ?? veiculo.customerEmail,
    }).returning();

    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId,
      serviceOrderId: ordem!.id,
      type: 'created',
      metadata: { plate: placa.plate },
    });
    return ordem!;
  });
}

export async function adicionarItem(
  tenantId: string,
  orderId: string,
  input: ItemInput,
) {
  return withTenant(tenantId, async (tx) => {
    const ordem = await buscarOrdem(tx, tenantId, orderId);
    if (ordem.status !== 'draft') {
      throw new AppError('INVALID_STATE', 'Itens só podem ser alterados antes do início da execução.');
    }

    let description: string;
    let unitPriceCents: number;
    let partId: string | null = null;
    if (input.kind === 'part') {
      const peca = await buscarPeca(tx, tenantId, input.partId);
      description = peca.description;
      unitPriceCents = peca.unitCostCents;
      partId = peca.id;
    } else {
      description = input.description;
      unitPriceCents = input.unitPriceCents;
    }

    const [item] = await tx.insert(serviceOrderItems).values({
      id: uuidv7(), tenantId, serviceOrderId: ordem.id,
      kind: input.kind, partId, description,
      quantity: input.quantity, unitPriceCents,
      totalCents: input.quantity * unitPriceCents,
    }).returning();
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: ordem.id,
      type: 'item_added', actor: null,
      metadata: { kind: input.kind, description, quantity: input.quantity },
    });
    return item!;
  });
}

export async function gerarOrcamento(tenantId: string, orderId: string) {
  return withTenant(tenantId, async (tx) => {
    await buscarOrdem(tx, tenantId, orderId);
    const [existente] = await tx.select().from(budgets).where(and(
      eq(budgets.tenantId, tenantId),
      eq(budgets.serviceOrderId, orderId),
    )).limit(1);
    if (existente) return existente;

    const itens = await tx.select().from(serviceOrderItems).where(and(
      eq(serviceOrderItems.tenantId, tenantId),
      eq(serviceOrderItems.serviceOrderId, orderId),
    ));
    if (itens.length === 0) {
      throw new AppError('INVALID_STATE', 'Não é possível gerar orçamento sem itens.');
    }
    const totalCents = itens.reduce((total, item) => total + item.totalCents, 0);
    const [budget] = await tx.insert(budgets).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId, totalCents,
    }).returning();
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId,
      type: 'budget_created', metadata: { totalCents },
    });
    return budget!;
  });
}

export async function aprovarOrcamento(
  tenantId: string,
  budgetId: string,
  body: { actor: string; approvalRecord: string },
) {
  return withTenant(tenantId, async (tx) => {
    const [budget] = await tx.select().from(budgets).where(and(
      eq(budgets.tenantId, tenantId),
      eq(budgets.id, budgetId),
    )).limit(1);
    if (!budget) throw new AppError('NOT_FOUND', 'Orçamento não encontrado.');

    const aprovacoes = await tx.select().from(budgetApprovals).where(and(
      eq(budgetApprovals.tenantId, tenantId),
      eq(budgetApprovals.budgetId, budgetId),
    ));
    const anterior = aprovacoes.find(
      (registro) => registro.approvalRecord === body.approvalRecord
        && registro.actor === body.actor,
    );
    if (anterior) return budget;
    if (budget.status === 'approved') {
      throw new AppError(
        'INVALID_STATE',
        'O orçamento já foi aprovado com outro protocolo e ator.',
      );
    }

    await tx.insert(budgetApprovals).values({
      id: uuidv7(), tenantId, budgetId: budget.id,
      actor: body.actor, approvalRecord: body.approvalRecord,
    });
    const agora = new Date();
    const [aprovado] = await tx.update(budgets).set({
      status: 'approved', approvalRecord: body.approvalRecord,
      approvedAt: agora, updatedAt: agora,
    }).where(and(
      eq(budgets.tenantId, tenantId),
      eq(budgets.id, budget.id),
      eq(budgets.status, 'draft'),
    )).returning();
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: budget.serviceOrderId,
      type: 'budget_approved', actor: body.actor,
      metadata: { approvalRecord: body.approvalRecord },
    });
    return aprovado ?? budget;
  });
}

export async function criarAgendamento(
  tenantId: string,
  orderId: string,
  input: AgendamentoInput,
) {
  return withTenant(tenantId, async (tx) => {
    const ordem = await buscarOrdem(tx, tenantId, orderId);
    if (ordem.status === 'closed') {
      throw new AppError('INVALID_STATE', 'A ordem de serviço já foi encerrada.');
    }
    if (input.endsAt <= input.startsAt) {
      throw new AppError('INVALID_REQUEST', 'O fim do agendamento deve ser posterior ao início.');
    }

    // Bloqueio de linha da box: toda reserva da mesma box é serializada.
    const [bloqueada] = await tx.select().from(bays).where(and(
      eq(bays.tenantId, tenantId),
      eq(bays.id, input.bayId),
    )).for('update').limit(1);
    if (!bloqueada) throw new AppError('NOT_FOUND', 'Box não encontrada.');

    // Interseção semiaberta [starts_at, ends_at): toque exato não é conflito.
    const sobrepostos = await tx.select({ id: appointments.id })
      .from(appointments).where(and(
        eq(appointments.tenantId, tenantId),
        eq(appointments.bayId, input.bayId),
        eq(appointments.status, 'active'),
        lt(appointments.startsAt, input.endsAt),
        gt(appointments.endsAt, input.startsAt),
      )).limit(1);
    if (sobrepostos.length > 0) {
      throw new AppError('SCHEDULE_CONFLICT', undefined, {
        bayId: input.bayId,
        startsAt: input.startsAt.toISOString(),
        endsAt: input.endsAt.toISOString(),
      });
    }

    const [agendamento] = await tx.insert(appointments).values({
      id: uuidv7(), tenantId, serviceOrderId: ordem.id,
      bayId: bloqueada.id, team: input.team,
      startsAt: input.startsAt, endsAt: input.endsAt,
    }).returning();
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: ordem.id,
      type: 'appointment_created',
      metadata: { bayId: bloqueada.id, team: input.team },
    });
    return agendamento!;
  });
}

export async function iniciarOrdem(tenantId: string, orderId: string) {
  return withTenant(tenantId, async (tx) => {
    const ordem = await buscarOrdem(tx, tenantId, orderId);
    if (ordem.status !== 'draft') {
      throw new AppError('INVALID_STATE', 'A ordem de serviço não está aguardando execução.');
    }
    await exigirOrcamentoAprovado(tx, tenantId, orderId);

    const itens = await tx.select().from(serviceOrderItems).where(and(
      eq(serviceOrderItems.tenantId, tenantId),
      eq(serviceOrderItems.serviceOrderId, orderId),
      eq(serviceOrderItems.kind, 'part'),
    ));
    const necessario = new Map<string, number>();
    for (const item of itens) {
      if (!item.partId) {
        throw new AppError('INVALID_STATE', 'Item de peça sem identificação.');
      }
      necessario.set(item.partId, (necessario.get(item.partId) ?? 0) + item.quantity);
    }
    const ids = Array.from(necessario.keys()).sort();

    // Seleção FOR UPDATE em ordem estável: nenhuma peça é decrementada antes
    // de todas serem conferidas; qualquer falta aborta a transação inteira.
    const reservas: Array<{ id: string; saldo: number; quantidade: number }> = [];
    for (const id of ids) {
      const [peca] = await tx.select({
        id: parts.id, quantityOnHand: parts.quantityOnHand,
      }).from(parts).where(and(
        eq(parts.tenantId, tenantId),
        eq(parts.id, id),
      )).for('update').limit(1);
      if (!peca) throw new AppError('INVALID_STATE', 'Peça do orçamento não encontrada.');
      const quantidade = necessario.get(id)!;
      if (peca.quantityOnHand < quantidade) {
        throw new AppError('ESTOQUE_INSUFICIENTE', undefined, {
          partId: id,
          disponivel: peca.quantityOnHand,
          necessario: quantidade,
        });
      }
      reservas.push({ id, saldo: peca.quantityOnHand, quantidade });
    }

    for (const reserva of reservas) {
      const [baixada] = await tx.update(parts).set({
        quantityOnHand: reserva.saldo - reserva.quantidade,
        updatedAt: new Date(),
      }).where(and(
        eq(parts.tenantId, tenantId),
        eq(parts.id, reserva.id),
        eq(parts.quantityOnHand, reserva.saldo),
      )).returning({ id: parts.id });
      if (!baixada) {
        throw new AppError('ESTOQUE_INSUFICIENTE', undefined, { partId: reserva.id });
      }
    }

    const [iniciada] = await tx.update(serviceOrders).set({
      status: 'in_progress', updatedAt: new Date(),
    }).where(and(
      eq(serviceOrders.tenantId, tenantId),
      eq(serviceOrders.id, orderId),
      eq(serviceOrders.status, 'draft'),
    )).returning();
    if (!iniciada) {
      throw new AppError('INVALID_STATE', 'A ordem de serviço não está aguardando execução.');
    }
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId, type: 'started',
    });
    return iniciada;
  });
}

export async function registrarInspencao(
  tenantId: string,
  orderId: string,
  input: InspencaoInput,
) {
  return withTenant(tenantId, async (tx) => {
    await buscarOrdem(tx, tenantId, orderId);
    const [inspecao] = await tx.insert(inspections).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId,
      phase: input.phase, checklist: input.checklist,
      photoKeys: input.photoKeys,
    }).returning();
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId,
      type: 'inspection_recorded', metadata: { phase: input.phase },
    });
    return inspecao!;
  });
}

function chaveIdempotencia(orderId: string): string {
  return `oficina-os-${orderId}-ready`;
}

function dadosEnvio(registro: {
  executionId: string;
  traceId: string;
  connectorVersion: string | null;
}): EnvioEmailResultado {
  return {
    execution_id: registro.executionId,
    trace_id: registro.traceId,
    connector_version: registro.connectorVersion,
  };
}

export async function visualizarOrdem(tenantId: string, orderId: string) {
  return withTenant(tenantId, async (tx) => {
    const ordem = await buscarOrdem(tx, tenantId, orderId);
    // Uma conexão de transação executa uma consulta por vez: nada de
    // Promise.all sobre o mesmo cliente.
    const itens = await tx.select().from(serviceOrderItems).where(and(
      eq(serviceOrderItems.tenantId, tenantId), eq(serviceOrderItems.serviceOrderId, orderId),
    )).orderBy(asc(serviceOrderItems.createdAt));
    const eventos = await listarEventos(tx, tenantId, orderId);
    const orcamentos = await tx.select().from(budgets).where(and(
      eq(budgets.tenantId, tenantId), eq(budgets.serviceOrderId, orderId),
    )).limit(1);
    const notificacoes = await listarNotificacoes(tx, tenantId, orderId);
    const inspecoes = await tx.select().from(inspections).where(and(
      eq(inspections.tenantId, tenantId), eq(inspections.serviceOrderId, orderId),
    )).orderBy(asc(inspections.createdAt));
    const agendamentos = await tx.select().from(appointments).where(and(
      eq(appointments.tenantId, tenantId), eq(appointments.serviceOrderId, orderId),
    )).orderBy(asc(appointments.startsAt));

    // Metadado local da dependência declarada na base — nenhum import, código
    // ou chamada de outro aplicativo.
    const integracoes = dependenciasDe('APLICOM_OFICINA')
      .filter((dependencia) => dependencia.destino === 'APLICOM_IAVENDAI')
      .map((dependencia) => ({
        destino: dependencia.destino,
        tipo: dependencia.tipo,
        via: dependencia.via,
        descricao: dependencia.descricao,
      }));

    return {
      ...ordem,
      items: itens,
      events: eventos,
      budget: orcamentos[0] ?? null,
      notifications: notificacoes,
      inspections: inspecoes,
      appointments: agendamentos,
      integracoes,
    };
  });
}

export async function concluirOrdem(
  tenantId: string,
  orderId: string,
  traceId: string,
) {
  const chave = chaveIdempotencia(orderId);
  const preparacao = await withTenant(tenantId, async (tx) => {
    const ordem = await buscarOrdem(tx, tenantId, orderId);
    const [registro] = await tx.select().from(notifications).where(and(
      eq(notifications.tenantId, tenantId),
      eq(notifications.idempotencyKey, chave),
    )).limit(1);
    if (ordem.status === 'ready' || ordem.status === 'closed') {
      return { ordem, registro: registro ?? null, jaConcluida: true };
    }
    if (ordem.status !== 'in_progress') {
      throw new AppError('INVALID_STATE', 'A ordem de serviço precisa estar em execução.');
    }
    await exigirOrcamentoAprovado(tx, tenantId, orderId);
    return { ordem, registro: registro ?? null, jaConcluida: false };
  });

  if (preparacao.jaConcluida) {
    return visualizarOrdem(tenantId, orderId);
  }

  // A única integração executada é `email.send`, pelo Core, com chave
  // determinística. O evento entra no outbox antes do efeito externo;
  // nenhuma capacidade a homologar é acionada.
  const envio = preparacao.registro
    ? dadosEnvio(preparacao.registro)
    : await publicarEmailComOutbox({
      tenantId,
      aggregateType: 'service_orders',
      aggregateId: orderId,
      recipient: preparacao.ordem.customerEmail ?? '',
      subject: `Ordem de serviço ${orderId} pronta`,
      message: `A ordem de serviço ${orderId} da placa ${preparacao.ordem.plate} está pronta para retirada.`,
      idempotencyKey: chave,
      traceId,
    }, enviarEmail);

  return withTenant(tenantId, async (tx) => {
    const atual = await buscarOrdem(tx, tenantId, orderId);
    if (atual.status === 'ready' || atual.status === 'closed') {
      return visualizarOrdemDentro(tx, tenantId, orderId);
    }
    if (atual.status !== 'in_progress') {
      throw new AppError('INVALID_STATE', 'A ordem de serviço precisa estar em execução.');
    }

    const [concluida] = await tx.update(serviceOrders).set({
      status: 'ready', updatedAt: new Date(),
    }).where(and(
      eq(serviceOrders.tenantId, tenantId),
      eq(serviceOrders.id, orderId),
      eq(serviceOrders.status, 'in_progress'),
    )).returning();
    if (!concluida) {
      throw new AppError('INVALID_STATE', 'A ordem de serviço precisa estar em execução.');
    }

    await tx.insert(notifications).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId,
      email: atual.customerEmail ?? '',
      executionId: envio.execution_id,
      traceId: envio.trace_id,
      connectorVersion: envio.connector_version ?? null,
      idempotencyKey: chave,
    }).onConflictDoNothing();
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId,
      type: 'completed',
      metadata: { executionId: envio.execution_id, traceId: envio.trace_id },
    });

    return visualizarOrdemDentro(tx, tenantId, orderId);
  });
}

/** Visão completa reaproveitando a transação que faz a transição para `ready`. */
async function visualizarOrdemDentro(tx: TenantDb, tenantId: string, orderId: string) {
  const ordem = await buscarOrdem(tx, tenantId, orderId);
  const itens = await tx.select().from(serviceOrderItems).where(and(
    eq(serviceOrderItems.tenantId, tenantId), eq(serviceOrderItems.serviceOrderId, orderId),
  )).orderBy(asc(serviceOrderItems.createdAt));
  const eventos = await listarEventos(tx, tenantId, orderId);
  const orcamentos = await tx.select().from(budgets).where(and(
    eq(budgets.tenantId, tenantId), eq(budgets.serviceOrderId, orderId),
  )).limit(1);
  const notificacoes = await listarNotificacoes(tx, tenantId, orderId);
  const integracoes = dependenciasDe('APLICOM_OFICINA')
    .filter((dependencia) => dependencia.destino === 'APLICOM_IAVENDAI')
    .map((dependencia) => ({
      destino: dependencia.destino,
      tipo: dependencia.tipo,
      via: dependencia.via,
      descricao: dependencia.descricao,
    }));
  return {
    ...ordem,
    items: itens,
    events: eventos,
    budget: orcamentos[0] ?? null,
    notifications: notificacoes,
    inspections: await tx.select().from(inspections).where(and(
      eq(inspections.tenantId, tenantId), eq(inspections.serviceOrderId, orderId),
    )).orderBy(asc(inspections.createdAt)),
    appointments: await tx.select().from(appointments).where(and(
      eq(appointments.tenantId, tenantId), eq(appointments.serviceOrderId, orderId),
    )).orderBy(asc(appointments.startsAt)),
    integracoes,
  };
}

export async function fecharOrdem(tenantId: string, orderId: string) {
  return withTenant(tenantId, async (tx) => {
    const ordem = await buscarOrdem(tx, tenantId, orderId);
    if (ordem.status !== 'ready') {
      throw new AppError('INVALID_STATE', 'Somente ordens prontas podem ser encerradas.');
    }
    const budget = await exigirOrcamentoAprovado(tx, tenantId, orderId);
    const dependencia = dependenciasDe('APLICOM_OFICINA')
      .find((item) => item.destino === 'APLICOM_IAVENDAI');
    const agora = new Date();
    const metadata: MetadadoContabil = {
      destino: 'APLICOM_IAVENDAI',
      via: dependencia?.via ?? 'metadado',
      tipo: dependencia?.tipo ?? 'dominio',
      descricao: dependencia?.descricao ?? 'estoque de peças, centro de custo e faturamento',
      totalCents: budget.totalCents,
      plate: ordem.plate,
      budgetId: budget.id,
      closedAt: agora.toISOString(),
    };
    const [fechada] = await tx.update(serviceOrders).set({
      status: 'closed', closedAt: agora, updatedAt: agora,
      accountingMetadata: metadata,
    }).where(and(
      eq(serviceOrders.tenantId, tenantId),
      eq(serviceOrders.id, orderId),
      eq(serviceOrders.status, 'ready'),
    )).returning();
    if (!fechada) {
      throw new AppError('INVALID_STATE', 'Somente ordens prontas podem ser encerradas.');
    }
    await tx.insert(serviceOrderEvents).values({
      id: uuidv7(), tenantId, serviceOrderId: orderId,
      type: 'closed', metadata: { destino: 'APLICOM_IAVENDAI', via: metadata.via },
    });
    return fechada;
  });
}

export async function listarInspecoes(tx: TenantDb, tenantId: string, orderId: string) {
  return tx.select().from(inspections).where(and(
    eq(inspections.tenantId, tenantId),
    eq(inspections.serviceOrderId, orderId),
  )).orderBy(asc(inspections.createdAt));
}

export async function listarAgendamentos(tx: TenantDb, tenantId: string, orderId: string) {
  return tx.select().from(appointments).where(and(
    eq(appointments.tenantId, tenantId),
    eq(appointments.serviceOrderId, orderId),
  )).orderBy(asc(appointments.startsAt));
}
