import type { HttpApp } from './http.js';
import { z, ZodError } from 'zod';
import { exigirHomologacao, listarModelosPublicados } from '../core/capacidades.js';
import { capacidadePublicada, enviarAviso, executarCapacidade } from '../core/client.js';
import {
  exigirObedencia, listarProtocolos, POLITICA_ATIVACAO, protocoloPrimario,
} from '../core/protocolos.js';
import { config } from '../config.js';
import { withTenant } from '../db/client.js';
import {
  alterarStatusAssinatura, criarOuAlterarAssinatura, obterAssinatura,
} from '../domain/assinaturas.js';
import {
  buscarConsumoPorChave, registrarConsumo,
} from '../domain/consumo.js';
import {
  definirCota, listarCotas, ratearCotas,
} from '../domain/cotas.js';
import { painelEvals } from '../domain/evals.js';
import { painelFinopsSemanal } from '../domain/finops.js';
import {
  calcularSituacaoTeto, definirLimite, obterLimite, verificarTetoTenant,
} from '../domain/limites.js';
import {
  registrarEventoBloqueio, verificarGuard, type BudgetMode,
} from '../domain/guard.js';
import {
  respostaOpenAI, parametrosParaCore, resolverModelo, workflowRefOpenCode,
} from '../domain/openai-adapter.js';
import { definirPolitica, listarPoliticas } from '../domain/politicas.js';
import { criarPlano, listarPlanos, type EntradaPlano } from '../domain/planos.js';
import { relatorioConsumo } from '../domain/relatorios.js';
import { uuidv7 } from 'uuidv7';
import { publicarEmailComOutbox } from '../outbox/email.js';
import {
  envelopeErro, isAppError, AppError,
} from '../errors.js';
import { conferirTenant, exigirAuth } from './middleware.js';

const PREFIXO = '/api/v1/aidia';

const tenantCorpo = z.object({ tenant_id: z.uuid().optional() });
const planoCorpo = tenantCorpo.extend({
  code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  request_limit: z.number().int().positive().max(1_000_000),
  token_limit: z.number().int().positive().max(1_000_000_000),
  price_cents: z.number().int().nonnegative(),
  billing_period: z.enum(['mensal', 'anual']),
});
const planoIdCorpo = tenantCorpo.extend({
  plano_id: z.uuid(),
  efeito_imediato: z.boolean().default(false),
});
const cotaCorpo = tenantCorpo.extend({
  project_id: z.uuid(),
  subscription_id: z.uuid(),
  request_limit: z.number().int().positive().max(1_000_000),
  token_limit: z.number().int().positive().max(1_000_000_000),
});
const rateioCorpo = tenantCorpo.extend({
  subscription_id: z.uuid(),
  project_ids: z.array(z.uuid()).min(1).max(200),
});
const metadadoGuard = {
  workflow_ref: z.string().trim().min(1).max(128).optional(),
  origin_app_code: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,39}$/).optional(),
  unidade_negocio_ref: z.string().trim().min(1).max(128).optional(),
  task_type: z.string().trim().regex(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+){0,2}$/).optional(),
  budget_mode: z.enum(['auto', 'economy', 'strict_primary']).optional(),
  primary_error_code: z.string().trim().min(1).max(80).optional(),
};
const avisoCorpo = tenantCorpo.extend({
  ...metadadoGuard,
  project_id: z.uuid(),
  recipient: z.email().max(254),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(4096),
  idempotency_key: z.string().min(16).max(128),
});
const guardCorpo = tenantCorpo.extend({
  ...metadadoGuard,
  project_id: z.uuid(),
  capability: z.string().trim().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/),
});
const periodoQuery = z.object({
  de: z.iso.datetime(),
  ate: z.iso.datetime(),
});
const cotaQuery = z.object({ subscription_id: z.uuid() });
const limiteCorpo = tenantCorpo.extend({
  monthly_budget_cents: z.number().int().positive().max(100_000_000),
  alert_pct: z.number().int().min(1).max(100),
  on_limit_action: z.enum(['block', 'degrade_to_economy']),
});
const politicaCorpo = tenantCorpo.extend({
  app_code: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,39}$/),
  task_type: z.string().trim().regex(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+){0,2}$/),
  max_steps: z.number().int().min(1).max(1_000),
  max_cost_cents: z.number().int().min(1).max(100_000_000),
  alert_pct: z.number().int().min(1).max(100),
});
/** Formato OpenAI estrito: stream e chaves desconhecidas são recusados. */
const openaiCorpo = z.object({
  model: z.string().trim().min(1).max(80),
  messages: z.array(z.record(z.string(), z.unknown())).min(1).max(200),
  tools: z.array(z.record(z.string(), z.unknown())).max(64).optional(),
}).strict();

