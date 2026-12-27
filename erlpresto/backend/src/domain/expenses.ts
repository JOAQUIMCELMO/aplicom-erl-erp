import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail, type EnvioEmailResultado } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  approvals, expenses, expenseEvents, type expenses as ExpensesTable,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { buscarAdiantamento } from './advances.js';
import { periodoEncerrado } from './closings.js';
import {
  buscarNotificacao, chaveIdempotencia, registrarNotificacao,
} from './notifications.js';
import { buscarPolitica } from './policies.js';

export interface NovaDespesa {
  description: string;
  amountCents: number;
  currency: string;
  category: string;
  costCenter: string;
  spentAt: Date;
  receiptKey: string;
  advanceId?: string;
}

export interface DecisaoInput {
  actor: string;
  parecer?: string;
}

type Decisao = 'approved' | 'rejected';

function visaDespesa(despesa: typeof ExpensesTable.$inferSelect) {
  return {
    id: despesa.id,
    description: despesa.description,
    amountCents: despesa.amountCents,
    currency: despesa.currency,
    category: despesa.category,
    costCenter: despesa.costCenter,
    spentAt: despesa.spentAt,
    receiptKey: despesa.receiptKey,
    advanceId: despesa.advanceId,
    status: despesa.status,
    requiredApprover: despesa.requiredApprover,
    createdAt: despesa.createdAt,
    updatedAt: despesa.updatedAt,
  };
}

function visaDecisao(
  despesa: typeof ExpensesTable.$inferSelect,
  aprovacao: typeof approvals.$inferSelect,
) {
  return {
    id: despesa.id,
    status: despesa.status,
    actor: aprovacao.actor,
    parecer: aprovacao.parecer,
    createdAt: despesa.createdAt,
    updatedAt: despesa.updatedAt,
  };
}

export async function criarDespesa(
  tx: TenantDb,
  tenantId: string,
  input: NovaDespesa,
) {
  const politica = await buscarPolitica(
    tx, tenantId, input.category, input.costCenter,
  );
  if (!politica) {
    throw new AppError(
      'INVALID_REQUEST',
      'Não existe política de despesas para esta categoria e centro de custo.',
    );
  }

  const [duplicata] = await tx.select({ id: expenses.id }).from(expenses)
    .where(and(
      eq(expenses.tenantId, tenantId),
      eq(expenses.receiptKey, input.receiptKey),
    ))
    .limit(1);
  if (duplicata) {
    throw new AppError(
      'IDEMPOTENCY_CONFLICT',
      'Esta chave de recibo já foi usada nesta empresa.',
      { receiptKey: input.receiptKey },
    );
  }

  if (input.advanceId) {
    await buscarAdiantamento(tx, tenantId, input.advanceId);
  }

  const [criada] = await tx.insert(expenses).values({
    id: uuidv7(),
    tenantId,
    description: input.description,
    amountCents: input.amountCents,
    currency: input.currency,
    category: input.category,
    costCenter: input.costCenter,
    spentAt: input.spentAt,
    receiptKey: input.receiptKey,
    advanceId: input.advanceId ?? null,
    status: 'draft',
    requiredApprover: null,
  }).onConflictDoNothing().returning();
  if (!criada) {
    throw new AppError(
      'IDEMPOTENCY_CONFLICT',
      'Esta chave de recibo já foi usada nesta empresa.',
      { receiptKey: input.receiptKey },
    );
  }
  return visaDespesa(criada);
}

export async function listarDespesas(tx: TenantDb, tenantId: string) {
  const registros = await tx.select().from(expenses)
    .where(eq(expenses.tenantId, tenantId))
    .orderBy(asc(expenses.createdAt), asc(expenses.id));
  return registros.map(visaDespesa);
}

export async function buscarDespesa(
  tx: TenantDb,
  tenantId: string,
  expenseId: string,
) {
  const [despesa] = await tx.select().from(expenses)
    .where(and(eq(expenses.tenantId, tenantId), eq(expenses.id, expenseId)))
    .limit(1);
  if (!despesa) throw new AppError('NOT_FOUND', 'Despesa não encontrada.');
  return despesa;
}

