import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { patients } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface PacienteResposta {
  id: string;
  code: string;
  fullName: string;
  birthDate: string | null;
  contact: string | null;
  active: boolean;
  createdAt: Date;
}

export interface CriarPacienteInput {
  code: string;
  fullName: string;
  birthDate?: string | null;
  contact?: string | null;
}

function conflitoDeCodigo(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null && (erro as { code?: string }).code === '23505';
}

export function normalizarNome(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ');
}

export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase();
}

export function validarDataNascimento(valor: string | null | undefined): string | null {
  if (valor === undefined || valor === null || valor.trim() === '') return null;
  const texto = valor.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    throw new AppError('INVALID_REQUEST', 'A data de nascimento deve estar no formato AAAA-MM-DD.');
  }
  const data = new Date(`${texto}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== texto) {
    throw new AppError('INVALID_REQUEST', 'A data de nascimento informada é inválida.');
  }
  return texto;
}

export function validarContato(contato: string | null | undefined): string | null {
  if (contato === undefined || contato === null || contato.trim() === '') return null;
  const texto = contato.trim();
  if (texto.length > 160) throw new AppError('INVALID_REQUEST', 'O contato informado é muito longo.');
  return texto;
}

function mapearPaciente(linha: typeof patients.$inferSelect): PacienteResposta {
  return {
    id: linha.id,
    code: linha.code,
    fullName: linha.fullName,
    birthDate: linha.birthDate,
    contact: linha.contact,
    active: linha.active,
    createdAt: linha.createdAt,
  };
}

export async function listarPacientes(tenantId: string): Promise<PacienteResposta[]> {
  return withTenant(tenantId, async (tx) => {
    const linhas = await tx.select().from(patients)
      .where(eq(patients.tenantId, tenantId))
      .orderBy(asc(patients.fullName), asc(patients.code));
    return linhas.map(mapearPaciente);
  });
}

export async function buscarPaciente(tx: TenantDb, tenantId: string, pacienteId: string) {
  const [linha] = await tx.select().from(patients).where(and(
    eq(patients.tenantId, tenantId), eq(patients.id, pacienteId),
  )).limit(1);
  if (!linha) throw new AppError('NOT_FOUND', 'Paciente não encontrado neste tenant.');
  return linha;
}

export async function criarPaciente(
  tenantId: string, input: CriarPacienteInput,
): Promise<PacienteResposta> {
  const code = normalizarCodigo(input.code);
  const fullName = normalizarNome(input.fullName);
  if (code.length < 1 || code.length > 40) {
    throw new AppError('INVALID_REQUEST', 'O código do paciente é obrigatório.');
  }
  if (fullName.length < 2 || fullName.length > 160) {
    throw new AppError('INVALID_REQUEST', 'O nome do paciente é obrigatório.');
  }
  const birthDate = validarDataNascimento(input.birthDate);
  const contact = validarContato(input.contact);

  try {
    return await withTenant(tenantId, async (tx) => {
      const [criado] = await tx.insert(patients).values({
        id: uuidv7(), tenantId, code, fullName, birthDate, contact, active: true,
      }).returning();
      if (!criado) throw new AppError('INTERNAL_ERROR');
      return mapearPaciente(criado);
    });
  } catch (erro) {
    if (conflitoDeCodigo(erro)) {
      throw new AppError('CODE_CONFLICT', 'Já existe um paciente com este código neste tenant.');
    }
    throw erro;
  }
}
