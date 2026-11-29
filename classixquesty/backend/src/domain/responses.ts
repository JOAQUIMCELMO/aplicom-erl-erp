import { createHash } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  questions, responseEvents, responses, type RespostaAnswer,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { buscarFormulario, registrarEventoFormulario } from './forms.js';

export interface NovaResposta {
  participantKey: string;
  consent: boolean;
  answers: RespostaAnswer[];
  origin?: string;
}

export interface RespostaExibida {
  id: string;
  formId: string;
  anonymous: boolean;
  consent: boolean;
  participantKey: string | null;
  answers: RespostaAnswer[];
  createdAt: Date;
}

export const MINIMO_AMOSTRAL = 5;

function hashParticipante(valor: string): string {
  return createHash('sha256').update(valor).digest('hex');
}

function valorPreenchido(valor: string | number | string[]): boolean {
  if (Array.isArray(valor)) return valor.length > 0;
  if (typeof valor === 'string') return valor.trim().length > 0;
  return Number.isFinite(valor);
}

function valoresDaResposta(valor: string | number | string[]): string[] {
  if (Array.isArray(valor)) return valor.map((item) => String(item));
  return [String(valor)];
}

async function buscarResposta(
  tx: TenantDb,
  tenantId: string,
  responseId: string,
) {
  const [resposta] = await tx.select().from(responses)
    .where(and(eq(responses.tenantId, tenantId), eq(responses.id, responseId)))
    .limit(1);
  if (!resposta) throw new AppError('NOT_FOUND', 'Resposta não encontrada.');
  return resposta;
}

/** Nenhum dado de participante, e-mail ou IP é devolvido em resposta anônima. */
function visaResposta(
  resposta: typeof responses.$inferSelect,
  exibirChave: boolean,
): RespostaExibida {
  return {
    id: resposta.id,
    formId: resposta.formId,
    anonymous: resposta.anonymous,
    consent: resposta.consent,
    participantKey: resposta.anonymous || !exibirChave
      ? '[anonimo]'
      : resposta.participantKey,
    answers: resposta.answers,
    createdAt: resposta.createdAt,
  };
}

export async function submeterResposta(
  tx: TenantDb,
  tenantId: string,
  formId: string,
  input: NovaResposta,
) {
  const form = await buscarFormulario(tx, tenantId, formId);
  if (form.status !== 'published') {
    throw new AppError(
      'INVALID_REQUEST',
      'Somente é possível responder a um formulário publicado.',
    );
  }
  if (form.closesAt.getTime() <= Date.now()) {
    throw new AppError('INVALID_REQUEST', 'O prazo deste formulário já encerrou.');
  }
  if (form.consentRequired && input.consent !== true) {
    throw new AppError(
      'INVALID_REQUEST',
      'Este formulário exige consentimento para registrar a resposta.',
    );
  }

  const perguntas = await tx.select().from(questions)
    .where(and(
      eq(questions.tenantId, tenantId),
      eq(questions.formId, formId),
      eq(questions.version, form.version),
    ));
  const porChave = new Map(perguntas.map((pergunta) => [pergunta.key, pergunta]));

  const chavesVistas = new Set<string>();
  for (const resposta of input.answers) {
    const pergunta = porChave.get(resposta.key);
    if (!pergunta) {
      throw new AppError(
        'INVALID_REQUEST',
        `A pergunta ${resposta.key} não existe neste formulário.`,
      );
    }
    if (chavesVistas.has(resposta.key)) {
      throw new AppError(
        'INVALID_REQUEST',
        `A pergunta ${resposta.key} foi respondida mais de uma vez.`,
      );
    }
    chavesVistas.add(resposta.key);
    if (!valorPreenchido(resposta.value)) {
      throw new AppError(
        'INVALID_REQUEST',
        `A resposta da pergunta ${resposta.key} está vazia.`,
      );
    }
    if (pergunta.type === 'text' && typeof resposta.value !== 'string') {
      throw new AppError('INVALID_REQUEST', `A pergunta ${resposta.key} exige texto.`);
    }
    if (pergunta.type === 'scale'
      && (typeof resposta.value !== 'number' || !Number.isFinite(resposta.value))) {
      throw new AppError('INVALID_REQUEST', `A pergunta ${resposta.key} exige uma nota numérica.`);
    }
    if ((pergunta.type === 'single_choice' || pergunta.type === 'multiple_choice')
      && pergunta.options.length > 0) {
      const permitidas = new Set(pergunta.options);
      if (valoresDaResposta(resposta.value).some((valor) => !permitidas.has(valor))) {
        throw new AppError(
          'INVALID_REQUEST',
          `A resposta da pergunta ${resposta.key} não é uma opção válida.`,
        );
      }
    }
    if (pergunta.type === 'single_choice' && Array.isArray(resposta.value)) {
      throw new AppError(
        'INVALID_REQUEST',
        `A pergunta ${resposta.key} aceita apenas uma opção.`,
      );
    }
    if (pergunta.type === 'multiple_choice' && !Array.isArray(resposta.value)) {
      throw new AppError(
        'INVALID_REQUEST',
        `A pergunta ${resposta.key} aceita várias opções.`,
      );
    }
  }

  for (const pergunta of perguntas) {
    if (pergunta.required && !chavesVistas.has(pergunta.key)) {
      throw new AppError(
        'INVALID_REQUEST',
        `A pergunta obrigatória ${pergunta.key} não foi respondida.`,
      );
    }
  }

  const chaveArmazenada = form.anonymous
    ? hashParticipante(input.participantKey)
    : input.participantKey;
  const condicao = and(
    eq(responses.tenantId, tenantId),
    eq(responses.formId, formId),
    eq(responses.participantKey, chaveArmazenada),
  );
  const [duplicata] = await tx.select().from(responses).where(condicao).limit(1);
  if (duplicata) {
    throw new AppError(
      'IDEMPOTENCY_CONFLICT',
      'Este participante já respondeu a este formulário.',
    );
  }

  const [criada] = await tx.insert(responses).values({
    id: uuidv7(),
    tenantId,
    formId,
    participantKey: chaveArmazenada,
    anonymous: form.anonymous,
    consent: input.consent,
    answers: input.answers,
    origin: input.origin ?? null,
  }).onConflictDoNothing().returning();
  if (!criada) {
    throw new AppError(
      'IDEMPOTENCY_CONFLICT',
      'Este participante já respondeu a este formulário.',
    );
  }

  return {
    id: criada.id,
    formId: criada.formId,
    anonymous: criada.anonymous,
    consent: criada.consent,
    answers: criada.answers,
    createdAt: criada.createdAt,
  };
}

