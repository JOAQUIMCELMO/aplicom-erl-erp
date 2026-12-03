import { describe, expect, it } from 'vitest';
import {
  AVISO_FINAL, AVISO_HOMOLOGACAO, blocoHomologacao, cartao, escapar,
  renderAviso, renderCobertura, renderEntregas, renderErro, renderHomologacao,
  renderLogin, renderMfa, renderRotas, renderShell, renderVisaoGeral,
} from '../../src/ui/render.js';
import type {
  Entrega, Entregador, OpcaoEntrega, RelatorioEntregas, Rota, Veiculo, Zona,
} from '../../src/types.js';

const criado = '2026-01-01T00:00:00.000Z';

const zona: Zona = {
  id: '11111111-1111-1111-1111-111111111111', tenantId: 'tenant-1',
  code: 'ZONA-1', name: 'Centro <script>', cepPrefix: '013',
  active: true, createdAt: criado,
};

const opcao: OpcaoEntrega = {
  id: '22222222-2222-2222-2222-222222222222', tenantId: 'tenant-1',
  code: 'LOCAL', description: 'Entrega local', amountCents: 1500,
  active: true, createdAt: criado,
};

const veiculo: Veiculo = {
  id: '33333333-3333-3333-3333-333333333333', tenantId: 'tenant-1',
  code: 'VEI-1', plate: 'ABC1C34', originalPlate: 'ABC1234',
  plateRule: 'mercosul', model: 'Van', capacityKg: 500,
  active: true, createdAt: criado,
};

const entregador: Entregador = {
  id: '44444444-4444-4444-4444-444444444444', tenantId: 'tenant-1',
  code: 'ENT-1', name: 'Maria', active: true, createdAt: criado,
};

const rota: Rota = {
  id: '55555555-5555-5555-5555-555555555555', code: 'ROTA-1',
  vehicleId: veiculo.id, driverId: entregador.id,
  startsAt: criado, endsAt: '2026-01-01T04:00:00.000Z',
  status: 'planned', createdAt: criado,
  deliveries: [{
    id: '66666666-6666-6666-6666-666666666666',
    deliveryNumber: 'ENT-1', status: 'assigned', position: 1,
  }],
};

const entrega: Entrega = {
  id: '77777777-7777-7777-7777-777777777777',
  deliveryNumber: 'ENT-1', idempotencyKey: 'ent-1234',
  reference: 'PEDIDO-999', zoneId: zona.id,
  deliveryOptionId: opcao.id, recipientName: 'Ana', address: 'Rua A, 1',
  cep: '01310-100', scheduledFrom: criado,
  scheduledTo: '2026-01-01T04:00:00.000Z', status: 'assigned',
  routeId: rota.id, position: 1, createdAt: criado,
  checkpoints: [{
    status: 'assigned', note: 'Atribuída', actor: 'gestor', createdAt: criado,
  }],
  proof: null,
  notifications: [{
    executionId: 'exec-1', traceId: 'rastro-1',
    connectorVersion: '1.0.0', idempotencyKey: 'entregas-saida-1',
  }],
};

const relatorio: RelatorioEntregas = {
  groupBy: 'zone', deliveryCount: 1, groups: [{ key: 'ZONA-1', count: 1 }],
};

const contadores = {
  zonas: 1, opcoes: 1, veiculos: 1, entregadores: 1, rotas: 1, entregas: 1,
};

