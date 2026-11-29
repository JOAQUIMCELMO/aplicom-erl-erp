import type { FetchImpl } from '../auth/core-auth.js';
import type {
  Assinatura, Cota, ModelosPublicados, PainelFinops, Plano, Relatorio,
} from '../types.js';

export interface ClienteAidia {
  listarPlanos(): Promise<Plano[]>;
  listarModelos(): Promise<ModelosPublicados>;
  obterAssinatura(): Promise<Assinatura | null>;
  listarCotas(subscriptionId: string): Promise<Cota[]>;
  relatorio(de: string, ate: string): Promise<Relatorio>;
  finopsSemanal(): Promise<PainelFinops>;
  assinar(planoId: string, efeitoImediato: boolean): Promise<Assinatura>;
}

interface ErroApi { error?: { code?: string; message?: string } }

/** Nenhum endpoint de provedor, nenhum segredo e nenhum catálogo externo. */
export function criarClienteAidia(
  aidiaUrl: string,
  token: string,
  fetchImpl: FetchImpl = fetch,
): ClienteAidia {
  async function pedir<T>(caminho: string, init: RequestInit = {}): Promise<T> {
    const resposta = await fetchImpl(`${aidiaUrl}${caminho}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
    if (!resposta.ok) {
      let mensagem = 'A solicitação não pôde ser concluída.';
      try {
        const corpo = (await resposta.json()) as ErroApi;
        mensagem = corpo.error?.message ?? mensagem;
      } catch { /* mensagem genérica */ }
      throw new Error(mensagem);
    }
    return resposta.json() as Promise<T>;
  }

  return {
    listarPlanos: () => pedir<Plano[]>('/api/v1/aidia/planos'),
    listarModelos: () => pedir<ModelosPublicados>('/api/v1/aidia/modelos'),
    obterAssinatura: () => pedir<Assinatura | null>('/api/v1/aidia/assinatura'),
    listarCotas: (subscriptionId) => pedir<Cota[]>(
      `/api/v1/aidia/cotas?subscription_id=${encodeURIComponent(subscriptionId)}`,
    ),
    relatorio: (de, ate) => pedir<Relatorio>(
      `/api/v1/aidia/consumo?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`,
    ),
    finopsSemanal: () => pedir<PainelFinops>('/api/v1/aidia/finops/semanal'),
    assinar: (planoId, efeitoImediato) => pedir<Assinatura>(
      '/api/v1/aidia/assinatura',
      { method: 'POST', body: JSON.stringify({ plano_id: planoId, efeito_imediato: efeitoImediato }) },
    ),
  };
}
