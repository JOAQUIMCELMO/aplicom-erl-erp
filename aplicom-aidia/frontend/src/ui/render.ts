import type {
  AcaoLimite, Assinatura, Cota, ModelosPublicados, PainelEvals,
  PainelFinops, PainelLimites, PainelProtocolos, Plano, Relatorio,
} from '../types.js';

export type Secao =
  | 'planos' | 'consumo' | 'finops' | 'evals' | 'limites'
  | 'homologacao' | 'protocolos';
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

function custoBrl(valor: number | null): string {
  return valor === null ? 'não informado pelo Core' : moeda(Math.round(valor * 100));
}

export function renderFinops(painel: PainelFinops | null): string {
  if (!painel) return '<p class="cm-muted">Selecione o painel de FinOps.</p>';
  const linhas = painel.itens.map((item) => `
    <tr>
      <td>${texto(item.appCode)}</td>
      <td>${texto(item.taskType)}</td>
      <td>${texto(item.totalRequests)}</td>
      <td>${texto(item.totalWorkflows)}</td>
      <td>${texto(item.sumTokens)}</td>
      <td>${custoBrl(item.weeklyCostBrl)}</td>
      <td>${custoBrl(item.mtdCostBrl)}</td>
      <td>${custoBrl(item.projectedMonthEndBrl)}</td>
      <td>${item.p95LatencyMs === null ? '—' : texto(Math.round(item.p95LatencyMs))}</td>
      <td>${texto(item.retryCount)}</td>
      <td>${texto(item.blockedCount)}</td>
    </tr>`).join('');

  return `
    <div class="cm-sections">
      <h2 class="cm-heading">Painel gerencial de FinOps</h2>
      <p class="cm-muted">
        Ranking de gasto nos últimos 7 dias ·
        ${painel.geradoEm ? texto(painel.geradoEm) : 'sem atualização'}
      </p>
      <div class="cm-alert cm-alert--info">${texto(painel.aviso)}</div>
      <table class="cm-table">
        <caption class="cm-muted">Gasto por aplicativo e fluxo, com projeção de fechamento</caption>
        <thead><tr>
          <th scope="col">Aplicativo</th><th scope="col">Fluxo</th>
          <th scope="col">Requisições</th><th scope="col">Workflows</th>
          <th scope="col">Tokens</th><th scope="col">Custo semanal</th>
          <th scope="col">Custo no mês</th><th scope="col">Projeção</th>
          <th scope="col">P95 (ms)</th><th scope="col">Retries</th>
          <th scope="col">Bloqueios</th>
        </tr></thead>
        <tbody>${linhas || '<tr><td colspan="11">Nenhum consumo no período.</td></tr>'}</tbody>
      </table>
    </div>`;
}

function classeSituacao(situacao: string): string {
  if (situacao === 'drift') return 'cm-badge--danger';
  if (situacao === 'estavel') return 'cm-badge--success';
  return 'cm-badge--neutral';
}

/** A4: eval e drift por app/task; qualidade ausente nunca vira zero. */
export function renderEvals(painel: PainelEvals | null): string {
  if (!painel) return '<p class="cm-muted">Selecione o painel de avaliações.</p>';
  const linhas = painel.itens.map((item) => `
    <tr>
      <td>${texto(item.appCode)}</td>
      <td>${texto(item.taskType)}</td>
      <td>${texto(item.totalRequests)}</td>
      <td>${texto(item.totalErros)}</td>
      <td>${texto(item.totalRetries)}</td>
      <td>${item.latenciaP95Ms === null ? '—' : texto(Math.round(item.latenciaP95Ms))}</td>
      <td>${item.qualidadeMedia === null ? 'não informado pelo Core' : texto(item.qualidadeMedia)}</td>
      <td>${texto(item.amostrasQualidade)}</td>
      <td><span class="cm-badge ${classeSituacao(item.situacao)}">${texto(item.situacao)}</span></td>
    </tr>`).join('');
  const execucoes = painel.execucoes.map((execucao) => `
    <tr>
      <td>${texto(execucao.executionId)}</td>
      <td>${texto(execucao.appCode)}</td>
      <td>${texto(execucao.taskType)}</td>
      <td>${execucao.falha ? 'sim' : 'não'}</td>
      <td>${texto(execucao.attempt)}</td>
      <td>${execucao.qualityScore === null ? 'não informado pelo Core' : texto(execucao.qualityScore)}</td>
      <td>${execucao.latencyMs === null ? '—' : texto(execucao.latencyMs)}</td>
      <td>${texto(execucao.createdAt)}</td>
    </tr>`).join('');

  return `
    <div class="cm-sections">
      <h2 class="cm-heading">Avaliações e drift por aplicativo e fluxo</h2>
      <p class="cm-muted">
        ${texto(painel.periodo.de)} a ${texto(painel.periodo.ate)} ·
        limite de qualidade ${texto(painel.limiteQualidade)}
      </p>
      <div class="cm-alert cm-alert--info">${texto(painel.aviso)}</div>
      <table class="cm-table">
        <caption class="cm-muted">Qualidade, latência, falha e retry agregados por aplicativo e fluxo</caption>
        <thead><tr>
          <th scope="col">Aplicativo</th><th scope="col">Fluxo</th>
          <th scope="col">Requisições</th><th scope="col">Erros</th><th scope="col">Retries</th>
          <th scope="col">P95 (ms)</th><th scope="col">Qualidade média</th>
          <th scope="col">Amostras</th><th scope="col">Situação</th>
        </tr></thead>
        <tbody>${linhas || '<tr><td colspan="9">Nenhuma avaliação no período.</td></tr>'}</tbody>
      </table>
      <table class="cm-table">
        <caption class="cm-muted">Execuções do Core ligadas ao avaliado</caption>
        <thead><tr>
          <th scope="col">Execução</th><th scope="col">Aplicativo</th><th scope="col">Fluxo</th>
          <th scope="col">Falha</th><th scope="col">Tentativa</th>
          <th scope="col">Qualidade</th><th scope="col">Latência (ms)</th><th scope="col">Criado em</th>
        </tr></thead>
        <tbody>${execucoes || '<tr><td colspan="8">Nenhuma execução no período.</td></tr>'}</tbody>
      </table>
    </div>`;
}

