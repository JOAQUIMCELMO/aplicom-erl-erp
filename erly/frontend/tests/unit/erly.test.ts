import { describe, expect, it } from 'vitest';
import { criarClienteErly } from '../../src/api/erly.js';
import { ApiError } from '../../src/api/http.js';

interface Chamada {
  url: string;
  init: RequestInit;
}

function clienteComRegistro() {
  const chamadas: Chamada[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { cliente: criarClienteErly('http://localhost:3012/', 'token', fetchImpl), chamadas };
}

describe('cliente da API do ERLy', () => {
  it('usa o prefixo oficial e o token da pessoa em todas as chamadas', async () => {
    const { cliente, chamadas } = clienteComRegistro();
    await cliente.listarConversas();
    await cliente.criarConversa('Dúvida sobre a AIDIA');
    await cliente.listarDocumentos();
    await cliente.listarTemplates();
    await cliente.listarPreferencias();
    await cliente.metadadoPlanoCota();

    expect(chamadas.map((item) => item.url)).toEqual([
      'http://localhost:3012/api/v1/erly/conversas',
      'http://localhost:3012/api/v1/erly/conversas',
      'http://localhost:3012/api/v1/erly/documentos',
      'http://localhost:3012/api/v1/erly/templates',
      'http://localhost:3012/api/v1/erly/preferencias',
      'http://localhost:3012/api/v1/erly/metadado/plano-cota',
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token');
    }
    expect(JSON.parse(String(chamadas[1]?.init.body))).toEqual({
      titulo: 'Dúvida sobre a AIDIA', retention_days: 30,
    });
  });

  it('codifica identificadores e mapeia variaveis para o contrato do backend', async () => {
    const { cliente, chamadas } = clienteComRegistro();
    await cliente.enviarMensagem('conversa/1', {
      conteudo: 'Como funciona a AIDIA?',
      documentoIds: ['doc-1'],
      templateId: 'tpl-1',
      variaveis: { nome: 'Maria' },
    });
    await cliente.listarAvaliacoes('conversa/1');
    await cliente.tentarCapacidade('ai.completion');

    expect(chamadas[0]?.url).toContain('/conversas/conversa%2F1/mensagens');
    expect(chamadas[1]?.url).toContain('/avaliacoes?conversation_id=conversa%2F1');
    expect(chamadas[2]?.url).toContain('/capacidades/ai.completion/executar');
    expect(JSON.parse(String(chamadas[0]?.init.body))).toEqual({
      conteudo: 'Como funciona a AIDIA?',
      documento_ids: ['doc-1'],
      template_id: 'tpl-1',
      variaveis: { nome: 'Maria' },
    });
  });

  it('preserva o bloqueio 403 da capacidade', async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'Esta capacidade ainda não foi publicada.',
        details: null,
      },
      trace_id: 'rastro-local',
    }), { status: 403 })) as typeof fetch;
    const cliente = criarClienteErly('http://localhost:3012', 'token', fetchImpl);

    const erro = await cliente.tentarCapacidade('moderation.check')
      .then(() => null).catch((valor: unknown) => valor);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).capability).toBeNull();
  });
});
