import type {
  Assinatura, Cota, ModelosPublicados, Plano, Relatorio,
} from '../types.js';

export type Secao = 'planos' | 'consumo' | 'homologacao';
export type Vista = 'login' | 'mfa' | 'app';

export interface Mensagem { tipo: 'erro' | 'aviso'; texto: string }

export function texto(valor: unknown): string {
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function moeda(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function mensagemHtml(mensagem?: Mensagem): string {
  if (!mensagem) return '';
  const erro = mensagem.tipo === 'erro';
  const classe = erro ? 'cm-alert cm-alert--error' : 'cm-alert cm-alert--info';
  const papel = erro ? 'alert' : 'status';
  return `<div class="${classe}" role="${papel}">${texto(mensagem.texto)}</div>`;
}

export function renderLogin(mensagem?: Mensagem): string {
  return `
    <div class="cm-shell">
      <header class="cm-shell__header"><h1 class="cm-heading">APLICOM AIDIA</h1></header>
      <main class="cm-shell__main">
        <div class="cm-container">
          ${mensagemHtml(mensagem)}
          <div class="cm-card"><div class="cm-card__header"><h2 class="cm-heading">Entrar</h2></div>
          <div class="cm-card__body">
            <form data-form="login" class="cm-stack">
              <div class="cm-field">
                <label class="cm-field__label" for="email">E-mail</label>
                <input class="cm-input" id="email" name="email" type="email" autocomplete="username" required />
              </div>
              <div class="cm-field">
                <label class="cm-field__label" for="tenant">ID da empresa</label>
                <input class="cm-input" id="tenant" name="tenant" type="text" autocomplete="off" required />
              </div>
              <div class="cm-field">
                <label class="cm-field__label" for="senha">Senha</label>
                <input class="cm-input" id="senha" name="senha" type="password" autocomplete="current-password" required />
              </div>
              <button class="cm-button cm-button--primary" type="submit">Entrar</button>
            </form>
          </div></div>
        </div>
      </main>
      <footer class="cm-shell__footer">APLICOM — identidade pelo Core</footer>
    </div>`;
}

export function renderMfa(mensagem?: Mensagem): string {
  return `
    <div class="cm-shell">
      <header class="cm-shell__header"><h1 class="cm-heading">APLICOM AIDIA</h1></header>
      <main class="cm-shell__main">
        <div class="cm-container">
          ${mensagemHtml(mensagem)}
          <div class="cm-card"><div class="cm-card__header"><h2 class="cm-heading">Verificação em duas etapas</h2></div>
          <div class="cm-card__body">
            <form data-form="mfa" class="cm-stack">
              <div class="cm-field">
                <label class="cm-field__label" for="codigo">Código de 6 dígitos</label>
                <input class="cm-input" id="codigo" name="codigo" type="text" autocomplete="one-time-code" inputmode="numeric" maxlength="6" required />
              </div>
              <button class="cm-button cm-button--primary" type="submit">Confirmar</button>
            </form>
          </div></div>
        </div>
      </main>
      <footer class="cm-shell__footer">APLICOM — second factor no Core</footer>
    </div>`;
}

export function renderPlanos(planos: Plano[], assinatura: Assinatura | null): string {
  const cartoes = planos.length === 0
    ? '<p class="cm-muted">Nenhum plano publicado para a empresa.</p>'
    : planos.map((plano) => `
      <div class="cm-card">
        <div class="cm-card__header"><h2 class="cm-heading">${texto(plano.name)}</h2></div>
        <div class="cm-card__body">
          <p class="cm-muted">${texto(plano.description)}</p>
          <p>${texto(plano.requestLimit)} requisições · ${texto(plano.tokenLimit)} tokens · ${moeda(plano.priceCents)} / ${texto(plano.billingPeriod)}</p>
          <p>
            <span class="cm-badge cm-badge--neutral">${texto(plano.code)}</span>
            ${assinatura?.planId === plano.id
              ? '<span class="cm-badge cm-badge--success">Plano atual</span>'
              : '<span class="cm-badge cm-badge--warning">Disponível</span>'}
          </p>
          <button class="cm-button cm-button--primary" data-assinar="${texto(plano.id)}" type="button">Assinar com efeito imediato</button>
        </div>
      </div>`).join('');

  const pendente = assinatura?.planoPendente
    ? `<p class="cm-muted">Mudança pendente para ${texto(assinatura.planoPendente.name)} no início do ciclo: ${texto(assinatura.effectiveChangeAt)}.</p>`
    : '';

  return `
    <div class="cm-sections">
      <h2 class="cm-heading">Catálogo de planos</h2>
      ${pendente}
      <div class="cm-columns">${cartoes}</div>
    </div>`;
}

export function renderConsumo(relatorio: Relatorio | null, cotas: Cota[]): string {
  if (!relatorio) return '<p class="cm-muted">Selecione o painel de consumo.</p>';
  const linhas = relatorio.itens.map((item) => `
    <tr>
      <td>${texto(item.projectId)}</td>
      <td>${texto(item.capability)}</td>
      <td>${texto(item.requisicoes)} / ${texto(item.limiteRequisicoes ?? '—')}</td>
      <td>${texto(item.tokens)} / ${texto(item.limiteTokens ?? '—')}</td>
      <td>${item.custoInternoCentavos === null ? 'não informado pelo Core' : moeda(item.custoInternoCentavos)}</td>
      <td>${item.cobrancaAlocadaCentavos === null ? 'não informado pelo Core' : moeda(item.cobrancaAlocadaCentavos)}</td>
    </tr>`).join('');

  return `
    <div class="cm-sections">
      <h2 class="cm-heading">Painel de consumo</h2>
      <p class="cm-muted">
        Plano ${texto(relatorio.plano ?? 'sem assinatura')} ·
        ${texto(relatorio.totals.requisicoes)} requisições ·
        ${texto(relatorio.totals.tokens)} tokens
      </p>
      <div class="cm-toolbar">
        <span class="cm-badge cm-badge--neutral">${texto(cotas.length)} projeto(s) com cota</span>
      </div>
      <table class="cm-table">
        <caption class="cm-muted">Resumo de consumo por projeto no período</caption>
        <thead><tr><th scope="col">Projeto</th><th scope="col">Capacidade</th><th scope="col">Requisições</th><th scope="col">Tokens</th><th scope="col">Custo interno</th><th scope="col">Cobrança alocada</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhum consumo no período.</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function renderHomologacao(modelos: ModelosPublicados | null): string {
  return `
    <div class="cm-sections">
      <h2 class="cm-heading">Capacidades e modelos</h2>
      <div class="cm-alert cm-alert--info">
        Nenhum modelo é exibido como disponível sem documentação oficial e homologação ERL.
        O consumo financeiro só aparece quando o Core informa o valor; a AIDIA não calcula custos.
      </div>
      <div class="cm-list">
        <p><span class="cm-badge cm-badge--danger">ai.completion</span> <span class="cm-muted">a homologar — bloqueado</span></p>
        <p><span class="cm-badge cm-badge--danger">embedding.create</span> <span class="cm-muted">a homologar — bloqueado</span></p>
        <p><span class="cm-badge cm-badge--danger">payment.charge</span> <span class="cm-muted">a homologar — bloqueado</span></p>
        <p><span class="cm-badge cm-badge--success">email.send</span> <span class="cm-muted">demo determinística do Core</span></p>
      </div>
      <p class="cm-muted">${texto(modelos?.motivo ?? 'Modelos publicados: nenhum.')}</p>
    </div>`;
}

export function renderShell(
  secao: Secao,
  conteudo: string,
  mensagem?: Mensagem,
): string {
  const aba = (alvo: Secao, rotulo: string): string =>
    `<button class="cm-button ${secao === alvo ? 'cm-button--primary' : 'cm-button--quiet'}" data-secao="${alvo}" type="button">${rotulo}</button>`;
  return `
    <div class="cm-shell">
      <a class="cm-skip-link" href="#conteudo">Pular para o conteúdo</a>
      <header class="cm-shell__header"><h1 class="cm-heading">APLICOM AIDIA</h1></header>
      <nav class="cm-shell__nav cm-inline" aria-label="Seções">
        ${aba('planos', 'Planos')}
        ${aba('consumo', 'Consumo')}
        ${aba('homologacao', 'Homologação')}
        <button class="cm-button cm-button--quiet" data-sair="1" type="button">Sair</button>
      </nav>
      <main class="cm-shell__main" id="conteudo">
        <div class="cm-container">
          ${mensagemHtml(mensagem)}
          ${conteudo}
        </div>
      </main>
      <footer class="cm-shell__footer">APLICOM AIDIA — planos de IA sem provedores locais</footer>
    </div>`;
}
