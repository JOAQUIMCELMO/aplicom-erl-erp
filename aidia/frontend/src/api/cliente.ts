import type { FetchImpl } from '../auth/core-auth.js';
import type {
  AcaoLimite, Assinatura, Cota, LimiteTenant, ModelosPublicados,
  PainelEvals, PainelFinops, PainelLimites, PainelProtocolos, Plano, Relatorio,
} from '../types.js';

export interface ClienteAidia {
  listarPlanos(): Promise<Plano[]>;
  listarModelos(): Promise<ModelosPublicados>;
  obterAssinatura(): Promise<Assinatura | null>;
  listarCotas(subscriptionId: string): Promise<Cota[]>;
  relatorio(de: string, ate: string): Promise<Relatorio>;
  finopsSemanal(): Promise<PainelFinops>;
  evals(de: string, ate: string): Promise<PainelEvals>;
  limites(): Promise<PainelLimites>;
  protocolos(): Promise<PainelProtocolos>;
  definirLimite(entrada: {
    monthlyBudgetCents: number;
    alertPct: number;
    onLimitAction: AcaoLimite;
  }): Promise<LimiteTenant>;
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
    evals: (de, ate) => pedir<PainelEvals>(
      `/api/v1/aidia/evals?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`,
    ),
    limites: () => pedir<PainelLimites>('/api/v1/aidia/limites'),
    protocolos: () => pedir<PainelProtocolos>('/api/v1/aidia/protocolos'),
    definirLimite: (entrada) => pedir<LimiteTenant>('/api/v1/aidia/limites', {
      method: 'PUT',
      body: JSON.stringify({
        monthly_budget_cents: entrada.monthlyBudgetCents,
        alert_pct: entrada.alertPct,
        on_limit_action: entrada.onLimitAction,
      }),
    }),
    assinar: (planoId, efeitoImediato) => pedir<Assinatura>(
      '/api/v1/aidia/assinatura',
      { method: 'POST', body: JSON.stringify({ plano_id: planoId, efeito_imediato: efeitoImediato }) },
    ),
  };
}
