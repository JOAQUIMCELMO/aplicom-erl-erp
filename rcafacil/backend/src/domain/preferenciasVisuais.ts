/**
 * Resolução da preferência visual do COLOR STUDIO no RCAFácil.
 *
 * O Vision não guarda estado: aqui ficam as escolhas por aplicativo, empresa e
 * usuário. A precedência é aplicativo > empresa > usuário > padrão oficial.
 * tenant_id, app_id e subject_id vêm do token — nunca do corpo da requisição.
 */
import { and, eq, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { RcafacilAuth } from '../auth/token.js';
import { config } from '../config.js';
import type { TenantDb } from '../db/client.js';
import { visualPreferences } from '../db/schema.js';
import { AppError } from '../errors.js';
import { ambienteVisualValido } from './paletasPersonalizadas.js';

export type EscopoVisual = 'aplicativo' | 'empresa' | 'usuario';
export type ModoVisual = 'claro' | 'escuro';
export type EscopoPermitido = 'aplicativo' | 'usuario';

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: ModoVisual;
  origem: EscopoVisual | 'padrao';
  escopoEscrita: EscopoPermitido;
}

export interface EntradaPreferenciaVisual {
  ambiente: string | null;
  modo: ModoVisual;
}

const PRECEDENCIA: readonly EscopoVisual[] = ['aplicativo', 'empresa', 'usuario'];

function escopoDeEscrita(auth: RcafacilAuth): EscopoPermitido {
  if (auth.subjectType === 'app') return 'aplicativo';
  if (auth.subjectType === 'user') return 'usuario';
  throw new AppError('UNAUTHORIZED', 'Sujeito sem permissão para alterar a preferência visual.');
}

function subjectDoEscopo(auth: RcafacilAuth, escopo: EscopoVisual): string {
  return escopo === 'usuario' ? auth.subjectId : auth.tenantId;
}

export async function resolverPreferenciaVisual(
  tx: TenantDb,
  auth: RcafacilAuth,
): Promise<PreferenciaVisual> {
  const registros = await tx
    .select({
      escopo: visualPreferences.escopo,
      subjectId: visualPreferences.subjectId,
      chave: visualPreferences.chave,
      valor: visualPreferences.valor,
    })
    .from(visualPreferences)
    .where(and(
      eq(visualPreferences.tenantId, auth.tenantId),
      eq(visualPreferences.appId, config.appCode),
    ));

  const elegiveis = registros.filter((registro) => (
    registro.escopo !== 'usuario'
    || (auth.subjectType === 'user' && registro.subjectId === auth.subjectId)
  ));

  for (const escopo of PRECEDENCIA) {
    const ambiente = elegiveis.find(
      (registro) => registro.escopo === escopo && registro.chave === 'ambiente',
    );
    if (!ambiente) continue;
    const modo = elegiveis.find(
      (registro) => registro.escopo === escopo && registro.chave === 'modo',
    );
    return {
      ambiente: ambiente.valor,
      modo: modo?.valor === 'escuro' ? 'escuro' : 'claro',
      origem: escopo,
      escopoEscrita: escopoDeEscrita(auth),
    };
  }

  return {
    ambiente: null,
    modo: 'claro',
    origem: 'padrao',
    escopoEscrita: escopoDeEscrita(auth),
  };
}

export async function salvarPreferenciaVisual(
  tx: TenantDb,
  auth: RcafacilAuth,
  entrada: EntradaPreferenciaVisual,
): Promise<PreferenciaVisual> {
  if (!ambienteVisualValido(entrada.ambiente)) {
    throw new AppError('INVALID_REQUEST', 'Ambiente visual não homologado.');
  }
  const escopo = escopoDeEscrita(auth);
  const subjectId = subjectDoEscopo(auth, escopo);
  const filtro = and(
    eq(visualPreferences.tenantId, auth.tenantId),
    eq(visualPreferences.appId, config.appCode),
    eq(visualPreferences.escopo, escopo),
    eq(visualPreferences.subjectId, subjectId),
  );

  if (entrada.ambiente === null) {
    await tx.delete(visualPreferences).where(filtro);
  } else {
    const agora = new Date();
    await tx.insert(visualPreferences).values([
      {
        id: uuidv7(), tenantId: auth.tenantId, escopo, appId: config.appCode,
        subjectId, chave: 'ambiente', valor: entrada.ambiente,
        createdAt: agora, updatedAt: agora,
      },
      {
        id: uuidv7(), tenantId: auth.tenantId, escopo, appId: config.appCode,
        subjectId, chave: 'modo', valor: entrada.modo,
        createdAt: agora, updatedAt: agora,
      },
    ]).onConflictDoUpdate({
      target: [
        visualPreferences.tenantId,
        visualPreferences.escopo,
        visualPreferences.subjectId,
        visualPreferences.chave,
      ],
      set: { valor: sql`excluded.valor`, updatedAt: sql`now()` },
    });
  }

  return resolverPreferenciaVisual(tx, auth);
}
