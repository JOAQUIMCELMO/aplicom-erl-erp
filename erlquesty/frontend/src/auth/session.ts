/** Armazena apenas o token de sessão da pessoa. Nunca um segredo de cliente. */
import { CHAVE_SESSAO } from '../config.js';

export interface ArmazenamentoToken {
  obter(): string | null;
  salvar(token: string): void;
  limpar(): void;
}

export function armazenamentoMemoria(): ArmazenamentoToken {
  let token: string | null = null;
  return {
    obter: () => token,
    salvar: (valor) => { token = valor; },
    limpar: () => { token = null; },
  };
}

export function armazenamentoSessao(): ArmazenamentoToken {
  const memoria = armazenamentoMemoria();
  try {
    const sessao = globalThis.sessionStorage;
    if (!sessao) return memoria;
    return {
      obter: () => sessao.getItem(CHAVE_SESSAO) ?? memoria.obter(),
      salvar: (valor) => {
        sessao.setItem(CHAVE_SESSAO, valor);
        memoria.salvar(valor);
      },
      limpar: () => {
        sessao.removeItem(CHAVE_SESSAO);
        memoria.limpar();
      },
    };
  } catch {
    return memoria;
  }
}
