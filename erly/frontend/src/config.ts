/** Configuração pública do navegador. Aqui não existe segredo nem credencial. */
import { PADRAO_APLICOM_V1 } from '@aplicom/vision';

export const PADRAO_ESCOLHIDO = PADRAO_APLICOM_V1;

export const APP_ID = 'APLICOM_ERLY' as const;

export const CHAVE_SESSAO = 'aplicom.erly.token' as const;

export const BASE_API = '/api/v1/erly' as const;

export interface Configuracao {
  coreUrl: string;
  erlyUrl: string;
}

type Ambiente = Record<string, string | undefined>;

function urlPublica(valor: string | undefined, padrao: string): string {
  const texto = (valor ?? '').trim();
  return (texto || padrao).replace(/\/+$/, '');
}

export function lerConfig(
  ambiente: Ambiente = import.meta.env as Ambiente,
): Configuracao {
  return {
    coreUrl: urlPublica(ambiente.VITE_APLICOM_CORE_URL, 'http://127.0.0.1:3000'),
    erlyUrl: urlPublica(ambiente.VITE_ERLY_API_URL, 'http://127.0.0.1:3012'),
  };
}
