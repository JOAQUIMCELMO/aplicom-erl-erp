import { describe, expect, it, vi } from 'vitest';
import type { FetchImpl } from '../../src/api/http.js';
import { ApiError } from '../../src/api/http.js';
import { criarClienteClassixmail } from '../../src/api/classixmail.js';
import { lerConfig } from '../../src/config.js';

function ambiente() {
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return new Response('{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  const cliente = criarClienteClassixmail(
    'http://classixmail', 'token-da-sessao', fetchImpl as unknown as FetchImpl,
  );
  return { cliente, chamadas, fetchImpl };
}

describe('cliente da API do CLASSIXMAIL', () => {
  it('usa as rotas do arquivador e repassa o token em todas as chamadas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.saude();
    await cliente.listarContas();
    await cliente.criarConta({
      provider: 'imap',
      providerDisplayName: 'Conta principal',
      externalAccountRef: 'caixa@exemplo.com',
      imapHost: 'imap.exemplo.com',
      imapPort: 993,
      imapSecure: true,
      imapUsername: 'caixa@exemplo.com',
      mailbox: 'INBOX',
      password: 'senha-da-caixa',
    });
    await cliente.sincronizarConta('acc-1');
    await cliente.listarLeitores('acc-1');
    await cliente.adicionarLeitor('acc-1', 'user-2');
    await cliente.removerLeitor('acc-1', 'user-2');
    await cliente.listarClassificacoes();
    await cliente.criarClassificacao({
      tipo: 'fabrica', nomeCurto: 'SP', nomeExibicao: 'Fábrica São Paulo',
    });
    await cliente.atualizarClassificacao('cls-1', { ativo: false });
    await cliente.listarMensagens({ etiqueta: 'SP', accountId: 'acc-1' });
    await cliente.buscarMensagem('msg-1');
    await cliente.obterMensagemCrua('msg-1');
    await cliente.listarAnexos('msg-1');
    await cliente.obterAnexo('msg-1', 'att-1');
    await cliente.anotarMensagem('msg-1', { etiqueta: 'Fornecedor X' });
    await cliente.visualPreferences();
    await cliente.salvarVisualPreferences({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
    });

    const base = 'http://classixmail/api/v1/classixmail';
    expect(chamadas.map((c) => c.url)).toEqual([
      'http://classixmail/health',
      `${base}/email-accounts`,
      `${base}/email-accounts`,
      `${base}/email-accounts/acc-1/sync`,
      `${base}/email-accounts/acc-1/viewers`,
      `${base}/email-accounts/acc-1/viewers`,
      `${base}/email-accounts/acc-1/viewers/user-2`,
      `${base}/classifications`,
      `${base}/classifications`,
      `${base}/classifications/cls-1`,
      `${base}/messages?accountId=acc-1&etiqueta=SP`,
      `${base}/messages/msg-1`,
      `${base}/messages/msg-1/raw`,
      `${base}/messages/msg-1/attachments`,
      `${base}/messages/msg-1/attachments/att-1`,
      `${base}/messages/msg-1/annotation`,
      `${base}/visual-preferences`,
      `${base}/visual-preferences`,
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token-da-sessao');
    }
  });

  it('envia os DTOs exatos com o método correto', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.criarConta({
      provider: 'imap',
      providerDisplayName: 'Conta',
      externalAccountRef: 'caixa@exemplo.com',
      imapHost: 'imap.exemplo.com',
      imapPort: 143,
      imapSecure: false,
      imapUsername: 'caixa@exemplo.com',
      password: 'senha-da-caixa',
    });
    await cliente.criarClassificacao({
      tipo: 'pessoa',
      nomeCurto: 'Joao',
      regras: { remetentes: ['joao@exemplo.com'] },
    });
    await cliente.atualizarClassificacao('cls-1', {
      nomeCurto: 'João Silva', ativo: true,
    });
    await cliente.anotarMensagem('msg-1', { classificationId: 'cls-1' });
    await cliente.salvarVisualPreferences({ ambiente: null, modo: 'claro' });

    expect(chamadas.map((c) => c.init.method)).toEqual([
      'POST', 'POST', 'PATCH', 'PATCH', 'PUT',
    ]);
    expect(chamadas.map((c) => JSON.parse(String(c.init.body)))).toEqual([
      {
        provider: 'imap',
        providerDisplayName: 'Conta',
        externalAccountRef: 'caixa@exemplo.com',
        imapHost: 'imap.exemplo.com',
        imapPort: 143,
        imapSecure: false,
        imapUsername: 'caixa@exemplo.com',
        password: 'senha-da-caixa',
      },
      {
        tipo: 'pessoa',
        nomeCurto: 'Joao',
        regras: { remetentes: ['joao@exemplo.com'] },
      },
      { nomeCurto: 'João Silva', ativo: true },
      { classificationId: 'cls-1' },
      { ambiente: null, modo: 'claro' },
    ]);
  });

  it('codifica identificadores e omite filtros vazios', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.buscarMensagem('msg/1');
    await cliente.obterAnexo('msg 1', 'att/2');
    await cliente.listarMensagens({ texto: 'a&b', etiqueta: 'SP', accountId: 'acc-1' });
    await cliente.listarMensagens({ texto: '   ' });
    expect(chamadas.map((c) => c.url)).toEqual([
      'http://classixmail/api/v1/classixmail/messages/msg%2F1',
      'http://classixmail/api/v1/classixmail/messages/msg%201/attachments/att%2F2',
      'http://classixmail/api/v1/classixmail/messages?accountId=acc-1&etiqueta=SP&texto=a%26b',
      'http://classixmail/api/v1/classixmail/messages',
    ]);
  });

  it('baixa binários como Blob e propaga o erro publicado pela API', async () => {
    const baixado = new Response('conteúdo', {
      status: 200,
      headers: { 'content-type': 'message/rfc822' },
    });
    const fetchImpl = vi.fn(async () => baixado);
    const cliente = criarClienteClassixmail(
      'http://classixmail', 'token', fetchImpl as unknown as FetchImpl,
    );
    const blob = await cliente.obterMensagemCrua('msg-1');
    expect(await blob.text()).toBe('conteúdo');
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token');

    const bloqueado = vi.fn(async () => new Response(JSON.stringify({
      success: false,
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'Capacidade não publicada.',
        retryable: false,
      },
      trace_id: 'rastro-1',
    }), { status: 403, headers: { 'content-type': 'application/json' } }));
    const outro = criarClienteClassixmail(
      'http://classixmail', 'token', bloqueado as unknown as FetchImpl,
    );
    await expect(outro.obterAnexo('msg-1', 'att-1')).rejects.toBeInstanceOf(ApiError);
    await expect(outro.obterAnexo('msg-1', 'att-1')).rejects.toMatchObject({
      code: 'CAPABILITY_NOT_PUBLISHED', status: 403,
    });
  });

  it('usa apenas URLs públicas e os padrões locais', () => {
    expect(lerConfig({})).toEqual({
      coreUrl: 'http://127.0.0.1:3000',
      classixmailUrl: 'http://127.0.0.1:3002',
    });
    expect(lerConfig({
      VITE_APLICOM_CORE_URL: 'http://core/',
      VITE_CLASSIXMAIL_API_URL: 'http://classixmail/',
    })).toEqual({
      coreUrl: 'http://core',
      classixmailUrl: 'http://classixmail',
    });
  });
});
