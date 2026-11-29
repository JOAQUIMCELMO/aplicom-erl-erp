import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Campanha, Caixa, Contadores, Destinatario, DetalheCampanha,
  Dominio, Envio, PreferenciaVisual, Template,
} from '../types.js';
import {
  campanhaEnviada, destinatarioOptOut, dominioVerificado, formatarData,
  rotuloStatusCampanha, rotuloStatusDominio, rotuloStatusEnvio,
  rotuloStatusTemplate, templateAprovado,
} from './format.js';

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
  { id: 'caixas', rotulo: 'Caixas' },
  { id: 'dominios', rotulo: 'Domínios' },
  { id: 'templates', rotulo: 'Templates' },
  { id: 'campanhas', rotulo: 'Campanhas' },
  { id: 'destinatarios', rotulo: 'Destinatários' },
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

function areaTexto(
  nome: string,
  rotulo: string,
  placeholder?: string,
): string {
  const textoPlaceholder = placeholder
    ? ` placeholder="${escapar(placeholder)}"`
    : '';
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <textarea class="${visual.textarea}" name="${escapar(nome)}"${textoPlaceholder} required></textarea>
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

function acaoBotao(
  acao: string,
  rotulo: string,
  id: string,
  variante: 'primary' | 'quiet' | 'danger' | 'normal' = 'quiet',
): string {
  const classe = variante === 'normal'
    ? visual.button
    : `${visual.button} ${variante === 'primary' ? visual.buttonPrimary
      : variante === 'quiet' ? visual.buttonQuiet : visual.buttonDanger}`;
  return `<button type="button" class="${classe}" data-action="${escapar(acao)}" data-id="${escapar(id)}">${escapar(rotulo)}</button>`;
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

function badgeDominio(dominio: Dominio): string {
  return dominioVerificado(dominio)
    ? badge(rotuloStatusDominio(dominio.status), 'success')
    : badge(rotuloStatusDominio(dominio.status), 'warning');
}

function badgeTemplate(template: Template): string {
  return templateAprovado(template)
    ? badge(rotuloStatusTemplate(template.status), 'success')
    : badge(rotuloStatusTemplate(template.status), 'warning');
}

function badgeCampanha(campanha: Campanha): string {
  if (campanhaEnviada(campanha)) {
    return badge(rotuloStatusCampanha(campanha.status), 'success');
  }
  if (campanha.status === 'scheduled' || campanha.status === 'sending') {
    return badge(rotuloStatusCampanha(campanha.status), 'warning');
  }
  if (campanha.status === 'cancelled') {
    return badge(rotuloStatusCampanha(campanha.status), 'danger');
  }
  return badge(rotuloStatusCampanha(campanha.status));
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
        <h1 class="${visual.heading}">APLICOM CLASSIXMAIL</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXMAIL</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXMAIL</footer>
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
          <h1 class="${visual.heading}">APLICOM CLASSIXMAIL</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXMAIL</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Caixas', contadores.caixas],
    ['Domínios verificados', contadores.dominiosVerificados],
    ['Templates aprovados', contadores.templatesAprovados],
    ['Campanhas enviadas', contadores.campanhasEnviadas],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores do CLASSIXMAIL', `
      <p class="${visual.muted}">Contadores calculados a partir dos dados devolvidos pela API do aplicativo.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores do CLASSIXMAIL — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}`;
}

export function renderCaixas(caixas: Caixa[]): string {
  const linhas = caixas.map((caixa) => `
    <tr>
      <td>${escapar(caixa.name)}</td>
      <td>${escapar(caixa.address)}</td>
      <td>${escapar(formatarData(caixa.createdAt))}</td>
    </tr>`).join('');

  return `
    ${cartao('Nova caixa', `
      <form class="${visual.inline}" data-action="criar-caixa">
        ${campo('name', 'Nome')}
        ${campo('address', 'Endereço de e-mail', 'email')}
        ${botao('criar-caixa', 'Cadastrar', 'primary')}
      </form>`)}
    ${cartao('Caixas cadastradas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Caixas cadastradas — Nome, Endereço, Criada em")}</caption>
        <thead><tr><th scope="col">Nome</th><th scope="col">Endereço</th><th scope="col">Criada em</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="3">Nenhuma caixa cadastrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderDominios(dominios: Dominio[]): string {
  const linhas = dominios.map((dominio) => `
    <tr>
      <td>${escapar(dominio.domain)}</td>
      <td>${badgeDominio(dominio)}</td>
      <td>${escapar(formatarData(dominio.verifiedAt))}</td>
      <td>
        <form class="${visual.inline}" data-action="verificar-dominio" data-id="${escapar(dominio.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável" required />
          <input class="${visual.input} ${visual.inputCompacto}" name="evidence" placeholder="Evidência interna" aria-label="Evidência interna" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Verificar</button>
        </form>
      </td>
    </tr>`).join('');

  return `
    ${cartao('Novo domínio', `
      <form class="${visual.inline}" data-action="criar-dominio">
        ${campo('domain', 'Domínio de remetente')}
        ${botao('criar-dominio', 'Cadastrar', 'primary')}
      </form>
      <p class="${visual.muted}">A verificação é uma aprovação interna: informe quem aprovou e a evidência. Nenhum fornecedor é contatado.</p>`)}
    ${cartao('Domínios cadastrados', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Domínios cadastrados — Domínio, Situação, Verificado em, Ações")}</caption>
        <thead><tr><th scope="col">Domínio</th><th scope="col">Situação</th><th scope="col">Verificado em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="4">Nenhum domínio cadastrado.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderTemplates(templates: Template[]): string {
  const linhas = templates.map((template) => `
    <tr>
      <td>${escapar(template.name)}</td>
      <td>${escapar(template.subject)}</td>
      <td>${badgeTemplate(template)}</td>
      <td>
        <form class="${visual.inline}" data-action="aprovar-template" data-id="${escapar(template.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Aprovador" aria-label="Aprovador" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Aprovar</button>
        </form>
      </td>
    </tr>`).join('');

  return `
    ${cartao('Novo template', `
      <form class="${visual.stack}" data-action="criar-template">
        ${campo('name', 'Nome')}
        ${campo('subject', 'Assunto')}
        ${areaTexto('body', 'Corpo', 'Use apenas variáveis permitidas.')}
        ${botao('criar-template', 'Cadastrar', 'primary')}
      </form>`)}
    ${cartao('Templates cadastrados', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Templates cadastrados — Nome, Assunto, Situação, Ações")}</caption>
        <thead><tr><th scope="col">Nome</th><th scope="col">Assunto</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="4">Nenhum template cadastrado.</td></tr>'}</tbody>
      </table>`)}`;
}

function opcoesCaixas(caixas: Caixa[]): string {
  return caixas.map((caixa) =>
    `<option value="${escapar(caixa.id)}">${escapar(caixa.name)} — ${escapar(caixa.address)}</option>`
  ).join('');
}

function opcoesDominios(dominios: Dominio[]): string {
  return dominios.map((dominio) =>
    `<option value="${escapar(dominio.id)}">${escapar(dominio.domain)}</option>`
  ).join('');
}

function opcoesTemplates(templates: Template[]): string {
  return templates.map((template) =>
    `<option value="${escapar(template.id)}">${escapar(template.name)} — ${escapar(template.subject)}</option>`
  ).join('');
}

export function renderCampanhas(
  campanhas: Campanha[],
  caixas: Caixa[],
  dominios: Dominio[],
  templatesAprovados: Template[],
): string {
  const linhas = campanhas.map((campanha) => `
    <tr>
      <td>${escapar(campanha.name)}</td>
      <td>${badgeCampanha(campanha)}</td>
      <td>${escapar(campanha.mailboxId)}</td>
      <td>${escapar(formatarData(campanha.updatedAt))}</td>
      <td>${escapar(formatarData(campanha.sentAt))}</td>
      <td>
        ${acaoBotao('detalhar-campanha', 'Ver envios', campanha.id)}
        ${acaoBotao('agendar-campanha', 'Agendar', campanha.id)}
        ${acaoBotao('enviar-campanha', 'Enviar', campanha.id, 'primary')}
        ${acaoBotao('ver-destinatarios', 'Destinatários', campanha.id)}
      </td>
    </tr>`).join('');

  return `
    ${cartao('Nova campanha', `
      <form class="${visual.stack}" data-action="criar-campanha">
        ${campo('name', 'Nome')}
        <label class="${visual.field}">
          <span class="${visual.label}">Caixa</span>
          <select class="${visual.select}" name="mailboxId" required>${opcoesCaixas(caixas)}</select>
        </label>
        <label class="${visual.field}">
          <span class="${visual.label}">Domínio verificado</span>
          <select class="${visual.select}" name="domainId" required>${opcoesDominios(dominios)}</select>
        </label>
        <label class="${visual.field}">
          <span class="${visual.label}">Template aprovado</span>
          <select class="${visual.select}" name="templateId" required>${opcoesTemplates(templatesAprovados)}</select>
        </label>
        ${areaTexto('recipients', 'Destinatários (um e-mail por linha)', 'destinatario@exemplo.com')}
        ${botao('criar-campanha', 'Cadastrar', 'primary')}
      </form>`)}
    ${cartao('Campanhas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Campanhas — Nome, Situação, Caixa, Atualizada em, Enviada em, Ações")}</caption>
        <thead><tr><th scope="col">Nome</th><th scope="col">Situação</th><th scope="col">Caixa</th><th scope="col">Atualizada em</th><th scope="col">Enviada em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma campanha cadastrada.</td></tr>'}</tbody>
      </table>`)}`;
}

function linhaEnvio(envio: Envio): string {
  const situacao = envio.status ?? (envio.executionId ? 'sent' : 'pending');
  return `
    <tr>
      <td>${escapar(envio.recipientId)}</td>
      <td>${escapar(envio.recipient ?? envio.recipientId)}</td>
      <td>${badge(rotuloStatusEnvio(situacao), situacao === 'sent' ? 'success' : 'warning')}</td>
      <td>${escapar(envio.executionId ?? '—')}</td>
      <td>${escapar(envio.traceId ?? '—')}</td>
      <td>${escapar(formatarData(envio.createdAt))}</td>
    </tr>`;
}

export function renderDetalheCampanha(detalhe: DetalheCampanha): string {
  const { campanha, envios } = detalhe;
  const linhas = envios.map(linhaEnvio).join('');

  return `
    ${acaoBotao('voltar', 'Voltar às campanhas', campanha.id)}
    ${cartao(campanha.name, `
      <p>${badgeCampanha(campanha)} · ${escapar(rotuloStatusCampanha(campanha.status))}</p>
      <p class="${visual.muted}">Caixa ${escapar(campanha.mailboxId)} · Domínio ${escapar(campanha.domainId)} · Template ${escapar(campanha.templateId)}</p>
      <p class="${visual.muted}">Atualização: ${escapar(formatarData(campanha.updatedAt))} · Envio: ${escapar(formatarData(campanha.sentAt))}</p>
      ${acaoBotao('agendar-campanha', 'Agendar', campanha.id)}
      ${acaoBotao('enviar-campanha', 'Enviar', campanha.id, 'primary')}
      ${acaoBotao('ver-destinatarios', 'Ver destinatários', campanha.id)}`)}
    ${cartao('Envios da campanha', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Envios da campanha — Destinatário, E-mail, Situação, Execução, Rastro, Quando")}</caption>
        <thead><tr><th scope="col">Destinatário</th><th scope="col">E-mail</th><th scope="col">Situação</th><th scope="col">Execução</th><th scope="col">Rastro</th><th scope="col">Quando</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhum envio registrado.</td></tr>'}</tbody>
      </table>`)}`;
}

function opcoesCampanhas(campanhas: Campanha[], selecionadaId: string): string {
  return campanhas.map((campanha) => {
    const selecionado = campanha.id === selecionadaId ? ' selected' : '';
    return `<option value="${escapar(campanha.id)}"${selecionado}>${escapar(campanha.name)}</option>`;
  }).join('');
}

export function renderDestinatarios(
  destinatarios: Destinatario[],
  campanhas: Campanha[],
  selecionadaId: string,
): string {
  const linhas = destinatarios.map((destinatario) => `
    <tr>
      <td>${escapar(destinatario.email)}</td>
      <td>${destinatarioOptOut(destinatario)
    ? badge('Opt-out ativo', 'danger')
    : badge('Disponível', 'success')}</td>
      <td>${destinatarioOptOut(destinatario) ? 'Registrado internamente' : '—'}</td>
      <td>${destinatarioOptOut(destinatario)
    ? ''
    : acaoBotao('opt-out', 'Marcar opt-out', destinatario.id, 'danger')}</td>
    </tr>`).join('');

  return `
    ${cartao('Filtrar por campanha', `
      <form class="${visual.inline}" data-action="listar-destinatarios">
        <label class="${visual.field}">
          <span class="${visual.label}">Campanha</span>
          <select class="${visual.select}" name="campaignId" required>${opcoesCampanhas(campanhas, selecionadaId)}</select>
        </label>
        ${botao('listar-destinatarios', 'Listar', 'primary')}
      </form>`)}
    ${cartao('Destinatários', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Destinatários — E-mail, Preferência, Opt-out em, Ações")}</caption>
        <thead><tr><th scope="col">E-mail</th><th scope="col">Preferência</th><th scope="col">Opt-out em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="4">Nenhum destinatário para esta campanha.</td></tr>'}</tbody>
      </table>`)}`;
}
