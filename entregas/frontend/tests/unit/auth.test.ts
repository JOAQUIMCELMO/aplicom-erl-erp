import { describe, expect, it, vi } from 'vitest';
import { criarCoreAuth } from '../../src/auth/core-auth.js';
import {
  armazenamentoMemoria, armazenamentoSessao,
} from '../../src/auth/session.js';
import { CHAVE_SESSAO } from '../../src/config.js';

function resposta(corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

describe('autenticação pelo Core e sessão', () => {
  it('envia somente dados da pessoa e o identificador público do aplicativo', async () => {
    const fetchImpl = vi.fn(async () => resposta({
      access_token: 'token-cheio',
      token_type: 'Bearer',
      expires_in: 3600,
      mfa_required: false,
    }));
    const auth = criarCoreAuth('http://core', fetchImpl);
    const resultado = await auth.entrar('usuario@empresa.com', 'senha', 'tenant-1');

    expect(resultado).toEqual({ token: 'token-cheio', mfaRequerido: false });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://core/api/v1/auth/login');
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'usuario@empresa.com',
      password: 'senha',
      tenant_id: 'tenant-1',
      application_id: 'APLICOM_ENTREGAS',
    });
    expect(String(init.body)).not.toMatch(/client_secret|api[_-]?key/i);
  });

  it('executa MFA com token pendente e revoga com token final', async () => {
    const fetchImpl = vi.fn(async () => resposta({
      access_token: 'token-cheio', token_type: 'Bearer', expires_in: 3600,
    }));
    const auth = criarCoreAuth('http://core', fetchImpl);
    expect(await auth.verificarMfa('token-pendente', '123456')).toBe('token-cheio');
    await auth.sair('token-cheio');

    const [urlMfa, initMfa] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(urlMfa).toBe('http://core/api/v1/auth/mfa/verify');
    expect((initMfa.headers as Record<string, string>).Authorization)
      .toBe('Bearer token-pendente');
    expect(JSON.parse(String(initMfa.body))).toEqual({ code: '123456' });

    const [urlLogout, initLogout] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(urlLogout).toBe('http://core/api/v1/auth/logout');
    expect((initLogout.headers as Record<string, string>).Authorization)
      .toBe('Bearer token-cheio');
  });

  it('usa chave de sessão própria e mantém o token apenas na sessão', () => {
    expect(CHAVE_SESSAO).toBe('aplicom.entregas.token');
    const memoria = armazenamentoMemoria();
    expect(memoria.obter()).toBeNull();
    memoria.salvar('token-1');
    expect(memoria.obter()).toBe('token-1');
    memoria.limpar();
    expect(memoria.obter()).toBeNull();
  });

  it('grava sob a chave da APLICOM ENTREGAS quando sessionStorage existe', () => {
    const itens = new Map<string, string>();
    const sessao = {
      getItem: (chave: string) => itens.get(chave) ?? null,
      setItem: (chave: string, valor: string) => { itens.set(chave, valor); },
      removeItem: (chave: string) => { itens.delete(chave); },
    } as Storage;
    vi.stubGlobal('sessionStorage', sessao);
    try {
      const armazenamento = armazenamentoSessao();
      armazenamento.salvar('token-da-sessao');
      expect(itens.get(CHAVE_SESSAO)).toBe('token-da-sessao');
      armazenamento.limpar();
      expect(itens.has(CHAVE_SESSAO)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
