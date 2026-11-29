import { describe, expect, it, vi } from 'vitest';
import type { FetchImpl } from '../../src/api/http.js';
import { criarClienteClassixquesty } from '../../src/api/classixquesty.js';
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
  const cliente = criarClienteClassixquesty(
    'http://classixquesty', 'token-da-sessao', fetchImpl as unknown as FetchImpl,
  );
  return { cliente, chamadas, fetchImpl };
}

describe('cliente da API do CLASSIXQUESTY', () => {
  it('usa as rotas do backend e repassa o token em todas as chamadas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.saude();
    await cliente.listarFormularios();
    await cliente.criarFormulario({
      title: 'Pesquisa', description: 'Teste', anonymous: true,
      consentRequired: true, closesAt: '2026-12-31T23:59:00.000Z',
    });
    await cliente.buscarFormulario('f/1');
    await cliente.listarPerguntas('f-1');
    await cliente.criarPergunta('f-1', {
      key: 'nota', label: 'Nota', type: 'scale', required: true,
      options: ['1', '2'], position: 1,
    });
    await cliente.publicarFormulario('f-1', { actor: 'gestor' });
    await cliente.encerrarFormulario('f-1', { actor: 'gestor' });
    await cliente.convidarEmail('f-1', {
      email: 'ana@exemplo.com', message: 'Participe',
    });
    await cliente.publicarExterno('f-1');
    await cliente.lembrar('f-1', { email: 'ana@exemplo.com' });
    await cliente.listarRespostas('f-1');
    await cliente.registrarResposta('f-1', {
      participantKey: 'chave-1', consent: true,
      answers: [{ key: 'nota', value: 4 }], origin: 'e2e',
    });
    await cliente.anonimizarResposta('r-1', { actor: 'gestor' });
    await cliente.excluirResposta('r 1', { actor: 'gestor', policy: 'delete' });
    await cliente.relatorio('f-1');
    await cliente.listarEventos('f-1');

    const base = 'http://classixquesty';
    const api = `${base}/api/v1/classixquesty`;
    expect(chamadas.map((chamada) => chamada.url)).toEqual([
      `${base}/health`,
      `${api}/forms`,
      `${api}/forms`,
      `${api}/forms/f%2F1`,
      `${api}/forms/f-1/questions`,
      `${api}/forms/f-1/questions`,
      `${api}/forms/f-1/publish`,
      `${api}/forms/f-1/close`,
      `${api}/forms/f-1/invite`,
      `${api}/forms/f-1/publish-external`,
      `${api}/forms/f-1/remind`,
      `${api}/forms/f-1/responses`,
      `${api}/forms/f-1/responses`,
      `${api}/responses/r-1/anonymize`,
      `${api}/responses/r%201/exclude`,
      `${api}/forms/f-1/report`,
      `${api}/forms/f-1/events`,
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token-da-sessao');
    }
  });

  it('envia os DTOs exatos de formulários, perguntas, convites e respostas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.criarFormulario({
      title: 'Pesquisa', anonymous: false, consentRequired: true,
      closesAt: '2026-12-31T23:59:00.000Z',
    });
    await cliente.criarPergunta('f-1', {
      key: 'opcao', label: 'Opção', type: 'single_choice', required: false,
    });
    await cliente.publicarFormulario('f-1', { actor: 'gestor' });
    await cliente.encerrarFormulario('f-1', { actor: 'gestor' });
    await cliente.convidarEmail('f-1', { email: 'ana@exemplo.com' });
    await cliente.lembrar('f-1', {});
    await cliente.registrarResposta('f-1', {
      participantKey: 'chave-1', consent: true,
      answers: [{ key: 'opcao', value: 'Sim' }],
    });
    await cliente.anonimizarResposta('r-1', { actor: 'gestor' });
    await cliente.excluirResposta('r-1', { actor: 'gestor', policy: 'anonymize' });

    const corpos = chamadas.map((chamada) => JSON.parse(String(chamada.init.body)));
    expect(corpos).toEqual([
      {
        title: 'Pesquisa', anonymous: false, consentRequired: true,
        closesAt: '2026-12-31T23:59:00.000Z',
      },
      { key: 'opcao', label: 'Opção', type: 'single_choice', required: false },
      { actor: 'gestor' },
      { actor: 'gestor' },
      { email: 'ana@exemplo.com' },
      {},
      {
        participantKey: 'chave-1', consent: true,
        answers: [{ key: 'opcao', value: 'Sim' }],
      },
      { actor: 'gestor' },
      { actor: 'gestor', policy: 'anonymize' },
    ]);
  });

  it('usa apenas URLs públicas e os padrões locais', () => {
    expect(lerConfig({})).toEqual({
      coreUrl: 'http://127.0.0.1:3000',
      classixquestyUrl: 'http://127.0.0.1:3005',
    });
    expect(lerConfig({
      VITE_APLICOM_CORE_URL: 'http://core/',
      VITE_CLASSIXQUESTY_API_URL: 'http://classixquesty/',
    })).toEqual({
      coreUrl: 'http://core',
      classixquestyUrl: 'http://classixquesty',
    });
  });
});
