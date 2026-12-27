import type { HttpApp } from './http.js';
import { z, ZodError } from 'zod';
import {
  exigirHomologacao, modelosPublicados,
} from '../core/capacidades.js';
import {
  METADADO_PLANO_COTA, publicarResposta, responderManual,
} from '../core/conhecimento.js';
import { enviarRelatorio } from '../core/cliente.js';
import {
  exigirTextoSeguro, verificarEntrada, verificarSaida,
} from '../core/moderacao.js';
import { comTenant, travarChave } from '../db/client.js';
import {
  registrarAvaliacao, listarAvaliacoes,
} from '../domain/avaliacoes.js';
import {
  criarConversa, encerrarConversa, historico, listarConversas, obterConversa,
  obterConversaAberta,
} from '../domain/conversas.js';
import {
  cadastrarDocumento, listarDocumentos, selecionarDocumentos,
} from '../domain/contexto.js';
import { registrarMensagem } from '../domain/mensagens.js';
import {
  buscarNotificacao, registrarNotificacao,
} from '../domain/notificacoes.js';
import {
  definirPreferencia, listarPreferencias,
} from '../domain/preferencias.js';
import {
  processarPrivacidade, validarTipo,
} from '../domain/privacidade.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import {
  aprovarTemplate, criarTemplate, listarTemplates, renderizar, templateAprovado,
} from '../domain/templates.js';
import {
  AppError, envelopeErro, ehAppError,
} from '../errors.js';
import { conferirTenant, exigirAuth } from './middleware.js';

const PREFIXO = '/api/v1/erly';

