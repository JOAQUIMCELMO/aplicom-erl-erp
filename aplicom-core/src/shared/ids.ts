import { uuidv7 } from 'uuidv7';

/** Identificadores UUIDv7, ordenáveis por tempo (decisão do DDL). */
export function newId(): string {
  return uuidv7();
}

export function newTraceId(): string {
  return uuidv7();
}
