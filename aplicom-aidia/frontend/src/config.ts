declare global {
  interface Window {
    __APLICOM_AIDIA__?: { coreUrl?: string; aidiaUrl?: string };
  }
}

export interface Configuracao {
  coreUrl: string;
  aidiaUrl: string;
  appCode: 'APLICOM_AIDIA';
}

/** Somente endereços públicos. Nenhuma credencial vive no navegador. */
export function lerConfig(): Configuracao {
  const declarado = typeof window === 'undefined' ? undefined : window.__APLICOM_AIDIA__;
  return {
    coreUrl: (declarado?.coreUrl ?? 'http://127.0.0.1:3000').replace(/\/$/, ''),
    aidiaUrl: (declarado?.aidiaUrl ?? 'http://127.0.0.1:3011').replace(/\/$/, ''),
    appCode: 'APLICOM_AIDIA',
  };
}
