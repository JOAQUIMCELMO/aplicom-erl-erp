/**
 * Classificação universal dos aplicativos oficiais. A base conhece os códigos,
 * nomes e relações funcionais, mas não importa backend nem frontend de app (D11).
 * A seta de dependência é sempre: aplicativo → base/serviços universais; a AIDIA
 * é serviço de governança (ORQUESTRADORES), não aplicativo de negócio.
 */
export type CategoriaAplicativo =
  | 'gestao_empresarial'
  | 'gestao_comercial'
  | 'gestao_especializada'
  | 'comercio_eletronico'
  | 'logistica'
  | 'servicos_classix'
  | 'inteligencia_artificial'
  | 'relacionamento_cliente'
  | 'saude';

export interface AplicativoOficial {
  codigo: string;
  nomeOficial: string;
  categoria: CategoriaAplicativo;
  repositorio: string;
}

export const APLICATIVOS_OFICIAIS: readonly AplicativoOficial[] = [
  { codigo: 'APLICOM_IAVENDAI', nomeOficial: 'APLICOM IAVENDAI', categoria: 'gestao_empresarial', repositorio: 'iavendai' },
  { codigo: 'APLICOM_RCAFACIL', nomeOficial: 'APLICOM RCAFácil', categoria: 'gestao_comercial', repositorio: 'rcafacil' },
  { codigo: 'APLICOM_OFICINA', nomeOficial: 'APLICOM OFICINA', categoria: 'gestao_especializada', repositorio: 'oficina' },
  { codigo: 'WEBNETSHOP', nomeOficial: 'WEBNETSHOP', categoria: 'comercio_eletronico', repositorio: 'webnetshop' },
  { codigo: 'APLICOM_ENTREGAS', nomeOficial: 'APLICOM ENTREGAS', categoria: 'logistica', repositorio: 'entregas' },
  { codigo: 'APLICOM_CLASSIXMAIL', nomeOficial: 'APLICOM CLASSIXMAIL', categoria: 'servicos_classix', repositorio: 'classixmail' },
  { codigo: 'APLICOM_CLASSIXPAY', nomeOficial: 'APLICOM CLASSIXPAY', categoria: 'servicos_classix', repositorio: 'classixpay' },
  { codigo: 'APLICOM_CLASSIXPRESTO', nomeOficial: 'APLICOM CLASSIXPRESTO', categoria: 'servicos_classix', repositorio: 'classixpresto' },
  { codigo: 'APLICOM_CLASSIXQUESTY', nomeOficial: 'APLICOM CLASSIXQUESTY', categoria: 'servicos_classix', repositorio: 'classixquesty' },
  { codigo: 'APLICOM_ERLY', nomeOficial: 'APLICOM ERLy', categoria: 'inteligencia_artificial', repositorio: 'erly' },
  { codigo: 'APLICOM_CONVENS', nomeOficial: 'APLICOM CONVENS', categoria: 'relacionamento_cliente', repositorio: 'convens' },
  { codigo: 'APLICOM_CLINIC', nomeOficial: 'APLICOM CLINIC', categoria: 'saude', repositorio: 'Clinic' },
] as const;

export type TipoDependencia = 'requisito' | 'capacidade' | 'dominio';

export interface DependenciaAplicativo {
  origem: string;
  destino: string;
  tipo: TipoDependencia;
  via: 'core' | 'metadado';
  descricao: string;
}

/**
 * Dependências app → app são classificadas como metadado. Nenhum aplicativo
 * importa código de outro: a integração acontece por capacidade do Core ou por
 * referência declarativa na base.
 */
