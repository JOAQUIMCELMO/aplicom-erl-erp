/**
 * Kit de composição do APLICOM Vision: funções puras que devolvem markup com
 * as classes publicadas. Nenhum DOM, estado, tenant, API ou regra de negócio.
 * O aplicativo fornece rótulos, campos e conteúdo; o Vision fornece a forma.
 */
import { AMBIENTES } from '../design/cores/ambientes.js';
import { visual } from '../design/visual.js';
import { densities, layout, shellRegions } from '../layout/grid.js';

export interface AvisoTela {
  tipo: 'erro' | 'aviso';
  texto: string;
}

export interface Opcao {
  valor: string;
  rotulo: string;
}

export interface Secao {
  id: string;
  rotulo: string;
}

export type ModoVisual = 'claro' | 'escuro';

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: ModoVisual;
  origem?: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
}

export interface OpcoesCampo {
  obrigatorio?: boolean;
  placeholder?: string;
  autocomplete?: string;
  inputmode?: string;
  maxlength?: number;
  valor?: string;
}

/** Toda saída dinâmica passa por aqui: o navegador nunca interpreta dado como HTML. */
export function escapar(valor: unknown): string {
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function avisoErro(mensagem: string): string {
  return `<div class="${visual.alert} ${visual.alertError}" role="alert">${escapar(mensagem)}</div>`;
}

export function avisoInfo(mensagem: string): string {
  return `<div class="${visual.alert} ${visual.alertInfo}" role="status">${escapar(mensagem)}</div>`;
}

export function avisoTela(mensagem?: AvisoTela): string {
  if (!mensagem) return '';
  return mensagem.tipo === 'erro'
    ? avisoErro(mensagem.texto)
    : avisoInfo(mensagem.texto);
}

export function cartao(titulo: string, corpo: string): string {
  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(titulo)}</h2></div>
      <div class="${visual.cardBody}">${corpo}</div>
    </section>`;
}

export function campo(
  nome: string,
  rotulo: string,
  tipo = 'text',
  opcoes: OpcoesCampo = {},
): string {
  const obrigatorio = opcoes.obrigatorio === false ? '' : ' required';
  const placeholder = opcoes.placeholder
    ? ` placeholder="${escapar(opcoes.placeholder)}"`
    : '';
  const autocomplete = opcoes.autocomplete
    ? ` autocomplete="${escapar(opcoes.autocomplete)}"`
    : '';
  const inputmode = opcoes.inputmode
    ? ` inputmode="${escapar(opcoes.inputmode)}"`
    : '';
  const maxlength = opcoes.maxlength
    ? ` maxlength="${opcoes.maxlength}"`
    : '';
  const valor = opcoes.valor !== undefined
    ? ` value="${escapar(opcoes.valor)}"`
    : '';
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <input class="${visual.input}" type="${escapar(tipo)}" name="${escapar(nome)}"${obrigatorio}${placeholder}${autocomplete}${inputmode}${maxlength}${valor} />
    </label>`;
}

export function areaTexto(
  nome: string,
  rotulo: string,
  opcoes: { placeholder?: string; valor?: string; obrigatorio?: boolean } = {},
): string {
  const placeholder = opcoes.placeholder
    ? ` placeholder="${escapar(opcoes.placeholder)}"`
    : '';
  const obrigatorio = opcoes.obrigatorio === false ? '' : ' required';
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <textarea class="${visual.textarea}" name="${escapar(nome)}"${placeholder}${obrigatorio}>${escapar(opcoes.valor ?? '')}</textarea>
    </label>`;
}

export function selecao(
  nome: string,
  rotulo: string,
  opcoes: readonly Opcao[],
  valorAtual = '',
): string {
  const itens = opcoes.map((opcao) => {
    const selecionado = opcao.valor === valorAtual ? ' selected' : '';
    return `<option value="${escapar(opcao.valor)}"${selecionado}>${escapar(opcao.rotulo)}</option>`;
  }).join('');
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <select class="${visual.select}" name="${escapar(nome)}">${itens}</select>
    </label>`;
}

type VarianteBotao = 'primary' | 'quiet' | 'danger' | 'normal';

