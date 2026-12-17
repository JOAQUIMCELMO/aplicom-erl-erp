const CHAVE = 'aplicom.aidia.token';

export interface ArmazenamentoToken {
  ler(): string | null;
  salvar(token: string): void;
  limpar(): void;
}

export function armazenamentoSessao(): ArmazenamentoToken {
  return {
    ler: () => sessionStorage.getItem(CHAVE),
    salvar: (token) => sessionStorage.setItem(CHAVE, token),
    limpar: () => sessionStorage.removeItem(CHAVE),
  };
}

export function armazenamentoMemoria(): ArmazenamentoToken {
  let valor: string | null = null;
  return {
    ler: () => valor,
    salvar: (token) => { valor = token; },
    limpar: () => { valor = null; },
  };
}
