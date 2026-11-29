import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Conciliacao, Conta, Contadores, ItemEstoque, Lancamento, LinhaExtrato,
  LocalEstoque, MovimentoEstoque, Periodo, PreferenciaVisual, Reclassificacao,
  RelatorioBalanco, RelatorioFluxo, RelatorioResultado, SaldoEstoque,
} from '../types.js';
import {
  formatarData, formatarMoeda, indentacaoCodigo, rotuloConciliacao,
  rotuloLancamento, rotuloMovimento, rotuloStatusConciliacao,
  rotuloStatusLancamento,
} from './format.js';
import { TOTAL_LINHAS_FORMULARIO } from './lancamentos.js';

/** Aviso permanente: nada aqui emite documento, cobra ou acessa fornecedor. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: fiscal.document_process e payment.charge estão A HOMOLOGAR. '
  + 'Nenhum documento fiscal é emitido e nenhuma cobrança é realizada. '
  + 'Somente email.send (demo determinística do Core) é executado, com '
  + 'executionId e traceId registrados. Nenhum segredo de fornecedor, webhook '
  + 'ou credencial existe no navegador.';

export const AVISO_FINAL =
  ' Nenhum documento fiscal foi emitido e nenhuma cobrança foi realizada.';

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
  { id: 'contas-lancamentos', rotulo: 'Plano de contas e lançamentos' },
  { id: 'inventario', rotulo: 'Inventário e movimentações' },
  { id: 'fechamento', rotulo: 'Fechamento e conciliação' },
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
  textoVazio = 'Selecione…',
): string {
  const itens = [
    `<option value="">${escapar(textoVazio)}</option>`,
    ...opcoes.map((opcao) =>
      `<option value="${escapar(opcao.valor)}">${escapar(opcao.texto)}</option>`),
  ].join('');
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
): string {
  return `<button type="submit" class="${classeBotao(variante)}" data-action="${escapar(acao)}">${escapar(rotulo)}</button>`;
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

export function blocoHomologacao(): string {
  return `
    <div class="${visual.alert} ${visual.alertInfo}" role="status">
      ${badge('A HOMOLOGAR', 'warning')}
      <span>${escapar(AVISO_HOMOLOGACAO)}</span>
    </div>`;
}

export function cartao(titulo: string, corpo: string): string {
  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(titulo)}</h2></div>
      <div class="${visual.cardBody}">${corpo}</div>
    </section>`;
}

function listaSimples(itens: string[]): string {
  return `<ul class="${visual.list}">${itens.map((item) => `<li>${escapar(item)}</li>`).join('') || '<li>Nenhum registro.</li>'}</ul>`;
}

function opcoesContas(contas: Conta[]): Array<{ valor: string; texto: string }> {
  return contas.map((conta) => ({
    valor: conta.id,
    texto: `${indentacaoCodigo(conta.code)} — ${conta.name}`,
  }));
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
        <h1 class="${visual.heading}">APLICOM IAVENDAI</h1>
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
              ${campo('tenantId', 'Identificador da empresa', 'text', { placeholder: 'UUID do tenant', autocomplete: 'off' })}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Entrar</button>
            </form>`)}
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma credencial de fornecedor, token bancário ou dado de cartão é usada nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM IAVENDAI</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM IAVENDAI</footer>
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
          <h1 class="${visual.heading}">APLICOM IAVENDAI</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM IAVENDAI</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Contas cadastradas', contadores.contas],
    ['Lançamentos registrados', contadores.lancamentos],
    ['Itens de estoque', contadores.itensEstoque],
    ['Períodos', contadores.periodos],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores do IAVENDAI', `
      <p class="${visual.muted}">Contadores calculados somente com dados devolvidos pela API do IAVENDAI. Nenhuma regra contábil é aplicada nesta tela.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores do IAVENDAI — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export interface DadosContas {
  contas: Conta[];
  lancamentos: Lancamento[];
  reclassificacoes: Reclassificacao[];
  contaSelecionada?: Conta;
  lancamentoSelecionado?: Lancamento;
}

export function renderContas(dados: DadosContas): string {
  const linhasContas = dados.contas.map((conta) => `
    <tr>
      <td>${escapar(indentacaoCodigo(conta.code))}</td>
      <td>${escapar(conta.name)}</td>
      <td>${escapar(conta.type)}</td>
      <td>${badge(conta.active ? 'Ativa' : 'Inativa', conta.active ? 'success' : 'warning')}</td>
      <td>${acaoBotao('selecionar-conta', 'Reclassificar', conta.id)}</td>
    </tr>`).join('');

  const historico = dados.contaSelecionada
    ? cartao(`Histórico de reclassificação — ${dados.contaSelecionada.code}`, `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Histórico de reclassificação — Código anterior, Código novo, Vigência, Até, Responsável")}</caption>
        <thead><tr><th scope="col">Código anterior</th><th scope="col">Código novo</th><th scope="col">Vigência</th><th scope="col">Até</th><th scope="col">Responsável</th></tr></thead>
        <tbody>${dados.reclassificacoes.map((item) => `
          <tr>
            <td>${escapar(item.oldCode)}</td>
            <td>${escapar(item.newCode)}</td>
            <td>${escapar(formatarData(item.validFrom))}</td>
            <td>${escapar(formatarData(item.validTo))}</td>
            <td>${escapar(item.actor)}</td>
          </tr>`).join('') || '<tr><td colspan="5">Nenhuma reclassificação registrada.</td></tr>'}</tbody>
      </table>
      <form class="${visual.stack}" data-action="reclassificar" data-id="${escapar(dados.contaSelecionada.id)}">
        ${campo('newCode', 'Novo código', 'text', { placeholder: '1.1.01.001' })}
        ${campo('actor', 'Responsável pela reclassificação')}
        ${campo('validFrom', 'Vigência (opcional)', 'date', { obrigatorio: false })}
        ${botao('reclassificar', 'Registrar reclassificação', 'primary')}
      </form>`)
    : '';

  const opcoes = opcoesContas(dados.contas);
  const linhasFormulario = Array.from({ length: TOTAL_LINHAS_FORMULARIO }, (_, indice) => {
    const numero = indice + 1;
    return `
      <div class="${visual.inline}">
        ${selecao(`accountId${numero}`, `Conta ${numero}`, opcoes, numero <= 2)}
        ${campo(`debito${numero}`, `Débito ${numero} (R$)`, 'text', {
    obrigatorio: numero <= 2, placeholder: '0,00',
  })}
        ${campo(`credito${numero}`, `Crédito ${numero} (R$)`, 'text', {
    obrigatorio: numero <= 2, placeholder: '0,00',
  })}
      </div>`;
  }).join('');

  const detalhe = dados.lancamentoSelecionado
    ? cartao(`Lançamento — ${dados.lancamentoSelecionado.description}`, `
      <p>${badge(rotuloStatusLancamento(dados.lancamentoSelecionado.status))}</p>
      <p class="${visual.muted}">${escapar(rotuloLancamento(dados.lancamentoSelecionado))}</p>
      ${dados.lancamentoSelecionado.reversesEntryId
    ? `<p class="${visual.muted}">Estorno do lançamento: ${escapar(dados.lancamentoSelecionado.reversesEntryId)}.</p>`
    : ''}
      ${(dados.lancamentoSelecionado.lines ?? []).length
    ? `<table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Lançamento — Conta, Débito, Crédito")}</caption>
          <thead><tr><th scope="col">Conta</th><th scope="col">Débito</th><th scope="col">Crédito</th></tr></thead>
          <tbody>${(dados.lancamentoSelecionado.lines ?? []).map((linha) => `
            <tr>
              <td>${escapar(linha.accountId)}</td>
              <td>${escapar(formatarMoeda(linha.debitCents))}</td>
              <td>${escapar(formatarMoeda(linha.creditCents))}</td>
            </tr>`).join('')}</tbody>
        </table>`
    : ''}
      <form class="${visual.stack}" data-action="estornar" data-id="${escapar(dados.lancamentoSelecionado.id)}">
        ${campo('actor', 'Responsável pelo estorno')}
        ${botao('estornar', 'Estornar com lançamento compensatório')}
      </form>
      <form class="${visual.inline}" data-action="tentar-emissao" data-id="${escapar(dados.lancamentoSelecionado.id)}">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar emitir documento (bloqueado)</button>
      </form>`)
    : '';

  return `
    ${cartao('Cadastro organizacional', `
      <form class="${visual.stack}" data-action="criar-organizacao">
        ${campo('code', 'Código da organização')}
        ${campo('name', 'Nome da organização')}
        ${botao('criar-organizacao', 'Cadastrar organização', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="criar-centro">
        ${campo('code', 'Código do centro de custo')}
        ${campo('name', 'Nome do centro de custo')}
        ${campo('parentId', 'Centro pai (opcional)', 'text', { obrigatorio: false })}
        ${botao('criar-centro', 'Cadastrar centro de custo')}
      </form>
      <form class="${visual.stack}" data-action="criar-departamento">
        ${campo('code', 'Código do departamento')}
        ${campo('name', 'Nome do departamento')}
        ${campo('parentId', 'Departamento pai (opcional)', 'text', { obrigatorio: false })}
        ${botao('criar-departamento', 'Cadastrar departamento')}
      </form>`)}
    ${cartao('Plano de contas', `
      <form class="${visual.stack}" data-action="criar-conta">
        ${campo('code', 'Código da conta')}
        ${campo('name', 'Nome da conta')}
        ${selecao('type', 'Tipo', [
    { valor: 'asset', texto: 'Ativo' },
    { valor: 'liability', texto: 'Passivo' },
    { valor: 'equity', texto: 'Patrimônio líquido' },
    { valor: 'revenue', texto: 'Receita' },
    { valor: 'expense', texto: 'Despesa' },
  ])}
        ${campo('parentId', 'Conta pai (opcional)', 'text', { obrigatorio: false })}
        ${botao('criar-conta', 'Cadastrar conta', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Plano de contas — Código, Nome, Tipo, Situação, Ações")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Nome</th><th scope="col">Tipo</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhasContas || '<tr><td colspan="5">Nenhuma conta cadastrada.</td></tr>'}</tbody>
      </table>`)}
    ${historico}
    ${cartao('Lançamento balanceado', `
      <p class="${visual.muted}">O navegador apenas confere se débito e crédito são iguais. Quem valida a vigência, grava em uma transação e registra a auditoria é o backend.</p>
      <form class="${visual.stack}" data-action="criar-lancamento">
        ${campo('description', 'Descrição')}
        ${campo('entryDate', 'Data do lançamento (opcional)', 'date', { obrigatorio: false })}
        ${campo('periodId', 'Período (opcional)', 'text', { obrigatorio: false, placeholder: 'UUID do período' })}
        ${linhasFormulario}
        ${botao('criar-lancamento', 'Registrar lançamento', 'primary')}
      </form>`)}
    ${cartao('Lançamentos', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Lançamentos — Descrição, Situação, Débito, Crédito, Ações")}</caption>
        <thead><tr><th scope="col">Descrição</th><th scope="col">Situação</th><th scope="col">Débito</th><th scope="col">Crédito</th><th scope="col">Ações</th></tr></thead>
        <tbody>${dados.lancamentos.map((lancamento) => `
          <tr>
            <td>${escapar(lancamento.description)}</td>
            <td>${badge(rotuloStatusLancamento(lancamento.status))}</td>
            <td>${escapar(formatarMoeda(lancamento.totalDebitCents))}</td>
            <td>${escapar(formatarMoeda(lancamento.totalCreditCents))}</td>
            <td>${acaoBotao('selecionar-lancamento', 'Abrir', lancamento.id)}</td>
          </tr>`).join('') || '<tr><td colspan="5">Nenhum lançamento registrado.</td></tr>'}</tbody>
      </table>`)}
    ${detalhe}
    ${blocoHomologacao()}`;
}

export interface DadosInventario {
  itens: ItemEstoque[];
  locais: LocalEstoque[];
  saldos: SaldoEstoque[];
  movimentacoes: MovimentoEstoque[];
}

function nomeItem(itens: ItemEstoque[], id: string): string {
  return itens.find((item) => item.id === id)?.description ?? id;
}

function nomeLocal(locais: LocalEstoque[], id: string): string {
  return locais.find((local) => local.id === id)?.code ?? id;
}

export function renderInventario(dados: DadosInventario): string {
  const itensLinhas = dados.itens.map((item) => `
    <tr>
      <td>${escapar(item.sku)}</td>
      <td>${escapar(item.description)}</td>
      <td>${escapar(formatarMoeda(item.unitCostCents))}</td>
      <td>${escapar(formatarData(item.createdAt))}</td>
    </tr>`).join('');

  const locaisLinhas = dados.locais.map((local) => `
    <tr>
      <td>${escapar(local.code)}</td>
      <td>${escapar(local.description)}</td>
      <td>${escapar(formatarData(local.createdAt))}</td>
    </tr>`).join('');

  const saldosLinhas = dados.saldos.map((saldo) => `
    <tr>
      <td>${escapar(nomeItem(dados.itens, saldo.itemId))}</td>
      <td>${escapar(nomeLocal(dados.locais, saldo.locationId))}</td>
      <td>${escapar(saldo.quantityOnHand)}</td>
    </tr>`).join('');

  const movimentacoesLinhas = dados.movimentacoes.map((movimento) => `
    <tr>
      <td>${escapar(nomeItem(dados.itens, movimento.itemId))}</td>
      <td>${escapar(nomeLocal(dados.locais, movimento.locationId))}</td>
      <td>${escapar(rotuloMovimento(movimento.kind))}</td>
      <td>${escapar(movimento.quantity)}</td>
      <td>${escapar(movimento.balanceAfter)}</td>
      <td>${escapar(formatarData(movimento.createdAt))}</td>
    </tr>`).join('');

  return `
    ${cartao('Itens e locais', `
      <form class="${visual.stack}" data-action="criar-item">
        ${campo('sku', 'SKU')}
        ${campo('description', 'Descrição')}
        ${campo('unitCostCents', 'Custo unitário (R$)', 'text', { placeholder: '10,00' })}
        ${botao('criar-item', 'Cadastrar item', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="criar-local">
        ${campo('code', 'Código do local')}
        ${campo('description', 'Descrição do local')}
        ${botao('criar-local', 'Cadastrar local', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Itens e locais — SKU, Descrição, Custo, Registro")}</caption>
        <thead><tr><th scope="col">SKU</th><th scope="col">Descrição</th><th scope="col">Custo</th><th scope="col">Registro</th></tr></thead>
        <tbody>${itensLinhas || '<tr><td colspan="4">Nenhum item cadastrado.</td></tr>'}</tbody>
      </table>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Itens e locais — Local, Descrição, Registro")}</caption>
        <thead><tr><th scope="col">Local</th><th scope="col">Descrição</th><th scope="col">Registro</th></tr></thead>
        <tbody>${locaisLinhas || '<tr><td colspan="3">Nenhum local cadastrado.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Movimentações', `
      <form class="${visual.stack}" data-action="registrar-movimento">
        ${selecao('itemId', 'Item', dados.itens.map((item) => ({ valor: item.id, texto: item.description })))}
        ${selecao('locationId', 'Local', dados.locais.map((local) => ({ valor: local.id, texto: local.code })))}
        ${selecao('kind', 'Tipo', [
    { valor: 'entry', texto: 'Entrada' },
    { valor: 'exit', texto: 'Saída' },
    { valor: 'transfer', texto: 'Transferência' },
  ])}
        ${campo('quantity', 'Quantidade', 'text', { placeholder: '1' })}
        ${botao('registrar-movimento', 'Registrar movimentação', 'primary')}
      </form>
      <p class="${visual.muted}">Saldo insuficiente é negado pelo backend, sem saldo negativo e sem detalhe técnico na tela.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Movimentações — Item, Local, Tipo, Qtd., Saldo após, Registro")}</caption>
        <thead><tr><th scope="col">Item</th><th scope="col">Local</th><th scope="col">Tipo</th><th scope="col">Qtd.</th><th scope="col">Saldo após</th><th scope="col">Registro</th></tr></thead>
        <tbody>${movimentacoesLinhas || '<tr><td colspan="6">Nenhuma movimentação registrada.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Saldo por item e local', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Saldo por item e local — Item, Local, Quantidade em saldo")}</caption>
        <thead><tr><th scope="col">Item</th><th scope="col">Local</th><th scope="col">Quantidade em saldo</th></tr></thead>
        <tbody>${saldosLinhas || '<tr><td colspan="3">Nenhum saldo registrado.</td></tr>'}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export interface DadosFechamento {
  periodos: Periodo[];
  periodoSelecionado?: Periodo;
  extratos: LinhaExtrato[];
  conciliacoes: Conciliacao[];
  balanco?: RelatorioBalanco;
  resultado?: RelatorioResultado;
  fluxo?: RelatorioFluxo;
}

function notificacoes(periodo: Periodo): string {
  const lista = Array.isArray(periodo.notifications) ? periodo.notifications : [];
  if (!lista.length) return '<p class="">Nenhum aviso de fechamento registrado.</p>';
  return `<ul class="${visual.list}">${lista.map((notificacao) => `
    <li>email.send · execução ${escapar(notificacao.executionId)} · rastro ${escapar(notificacao.traceId)} · versão ${escapar(notificacao.connectorVersion ?? '—')} · chave ${escapar(notificacao.idempotencyKey ?? '—')}</li>
  `).join('')}</ul>`;
}

export function renderFechamento(dados: DadosFechamento): string {
  const periodosLinhas = dados.periodos.map((periodo) => `
    <tr>
      <td>${escapar(periodo.code)}</td>
      <td>${escapar(formatarData(periodo.startsAt))}</td>
      <td>${escapar(formatarData(periodo.endsAt))}</td>
      <td>${badge(periodo.closedAt ? 'Encerrado' : 'Aberto', periodo.closedAt ? 'success' : 'warning')}</td>
      <td>${acaoBotao('selecionar-periodo', 'Abrir', periodo.id)}</td>
    </tr>`).join('');

  const extratosLinhas = dados.extratos.map((linha) => `
    <tr>
      <td>${escapar(formatarData(linha.statementDate))}</td>
      <td>${escapar(linha.description)}</td>
      <td>${escapar(formatarMoeda(linha.amountCents))}</td>
      <td>${escapar(linha.externalReference)}</td>
      <td>${badge(linha.reconciled ? 'Conciliado' : 'Pendente', linha.reconciled ? 'success' : 'warning')}</td>
    </tr>`).join('');

  const conciliacoesLinhas = dados.conciliacoes.map((item) => `
    <tr>
      <td>${escapar(rotuloStatusConciliacao(item.status))}</td>
      <td>${escapar(rotuloConciliacao(item))}</td>
      <td>${escapar(formatarData(item.reviewedAt))}</td>
      <td>
        <form class="${visual.inline}" data-action="revisar" data-id="${escapar(item.id)}">
          ${campo('actor', 'Responsável pela revisão')}
          ${areaTexto('note', 'Nota da revisão', 'Descreva a divergência')}
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Registrar revisão</button>
        </form>
      </td>
    </tr>`).join('');

  const periodo = dados.periodoSelecionado;
  const detalhe = periodo
    ? cartao(`Período ${periodo.code}`, `
      <p class="${visual.muted}">Início ${escapar(formatarData(periodo.startsAt))} · fim ${escapar(formatarData(periodo.endsAt))} · corte ${escapar(formatarData(periodo.closedAt))}</p>
      ${notificacoes(periodo)}
      <form class="${visual.stack}" data-action="fechar-periodo" data-id="${escapar(periodo.id)}">
        <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Fechar período e avisar via email.send</button>
      </form>
      <form class="${visual.stack}" data-action="gerar-relatorios" data-id="${escapar(periodo.id)}">
        <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Gerar relatórios</button>
      </form>`)
    : '';

  const relatorios = dados.balanco || dados.resultado || dados.fluxo
    ? cartao('Relatórios gerenciais', `
      ${dados.balanco ? `<table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Relatórios gerenciais — Conta, Código, Saldo")}</caption>
        <thead><tr><th scope="col">Conta</th><th scope="col">Código</th><th scope="col">Saldo</th></tr></thead>
        <tbody>${dados.balanco.accounts.map((conta) => `
          <tr><td>${escapar(conta.name)}</td><td>${escapar(conta.code)}</td><td>${escapar(formatarMoeda(conta.balanceCents))}</td></tr>
        `).join('')}</tbody>
        <tfoot><tr><td colspan="2">Débitos / créditos</td><td>${escapar(formatarMoeda(dados.balanco.totalDebitCents))} / ${escapar(formatarMoeda(dados.balanco.totalCreditCents))}</td></tr></tfoot>
      </table>` : ''}
      ${dados.resultado ? `<p class="${visual.muted}">DRE: receitas ${escapar(formatarMoeda(dados.resultado.revenuesCents))} · despesas ${escapar(formatarMoeda(dados.resultado.expensesCents))} · resultado ${escapar(formatarMoeda(dados.resultado.resultCents))}.</p>` : ''}
      ${dados.fluxo ? `<p class="${visual.muted}">Fluxo de caixa: entradas ${escapar(formatarMoeda(dados.fluxo.inflowsCents))} · saídas ${escapar(formatarMoeda(dados.fluxo.outflowsCents))} · líquido ${escapar(formatarMoeda(dados.fluxo.netCents))}.</p>` : ''}`)
    : '';

  return `
    ${cartao('Períodos', `
      <form class="${visual.stack}" data-action="criar-periodo">
        ${campo('code', 'Código do período')}
        ${campo('startsAt', 'Início', 'datetime-local')}
        ${campo('endsAt', 'Fim', 'datetime-local')}
        ${botao('criar-periodo', 'Cadastrar período', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Períodos — Código, Início, Fim, Situação, Ações")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Início</th><th scope="col">Fim</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${periodosLinhas || '<tr><td colspan="5">Nenhum período cadastrado.</td></tr>'}</tbody>
      </table>
      <p class="${visual.muted}">Após a data de corte, o backend bloqueia lançamentos retroativos e mantém o saldo inalterado.</p>`)}
    ${detalhe}
    ${cartao('Linhas de extrato', `
      <form class="${visual.stack}" data-action="criar-extrato">
        ${campo('statementDate', 'Data do extrato', 'date')}
        ${campo('description', 'Descrição')}
        ${campo('amountCents', 'Valor (R$)', 'text', { placeholder: '100,00' })}
        ${campo('externalReference', 'Referência externa')}
        ${botao('criar-extrato', 'Registrar linha de extrato', 'primary')}
      </form>
      <p class="${visual.muted}">O extrato é registrado explicitamente no backend do IAVENDAI; nenhuma integração bancária é inventada.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Linhas de extrato — Data, Descrição, Valor, Referência, Situação")}</caption>
        <thead><tr><th scope="col">Data</th><th scope="col">Descrição</th><th scope="col">Valor</th><th scope="col">Referência</th><th scope="col">Situação</th></tr></thead>
        <tbody>${extratosLinhas || '<tr><td colspan="5">Nenhuma linha de extrato registrada.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Conciliação e revisão', `
      <form class="${visual.stack}" data-action="conciliar">
        ${selecao('statementLineId', 'Linha de extrato', dados.extratos.map((linha) => ({ valor: linha.id, texto: linha.description })))}
        ${campo('journalLineId', 'Identificador da linha contábil', 'text', { placeholder: 'UUID da linha do lançamento' })}
        ${botao('conciliar', 'Conciliar', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Conciliação e revisão — Situação, Vínculo, Revisão, Ações")}</caption>
        <thead><tr><th scope="col">Situação</th><th scope="col">Vínculo</th><th scope="col">Revisão</th><th scope="col">Ações</th></tr></thead>
        <tbody>${conciliacoesLinhas || '<tr><td colspan="4">Nenhuma conciliação registrada.</td></tr>'}</tbody>
      </table>
      <form class="${visual.inline}" data-action="tentar-cobranca">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar cobrar (bloqueado)</button>
      </form>
      <p class="${visual.muted}">O vínculo contábil com CLASSIXPRESTO, OFICINA e CLASSIXPAY é apenas metadado/capacidade via APLICOM Core: nenhum código desses aplicativos é importado.</p>`)}
    ${relatorios}
    ${blocoHomologacao()}`;
}

export function renderHomologacao(): string {
  return `
    ${cartao('Situação das capacidades', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Situação das capacidades — Capacidade, Uso no IAVENDAI, Situação, Evidência")}</caption>
        <thead><tr><th scope="col">Capacidade</th><th scope="col">Uso no IAVENDAI</th><th scope="col">Situação</th><th scope="col">Evidência</th></tr></thead>
        <tbody>
          <tr>
            <td>email.send</td>
            <td>Aviso de fechamento do período</td>
            <td>${badge('Executável — demo determinística', 'success')}</td>
            <td>Execução registrada com executionId e traceId. Não é envio real de e-mail.</td>
          </tr>
          <tr>
            <td>fiscal.document_process</td>
            <td>Emissão documental</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum documento fiscal é emitido; a rota apenas devolve o bloqueio seguro.</td>
          </tr>
          <tr>
            <td>payment.charge</td>
            <td>Recebimentos conciliados</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhuma cobrança é realizada; a rota apenas devolve o bloqueio seguro.</td>
          </tr>
        </tbody>
      </table>
      <p class="${visual.muted}">CLASSIXPRESTO, OFICINA e CLASSIXPAY aparecem somente como metadado/capacidade via APLICOM Core. Nenhum segredo de fornecedor, endereço de webhook ou credencial é exibido, coletado ou armazenado nesta interface.</p>`)}
    ${blocoHomologacao()}`;
}

