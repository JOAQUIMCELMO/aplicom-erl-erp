import type { ManifestoAplicacao } from '../../src/motor/manifestos/tipos.js';

/**
 * Modelo de MA — copie para
 * `aplicom/src/motor/manifestos/aplicacoes/__slug__.ts`, substitua os tokens
 * `__*__` e registre em `aplicacoes/indice.ts` (mapa e `ORDEM_PERFIS`).
 * Metadado puro: sem segredo, sem credencial e sem regra de domínio.
 */
export const manifestoAplicacao: ManifestoAplicacao = {
  codigo: '__CODIGO__',
  nomeOficial: '__NOME__',
  categoria: '__CATEGORIA__' as ManifestoAplicacao['categoria'],
  repositorio: '__SLUG__',
  publico: 'Gestores e operadores do tenant que usam __NOME__.',
  fatiasBase: [
    'identidade',
    'tenant',
    'politica',
    'execucao',
    'capacidades',
    'auditoria',
    'catalogo_aplicativos',
    'regras_universais',
  ],
  particularidades: [
    {
      nome: '__PARTICULARIDADE__',
      isolamento: 'backend_do_aplicativo',
      descricao: 'Regra de domínio isolada no backend e no banco do app.',
    },
  ],
  backendProprio: true,
  bancoProprio: true,
  runtime: {
    portaPadrao: __PORTA__,
    varPorta: '__VAR_PORTA__',
    prefixoHttp: '__PREFIXO__',
    databaseUrlVar: '__VAR_BANCO__',
    banco: '__BANCO__',
    role: '__ROLE__',
  },
};
