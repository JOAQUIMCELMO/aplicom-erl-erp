/** Configuração pública do navegador. Aqui não existe segredo nem credencial. */
import { PADRAO_APLICOM_V1 } from '@aplicom/vision';

/** Padrão de design/layout escolhido pelo aplicativo. */
export const PADRAO_ESCOLHIDO = PADRAO_APLICOM_V1;

export const APP_ID = 'APLICOM_RCAFACIL' as const;

export interface Configuracao {
  coreUrl: string;
  rcafacilUrl: string;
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
    rcafacilUrl: urlPublica(ambiente.VITE_RCAFACIL_API_URL, 'http://127.0.0.1:3001'),
  };
}
