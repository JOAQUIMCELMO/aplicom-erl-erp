import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, blocoHomologacao, escapar, renderAgenda,
  renderHomologacao, renderLogin, renderMfa, renderOrdens, renderShell,
  renderVeiculos, renderVisaoGeral,
} from '../../src/ui/render.js';
import type { OrdemServico, Veiculo } from '../../src/types.js';

const veiculo: Veiculo = {
  id: '11111111-1111-1111-1111-111111111111',
  customerName: 'Cliente A',
  customerEmail: 'cliente@exemplo.com',
  make: 'Marca',
  model: 'Modelo',
  plate: 'ABC1C34',
};

const ordem: OrdemServico = {
  id: '22222222-2222-2222-2222-222222222222',
  vehicleId: veiculo.id,
  plate: 'ABC1C34',
  diagnostic: 'Troca de óleo',
  entryAt: '2026-01-01T00:00:00.000Z',
  status: 'draft',
  budget: {
    id: '33333333-3333-3333-3333-333333333333',
    totalCents: 12500,
    status: 'draft',
  },
};

describe('renderização com APLICOM Vision', () => {
  it('escapa toda saída dinâmica', () => {
    expect(escapar('<script>alert(1)</script>')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );
    expect(escapar('&"\'')).toBe('&amp;&quot;&#39;');
    expect(escapar(null)).toBe('');
  });

  it('mantém aviso permanente de homologação em todas as telas', () => {
    const telas = [
      renderLogin(),
      renderMfa(),
      renderShell('visao-geral', renderVisaoGeral({
        veiculos: 1, ordensAbertas: 1, agendamentos: 0, pecasSaldoBaixo: 0,
      })),
      renderShell('veiculos', renderVeiculos([veiculo])),
      renderShell('ordens', renderOrdens([ordem], ordem)),
      renderShell('agenda', renderAgenda([], [])),
      renderShell('homologacao', renderHomologacao()),
    ];
    for (const tela of telas) {
      expect(tela).toContain('A HOMOLOGAR');
      expect(tela).toContain('vehicle.data_query');
      expect(tela).toContain('fiscal.document_process');
      expect(tela).toContain('nenhum documento fiscal é processado');
    }
    expect(blocoHomologacao()).toContain(AVISO_HOMOLOGACAO.slice(0, 40));
  });

  it('mostra as cinco seções e usa tokens do shell Vision', () => {
    const tela = renderShell('visao-geral', renderVisaoGeral({
      veiculos: 2, ordensAbertas: 1, agendamentos: 1, pecasSaldoBaixo: 0,
    }));
    for (const secao of [
      'visao-geral', 'veiculos', 'ordens', 'agenda', 'homologacao',
    ]) {
      expect(tela).toContain(`data-secao="${secao}"`);
    }
    expect(tela).toContain('cm-shell__header');
    expect(tela).toContain('cm-shell__nav');
    expect(tela).toContain('cm-shell__main');
    expect(tela).toContain('cm-shell__footer');
    expect(tela).toContain('Indicadores da OFICINA');
  });

  it('não exibe rótulo de origem em placa nativa K–Z', () => {
    const nativa: Veiculo = { ...veiculo, plate: 'ABC1K34' };
    const tela = renderVeiculos([nativa], nativa, [{
      id: 'p-1', plate: 'ABC1K34', validFrom: '2026-01-01T00:00:00.000Z',
    }]);
    expect(tela).toContain('Origem não declarada');
    expect(tela).not.toContain('Derivada de placa cinza');
  });

  it('detalha a ordem sem exibir segredo ou documento fiscal', () => {
    const tela = renderOrdens([ordem], ordem, [], [], []);
    expect(tela).toContain('Troca de óleo');
    expect(tela).toContain('Orçamento');
    expect(tela).toContain('Nenhum documento fiscal é processado');
    expect(tela).toContain('fiscal.document_process');
    expect(tela).not.toMatch(/fiscalToken|bankToken|apiKey|cardNumber/i);
    expect(tela).not.toContain('<input type="file"');
  });

  it('P2: mensagens de login e MFA são exibidas e anunciadas', () => {
    const mensagem = { tipo: 'erro' as const, texto: 'Falha de acesso.' };
    expect(renderLogin(mensagem)).toContain('role="alert"');
    expect(renderLogin(mensagem)).toContain('Falha de acesso.');
    expect(renderMfa(mensagem)).toContain('role="alert"');
    expect(renderMfa(mensagem)).toContain('Falha de acesso.');
  });

  it('P2: acessibilidade estrutural em cartões e tabelas', () => {
    const html = renderVisaoGeral({
        veiculos: 1, ordensAbertas: 1, agendamentos: 0, pecasSaldoBaixo: 0,
      });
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