function erroNormalizado(erro: unknown, traceId: string): {
  statusCode: number;
  corpo: unknown;
} {
  if (isAppError(erro)) {
    return { statusCode: erro.statusCode, corpo: envelopeErro(erro, traceId) };
  }
  if (erro instanceof ZodError) {
    const detalhes = {
      issues: erro.issues.map((issue) => ({ path: issue.path.join('.'), code: issue.code })),
    };
    return {
      statusCode: 400,
      corpo: envelopeErro(
        new AppError('INVALID_REQUEST', 'A requisição não atende ao contrato.', detalhes),
        traceId,
      ),
    };
  }
  const statusCode = (erro as { statusCode?: unknown }).statusCode;
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return {
      statusCode: 400,
      corpo: envelopeErro(new AppError('INVALID_REQUEST'), traceId),
    };
  }
  const interno = new AppError('INTERNAL_ERROR');
  return { statusCode: 500, corpo: envelopeErro(interno, traceId) };
}

export function installErrorHandler(app: HttpApp): void {
  app.setErrorHandler((erro, request, reply) => {
    const { statusCode, corpo } = erroNormalizado(erro, request.traceId);
    void reply.code(statusCode).send(corpo);
  });
}

async function auditarBloqueio(
  tenantId: string,
  entrada: {
    projectId: string;
    originAppCode?: string | null;
    taskType?: string | null;
    workflowRef?: string | null;
  },
  erro: unknown,
): Promise<void> {
  if (!isAppError(erro) || erro.code !== 'QUOTA_EXCEEDED') return;
  const reason = erro.details?.['motivo'] === 'BLOCKED_LOOP'
    ? 'BLOCKED_LOOP' as const
    : 'QUOTA_EXCEEDED' as const;
  try {
    await registrarEventoBloqueio({
      tenantId,
      projectId: entrada.projectId,
      originAppCode: entrada.originAppCode,
      taskType: entrada.taskType,
      workflowRef: entrada.workflowRef,
      reason,
    });
  } catch {
    // A falha da auditoria não mascara a negativa original.
  }
}

