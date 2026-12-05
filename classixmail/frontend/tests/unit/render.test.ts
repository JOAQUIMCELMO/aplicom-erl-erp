import {
  densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import type { Classificacao, MensagemComAnotacao } from '../../src/types.js';
import {
  escapar, renderAcervo, renderContas, renderDetalheMensagem, renderErro,
  renderEtiquetas, renderLogin, renderMfa, renderShell,
} from '../../src/ui/render.js';

const classificacao: Classificacao = {
  id: 'cls-1',
  tipo: 'fabrica',
  nomeCurto: 'SP',
  nomeExibicao: 'Fábrica São Paulo',
  regras: { dominios: ['sp.com.br'] },
  ativo: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const mensagem: MensagemComAnotacao = {
  mensagem: {
    id: 'msg-1',
    accountId: 'acc-1',
    provider: 'imap',
    providerDisplayName: 'Conta principal',
    externalMessageId: 'pedido-1@sp.com.br',
    rawSha256: 'abc123',
    subject: 'Pedido 123',
    fromAddress: 'compras@sp.com.br',
    fromName: 'Compras SP',
    toAddresses: ['arquivo@empresa-a.com'],
    ccAddresses: [],
    sentAt: '2026-12-01T10:00:00.000Z',
    receivedAt: '2026-12-01T10:00:01.000Z',
    bodyText: 'Segue o pedido.',
    hasAttachments: true,
    attachmentCount: 1,
  },
  anotacao: {
    id: 'ano-1',
    messageId: 'msg-1',
    classificationId: 'cls-1',
    etiqueta: 'SP',
    etiquetaManual: false,
  },
  classificacao,
};

describe('renderização — apenas APLICOM Vision', () => {
  it('escapa HTML em texto e atributos', () => {
    expect(escapar('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    );
    expect(escapar("O'Brian")).toBe('O&#39;Brian');
  });

  it('login usa tokens do APLICOM Vision e não contém segredos de provedor', () => {
    const html = renderLogin();
    expect(html).toContain(shellRegions.root);
    expect(html).toContain(visual.card);
    expect(html).toContain(visual.buttonPrimary);
    expect(html).not.toMatch(/client_secret|api[_-]?key|smtp|sendgrid|mailgun/i);
    expect(html).toContain('APLICOM_CLASSIXMAIL');
  });

  it('MFA e shell usam classes publicadas', () => {
    expect(renderMfa()).toContain(visual.input);
    const html = renderShell('acervo', '<p>conteúdo</p>');
    expect(html).toContain(shellRegions.header);
    expect(html).toContain(shellRegions.nav);
    expect(html).toContain(shellRegions.main);
    expect(html).toContain(shellRegions.footer);
    expect(html).toContain(layout.container);
    expect(html).toContain(layout.sections);
    expect(html).toContain(densities.confortavel);
    expect(html).toContain('aria-current="page"');
  });

  it('erro escapa mensagem recebida', () => {
    expect(renderErro('<script>x</script>')).toContain('&lt;script&gt;');
  });

  it('acervo mostra mensagem, etiqueta e filtros sem oferecer envio', () => {
    const html = renderAcervo(
      [mensagem],
      { etiqueta: 'SP' },
      [],
      [classificacao],
    );
    expect(html).toContain('Pedido 123');
    expect(html).toContain('Compras SP');
    expect(html).toContain('cm-badge');
    expect(html).toContain('data-action="filtrar-mensagens"');
    expect(html).toContain('data-action="abrir-mensagem"');
    expect(html).not.toContain('data-action="enviar-campanha"');
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
  });

  it('acervo vazio explica que nada é simulado', () => {
    const html = renderAcervo([], {}, [], []);
    expect(html).toContain('Nenhuma mensagem arquivada');
  });

  it('contas avisam que o segredo fica no Core e escapam dados', () => {
    const html = renderContas([{
      id: 'acc-1',
      ownerUserId: 'user-1',
      provider: 'imap',
      providerDisplayName: '<b>Conta</b>',
      externalAccountRef: 'caixa@exemplo.com',
      imapUsername: 'caixa<script>@exemplo.com',
      imapSecure: true,
      mailbox: 'INBOX',
      status: 'active',
      lastSyncedAt: null,
    }], 'user-1');
    expect(html).toContain('&lt;b&gt;Conta&lt;/b&gt;');
    expect(html).toContain('caixa&lt;script&gt;@exemplo.com');
    expect(html).toContain('data-action="criar-conta"');
    expect(html).toContain('data-action="sincronizar-conta"');
    expect(html).toContain('APLICOM Core');
  });

  it('leitor autorizado não recebe ação de sincronizar', () => {
    const html = renderContas([{
      id: 'acc-1',
      ownerUserId: 'outro-user',
      provider: 'imap',
      providerDisplayName: 'Conta',
      externalAccountRef: 'caixa@exemplo.com',
      imapUsername: 'caixa@exemplo.com',
      imapSecure: true,
      mailbox: 'INBOX',
      status: 'active',
      lastSyncedAt: null,
    }], 'user-1');
    expect(html).not.toContain('data-action="sincronizar-conta"');
    expect(html).toContain('Leitor autorizado');
  });

  it('etiquetas permitem criar e editar regras determinísticas', () => {
    const html = renderEtiquetas([classificacao], classificacao);
    expect(html).toContain('data-action="criar-etiqueta"');
    expect(html).toContain('data-action="atualizar-etiqueta"');
    expect(html).toContain('name="dominios"');
    expect(html).toContain('Fábrica São Paulo');
    expect(html).toContain('Domínios: 1');
  });

  it('detalhe da mensagem mostra cópia fiel, anexos e ajuste manual', () => {
    const html = renderDetalheMensagem(
      mensagem,
      [{
        id: 'att-1',
        filename: 'pedido.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
        sha256: 'hash-do-anexo',
      }],
      [classificacao],
    );
    expect(html).toContain('data-action="baixar-eml"');
    expect(html).toContain('data-action="baixar-anexo"');
    expect(html).toContain('data-attachment-id="att-1"');
    expect(html).toContain('data-action="anotar-mensagem"');
    expect(html).toContain('hash-do-anexo');
    expect(html).toContain('2.0 KB');
    expect(html).not.toContain('srcdoc');
  });

  it('P2: mensagens de login e MFA são exibidas e anunciadas', () => {
    const aviso = { tipo: 'erro' as const, texto: 'Falha de acesso.' };
    expect(renderLogin(aviso)).toContain('role="alert"');
    expect(renderLogin(aviso)).toContain('Falha de acesso.');
    expect(renderMfa(aviso)).toContain('role="alert"');
    expect(renderMfa(aviso)).toContain('Falha de acesso.');
  });

  it('P3: link de pulo e main identificados no shell', () => {
    const html = renderShell('acervo', '<p>conteúdo</p>');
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