function classeBotao(variante: VarianteBotao): string {
  return variante === 'normal'
    ? visual.button
    : `${visual.button} ${variante === 'primary' ? visual.buttonPrimary
      : variante === 'quiet' ? visual.buttonQuiet : visual.buttonDanger}`;
}

export function botao(
  acao: string,
  rotulo: string,
  variante: VarianteBotao = 'normal',
  id?: string,
): string {
  const dados = id ? ` data-id="${escapar(id)}"` : '';
  return `<button type="submit" class="${classeBotao(variante)}" data-action="${escapar(acao)}"${dados}>${escapar(rotulo)}</button>`;
}

export function acaoBotao(
  acao: string,
  rotulo: string,
  id: string,
  variante: VarianteBotao = 'quiet',
  extras: Record<string, string> = {},
): string {
  const atributos = Object.entries(extras)
    .map(([chave, valor]) => ` data-${escapar(chave)}="${escapar(valor)}"`)
    .join('');
  return `<button type="button" class="${classeBotao(variante)}" data-action="${escapar(acao)}" data-id="${escapar(id)}"${atributos}>${escapar(rotulo)}</button>`;
}

export function badge(
  texto: string,
  variante: 'neutral' | 'success' | 'warning' | 'danger' = 'neutral',
): string {
  const classe = variante === 'neutral'
    ? visual.badge
    : `${visual.badge} ${variante === 'success' ? visual.badgeSuccess
      : variante === 'warning' ? visual.badgeWarning : visual.badgeDanger}`;
  return `<span class="${classe}">${escapar(texto)}</span>`;
}

/** Mensagem de estado vazio. Sem dado, sem ícone, sem ação implícita. */
export function vazio(mensagem: string): string {
  return `<p class="${visual.empty}">${escapar(mensagem)}</p>`;
}

/** Indicador de carregamento anunciado por leitor de tela. */
export function carregando(rotulo = 'Carregando…'): string {
  return `<p class="${visual.loading}" role="status"><span class="${visual.spinner}" aria-hidden="true"></span>${escapar(rotulo)}</p>`;
}

/** Blocos decorativos de carregamento; o app informa o estado em texto. */
export function esqueleto(linhas = 3): string {
  const total = Math.max(1, Math.trunc(linhas));
  const blocos = Array.from({ length: total }, () => `<div class="${visual.skeleton}"></div>`).join('');
  return `<div aria-hidden="true">${blocos}</div>`;
}

/** Erro associado a um campo; o app liga o id via `aria-describedby`. */
export function erroCampo(mensagem: string, id?: string): string {
  const atributo = id ? ` id="${escapar(id)}"` : '';
  return `<span class="${visual.fieldError}"${atributo}>${escapar(mensagem)}</span>`;
}

export interface MenuItem {
  acao: string;
  rotulo: string;
  id?: string;
}

export interface MenuSeparador {
  separador: true;
}

export type EntradaMenu = MenuItem | MenuSeparador;

export interface MenuOpcoes {
  /** Id único do menu no documento. */
  id: string;
  /** Rótulo acessível do menu. */
  rotulo: string;
  /** Ação do botão que abre o menu. */
  acao: string;
  /** Rótulo visível do botão que abre o menu. */
  rotuloBotao: string;
  itens: readonly EntradaMenu[];
  aberto?: boolean;
  variante?: VarianteBotao;
  idBotao?: string;
}

/**
 * Markup de menu. O Vision entrega apenas a forma: o aplicativo controla
 * `aberto`/`hidden`, `aria-expanded` e o teclado. Contrato esperado:
 * ArrowDown/ArrowUp/Home/End movem o foco entre `[role="menuitem"]`,
 * Enter/Espaço ativam, Escape fecha e devolve o foco ao botão, Tab fecha.
 */