describe('renderização da APLICOM ENTREGAS com APLICOM Vision', () => {
  it('escapa toda saída dinâmica', () => {
    expect(escapar('<script>alert(1)</script>'))
      .toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapar('&"\'')).toBe('&amp;&quot;&#39;');
    expect(escapar(null)).toBe('');
    expect(escapar(undefined)).toBe('');
    const tela = renderCobertura({
      zonas: [zona], opcoes: [], veiculos: [], entregadores: [],
    });
    expect(tela).toContain('&lt;script&gt;');
    expect(tela).not.toContain('<script>');
  });

  it('mantém aviso permanente de homologação em todas as telas', () => {
    const telas = [
      renderLogin(),
      renderMfa(),
      renderShell('visao-geral', renderVisaoGeral({ contadores })),
      renderShell('cobertura-frota', renderCobertura({
        zonas: [], opcoes: [], veiculos: [], entregadores: [],
      })),
      renderShell('rotas', renderRotas({
        rotas: [], veiculos: [], entregadores: [],
      })),
      renderShell('entregas', renderEntregas({
        entregas: [], zonas: [], opcoes: [], rotas: [],
      })),
      renderShell('homologacao', renderHomologacao()),
    ];
    for (const tela of telas) {
      expect(tela).toContain('A HOMOLOGAR');
      expect(tela).toContain('shipping.quote');
      expect(tela).toContain('tracking.query');
      expect(tela).toContain('Nenhuma cotação com transportadora');
    }
    expect(blocoHomologacao()).toContain(AVISO_HOMOLOGACAO.slice(0, 40));
    expect(AVISO_FINAL).toContain('Nenhuma cotação externa foi consultada');
  });

  it('mostra as cinco seções e usa tokens do shell Vision', () => {
    const tela = renderShell(
      'visao-geral', renderVisaoGeral({ contadores, relatorio }),
    );
    for (const secao of [
      'visao-geral', 'cobertura-frota', 'rotas', 'entregas', 'homologacao',
    ]) {
      expect(tela).toContain(`data-secao="${secao}"`);
    }
    expect(tela).toContain('cm-shell__header');
    expect(tela).toContain('cm-shell__nav');
    expect(tela).toContain('cm-shell__main');
    expect(tela).toContain('cm-shell__footer');
    expect(tela).toContain('Indicadores da APLICOM ENTREGAS');
    expect(tela).toContain('aria-current="page"');
    expect(tela).toContain('ZONA-1');
  });

  it('mostra cobertura, frota e conversão local de placa', () => {
    const tela = renderCobertura({
      zonas: [zona], opcoes: [opcao], veiculos: [veiculo], entregadores: [entregador],
    });
    expect(tela).toContain('ABC1C34');
    expect(tela).toContain('ABC1234');
    expect(tela).toContain('mercosul');
    expect(tela).toContain('R$');
    expect(tela).toContain('Nenhuma transportadora externa é consultada');
    expect(tela).not.toMatch(/carrierToken|trackingToken|apiKey|clientSecret/i);
  });

  it('oferece rotas, atribuição e bloqueios fail-closed nas entregas', () => {
    const telaRotas = renderRotas({
      rotas: [rota], rota, veiculos: [veiculo], entregadores: [entregador],
    });
    expect(telaRotas).toContain('data-action="iniciar-rota"');
    expect(telaRotas).toContain('data-action="cancelar-rota"');
    expect(telaRotas).toContain('Planejada');
    expect(telaRotas).toContain('ENT-1');

    const telaEntregas = renderEntregas({
      entregas: [entrega], entrega, zonas: [zona], opcoes: [opcao],
      rotas: [rota], chaveSugerida: 'ent-1234',
    });
    expect(telaEntregas).toContain('data-action="atribuir-entrega"');
    expect(telaEntregas).toContain('data-action="concluir-entrega"');
    expect(telaEntregas).toContain('data-action="tentar-cotacao"');
    expect(telaEntregas).toContain('data-action="tentar-rastreio"');
    expect(telaEntregas).toContain('exec-1');
    expect(telaEntregas).toContain('rastro-1');
    expect(telaEntregas).toContain('entregas-saida-1');
    expect(telaEntregas).toContain('email.send');
    expect(telaEntregas).not.toContain('Pago');
  });

  it('explica as capacidades executáveis e as bloqueadas', () => {
    const tela = renderHomologacao();
    expect(tela).toContain('Executável — demo determinística');
    expect(tela).toContain('APLICOM ENTREGAS');
    expect(tela).toContain('WEBNETSHOP');
    expect(tela).not.toContain('CLASSIXMAIL');
    expect(tela).toContain('Nenhum segredo de fornecedor');
    expect(renderErro('falha')).toContain('role="alert"');
    expect(renderAviso('concluído')).toContain('role="status"');
    expect(cartao('Título', '<p>Teste</p>')).toContain('<p>Teste</p>');
  });

  it('P2: mensagens de login e MFA são exibidas e anunciadas', () => {
    const mensagem = { tipo: 'erro' as const, texto: 'Falha de acesso.' };
    expect(renderLogin(mensagem)).toContain('role="alert"');
    expect(renderLogin(mensagem)).toContain('Falha de acesso.');
    expect(renderMfa(mensagem)).toContain('role="alert"');
    expect(renderMfa(mensagem)).toContain('Falha de acesso.');
  });

  it('P2: acessibilidade estrutural em cartões e tabelas', () => {
    const html = renderVisaoGeral({ contadores });
    expect(html).toMatch(/<h2\b/);
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
  });

  it('P3: link de pulo e main identificados no shell', () => {
    const html = renderShell('visao-geral', '<p>conteúdo</p>');
    expect(html).toContain('class="cm-skip-link"');
    expect(html).toContain('href="#conteudo"');
    expect(html).toContain('Pular para o conteúdo');
    expect(html).toMatch(/<main[^>]*id="conteudo"/);
  });

  it('P3: autenticação declara autocomplete e MFA usa teclado numérico', () => {
    const login = renderLogin();
    expect(login).toContain('autocomplete="username"');
    expect(login).toContain('autocomplete="current-password"');
    expect(login).toContain('autocomplete="off"');
    const mfa = renderMfa();
    expect(mfa).toContain('autocomplete="one-time-code"');
    expect(mfa).toContain('inputmode="numeric"');
    expect(mfa).toContain('maxlength="6"');
  });
});
