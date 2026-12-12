/**
 * Gera o laboratório visual do Vision: todos os 51 ambientes × 2 modos e as
 * quatro receitas de tela. Página estática, sem dado de aplicativo, sem API.
 *
 * Uso: node bin/gerar-lab.js
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AMBIENTES } from '../dist/index.js';
import {
  avisoErro, badge, campo, escapar, renderDetalhe, renderFormulario,
  renderLista, renderPainel, selecao,
} from '../dist/kit/index.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const DESTINO = `${RAIZ}lab`;

function amostra(ambiente, modo) {
  return `
    <article class="lab-ambiente" data-apc-ambiente="${escapar(ambiente.id)}" data-apc-modo="${modo}">
      <header class="lab-ambiente__topo">
        <strong>${escapar(ambiente.id)}</strong>
        <span>${escapar(ambiente.nome)} · ${modo}</span>
      </header>
      <p class="cm-heading">Título de seção</p>
      <p class="cm-muted">Texto de apoio com contraste medido.</p>
      <div class="cm-inline">
        <button type="button" class="cm-button cm-button--primary">Ação primária</button>
        <button type="button" class="cm-button">Ação</button>
      </div>
      <label class="cm-field">
        <span class="cm-field__label">Campo</span>
        <input class="cm-input" value="Valor" />
      </label>
      <div class="cm-inline">
        ${badge('Neutro')}
        ${badge('Sucesso', 'success')}
        ${badge('Atenção', 'warning')}
        ${badge('Erro', 'danger')}
      </div>
      <a class="cm-link" href="#lab">Link de apoio</a>
    </article>`;
}

function receitas() {
  return `
    <section class="lab-receitas">
      <h2 class="cm-heading">Receitas de tela</h2>
      <div class="cm-sections">
        ${renderLista({
          titulo: 'Faturas',
          descricao: 'Lista densa com números alinhados e linha atual.',
          colunas: [
            { rotulo: 'Cliente' },
            { rotulo: 'Vencimento' },
            { rotulo: 'Valor', numerica: true },
          ],
          linhas: [
            { celulas: ['ACME', '12/12/2026', '1.200,00'], selecionada: true },
            { celulas: ['Beta Ltda', '20/12/2026', '980,00'] },
            { celulas: ['Gama SA', '05/01/2027', '3.450,00'] },
          ],
        })}
        ${renderDetalhe({
          titulo: 'Conta',
          descricao: 'Rótulo e valor, empilhados no mobile.',
          blocos: [
            { rotulo: 'Razão social', valor: 'ACME Comércio Ltda' },
            { rotulo: 'Plano', valor: 'Pro' },
            { rotulo: 'Situação', valor: 'Ativa' },
          ],
        })}
        ${renderFormulario({
          titulo: 'Novo cliente',
          descricao: 'Formulário com ação primária única.',
          campos: [
            campo('nome', 'Nome', 'text', { placeholder: 'Razão social' }),
            selecao('plano', 'Plano', [
              { valor: 'essencial', rotulo: 'Essencial' },
              { valor: 'pro', rotulo: 'Pro' },
            ], 'pro'),
          ].join(''),
          acao: 'salvar',
          rotuloAcao: 'Salvar',
          erro: 'Exemplo de erro de formulário.',
          nota: 'O aplicativo valida e persiste; o Vision só desenha.',
        })}
        ${renderPainel({
          titulo: 'Resumo',
          descricao: 'Métricas em grade responsiva.',
          indicadores: [
            { rotulo: 'Receita', valor: 'R$ 12.400', detalhe: '+8%', tom: 'success' },
            { rotulo: 'Atrasos', valor: '3', detalhe: 'atenção', tom: 'warning' },
            { rotulo: 'Clientes', valor: '128' },
          ],
        })}
      </div>
      <div class="cm-stack">
        ${avisoErro('Exemplo de erro de tela.')}
      </div>
    </section>`;
}

function pagina() {
  const ambientes = AMBIENTES.flatMap((ambiente) => ['claro', 'escuro']
    .map((modo) => amostra(ambiente, modo)))
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>APLICOM Vision — Laboratório</title>
  <link rel="stylesheet" href="../design/theme.css" />
  <link rel="stylesheet" href="../design/color-studio.css" />
  <link rel="stylesheet" href="../layout/shell.css" />
  <style>
    body { margin: 0; padding: var(--cm-space-lg); }
    .lab-topo { margin-bottom: var(--cm-space-xl); }
    .lab-grade {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: var(--cm-space-md);
    }
    .lab-ambiente {
      display: flex;
      flex-direction: column;
      gap: var(--cm-space-sm);
      padding: var(--cm-space-md);
      background: var(--cm-surface);
      color: var(--cm-text);
      border: 1px solid var(--cm-border);
      border-radius: var(--cm-radius-md);
    }
    .lab-ambiente__topo {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: var(--cm-size-sm);
      color: var(--cm-text-muted);
    }
    .lab-receitas { margin-top: var(--cm-space-xxl); }
    .lab-receitas .cm-card { margin-bottom: var(--cm-space-lg); }
  </style>
</head>
<body>
  <header class="lab-topo">
    <h1 class="cm-heading">APLICOM Vision — Laboratório</h1>
    <p class="cm-muted">${AMBIENTES.length} ambientes × 2 modos = ${AMBIENTES.length * 2} blocos. Receitas reais do kit.</p>
  </header>
  ${receitas()}
  <section>
    <h2 class="cm-heading">Catálogo de ambientes</h2>
    <div class="lab-grade">${ambientes}</div>
  </section>
</body>
</html>`;
}

mkdirSync(DESTINO, { recursive: true });
const arquivo = `${DESTINO}/index.html`;
writeFileSync(arquivo, pagina(), 'utf8');
console.log(`[vision] laboratório gerado: ${arquivo} (${AMBIENTES.length * 2} blocos)`);
