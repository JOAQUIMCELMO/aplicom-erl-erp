import type { ManifestoEvento } from '../tipos.js';
import { manifestoEvento as email } from './email.js';
import { manifestoEvento as execucaoConcluida } from './execucao-concluida.js';

/** Catálogo ordenado de eventos de outbox declarados (ME). */
export const MANIFESTOS_EVENTOS: readonly ManifestoEvento[] = [
  email,
  execucaoConcluida,
] as const;

export function obterManifestoEvento(codigo: string): ManifestoEvento | undefined {
  return MANIFESTOS_EVENTOS.find((evento) => evento.codigo === codigo);
}
