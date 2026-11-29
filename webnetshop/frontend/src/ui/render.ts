import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  AgrupamentoVendas, Categoria, Carrinho, Contadores, Devolucao, OpcaoFrete,
  Pedido, Preco, PreferenciaVisual, Produto, RelatorioVendas, Variante,
} from '../types.js';
import {
  formatarData, formatarMoeda, rotuloAgrupamento, rotuloStatusDevolucao,
  rotuloStatusPedido, rotuloStatusProduto,
} from './format.js';

/** Aviso permanente: nada aqui cobra, estorna, cota externamente ou guarda segredo. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: payment.charge, payment.refund e shipping.quote estão A HOMOLOGAR. '
  + 'Nenhuma cobrança é realizada, nenhum estorno é emitido e nenhuma cotação '
  + 'externa é consultada. Somente email.send (demo determinística do Core) é '
  + 'executado na confirmação do pedido, com executionId e traceId registrados. '
  + 'Pedidos permanecem aguardando pagamento. Nenhum segredo de fornecedor, '
  + 'webhook, cartão ou chave de API existe no navegador.';

export const AVISO_FINAL =
  ' Nenhuma cobrança foi realizada, nenhum estorno foi emitido e nenhuma cotação externa foi consultada.';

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
  { id: 'catalogo', rotulo: 'Catálogo' },
  { id: 'carrinho-checkout', rotulo: 'Carrinho e checkout' },
  { id: 'pedidos-devolucoes', rotulo: 'Pedidos e devoluções' },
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
        <h1 class="${visual.heading}">WEBNETSHOP</h1>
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
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma credencial de fornecedor, token de cartão ou chave de API é usada nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — WEBNETSHOP</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — WEBNETSHOP</footer>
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
          <h1 class="${visual.heading}">WEBNETSHOP</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — WEBNETSHOP</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Categorias cadastradas', contadores.categorias],
    ['Produtos cadastrados', contadores.produtos],
    ['Variantes com estoque', contadores.variantes],
    ['Pedidos registrados', contadores.pedidos],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores da WEBNETSHOP', `
      <p class="${visual.muted}">Contadores calculados somente com dados devolvidos pela API da WEBNETSHOP. Nenhuma regra de catálogo, preço ou estoque é aplicada nesta tela.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores da WEBNETSHOP — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export interface DadosCatalogo {
  categorias: Categoria[];
  produtos: Produto[];
  variantes: Variante[];
  precos: Preco[];
  fretes: OpcaoFrete[];
}

function opcoesProdutos(produtos: Produto[]): Array<{ valor: string; texto: string }> {
  return produtos.map((produto) => ({
    valor: produto.id,
    texto: `${produto.code} — ${produto.name}`,
  }));
}

function opcoesVariantes(variantes: Variante[]): Array<{ valor: string; texto: string }> {
  return variantes.map((variante) => ({
    valor: variante.id,
    texto: `${variante.sku} — ${variante.stockOnHand} em estoque`,
  }));
}

export function renderCatalogo(dados: DadosCatalogo): string {
  const categoriasLinhas = dados.categorias.map((categoria) => `
    <tr>
      <td>${escapar(categoria.code)}</td>
      <td>${escapar(categoria.name)}</td>
      <td>${escapar(categoria.parentId ?? '—')}</td>
    </tr>`).join('');

  const produtosLinhas = dados.produtos.map((produto) => `
    <tr>
      <td>${escapar(produto.code)}</td>
      <td>${escapar(produto.name)}</td>
      <td>${badge(rotuloStatusProduto(produto.status), produto.status === 'published' ? 'success' : 'warning')}</td>
      <td>${produto.status === 'published'
    ? ''
    : acaoBotao('publicar-produto', 'Publicar', produto.id, 'primary')}</td>
    </tr>`).join('');

  const variantesLinhas = dados.variantes.map((variante) => `
    <tr>
      <td>${escapar(variante.sku)}</td>
      <td>${escapar(variante.description ?? '—')}</td>
      <td>${escapar(variante.stockOnHand)}</td>
    </tr>`).join('');

  const precosLinhas = dados.precos.map((preco) => `
    <tr>
      <td>${escapar(dados.variantes.find((variante) => variante.id === preco.variantId)?.sku ?? preco.variantId)}</td>
      <td>${escapar(formatarMoeda(preco.amountCents))}</td>
      <td>${escapar(formatarData(preco.validFrom))}</td>
      <td>${escapar(formatarData(preco.validTo))}</td>
    </tr>`).join('');

  const fretesLinhas = dados.fretes.map((frete) => `
    <tr>
      <td>${escapar(frete.code)}</td>
      <td>${escapar(frete.description)}</td>
      <td>${escapar(formatarMoeda(frete.amountCents))}</td>
      <td>${badge(frete.active ? 'Ativa' : 'Inativa', frete.active ? 'success' : 'warning')}</td>
    </tr>`).join('');

  return `
    ${cartao('Categorias e produtos', `
      <form class="${visual.stack}" data-action="criar-categoria">
        ${campo('code', 'Código da categoria')}
        ${campo('name', 'Nome da categoria')}
        ${campo('parentId', 'Categoria pai (opcional)', 'text', { obrigatorio: false })}
        ${botao('criar-categoria', 'Cadastrar categoria', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="criar-produto">
        ${campo('code', 'Código do produto')}
        ${campo('name', 'Nome do produto')}
        ${selecao('categoryId', 'Categoria (opcional)', dados.categorias.map((categoria) => ({
    valor: categoria.id, texto: categoria.name,
  })), false)}
        ${campo('description', 'Descrição (opcional)', 'text', { obrigatorio: false })}
        ${botao('criar-produto', 'Cadastrar rascunho', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Categorias e produtos — Código, Nome, Situação, Ações")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Nome</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${produtosLinhas || '<tr><td colspan="4">Nenhum produto cadastrado.</td></tr>'}</tbody>
      </table>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Categorias e produtos — Código, Nome, Categoria pai")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Nome</th><th scope="col">Categoria pai</th></tr></thead>
        <tbody>${categoriasLinhas || '<tr><td colspan="3">Nenhuma categoria cadastrada.</td></tr>'}</tbody>
      </table>
      <p class="${visual.muted}">A publicação é controlada: somente produtos publicados entram no carrinho e no checkout.</p>`)}
    ${cartao('Variantes, preços e entrega local', `
      <form class="${visual.stack}" data-action="criar-variante">
        ${selecao('productId', 'Produto', opcoesProdutos(dados.produtos))}
        ${campo('sku', 'SKU')}
        ${campo('description', 'Descrição (opcional)', 'text', { obrigatorio: false })}
        ${campo('stockOnHand', 'Estoque disponível', 'text', { placeholder: '0' })}
        ${botao('criar-variante', 'Cadastrar variante', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="criar-preco">
        ${selecao('variantId', 'Variante', opcoesVariantes(dados.variantes))}
        ${campo('amountCents', 'Preço (R$)', 'text', { placeholder: '0,00' })}
        ${campo('validFrom', 'Vigência (opcional)', 'text', { obrigatorio: false, placeholder: 'ISO 8601' })}
        ${botao('criar-preco', 'Registrar preço vigente', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="criar-frete">
        ${campo('code', 'Código da opção')}
        ${campo('description', 'Descrição da opção')}
        ${campo('amountCents', 'Valor (R$)', 'text', { placeholder: '0,00' })}
        ${botao('criar-frete', 'Cadastrar opção de entrega', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Variantes, preços e entrega local — SKU, Descrição, Estoque")}</caption>
        <thead><tr><th scope="col">SKU</th><th scope="col">Descrição</th><th scope="col">Estoque</th></tr></thead>
        <tbody>${variantesLinhas || '<tr><td colspan="3">Nenhuma variante cadastrada.</td></tr>'}</tbody>
      </table>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Variantes, preços e entrega local — Variante, Preço, Vigência, Até")}</caption>
        <thead><tr><th scope="col">Variante</th><th scope="col">Preço</th><th scope="col">Vigência</th><th scope="col">Até</th></tr></thead>
        <tbody>${precosLinhas || '<tr><td colspan="4">Nenhum preço registrado.</td></tr>'}</tbody>
      </table>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Variantes, preços e entrega local — Código, Descrição, Valor, Situação")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Descrição</th><th scope="col">Valor</th><th scope="col">Situação</th></tr></thead>
        <tbody>${fretesLinhas || '<tr><td colspan="4">Nenhuma opção de entrega cadastrada.</td></tr>'}</tbody>
      </table>
      <p class="${visual.muted}">As opções acima são locais, cadastradas nesta empresa. Nenhuma transportadora externa é consultada.</p>`)}
    ${blocoHomologacao()}`;
}

export interface DadosCarrinho {
  carrinhos: Carrinho[];
  carrinho?: Carrinho;
  variantes: Variante[];
  fretes: OpcaoFrete[];
  chaveSugerida?: string;
}

export function renderCarrinho(dados: DadosCarrinho): string {
  const selecaoCarrinhos = dados.carrinhos.map((carrinho) => ({
    valor: carrinho.id,
    texto: `${carrinho.sessionId} — ${carrinho.totalCents} centavos`,
  }));

  const itensLinhas = (dados.carrinho?.items ?? []).map((item) => `
    <tr>
      <td>${escapar(item.variantId)}</td>
      <td>${escapar(item.quantity)}</td>
      <td>${escapar(formatarMoeda(item.unitPriceCents))}</td>
    </tr>`).join('');

  return `
    ${cartao('Carrinho por sessão', `
      <form class="${visual.stack}" data-action="criar-carrinho">
        ${campo('sessionId', 'Identificador da sessão (opcional)', 'text', { obrigatorio: false })}
        ${botao('criar-carrinho', 'Criar carrinho', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Carrinho por sessão — Sessão, Total, Ações")}</caption>
        <thead><tr><th scope="col">Sessão</th><th scope="col">Total</th><th scope="col">Ações</th></tr></thead>
        <tbody>${dados.carrinhos.map((carrinho) => `
          <tr>
            <td>${escapar(carrinho.sessionId)}</td>
            <td>${escapar(formatarMoeda(carrinho.totalCents))}</td>
            <td>${acaoBotao('selecionar-carrinho', 'Abrir', carrinho.id)}</td>
          </tr>`).join('') || '<tr><td colspan="3">Nenhum carrinho criado.</td></tr>'}</tbody>
      </table>
      ${dados.carrinho ? cartao(`Carrinho ${dados.carrinho.sessionId}`, `
        <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Carrinho — Variante, Quantidade, Preço unitário")}</caption>
          <thead><tr><th scope="col">Variante</th><th scope="col">Quantidade</th><th scope="col">Preço unitário</th></tr></thead>
          <tbody>${itensLinhas || '<tr><td colspan="3">Carrinho vazio.</td></tr>'}</tbody>
        </table>
        <p class="${visual.muted}">Total calculado pela API: ${escapar(formatarMoeda(dados.carrinho.totalCents))}. O preço é recalculado no checkout pela vigência.</p>`) : ''}
      <form class="${visual.stack}" data-action="adicionar-item">
        ${selecao('variantId', 'Variante', dados.variantes.map((variante) => ({
    valor: variante.id, texto: variante.sku,
  })))}
        ${campo('quantity', 'Quantidade', 'text', { placeholder: '1' })}
        ${botao('adicionar-item', 'Adicionar ao carrinho')}
      </form>`)}
    ${cartao('Checkout idempotente', `
      <p class="${visual.muted}">O pedido nasce aguardando pagamento. Nenhuma cobrança é feita e nenhum status de pago é inventado.</p>
      <form class="${visual.stack}" data-action="finalizar-checkout">
        ${selecao('cartId', 'Carrinho', selecaoCarrinhos)}
        ${campo('idempotencyKey', 'Chave de idempotência', 'text', {
    placeholder: 'chave-unica-do-pedido',
    valor: dados.chaveSugerida,
  })}
        ${selecao('shippingOptionId', 'Opção de entrega (opcional)', dados.fretes.map((frete) => ({
    valor: frete.id, texto: `${frete.code} — ${formatarMoeda(frete.amountCents)}`,
  })), false)}
        ${campo('channel', 'Canal (opcional)', 'text', { obrigatorio: false, placeholder: 'loja' })}
        ${botao('finalizar-checkout', 'Registrar pedido', 'primary')}
      </form>
      <form class="${visual.inline}" data-action="tentar-cobranca">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar cobrar (bloqueado)</button>
      </form>
      <form class="${visual.inline}" data-action="tentar-cotacao">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar cotação externa (bloqueado)</button>
      </form>`)}
    ${blocoHomologacao()}`;
}

function avisosDoPedido(pedido: Pedido): string {
  const avisos = Array.isArray(pedido.notifications) ? pedido.notifications : [];
  if (!avisos.length) return '<p class="">Nenhum aviso de confirmação registrado.</p>';
  return `<ul class="${visual.list}">${avisos.map((aviso) => `
    <li>email.send · execução ${escapar(aviso.executionId)} · rastro ${escapar(aviso.traceId)} · versão ${escapar(aviso.connectorVersion ?? '—')} · chave ${escapar(aviso.idempotencyKey)}</li>
  `).join('')}</ul>`;
}

export interface DadosPedidos {
  pedidos: Pedido[];
  pedido?: Pedido;
  devolucoes: Devolucao[];
  relatorio?: RelatorioVendas;
}

export function renderPedidos(dados: DadosPedidos): string {
  const pedidosLinhas = dados.pedidos.map((pedido) => `
    <tr>
      <td>${escapar(pedido.orderNumber)}</td>
      <td>${badge(rotuloStatusPedido(pedido.status), pedido.status === 'cancelled' ? 'warning' : 'neutral')}</td>
      <td>${escapar(formatarMoeda(pedido.totalCents))}</td>
      <td>${escapar(formatarData(pedido.createdAt))}</td>
      <td>${acaoBotao('selecionar-pedido', 'Abrir', pedido.id)}</td>
    </tr>`).join('');

  const detalhe = dados.pedido
    ? cartao(`Pedido ${dados.pedido.orderNumber}`, `
      <p class="${visual.muted}">Chave: ${escapar(dados.pedido.idempotencyKey)} · sessão: ${escapar(dados.pedido.customerSessionId)} · canal: ${escapar(dados.pedido.channel)}</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Pedido — SKU, Descrição, Qtd., Preço unitário")}</caption>
        <thead><tr><th scope="col">SKU</th><th scope="col">Descrição</th><th scope="col">Qtd.</th><th scope="col">Preço unitário</th></tr></thead>
        <tbody>${dados.pedido.items.map((item) => `
          <tr>
            <td>${escapar(item.sku)}</td>
            <td>${escapar(item.description ?? '—')}</td>
            <td>${escapar(item.quantity)}</td>
            <td>${escapar(formatarMoeda(item.unitPriceCents))}</td>
          </tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">Subtotal / entrega / total</td><td>${escapar(formatarMoeda(dados.pedido.subtotalCents))} / ${escapar(formatarMoeda(dados.pedido.shippingCents))} / ${escapar(formatarMoeda(dados.pedido.totalCents))}</td></tr></tfoot>
      </table>
      ${avisosDoPedido(dados.pedido)}
      <form class="${visual.stack}" data-action="cancelar-pedido" data-id="${escapar(dados.pedido.id)}">
        ${campo('actor', 'Responsável pelo cancelamento')}
        ${botao('cancelar-pedido', 'Cancelar e devolver estoque', 'quiet')}
      </form>
      <form class="${visual.inline}" data-action="tentar-estorno" data-id="${escapar(dados.pedido.id)}">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar estorno (bloqueado)</button>
      </form>`)
    : '';

  const devolucoesLinhas = dados.devolucoes.map((devolucao) => `
    <tr>
      <td>${escapar(devolucao.orderId)}</td>
      <td>${escapar(devolucao.reason)}</td>
      <td>${badge(rotuloStatusDevolucao(devolucao.status), devolucao.status === 'approved' ? 'success' : 'warning')}</td>
      <td>${devolucao.status === 'approved'
    ? ''
    : `<form class="${visual.inline}" data-action="aprovar-devolucao" data-id="${escapar(devolucao.id)}">
             ${campo('actor', 'Responsável pela aprovação')}
             <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Aprovar</button>
           </form>`}</td>
    </tr>`).join('');

  const relatorio = dados.relatorio
    ? cartao(`Relatório — ${escapar(rotuloAgrupamento(dados.relatorio.groupBy))}`, `
      <p class="${visual.muted}">Total ${escapar(formatarMoeda(dados.relatorio.totalCents))} em ${escapar(dados.relatorio.orderCount)} pedidos não cancelados.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Relatório — Grupo, Receita, Pedidos")}</caption>
        <thead><tr><th scope="col">Grupo</th><th scope="col">Receita</th><th scope="col">Pedidos</th></tr></thead>
        <tbody>${dados.relatorio.groups.map((grupo) => `
          <tr>
            <td>${escapar(grupo.key)}</td>
            <td>${escapar(formatarMoeda(grupo.revenueCents))}</td>
            <td>${escapar(grupo.orderCount)}</td>
          </tr>`).join('') || '<tr><td colspan="3">Nenhum dado no período.</td></tr>'}</tbody>
      </table>`)
    : '';

  return `
    ${cartao('Pedidos', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Pedidos — Pedido, Situação, Total, Registro, Ações")}</caption>
        <thead><tr><th scope="col">Pedido</th><th scope="col">Situação</th><th scope="col">Total</th><th scope="col">Registro</th><th scope="col">Ações</th></tr></thead>
        <tbody>${pedidosLinhas || '<tr><td colspan="5">Nenhum pedido registrado.</td></tr>'}</tbody>
      </table>`)}
    ${detalhe}
    ${cartao('Devoluções', `
      <form class="${visual.stack}" data-action="criar-devolucao">
        ${selecao('orderId', 'Pedido', dados.pedidos.map((pedido) => ({
    valor: pedido.id, texto: pedido.orderNumber,
  })))}
        ${campo('reason', 'Motivo')}
        ${campo('variantId', 'Identificador da variante', 'text', { placeholder: 'UUID da variante' })}
        ${campo('quantity', 'Quantidade', 'text', { placeholder: '1' })}
        ${botao('criar-devolucao', 'Solicitar devolução')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Devoluções — Pedido, Motivo, Situação, Ações")}</caption>
        <thead><tr><th scope="col">Pedido</th><th scope="col">Motivo</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${devolucoesLinhas || '<tr><td colspan="4">Nenhuma devolução solicitada.</td></tr>'}</tbody>
      </table>
      <p class="${visual.muted}">A aprovação devolve estoque com movimento compensatório. Nenhum estorno é emitido.</p>`)}
    ${cartao('Relatório de vendas', `
      <form class="${visual.stack}" data-action="gerar-relatorio">
        ${campo('from', 'De', 'date')}
        ${campo('to', 'Até', 'date')}
        ${selecao('groupBy', 'Agrupar por', [
    { valor: 'day', texto: 'Dia' },
    { valor: 'channel', texto: 'Canal' },
    { valor: 'product', texto: 'Produto' },
  ])}
        ${botao('gerar-relatorio', 'Gerar relatório')}
      </form>`)}
    ${relatorio}
    ${blocoHomologacao()}`;
}

export function renderHomologacao(): string {
  return `
    ${cartao('Situação das capacidades', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Situação das capacidades — Capacidade, Uso na WEBNETSHOP, Situação, Evidência")}</caption>
        <thead><tr><th scope="col">Capacidade</th><th scope="col">Uso na WEBNETSHOP</th><th scope="col">Situação</th><th scope="col">Evidência</th></tr></thead>
        <tbody>
          <tr>
            <td>email.send</td>
            <td>Confirmação do pedido registrado</td>
            <td>${badge('Executável — demo determinística', 'success')}</td>
            <td>Execução registrada com executionId e traceId. Não é envio real de e-mail.</td>
          </tr>
          <tr>
            <td>payment.charge</td>
            <td>Cobrança do pedido</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhuma cobrança é realizada; a rota apenas devolve o bloqueio seguro.</td>
          </tr>
          <tr>
            <td>payment.refund</td>
            <td>Estorno de pedido cancelado ou devolvido</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum estorno é emitido; a rota apenas devolve o bloqueio seguro.</td>
          </tr>
          <tr>
            <td>shipping.quote</td>
            <td>Cotação com transportadora</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhuma cotação externa é consultada; a rota apenas devolve o bloqueio seguro.</td>
          </tr>
        </tbody>
      </table>
      <p class="${visual.muted}">CLASSIXPAY, APLICOM ENTREGAS, CLASSIXMAIL e CONVENS aparecem somente como metadado/capacidade via APLICOM Core. Nenhum segredo de fornecedor, endereço de webhook, token de cartão ou chave de API é exibido, coletado ou armazenado nesta interface.</p>`)}
    ${blocoHomologacao()}`;
}
