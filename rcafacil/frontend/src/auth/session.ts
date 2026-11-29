/** Armazena apenas o token de sessão da pessoa. Nunca um segredo de cliente. */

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
      obter: () => sessao.getItem('aplicom.rcafacil.token') ?? memoria.obter(),
      salvar: (valor) => {
        sessao.setItem('aplicom.rcafacil.token', valor);
        memoria.salvar(valor);
      },
      limpar: () => {
        sessao.removeItem('aplicom.rcafacil.token');
        memoria.limpar();
      },
    };
  } catch {
    return memoria;
  }
}