export const DEPENDENCIAS_APLICATIVOS: readonly DependenciaAplicativo[] = [
  { origem: 'APLICOM_CLASSIXPRESTO', destino: 'APLICOM_IAVENDAI', tipo: 'requisito', via: 'metadado', descricao: 'lote contábil para o ERP do mesmo tenant' },
  { origem: 'APLICOM_RCAFACIL', destino: 'APLICOM_CLASSIXQUESTY', tipo: 'capacidade', via: 'core', descricao: 'pesquisa de satisfação pós-venda' },
  { origem: 'WEBNETSHOP', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'cobrança e estorno no checkout' },
  { origem: 'WEBNETSHOP', destino: 'APLICOM_ENTREGAS', tipo: 'capacidade', via: 'core', descricao: 'cotação de frete e pedido de entrega' },
  { origem: 'APLICOM_CLASSIXPRESTO', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'reembolso aprovado' },
  { origem: 'APLICOM_IAVENDAI', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'recebimentos conciliados' },
  { origem: 'APLICOM_OFICINA', destino: 'APLICOM_IAVENDAI', tipo: 'dominio', via: 'metadado', descricao: 'estoque de peças, centro de custo e faturamento' },
  { origem: 'APLICOM_CLASSIXPAY', destino: 'WEBNETSHOP', tipo: 'dominio', via: 'metadado', descricao: 'pedido relacionado na conciliação' },
  { origem: 'APLICOM_CLASSIXPAY', destino: 'APLICOM_IAVENDAI', tipo: 'dominio', via: 'metadado', descricao: 'conciliação contábil' },
  { origem: 'APLICOM_ERLY', destino: 'APLICOM_AIDIA', tipo: 'dominio', via: 'metadado', descricao: 'plano e cota da AIDIA como metadado que governa o consumo de IA' },
  { origem: 'APLICOM_CONVENS', destino: 'APLICOM_RCAFACIL', tipo: 'dominio', via: 'metadado', descricao: 'contatos do CRM ligados às oportunidades do representante' },
  { origem: 'APLICOM_CONVENS', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'cobrança de pedidos da conversa' },
  { origem: 'WEBNETSHOP', destino: 'APLICOM_CONVENS', tipo: 'capacidade', via: 'core', descricao: 'atendimento e compra via conversa' },
] as const;

/**
 * Dependências dos serviços universais. A AIDIA governa, mas não executa:
 * segredos, catálogo, custo e efeitos externos ficam no Core.
 */
export type DependenciaServico = DependenciaAplicativo;

export const DEPENDENCIAS_SERVICOS: readonly DependenciaServico[] = [
  { origem: 'APLICOM_AIDIA', destino: 'APLICOM_CORE', tipo: 'requisito', via: 'core', descricao: 'execução, segredos, catálogo e custo real ficam no Core' },
  { origem: 'APLICOM_AIDIA', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'cobrança de assinatura e excesso' },
  { origem: 'APLICOM_AIDIA', destino: 'APLICOM_ERLY', tipo: 'dominio', via: 'metadado', descricao: 'plano e cota governam o consumo de IA' },
] as const;

export function dependenciasServicoDe(codigo: string): readonly DependenciaServico[] {
  return DEPENDENCIAS_SERVICOS.filter((dependencia) => dependencia.origem === codigo);
}

/** Alias mantido apenas para registros e tokens emitidos antes do rename. */
export const ALIASES_APLICATIVOS: Readonly<Record<string, string>> = {
  APLICOM_RCA: 'APLICOM_RCAFACIL',
} as const;

export function codigoCanonicoAplicativo(codigo: string): string {
  return ALIASES_APLICATIVOS[codigo] ?? codigo;
}

export function obterAplicativo(codigo: string): AplicativoOficial | undefined {
  const canonico = codigoCanonicoAplicativo(codigo);
  return APLICATIVOS_OFICIAIS.find((aplicativo) => aplicativo.codigo === canonico);
}

export function dependenciasDe(codigo: string): readonly DependenciaAplicativo[] {
  const canonico = codigoCanonicoAplicativo(codigo);
  return DEPENDENCIAS_APLICATIVOS.filter((dependencia) => dependencia.origem === canonico);
}

/** Qualquer dependência entre apps precisa passar pelo Core ou ser só metadado. */
export function dependenciaAuthorization(codigo: string): boolean {
  return dependenciasDe(codigo).every((dependencia) => dependencia.via === 'core' || dependencia.via === 'metadado');
}