export async function buscarDespesaView(
  tx: TenantDb,
  tenantId: string,
  expenseId: string,
) {
  return visaDespesa(await buscarDespesa(tx, tenantId, expenseId));
}

export async function submeterDespesa(
  tx: TenantDb,
  tenantId: string,
  expenseId: string,
  actor: string,
) {
  const despesa = await buscarDespesa(tx, tenantId, expenseId);
  if (despesa.status !== 'draft') {
    throw new AppError('INVALID_REQUEST', 'Somente despesas em rascunho podem ser submetidas.');
  }
  if (await periodoEncerrado(tx, tenantId, despesa.spentAt)) {
    throw new AppError('PERIOD_CLOSED');
  }

  const politica = await buscarPolitica(
    tx, tenantId, despesa.category, despesa.costCenter,
  );
  if (!politica) {
    throw new AppError(
      'INVALID_REQUEST',
      'Não existe política de despesas para esta categoria e centro de custo.',
    );
  }

  const automatico = despesa.amountCents <= politica.maxAutoApproveCents;
  const status = automatico ? 'approved' : 'pending_approval';
  const requiredApprover = automatico
    ? null
    : (despesa.amountCents >= politica.secondThresholdCents
      ? politica.secondApprover
      : politica.firstApprover);

  const [atualizada] = await tx.update(expenses)
    .set({ status, requiredApprover, updatedAt: new Date() })
    .where(and(
      eq(expenses.tenantId, tenantId),
      eq(expenses.id, expenseId),
      eq(expenses.status, 'draft'),
    ))
    .returning();
  if (!atualizada) {
    throw new AppError('INVALID_REQUEST', 'Somente despesas em rascunho podem ser submetidas.');
  }

  await tx.insert(expenseEvents).values({
    id: uuidv7(), tenantId, expenseId, type: 'submitted', actor,
  });

  if (automatico) {
    await tx.insert(approvals).values({
      id: uuidv7(),
      tenantId,
      expenseId,
      actor: 'politica:auto',
      decision: 'approved',
      parecer: 'Aprovação automática pela política de despesas.',
    });
    await tx.insert(expenseEvents).values({
      id: uuidv7(), tenantId, expenseId, type: 'approved', actor: 'politica:auto',
    });
  }

  return {
    id: atualizada.id,
    status: atualizada.status,
    requiredApprover: atualizada.requiredApprover,
    createdAt: atualizada.createdAt,
    updatedAt: atualizada.updatedAt,
  };
}

async function buscarAprovacao(
  tx: TenantDb,
  tenantId: string,
  expenseId: string,
  actor: string,
  decision: Decisao,
) {
  const [aprovacao] = await tx.select().from(approvals)
    .where(and(
      eq(approvals.tenantId, tenantId),
      eq(approvals.expenseId, expenseId),
      eq(approvals.actor, actor),
      eq(approvals.decision, decision),
    ))
    .orderBy(asc(approvals.createdAt), asc(approvals.id))
    .limit(1);
  return aprovacao;
}

/**
 * Aprovação e rejeição usam `email.send` (a única capacidade executada de
 * verdade). O evento é registrado no outbox antes da chamada ao Core e a chave
 * é determinística: repetir a decisão devolve os dados persistidos, sem novo
 * envio, nova aprovação ou novo evento.
 */
