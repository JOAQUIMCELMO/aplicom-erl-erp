import { describe, expect, it, vi } from 'vitest';
import { criarCoreAuth } from '../../src/auth/core-auth.js';
import { CHAVE_SESSAO } from '../../src/config.js';

function resposta(corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

describe('autenticação pelo Core', () => {
  it('envia somente dados da pessoa e o código público do aplicativo', async () => {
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
      application_id: 'APLICOM_CLASSIXMAIL',
    });
    expect(String(init.body)).not.toContain('client_secret');
    expect(String(init.body)).not.toContain('api_key');
  });

  it('informa quando o Core exige o segundo fator', async () => {
    const fetchImpl = vi.fn(async () => resposta({
      access_token: 'token-pendente',
      token_type: 'Bearer',
      expires_in: 300,
      mfa_required: true,
    }));
    const auth = criarCoreAuth('http://core', fetchImpl);
    expect(await auth.entrar('a@b.com', 'senha', 'tenant-1')).toEqual({
      token: 'token-pendente',
      mfaRequerido: true,
    });
  });

  it('usa o token pendente para verificar MFA e o token atual para sair', async () => {
    const fetchImpl = vi.fn(async () => resposta({
      access_token: 'token-cheio', token_type: 'Bearer', expires_in: 3600,
    }));
    const auth = criarCoreAuth('http://core', fetchImpl);
    expect(await auth.verificarMfa('token-pendente', '123456')).toBe('token-cheio');
    await auth.sair('token-cheio');

    const [urlMfa, initMfa] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(urlMfa).toBe('http://core/api/v1/auth/mfa/verify');
    expect((initMfa.headers as Record<string, string>).Authorization).toBe('Bearer token-pendente');
    expect(JSON.parse(String(initMfa.body))).toEqual({ code: '123456' });

    const [urlLogout, initLogout] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(urlLogout).toBe('http://core/api/v1/auth/logout');
    expect((initLogout.headers as Record<string, string>).Authorization).toBe('Bearer token-cheio');
  });

  it('usa a chave de sessão pública do aplicativo', () => {
    expect(CHAVE_SESSAO).toBe('aplicom.classixmail.token');
  });
});
