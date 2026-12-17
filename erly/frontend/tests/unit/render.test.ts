import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, blocoHomologacao, cartao, escapar, renderAviso,
  renderConversa, renderContexto, renderErro, renderHomologacao, renderLogin,
  renderManual, renderMfa, renderPrompts, renderShell,
} from '../../src/ui/render.js';

describe('renderização APLICOM_V1 do ERLy', () => {
  it('escapa toda saída dinâmica', () => {
    expect(escapar('<script>alert(1)</script>')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );
    expect(escapar('"aspas" & \'simples\'')).toBe(
      '&quot;aspas&quot; &amp; &#39;simples&#39;',
    );
  });

  it('mantém aviso permanente de homologação em todas as telas', () => {
    expect(AVISO_HOMOLOGACAO).toContain('consulta determinística');
    expect(AVISO_HOMOLOGACAO).toContain('A HOMOLOGAR');
    for (const tela of [
      renderLogin(), renderMfa(), renderManual(), renderPrompts([]),
      renderContexto([]), renderHomologacao(null),
      renderConversa({
        conversas: [], conversaSelecionada: null, historico: [],
        resposta: null, avaliacoes: [],
      }),
    ]) {
      expect(tela).toContain(AVISO_HOMOLOGACAO.replaceAll('&', '&amp;').replaceAll("'", '&#39;'));
    }
  });

  it('usa somente regiões e componentes publicados pelo Vision', () => {
    const tela = renderShell('conversa', cartao('Conteúdo', '<p>Texto</p>'));
    for (const classe of [
      'cm-shell', 'cm-shell__header', 'cm-shell__nav', 'cm-shell__main',
      'cm-shell__footer', 'cm-density--confortavel', 'cm-button', 'cm-card',
      'cm-alert',
    ]) {
      expect(tela).toContain(classe);
    }
    expect(tela).not.toContain('style=');
    expect(tela).not.toContain('<link');
    expect(tela).not.toContain('<script');
  });

  it('mostra fontes e modo da resposta sem permitir HTML injetado', () => {
    const tela = renderConversa({
      conversas: [{
        id: 'c1', titulo: 'Dúvida', status: 'aberta', retentionDays: 30,
        createdAt: '2026-01-01', updatedAt: '2026-01-01',
      }],
      conversaSelecionada: {
        id: 'c1', titulo: 'Dúvida', status: 'aberta', retentionDays: 30,
        createdAt: '2026-01-01', updatedAt: '2026-01-01',
      },
      historico: [{
        id: 'm1', conversationId: 'c1', role: 'assistant', content: '<b>resposta</b>',
        origem: 'consulta_oficial', templateId: null, templateVersion: null,
        moderation: 'aprovado', executionId: null, traceId: 'rastro-1',
        createdAt: '2026-01-01',
      }],
      resposta: {
        conversa_id: 'c1', mensagem_id: 'm1',
        resposta: {
          mensagem_id: 'm1', texto: 'Texto oficial', fontes: ['aplicom-aidia/README.md'],
          modo: 'consulta_oficial', situacao: 'fundamentado',
          capacidade_ia: 'ai.completion', situacao_ia: 'a_homologar',
        },
        contexto: [], trace_id: 'rastro-1',
      },
      avaliacoes: [],
    });
    expect(tela).not.toContain('<b>resposta</b>');
    expect(tela).toContain('&lt;b&gt;resposta&lt;/b&gt;');
    expect(tela).toContain('Fontes: aplicom-aidia/README.md');
    expect(tela).toContain('consulta_oficial');
  });

  it('oferece teste de bloqueio das três capacidades', () => {
    const tela = renderHomologacao({
      modelos: [], situacao: 'sem_modelo_homologado', motivo: 'Sem modelo publicado.',
    });
    for (const codigo of ['ai.completion', 'embedding.create', 'moderation.check']) {
      expect(tela).toContain(`data-id="${codigo}"`);
    }
    expect(tela).toContain('email.send');
  });

  it('renderiza mensagens de erro e aviso com classes do padrão', () => {
    expect(renderErro('<perigo>')).toContain('cm-alert--error');
    expect(renderErro('<perigo>')).toContain('&lt;perigo&gt;');
    expect(renderAviso('Tudo certo')).toContain('cm-alert--info');
    expect(blocoHomologacao()).toContain('cm-badge');
  });

  it('mostra erro visível nas telas de login e MFA', () => {
    const aviso = { tipo: 'erro' as const, texto: 'Senha ou tenant inválidos.' };
    expect(renderLogin(aviso)).toContain('Senha ou tenant inválidos.');
    expect(renderLogin(aviso)).toContain('cm-alert--error');
    expect(renderMfa(aviso)).toContain('Senha ou tenant inválidos.');
  });

  it('não apresenta fontes quando a saída foi bloqueada e mostra o ID da mensagem', () => {
    const conversa = {
      id: 'c1', titulo: 'Dúvida', status: 'aberta', retentionDays: 30,
      createdAt: '2026-01-01', updatedAt: '2026-01-01',
    };
    const tela = renderConversa({
      conversas: [conversa], conversaSelecionada: conversa, historico: [],
      avaliacoes: [], documentos: [],
      resposta: {
        conversa_id: 'c1', mensagem_id: 'm1',
        resposta: {
          mensagem_id: 'm-bloqueada',
          texto: 'A resposta foi bloqueada pela política local antes de ser exibida.',
          fontes: [], modo: 'consulta_oficial', situacao: 'bloqueado_pela_politica',
          capacidade_ia: 'ai.completion', situacao_ia: 'a_homologar',
        },
        contexto: [], trace_id: 'rastro-1',
      },
    });
    expect(tela).toContain('m-bloqueada');
    expect(tela).toContain('bloqueado_pela_politica');
    expect(tela).toContain('nenhuma — saída bloqueada antes da exibição');
    expect(tela).not.toContain('aplicom-aidia/README.md');
  });

  it('oferece seleção de documentos do tenant na pergunta', () => {
    const conversa = {
      id: 'c1', titulo: 'Dúvida', status: 'aberta', retentionDays: 30,
      createdAt: '2026-01-01', updatedAt: '2026-01-01',
    };
    const tela = renderConversa({
      conversas: [conversa], conversaSelecionada: conversa, historico: [], resposta: null,
      avaliacoes: [],
      documentos: [{
        id: 'doc-1', titulo: 'Guia', trecho: 'Regra autorizada.', origem: 'guia-interno',
      }],
    });
    expect(tela).toContain('name="documento_ids"');
    expect(tela).toContain('value="doc-1"');
    expect(tela).toContain('guia-interno: Regra autorizada.');
  });

  it('P6: oferece dicas de preenchimento em login e MFA e títulos h2 nos cartões', () => {
    const login = renderLogin();
    const mfa = renderMfa();
    expect(login).toContain('autocomplete="username"');
    expect(login).toContain('autocomplete="current-password"');
    expect(login).toContain('autocomplete="off"');
    expect(mfa).toContain('autocomplete="one-time-code"');
    expect(mfa).toContain('inputmode="numeric"');
    expect(mfa).toContain('maxlength="6"');
    expect(cartao('Título', '<p>Texto</p>')).toContain('<h2 class="cm-heading">Título</h2>');
  });

  it('P6: oferece link de pulo e tabelas com legenda e escopo', () => {
    const shell = renderShell('conversa', cartao('Conteúdo', '<p>Texto</p>'));
    expect(shell).toContain('cm-skip-link');
    expect(shell).toContain('href="#conteudo"');
    expect(shell).toContain('id="conteudo"');

    const telas = [
      renderConversa({ conversas: [], conversaSelecionada: null, historico: [], resposta: null, avaliacoes: [] }),
      renderPrompts([]),
      renderContexto([]),
      renderHomologacao(null),
    ];
    for (const tela of telas) {
      expect(tela).toContain('<caption');
      expect(tela).toContain('scope="col"');
    }
  });

  it('oferece exportação de dados e metadado de plano e cota', () => {
    const contexto = renderContexto([], {
      tipo: 'exportar', registros: 1,
      dados: { conversas: [], mensagens: [], avaliacoes: [] },
    });
    expect(contexto).toContain('data-tipo="exportar"');
    expect(contexto).toContain('Exportação: 1 conversa(s)');
    const homologacao = renderHomologacao(null, {
      aplicativo: 'APLICOM AIDIA', plano: null, cota: null,
      situacao: 'nao_publicado_nesta_fatia',
      fontes: ['PROTOCOLO_OPERACIONAL.md'], motivo: 'Sem valores publicados.',
    });
    expect(homologacao).toContain('Metadado de plano e cota');
    expect(homologacao).toContain('nao_publicado_nesta_fatia');
  });
});
