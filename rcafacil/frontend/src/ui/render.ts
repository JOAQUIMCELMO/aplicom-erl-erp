import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Atividade, Comissao, Contato, Etapa, HistoricoEtapa, Meta,
  Oportunidade, PreferenciaVisual, Previsao, Proposta,
} from '../types.js';
import {
  formatarData, formatarMoeda, rotuloAtividade, rotuloEtapa, rotuloStatus,
} from './format.js';
import { PALETA_PERSONALIZADA_RCAFACIL } from './paletas.js';

/** Toda saída dinâmica passa por aqui: o navegador nunca interpreta dado como HTML. */
export function escapar(valor: unknown): string {
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export const ETAPAS: Etapa[] = [
  'prospecting', 'qualification', 'proposal', 'negotiation',
  'closed_won', 'closed_lost',
];

const SECOES = [
  { id: 'visao-geral', rotulo: 'Visão geral' },
  { id: 'contatos', rotulo: 'Contatos' },
  { id: 'oportunidades', rotulo: 'Oportunidades' },
  { id: 'metas', rotulo: 'Metas' },
  { id: 'comissoes', rotulo: 'Comissões' },
] as const;

function campo(
  nome: string,
  rotulo: string,
  tipo = 'text',
  opcoes: { obrigatorio?: boolean; placeholder?: string; autocomplete?: string; inputmode?: string; maxlength?: number } = {},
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
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <input class="${visual.input}" type="${escapar(tipo)}" name="${escapar(nome)}"${obrigatorio}${placeholder}${autocomplete}${inputmode}${maxlength} />
    </label>`;
}

function botao(
  acao: string,
  rotulo: string,
  variante: 'primary' | 'quiet' | 'danger' | 'normal' = 'normal',
  id?: string,
): string {
  const classe = variante === 'normal'
    ? visual.button
    : `${visual.button} ${variante === 'primary' ? visual.buttonPrimary
      : variante === 'quiet' ? visual.buttonQuiet : visual.buttonDanger}`;
  const dados = id ? ` data-id="${escapar(id)}"` : '';
  return `<button type="submit" class="${classe}" data-action="${escapar(acao)}"${dados}>${escapar(rotulo)}</button>`;
}

function badge(texto: string, variante: 'neutral' | 'success' | 'warning' | 'danger' = 'neutral'): string {
  const classe = variante === 'neutral'
    ? visual.badge
    : `${visual.badge} ${variante === 'success' ? visual.badgeSuccess
      : variante === 'warning' ? visual.badgeWarning : visual.badgeDanger}`;
  return `<span class="${classe}">${escapar(texto)}</span>`;
}

function badgeEtapa(etapa: Etapa): string {
  if (etapa === 'closed_won') return badge(rotuloEtapa(etapa), 'success');
  if (etapa === 'closed_lost') return badge(rotuloEtapa(etapa), 'danger');
  if (etapa === 'negotiation') return badge(rotuloEtapa(etapa), 'warning');
  return badge(rotuloEtapa(etapa));
}

function badgeStatus(status: Proposta['status']): string {
  if (status === 'approved' || status === 'sent') return badge(rotuloStatus(status), 'success');
  if (status === 'rejected') return badge(rotuloStatus(status), 'danger');
  if (status === 'pending_approval') return badge(rotuloStatus(status), 'warning');
  return badge(rotuloStatus(status));
}

export function renderErro(mensagem: string): string {
  return `<div class="${visual.alert} ${visual.alertError}" role="alert">${escapar(mensagem)}</div>`;
}

export function renderAviso(mensagem: string): string {
  return `<div class="${visual.alert} ${visual.alertInfo}" role="status">${escapar(mensagem)}</div>`;
}

function cartao(titulo: string, corpo: string): string {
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
        <h1 class="${visual.heading}">APLICOM RCAFácil</h1>
        <span class="${visual.muted}">Acesso pelo APLICOM Core</span>
      </header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${avisoTela(mensagem)}
          ${cartao('Entrar', `
            <form class="${visual.stack}" data-action="login">
              ${campo('email', 'E-mail', 'email', { placeholder: 'usuario@empresa.com', autocomplete: 'username' })}
              ${campo('password', 'Senha', 'password', { autocomplete: 'current-password' })}
              ${campo('tenantId', 'Identificador da empresa', 'text', {
    placeholder: 'UUID do tenant',
    autocomplete: 'off',
  })}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Entrar</button>
            </form>`)}
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma chave de API nem endereço de provedor é usado nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM RCAFácil</footer>
    </div>`;
}

export function renderMfa(mensagem?: AvisoTela): string {
  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <header class="${shellRegions.header}"><h1 class="${visual.heading}">Verificação em duas etapas</h1></header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${avisoTela(mensagem)}
          ${cartao('Código de verificação', `
            <form class="${visual.stack}" data-action="mfa">
              ${campo('code', 'Código de 6 dígitos', 'text', { placeholder: '000000', autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: 6 })}
              <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Confirmar</button>
            </form>`)}
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM RCAFácil</footer>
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
    `<option value="${PALETA_PERSONALIZADA_RCAFACIL.id}"${PALETA_PERSONALIZADA_RCAFACIL.id === ambiente ? ' selected' : ''}>${escapar(`${PALETA_PERSONALIZADA_RCAFACIL.id} — ${PALETA_PERSONALIZADA_RCAFACIL.nome}`)}</option>`,
  ].join('');
  const origem = preferencia ? ROTULO_ORIGEM[preferencia.origem] : ROTULO_ORIGEM.padrao;
  const somenteLeitura = preferencia?.origem === 'empresa'
    ? `<span class="${visual.muted}">Preferência da empresa — somente leitura nesta tela.</span>`
    : '';

  return `
    <form class="${visual.inline}" data-action="visual">
      <label class="${visual.field}">
        <span class="${visual.label}">Ambiente · ${escapar(origem)}</span>
        <select class="${visual.select}" name="ambiente" aria-label="Ambiente visual">${opcoes}</select>
      </label>
      ${somenteLeitura}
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
    const atual = secao.id === secaoAtual
      ? ' aria-current="page"'
      : '';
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
          <h1 class="${visual.heading}">APLICOM RCAFácil</h1>
          ${seletorVisual(preferencia)}
          <button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="logout">Sair</button>
        </div>
      </header>
      <nav class="${shellRegions.nav}" aria-label="Seções">${navegacao}</nav>
      <main class="${shellRegions.main}" id="conteudo">
        <div class="${layout.container} ${layout.sections}">
          ${aviso}
          ${conteudo}
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM RCAFácil</footer>
    </div>`;
}

