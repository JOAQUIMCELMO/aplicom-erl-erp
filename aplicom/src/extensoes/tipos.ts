import type { ComponenteBase } from '../motor/base.js';
import type {
  DependenciaAplicativo,
  ManifestoAplicacao,
  ManifestoEvento,
  ManifestoFerramenta,
} from '../motor/manifestos/tipos.js';

/** Identificação e versão do validador único de extensão. */
export const CODIGO_VALIDADOR = 'EXTENSAO-APLICOM' as const;
export const VERSAO_VALIDADOR = '1.0.0' as const;

/** Padrões normativos compartilhados por manifestos, OpenAPI e repositório. */
export const PADRAO_CODIGO_APLICACAO = /^[A-Z][A-Z0-9_]*$/;
export const PADRAO_CODIGO_CAPACIDADE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/;
export const PADRAO_CODIGO_CONECTOR = /^[a-z][a-z0-9_]*$/;
export const PADRAO_OPERACAO = /^[a-z][a-z0-9_]*$/;
export const PADRAO_VERSAO = /^\d+\.\d+\.\d+$/;
export const PADRAO_VAR_AMBIENTE = /^[A-Z][A-Z0-9_]*$/;
export const PADRAO_PREFIXO_HTTP = /^\/api\/v1\/[a-z][a-z0-9_-]*$/;
export const PADRAO_BANCO = /^aplicom_[a-z0-9_]+$/;
export const PADRAO_ROLE = /^[a-z][a-z0-9_]*_app$/;

export const CATEGORIAS_APLICACAO = [
  'gestao_empresarial',
  'gestao_comercial',
  'gestao_especializada',
  'comercio_eletronico',
  'logistica',
  'servicos_erl',
  'inteligencia_artificial',
  'relacionamento_cliente',
  'saude',
] as const;

export const FATIAS_BASE = [
  'identidade',
  'tenant',
  'politica',
  'execucao',
  'capacidades',
  'auditoria',
  'catalogo_aplicativos',
  'regras_universais',
] as const;

export const TIPOS_DEPENDENCIA = ['requisito', 'capacidade', 'dominio'] as const;
export const VIAS_DEPENDENCIA = ['core', 'metadado'] as const;
export const ENTREGAS_EVENTO = ['outbox_sincrono_app', 'outbox_http_hmac'] as const;
export const STATUS_CAPACIDADE = ['implementada', 'a_homologar'] as const;
export const UNIVERSOS_FERRAMENTA = ['universal', 'teste'] as const;

export const TIMEOUT_MIN_MS = 1;
export const TIMEOUT_MAX_MS = 15_000;

/** Limites do contrato declarado para conectores de capacidade implementada. */
export const TENTATIVAS_MIN = 1;
export const TENTATIVAS_MAX = 10;
export const BACKOFF_MIN_MS = 0;
export const BACKOFF_MAX_MS = 60_000;

/**
 * Portas ocupadas por componentes da Base que expõem HTTP próprio.
 * `APLICOM_CORE` usa 3000 (`PORT`) e `APLICOM_AIDIA` usa 3011 (`AIDIA_PORT`).
 */
export const PORTAS_BASE: Readonly<Record<string, number>> = {
  APLICOM_CORE: 3000,
  APLICOM_AIDIA: 3011,
};

/** Prefixos HTTP reservados pelo Core; um app não pode declarar rota nesses nomes. */
export const PREFIXOS_CORE: readonly string[] = [
  '/api/v1/auth',
  '/api/v1/services',
  '/api/v1/executions',
  '/api/v1/connectors',
  '/api/v1/health',
];

export const NAMESPACES_CORE_HTTP: readonly string[] = [
  'auth',
  'services',
  'executions',
  'connectors',
  'health',
];

/** Repositórios que compõem as 6 Base do ecossistema. */
export const REPOSITORIOS_BASE: readonly string[] = [
  'aplicom',
  'aplicom-core',
  'aplicom-back',
  'aplicom-vision',
  'aplicom-fiscaly',
  'aplicom-aidia',
];

/** Kernel HTTP único compartilhado pelas 14 cópias (12 apps + Core + AIDIA). */
export const HASH_KERNEL_HTTP =
  '6104DF66443CFD825C16882487BC27ECC14F6600B30F2829D6E6AB9DB79DDAE4';
export const LINHAS_KERNEL_HTTP = 655;
export const REPOSITORIOS_KERNEL_HTTP: readonly string[] = [
  'aplicom-core',
  'aplicom-aidia',
  'erlmail',
  'erlpay',
  'erlpresto',
  'erlquesty',
  'Clinic',
  'convens',
  'erlog',
  'erly',
  'iavendai',
  'oficina',
  'rcafacil',
  'webnetshop',
];

export interface ConjuntoManifestos {
  aplicacoes: readonly ManifestoAplicacao[];
  ferramentas: readonly ManifestoFerramenta[];
  eventos: readonly ManifestoEvento[];
  dependencias: readonly DependenciaAplicativo[];
  ordemPerfis: readonly string[];
  base: readonly ComponenteBase[];
}

export interface EntradaValidacaoExtensao {
  /** Raiz do monorepo; por padrão sobe três níveis a partir deste módulo. */
  raiz?: string;
  /** Sobrescreve manifestos somente para testes de regra do próprio validador. */
  manifestos?: Partial<ConjuntoManifestos>;
  /**
   * Sobrescreve conteúdo de arquivo relativo à raiz para testes de drift.
   * `null` oculta o arquivo; string substitui o conteúdo lido.
   */
  substituicoes?: Readonly<Record<string, string | null>>;
}

export interface RelatorioExtensao {
  codigo: typeof CODIGO_VALIDADOR;
  versao: typeof VERSAO_VALIDADOR;
  raiz: string;
  conforme: boolean;
  violacoes: string[];
  verificacoes: string[];
  naoVerificaveis: string[];
}

export interface EntradaValidacaoKernelHttp {
  raiz?: string;
  substituicoes?: Readonly<Record<string, string | null>>;
}

export interface RelatorioKernelHttp {
  conforme: boolean;
  hashEsperado: string;
  repositorios: readonly string[];
  hashs: Record<string, string>;
  linhas: Record<string, number>;
  divergencias: string[];
}
