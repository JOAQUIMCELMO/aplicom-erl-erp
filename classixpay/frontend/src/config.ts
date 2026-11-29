/** Configuração pública do navegador. Aqui não existe segredo nem credencial. */
import { PADRAO_APLICOM_V1 } from '@aplicom/vision';

/** Padrão de design/layout escolhido pelo aplicativo. */
export const PADRAO_ESCOLHIDO = PADRAO_APLICOM_V1;

export const APP_ID = 'APLICOM_CLASSIXPAY' as const;

export const CHAVE_SESSAO = 'aplicom.classixpay.token' as const;

export const BASE_API = '/api/v1/classixpay' as const;

export interface Configuracao {
  coreUrl: string;
  classixpayUrl: string;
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
    classixpayUrl: urlPublica(
      ambiente.VITE_CLASSIXPAY_API_URL, 'http://127.0.0.1:3003',
    ),
  };
}