function selecionado(valor: AcaoLimite, atual: AcaoLimite): string {
  return valor === atual ? ' selected' : '';
}

/** A5: teto mensal do tenant. O identificador da empresa vem do token, nunca do form. */
export function renderLimites(painel: PainelLimites | null): string {
  if (!painel) return '<p class="cm-muted">Selecione o painel de limites.</p>';
  const { limite, situacao } = painel;
  const atual = limite ?? {
    monthlyBudgetCents: 10_000, alertPct: 80, onLimitAction: 'block' as AcaoLimite,
  };
  const uso = situacao.usoPct === null
    ? 'não informado pelo Core'
    : `${Math.round(situacao.usoPct)}%`;
  const custo = situacao.custoMtdCentavos === null
    ? 'não informado pelo Core'
    : moeda(situacao.custoMtdCentavos);

  return `
    <div class="cm-sections">
      <h2 class="cm-heading">Limites mensais da empresa</h2>
      <p class="cm-muted">
        ${situacao.configurado
          ? 'Teto configurado para o tenant autenticado.'
          : 'Nenhum teto configurado; somente as cotas por projeto estão ativas.'}
      </p>
      <div class="cm-alert cm-alert--${situacao.atingido ? 'warning' : 'info'}">
        Custo no mês: ${texto(custo)} · Uso do teto: ${texto(uso)} ·
        ${situacao.atingido ? 'teto atingido' : 'dentro do teto'}
      </div>
      <form data-form="limite" class="cm-stack">
        <div class="cm-field">
          <label class="cm-field__label" for="monthly_budget_cents">Teto mensal (centavos)</label>
          <input class="cm-input" id="monthly_budget_cents" name="monthly_budget_cents" type="number" min="1" step="1" value="${texto(String(atual.monthlyBudgetCents))}" required />
        </div>
        <div class="cm-field">
          <label class="cm-field__label" for="alert_pct">Avisar ao atingir (%)</label>
          <input class="cm-input" id="alert_pct" name="alert_pct" type="number" min="1" max="100" step="1" value="${texto(String(atual.alertPct))}" required />
        </div>
        <div class="cm-field">
          <label class="cm-field__label" for="on_limit_action">Ao atingir o teto</label>
          <select class="cm-input" id="on_limit_action" name="on_limit_action">
            <option value="block"${selecionado('block', atual.onLimitAction)}>Bloquear antes do Core</option>
            <option value="degrade_to_economy"${selecionado('degrade_to_economy', atual.onLimitAction)}>Degradar para economia</option>
          </select>
        </div>
        <button class="cm-button cm-button--primary" type="submit">Salvar limite</button>
      </form>
      <p class="cm-muted">O tenant vem do token validado; nenhum identificador de empresa é enviado no corpo.</p>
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

export function renderProtocolos(painel: PainelProtocolos | null): string {
  if (!painel) return '<p class="cm-muted">Selecione os protocolos de controle.</p>';
  const linhas = painel.protocolos.map((protocolo) => `
    <tr>
      <td>${texto(protocolo.ordem)}</td>
      <td><span class="cm-badge ${protocolo.codigo === painel.primario ? 'cm-badge--success' : 'cm-badge--neutral'}">${texto(protocolo.codigo)}</span></td>
      <td>${texto(protocolo.expansao)}</td>
      <td>${texto(protocolo.funcao)}</td>
      <td>${texto(protocolo.mecanismo)}</td>
      <td>${protocolo.adaptacaoErl === null ? '—' : texto(protocolo.adaptacaoErl)}</td>
    </tr>`).join('');

  return `
    <div class="cm-sections">
      <h2 class="cm-heading">Protocolos de controle das ações</h2>
      <div class="cm-alert cm-alert--info">
        ${texto(painel.primario)} é a regra primária: antes de qualquer ação, a IA obedece
        às diretivas do AIDIA (EI DI EI). No modo ${texto(painel.ativacao?.modo ?? 'STANDBY_FIRST')},
        nenhuma ação começa sozinha: toda gravação exige gatilho e confirmação prévia, e
        eventos encerrados são registrados sem modelo generativo. Nenhum código autoriza
        burlar a homologação ERL, gravar segredo local ou estimar custo.
      </div>
      <table class="cm-table">
        <caption class="cm-muted">Cinco códigos executáveis, da regra primária ao fechamento</caption>
        <thead><tr>
          <th scope="col">#</th><th scope="col">Código</th><th scope="col">Expansão</th>
          <th scope="col">Função</th><th scope="col">Controle executado</th><th scope="col">Adaptação ERL</th>
        </tr></thead>
        <tbody>${linhas}</tbody>
      </table>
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
        ${aba('finops', 'FinOps')}
        ${aba('evals', 'Evals')}
        ${aba('limites', 'Limites')}
        ${aba('homologacao', 'Homologação')}
        ${aba('protocolos', 'Protocolos')}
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
