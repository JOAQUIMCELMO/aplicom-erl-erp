import { describe, expect, it } from 'vitest';
import { criarCoreAuth } from '../../src/auth/core-auth.js';
import {
  armazenamentoMemoria, armazenamentoSessao,
} from '../../src/auth/session.js';

function resposta(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status, headers: { 'content-type': 'application/json' },
  });
}

describe('autenticação pelo Core no navegador', () => {
  it('envia somente dados digitados e o código público do aplicativo', async () => {
    const chamadas: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      chamadas.push({ url, init });
      return resposta({
        access_token: 'token-pendente', token_type: 'Bearer',
        expires_in: 300, mfa_required: true,
      });
    }) as typeof fetch;

    const resultado = await criarCoreAuth('http://localhost:3000', fetchImpl)
      .entrar('usuario@empresa.com', 'senha-teste', 'tenant-1');

    expect(resultado).toEqual({ token: 'token-pendente', mfaRequerido: true });
    expect(chamadas[0]?.url).toBe('http://localhost:3000/api/v1/auth/login');
    expect(JSON.parse(String(chamadas[0]?.init.body))).toEqual({
      email: 'usuario@empresa.com',
      password: 'senha-teste',
      tenant_id: 'tenant-1',
      application_id: 'APLICOM_ERLY',
    });
  });

  it('troca o token pendente por token completo no MFA', async () => {
    const chamadas: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      chamadas.push({ url, init });
      return resposta({
        access_token: 'token-completo', token_type: 'Bearer', expires_in: 300,
      });
    }) as typeof fetch;

    const token = await criarCoreAuth('http://localhost:3000', fetchImpl)
      .verificarMfa('token-pendente', '123456');

    expect(token).toBe('token-completo');
    expect(chamadas[0]?.url).toBe('http://localhost:3000/api/v1/auth/mfa/verify');
    expect((chamadas[0]?.init.headers as Record<string, string>).Authorization)
      .toBe('Bearer token-pendente');
  });

  it('mantém somente o token da sessão, nunca uma credencial de máquina', () => {
    const memoria = armazenamentoMemoria();
    expect(memoria.obter()).toBeNull();
    memoria.salvar('token-da-pessoa');
    expect(memoria.obter()).toBe('token-da-pessoa');
    memoria.limpar();
    expect(memoria.obter()).toBeNull();

    const sessao = armazenamentoSessao();
    sessao.salvar('token-na-sessao');
    expect(sessao.obter()).toBe('token-na-sessao');
    sessao.limpar();
    expect(sessao.obter()).toBeNull();
  });
});
