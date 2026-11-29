import { createHash } from 'node:crypto';
import { Ajv, type ErrorObject, type ValidateFunction } from 'ajv';

/** UM-021: execução síncrona com limite entre 1 ms e 15 s. */
export const TIMEOUT_MIN_MS = 1;
export const TIMEOUT_MAX_MS = 15_000;

export function timeoutValido(valor: unknown): valor is number {
  return typeof valor === 'number'
    && Number.isInteger(valor)
    && valor >= TIMEOUT_MIN_MS
    && valor <= TIMEOUT_MAX_MS;
}

/** UM-018: serialização estável — a mesma semântica produz o mesmo hash. */
export function stableStringify(valor: unknown): string {
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor);
  if (Array.isArray(valor)) return `[${valor.map(stableStringify).join(',')}]`;
  const objeto = valor as Record<string, unknown>;
  return `{${Object.keys(objeto)
    .sort()
    .map((chave) => `${JSON.stringify(chave)}:${stableStringify(objeto[chave])}`)
    .join(',')}}`;
}

export function hashRequest(valor: unknown): string {
  return createHash('sha256').update(stableStringify(valor)).digest('hex');
}

export interface ErroParametro {
  campo: string;
  regra: string;
}

export interface ResultadoValidacao {
  valido: boolean;
  erros: ErroParametro[];
}

const ajv = new Ajv({ allErrors: true, strict: false });

function campoDoErro(erro: ErrorObject): string {
  if (erro.instancePath) return erro.instancePath;
  const faltando = (erro.params as { missingProperty?: string }).missingProperty;
  return faltando ? `/${faltando}` : '/';
}

/**
 * UM-019: validação com Ajv depois da política. O schema vem do catálogo
 * administrado pela E R L; schema inválido é erro de configuração, nunca do chamador.
 */
export function validarParametros(
  schema: Record<string, unknown>,
  parameters: Record<string, unknown>,
): ResultadoValidacao {
  let validar: ValidateFunction;
  try {
    validar = ajv.compile(schema);
  } catch {
    return { valido: false, erros: [{ campo: '/', regra: 'schema_invalido' }] };
  }

  if (validar(parameters)) return { valido: true, erros: [] };

  return {
    valido: false,
    erros: (validar.errors ?? []).map((erro) => ({
      campo: campoDoErro(erro),
      regra: erro.keyword,
    })),
  };
}

/** UM-008: a versão publicada no catálogo é a autoridade do deployment. */
export function versaoCoerente(recebida: string, publicada: string): boolean {
  return recebida === publicada;
}

/** UM-004: efeito colateral sai do caminho síncrono pelo outbox. */
export const ESTADOS_OUTBOX = ['pending', 'processing', 'published', 'dead'] as const;
export type EstadoOutbox = (typeof ESTADOS_OUTBOX)[number];

export function estadoOutboxValido(estado: string): estado is EstadoOutbox {
  return (ESTADOS_OUTBOX as readonly string[]).includes(estado);
}