export function renderVisaoGeral(previsao: Previsao, metas: Meta[]): string {
  const porEtapa = previsao.por_etapa.map((linha) => `
    <tr>
      <td>${escapar(rotuloEtapa(linha.stage))}</td>
      <td>${escapar(linha.quantidade)}</td>
      <td>${escapar(formatarMoeda(linha.valorCents))}</td>
    </tr>`).join('');

  const linhasMetas = metas.map((meta) => `
    <tr>
      <td>${escapar(meta.ownerId)}</td>
      <td>${escapar(meta.periodStart)} a ${escapar(meta.periodEnd)}</td>
      <td>${escapar(formatarMoeda(meta.targetCents))}</td>
      <td>${escapar(formatarMoeda(meta.atingido_cents))}</td>
      <td>${escapar(meta.percentual)}%</td>
    </tr>`).join('');

  return `
    ${cartao('Previsão de receita', `
      <p class="${visual.muted}">Valor ponderado pela probabilidade de cada oportunidade.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Previsão de receita — Etapa, Quantidade, Valor previsto")}</caption>
        <thead><tr><th scope="col">Etapa</th><th scope="col">Quantidade</th><th scope="col">Valor previsto</th></tr></thead>
        <tbody>${porEtapa || '<tr><td colspan="3">Sem oportunidades.</td></tr>'}</tbody>
      </table>
      <p><strong>Total previsto: ${escapar(formatarMoeda(previsao.total_cents))}</strong></p>`)}
    ${cartao('Metas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Metas — Vendedor, Período, Meta, Atingido, %")}</caption>
        <thead><tr><th scope="col">Vendedor</th><th scope="col">Período</th><th scope="col">Meta</th><th scope="col">Atingido</th><th scope="col">%</th></tr></thead>
        <tbody>${linhasMetas || '<tr><td colspan="5">Nenhuma meta cadastrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderContatos(contatos: Contato[]): string {
  const linhas = contatos.map((contato) => `
    <tr>
      <td>${escapar(contato.name)}</td>
      <td>${escapar(contato.email)}</td>
      <td>${escapar(contato.kind === 'person' ? 'Pessoa' : 'Organização')}</td>
      <td>${escapar(formatarData(contato.createdAt))}</td>
    </tr>`).join('');

  return `
    ${cartao('Novo contato', `
      <form class="${visual.inline}" data-action="criar-contato">
        ${campo('name', 'Nome')}
        ${campo('email', 'E-mail', 'email')}
        <label class="${visual.field}">
          <span class="${visual.label}">Tipo</span>
          <select class="${visual.select}" name="kind">
            <option value="person">Pessoa</option>
            <option value="organization">Organização</option>
          </select>
        </label>
        ${botao('criar-contato', 'Cadastrar', 'primary')}
      </form>`)}
    ${cartao('Contatos cadastrados', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Contatos cadastrados — Nome, E-mail, Tipo, Criado em")}</caption>
        <thead><tr><th scope="col">Nome</th><th scope="col">E-mail</th><th scope="col">Tipo</th><th scope="col">Criado em</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="4">Nenhum contato cadastrado.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderOportunidades(
  oportunidades: Oportunidade[],
  contatos: Contato[],
): string {
  const opcoes = contatos.map((contato) =>
    `<option value="${escapar(contato.id)}">${escapar(contato.name)} — ${escapar(contato.email)}</option>`
  ).join('');

  const linhas = oportunidades.map((oportunidade) => `
    <tr>
      <td>${escapar(oportunidade.title)}</td>
      <td>${badgeEtapa(oportunidade.stage)}</td>
      <td>${escapar(formatarMoeda(oportunidade.amountCents))}</td>
      <td>${escapar(oportunidade.probability)}%</td>
      <td>${escapar(oportunidade.ownerId)}</td>
      <td><button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="detalhar" data-id="${escapar(oportunidade.id)}">Abrir</button></td>
    </tr>`).join('');

  return `
    ${cartao('Nova oportunidade', `
      <form class="${visual.inline}" data-action="criar-oportunidade">
        <label class="${visual.field}">
          <span class="${visual.label}">Contato</span>
          <select class="${visual.select}" name="contactId" required>${opcoes}</select>
        </label>
        ${campo('title', 'Título')}
        ${campo('amountCents', 'Valor (centavos)', 'number')}
        <label class="${visual.field}">
          <span class="${visual.label}">Etapa</span>
          <select class="${visual.select}" name="stage">
            ${ETAPAS.map((etapa) => `<option value="${etapa}">${escapar(rotuloEtapa(etapa))}</option>`).join('')}
          </select>
        </label>
        ${campo('probability', 'Probabilidade (%)', 'number')}
        ${campo('ownerId', 'Responsável')}
        ${botao('criar-oportunidade', 'Cadastrar', 'primary')}
      </form>`)}
    ${cartao('Funil de vendas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Funil de vendas — Oportunidade, Etapa, Valor, Prob., Responsável, Ações")}</caption>
        <thead><tr><th scope="col">Oportunidade</th><th scope="col">Etapa</th><th scope="col">Valor</th><th scope="col">Prob.</th><th scope="col">Responsável</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma oportunidade cadastrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export interface DetalheDados {
  oportunidade: Oportunidade;
  historico: HistoricoEtapa[];
  atividades: Atividade[];
  propostas: Proposta[];
}

export function renderDetalhe(dados: DetalheDados): string {
  const { oportunidade, historico, atividades, propostas } = dados;
  const id = oportunidade.id;

  const linhasHistorico = historico.map((item) => `
    <tr>
      <td>${escapar(rotuloEtapa(item.toStage))}</td>
      <td>${escapar(item.fromStage ? rotuloEtapa(item.fromStage) : '—')}</td>
      <td>${escapar(item.actor)}</td>
      <td>${escapar(item.reason ?? '—')}</td>
      <td>${escapar(formatarData(item.createdAt))}</td>
    </tr>`).join('');

  const linhasAtividades = atividades.map((atividade) => `
    <tr>
      <td>${escapar(rotuloAtividade(atividade.kind))}</td>
      <td>${escapar(atividade.description)}</td>
      <td>${escapar(formatarData(atividade.dueAt))}</td>
      <td>${atividade.completedAt ? badge('Concluída', 'success') : badge('Pendente', 'warning')}</td>
      <td>${atividade.completedAt
    ? ''
    : `<button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="concluir-atividade" data-id="${escapar(atividade.id)}">Concluir</button>`}</td>
    </tr>`).join('');

  const linhasPropostas = propostas.map((proposta) => {
    const acoes = [
      proposta.status === 'draft'
        ? `<button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="proposta-submeter" data-id="${escapar(proposta.id)}">Enviar para aprovação</button>`
        : '',
      proposta.status === 'pending_approval'
        ? `<form class="${visual.inline}" data-action="proposta-aprovar" data-id="${escapar(proposta.id)}">
             <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Aprovador" aria-label="Aprovador" required />
             <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Aprovar</button>
           </form>
           <button type="button" class="${visual.button} ${visual.buttonDanger}" data-action="proposta-rejeitar" data-id="${escapar(proposta.id)}">Rejeitar</button>`
        : '',
      proposta.status === 'approved'
        ? `<button type="button" class="${visual.button} ${visual.buttonPrimary}" data-action="proposta-enviar" data-id="${escapar(proposta.id)}">Enviar pelo Core</button>`
        : '',
    ].join('');
    const rastreio = proposta.sentExecutionId
      ? `<p class="${visual.muted}">Execução: ${escapar(proposta.sentExecutionId)} · Rastro: ${escapar(proposta.sentTraceId)}</p>`
      : '';
    return `
      <tr>
        <td>v${escapar(proposta.version)}</td>
        <td>${badgeStatus(proposta.status)}</td>
        <td>${escapar(proposta.content)}</td>
        <td>${escapar(formatarData(proposta.createdAt))}${rastreio}</td>
        <td>${acoes}</td>
      </tr>`;
  }).join('');

  return `
    <button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="voltar">Voltar ao funil</button>
    ${cartao(oportunidade.title, `
      <p>${badgeEtapa(oportunidade.stage)} ${escapar(formatarMoeda(oportunidade.amountCents))} · ${escapar(oportunidade.probability)}% · ${escapar(oportunidade.ownerId)}</p>
      <form class="${visual.inline}" data-action="mover-etapa" data-id="${escapar(id)}">
        <label class="${visual.field}">
          <span class="${visual.label}">Nova etapa</span>
          <select class="${visual.select}" name="toStage">
            ${ETAPAS.map((etapa) => `<option value="${etapa}">${escapar(rotuloEtapa(etapa))}</option>`).join('')}
          </select>
        </label>
        ${campo('actor', 'Responsável pela mudança')}
        ${campo('reason', 'Motivo')}
        ${botao('mover-etapa', 'Mover etapa', 'primary', id)}
      </form>`)}
    ${cartao('Atividades', `
      <form class="${visual.inline}" data-action="criar-atividade" data-id="${escapar(id)}">
        <label class="${visual.field}">
          <span class="${visual.label}">Tipo</span>
          <select class="${visual.select}" name="kind">
            <option value="call">Ligação</option>
            <option value="meeting">Reunião</option>
            <option value="task">Tarefa</option>
          </select>
        </label>
        ${campo('description', 'Descrição')}
        ${campo('dueAt', 'Vencimento', 'datetime-local', { obrigatorio: false })}
        ${botao('criar-atividade', 'Registrar', 'primary', id)}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Atividades — Tipo, Descrição, Vencimento, Estado, Ações")}</caption>
        <thead><tr><th scope="col">Tipo</th><th scope="col">Descrição</th><th scope="col">Vencimento</th><th scope="col">Estado</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhasAtividades || '<tr><td colspan="5">Nenhuma atividade registrada.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Propostas', `
      <form class="${visual.inline}" data-action="criar-proposta" data-id="${escapar(id)}">
        <label class="${visual.field}">
          <span class="${visual.label}">Conteúdo</span>
          <textarea class="${visual.textarea}" name="content" required></textarea>
        </label>
        ${botao('criar-proposta', 'Nova versão', 'primary', id)}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Propostas — Versão, Status, Conteúdo, Criada em, Ações")}</caption>
        <thead><tr><th scope="col">Versão</th><th scope="col">Status</th><th scope="col">Conteúdo</th><th scope="col">Criada em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhasPropostas || '<tr><td colspan="5">Nenhuma proposta criada.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Histórico de etapas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Histórico de etapas — Para, De, Responsável, Motivo, Quando")}</caption>
        <thead><tr><th scope="col">Para</th><th scope="col">De</th><th scope="col">Responsável</th><th scope="col">Motivo</th><th scope="col">Quando</th></tr></thead>
        <tbody>${linhasHistorico || '<tr><td colspan="5">Sem movimentações.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderMetas(metas: Meta[]): string {
  const linhas = metas.map((meta) => `
    <tr>
      <td>${escapar(meta.ownerId)}</td>
      <td>${escapar(meta.periodStart)}</td>
      <td>${escapar(meta.periodEnd)}</td>
      <td>${escapar(formatarMoeda(meta.targetCents))}</td>
      <td>${escapar(formatarMoeda(meta.atingido_cents))}</td>
      <td>${escapar(meta.percentual)}%</td>
    </tr>`).join('');

  return `
    ${cartao('Nova meta', `
      <form class="${visual.inline}" data-action="criar-meta">
        ${campo('ownerId', 'Vendedor')}
        ${campo('periodStart', 'Início', 'date')}
        ${campo('periodEnd', 'Fim', 'date')}
        ${campo('targetCents', 'Meta (centavos)', 'number')}
        ${botao('criar-meta', 'Cadastrar', 'primary')}
      </form>`)}
    ${cartao('Metas do período', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Metas do período — Vendedor, Início, Fim, Meta, Atingido, %")}</caption>
        <thead><tr><th scope="col">Vendedor</th><th scope="col">Início</th><th scope="col">Fim</th><th scope="col">Meta</th><th scope="col">Atingido</th><th scope="col">%</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma meta cadastrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderComissoes(comissoes: Comissao[]): string {
  const linhas = comissoes.map((comissao) => `
    <tr>
      <td>${escapar(comissao.ownerId)}</td>
      <td>${escapar(formatarMoeda(comissao.amountCents))}</td>
      <td>${escapar(comissao.rateBps / 100)}%</td>
      <td>${badge(comissao.status)}</td>
      <td>${escapar(formatarData(comissao.createdAt))}</td>
    </tr>`).join('');

  return `
    ${cartao('Calcular comissões', `
      <form class="${visual.inline}" data-action="calcular-comissoes">
        ${campo('rateBps', 'Alíquota (basis points)', 'number', { placeholder: '1000 = 10%' })}
        ${botao('calcular-comissoes', 'Calcular', 'primary')}
      </form>
      <p class="${visual.muted}">Somente propostas aprovadas entram no cálculo.</p>`)}
    ${cartao('Comissões calculadas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Comissões calculadas — Vendedor, Valor, Alíquota, Status, Quando")}</caption>
        <thead><tr><th scope="col">Vendedor</th><th scope="col">Valor</th><th scope="col">Alíquota</th><th scope="col">Status</th><th scope="col">Quando</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="5">Nenhuma comissão calculada.</td></tr>'}</tbody>
      </table>`)}`;
}
