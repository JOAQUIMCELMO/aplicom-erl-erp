import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  AgrupamentoEntregas, Contadores, Entrega as EntregaTipo, Entregador,
  OpcaoEntrega, PreferenciaVisual, RelatorioEntregas, Rota, Veiculo, Zona,
} from '../types.js';
import {
  formatarData, formatarMoeda, rotuloAgrupamento, rotuloStatusEntrega,
  rotuloStatusRota,
} from './format.js';

/** Aviso permanente: nada aqui cota, rastreia externamente ou guarda segredo. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: shipping.quote e tracking.query estão A HOMOLOGAR. '
  + 'Nenhuma cotação com transportadora é consultada e nenhum rastreio externo é feito. '
  + 'Somente email.send (demo determinística do Core) é executado na saída da rota e na '
  + 'conclusão da entrega, com executionId e traceId registrados. '
  + 'Nenhuma entrega é marcada como paga. Nenhum segredo de fornecedor, webhook, '
  + 'chave de API ou token de rastreio existe no navegador.';

export const AVISO_FINAL =
  ' Nenhuma cotação externa foi consultada, nenhum rastreio foi efetuado e nenhuma entrega foi marcada como paga.';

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
  { id: 'cobertura-frota', rotulo: 'Cobertura e frota' },
  { id: 'rotas', rotulo: 'Rotas' },
  { id: 'entregas', rotulo: 'Entregas' },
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
  variante: 'primary' | 'quiet' | 'danger' = 'quiet',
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
        <h1 class="${visual.heading}">APLICOM ENTREGAS</h1>
        <span class="${visual.muted}">Acesso pelo APLICOM Core</span>
      </header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${avisoTela(mensagem)}
          ${blocoHomologacao()}
          ${cartao('Entrar', `
            <form class="${visual.stack}" data-action="login">
              ${campo('email', 'E-mail', 'email', { placeholder: 'usuario@empresa-a.com', autocomplete: 'username' })}
              ${campo('password', 'Senha da conta', 'password', { autocomplete: 'current-password' })}
              ${campo('tenantId', 'Identificador da empresa', 'text', { placeholder: 'UUID do tenant', autocomplete: 'off' })}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Entrar</button>
            </form>`)}
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma chave de transportadora, rastreio ou segredo de conector é usada nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM ENTREGAS</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM ENTREGAS</footer>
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
          <h1 class="${visual.heading}">APLICOM ENTREGAS</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM ENTREGAS</footer>
    </div>`;
}

export interface DadosVisaoGeral {
  contadores: Contadores;
  relatorio?: RelatorioEntregas;
}

export function renderVisaoGeral(dados: DadosVisaoGeral): string {
  const linhas = [
    ['Zonas de entrega', dados.contadores.zonas],
    ['Opções locais', dados.contadores.opcoes],
    ['Veículos cadastrados', dados.contadores.veiculos],
    ['Entregadores cadastrados', dados.contadores.entregadores],
    ['Rotas planejadas', dados.contadores.rotas],
    ['Entregas registradas', dados.contadores.entregas],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  const relatorio = dados.relatorio
    ? cartao(`Relatório — ${escapar(rotuloAgrupamento(dados.relatorio.groupBy))}`, `
      <p class="${visual.muted}">${escapar(dados.relatorio.deliveryCount)} entregas no período, agrupadas a partir dos registros do tenant.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Relatório — Grupo, Entregas")}</caption>
        <thead><tr><th scope="col">Grupo</th><th scope="col">Entregas</th></tr></thead>
        <tbody>${dados.relatorio.groups.map((grupo) => `
          <tr><td>${escapar(grupo.key)}</td><td>${escapar(grupo.count)}</td></tr>
        `).join('') || '<tr><td colspan="2">Nenhum dado no período.</td></tr>'}</tbody>
      </table>`)
    : '';

  return `
    ${cartao('Indicadores da APLICOM ENTREGAS', `
      <p class="${visual.muted}">Contadores calculados somente com dados devolvidos pela API da APLICOM ENTREGAS. Nenhuma regra de logística é aplicada nesta tela.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores da APLICOM ENTREGAS — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${cartao('Relatório de entregas', `
      <form class="${visual.stack}" data-action="gerar-relatorio">
        ${campo('from', 'De', 'date')}
        ${campo('to', 'Até', 'date')}
        ${selecao('groupBy', 'Agrupar por', [
    { valor: 'status', texto: 'Situação' },
    { valor: 'zone', texto: 'Zona' },
    { valor: 'day', texto: 'Dia' },
  ])}
        ${botao('gerar-relatorio', 'Gerar relatório')}
      </form>`)}
    ${relatorio}
    ${blocoHomologacao()}`;
}

export interface DadosCobertura {
  zonas: Zona[];
  opcoes: OpcaoEntrega[];
  veiculos: Veiculo[];
  entregadores: Entregador[];
}

export function renderCobertura(dados: DadosCobertura): string {
  const zonasLinhas = dados.zonas.map((zona) => `
    <tr>
      <td>${escapar(zona.code)}</td>
      <td>${escapar(zona.name)}</td>
      <td>${escapar(zona.cepPrefix)}</td>
      <td>${badge(zona.active ? 'Ativa' : 'Inativa', zona.active ? 'success' : 'warning')}</td>
    </tr>`).join('');

  const opcoesLinhas = dados.opcoes.map((opcao) => `
    <tr>
      <td>${escapar(opcao.code)}</td>
      <td>${escapar(opcao.description)}</td>
      <td>${escapar(formatarMoeda(opcao.amountCents))}</td>
      <td>${badge(opcao.active ? 'Ativa' : 'Inativa', opcao.active ? 'success' : 'warning')}</td>
    </tr>`).join('');

  const veiculosLinhas = dados.veiculos.map((veiculo) => `
    <tr>
      <td>${escapar(veiculo.code)}</td>
      <td>${escapar(veiculo.plate)}</td>
      <td>${escapar(veiculo.originalPlate)}</td>
      <td>${escapar(veiculo.plateRule ?? '—')}</td>
      <td>${escapar(veiculo.capacityKg)} kg</td>
    </tr>`).join('');

  const entregadoresLinhas = dados.entregadores.map((entregador) => `
    <tr>
      <td>${escapar(entregador.code)}</td>
      <td>${escapar(entregador.name)}</td>
      <td>${badge(entregador.active ? 'Ativo' : 'Inativo', entregador.active ? 'success' : 'warning')}</td>
    </tr>`).join('');

  return `
    ${cartao('Zonas e opções locais', `
      <form class="${visual.stack}" data-action="criar-zona">
        ${campo('code', 'Código da zona')}
        ${campo('name', 'Nome da zona')}
        ${campo('cepPrefix', 'Prefixo do CEP', 'text', { placeholder: '013' })}
        ${botao('criar-zona', 'Cadastrar zona', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="criar-opcao">
        ${campo('code', 'Código da opção')}
        ${campo('description', 'Descrição da opção')}
        ${campo('amountCents', 'Valor (R$)', 'text', { placeholder: '15,00' })}
        ${botao('criar-opcao', 'Cadastrar opção local', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Zonas e opções locais — Código, Nome, CEP, Situação")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Nome</th><th scope="col">CEP</th><th scope="col">Situação</th></tr></thead>
        <tbody>${zonasLinhas || '<tr><td colspan="4">Nenhuma zona cadastrada.</td></tr>'}</tbody>
      </table>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Zonas e opções locais — Código, Descrição, Valor, Situação")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Descrição</th><th scope="col">Valor</th><th scope="col">Situação</th></tr></thead>
        <tbody>${opcoesLinhas || '<tr><td colspan="4">Nenhuma opção cadastrada.</td></tr>'}</tbody>
      </table>
      <p class="${visual.muted}">O CEP é conferido localmente. Nenhuma transportadora externa é consultada.</p>`)}
    ${cartao('Frota', `
      <form class="${visual.stack}" data-action="criar-veiculo">
        ${campo('code', 'Código do veículo')}
        ${campo('plate', 'Placa', 'text', { placeholder: 'ABC1234 ou ABC1C34' })}
        ${campo('model', 'Modelo (opcional)', 'text', { obrigatorio: false })}
        ${campo('capacityKg', 'Capacidade (kg)', 'text', { placeholder: '500' })}
        ${botao('criar-veiculo', 'Cadastrar veículo', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="criar-entregador">
        ${campo('code', 'Código do entregador')}
        ${campo('name', 'Nome do entregador')}
        ${botao('criar-entregador', 'Cadastrar entregador', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Frota — Código, Placa, Placa original, Regra, Capacidade")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Placa</th><th scope="col">Placa original</th><th scope="col">Regra</th><th scope="col">Capacidade</th></tr></thead>
        <tbody>${veiculosLinhas || '<tr><td colspan="5">Nenhum veículo cadastrado.</td></tr>'}</tbody>
      </table>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Frota — Código, Nome, Situação")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Nome</th><th scope="col">Situação</th></tr></thead>
        <tbody>${entregadoresLinhas || '<tr><td colspan="3">Nenhum entregador cadastrado.</td></tr>'}</tbody>
      </table>
      <p class="${visual.muted}">A conversão da placa legada para o padrão Mercosul é uma regra local: nenhum serviço externo é chamado.</p>`)}
    ${blocoHomologacao()}`;
}

export interface DadosRotas {
  rotas: Rota[];
  rota?: Rota;
  veiculos: Veiculo[];
  entregadores: Entregador[];
}

export function renderRotas(dados: DadosRotas): string {
  const rotasLinhas = dados.rotas.map((rota) => `
    <tr>
      <td>${escapar(rota.code)}</td>
      <td>${badge(rotuloStatusRota(rota.status), rota.status === 'cancelled' ? 'warning' : 'neutral')}</td>
      <td>${escapar(formatarData(rota.startsAt))} — ${escapar(formatarData(rota.endsAt))}</td>
      <td>${escapar(rota.deliveries.length)}</td>
      <td>${acaoBotao('selecionar-rota', 'Abrir', rota.id)}</td>
    </tr>`).join('');

  const detalhe = dados.rota
    ? cartao(`Rota ${dados.rota.code}`, `
      <p class="${visual.muted}">Situação: ${escapar(rotuloStatusRota(dados.rota.status))} · veículo ${escapar(dados.rota.vehicleId)} · entregador ${escapar(dados.rota.driverId)}</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Rota — Posição, Entrega, Situação")}</caption>
        <thead><tr><th scope="col">Posição</th><th scope="col">Entrega</th><th scope="col">Situação</th></tr></thead>
        <tbody>${dados.rota.deliveries.map((parada) => `
          <tr>
            <td>${escapar(parada.position ?? '—')}</td>
            <td>${escapar(parada.deliveryNumber)}</td>
            <td>${badge(rotuloStatusEntrega(parada.status))}</td>
          </tr>`).join('') || '<tr><td colspan="3">Nenhuma parada atribuída.</td></tr>'}</tbody>
      </table>
      <form class="${visual.inline}" data-action="iniciar-rota" data-id="${escapar(dados.rota.id)}">
        <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Registrar saída</button>
      </form>
      <form class="${visual.stack}" data-action="cancelar-rota" data-id="${escapar(dados.rota.id)}">
        ${campo('actor', 'Responsável pelo cancelamento')}
        ${botao('cancelar-rota', 'Cancelar rota e liberar entregas', 'quiet')}
      </form>`)
    : '';

  return `
    ${cartao('Planejar rota', `
      <form class="${visual.stack}" data-action="criar-rota">
        ${campo('code', 'Código da rota')}
        ${selecao('vehicleId', 'Veículo', dados.veiculos.map((veiculo) => ({
    valor: veiculo.id, texto: `${veiculo.code} — ${veiculo.plate}`,
  })))}
        ${selecao('driverId', 'Entregador', dados.entregadores.map((entregador) => ({
    valor: entregador.id, texto: `${entregador.code} — ${entregador.name}`,
  })))}
        ${campo('startsAt', 'Início', 'text', { placeholder: 'ISO 8601' })}
        ${campo('endsAt', 'Fim', 'text', { placeholder: 'ISO 8601' })}
        ${botao('criar-rota', 'Criar rota', 'primary')}
      </form>
      <p class="${visual.muted}">A reserva de veículo e entregador é conferida no backend com bloqueio de linha. Janelas sobrepostas são recusadas.</p>`)}
    ${cartao('Rotas do tenant', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Rotas do tenant — Rota, Situação, Janela, Paradas, Ações")}</caption>
        <thead><tr><th scope="col">Rota</th><th scope="col">Situação</th><th scope="col">Janela</th><th scope="col">Paradas</th><th scope="col">Ações</th></tr></thead>
        <tbody>${rotasLinhas || '<tr><td colspan="5">Nenhuma rota planejada.</td></tr>'}</tbody>
      </table>`)}
    ${detalhe}
    ${blocoHomologacao()}`;
}

export interface DadosEntregas {
  entregas: EntregaTipo[];
  entrega?: EntregaTipo;
  zonas: Zona[];
  opcoes: OpcaoEntrega[];
  rotas: Rota[];
  chaveSugerida?: string;
}

function avisosDaEntrega(entrega: EntregaTipo): string {
  const avisos = Array.isArray(entrega.notifications) ? entrega.notifications : [];
  if (!avisos.length) return '<p class="">Nenhum aviso registrado.</p>';
  return `<ul class="${visual.list}">${avisos.map((aviso) => `
    <li>email.send · execução ${escapar(aviso.executionId)} · rastro ${escapar(aviso.traceId)} · versão ${escapar(aviso.connectorVersion ?? '—')} · chave ${escapar(aviso.idempotencyKey)}</li>
  `).join('')}</ul>`;
}

export function renderEntregas(dados: DadosEntregas): string {
  const entregasLinhas = dados.entregas.map((entrega) => `
    <tr>
      <td>${escapar(entrega.deliveryNumber)}</td>
      <td>${badge(rotuloStatusEntrega(entrega.status), entrega.status === 'delivered' ? 'success' : 'neutral')}</td>
      <td>${escapar(entrega.reference ?? '—')}</td>
      <td>${escapar(entrega.cep)}</td>
      <td>${acaoBotao('selecionar-entrega', 'Abrir', entrega.id)}</td>
    </tr>`).join('');

  const detalhe = dados.entrega
    ? cartao(`Entrega ${dados.entrega.deliveryNumber}`, `
      <p class="${visual.muted}">Chave: ${escapar(dados.entrega.idempotencyKey)} · referência opaca: ${escapar(dados.entrega.reference ?? '—')} · zona ${escapar(dados.entrega.zoneId)} · opção ${escapar(dados.entrega.deliveryOptionId)}</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Entrega — Evento, Observação, Responsável, Quando")}</caption>
        <thead><tr><th scope="col">Evento</th><th scope="col">Observação</th><th scope="col">Responsável</th><th scope="col">Quando</th></tr></thead>
        <tbody>${dados.entrega.checkpoints.map((ponto) => `
          <tr>
            <td>${escapar(rotuloStatusEntrega(ponto.status))}</td>
            <td>${escapar(ponto.note ?? '—')}</td>
            <td>${escapar(ponto.actor ?? '—')}</td>
            <td>${escapar(formatarData(ponto.createdAt))}</td>
          </tr>`).join('')}</tbody>
      </table>
      <p class="${visual.muted}">${dados.entrega.proof
    ? `Comprovante local: ${escapar(dados.entrega.proof.reference)} — recebedor ${escapar(dados.entrega.proof.recipientName)}. Nenhum arquivo ou binário foi enviado.`
    : 'Nenhum comprovante registrado.'}</p>
      ${avisosDaEntrega(dados.entrega)}
      <form class="${visual.stack}" data-action="atribuir-entrega" data-id="${escapar(dados.entrega.id)}">
        ${selecao('routeId', 'Rota', dados.rotas.map((rota) => ({
    valor: rota.id, texto: `${rota.code} — ${rotuloStatusRota(rota.status)}`,
  })))}
        ${campo('position', 'Posição na rota', 'text', { placeholder: '1' })}
        ${botao('atribuir-entrega', 'Atribuir entrega', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="concluir-entrega" data-id="${escapar(dados.entrega.id)}">
        ${campo('recipientName', 'Recebedor')}
        ${campo('reference', 'Referência do comprovante')}
        ${campo('note', 'Observação (opcional)', 'text', { obrigatorio: false })}
        ${campo('actor', 'Responsável')}
        ${botao('concluir-entrega', 'Registrar conclusão com aviso', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="cancelar-entrega" data-id="${escapar(dados.entrega.id)}">
        ${campo('actor', 'Responsável pelo cancelamento')}
        ${botao('cancelar-entrega', 'Cancelar e liberar atribuição', 'quiet')}
      </form>
      <form class="${visual.stack}" data-action="falhar-entrega" data-id="${escapar(dados.entrega.id)}">
        ${campo('actor', 'Responsável pela ocorrência')}
        ${campo('reason', 'Motivo da falha')}
        ${botao('falhar-entrega', 'Registrar falha')}
      </form>
      <form class="${visual.inline}" data-action="tentar-cotacao">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar cotação externa (bloqueado)</button>
      </form>
      <form class="${visual.inline}" data-action="tentar-rastreio">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar rastreio externo (bloqueado)</button>
      </form>`)
    : '';

  return `
    ${cartao('Registrar entrega', `
      <form class="${visual.stack}" data-action="criar-entrega">
        ${campo('idempotencyKey', 'Chave de idempotência', 'text', {
    placeholder: 'chave-unica-da-entrega',
    valor: dados.chaveSugerida,
  })}
        ${campo('reference', 'Referência opaca (opcional)', 'text', { obrigatorio: false })}
        ${selecao('zoneId', 'Zona', dados.zonas.map((zona) => ({
    valor: zona.id, texto: `${zona.code} — CEP ${zona.cepPrefix}`,
  })))}
        ${selecao('deliveryOptionId', 'Opção de entrega', dados.opcoes.map((opcao) => ({
    valor: opcao.id, texto: `${opcao.code} — ${formatarMoeda(opcao.amountCents)}`,
  })))}
        ${campo('recipientName', 'Destinatário')}
        ${campo('address', 'Endereço')}
        ${campo('cep', 'CEP', 'text', { placeholder: '01310-100' })}
        ${campo('scheduledFrom', 'Janela inicial', 'text', { placeholder: 'ISO 8601' })}
        ${campo('scheduledTo', 'Janela final', 'text', { placeholder: 'ISO 8601' })}
        ${botao('criar-entrega', 'Registrar entrega', 'primary')}
      </form>
      <p class="${visual.muted}">A referência é opaca: nenhum pedido de outro aplicativo é interpretado ou marcado como pago.</p>`)}
    ${cartao('Entregas do tenant', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Entregas do tenant — Entrega, Situação, Referência, CEP, Ações")}</caption>
        <thead><tr><th scope="col">Entrega</th><th scope="col">Situação</th><th scope="col">Referência</th><th scope="col">CEP</th><th scope="col">Ações</th></tr></thead>
        <tbody>${entregasLinhas || '<tr><td colspan="5">Nenhuma entrega registrada.</td></tr>'}</tbody>
      </table>`)}
    ${detalhe}
    ${blocoHomologacao()}`;
}

export function renderHomologacao(): string {
  return `
    ${cartao('Situação das capacidades', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Situação das capacidades — Capacidade, Uso na APLICOM ENTREGAS, Situação, Evidência")}</caption>
        <thead><tr><th scope="col">Capacidade</th><th scope="col">Uso na APLICOM ENTREGAS</th><th scope="col">Situação</th><th scope="col">Evidência</th></tr></thead>
        <tbody>
          <tr>
            <td>email.send</td>
            <td>Aviso de saída da rota e de conclusão da entrega</td>
            <td>${badge('Executável — demo determinística', 'success')}</td>
            <td>Execução registrada com executionId e traceId. Não é envio real de e-mail.</td>
          </tr>
          <tr>
            <td>shipping.quote</td>
            <td>Cotação com transportadora</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhuma cotação externa é consultada; a rota apenas devolve o bloqueio seguro.</td>
          </tr>
          <tr>
            <td>tracking.query</td>
            <td>Consulta de rastreio externo</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum rastreio é efetuado; a rota apenas devolve o bloqueio seguro.</td>
          </tr>
        </tbody>
      </table>
      <p class="${visual.muted}">WEBNETSHOP e CLASSIXMAIL aparecem somente como metadado/capacidade via APLICOM Core. Nenhuma chave de transportadora, endereço de webhook, token de rastreio ou chave de API é exibido, coletado ou armazenado nesta interface.</p>`)}
    ${blocoHomologacao()}`;
}
