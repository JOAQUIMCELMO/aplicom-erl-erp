import { and, eq, inArray } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import { documentos, selecoes } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface Documento {
  id: string;
  titulo: string;
  trecho: string;
  origem: string;
}

export interface OrigemSelecionada {
  documentId: string;
  origem: string;
  trecho: string;
}

export async function cadastrarDocumento(
  tx: BancoTenant,
  tenantId: string,
  titulo: string,
  trecho: string,
  origem: string,
): Promise<Documento> {
  const [registro] = await tx.insert(documentos).values({
    id: uuidv7(), tenantId, titulo, trecho, origem,
  }).returning();
  return {
    id: registro!.id,
    titulo: registro!.titulo,
    trecho: registro!.trecho,
    origem: registro!.origem,
  };
}

export async function listarDocumentos(tx: BancoTenant, tenantId: string): Promise<Documento[]> {
  const registros = await tx.select().from(documentos).where(eq(documentos.tenantId, tenantId));
  return registros.map((registro) => ({
    id: registro.id, titulo: registro.titulo, trecho: registro.trecho, origem: registro.origem,
  }));
}

/**
 * CA-ERL-001: nenhum documento de outro tenant entra no contexto. A consulta
 * filtra por tenant E o número de registros precisa coincidir com o pedido.
 */
export async function selecionarDocumentos(
  tx: BancoTenant,
  tenantId: string,
  conversationId: string,
  documentIds: string[],
): Promise<OrigemSelecionada[]> {
  if (documentIds.length === 0) return [];
  const unicos = [...new Set(documentIds)];
  const encontrados = await tx.select().from(documentos)
    .where(and(eq(documentos.tenantId, tenantId), inArray(documentos.id, unicos)));
  if (encontrados.length !== unicos.length) {
    throw new AppError(
      'CONTEXTO_ALHEIO',
      'Um documento selecionado não pertence ao tenant autenticado. Nenhum contexto foi montado.',
      { solicitados: unicos.length, autorizados: encontrados.length },
    );
  }
  const origens = encontrados.map((documento) => ({
    documentId: documento.id,
    origem: documento.origem,
    trecho: documento.trecho,
  }));
  await tx.insert(selecoes).values(origens.map((origem) => ({
    id: uuidv7(), tenantId, conversationId,
    documentId: origem.documentId, origem: origem.origem,
  })));
  return origens;
}
