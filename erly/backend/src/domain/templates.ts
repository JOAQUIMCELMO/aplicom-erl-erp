import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { BancoTenant } from '../db/client.js';
import { templates } from '../db/schema.js';
import { verificarTexto } from '../core/moderacao.js';
import { AppError } from '../errors.js';

export interface EntradaTemplate {
  code: string;
  version: number;
  body: string;
  variables: string[];
}

type RegistroTemplate = typeof templates.$inferSelect;

export interface Template {
  id: string;
  code: string;
  version: number;
  body: string;
  variables: string[];
  status: string;
}

function mapear(registro: RegistroTemplate): Template {
  return {
    id: registro.id,
    code: registro.code,
    version: registro.version,
    body: registro.body,
    variables: registro.variables,
    status: registro.status,
  };
}

function invalido(motivo: string): never {
  throw new AppError('TEMPLATE_INVALIDO', undefined, { motivo });
}

/** Variáveis explícitas: o corpo só pode usar o que foi declarado, e vice-versa. */
export function validarEntrada(entrada: EntradaTemplate): void {
  if (!/^[A-Z][A-Z0-9_-]{1,39}$/.test(entrada.code)) invalido('Código de template inválido.');
  if (!Number.isInteger(entrada.version) || entrada.version < 1 || entrada.version > 1000) {
    invalido('Versão deve ser inteira entre 1 e 1000.');
  }
  if (entrada.body.length < 1 || entrada.body.length > 8000) invalido('Texto fora do tamanho permitido.');
  if (verificarTexto(entrada.body).situacao === 'bloqueado') invalido('Texto contém segredo ou instrução proibida.');

  const declaradas = entrada.variables.map((variavel) => variavel.trim().toLowerCase());
  if (declaradas.length !== new Set(declaradas).size) invalido('Variável declarada mais de uma vez.');
  if (declaradas.some((variavel) => !/^[a-z][a-z0-9_]{0,39}$/.test(variavel))) {
    invalido('Nome de variável inválido.');
  }

  const usadas = [...entrada.body.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)]
    .map((achado) => achado[1]!.toLowerCase());
  if (usadas.some((variavel) => !declaradas.includes(variavel))) {
    invalido('O corpo usa variável não declarada.');
  }
  if (declaradas.some((variavel) => !usadas.includes(variavel))) {
    invalido('Há variável declarada que não é usada no corpo.');
  }
}

export async function criarTemplate(
  tx: BancoTenant,
  tenantId: string,
  entrada: EntradaTemplate,
): Promise<Template> {
  validarEntrada(entrada);
  const existentes = await tx.select({ id: templates.id }).from(templates)
    .where(and(
      eq(templates.tenantId, tenantId),
      eq(templates.code, entrada.code),
      eq(templates.version, entrada.version),
    ))
    .limit(1);
  if (existentes.length > 0) {
    throw new AppError('CODE_CONFLICT', 'Esta versão de template já existe para a empresa.');
  }
  const [registro] = await tx.insert(templates).values({
    id: uuidv7(),
    tenantId,
    code: entrada.code,
    version: entrada.version,
    body: entrada.body,
    variables: entrada.variables.map((variavel) => variavel.trim().toLowerCase()),
    status: 'rascunho',
  }).returning();
  return mapear(registro!);
}

export async function listarTemplates(tx: BancoTenant, tenantId: string): Promise<Template[]> {
  const registros = await tx.select().from(templates).where(eq(templates.tenantId, tenantId));
  return registros.map(mapear);
}

export async function aprovarTemplate(
  tx: BancoTenant,
  tenantId: string,
  id: string,
): Promise<Template> {
  const [atual] = await tx.select().from(templates)
    .where(and(eq(templates.tenantId, tenantId), eq(templates.id, id)))
    .limit(1);
  if (!atual) throw new AppError('NOT_FOUND', 'Template não encontrado.');
  if (atual.status === 'aprovado') throw new AppError('INVALID_STATE', 'Template já aprovado.');
  validarEntrada({
    code: atual.code, version: atual.version, body: atual.body, variables: atual.variables,
  });
  const [registro] = await tx.update(templates)
    .set({ status: 'aprovado', updatedAt: new Date() })
    .where(and(eq(templates.tenantId, tenantId), eq(templates.id, id)))
    .returning();
  return mapear(registro!);
}

export async function templateAprovado(
  tx: BancoTenant,
  tenantId: string,
  id: string,
): Promise<Template> {
  const [registro] = await tx.select().from(templates)
    .where(and(eq(templates.tenantId, tenantId), eq(templates.id, id)))
    .limit(1);
  if (!registro || registro.status !== 'aprovado') {
    throw new AppError('INVALID_STATE', 'Somente template aprovado pode ser usado na conversa.');
  }
  return mapear(registro);
}

export function renderizar(template: Template, valores: Record<string, string>): string {
  const chaves = Object.keys(valores).sort();
  const esperadas = [...template.variables].sort();
  if (chaves.length !== esperadas.length || chaves.some((chave, indice) => chave !== esperadas[indice])) {
    invalido('As variáveis informadas não correspondem às declaradas.');
  }
  for (const [chave, valor] of Object.entries(valores)) {
    if (typeof valor !== 'string' || valor.length === 0 || valor.length > 2000) {
      invalido(`Valor inválido para a variável ${chave}.`);
    }
    if (verificarTexto(valor).situacao === 'bloqueado') {
      invalido(`Valor da variável ${chave} viola a política local.`);
    }
  }
  const renderizado = template.body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_todo, nome: string) => {
    const valor = valores[nome.toLowerCase()] ?? '';
    return valor.replace(/[{}]/g, '');
  });
  if (verificarTexto(renderizado).situacao === 'bloqueado') invalido('Texto renderizado viola a política local.');
  return renderizado;
}