const tenantCorpo = z.object({ tenant_id: z.uuid().optional() });
const conversaCorpo = tenantCorpo.extend({
  titulo: z.string().trim().min(2).max(120),
  retention_days: z.number().int().min(1).max(365).default(30),
});
const mensagemCorpo = tenantCorpo.extend({
  conteudo: z.string().trim().min(1).max(4096),
  documento_ids: z.array(z.uuid()).max(50).default([]),
  template_id: z.uuid().optional(),
  variaveis: z.record(z.string(), z.string()).default({}),
});
const documentoCorpo = tenantCorpo.extend({
  titulo: z.string().trim().min(2).max(120),
  trecho: z.string().trim().min(1).max(4000),
  origem: z.string().trim().min(2).max(200),
});
const templateCorpo = tenantCorpo.extend({
  code: z.string().trim().min(2).max(40).regex(/^[A-Z][A-Z0-9_-]*$/),
  version: z.number().int().min(1).max(1000),
  body: z.string().trim().min(1).max(8000),
  variables: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
const avaliacaoCorpo = tenantCorpo.extend({
  message_id: z.uuid(),
  nota: z.number().int().min(1).max(5),
  correcao: z.string().trim().max(2000).default(''),
  motivo: z.string().trim().min(3).max(500),
});
const preferenciaCorpo = tenantCorpo.extend({
  chave: z.string().trim().min(2).max(60).regex(/^[a-z][a-z0-9_]*$/),
  valor: z.string().trim().min(1).max(500),
});
const privacidadeCorpo = tenantCorpo.extend({
  tipo: z.enum(['anonimizar', 'excluir', 'exportar']),
});
const relatorioCorpo = tenantCorpo.extend({
  conversation_id: z.uuid(),
  recipient: z.email().max(254),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(4096),
  idempotency_key: z.string().min(16).max(128)
    .regex(/^[A-Za-z0-9._:-]+$/, 'A chave de idempotência deve usar apenas letras, dígitos, ponto, sublinhado, dois-pontos e hífen.'),
});
const avaliacaoQuery = z.object({ conversation_id: z.uuid() });

function erroNormalizado(erro: unknown, traceId: string): {
  statusCode: number;
  corpo: unknown;
} {
  if (ehAppError(erro)) {
    return { statusCode: erro.statusCode, corpo: envelopeErro(erro, traceId) };
  }
  if (erro instanceof ZodError) {
    const detalhes = {
      issues: erro.issues.map((issue) => ({ caminho: issue.path.join('.'), codigo: issue.code })),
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
  return {
    statusCode: 500,
    corpo: envelopeErro(new AppError('INTERNAL_ERROR'), traceId),
  };
}

export function instalarTratamentoErros(app: HttpApp): void {
  app.setErrorHandler((erro, request, reply) => {
    const { statusCode, corpo } = erroNormalizado(erro, request.traceId);
    void reply.code(statusCode).send(corpo);
  });
}

export async function rotasErly(app: HttpApp): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM ERLy' }));

  app.get(`${PREFIXO}/modelos`, async () => ({
    modelos: modelosPublicados(),
    situacao: 'sem_modelo_homologado',
    motivo: 'Modelo sem documentação oficial e homologação ERL não é apresentado como disponível.',
  }));

  app.post(`${PREFIXO}/conversas`, async (request, reply) => {
    const entrada = conversaCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    exigirTextoSeguro(entrada.titulo, 'titulo');
    const auth = exigirAuth(request);
    const conversa = await comTenant(auth.tenantId, (tx) => criarConversa(
      tx, auth.tenantId, auth.subjectId, entrada.titulo, entrada.retention_days,
    ));
    return reply.code(201).send(conversa);
  });

  app.get(`${PREFIXO}/metadado/plano-cota`, async () => METADADO_PLANO_COTA);

  app.get(`${PREFIXO}/conversas`, async (request) => {
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) => listarConversas(tx, auth.tenantId, auth.subjectId));
  });

  app.get(`${PREFIXO}/conversas/:id/historico`, async (request) => {
    const { id } = request.params as { id: string };
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, async (tx) => {
      const conversa = await obterConversa(tx, auth.tenantId, auth.subjectId, id);
      return historico(tx, auth.tenantId, conversa);
    });
  });

  app.post(`${PREFIXO}/conversas/:id/encerrar`, async (request) => {
    const { id } = request.params as { id: string };
    const entrada = tenantCorpo.parse(request.body ?? {});
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) => encerrarConversa(
      tx, auth.tenantId, auth.subjectId, id,
    ));
  });

  app.post(`${PREFIXO}/documentos`, async (request, reply) => {
    const entrada = documentoCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    exigirTextoSeguro(entrada.titulo, 'titulo');
    exigirTextoSeguro(entrada.trecho, 'trecho');
    exigirTextoSeguro(entrada.origem, 'origem');
    const auth = exigirAuth(request);
    const documento = await comTenant(auth.tenantId, (tx) => cadastrarDocumento(
      tx, auth.tenantId, entrada.titulo, entrada.trecho, entrada.origem,
    ));
    return reply.code(201).send(documento);
  });

  app.get(`${PREFIXO}/documentos`, async (request) => {
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) => listarDocumentos(tx, auth.tenantId));
  });

  app.post(`${PREFIXO}/templates`, async (request, reply) => {
    const entrada = templateCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    const template = await comTenant(auth.tenantId, (tx) => criarTemplate(
      tx, auth.tenantId, {
        code: entrada.code,
        version: entrada.version,
        body: entrada.body,
        variables: entrada.variables,
      },
    ));
    return reply.code(201).send(template);
  });

  app.get(`${PREFIXO}/templates`, async (request) => {
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) => listarTemplates(tx, auth.tenantId));
  });

  app.post(`${PREFIXO}/templates/:id/aprovar`, async (request) => {
    const { id } = request.params as { id: string };
    const entrada = tenantCorpo.parse(request.body ?? {});
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) => aprovarTemplate(tx, auth.tenantId, id));
  });

  app.post(`${PREFIXO}/conversas/:id/mensagens`, async (request) => {
    const { id } = request.params as { id: string };
    const entrada = mensagemCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);

    await comTenant(auth.tenantId, (tx) =>
      obterConversaAberta(tx, auth.tenantId, auth.subjectId, id));

    const verificacao = verificarEntrada(entrada.conteudo);
    if (verificacao.situacao === 'bloqueado') {
      throw new AppError('CONTEUDO_BLOQUEADO', verificacao.motivo ?? undefined, {
        categoria: verificacao.categoria,
      });
    }

    let conteudo = entrada.conteudo;
    let templateId: string | null = null;
    let templateVersion: number | null = null;
    if (entrada.template_id) {
      const template = await comTenant(auth.tenantId, (tx) =>
        templateAprovado(tx, auth.tenantId, entrada.template_id!));
      conteudo = renderizar(template, entrada.variaveis);
      templateId = template.id;
      templateVersion = template.version;
      exigirTextoSeguro(conteudo, 'conteudo_renderizado');
    }

    const contexto = await comTenant(auth.tenantId, (tx) => selecionarDocumentos(
      tx, auth.tenantId, id, entrada.documento_ids,
    ));

    const mensagem = await comTenant(auth.tenantId, (tx) => registrarMensagem(
      tx, auth.tenantId, {
        conversationId: id,
        role: 'user',
        content: conteudo,
        templateId,
        templateVersion,
        traceId: request.traceId,
      },
    ));

    const manual = responderManual(conteudo, contexto.map((item) => ({
      origem: item.origem, trecho: item.trecho,
    })));
    const bloqueada = verificarSaida(manual.texto).situacao === 'bloqueado';
    const publicada = publicarResposta(manual, bloqueada);

    const resposta = await comTenant(auth.tenantId, (tx) => registrarMensagem(
      tx, auth.tenantId, {
        conversationId: id,
        role: 'assistant',
        content: publicada.texto,
        moderation: bloqueada ? 'bloqueado' : 'aprovado',
        traceId: request.traceId,
      },
    ));

    return {
      conversa_id: id,
      mensagem_id: mensagem.id,
      resposta: {
        mensagem_id: resposta.id,
        texto: publicada.texto,
        fontes: publicada.fontes,
        modo: publicada.modo,
        situacao: publicada.situacao,
        capacidade_ia: 'ai.completion',
        situacao_ia: 'a_homologar',
      },
      contexto,
      trace_id: request.traceId,
    };
  });

  app.post(`${PREFIXO}/avaliacoes`, async (request, reply) => {
    const entrada = avaliacaoCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    exigirTextoSeguro(entrada.correcao, 'correcao');
    exigirTextoSeguro(entrada.motivo, 'motivo');
    const auth = exigirAuth(request);
    const avaliacao = await comTenant(auth.tenantId, (tx) => registrarAvaliacao(
      tx, auth.tenantId, {
        messageId: entrada.message_id,
        nota: entrada.nota,
        correcao: entrada.correcao,
        motivo: entrada.motivo,
      },
    ));
    return reply.code(201).send(avaliacao);
  });

  app.get(`${PREFIXO}/avaliacoes`, async (request) => {
    const { conversation_id } = avaliacaoQuery.parse(request.query);
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) => {
      return obterConversa(tx, auth.tenantId, auth.subjectId, conversation_id)
        .then(() => listarAvaliacoes(tx, auth.tenantId, conversation_id));
    });
  });

  app.get(`${PREFIXO}/preferencias`, async (request) => {
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) =>
      listarPreferencias(tx, auth.tenantId, auth.subjectId));
  });

  app.put(`${PREFIXO}/preferencias`, async (request) => {
    const entrada = preferenciaCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    exigirTextoSeguro(entrada.valor, 'valor');
    const auth = exigirAuth(request);
    return comTenant(auth.tenantId, (tx) => definirPreferencia(
      tx, auth.tenantId, auth.subjectId, entrada.chave, entrada.valor,
    ));
  });

  app.post(`${PREFIXO}/privacidade`, async (request) => {
    const entrada = privacidadeCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    const auth = exigirAuth(request);
    const tipo = validarTipo(entrada.tipo);
    return comTenant(auth.tenantId, (tx) => processarPrivacidade(
      tx, auth.tenantId, tipo, auth.subjectId,
    ));
  });

  app.post(`${PREFIXO}/relatorios`, async (request) => {
    const entrada = relatorioCorpo.parse(request.body);
    conferirTenant(request, entrada.tenant_id);
    exigirTextoSeguro(entrada.subject, 'subject');
    exigirTextoSeguro(entrada.message, 'message');
    const auth = exigirAuth(request);

    /**
     * Trava, busca e validação ficam na transação de tenant. O efeito externo
     * sai da transação: o outbox registra o evento antes da chamada ao Core,
     * que roda no mesmo request com a chave legada do fluxo.
     */
    const existente = await comTenant(auth.tenantId, async (tx) => {
      await travarChave(tx, `${auth.tenantId}:${entrada.idempotency_key}`);
      const registro = await buscarNotificacao(tx, auth.tenantId, entrada.idempotency_key);
      if (registro) return registro;

      await obterConversa(tx, auth.tenantId, auth.subjectId, entrada.conversation_id);
      return null;
    });
    if (existente) return { ...existente, reaproveitado: true };

    const envio = await publicarEmailComOutbox({
      tenantId: auth.tenantId,
      aggregateType: 'notificacoes',
      aggregateId: entrada.idempotency_key,
      recipient: entrada.recipient,
      subject: entrada.subject,
      message: entrada.message,
      traceId: request.traceId,
      idempotencyKey: entrada.idempotency_key,
    }, async (params) => {
      const enviado = await enviarRelatorio({
        recipient: params.recipient,
        subject: params.subject,
        message: params.message,
        chaveIdempotencia: params.idempotencyKey,
        traceId: params.traceId,
      });
      return {
        execution_id: enviado.resposta.execution_id,
        trace_id: enviado.resposta.trace_id,
        connector_version: enviado.resposta.connector_version,
      };
    });

    return comTenant(auth.tenantId, async (tx) => {
      await travarChave(tx, `${auth.tenantId}:${entrada.idempotency_key}`);
      const registro = await buscarNotificacao(tx, auth.tenantId, entrada.idempotency_key);
      if (registro) return { ...registro, reaproveitado: true };
      return registrarNotificacao(tx, auth.tenantId, {
        conversationId: entrada.conversation_id,
        recipient: entrada.recipient,
        subject: entrada.subject,
        executionId: envio.execution_id,
        idempotencyKey: entrada.idempotency_key,
        traceId: request.traceId,
      });
    });
  });

  /**
   * Fail-closed absoluto: o bloqueio roda em onRequest, antes da autenticação e
   * antes da leitura do corpo. Nenhum Core, execução, gravação ou estado.
   */
  app.post(`${PREFIXO}/capacidades/:codigo/executar`, {
    onRequest: async (request) => {
      exigirHomologacao((request.params as { codigo: string }).codigo);
    },
  }, async () => ({}));
}
