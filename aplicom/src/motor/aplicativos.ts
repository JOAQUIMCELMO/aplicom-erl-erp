/**
 * Classificação universal dos aplicativos oficiais. A base conhece os códigos,
 * nomes e relações funcionais, mas não importa backend nem frontend de app (D11).
 * A seta de dependência é sempre: aplicativo → base/Core.
 */
export type CategoriaAplicativo =
  | 'gestao_empresarial'
  | 'gestao_comercial'
  | 'gestao_especializada'
  | 'comercio_eletronico'
  | 'logistica'
  | 'servicos_classix'
  | 'inteligencia_artificial'
  | 'relacionamento_cliente';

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
  { codigo: 'APLICOM_AIDIA', nomeOficial: 'APLICOM AIDIA', categoria: 'servicos_classix', repositorio: 'aidia' },
  { codigo: 'APLICOM_ERLY', nomeOficial: 'APLICOM ERLy', categoria: 'inteligencia_artificial', repositorio: 'erly' },
  { codigo: 'APLICOM_CONVENS', nomeOficial: 'APLICOM CONVENS', categoria: 'relacionamento_cliente', repositorio: 'convens' },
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
  { origem: 'WEBNETSHOP', destino: 'APLICOM_CLASSIXMAIL', tipo: 'capacidade', via: 'core', descricao: 'confirmação de pedido' },
  { origem: 'APLICOM_CLASSIXPRESTO', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'reembolso aprovado' },
  { origem: 'APLICOM_AIDIA', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'cobrança de assinatura e excesso' },
  { origem: 'APLICOM_IAVENDAI', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'recebimentos conciliados' },
  { origem: 'APLICOM_CLASSIXQUESTY', destino: 'APLICOM_CLASSIXMAIL', tipo: 'capacidade', via: 'core', descricao: 'convites por e-mail' },
  { origem: 'APLICOM_OFICINA', destino: 'APLICOM_CLASSIXMAIL', tipo: 'capacidade', via: 'core', descricao: 'aviso de ordem de serviço pronta' },
  { origem: 'APLICOM_ENTREGAS', destino: 'APLICOM_CLASSIXMAIL', tipo: 'capacidade', via: 'core', descricao: 'avisos de saída e conclusão' },
  { origem: 'APLICOM_OFICINA', destino: 'APLICOM_IAVENDAI', tipo: 'dominio', via: 'metadado', descricao: 'estoque de peças, centro de custo e faturamento' },
  { origem: 'APLICOM_CLASSIXPAY', destino: 'WEBNETSHOP', tipo: 'dominio', via: 'metadado', descricao: 'pedido relacionado na conciliação' },
  { origem: 'APLICOM_CLASSIXPAY', destino: 'APLICOM_IAVENDAI', tipo: 'dominio', via: 'metadado', descricao: 'conciliação contábil' },
  { origem: 'APLICOM_AIDIA', destino: 'APLICOM_ERLY', tipo: 'dominio', via: 'metadado', descricao: 'plano e cota governam o consumo de IA' },
  { origem: 'APLICOM_CONVENS', destino: 'APLICOM_RCAFACIL', tipo: 'dominio', via: 'metadado', descricao: 'contatos do CRM ligados às oportunidades do representante' },
  { origem: 'APLICOM_CONVENS', destino: 'APLICOM_CLASSIXMAIL', tipo: 'capacidade', via: 'core', descricao: 'confirmações por e-mail' },
  { origem: 'APLICOM_CONVENS', destino: 'APLICOM_CLASSIXPAY', tipo: 'capacidade', via: 'core', descricao: 'cobrança de pedidos da conversa' },
  { origem: 'WEBNETSHOP', destino: 'APLICOM_CONVENS', tipo: 'capacidade', via: 'core', descricao: 'atendimento e compra via conversa' },
] as const;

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
