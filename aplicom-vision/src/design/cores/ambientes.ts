/**
 * COLOR STUDIO — catálogo homologado v1.1: 51 ambientes, 8 categorias.
 * Dados públicos e imutáveis. Nenhum ambiente modifica estrutura,
 * componente ou funcionalidade de aplicativo algum.
 */
import { varianteEscura } from './matematica.js';

export const COLOR_STUDIO_VERSION = '1.1.0' as const;

export type CategoriaAmbiente =
  | 'Clássico'
  | 'Moderno'
  | 'Futurista'
  | 'Tecnológico'
  | 'Minimalista'
  | 'Contemporâneo'
  | 'Realista'
  | 'Imperativo';

export type ModoAmbiente = 'claro' | 'escuro';

export interface ProporcaoCor {
  proporcao: 60 | 30 | 10;
  hex: string;
}

export interface AmbienteCromatico {
  id: string;
  nome: string;
  categoria: CategoriaAmbiente;
  descricao: string;
  regra: {
    principal: ProporcaoCor;
    secundaria: ProporcaoCor;
    impacto: ProporcaoCor;
  };
  modos: readonly ModoAmbiente[];
  ativo: true;
  versao: 1;
}

type Linha = readonly [number, string, CategoriaAmbiente, string, string, string];

const DESCRICOES: Record<CategoriaAmbiente, string> = {
  Clássico: 'Elegância, tradição, confiança e sofisticação.',
  Moderno: 'Simplicidade, clareza, dinamismo e personalidade.',
  Futurista: 'Inovação, neon, profundidade, ficção científica e tecnologia visual.',
  Tecnológico: 'Precisão, inteligência artificial, dados, integração e desempenho.',
  Minimalista: 'Leveza, organização, simplicidade e baixa interferência visual.',
  Contemporâneo: 'Estética atual, criatividade, sofisticação e identidade.',
  Realista: 'Natureza, materiais, paisagens, conforto e cores orgânicas.',
  Imperativo: 'Ação, decisão, energia, destaque e conversão.',
};

