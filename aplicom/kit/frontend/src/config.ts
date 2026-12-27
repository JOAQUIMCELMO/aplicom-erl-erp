/**
 * Configuração do frontend __NOME__. Somente dados públicos: nenhum segredo,
 * URL de banco, chave de provedor ou variável VITE_* secreta. O frontend fala
 * com o backend do próprio app e com o APLICOM Core.
 */
function urlPublica(valor: string | undefined, fallback: string): string {
  const escolhido = (valor ?? fallback).trim();
  return escolhido.replace(/\/$/, '');
}

const ambiente = import.meta.env as Record<string, string | undefined>;

export const APP_ID = '__CODIGO__' as const;
export const BASE_API = '__PREFIXO__';
export const config = {
  appId: APP_ID,
  baseApi: BASE_API,
  coreUrl: urlPublica(ambiente.VITE_APLICOM_CORE_URL, 'http://127.0.0.1:3000'),
  appUrl: urlPublica(ambiente['__VAR_FE__'], 'http://127.0.0.1:__PORTA__'),
} as const;
