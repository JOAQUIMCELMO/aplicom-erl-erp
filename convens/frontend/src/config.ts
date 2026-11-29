/** Configuração pública do navegador. Aqui não existe segredo nem credencial. */
import { PADRAO_APLICOM_V1 } from '@aplicom/vision';

/** Padrão de design/layout escolhido pelo aplicativo. */
export const PADRAO_ESCOLHIDO = PADRAO_APLICOM_V1;

export const APP_ID = 'APLICOM_CONVENS' as const;

export const CHAVE_SESSAO = 'aplicom.convens.token' as const;

export const BASE_API = '/api/v1/convens' as const;

export interface Configuracao {
  coreUrl: string;
  convensUrl: string;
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
    convensUrl: urlPublica(
      ambiente.VITE_CONVENS_API_URL, 'http://127.0.0.1:3004',
    ),
  };
}
