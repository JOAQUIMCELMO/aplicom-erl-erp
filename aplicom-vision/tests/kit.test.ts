import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  densities, layout, shellRegions, visual,
} from '../src/index.js';
import {
  acaoBotao, avisoErro, badge, botao, campo, carregando, erroCampo,
  escapar, esqueleto, menu, renderLogin, renderMfa, renderShell, vazio,
} from '../src/kit/index.js';

const SECOES = [
  { id: 'inicio', rotulo: 'Início' },
  { id: 'contas', rotulo: 'Contas' },
];

describe('kit de composição', () => {
  it('escapa texto e atributos', () => {
    expect(escapar('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    );
    expect(escapar("O'Brian")).toBe('O&#39;Brian');
  });

  it('monta a casca com regiões, navegação e item atual', () => {
    const html = renderShell({
      titulo: 'APLICOM TESTE',
      secoes: SECOES,
      secaoAtual: 'contas',
      conteudo: '<p>conteúdo</p>',
    });
    for (const classe of [
      shellRegions.root, shellRegions.header, shellRegions.nav,
      shellRegions.main, shellRegions.footer,
    ]) expect(html).toContain(classe);
    expect(html).toContain(densities.confortavel);
    expect(html).toContain(layout.container);
    expect(html).toContain(layout.sections);
    expect(html).toContain('class="cm-skip-link"');
    expect(html).toContain('href="#conteudo"');
    expect(html).toMatch(/<main[^>]*id="conteudo"/);
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('data-secao="contas"');
  });

  it('não injeta markup pelo título, seção ou conteúdo do aplicativo', () => {
    const html = renderShell({
      titulo: '<script>app</script>',
      secoes: [{ id: 'x"><script>', rotulo: '<b>Seção</b>' }],
      secaoAtual: 'x',
      conteudo: '<p>ok</p>',
    });
    expect(html).not.toContain('<script>app</script>');
    expect(html).toContain('&lt;script&gt;app&lt;/script&gt;');
    expect(html).not.toContain('<b>Seção</b>');
  });

  it('renderiza login e MFA sem conhecer tenant nem credencial', () => {
    const login = renderLogin({
      titulo: 'APLICOM TESTE',
      campos: campo('email', 'E-mail', 'email', { autocomplete: 'username' }),
      nota: 'Aplicativo público: APLICOM_TESTE.',
    });
    expect(login).toContain(visual.card);
    expect(login).toContain(visual.buttonPrimary);
    expect(login).toContain('autocomplete="username"');
    expect(login).toContain('APLICOM_TESTE');
    expect(login).not.toMatch(/tenant|client_secret|api[_-]?key/i);

    const mfa = renderMfa({ titulo: 'APLICOM TESTE' });
    expect(mfa).toContain('autocomplete="one-time-code"');
    expect(mfa).toContain('inputmode="numeric"');
    expect(mfa).toContain('maxlength="6"');
    expect(mfa).toContain(visual.input);
  });

  it('anuncia mensagens de erro e aviso', () => {
    expect(renderLogin({
      titulo: 'APLICOM TESTE',
      campos: '',
      mensagem: { tipo: 'erro', texto: 'Falha de acesso.' },
    })).toContain('role="alert"');
    expect(renderShell({
      titulo: 'APLICOM TESTE',
      secoes: SECOES,
      secaoAtual: 'inicio',
      conteudo: '',
      mensagem: { tipo: 'aviso', texto: 'Tudo certo.' },
    })).toContain('role="status"');
  });

  it('mantém primitivas de formulário publicadas e escapadas', () => {
    expect(campo('nome', '<Nome>', 'text', { valor: '"x"' })).toContain('value="&quot;x&quot;"');
    expect(botao('salvar', '<Salvar>', 'primary')).toContain('class="cm-button cm-button--primary"');
    expect(acaoBotao('abrir', 'Abrir', '1', 'quiet', { linha: '2' }))
      .toContain('data-linha="2"');
    expect(avisoErro('<x>')).toContain('&lt;x&gt;');
    expect(badge('A HOMOLOGAR', 'warning')).toContain(visual.badgeWarning);
  });

  it('publica estados de vazio, carregamento, esqueleto e erro', () => {
    expect(vazio('<sem dados>')).toContain(visual.empty);
    expect(vazio('<sem dados>')).toContain('&lt;sem dados&gt;');

    const status = carregando('Buscando…');
    expect(status).toContain('role="status"');
    expect(status).toContain('aria-hidden="true"');
    expect(status).toContain('Buscando…');

    const blocos = esqueleto(4);
    expect(blocos).toContain('aria-hidden="true"');
    expect(blocos.match(/cm-skeleton/g)).toHaveLength(4);
    expect(esqueleto(0).match(/cm-skeleton/g)).toHaveLength(1);

    const erro = erroCampo('<inválido>', 'erro-nome');
    expect(erro).toContain('class="cm-field__error"');
    expect(erro).toContain('id="erro-nome"');
    expect(erro).toContain('&lt;inválido&gt;');
  });

  it('monta menu com contrato ARIA e itens escapados', () => {
    const html = menu({
      id: 'menu-conta',
      rotulo: 'Ações da conta',
      acao: 'abrir-menu',
      rotuloBotao: 'Ações',
      itens: [
        { acao: 'editar', rotulo: 'Editar', id: '1' },
        { separador: true },
        { acao: 'sair', rotulo: '<Sair>' },
      ],
    });
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="menu-conta"');
    expect(html).toContain('role="menu"');
    expect(html).toContain('aria-label="Ações da conta"');
    expect(html).toContain('hidden');
    expect(html).toContain('role="menuitem"');
    expect(html).toContain('cm-menu__separator');
    expect(html).toContain('data-action="editar"');
    expect(html).toContain('&lt;Sair&gt;');
    expect(html).not.toContain('<Sair>');

    const aberto = menu({
      id: 'menu-conta',
      rotulo: 'Ações da conta',
      acao: 'abrir-menu',
      rotuloBotao: 'Ações',
      aberto: true,
      itens: [{ acao: 'editar', rotulo: 'Editar' }],
    });
    expect(aberto).toContain('aria-expanded="true"');
    expect(aberto).not.toContain('hidden');
  });

  it('não introduz API, tenant ou acesso externo no código do kit', () => {
    const fonte = readFileSync(
      fileURLToPath(new URL('../src/kit/index.ts', import.meta.url)),
      'utf8',
    );
    expect(fonte).not.toMatch(/fetch\(|Authorization|tenantId|client_secret|\/api\//);
  });
});
