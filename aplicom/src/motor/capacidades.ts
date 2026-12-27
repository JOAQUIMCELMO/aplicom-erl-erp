import { MANIFESTOS_FERRAMENTAS } from './manifestos/ferramentas/indice.js';
import type { CapacidadeUniversal, StatusCapacidade } from './manifestos/tipos.js';

export type { CapacidadeUniversal, StatusCapacidade };

/**
 * Catálogo universal de capacidades, derivado dos manifestos de ferramenta
 * (MF) de universo `universal`. `email.send` (demo determinístico/echo) e
 * `email.inbox_sync` (conector imap_readonly, homologado pela ERL no catálogo)
 * estão marcadas como implementadas. As demais ficam "a homologar": sem
 * documentação oficial e autorização ERL não entram no catálogo executável do
 * Core (D17). A publicação/execução real no ambiente depende do Core/admin.
 * Ferramentas de universo `teste` (ex.: `email.version_probe`) nunca entram.
 */
export const CAPACIDADES_UNIVERSAIS: readonly CapacidadeUniversal[] = MANIFESTOS_FERRAMENTAS
  .filter((manifesto) => manifesto.universo === 'universal')
  .map((manifesto) => ({
    codigo: manifesto.codigo,
    status: manifesto.status,
    descricao: manifesto.descricao,
    documentacaoOficial: manifesto.documentacaoOficial,
  }));

export function obterCapacidade(codigo: string): CapacidadeUniversal | undefined {
  return CAPACIDADES_UNIVERSAIS.find((capacidade) => capacidade.codigo === codigo);
}

/** Capacidade "a homologar" nunca é apresentada como disponível. */
export function capacidadeExecutavel(codigo: string): boolean {
  return obterCapacidade(codigo)?.status === 'implementada';
}

export function capacidadesExecutaveis(): readonly string[] {
  return CAPACIDADES_UNIVERSAIS
    .filter((capacidade) => capacidade.status === 'implementada')
    .map((capacidade) => capacidade.codigo);
}
