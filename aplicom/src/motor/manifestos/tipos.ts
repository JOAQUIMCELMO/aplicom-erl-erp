/**
 * Tipos dos manifestos declarativos de extensão do ecossistema APLICOM:
 * MA (Manifesto de Aplicação), MF (Manifesto de Ferramenta/Capacidade) e
 * ME (Manifesto de Evento).
 *
 * Manifesto é metadado puro: nunca contém segredo, credencial, URL de
 * fornecedor nem regra de domínio. O catálogo público do motor deriva destes
 * manifestos e o validador único de extensão reprova divergências.
 */

/** Classificação universal das aplicações oficiais. */
export type CategoriaAplicativo =
  | 'gestao_empresarial'
  | 'gestao_comercial'
  | 'gestao_especializada'
  | 'comercio_eletronico'
  | 'logistica'
  | 'servicos_erl'
  | 'inteligencia_artificial'
  | 'relacionamento_cliente'
  | 'saude';

export interface AplicativoOficial {
  codigo: string;
  nomeOficial: string;
  categoria: CategoriaAplicativo;
  repositorio: string;
}

export type TipoDependencia = 'requisito' | 'capacidade' | 'dominio';

export interface DependenciaAplicativo {
  origem: string;
  destino: string;
  tipo: TipoDependencia;
  via: 'core' | 'metadado';
  descricao: string;
}

export type FatiaBase =
  | 'identidade'
  | 'tenant'
  | 'politica'
  | 'execucao'
  | 'capacidades'
  | 'auditoria'
  | 'catalogo_aplicativos'
  | 'regras_universais';

export interface Particularidade {
  nome: string;
  isolamento: 'backend_do_aplicativo';
  descricao: string;
}

export interface PerfilAplicativo {
  codigo: string;
  publico: string;
  fatiasBase: readonly FatiaBase[];
  particularidades: readonly Particularidade[];
  backendProprio: boolean;
  bancoProprio: boolean;
  especialidades?: readonly string[];
}

export type StatusCapacidade = 'implementada' | 'a_homologar';

export interface CapacidadeUniversal {
  codigo: string;
  status: StatusCapacidade;
  descricao: string;
  documentacaoOficial: boolean;
}

/** Recursos operacionais declarados pelo app; o validador confere com o repositório. */
export interface RuntimeAplicacao {
  portaPadrao: number;
  varPorta: string;
  prefixoHttp: string;
  databaseUrlVar: string;
  banco: string;
  role: string;
}

/**
 * MA — Manifesto de Aplicação. Uma aplicação filha por arquivo em
 * `aplicacoes/`; a AIDIA é a 6ª Base e não aparece aqui.
 */
export interface ManifestoAplicacao {
  codigo: string;
  nomeOficial: string;
  categoria: CategoriaAplicativo;
  repositorio: string;
  publico: string;
  fatiasBase: readonly FatiaBase[];
  particularidades: readonly Particularidade[];
  backendProprio: boolean;
  bancoProprio: boolean;
  especialidades?: readonly string[];
  /** Nomes antigos aceitos apenas para registros e tokens emitidos antes do rename. */
  aliases?: readonly string[];
  runtime: RuntimeAplicacao;
}

/** Descrição declarativa do conector publicado no Core para uma ferramenta. */
export interface ConectorManifestado {
  codigo: string;
  versao: string;
  operacao: string;
  timeoutMs: number;
  tentativas: number;
  backoffMs: number;
  idempotenciaObrigatoria: boolean;
}

/**
 * MF — Manifesto de Ferramenta/Capacidade. Ferramentas universais compõem
 * `CAPACIDADES_UNIVERSAIS`; ferramentas de universo `teste` existem somente em
 * fixtures de teste do Core e nunca são publicadas no catálogo universal.
 */
export interface ManifestoFerramenta {
  codigo: string;
  universo: 'universal' | 'teste';
  status: StatusCapacidade;
  descricao: string;
  documentacaoOficial: boolean;
  autorizacaoErel: boolean;
  conector: ConectorManifestado | null;
  observacao?: string;
}

export type EntregaEvento = 'outbox_sincrono_app' | 'outbox_http_hmac';

/** ME — Manifesto de Evento de outbox. */
export interface ManifestoEvento {
  codigo: string;
  descricao: string;
  /** Código do app produtor, `APLICOM_CORE` ou `APLICOM_BASE` (evento universal de contrato). */
  produtor: string;
  /** Caminho relativo à raiz do repositório onde o contrato/emissor vive. */
  contrato: string;
  entrega: EntregaEvento;
  tabela: string;
  /** Valores permitidos na coluna de status do registro de outbox. */
  status: readonly string[];
  observacao?: string;
}