export async function rotasAidia(app: HttpApp): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM AIDIA' }));

  app.get(`${PREFIXO}/planos`, async (request) => {
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => listarPlanos(tx, auth.tenantId));
  });

  app.post(`${PREFIXO}/planos`, async (request, reply) => {
    const corpo = planoCorpo.parse(request.body);
    conferirTenant(request, corpo.tenant_id);
    const auth = exigirAuth(request);
    const entrada: EntradaPlano = {
      code: corpo.code,
      name: corpo.name,
      description: corpo.description,
      requestLimit: corpo.request_limit,
      tokenLimit: corpo.token_limit,
      priceCents: corpo.price_cents,
      billingPeriod: corpo.billing_period,
    };
    const plano = await withTenant(auth.tenantId, (tx) => criarPlano(tx, auth.tenantId, entrada));
    return reply.code(201).send(plano);
  });

  app.get(`${PREFIXO}/modelos`, async () => ({
    modelos: listarModelosPublicados(),
    situacao: 'sem_modelo_homologado',
    motivo: 'Modelo sem documentação oficial e homologação ERL não é apresentado como disponível.',
  }));

  app.get(`${PREFIXO}/assinatura`, async (request) => {
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => obterAssinatura(tx, auth.tenantId));
  });

  app.post(`${PREFIXO}/assinatura`, async (request) => {
    const entrada = planoIdCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => criarOuAlterarAssinatura(
      tx, auth.tenantId, entrada.plano_id, entrada.efeito_imediato,
    ));
  });

  app.post(`${PREFIXO}/assinatura/pausar`, async (request) => {
    const entrada = tenantCorpo.parse(request.body ?? {});
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => alterarStatusAssinatura(tx, auth.tenantId, 'pausada'));
  });

  app.post(`${PREFIXO}/assinatura/cancelar`, async (request) => {
    const entrada = tenantCorpo.parse(request.body ?? {});
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => alterarStatusAssinatura(tx, auth.tenantId, 'cancelada'));
  });

  app.get(`${PREFIXO}/cotas`, async (request) => {
    const { subscription_id } = cotaQuery.parse(request.query);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => listarCotas(tx, auth.tenantId, subscription_id));
  });

  app.post(`${PREFIXO}/cotas`, async (request, reply) => {
    const entrada = cotaCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    const cota = await withTenant(auth.tenantId, (tx) => definirCota(tx, auth.tenantId, {
      subscriptionId: entrada.subscription_id,
      projectId: entrada.project_id,
      requestLimit: entrada.request_limit,
      tokenLimit: entrada.token_limit,
    }));
    return reply.code(201).send(cota);
  });

  app.post(`${PREFIXO}/cotas/ratear`, async (request) => {
    const entrada = rateioCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => ratearCotas(tx, auth.tenantId, {
      subscriptionId: entrada.subscription_id,
      projectIds: entrada.project_ids,
    }));
  });

  app.get(`${PREFIXO}/consumo`, async (request) => {
    const { de, ate } = periodoQuery.parse(request.query);
    const inicio = new Date(de);
    const fim = new Date(ate);
    if (inicio.getTime() >= fim.getTime()) {
      throw new AppError('INVALID_REQUEST', 'O período informado é inválido.');
    }
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => relatorioConsumo(tx, auth.tenantId, inicio, fim));
  });

  app.post(`${PREFIXO}/avisos`, async (request) => {
    const entrada = avisoCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);

    const reaproveitado = await withTenant(auth.tenantId, (tx) =>
      buscarConsumoPorChave(tx, auth.tenantId, entrada.idempotency_key));
    if (reaproveitado) return { ...reaproveitado, reaproveitado: true };

    const dadosGuard = {
      projectId: entrada.project_id,
      capability: 'email.send',
      workflowRef: entrada.workflow_ref ?? null,
      originAppCode: entrada.origin_app_code ?? null,
      unidadeNegocioRef: entrada.unidade_negocio_ref ?? null,
      taskType: entrada.task_type ?? null,
      budgetMode: entrada.budget_mode as BudgetMode | undefined,
      primaryErrorCode: entrada.primary_error_code ?? null,
    };
    try {
      await withTenant(auth.tenantId, (tx) => verificarGuard(tx, auth.tenantId, dadosGuard));
    } catch (erro) {
      await auditarBloqueio(auth.tenantId, dadosGuard, erro);
      throw erro;
    }

    /** O outbox registra o evento antes do Core; a cota já foi verificada. */
    let resultado!: Awaited<ReturnType<typeof enviarAviso>>;
    await publicarEmailComOutbox({
      tenantId: auth.tenantId,
      aggregateType: 'usage',
      aggregateId: entrada.project_id,
      recipient: entrada.recipient,
      subject: entrada.subject,
      message: entrada.message,
      traceId: request.traceId,
      idempotencyKey: entrada.idempotency_key,
    }, async (params) => {
      resultado = await enviarAviso({
        recipient: params.recipient,
        subject: params.subject,
        message: params.message,
        idempotencyKey: params.idempotencyKey,
        traceId: params.traceId,
      });
      return {
        execution_id: resultado.resposta.execution_id,
        trace_id: resultado.resposta.trace_id,
        connector_version: resultado.resposta.connector_version,
      };
    });

    return withTenant(auth.tenantId, (tx) => registrarConsumo(tx, auth.tenantId, {
      projectId: entrada.project_id,
      capability: 'email.send',
      idempotencyKey: resultado.idempotencyKey,
      resposta: resultado.resposta,
      workflowRef: dadosGuard.workflowRef,
      originAppCode: dadosGuard.originAppCode,
      unidadeNegocioRef: dadosGuard.unidadeNegocioRef,
      taskType: dadosGuard.taskType,
      primaryErrorCode: dadosGuard.primaryErrorCode,
      attempt: 0,
    }));
  });

  /** Guard local para os 12 aplicativos consultarem antes de acionar o Core. */
  app.post(`${PREFIXO}/guard`, async (request) => {
    const entrada = guardCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    const dados = {
      projectId: entrada.project_id,
      capability: entrada.capability,
      workflowRef: entrada.workflow_ref ?? null,
      originAppCode: entrada.origin_app_code ?? null,
      unidadeNegocioRef: entrada.unidade_negocio_ref ?? null,
      taskType: entrada.task_type ?? null,
      budgetMode: entrada.budget_mode as BudgetMode | undefined,
      primaryErrorCode: entrada.primary_error_code ?? null,
    };
    try {
      return await withTenant(auth.tenantId, (tx) => verificarGuard(tx, auth.tenantId, dados));
    } catch (erro) {
      await auditarBloqueio(auth.tenantId, dados, erro);
      throw erro;
    }
  });

  /** A7: limites por app/task, sempre no tenant do token. */
  app.get(`${PREFIXO}/politicas`, async (request) => {
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => listarPoliticas(tx, auth.tenantId));
  });

  app.put(`${PREFIXO}/politicas`, async (request) => {
    const entrada = politicaCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => definirPolitica(tx, auth.tenantId, {
      appCode: entrada.app_code,
      taskType: entrada.task_type,
      maxSteps: entrada.max_steps,
      maxCostCents: entrada.max_cost_cents,
      alertPct: entrada.alert_pct,
    }));
  });

  /**
   * Adaptador OpenAI -> Core, sem streaming, sem segredo e sem escolha de modelo.
   * O tenant vem do token; o app de origem é fixo porque este endpoint é do OpenCode.
   */
  app.post(`${PREFIXO}/openai/chat/completions`, {
    // OBDC roda em onRequest: antes da autenticação, do corpo e de qualquer efeito.
    onRequest: async (request) => {
      exigirObedencia(request.headers);
    },
  }, async (request, reply) => {
    const entrada = openaiCorpo.parse(request.body);
    const projectId = z.uuid().parse(request.headers['x-aidia-project-id']);
    const auth = exigirAuth(request);
    // OBDC: nenhuma homologação, guard, chamada ao Core ou gravação antes disto.
    const protocolo = exigirObedencia(request.headers);
    const capacidade = config.openCodeCapability;
    if (!capacidadePublicada(capacidade)) {
      throw new AppError(
        'CAPABILITY_NOT_PUBLISHED',
        'O adaptador depende de capacidade de IA homologada no Core.',
      );
    }

    let resolucao;
    try {
      resolucao = resolverModelo(entrada.model);
    } catch {
      throw new AppError('INVALID_REQUEST', 'model é inválido.');
    }

    const cabecalhoSessao = request.headers['x-session-id'];
    const workflowRef = workflowRefOpenCode(
      typeof cabecalhoSessao === 'string' ? cabecalhoSessao : null,
      entrada.messages,
    );
    const dadosGuard = {
      projectId,
      capability: capacidade,
      workflowRef,
      originAppCode: 'OPENCODE' as const,
      unidadeNegocioRef: null,
      taskType: resolucao.taskType,
      budgetMode: resolucao.budgetMode,
      primaryErrorCode: null,
    };
    try {
      await withTenant(auth.tenantId, (tx) => verificarGuard(tx, auth.tenantId, dadosGuard));
    } catch (erro) {
      await auditarBloqueio(auth.tenantId, dadosGuard, erro);
      throw erro;
    }

    const chave = request.headers['idempotency-key'];
    const idempotencyKey = typeof chave === 'string'
      && chave.length >= 16 && chave.length <= 128
      ? chave
      : uuidv7();
    const respostaCore = await executarCapacidade({
      capability: capacidade,
      parameters: parametrosParaCore(entrada),
      idempotencyKey,
      traceId: request.traceId,
    });
    await withTenant(auth.tenantId, (tx) => registrarConsumo(tx, auth.tenantId, {
      projectId,
      capability: capacidade,
      idempotencyKey,
      resposta: respostaCore,
      workflowRef,
      originAppCode: dadosGuard.originAppCode,
      taskType: dadosGuard.taskType,
      attempt: 0,
      codigoControle: protocolo,
    }));

    reply.header('x-aidia-task-type', resolucao.taskType);
    reply.header('x-aidia-budget-mode', resolucao.budgetMode);
    reply.header('x-aidia-protocolo', protocolo);
    return respostaOpenAI(respostaCore, resolucao.alias);
  });

  /**
   * A5: teto mensal do cliente ativo. Nunca aceita tenant do corpo: a linha é
   * sempre a do token validado.
   */
  app.get(`${PREFIXO}/limites`, async (request) => {
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, async (tx) => ({
      limite: await obterLimite(tx, auth.tenantId),
      situacao: await calcularSituacaoTeto(tx, auth.tenantId),
    }));
  });

  app.put(`${PREFIXO}/limites`, async (request) => {
    const entrada = limiteCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => definirLimite(tx, auth.tenantId, {
      monthlyBudgetCents: entrada.monthly_budget_cents,
      alertPct: entrada.alert_pct,
      onLimitAction: entrada.on_limit_action,
    }));
  });

  /** A4: evals e drift por app + task, com qualidade informada pelo Core. */
  app.get(`${PREFIXO}/evals`, async (request) => {
    const { de, ate } = periodoQuery.parse(request.query);
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) =>
      painelEvals(tx, auth.tenantId, new Date(de), new Date(ate)));
  });

  /** Painel gerencial: somente linhas do tenant autenticado. */
  app.get(`${PREFIXO}/finops/semanal`, async (request) => {
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, (tx) => painelFinopsSemanal(tx, auth.tenantId));
  });

  /**
   * Protocolos de controle das ações. Somente leitura: o catálogo é estático,
   * não aceita tenant do cliente e não expõe segredo nem homologação editável.
   */
  app.get(`${PREFIXO}/protocolos`, async (request) => {
    const auth = exigirAuth(request);
    return withTenant(auth.tenantId, async () => ({
      primario: protocoloPrimario(),
      ativacao: POLITICA_ATIVACAO,
      protocolos: listarProtocolos(),
    }));
  });

  /**
   * Fail-closed absoluto: o bloqueio roda em onRequest, antes do preHandler de
   * autenticação e antes da leitura/validação do corpo. Nenhuma chamada ao Core,
   * nenhuma execução e nenhum estado.
   */
  app.post(`${PREFIXO}/capacidades/:codigo/executar`, {
    onRequest: async (request) => {
      exigirHomologacao((request.params as { codigo: string }).codigo);
    },
  }, async () => ({}));
}
