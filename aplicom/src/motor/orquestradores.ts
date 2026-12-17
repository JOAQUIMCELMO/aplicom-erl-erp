/**
 * Orquestradores não são aplicativos. Organizam instruções, funções, design,
 * layout, dados, norma fiscal, governança de IA e padrões universais do ecossistema APLICOM.
 * Aplicativos consomem os orquestradores; nenhum orquestrador é um app.
 */
export type TipoOrquestrador =
  | 'instrucoes_e_padrones'
  | 'funcoes'
  | 'design_e_layout'
  | 'dados'
  | 'norma_fiscal'
  | 'governanca_ia';

export interface Orquestrador {
  nome: string;
  codigo: string;
  tipo: TipoOrquestrador;
  repositorio: string;
  finalidade: string;
  /** Nomes antigos mantidos apenas para rastreabilidade da migração. */
  aliases: readonly string[];
}

export const ORQUESTRADORES: readonly Orquestrador[] = [
  {
    nome: 'APLICOM',
    codigo: 'APLICOM_BASE',
    tipo: 'instrucoes_e_padrones',
    repositorio: 'aplicom',
    finalidade: 'Base e motor: contratos, regras universais e classificação dos aplicativos.',
    aliases: ['@aplicom/contracts'],
  },
  {
    nome: 'APLICOM Core',
    codigo: 'APLICOM_CORE',
    tipo: 'funcoes',
    repositorio: 'aplicom-core',
    finalidade: 'Identidade, política, execução, conectores, segredos, auditoria e medição.',
    aliases: [],
  },
  {
    nome: 'APLICOM Vision',
    codigo: 'APLICOM_VISION',
    tipo: 'design_e_layout',
    repositorio: 'aplicom-vision',
    finalidade: 'Design, layout, tokens e validação de padrão visual.',
    aliases: ['APLICOM Vision', 'vision'],
  },
  {
    nome: 'APLICOM Fiscaly',
    codigo: 'APLICOM_FISCALY',
    tipo: 'norma_fiscal',
    repositorio: 'aplicom-fiscaly',
    finalidade: 'Norma fiscal: catálogos versionados, domínios e validação determinística, sem tenant, credencial ou transporte.',
    aliases: ['fiscaly'],
  },
  {
    nome: 'APLICOM Back',
    codigo: 'APLICOM_BACK',
    tipo: 'dados',
    repositorio: 'aplicom-back',
    finalidade: 'Organização dos dados: esquemas, migrações, repositórios e RLS por tenant.',
    aliases: [],
  },
  {
    nome: 'APLICOM AIDIA',
    codigo: 'APLICOM_AIDIA',
    tipo: 'governanca_ia',
    repositorio: 'aplicom-aidia',
    finalidade: 'Governança de IA: políticas, cotas, avaliação e controle de consumo. Não guarda segredos, não escolhe provedor e não executa capacidades; o Core permanece executor, guardião de segredos e fonte de custo.',
    aliases: ['AIDIA'],
  },
] as const;

/** A base mais cinco serviços universais; nenhum aplicativo entra nesta lista. */
export const SERVICOS_UNIVERSAIS: readonly Orquestrador[] = ORQUESTRADORES
  .filter((orquestrador) => orquestrador.codigo !== 'APLICOM_BASE');

export function obterOrquestrador(codigo: string): Orquestrador | undefined {
  return ORQUESTRADORES.find((orquestrador) => orquestrador.codigo === codigo);
}

/** Um código de aplicativo nunca pode ser confundido com um orquestrador. */
export function ehOrquestrador(codigo: string): boolean {
  return obterOrquestrador(codigo) !== undefined;
}

/** AIDIA é orquestrador de governança, não aplicativo de negócio. */
export function ehServicoUniversal(codigo: string): boolean {
  return ehOrquestrador(codigo) && codigo !== 'APLICOM_BASE';
}