export function menu(opcoes: MenuOpcoes): string {
  const aberto = opcoes.aberto === true;
  const idBotao = opcoes.idBotao ?? `${opcoes.id}-botao`;
  const dadosBotao = opcoes.idBotao ? ` data-id="${escapar(opcoes.idBotao)}"` : '';
  const itens = opcoes.itens.map((entrada) => {
    if ('separador' in entrada) {
      return `<hr class="${visual.menuSeparator}" />`;
    }
    const dados = entrada.id ? ` data-id="${escapar(entrada.id)}"` : '';
    return `<button type="button" role="menuitem" tabindex="-1" class="${visual.menuItem}" data-action="${escapar(entrada.acao)}"${dados}>${escapar(entrada.rotulo)}</button>`;
  }).join('');

  return `
    <div class="${visual.menuAnchor}">
      <button type="button" id="${escapar(idBotao)}" class="${classeBotao(opcoes.variante ?? 'quiet')}" data-action="${escapar(opcoes.acao)}" aria-haspopup="menu" aria-expanded="${aberto ? 'true' : 'false'}" aria-controls="${escapar(opcoes.id)}"${dadosBotao}>${escapar(opcoes.rotuloBotao)}</button>
      <div class="${visual.menu}" role="menu" id="${escapar(opcoes.id)}" aria-label="${escapar(opcoes.rotulo)}"${aberto ? '' : ' hidden'}>${itens}</div>
    </div>`;
}

export interface ColunaLista {
  rotulo: string;
  numerica?: boolean;
}

export interface LinhaLista {
  id?: string;
  celulas: readonly (string | number)[];
  selecionada?: boolean;
}

export interface OpcoesLista {
  titulo: string;
  descricao?: string;
  colunas: readonly ColunaLista[];
  linhas: readonly LinhaLista[];
  vazio?: string;
  /** Padrão do B2B: tabela densa com cabeçalho fixo. Desligue só em telas curtas. */
  densa?: boolean;
}

/** Receita de lista: cartão + tabela densa, zebra e alinhamento numérico. */
export function renderLista(opcoes: OpcoesLista): string {
  const densa = opcoes.densa !== false;
  const classes = [
    visual.table,
    densa ? visual.tableDensa : '',
    visual.tableInterativa,
  ].filter(Boolean).join(' ');
  const cabecalho = opcoes.colunas.map((coluna) => {
    const classe = coluna.numerica ? ` class="${visual.numero}"` : '';
    return `<th scope="col"${classe}>${escapar(coluna.rotulo)}</th>`;
  }).join('');
  const corpo = opcoes.linhas.map((linha) => {
    const atual = linha.selecionada ? ' aria-current="true"' : '';
    const celulas = linha.celulas.map((celula, indice) => {
      const classe = opcoes.colunas[indice]?.numerica ? ` class="${visual.numero}"` : '';
      return `<td${classe}>${escapar(celula)}</td>`;
    }).join('');
    return `<tr${atual}>${celulas}</tr>`;
  }).join('');
  const tabela = opcoes.linhas.length === 0
    ? vazio(opcoes.vazio ?? 'Nenhum registro.')
    : `<div class="${visual.tabelaScroll}"><table class="${classes}"><thead><tr>${cabecalho}</tr></thead><tbody>${corpo}</tbody></table></div>`;

  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(opcoes.titulo)}</h2></div>
      <div class="${visual.cardBody}">
        ${opcoes.descricao ? `<p class="${visual.muted}">${escapar(opcoes.descricao)}</p>` : ''}
        ${tabela}
      </div>
    </section>`;
}

export interface BlocoDetalhe {
  rotulo: string;
  valor: string;
}

export interface OpcoesDetalhe {
  titulo: string;
  descricao?: string;
  blocos: readonly BlocoDetalhe[];
  /** Ações já renderizadas pelo kit (botões/links), injetadas no rodapé. */
  acoes?: string;
}

/** Receita de detalhe: rótulo/valor em duas colunas, empilhado no mobile. */
export function renderDetalhe(opcoes: OpcoesDetalhe): string {
  const itens = opcoes.blocos.map((bloco) => `
      <div class="${visual.detalheItem}">
        <dt class="${visual.detalheRotulo}">${escapar(bloco.rotulo)}</dt>
        <dd class="${visual.detalheValor}">${escapar(bloco.valor)}</dd>
      </div>`).join('');

  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(opcoes.titulo)}</h2></div>
      <div class="${visual.cardBody}">
        ${opcoes.descricao ? `<p class="${visual.muted}">${escapar(opcoes.descricao)}</p>` : ''}
        <dl class="${visual.detalhe}">${itens}</dl>
        ${opcoes.acoes ? `<div class="${visual.inline}">${opcoes.acoes}</div>` : ''}
      </div>
    </section>`;
}

