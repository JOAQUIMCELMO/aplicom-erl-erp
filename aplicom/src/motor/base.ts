/**
 * Catálogo dos 6 componentes da Base do ecossistema APLICOM. A Base organiza
 * instruções e padrões, funções, dados, design/layout, norma fiscal e
 * governança de IA. Aplicações filhas consomem a Base; a APLICOM AIDIA é a 6ª
 * Base, de governança de IA.
 */
export type TipoBase =
  | 'instrucoes_e_padroes'
  | 'funcoes'
  | 'design_e_layout'
  | 'dados'
  | 'norma_fiscal'
  | 'governanca_ia';

export interface ComponenteBase {
  nome: string;
  codigo: string;
  tipo: TipoBase;
  repositorio: string;
  finalidade: string;
  /** Nomes antigos mantidos apenas para rastreabilidade da migração. */
  aliases: readonly string[];
}

export const COMPONENTES_BASE: readonly ComponenteBase[] = [
  {
    nome: 'APLICOM',
    codigo: 'APLICOM_BASE',
    tipo: 'instrucoes_e_padroes',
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
    nome: 'APLICOM Back',
    codigo: 'APLICOM_BACK',
    tipo: 'dados',
    repositorio: 'aplicom-back',
    finalidade: 'Organização dos dados: esquemas, migrações, repositórios e RLS por tenant.',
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
    nome: 'APLICOM AIDIA',
    codigo: 'APLICOM_AIDIA',
    tipo: 'governanca_ia',
    repositorio: 'aplicom-aidia',
    finalidade: 'Governança de IA: planos, cotas, avaliação e controle de consumo, sem guardar segredo de provedor nem executar capacidade.',
    aliases: ['aidia'],
  },
] as const;

export function obterComponenteBase(codigo: string): ComponenteBase | undefined {
  return COMPONENTES_BASE.find((componente) => componente.codigo === codigo);
}

/** Um código de aplicação nunca pode ser confundido com componente da Base. */
export function ehComponenteBase(codigo: string): boolean {
  return obterComponenteBase(codigo) !== undefined;
}
