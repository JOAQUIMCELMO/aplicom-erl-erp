import { and, eq, inArray } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import {
  avaliacoes, conversas, eventosPrivacidade, mensagens, notificacoes, preferencias,
} from '../db/schema.js';
import { AppError } from '../errors.js';

/** Nenhum evento de privacidade retém o identificador da pessoa. */
const SUJEITO_ANONIMO = '00000000-0000-4000-8000-000000000000';

export type TipoPrivacidade = 'anonimizar' | 'excluir' | 'exportar';

export interface ResultadoPrivacidade {
  tipo: TipoPrivacidade;
  registros: number;
  dados?: {
    conversas: typeof conversas.$inferSelect[];
    mensagens: typeof mensagens.$inferSelect[];
    avaliacoes: typeof avaliacoes.$inferSelect[];
  };
}

async function registrarEvento(
  tx: BancoTenant,
  tenantId: string,
  tipo: TipoPrivacidade,
  detalhes: Record<string, unknown>,
): Promise<void> {
  await tx.insert(eventosPrivacidade).values({
    id: uuidv7(),
    tenantId,
    subjectId: SUJEITO_ANONIMO,
    tipo,
    detalhes,
  });
}

/** Preferências não pertencem a uma conversa e precisam ser anonimizadas à parte. */
async function anonimizarPreferencias(
  tx: BancoTenant,
  tenantId: string,
  subjectId: string,
): Promise<void> {
  await tx.update(preferencias)
    .set({ subjectId: SUJEITO_ANONIMO, updatedAt: new Date() })
    .where(and(eq(preferencias.tenantId, tenantId), eq(preferencias.subjectId, subjectId)));
}

/** RF-ERL-008: exclusão e anonimização conforme solicitação registrada. */
export async function processarPrivacidade(
  tx: BancoTenant,
  tenantId: string,
  tipo: TipoPrivacidade,
  subjectId: string,
): Promise<ResultadoPrivacidade> {
  const selecionadas = await tx.select().from(conversas)
    .where(and(eq(conversas.tenantId, tenantId), eq(conversas.subjectId, subjectId)));
  const ids = selecionadas.map((conversa) => conversa.id);

  if (tipo === 'excluir') {
    await anonimizarPreferencias(tx, tenantId, subjectId);
    if (ids.length > 0) {
      await tx.delete(conversas)
        .where(and(eq(conversas.tenantId, tenantId), inArray(conversas.id, ids)));
    }
    await registrarEvento(tx, tenantId, tipo, { registros: ids.length });
    return { tipo, registros: ids.length };
  }

  if (ids.length === 0) {
    await registrarEvento(tx, tenantId, tipo, { registros: 0 });
    return { tipo, registros: 0 };
  }

  const mensagensDaPessoa = await tx.select().from(mensagens)
    .where(and(eq(mensagens.tenantId, tenantId), inArray(mensagens.conversationId, ids)));

  if (tipo === 'anonimizar') {
    await anonimizarPreferencias(tx, tenantId, subjectId);
    await tx.update(notificacoes)
      .set({ recipient: '[anonimizado]', subject: '[anonimizado]' })
      .where(and(eq(notificacoes.tenantId, tenantId), inArray(notificacoes.conversationId, ids)));
    const idsMensagens = mensagensDaPessoa.map((mensagem) => mensagem.id);
    if (idsMensagens.length > 0) {
      await tx.delete(avaliacoes)
        .where(and(eq(avaliacoes.tenantId, tenantId), inArray(avaliacoes.messageId, idsMensagens)));
      await tx.update(mensagens)
        .set({ content: '[anonimizado]', traceId: null, executionId: null })
        .where(and(eq(mensagens.tenantId, tenantId), inArray(mensagens.id, idsMensagens)));
    }
    await tx.update(conversas)
      .set({ subjectId: SUJEITO_ANONIMO, titulo: '[anonimizado]', updatedAt: new Date() })
      .where(and(eq(conversas.tenantId, tenantId), inArray(conversas.id, ids)));
    await registrarEvento(tx, tenantId, tipo, { registros: ids.length });
    return { tipo, registros: ids.length };
  }

  const idsMensagens = mensagensDaPessoa.map((mensagem) => mensagem.id);
  const avaliacoesDaPessoa = idsMensagens.length > 0
    ? await tx.select().from(avaliacoes)
      .where(and(eq(avaliacoes.tenantId, tenantId), inArray(avaliacoes.messageId, idsMensagens)))
    : [];
  await registrarEvento(tx, tenantId, tipo, { registros: ids.length });
  return {
    tipo,
    registros: ids.length,
    dados: {
      conversas: selecionadas,
      mensagens: mensagensDaPessoa,
      avaliacoes: avaliacoesDaPessoa,
    },
  };
}

export function validarTipo(valor: string): TipoPrivacidade {
  if (valor !== 'anonimizar' && valor !== 'excluir' && valor !== 'exportar') {
    throw new AppError('INVALID_REQUEST', 'Tipo de solicitação de privacidade desconhecido.');
  }
  return valor;
}