export interface OpcoesFormulario {
  titulo: string;
  descricao?: string;
  /** Campos já renderizados por `campo`, `areaTexto`, `selecao` ou markup do app. */
  campos: string;
  acao: string;
  rotuloAcao: string;
  erro?: string;
  nota?: string;
}

/** Receita de formulário: cartão, campos do kit e ação primária única. */
export function renderFormulario(opcoes: OpcoesFormulario): string {
  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(opcoes.titulo)}</h2></div>
      <div class="${visual.cardBody}">
        ${opcoes.descricao ? `<p class="${visual.muted}">${escapar(opcoes.descricao)}</p>` : ''}
        <form class="${visual.stack}" data-form="${escapar(opcoes.acao)}">
          ${opcoes.erro ? avisoErro(opcoes.erro) : ''}
          ${opcoes.campos}
          <div class="${visual.inline}">${botao(opcoes.acao, opcoes.rotuloAcao, 'primary')}</div>
        </form>
        ${opcoes.nota ? `<p class="${visual.muted}">${escapar(opcoes.nota)}</p>` : ''}
      </div>
    </section>`;
}

export interface IndicadorPainel {
  rotulo: string;
  valor: string;
  detalhe?: string;
  tom?: 'neutral' | 'success' | 'warning' | 'danger';
}

export interface OpcoesPainel {
  titulo: string;
  descricao?: string;
  indicadores: readonly IndicadorPainel[];
}

/** Receita de painel: métricas em grade responsiva, com selo opcional. */
export function renderPainel(opcoes: OpcoesPainel): string {
  const indicadores = opcoes.indicadores.map((indicador) => `
      <li class="${visual.metrica}">
        <span class="${visual.metricaRotulo}">${escapar(indicador.rotulo)}</span>
        <strong class="${visual.metricaValor}">${escapar(indicador.valor)}</strong>
        ${indicador.detalhe ? badge(indicador.detalhe, indicador.tom ?? 'neutral') : ''}
      </li>`).join('');

  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(opcoes.titulo)}</h2></div>
      <div class="${visual.cardBody}">
        ${opcoes.descricao ? `<p class="${visual.muted}">${escapar(opcoes.descricao)}</p>` : ''}
        <ul class="${visual.metricas}">${indicadores}</ul>
      </div>
    </section>`;
}

const ROTULO_ORIGEM: Record<NonNullable<PreferenciaVisual['origem']>, string> = {
  aplicativo: 'Aplicativo',
  empresa: 'Empresa',
  usuario: 'Usuário',
  padrao: 'Padrão oficial',
};