export async function decidirDespesa(
  tenantId: string,
  expenseId: string,
  acao: 'approve' | 'reject',
  input: DecisaoInput,
  traceId: string,
) {
  const decision: Decisao = acao === 'approve' ? 'approved' : 'rejected';
  const chave = chaveIdempotencia(expenseId, acao, input.actor);

  const preparacao = await withTenant(tenantId, async (tx) => {
    const despesa = await buscarDespesa(tx, tenantId, expenseId);
    const aprovacao = await buscarAprovacao(
      tx, tenantId, expenseId, input.actor, decision,
    );
    const notificacao = await buscarNotificacao(tx, tenantId, chave);
    const politica = await buscarPolitica(
      tx, tenantId, despesa.category, despesa.costCenter,
    );
    return {
      despesa,
      aprovacao,
      notificacao,
      destinatario: politica?.recipientEmail ?? null,
    };
  });

  if (preparacao.despesa.status === decision && preparacao.aprovacao) {
    return visaDecisao(preparacao.despesa, preparacao.aprovacao);
  }
  if (preparacao.despesa.status !== 'pending_approval') {
    throw new AppError(
      'INVALID_REQUEST',
      'Somente despesas aguardando aprovação podem ser decididas.',
    );
  }
  if (preparacao.despesa.requiredApprover !== input.actor) {
    throw new AppError(
      'INVALID_REQUEST',
      'O ator informado não é o aprovador responsável por esta despesa.',
    );
  }
  if (!preparacao.destinatario) {
    throw new AppError('INVALID_REQUEST', 'Política de despesas não encontrada.');
  }

  let envio: EnvioEmailResultado;
  if (preparacao.notificacao) {
    envio = {
      execution_id: preparacao.notificacao.executionId,
      trace_id: preparacao.notificacao.traceId,
      connector_version: preparacao.notificacao.connectorVersion,
    };
  } else {
    const parecer = input.parecer
      ?? (acao === 'approve'
        ? 'Aprovação registrada pelo aprovador responsável.'
        : 'Despesa rejeitada pelo aprovador responsável.');
    const publicado = await publicarEmailComOutbox({
      tenantId,
      aggregateType: 'expenses',
      aggregateId: expenseId,
      recipient: preparacao.destinatario,
      subject: `Despesa ${acao === 'approve' ? 'aprovada' : 'rejeitada'}: ${preparacao.despesa.description.slice(0, 80)}`,
      message: `A despesa "${preparacao.despesa.description}", no valor de ${preparacao.despesa.amountCents} centavos, foi ${decision}. Parecer: ${parecer}`,
      idempotencyKey: chave,
      traceId,
    }, enviarEmail);
    envio = {
      execution_id: publicado.execution_id,
      trace_id: publicado.trace_id,
      connector_version: publicado.connector_version ?? null,
    };
  }

  return withTenant(tenantId, async (tx) => {
    const atual = await buscarDespesa(tx, tenantId, expenseId);
    let aprovacao = await buscarAprovacao(
      tx, tenantId, expenseId, input.actor, decision,
    );
    if (!aprovacao && atual.status === 'pending_approval') {
      const [atualizada] = await tx.update(expenses)
        .set({ status: decision, updatedAt: new Date() })
        .where(and(
          eq(expenses.tenantId, tenantId),
          eq(expenses.id, expenseId),
          eq(expenses.status, 'pending_approval'),
        ))
        .returning();
      if (atualizada) {
        const parecer = input.parecer
          ?? (acao === 'approve'
            ? 'Aprovação registrada pelo aprovador responsável.'
            : 'Despesa rejeitada pelo aprovador responsável.');
        await tx.insert(approvals).values({
          id: uuidv7(), tenantId, expenseId, actor: input.actor, decision, parecer,
        }).onConflictDoNothing();
        await tx.insert(expenseEvents).values({
          id: uuidv7(), tenantId, expenseId, type: decision, actor: input.actor,
        });
        aprovacao = await buscarAprovacao(
          tx, tenantId, expenseId, input.actor, decision,
        );
      }
    }

    await registrarNotificacao(
      tx, tenantId, expenseId, preparacao.destinatario, envio, chave,
    );

    if (!aprovacao) {
      throw new AppError(
        'INVALID_REQUEST',
        'A despesa não está mais aguardando uma decisão.',
      );
    }
    const final = await buscarDespesa(tx, tenantId, expenseId);
    return visaDecisao(final, aprovacao);
  });
}

export async function listarEventosDespesa(
  tx: TenantDb,
  tenantId: string,
  expenseId: string,
) {
  await buscarDespesa(tx, tenantId, expenseId);
  const eventos = await tx.select().from(expenseEvents)
    .where(and(
      eq(expenseEvents.tenantId, tenantId),
      eq(expenseEvents.expenseId, expenseId),
    ))
    .orderBy(asc(expenseEvents.createdAt), asc(expenseEvents.id));
  return eventos.map((evento) => ({
    type: evento.type,
    actor: evento.actor,
    createdAt: evento.createdAt,
  }));
}
