import {
  colors, radius, spacing, typography,
} from './tokens.js';
import { CORES_COLOR_STUDIO } from './cores/tokens.js';
import { visual } from './visual.js';
import {
  breakpoints, densities, layout, shellRegions,
} from '../layout/grid.js';

/** Classes publicadas: componentes, contêineres, regiões do shell e densidades. */
const classesPublicadas = [
  ...Object.values(visual),
  layout.container,
  layout.columns,
  layout.column,
  layout.sections,
  ...Object.values(shellRegions),
  ...Object.values(densities),
];

export type CategoriaRegra =
  | 'cor'
  | 'tipografia'
  | 'espacamento'
  | 'componente'
  | 'layout'
  | 'acessibilidade'
  | 'fronteira';

export type Severidade = 'obrigatoria' | 'recomendada';

export type ParametroRegra = string | number | boolean | readonly string[];

/** Regra legível por máquina: cada detalhe do padrão tem um parâmetro explícito. */
export interface Regra {
  id: string;
  categoria: CategoriaRegra;
  titulo: string;
  descricao: string;
  severidade: Severidade;
  parametros: Record<string, ParametroRegra>;
}

export const REGRAS: readonly Regra[] = [
  {
    id: 'CX-COR-001',
    categoria: 'cor',
    titulo: 'Somente cores do padrão',
    descricao: 'Nenhuma cor literal fora do padrão ou dos ambientes publicados pelo COLOR STUDIO.',
    severidade: 'obrigatoria',
    parametros: { permitidas: [...Object.values(colors), ...CORES_COLOR_STUDIO] },
  },
  {
    id: 'CX-COR-002',
    categoria: 'cor',
    titulo: 'Contraste mínimo',
    descricao: 'Texto normal com contraste de pelo menos 4,5:1; texto grande, 3:1.',
    severidade: 'obrigatoria',
    parametros: { textoNormal: 4.5, textoGrande: 3 },
  },
  {
    id: 'CX-TIP-001',
    categoria: 'tipografia',
    titulo: 'Família tipográfica fixa',
    descricao: 'A família declarada deve ser a do padrão escolhido.',
    severidade: 'obrigatoria',
    parametros: { familia: typography.family },
  },
  {
    id: 'CX-TIP-002',
    categoria: 'tipografia',
    titulo: 'Escala de tamanhos',
    descricao: 'Somente os quatro tamanhos publicados.',
    severidade: 'obrigatoria',
    parametros: {
      permitidos: [
        typography.sizeSm, typography.sizeMd,
        typography.sizeLg, typography.sizeXl,
      ],
    },
  },
  {
    id: 'CX-TIP-003',
    categoria: 'tipografia',
    titulo: 'Pesos permitidos',
    descricao: 'Somente regular, médio e negrito.',
    severidade: 'recomendada',
    parametros: {
      permitidos: [
        typography.weightRegular, typography.weightMedium, typography.weightBold,
      ],
    },
  },
  {
    id: 'CX-ESP-001',
    categoria: 'espacamento',
    titulo: 'Escala de espaçamento',
    descricao: 'Todo espaçamento deve vir da escala publicada.',
    severidade: 'obrigatoria',
    parametros: { permitidos: Object.values(spacing) },
  },
  {
    id: 'CX-ESP-002',
    categoria: 'espacamento',
    titulo: 'Raio de borda',
    descricao: 'Somente os raios publicados.',
    severidade: 'recomendada',
    parametros: { permitidos: Object.values(radius) },
  },
  {
    id: 'CX-COMP-001',
    categoria: 'componente',
    titulo: 'Classes visuais do padrão',
    descricao: 'Componentes usam as classes publicadas, com prefixo cm-.',
    severidade: 'obrigatoria',
    parametros: { prefixo: 'cm-', classes: classesPublicadas },
  },
  {
    id: 'CX-COMP-002',
    categoria: 'componente',
    titulo: 'Estados do botão',
    descricao: 'Botão precisa cobrir normal, hover, desabilitado e foco.',
    severidade: 'obrigatoria',
    parametros: { exigidos: ['normal', 'hover', 'disabled', 'focus-visible'] },
  },
  {
    id: 'CX-COMP-003',
    categoria: 'componente',
    titulo: 'Sem estilo inline',
    descricao: 'O aplicativo não define estilo direto; usa somente as classes do padrão.',
    severidade: 'obrigatoria',
    parametros: { permitido: false },
  },
  {
    id: 'CX-LAY-001',
    categoria: 'layout',
    titulo: 'Shell obrigatório',
    descricao: 'Toda tela usa cabeçalho, navegação, conteúdo e rodapé.',
    severidade: 'obrigatoria',
    parametros: { exigidos: Object.values(shellRegions).filter((r) => r !== shellRegions.root && r !== shellRegions.aside) },
  },
  {
    id: 'CX-LAY-002',
    categoria: 'layout',
    titulo: 'Breakpoints publicados',
    descricao: 'Somente os quatro breakpoints do padrão.',
    severidade: 'obrigatoria',
    parametros: { permitidos: Object.values(breakpoints) },
  },
  {
    id: 'CX-LAY-003',
    categoria: 'layout',
    titulo: 'Densidades publicadas',
    descricao: 'Somente confortável ou compacta.',
    severidade: 'recomendada',
    parametros: { permitidos: Object.values(densities) },
  },
  {
    id: 'CX-ACE-001',
    categoria: 'acessibilidade',
    titulo: 'Foco visível',
    descricao: 'Todo elemento interativo mostra foco visível.',
    severidade: 'obrigatoria',
    parametros: { obrigatorio: true },
  },
  {
    id: 'CX-ACE-002',
    categoria: 'acessibilidade',
    titulo: 'Movimento reduzido',
    descricao: 'O padrão respeita prefers-reduced-motion.',
    severidade: 'obrigatoria',
    parametros: { obrigatorio: true },
  },
  {
    id: 'CX-FRO-001',
    categoria: 'fronteira',
    titulo: 'APLICOM Vision sem negócio',
    descricao: 'Nenhuma chamada de API, tenant, credencial ou regra de domínio no pacote.',
    severidade: 'obrigatoria',
    parametros: { proibido: ['fetch(', 'tenantId', 'Authorization', 'client_secret', '/api/v1'] },
  },
  {
    id: 'CX-FRO-002',
    categoria: 'fronteira',
    titulo: 'Sem CSS local no aplicativo',
    descricao: 'O aplicativo consome os artefatos do APLICOM Vision e não cria CSS próprio.',
    severidade: 'obrigatoria',
    parametros: { permitido: false },
  },
];

export function obterRegra(id: string): Regra | undefined {
  return REGRAS.find((regra) => regra.id === id);
}

export function regrasPorCategoria(categoria: CategoriaRegra): Regra[] {
  return REGRAS.filter((regra) => regra.categoria === categoria);
}