/** Seletor de ambiente/modo. O catálogo é público; a preferência é do app. */
export function seletorVisual(preferencia?: PreferenciaVisual): string {
  const ambiente = preferencia?.ambiente ?? '';
  const modo = preferencia?.modo ?? 'claro';
  const opcoes = [
    `<option value=""${ambiente === '' ? ' selected' : ''}>Padrão oficial (APLICOM_V1)</option>`,
    ...AMBIENTES.map((item) => `<option value="${escapar(item.id)}"${item.id === ambiente ? ' selected' : ''}>${escapar(`${item.id} — ${item.nome}`)}</option>`),
  ].join('');
  const origem = ROTULO_ORIGEM[preferencia?.origem ?? 'padrao'];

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

export interface LoginOpcoes {
  /** Nome exibido no cabeçalho e no rodapé (ex.: APLICOM CLASSIXMAIL). */
  titulo: string;
  /** Campos já montados com `campo()`, na ordem desejada. */
  campos: string;
  mensagem?: AvisoTela;
  antesDoCartao?: string;
  /** Texto de rodapé do cartão; escapado pelo kit. */
  nota?: string;
  acao?: string;
  tituloCartao?: string;
  rotuloBotao?: string;
  subtitulo?: string;
  rodape?: string;
}

/** Tela de acesso. Não conhece credencial, tenant nem provedor. */
export function renderLogin(opcoes: LoginOpcoes): string {
  const rodape = opcoes.rodape ?? `E R L TECNOLOGIAS — ${opcoes.titulo}`;
  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <header class="${shellRegions.header}">
        <h1 class="${visual.heading}">${escapar(opcoes.titulo)}</h1>
        <span class="${visual.muted}">${escapar(opcoes.subtitulo ?? 'Acesso pelo APLICOM Core')}</span>
      </header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${avisoTela(opcoes.mensagem)}
          ${opcoes.antesDoCartao ?? ''}
          ${cartao(opcoes.tituloCartao ?? 'Entrar', `
            <form class="${visual.stack}" data-action="${escapar(opcoes.acao ?? 'login')}">
              ${opcoes.campos}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">${escapar(opcoes.rotuloBotao ?? 'Entrar')}</button>
            </form>`)}
          ${opcoes.nota ? `<p class="${visual.muted}">${escapar(opcoes.nota)}</p>` : ''}
        </div>
      </main>
      <footer class="${shellRegions.footer}">${escapar(rodape)}</footer>
    </div>`;
}

export interface MfaOpcoes {
  /** Nome do aplicativo, usado no rodapé. */
  titulo: string;
  campos?: string;
  mensagem?: AvisoTela;
  antesDoCartao?: string;
  tituloCartao?: string;
  tituloHeader?: string;
  rotuloBotao?: string;
  rodape?: string;
}

/** Tela de segundo fator. O kit só fornece a forma; o código é do app. */
export function renderMfa(opcoes: MfaOpcoes): string {
  const rodape = opcoes.rodape ?? `E R L TECNOLOGIAS — ${opcoes.titulo}`;
  const campos = opcoes.campos ?? campo('code', 'Código de 6 dígitos', 'text', {
    placeholder: '000000',
    autocomplete: 'one-time-code',
    inputmode: 'numeric',
    maxlength: 6,
  });
  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <header class="${shellRegions.header}"><h1 class="${visual.heading}">${escapar(opcoes.tituloHeader ?? 'Verificação em duas etapas')}</h1></header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${avisoTela(opcoes.mensagem)}
          ${opcoes.antesDoCartao ?? ''}
          ${cartao(opcoes.tituloCartao ?? 'Código de verificação', `
            <form class="${visual.stack}" data-action="mfa">
              ${campos}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">${escapar(opcoes.rotuloBotao ?? 'Confirmar')}</button>
            </form>`)}
        </div>
      </main>
      <footer class="${shellRegions.footer}">${escapar(rodape)}</footer>
    </div>`;
}

export interface ShellOpcoes {
  titulo: string;
  secoes: readonly Secao[];
  secaoAtual: string;
  conteudo: string;
  mensagem?: AvisoTela;
  preferencia?: PreferenciaVisual;
  /** Conteúdo fixo antes do aviso e do conteúdo da seção. */
  antesDoConteudo?: string;
  mostrarSair?: boolean;
  rodape?: string;
}

/** Casca do aplicativo: pulo, cabeçalho, navegação, conteúdo e rodapé. */
export function renderShell(opcoes: ShellOpcoes): string {
  const navegacao = opcoes.secoes.map((secao) => {
    const atual = secao.id === opcoes.secaoAtual ? ' aria-current="page"' : '';
    return `
    <button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="nav" data-secao="${escapar(secao.id)}"${atual}>${escapar(secao.rotulo)}</button>`;
  }).join('');
  const sair = opcoes.mostrarSair === false
    ? ''
    : `<button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="logout">Sair</button>`;
  const rodape = opcoes.rodape ?? `E R L TECNOLOGIAS — ${opcoes.titulo}`;

  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <a class="${visual.skipLink}" href="#conteudo">Pular para o conteúdo</a>
      <header class="${shellRegions.header}">
        <div class="${visual.inline}">
          <h1 class="${visual.heading}">${escapar(opcoes.titulo)}</h1>
          ${seletorVisual(opcoes.preferencia)}
          ${sair}
        </div>
      </header>
      <nav class="${shellRegions.nav}" aria-label="Seções">${navegacao}</nav>
      <main class="${shellRegions.main}" id="conteudo">
        <div class="${layout.container} ${layout.sections}">
          ${opcoes.antesDoConteudo ?? ''}
          ${avisoTela(opcoes.mensagem)}
          ${opcoes.conteudo}
        </div>
      </main>
      <footer class="${shellRegions.footer}">${escapar(rodape)}</footer>
    </div>`;
}
