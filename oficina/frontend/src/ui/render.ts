import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Agendamento, Box, Contadores, EventoOrdem, Inspecao, ItemOrdem,
  OrdemServico, Peca, Placa, PreferenciaVisual, ResultadoAviso, Veiculo,
} from '../types.js';
import {
  eventosDaOrdem, formatarData, formatarMoeda, referenciaFoto,
  rotuloEvento, rotuloStatusOrdem,
} from './format.js';
import { formatarPlaca, origemVisivelPlaca } from './placas.js';

/** Aviso permanente: nada aqui consulta placa/frota/fornecedor nem processa documento. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: vehicle.data_query e fiscal.document_process estão A HOMOLOGAR. '
  + 'Nenhum dado de placa, frota ou fornecedor é consultado fora do APLICOM Core; '
  + 'nenhum documento fiscal é processado. Somente email.send (demo determinística '
  + 'do Core) é executado, com execution_id e trace_id registrados. Fotos são '
  + 'apenas referências externas, sem upload ou credencial no navegador.';

const AVISO_FINAL =
  ' Nenhum dado de placa/frota/fornecedor foi consultado fora do Core e nenhum documento fiscal foi processado.';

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
  { id: 'veiculos', rotulo: 'Veículos e placas' },
  { id: 'ordens', rotulo: 'Ordens de serviço' },
  { id: 'agenda', rotulo: 'Agenda e boxes' },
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
        <h1 class="${visual.heading}">APLICOM OFICINA</h1>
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
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma credencial de provedor, token bancário ou dado de cartão é usada nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM OFICINA</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM OFICINA</footer>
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
          <h1 class="${visual.heading}">APLICOM OFICINA</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM OFICINA</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Veículos cadastrados', contadores.veiculos],
    ['Ordens de serviço abertas', contadores.ordensAbertas],
    ['Agendamentos ativos', contadores.agendamentos],
    ['Peças em saldo baixo', contadores.pecasSaldoBaixo],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores da OFICINA', `
      <p class="${visual.muted}">Contadores calculados somente com dados devolvidos pela API da OFICINA. Nenhuma consulta externa de placa ou fornecedor é realizada.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores da OFICINA — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export function renderVeiculos(
  veiculos: Veiculo[],
  selecionado?: Veiculo,
  placas: Placa[] = [],
  busca = '',
): string {
  const linhas = veiculos.map((veiculo) => `
    <tr>
      <td>${escapar(formatarPlaca(veiculo.placa))}</td>
      <td>${escapar(veiculo.make)}</td>
      <td>${escapar(veiculo.model)}</td>
      <td>${escapar(veiculo.customerName)}</td>
      <td>${acaoBotao('selecionar-veiculo', 'Histórico', veiculo.id)}</td>
    </tr>`).join('');

  const historico = selecionado
    ? cartao(`Histórico de vigência — ${formatarPlaca(selecionado.placa)}`, `
        ${listaSimples(placas.map((placa) => {
    const placaFormatada = placa.plate ?? placa.valor ?? '';
    const origem = origemVisivelPlaca(placaFormatada);
    return `${formatarPlaca(placaFormatada)} · ${origem || (placa.originPlate
    ? `Convertida de ${formatarPlaca(placa.originPlate)}`
    : 'Origem não declarada')} · válida de ${formatarData(placa.validFrom ?? placa.criadaEm)}${placa.validTo ? ` até ${formatarData(placa.validTo)}` : ''}`;
  }))}
        <p class="${visual.muted}">Placas K–Z na quinta posição são nativas: nenhuma origem é inferida ou exibida. A origem definitiva fica no registro do backend.</p>`)
    : '';

  const ações = selecionado ? `
    <form class="${visual.inline}" data-action="converter-placa" data-id="${escapar(selecionado.id)}">
      ${campo('actor', 'Responsável pela conversão', 'text', { placeholder: 'Nome do responsável' })}
      <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Converter legada → Mercosul</button>
    </form>
    <form class="${visual.inline}" data-action="consultar-placa" data-id="${escapar(selecionado.id)}">
      <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar consulta externa (bloqueada)</button>
    </form>` : '';

  return `
    ${cartao('Cadastrar veículo', `
      <form class="${visual.stack}" data-action="criar-veiculo">
        ${campo('plate', 'Placa', 'text', { placeholder: 'ABC1234 ou ABC1C34' })}
        ${campo('make', 'Marca', 'text', { placeholder: 'Marca informada — nunca inferida da placa' })}
        ${campo('model', 'Modelo')}
        ${campo('customerName', 'Proprietário')}
        ${campo('customerEmail', 'E-mail do proprietário', 'email')}
        ${campo('modelYear', 'Ano do modelo (opcional)', 'text', { obrigatorio: false, placeholder: '2026' })}
        ${botao('criar-veiculo', 'Cadastrar veículo', 'primary')}
      </form>
      <p class="${visual.muted}">A normalização local apenas formata a placa. Quem valida, converte e registra a vigência é o backend da OFICINA.</p>`)}
    ${cartao('Buscar por placa', `
      <form class="${visual.inline}" data-action="buscar-veiculo">
        ${campo('placa', 'Placa', 'text', { valor: busca, placeholder: 'ABC1234' })}
        <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Buscar</button>
      </form>`)}
    ${cartao('Veículos', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Veículos — Placa, Marca, Modelo, Proprietário, Ações")}</caption>
        <thead><tr><th scope="col">Placa</th><th scope="col">Marca</th><th scope="col">Modelo</th><th scope="col">Proprietário</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="5">Nenhum veículo cadastrado.</td></tr>'}</tbody>
      </table>`)}
    ${historico}
    ${cartao('Ações sobre a placa', ações || '<p class="">Selecione um veículo para ver o histórico e as ações de placa.</p>')}
    ${blocoHomologacao()}`;
}

function detalheOrdem(
  ordem: OrdemServico,
  itens: ItemOrdem[],
  inspecoes: Inspecao[],
  eventos: EventoOrdem[],
  aviso?: ResultadoAviso,
  budgetId?: string,
): string {
  const itensLinhas = itens.map((item) => `
    <tr>
      <td>${escapar(item.kind)}</td>
      <td>${escapar(item.description)}</td>
      <td>${escapar(item.quantity)}</td>
      <td>${escapar(formatarMoeda(item.unitPriceCents))}</td>
      <td>${escapar(formatarMoeda(item.totalCents))}</td>
    </tr>`).join('');

  const inspecoesLinhas = inspecoes.map((inspecao) => `
    <tr>
      <td>${escapar(inspecao.phase)}</td>
      <td>${escapar(JSON.stringify(inspecao.checklist))}</td>
      <td>${escapar(referenciaFoto(
    Array.isArray(inspecao.photoKeys) ? inspecao.photoKeys.join(', ') : '',
  ))}</td>
      <td>${escapar(formatarData(inspecao.createdAt))}</td>
    </tr>`).join('');

  const avisoLinhas = aviso
    ? `<p class="${visual.muted}">Aviso via email.send (demo determinística do Core). ${aviso.execution_id ? `Execução: ${escapar(aviso.execution_id)}. ` : ''}${aviso.trace_id ? `Rastro: ${escapar(aviso.trace_id)}.` : ''}</p>`
    : '';

  const metadado = ordem.accountingMetadata;
  const destino = metadado?.destino ?? 'IAVENDAI';
  const via = metadado?.via ?? 'APLICOM Core (metadado)';
  const notificacao = Array.isArray(ordem.notifications)
    ? ordem.notifications[0] : undefined;

  return `
    ${cartao(`Ordem de serviço — ${formatarPlaca(String(ordem.plate ?? ''))}`, `
      <p>${badge(rotuloStatusOrdem(ordem.status), ordem.status === 'closed'
    ? 'success' : ordem.status === 'in_progress' ? 'warning' : 'neutral')}</p>
      <p class="${visual.muted}">Diagnóstico: ${escapar(ordem.diagnostic ?? ordem.diagnostico)}</p>
      <p class="${visual.muted}">Vínculo contábil declarado: ${escapar(destino)} via ${escapar(via)}. Nenhum documento fiscal é processado nesta interface.</p>
      ${avisoLinhas}
      ${notificacao
    ? `<p class="${visual.muted}">Aviso registrado pelo Core: execução ${escapar(notificacao.executionId)} · rastro ${escapar(notificacao.traceId)} · versão ${escapar(notificacao.connectorVersion ?? '—')}.</p>`
    : ''}`)}
    ${cartao('Adicionar peça ou mão de obra', `
      <form class="${visual.stack}" data-action="adicionar-item" data-id="${escapar(ordem.id)}">
        ${selecao('kind', 'Tipo', [
    { valor: 'part', texto: 'Peça' },
    { valor: 'labor', texto: 'Mão de obra' },
  ])}
        ${campo('partId', 'Peça (UUID — obrigatório para peça)', 'text', { placeholder: 'UUID da peça' })}
        ${campo('description', 'Descrição (obrigatório para mão de obra)')}
        ${campo('quantity', 'Quantidade', 'text', { placeholder: '1' })}
        ${campo('unitPriceCents', 'Valor unitário em R$ (somente mão de obra)', 'text', { placeholder: '50,00' })}
        ${botao('adicionar-item', 'Adicionar item', 'primary')}
      </form>`)}
    ${cartao('Itens da ordem', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Itens da ordem — Tipo, Descrição, Qtd., Unitário, Total")}</caption>
        <thead><tr><th scope="col">Tipo</th><th scope="col">Descrição</th><th scope="col">Qtd.</th><th scope="col">Unitário</th><th scope="col">Total</th></tr></thead>
        <tbody>${itensLinhas || '<tr><td colspan="5">Nenhum item adicionado.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Orçamento', `
      <form class="${visual.stack}" data-action="gerar-orcamento" data-id="${escapar(ordem.id)}">
        ${botao('gerar-orcamento', 'Gerar orçamento', 'primary')}
      </form>
      <form class="${visual.stack}" data-action="aprovar-orcamento" data-id="${escapar(budgetId ?? '')}">
        ${campo('actor', 'Responsável pela aprovação')}
        ${campo('approvalRecord', 'Registro da aprovação do cliente', 'text', { placeholder: 'ex.: APROVADO-123' })}
        ${botao('aprovar-orcamento', 'Registrar aprovação do cliente')}
      </form>
      <p class="${visual.muted}">${ordem.budget
    ? `Total: ${escapar(formatarMoeda(ordem.budget.totalCents))} · Situação: ${escapar(ordem.budget.status ?? '—')}`
    : 'Nenhum orçamento gerado.'}</p>`)}
    ${cartao('Execução', `
      <form class="${visual.stack}" data-action="iniciar-ordem" data-id="${escapar(ordem.id)}">
        ${botao('iniciar-ordem', 'Iniciar (baixa de estoque)')}
      </form>
      <form class="${visual.stack}" data-action="concluir-ordem" data-id="${escapar(ordem.id)}">
        ${botao('concluir-ordem', 'Concluir e avisar cliente')}
      </form>
      <form class="${visual.stack}" data-action="fechar-ordem" data-id="${escapar(ordem.id)}">
        ${botao('fechar-ordem', 'Fechar ordem')}
      </form>`)}
    ${cartao('Inspeções', `
      <form class="${visual.stack}" data-action="adicionar-inspecao" data-id="${escapar(ordem.id)}">
        ${selecao('phase', 'Fase', [
    { valor: 'entry', texto: 'Entrada' },
    { valor: 'exit', texto: 'Saída' },
  ])}
        ${areaTexto('checklist', 'Checklist (um item por linha)', 'Item conferido')}
        ${campo('photoKeys', 'Referências de foto (separadas por vírgula)', 'text', {
    obrigatorio: false, placeholder: 'foto/externa/1, foto/externa/2',
  })}
        ${botao('adicionar-inspecao', 'Registrar inspeção')}
      </form>
      <p class="${visual.muted}">Somente referências externas: nenhum arquivo é enviado e nenhuma credencial de armazenamento existe no navegador.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Inspeções — Fase, Checklist, Referências de foto, Registro")}</caption>
        <thead><tr><th scope="col">Fase</th><th scope="col">Checklist</th><th scope="col">Referências de foto</th><th scope="col">Registro</th></tr></thead>
        <tbody>${inspecoesLinhas || '<tr><td colspan="4">Nenhuma inspeção registrada.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Eventos da ordem', listaSimples(eventosDaOrdem(eventos).map(rotuloEvento)))}
    ${cartao('Faturamento', `
      <form class="${visual.inline}" data-action="emitir-documento" data-id="${escapar(ordem.id)}">
        <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar faturar (bloqueado)</button>
      </form>
      <p class="${visual.muted}">Apenas metadado contábil declarado para IAVENDAI via Core. Nenhum documento fiscal é processado.</p>`)}`;
}

export function renderOrdens(
  ordens: OrdemServico[],
  selecionada?: OrdemServico,
  itens: ItemOrdem[] = [],
  inspecoes: Inspecao[] = [],
  eventos: EventoOrdem[] = [],
  aviso?: ResultadoAviso,
): string {
  const veiculos = Array.from(
    new Map(ordens.map((ordem) => [String(ordem.veiculoId), String(ordem.veiculoId)])).entries(),
  );
  const linhas = ordens.map((ordem) => `
    <tr>
      <td>${escapar(formatarPlaca(String(ordem.plate ?? '')))}</td>
      <td>${escapar(ordem.diagnostic ?? ordem.diagnostico ?? '—')}</td>
      <td>${badge(rotuloStatusOrdem(ordem.status), ordem.status === 'closed'
    ? 'success' : ordem.status === 'in_progress' ? 'warning' : 'neutral')}</td>
      <td>${acaoBotao('selecionar-ordem', 'Abrir OS', ordem.id)}</td>
    </tr>`).join('');

  const detalhe = selecionada
    ? detalheOrdem(
      selecionada, itens, inspecoes, eventos, aviso,
      selecionada.budget?.id,
    )
    : '';

  return `
    ${cartao('Abrir ordem de serviço', `
      <form class="${visual.stack}" data-action="criar-ordem">
        ${veiculos.length
    ? selecao('vehicleId', 'Veículo', veiculos.map(([valor]) => ({ valor, texto: valor })))
    : campo('vehicleId', 'Identificador do veículo', 'text', { placeholder: 'UUID do veículo' })}
        ${campo('diagnostic', 'Diagnóstico')}
        ${campo('entryAt', 'Entrada', 'datetime-local')}
        ${campo('customerEmail', 'E-mail do cliente (opcional)', 'email', { obrigatorio: false })}
        ${botao('criar-ordem', 'Abrir OS', 'primary')}
      </form>
      <p class="${visual.muted}">O veículo deve estar cadastrado na OFICINA. Nenhum dado de placa é consultado em serviço externo.</p>`)}
    ${cartao('Ordens de serviço', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Ordens de serviço — Placa, Diagnóstico, Situação, Ações")}</caption>
        <thead><tr><th scope="col">Placa</th><th scope="col">Diagnóstico</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="4">Nenhuma ordem de serviço aberta.</td></tr>'}</tbody>
      </table>`)}
    ${detalhe}
    ${blocoHomologacao()}`;
}

export function renderAgenda(
  boxes: Box[],
  agendamentos: Agendamento[],
): string {
  const boxesLinhas = boxes.map((box) => `
    <tr>
      <td>${escapar(box.code)}</td>
      <td>${escapar(formatarData(box.createdAt))}</td>
    </tr>`).join('');

  const agendamentosLinhas = agendamentos.map((agendamento) => `
    <tr>
      <td>${escapar(agendamento.serviceOrderId)}</td>
      <td>${escapar(agendamento.bayId)}</td>
      <td>${escapar(agendamento.team)}</td>
      <td>${escapar(formatarData(agendamento.startsAt))}</td>
      <td>${escapar(formatarData(agendamento.endsAt))}</td>
      <td>${escapar(agendamento.status ?? 'active')}</td>
    </tr>`).join('');

  return `
    ${cartao('Criar box', `
      <form class="${visual.stack}" data-action="criar-box">
        ${campo('code', 'Código do box', 'text', { placeholder: 'BOX-1' })}
        ${botao('criar-box', 'Criar box', 'primary')}
      </form>`)}
    ${cartao('Criar agendamento', `
      <form class="${visual.stack}" data-action="criar-agendamento">
        ${campo('serviceOrderId', 'Ordem de serviço', 'text', { placeholder: 'UUID da OS' })}
        ${campo('bayId', 'Box', 'text', { placeholder: 'UUID do box' })}
        ${campo('team', 'Equipe')}
        ${campo('startsAt', 'Início', 'datetime-local')}
        ${campo('endsAt', 'Fim', 'datetime-local')}
        ${botao('criar-agendamento', 'Agendar', 'primary')}
      </form>
      <p class="${visual.muted}">Conflito de horário é tratado com mensagem segura: nenhum agendamento existente é sobrescrito.</p>`)}
    ${cartao('Boxes', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Boxes — Código, Criado em")}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Criado em</th></tr></thead>
        <tbody>${boxesLinhas || '<tr><td colspan="2">Nenhum box cadastrado.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Agendamentos', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Agendamentos — OS, Box, Equipe, Início, Fim, Situação")}</caption>
        <thead><tr><th scope="col">OS</th><th scope="col">Box</th><th scope="col">Equipe</th><th scope="col">Início</th><th scope="col">Fim</th><th scope="col">Situação</th></tr></thead>
        <tbody>${agendamentosLinhas || '<tr><td colspan="6">Nenhum agendamento.</td></tr>'}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export function renderHomologacao(): string {
  return `
    ${cartao('Situação das capacidades', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Situação das capacidades — Capacidade, Uso na OFICINA, Situação, Evidência")}</caption>
        <thead><tr><th scope="col">Capacidade</th><th scope="col">Uso na OFICINA</th><th scope="col">Situação</th><th scope="col">Evidência</th></tr></thead>
        <tbody>
          <tr>
            <td>email.send</td>
            <td>Aviso de OS pronta</td>
            <td>${badge('Executável — demo determinística', 'success')}</td>
            <td>Execução registrada com execution_id e trace_id. Não é envio real de e-mail.</td>
          </tr>
          <tr>
            <td>vehicle.data_query</td>
            <td>Consulta de dados de placa</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum dado de placa ou frota é consultado fora do Core.</td>
          </tr>
          <tr>
            <td>fiscal.document_process</td>
            <td>Faturamento da OS</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum documento fiscal é processado; IAVENDAI aparece apenas como metadado via Core.</td>
          </tr>
        </tbody>
      </table>
      <p class="${visual.muted}">Nenhuma credencial fiscal, token bancário ou dado de cartão é exibido, coletado ou armazenado nesta interface. Nenhuma API de placa, nota fiscal, banco ou webhook de provedor é acessada.</p>`)}
    ${blocoHomologacao()}`;
}

export { AVISO_FINAL };