const LINHAS: readonly Linha[] = [
  [1, 'Imperial', 'Clássico', '#14243A', '#E9E0CC', '#C69A35'],
  [2, 'Real', 'Clássico', '#4A1828', '#D8C3A1', '#A77B35'],
  [3, 'Vintage', 'Clássico', '#344B3B', '#D8C7A5', '#A65F32'],
  [4, 'Elegance', 'Clássico', '#28262B', '#D7B6AE', '#C49A52'],
  [5, 'Heritage', 'Clássico', '#203B4A', '#D5C5A5', '#A87942'],
  [6, 'Clássico Nobre', 'Clássico', '#49352D', '#E8DCC5', '#C18A32'],
  [7, 'Clean', 'Moderno', '#F3F6F8', '#668BA8', '#F2B705'],
  [8, 'Focus', 'Moderno', '#E9EDF2', '#263D59', '#F28C28'],
  [9, 'Urban', 'Moderno', '#D7D9DC', '#343B43', '#B86B46'],
  [10, 'Fresh', 'Moderno', '#F7FAF9', '#77B9D9', '#12A6A0'],
  [11, 'Bold', 'Moderno', '#24212C', '#593B73', '#F0A51B'],
  [12, 'Motion', 'Moderno', '#214C91', '#D9E0E8', '#FF715B'],
  [13, 'Vibrant', 'Moderno', '#164B58', '#F0EDE5', '#B6D92B'],
  [14, 'Quantum', 'Futurista', '#10101E', '#263FBD', '#B14DFF'],
  [15, 'Neon', 'Futurista', '#10182B', '#D92BC2', '#FF435A'],
  [16, 'Horizon', 'Futurista', '#101F3C', '#315DCB', '#40D9E8'],
  [17, 'Galaxy', 'Futurista', '#171329', '#563A8D', '#F16BAA'],
  [18, 'Digital Future', 'Futurista', '#202434', '#3478D4', '#6BEE8B'],
  [19, 'Cyberpunk', 'Futurista', '#17151F', '#702C91', '#00E5FF'],
  [20, 'Aurora', 'Futurista', '#102D3A', '#267C78', '#B58AFF'],
  [21, 'Tech Blue', 'Tecnológico', '#102B46', '#2476A8', '#27D5E8'],
  [22, 'Cyber', 'Tecnológico', '#19212B', '#356B91', '#845CFF'],
  [23, 'Matrix', 'Tecnológico', '#101C19', '#236B4D', '#65F28A'],
  [24, 'Cloud', 'Tecnológico', '#EFF5F8', '#9ABACB', '#2675E8'],
  [25, 'Artificial Intelligence', 'Tecnológico', '#171D3C', '#514D91', '#59E3B0'],
  [26, 'Data Core', 'Tecnológico', '#202A35', '#32677B', '#FF9D42'],
  [27, 'Infinity', 'Tecnológico', '#111C30', '#3455A4', '#38D6C3'],
  [28, 'Zen', 'Minimalista', '#F3F1E8', '#9BAE8A', '#728A36'],
  [29, 'Mono', 'Minimalista', '#F5F5F5', '#929292', '#252525'],
  [30, 'Nordic', 'Minimalista', '#EEF2EE', '#9BAFA7', '#386C70'],
  [31, 'Pure', 'Minimalista', '#F8F4EA', '#D9C7A8', '#C9953C'],
  [32, 'Minimal', 'Minimalista', '#E9ECE8', '#A4B3A0', '#C47759'],
  [33, 'Soft', 'Minimalista', '#F6F1EB', '#D9BEB7', '#986D82'],
  [34, 'Trend', 'Contemporâneo', '#344B65', '#A9C5D8', '#7553C7'],
  [35, 'Vogue', 'Contemporâneo', '#493044', '#D4A7B6', '#B76B43'],
  [36, 'Loft', 'Contemporâneo', '#B8B9B7', '#273B56', '#F7F7F2'],
  [37, 'Atelier', 'Contemporâneo', '#4C3831', '#D5B8A5', '#D6A52B'],
  [38, 'Fusion', 'Contemporâneo', '#243B59', '#E9E0D0', '#F27668'],
  [39, 'Signature', 'Contemporâneo', '#1D4B48', '#D9DFDB', '#D2A64A'],
  [40, 'Metropolis', 'Contemporâneo', '#30363E', '#AEB8C2', '#F07836'],
  [41, 'Nature', 'Realista', '#304C38', '#A7B99B', '#C69B35'],
  [42, 'Terra', 'Realista', '#76513A', '#D8C3A1', '#BC583D'],
  [43, 'Ocean', 'Realista', '#174A65', '#80BCD0', '#E97965'],
  [44, 'Wood', 'Realista', '#644631', '#C9A77C', '#D58A25'],
  [45, 'Forest', 'Realista', '#263F30', '#A5B98B', '#B49A35'],
  [46, 'Power', 'Imperativo', '#292929', '#D98A7F', '#D62F32'],
  [47, 'Action', 'Imperativo', '#201E1D', '#CE7541', '#EF3B35'],
  [48, 'Victory', 'Imperativo', '#172A45', '#D8B46A', '#F2A900'],
  [49, 'Energy', 'Imperativo', '#55212B', '#E18B78', '#FF8A24'],
  [50, 'Success', 'Imperativo', '#194B3B', '#A8C9A7', '#E4B43C'],
  [51, 'Aplicom', 'Clássico', '#F6F2E9', '#0B1B33', '#B08D57'],
];

export const AMBIENTES: readonly AmbienteCromatico[] = LINHAS.map(
  ([numero, nome, categoria, principal, secundaria, impacto]) => ({
    id: `APC-COLOR-${String(numero).padStart(3, '0')}`,
    nome,
    categoria,
    descricao: DESCRICOES[categoria],
    regra: {
      principal: { proporcao: 60, hex: principal },
      secundaria: { proporcao: 30, hex: secundaria },
      impacto: { proporcao: 10, hex: impacto },
    },
    modos: ['claro', 'escuro'],
    ativo: true,
    versao: 1,
  }),
);

export const CATEGORIAS: readonly CategoriaAmbiente[] = [
  'Clássico', 'Moderno', 'Futurista', 'Tecnológico',
  'Minimalista', 'Contemporâneo', 'Realista', 'Imperativo',
];

export function obterAmbiente(id: string): AmbienteCromatico | undefined {
  return AMBIENTES.find((ambiente) => ambiente.id === id);
}

export function ambientesPorCategoria(categoria: CategoriaAmbiente): readonly AmbienteCromatico[] {
  return AMBIENTES.filter((ambiente) => ambiente.categoria === categoria);
}

/** Todas as cores publicadas, incluindo a variação escura derivada. */
export const CORES_PUBLICADAS: readonly string[] = [...new Set(
  AMBIENTES.flatMap((ambiente) => [
    ambiente.regra.principal.hex,
    ambiente.regra.secundaria.hex,
    ambiente.regra.impacto.hex,
    varianteEscura(ambiente.regra.principal.hex),
    varianteEscura(ambiente.regra.secundaria.hex),
  ]),
)];
