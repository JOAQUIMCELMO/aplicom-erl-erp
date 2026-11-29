import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Adiantamento, Contadores, Despesa, EventoDespesa, Fechamento,
  LoteContabil, Politica, PreferenciaVisual,
} from '../types.js';
import {
  eventosDaDespesa, formatarData, formatarMoeda, linhasDoLote,
  rotuloEvento, rotuloStatusDespesa,
} from './format.js';

/** Aviso permanente: nada aqui valida documento nem realiza reembolso. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: fiscal.document_process e payment.refund estão A HOMOLOGAR. '
  + 'Nenhum documento foi validado e nenhum reembolso foi realizado. '
  + 'Somente aprovações e rejeições com notificação por email.send '
  + '(demo determinística do Core) são executadas de verdade.';

/** Toda saída dinâmica passa por aqui: o navegador nunca interpreta dado como HTML. */
export function escapar(valor: unknown): string {
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const SECOES = [
  { id: 'visao-geral', rotulo: 'Visão geral' },
  { id: 'politicas-despesas', rotulo: 'Políticas e despesas' },
  { id: 'adiantamentos-fechamento', rotulo: 'Adiantamentos e fechamento' },
  { id: 'exportacao', rotulo: 'Exportação contábil' },
  { id: 'homologacao', rotulo: 'Homologação' },
] as const;

function campo(
  nome: string,
  rotulo: string,
  tipo = 'text',
  opcoes: { obrigatorio?: boolean; placeholder?: string; valor?: string; autocomplete?: string; inputmode?: string; maxlength?: number } = {},
): string {
  const obrigatorio = opcoes.obrigatorio === false ? '' : ' required';
  const placeholder = opcoes.placeholder
    ? ` placeholder="${escapar(opcoes.placeholder)}"`
    : '';
  const valor = opcoes.valor ? ` value="${escapar(opcoes.valor)}"` : '';
  const autocomplete = opcoes.autocomplete
    ? ` autocomplete="${escapar(opcoes.autocomplete)}"`
    : '';
  const inputmode = opcoes.inputmode
    ? ` inputmode="${escapar(opcoes.inputmode)}"`
    : '';
  const maxlength = opcoes.maxlength
    ? ` maxlength="${opcoes.maxlength}"`
    : '';
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <input class="${visual.input}" type="${escapar(tipo)}" name="${escapar(nome)}"${obrigatorio}${placeholder}${valor}${autocomplete}${inputmode}${maxlength} />
    </label>`;
}

function areaTexto(nome: string, rotulo: string, placeholder?: string): string {
  const textoPlaceholder = placeholder
    ? ` placeholder="${escapar(placeholder)}"`
    : '';
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <textarea class="${visual.textarea}" name="${escapar(nome)}"${textoPlaceholder}></textarea>
    </label>`;
}

function selecao(
  nome: string,
  rotulo: string,
  opcoes: Array<{ valor: string; texto: string }>,
  obrigatorio = true,
): string {
  const itens = opcoes.map((opcao) =>
    `<option value="${escapar(opcao.valor)}">${escapar(opcao.texto)}</option>`
  ).join('');
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <select class="${visual.select}" name="${escapar(nome)}"${obrigatorio ? ' required' : ''}>${itens}</select>
    </label>`;
}

function classeBotao(variante: 'primary' | 'quiet' | 'danger' | 'normal'): string {
  return variante === 'normal'
    ? visual.button
    : `${visual.button} ${variante === 'primary' ? visual.buttonPrimary
      : variante === 'quiet' ? visual.buttonQuiet : visual.buttonDanger}`;
}

function botao(
  acao: string,
  rotulo: string,
  variante: 'primary' | 'quiet' | 'danger' | 'normal' = 'normal',
  id?: string,
): string {
  const dados = id ? ` data-id="${escapar(id)}"` : '';
  return `<button type="submit" class="${classeBotao(variante)}" data-action="${escapar(acao)}"${dados}>${escapar(rotulo)}</button>`;
}

function acaoBotao(
  acao: string,
  rotulo: string,
  id: string,
  variante: 'primary' | 'quiet' | 'danger' | 'normal' = 'quiet',
): string {
  return `<button type="button" class="${classeBotao(variante)}" data-action="${escapar(acao)}" data-id="${escapar(id)}">${escapar(rotulo)}</button>`;
}

function badge(
  texto: string,
  variante: 'neutral' | 'success' | 'warning' | 'danger' = 'neutral',
): string {
  const classe = variante === 'neutral'
    ? visual.badge
    : `${visual.badge} ${variante === 'success' ? visual.badgeSuccess
      : variante === 'warning' ? visual.badgeWarning : visual.badgeDanger}`;
  return `<span class="${classe}">${escapar(texto)}</span>`;
}

export function renderErro(mensagem: string): string {
  return `<div class="${visual.alert} ${visual.alertError}" role="alert">${escapar(mensagem)}</div>`;
}

export function renderAviso(mensagem: string): string {
  return `<div class="${visual.alert} ${visual.alertInfo}" role="status">${escapar(mensagem)}</div>`;
}

function blocoHomologacao(): string {
  return `
    <div class="${visual.alert} ${visual.alertInfo}" role="status">
      ${badge('A HOMOLOGAR', 'warning')}
      <span>${escapar(AVISO_HOMOLOGACAO)}</span>
    </div>`;
}

function cartao(titulo: string, corpo: string): string {
  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(titulo)}</h2></div>
      <div class="${visual.cardBody}">${corpo}</div>
    </section>`;
}

function listaSimples(itens: string[]): string {
  return `<ul class="${visual.list}">${itens.map((item) => `<li>${escapar(item)}</li>`).join('') || '<li>Nenhum registro.</li>'}</ul>`;
}

type AvisoTela = { tipo: 'erro' | 'aviso'; texto: string };

function avisoTela(mensagem?: AvisoTela): string {
  if (!mensagem) return '';
  return mensagem.tipo === 'erro'
    ? renderErro(mensagem.texto)
    : renderAviso(mensagem.texto);
}

export function renderLogin(mensagem?: AvisoTela): string {
  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <header class="${shellRegions.header}">
        <h1 class="${visual.heading}">APLICOM CLASSIXPRESTO</h1>
        <span class="${visual.muted}">Acesso pelo APLICOM Core</span>
      </header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${avisoTela(mensagem)}
          ${blocoHomologacao()}
          ${cartao('Entrar', `
            <form class="${visual.stack}" data-action="login">
              ${campo('email', 'E-mail', 'email', { placeholder: 'usuario@empresa.com', autocomplete: 'username' })}
              ${campo('password', 'Senha da conta', 'password', { autocomplete: 'current-password' })}
              ${campo('tenantId', 'Identificador da empresa', 'text', {
    placeholder: 'UUID do tenant',
    autocomplete: 'off',
  })}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Entrar</button>
            </form>`)}
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma credencial fiscal,token bancário ou dado de cartão é usada nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXPRESTO</footer>
    </div>`;
}

export function renderMfa(mensagem?: AvisoTela): string {
  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <header class="${shellRegions.header}"><h1 class="${visual.heading}">Verificação em duas etapas</h1></header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${avisoTela(mensagem)}
          ${blocoHomologacao()}
          ${cartao('Código de verificação', `
            <form class="${visual.stack}" data-action="mfa">
              ${campo('code', 'Código de 6 dígitos', 'text', { placeholder: '000000', autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: 6 })}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Confirmar etapa</button>
            </form>`)}
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXPRESTO</footer>
    </div>`;
}

const ROTULO_ORIGEM: Record<PreferenciaVisual['origem'], string> = {
  aplicativo: 'Aplicativo',
  empresa: 'Empresa',
  usuario: 'Usuário',
  padrao: 'Padrão oficial',
};

function seletorVisual(preferencia?: PreferenciaVisual): string {
  const ambiente = preferencia?.ambiente ?? '';
  const modo = preferencia?.modo ?? 'claro';
  const opcoes = [
    `<option value=""${ambiente === '' ? ' selected' : ''}>Padrão oficial (APLICOM_V1)</option>`,
    ...AMBIENTES.map((item) => `<option value="${escapar(item.id)}"${item.id === ambiente ? ' selected' : ''}>${escapar(`${item.id} — ${item.nome}`)}</option>`),
  ].join('');
  const origem = preferencia ? ROTULO_ORIGEM[preferencia.origem] : ROTULO_ORIGEM.padrao;

  return `
    <form class="${visual.inline}" data-action="visual">
      <label class="${visual.field}">
        <span class="${visual.label}">Ambiente · ${escapar(origem)}</span>
        <select class="${visual.select}" name="ambiente" aria-label="Ambiente visual">${opcoes}</select>
      </label>
      <label class="${visual.field}">
        <span class="${visual.label}">Modo</span>
        <select class="${visual.select}" name="modo" aria-label="Modo visual">
          <option value="claro"${modo === 'claro' ? ' selected' : ''}>Claro</option>
          <option value="escuro"${modo === 'escuro' ? ' selected' : ''}>Escuro</option>
        </select>
      </label>
      <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Aplicar visual</button>
    </form>`;
}

export function renderShell(
  secaoAtual: string,
  conteudo: string,
  mensagem?: { tipo: 'erro' | 'aviso'; texto: string },
  preferencia?: PreferenciaVisual,
): string {
  const navegacao = SECOES.map((secao) => {
    const atual = secao.id === secaoAtual ? ' aria-current="page"' : '';
    return `
    <button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="nav" data-secao="${secao.id}"${atual}>${escapar(secao.rotulo)}</button>`;
  }).join('');

  const aviso = mensagem
    ? mensagem.tipo === 'erro'
      ? renderErro(mensagem.texto)
      : renderAviso(mensagem.texto)
    : '';

  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <a class="${visual.skipLink}" href="#conteudo">Pular para o conteúdo</a>
      <header class="${shellRegions.header}">
        <div class="${visual.inline}">
          <h1 class="${visual.heading}">APLICOM CLASSIXPRESTO</h1>
          ${seletorVisual(preferencia)}
          <button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="logout">Sair</button>
        </div>
      </header>
      <nav class="${shellRegions.nav}" aria-label="Seções">${navegacao}</nav>
      <main class="${shellRegions.main}" id="conteudo">
        <div class="${layout.container} ${layout.sections}">
          ${blocoHomologacao()}
          ${aviso}
          ${conteudo}
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXPRESTO</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Despesas registradas', contadores.despesas],
    ['Aprovações pendentes', contadores.pendencias],
    ['Adiantamentos ativos', contadores.adiantamentos],
    ['Lotes contábeis', contadores.lotes],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores do CLASSIXPRESTO', `
      <p class="${visual.muted}">Contadores calculados a partir dos dados devolvidos pela API do aplicativo. Nenhum documento fiscal foi validado e nenhum reembolso foi realizado.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores do CLASSIXPRESTO — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export function renderPoliticasDespesas(
  politicas: Politica[],
  despesas: Despesa[],
  despesaSelecionada?: string,
  eventos: EventoDespesa[] = [],
): string {
  const selecionada = despesas.find((despesa) =>
    despesa.id === despesaSelecionada);

  const politicasLinhas = politicas.map((politica) => `
    <tr>
      <td>${escapar(politica.category)}</td>
      <td>${escapar(politica.costCenter ?? '—')}</td>
      <td>${escapar(formatarMoeda(politica.maxAutoApproveCents))}</td>
      <td>${escapar(politica.firstApprover)}</td>
      <td>${escapar(politica.secondApprover)}</td>
      <td>${escapar(formatarMoeda(politica.secondThresholdCents))}</td>
      <td>${escapar(politica.recipientEmail)}</td>
    </tr>`).join('');

  const despesasLinhas = despesas.map((despesa) => `
    <tr>
      <td>${escapar(despesa.description)}</td>
      <td>${escapar(formatarMoeda(despesa.amountCents, despesa.currency))}</td>
      <td>${badge(rotuloStatusDespesa(despesa.status), despesa.status === 'approved'
    ? 'success' : despesa.status === 'rejected' ? 'danger'
      : despesa.status === 'draft' ? 'neutral' : 'warning')}</td>
      <td>${escapar(despesa.requiredApprover ?? '—')}</td>
      <td>${escapar(formatarData(despesa.spentAt))}</td>
      <td>${escapar(despesa.receiptKey)}</td>
      <td>
        ${acaoBotao('selecionar-despesa', 'Auditoria', despesa.id)}
        <form class="${visual.inline}" data-action="submeter-despesa" data-id="${escapar(despesa.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da submissão" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Submeter</button>
        </form>
        <form class="${visual.inline}" data-action="aprovar-despesa" data-id="${escapar(despesa.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Aprovador" aria-label="Aprovador" required />
          <textarea class="${visual.textarea}" name="parecer" placeholder="Parecer (opcional)" aria-label="Parecer da aprovação"></textarea>
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Aprovar (notificar)</button>
        </form>
        <form class="${visual.inline}" data-action="rejeitar-despesa" data-id="${escapar(despesa.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Aprovador" aria-label="Aprovador da rejeição" required />
          <textarea class="${visual.textarea}" name="parecer" placeholder="Parecer da rejeição" aria-label="Parecer da rejeição" required></textarea>
          <button type="submit" class="${visual.button} ${visual.buttonDanger}">Rejeitar (notificar)</button>
        </form>
        <form class="${visual.inline}" data-action="processar-documento" data-id="${escapar(despesa.id)}">
          <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar processar documento (bloqueado)</button>
        </form>
        <form class="${visual.inline}" data-action="reembolsar" data-id="${escapar(despesa.id)}">
          <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar reembolsar (bloqueado)</button>
        </form>
      </td>
    </tr>`).join('');

  const detalhe = selecionada
    ? cartao(`Auditoria da despesa — ${selecionada.description}`, `
        ${listaSimples(eventosDaDespesa(eventos).map(rotuloEvento))}
        <p class="${visual.muted}">Nenhum documento foi validado e nenhum reembolso foi realizado. Somente aprovações e rejeições geram notificação por email.send (demo determinística do Core).</p>`)
    : '';

  return `
    ${cartao('Nova política de alçada', `
      <form class="${visual.stack}" data-action="criar-politica">
        ${campo('category', 'Categoria', 'text', { placeholder: 'ex.: transporte' })}
        ${campo('costCenter', 'Centro de custo', 'text', {
    obrigatorio: false, placeholder: 'ex.: CC-1',
  })}
        ${campo('maxAutoApproveCents', 'Alçada automática (R$)', 'text', { placeholder: '10,00' })}
        ${campo('firstApprover', 'Primeiro aprovador')}
        ${campo('secondApprover', 'Segundo aprovador')}
        ${campo('secondThresholdCents', 'Limite da segunda alçada (R$)', 'text', { placeholder: '100,00' })}
        ${campo('recipientEmail', 'E-mail para notificação', 'email', { placeholder: 'aprovador@empresa.com' })}
        ${botao('criar-politica', 'Cadastrar política', 'primary')}
      </form>`)}
    ${cartao('Registrar despesa', `
      <form class="${visual.stack}" data-action="criar-despesa">
        ${campo('description', 'Descrição')}
        ${campo('amountCents', 'Valor (R$)', 'text', { placeholder: '15,00' })}
        ${selecao('currency', 'Moeda', [{ valor: 'BRL', texto: 'BRL — Real brasileiro' }])}
        ${campo('category', 'Categoria', 'text', { placeholder: 'ex.: transporte' })}
        ${campo('costCenter', 'Centro de custo', 'text', { placeholder: 'ex.: CC-1' })}
        ${campo('spentAt', 'Data do gasto', 'datetime-local')}
        ${campo('receiptKey', 'Chave do comprovante', 'text', { placeholder: 'Chave interna do comprovante' })}
        ${campo('advanceId', 'Adiantamento vinculado (opcional)', 'text', {
    obrigatorio: false, placeholder: 'Identificador do adiantamento',
  })}
        ${botao('criar-despesa', 'Registrar despesa', 'primary')}
      </form>
      <p class="${visual.muted}">fiscal.document_process e payment.refund estão A HOMOLOGAR: nenhum documento é validado e nenhum reembolso é realizado.</p>`)}
    ${cartao('Políticas cadastradas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Políticas cadastradas — Categoria, Centro de custo, Alçada automática, 1º aprovador, 2º aprovador, 2ª alçada, E-mail")}</caption>
        <thead><tr><th scope="col">Categoria</th><th scope="col">Centro de custo</th><th scope="col">Alçada automática</th><th scope="col">1º aprovador</th><th scope="col">2º aprovador</th><th scope="col">2ª alçada</th><th scope="col">E-mail</th></tr></thead>
        <tbody>${politicasLinhas || '<tr><td colspan="7">Nenhuma política cadastrada.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Despesas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Despesas — Descrição, Valor, Situação, Aprovador exigido, Data do gasto, Comprovante, Ações")}</caption>
        <thead><tr><th scope="col">Descrição</th><th scope="col">Valor</th><th scope="col">Situação</th><th scope="col">Aprovador exigido</th><th scope="col">Data do gasto</th><th scope="col">Comprovante</th><th scope="col">Ações</th></tr></thead>
        <tbody>${despesasLinhas || '<tr><td colspan="7">Nenhuma despesa registrada.</td></tr>'}</tbody>
      </table>`)}
    ${detalhe}
    ${blocoHomologacao()}`;
}

export function renderAdiantamentosFechamento(
  adiantamentos: Adiantamento[],
  fechamentos: Fechamento[],
): string {
  const adiantamentosLinhas = adiantamentos.map((adiantamento) => `
    <tr>
      <td>${escapar(adiantamento.collaboratorKey)}</td>
      <td>${escapar(formatarMoeda(adiantamento.amountCents, adiantamento.currency))}</td>
      <td>${escapar(formatarMoeda(adiantamento.balanceCents ?? adiantamento.amountCents, adiantamento.currency))}</td>
    </tr>`).join('');

  const opcoesAdiantamentos = adiantamentos.map((adiantamento) => ({
    valor: adiantamento.id,
    texto: `${adiantamento.collaboratorKey} — ${formatarMoeda(adiantamento.balanceCents ?? adiantamento.amountCents, adiantamento.currency)}`,
  }));

  const fechamentosLinhas = fechamentos.map((fechamento) => `
    <tr>
      <td>${escapar(fechamento.period)}</td>
      <td>${escapar(formatarData(fechamento.closesAt))}</td>
      <td>${badge(fechamento.status ?? '—', fechamento.status === 'closed' ? 'warning' : 'neutral')}</td>
      <td>${escapar(fechamento.justification ?? '—')}</td>
      <td>
        <form class="${visual.inline}" data-action="fechar-periodo" data-id="${escapar(fechamento.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável do fechamento" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Encerrar período</button>
        </form>
        <form class="${visual.inline}" data-action="reabrir-periodo" data-id="${escapar(fechamento.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da reabertura" required />
          <textarea class="${visual.textarea}" name="justification" placeholder="Justificativa da exceção" aria-label="Justificativa da exceção" required></textarea>
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Reabrir com justificativa</button>
        </form>
      </td>
    </tr>`).join('');

  return `
    ${cartao('Registrar adiantamento', `
      <form class="${visual.stack}" data-action="criar-adiantamento">
        ${campo('collaboratorKey', 'Colaborador', 'text', { placeholder: 'Chave do colaborador' })}
        ${campo('amountCents', 'Valor (R$)', 'text', { placeholder: '500,00' })}
        ${selecao('currency', 'Moeda', [{ valor: 'BRL', texto: 'BRL — Real brasileiro' }])}
        ${botao('criar-adiantamento', 'Registrar adiantamento', 'primary')}
      </form>`)}
    ${cartao('Saldos por colaborador', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Saldos por colaborador — Colaborador, Valor recebido, Saldo disponível")}</caption>
        <thead><tr><th scope="col">Colaborador</th><th scope="col">Valor recebido</th><th scope="col">Saldo disponível</th></tr></thead>
        <tbody>${adiantamentosLinhas || '<tr><td colspan="3">Nenhum adiantamento registrado.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Baixa na prestação de contas', `
      <form class="${visual.stack}" data-action="baixar-adiantamento">
        ${selecao('advanceId', 'Adiantamento', opcoesAdiantamentos)}
        ${campo('despesaId', 'Despesa aprovada', 'text', { placeholder: 'Identificador da despesa' })}
        ${campo('actor', 'Responsável pela baixa')}
        ${botao('baixar-adiantamento', 'Baixar adiantamento', 'primary')}
      </form>
      <p class="${visual.muted}">A baixa ocorre na prestação de contas. Nenhum reembolso é realizado e nenhum documento fiscal é validado.</p>`)}
    ${cartao('Fechamento de período', `
      <form class="${visual.stack}" data-action="criar-fechamento">
        ${campo('period', 'Período (AAAA-MM)', 'text', { placeholder: '2026-11' })}
        ${campo('closesAt', 'Data de corte', 'datetime-local')}
        ${botao('criar-fechamento', 'Registrar período', 'primary')}
      </form>`)}
    ${cartao('Períodos', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Períodos — Período, Data de corte, Situação, Justificativa, Ações")}</caption>
        <thead><tr><th scope="col">Período</th><th scope="col">Data de corte</th><th scope="col">Situação</th><th scope="col">Justificativa</th><th scope="col">Ações</th></tr></thead>
        <tbody>${fechamentosLinhas || '<tr><td colspan="5">Nenhum período registrado.</td></tr>'}</tbody>
      </table}`)}
    ${blocoHomologacao()}`;
}

export function renderExportacao(lotes: LoteContabil[]): string {
  const linhas = lotes.map((lote) => `
    <tr>
      <td>${escapar(lote.period)}</td>
      <td>${escapar(formatarMoeda(lote.totalCents))}</td>
      <td>${escapar(lote.count)}</td>
      <td>${escapar(linhasDoLote(lote.lines))}</td>
      <td>${escapar(formatarData(lote.createdAt))}</td>
    </tr>`).join('');

  return `
    ${cartao('Gerar lote contábil', `
      <form class="${visual.stack}" data-action="gerar-lote">
        ${campo('period', 'Período (AAAA-MM)', 'text', { placeholder: '2026-11' })}
        ${botao('gerar-lote', 'Gerar lote', 'primary')}
      </form>
      <p class="${visual.muted}">Somente despesas aprovadas do período e do tenant atual são agregadas. Nenhum dado de outro tenant é exposto.</p>`)}
    ${cartao('Lotes agregados', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Lotes agregados — Período, Total, Lançamentos, Linhas, Gerado em")}</caption>
        <thead><tr><th scope="col">Período</th><th scope="col">Total</th><th scope="col">Lançamentos</th><th scope="col">Linhas</th><th scope="col">Gerado em</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="5">Nenhum lote gerado.</td></tr>'}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export function renderHomologacao(): string {
  return `
    ${cartao('Situação das capacidades', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Situação das capacidades — Capacidade, Uso no CLASSIXPRESTO, Situação, Evidência")}</caption>
        <thead><tr><th scope="col">Capacidade</th><th scope="col">Uso no CLASSIXPRESTO</th><th scope="col">Situação</th><th scope="col">Evidência</th></tr></thead>
        <tbody>
          <tr>
            <td>email.send</td>
            <td>Aviso de aprovação e rejeição</td>
            <td>${badge('Executável — demo determinística', 'success')}</td>
            <td>Execução registrada com execution_id e trace_id. Não é envio real de e-mail.</td>
          </tr>
          <tr>
            <td>fiscal.document_process</td>
            <td>Processamento de comprovante</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum documento foi validado.</td>
          </tr>
          <tr>
            <td>payment.refund</td>
            <td>Reembolso de despesa aprovada</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum reembolso foi realizado.</td>
          </tr>
        </tbody>
      </table>
      <p class="${visual.muted}">Nenhuma credencial fiscal, token bancário ou dado de cartão é exibido, coletado ou armazenado nesta interface. Nenhuma API de nota fiscal, banco ou webhook de provedor é acessada.</p>`)}
    ${blocoHomologacao()}`;
}