export async function listarRespostas(
  tx: TenantDb,
  tenantId: string,
  formId: string,
) {
  await buscarFormulario(tx, tenantId, formId);
  const registros = await tx.select().from(responses)
    .where(and(eq(responses.tenantId, tenantId), eq(responses.formId, formId)))
    .orderBy(asc(responses.createdAt), asc(responses.id));
  return registros.map((resposta) => visaResposta(resposta, true));
}

export async function anonimizarResposta(
  tx: TenantDb,
  tenantId: string,
  responseId: string,
  actor: string,
) {
  const resposta = await buscarResposta(tx, tenantId, responseId);
  const [atualizada] = await tx.update(responses).set({
    // Valor único e opaco: nunca devolvido, nunca identificável.
    participantKey: `anonimizado:${uuidv7()}`,
    anonymous: true,
    consent: false,
    origin: null,
  }).where(and(eq(responses.tenantId, tenantId), eq(responses.id, responseId)))
    .returning();
  if (!atualizada) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível anonimizar a resposta.');
  }

  await tx.insert(responseEvents).values({
    id: uuidv7(),
    tenantId,
    responseId,
    type: 'anonymized',
    actor,
  });

  return {
    id: atualizada.id,
    anonymous: true as const,
    participantKey: '[anonimo]',
    consent: false,
    createdAt: resposta.createdAt,
  };
}

export async function excluirResposta(
  tx: TenantDb,
  tenantId: string,
  responseId: string,
  actor: string,
  politica: 'delete' | 'anonymize',
) {
  const resposta = await buscarResposta(tx, tenantId, responseId);
  if (politica === 'delete') {
    await tx.delete(responses).where(and(
      eq(responses.tenantId, tenantId),
      eq(responses.id, responseId),
    ));
  } else {
    await anonimizarResposta(tx, tenantId, responseId, actor);
  }
  await registrarEventoFormulario(
    tx, tenantId, resposta.formId, 'response_excluded', actor,
  );
  return { excluida: true as const, politica, id: responseId };
}

export async function gerarRelatorio(
  tx: TenantDb,
  tenantId: string,
  formId: string,
) {
  await buscarFormulario(tx, tenantId, formId);
  const perguntas = await tx.select().from(questions)
    .where(and(
      eq(questions.tenantId, tenantId),
      eq(questions.formId, formId),
    ))
    .orderBy(asc(questions.position), asc(questions.createdAt));
  const registros = await tx.select({ answers: responses.answers })
    .from(responses)
    .where(and(eq(responses.tenantId, tenantId), eq(responses.formId, formId)));
  const total = registros.length;

  const porPergunta = perguntas.map((pergunta) => {
    const distribuicao: Record<string, number> = {};
    let contagem = 0;
    for (const registro of registros) {
      const resposta = registro.answers.find((item) => item.key === pergunta.key);
      if (!resposta) continue;
      contagem += 1;
      for (const valor of valoresDaResposta(resposta.value)) {
        distribuicao[valor] = (distribuicao[valor] ?? 0) + 1;
      }
    }
    if (total < MINIMO_AMOSTRAL) {
      return {
        key: pergunta.key,
        label: pergunta.label,
        type: pergunta.type,
        contagem,
        distribuicao: null,
        motivo: 'amostra_insuficiente' as const,
      };
    }
    return {
      key: pergunta.key,
      label: pergunta.label,
      type: pergunta.type,
      contagem,
      distribuicao,
    };
  });

  return { total, porPergunta, minimoAmostral: MINIMO_AMOSTRAL };
}
