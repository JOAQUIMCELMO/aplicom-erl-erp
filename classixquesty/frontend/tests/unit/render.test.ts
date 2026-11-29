import {
  densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, escapar, renderAviso, renderErro, renderFormularios,
  renderHomologacao, renderLogin, renderMfa, renderRelatorios,
  renderRespostas, renderShell, renderVisaoGeral,
} from '../../src/ui/render.js';
import type {
  EventoFormulario, Formulario, Pergunta, Relatorio, Resposta,
} from '../../src/types.js';

const formulario: Formulario = {
  id: 'f-1',
  title: 'Pesquisa anual',
  description: 'Avaliação interna',
  status: 'draft',
  anonymous: true,
  consentRequired: true,
  closesAt: '2026-12-31T23:59:00.000Z',
  version: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const pergunta: Pergunta = {
  id: 'p-1',
  formId: 'f-1',
  key: 'nota',
  label: 'Como você avalia?',
  type: 'scale',
  required: true,
  options: null,
  position: 1,
};

const resposta: Resposta = {
  id: 'r-1',
  formId: 'f-1',
  anonymous: true,
  consent: true,
  answers: [{ key: 'nota', value: 4 }],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const relatorio: Relatorio = {
  total: 2,
  porPergunta: [{
    key: 'nota', label: 'Como você avalia?', type: 'scale',
    contagem: 2, distribuicao: { '4': 2 },
  }],
  minimoAmostral: 5,
};

const eventos: EventoFormulario[] = [
  { type: 'create', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' },
];

describe('renderização — apenas APLICOM Vision', () => {
  it('escapa HTML em texto e atributos', () => {
    expect(escapar('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    );
    expect(escapar("O'Brian")).toBe('O&#39;Brian');
  });

  it('mantém aviso visível sobre survey.create e notification.push', () => {
    for (const trecho of [
      'A HOMOLOGAR', 'survey.create', 'notification.push',
      'Nenhuma publicação externa', 'nenhum lembrete push', 'email.send',
    ]) {
      expect(AVISO_HOMOLOGACAO).toContain(trecho);
    }
    for (const html of [
      renderLogin(), renderMfa(), renderShell('visao-geral', ''),
    ]) {
      expect(html).toContain('A HOMOLOGAR');
      expect(html).toContain('survey.create');
      expect(html).toContain('notification.push');
      expect(html).toContain('Nenhuma publicação externa');
      expect(html).toContain(visual.badgeWarning);
    }
  });

  it('login usa tokens do APLICOM Vision e não contém credenciais', () => {
    const html = renderLogin();
    expect(html).toContain(shellRegions.root);
    expect(html).toContain(visual.card);
    expect(html).toContain(visual.buttonPrimary);
    expect(html).toContain('APLICOM_CLASSIXQUESTY');
    expect(html).not.toMatch(/client_secret|api[_-]?key|smtp|sendgrid|mailgun/i);
    expect(html).not.toMatch(/apiToken|clientSecret|providerKey|surveyToken/i);
  });

  it('MFA e shell usam classes publicadas', () => {
    expect(renderMfa()).toContain(visual.input);
    const html = renderShell('formularios', '<p>conteúdo</p>');
    expect(html).toContain(shellRegions.header);
    expect(html).toContain(shellRegions.nav);
    expect(html).toContain(shellRegions.main);
    expect(html).toContain(shellRegions.footer);
    expect(html).toContain(layout.container);
    expect(html).toContain(layout.sections);
    expect(html).toContain(densities.confortavel);
    expect(html).toContain('aria-current="page"');
  });

  it('erro e aviso escapam mensagem recebida', () => {
    expect(renderErro('<script>x</script>')).toContain('&lt;script&gt;');
    expect(renderAviso('<script>x</script>')).toContain('&lt;script&gt;');
  });

  it('visão geral mostra os três contadores e o aviso', () => {
    const html = renderVisaoGeral({ formularios: 2, respostas: 3, convites: 4 });
    expect(html).toContain('Formulários cadastrados');
    expect(html).toContain('Respostas registradas');
    expect(html).toContain('Convites por e-mail');
    expect(html).toContain(visual.table);
    expect(html).toContain('nenhum lembrete push foi realizado');
  });

  it('formulários mostram criação, perguntas, ações e bloqueios seguros', () => {
    const html = renderFormularios(
      [{ ...formulario, title: '<b>Pesquisa</b>' }],
      [pergunta], 'f-1', eventos,
    );
    expect(html).not.toContain('<b>Pesquisa</b>');
    expect(html).toContain('&lt;b&gt;Pesquisa&lt;/b&gt;');
    expect(html).toContain('data-action="criar-formulario"');
    expect(html).toContain('name="anonymous"');
    expect(html).toContain('name="consentRequired"');
    expect(html).toContain('name="closesAt"');
    expect(html).toContain('data-action="criar-pergunta"');
    expect(html).toContain('data-action="publicar-formulario"');
    expect(html).toContain('data-action="encerrar-formulario"');
    expect(html).toContain('data-action="convidar-email"');
    expect(html).toContain('data-action="publicar-externo"');
    expect(html).toContain('data-action="lembrar"');
    expect(html).toContain('bloqueado');
    expect(html).toContain('create');
    expect(html).toContain('Escala');
  });

  it('respostas não expõem identidade e oferecem LGPD', () => {
    const html = renderRespostas(
      [{ ...resposta, answers: [{ key: 'nota', value: '<script>4</script>' }] }],
      [formulario], [pergunta], 'f-1',
    );
    expect(html).not.toContain('<script>4</script>');
    expect(html).toContain('&lt;script&gt;4&lt;/script&gt;');
    expect(html).toContain('Anônima — sem identidade');
    expect(html).toContain('Nenhuma identidade de participante é exibida');
    expect(html).toContain('data-action="registrar-resposta"');
    expect(html).toContain('data-action="anonimizar-resposta"');
    expect(html).toContain('data-action="excluir-resposta"');
    expect(html).toContain('name="policy"');
  });

  it('relatórios agregam por pergunta com mínimo amostral e sem participante', () => {
    const html = renderRelatorios(
      {
        ...relatorio,
        porPergunta: [{
          ...relatorio.porPergunta[0]!, label: '<b>Como você avalia?</b>',
        }],
      },
      [formulario], 'f-1',
    );
    expect(html).not.toContain('<b>Como você avalia?</b>');
    expect(html).toContain('&lt;b&gt;Como você avalia?&lt;/b&gt;');
    expect(html).toContain('Mínimo amostral');
    expect(html).toContain('Nenhum dado de participante aparece neste relatório');
    expect(html).toContain(visual.table);
  });

  it('homologação declara as três capacidades sem credencial', () => {
    const html = renderHomologacao();
    expect(html).toContain('email.send');
    expect(html).toContain('Executável — demo determinística');
    expect(html).toContain('survey.create');
    expect(html).toContain('notification.push');
    expect(html).toContain('A HOMOLOGAR');
    expect(html).toContain('Nenhuma credencial de provedor');
    expect(html).not.toMatch(/apiToken|clientSecret|providerKey|surveyToken/i);
  });

  it('P2: mensagens de login e MFA são exibidas e anunciadas', () => {
    const mensagem = { tipo: 'erro' as const, texto: 'Falha de acesso.' };
    expect(renderLogin(mensagem)).toContain('role="alert"');
    expect(renderLogin(mensagem)).toContain('Falha de acesso.');
    expect(renderMfa(mensagem)).toContain('role="alert"');
    expect(renderMfa(mensagem)).toContain('Falha de acesso.');
  });

  it('P2: acessibilidade estrutural em cartões e tabelas', () => {
    const html = renderVisaoGeral({ formularios: 2, respostas: 3, convites: 4 });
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
