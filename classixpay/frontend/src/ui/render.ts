import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Assinatura, Cobranca, Contadores, Disputa, PreferenciaVisual, Reembolso,
  Revisao,
} from '../types.js';
import {
  eventosDaAssinatura, formatarData, formatarMoeda, rotuloCiclo,
  rotuloEvento, rotuloStatusAssinatura, rotuloStatusCobranca,
  rotuloStatusReembolso,
} from './format.js';

/** Aviso permanente: nenhuma cobrança, estorno ou evento de pagamento é real aqui. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: cobrança, estorno e recebimento de webhook de pagamento '
  + '(payment.charge, payment.refund e payment.webhook_ingest) estão A HOMOLOGAR. '
  + 'Nenhum pagamento é confirmado por esta interface. '
  + 'Somente avisos por e-mail (email.send, demo determinística do Core) são executados.';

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
  { id: 'cobrancas', rotulo: 'Cobranças' },
  { id: 'assinaturas', rotulo: 'Assinaturas' },
  { id: 'reembolsos', rotulo: 'Reembolsos' },
  { id: 'conciliacao', rotulo: 'Conciliação' },
  { id: 'disputas', rotulo: 'Disputas' },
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
      <textarea class="${visual.textarea}" name="${escapar(nome)}"${textoPlaceholder} required></textarea>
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
        <h1 class="${visual.heading}">APLICOM CLASSIXPAY</h1>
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
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma chave de API nem segredo de gateway é usado nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXPAY</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXPAY</footer>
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
          <h1 class="${visual.heading}">APLICOM CLASSIXPAY</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXPAY</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Cobranças registradas', contadores.cobrancas],
    ['Assinaturas', contadores.assinaturas],
    ['Reembolsos registrados', contadores.reembolsos],
    ['Disputas', contadores.disputas],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores do CLASSIXPAY', `
      <p class="${visual.muted}">Contadores calculados a partir dos dados devolvidos pela API do aplicativo. Registrar uma cobrança ou um reembolso não significa autorizar nem executar pagamento.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores do CLASSIXPAY — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}`;
}

export function renderCobrancas(cobrancas: Cobranca[]): string {
  const linhas = cobrancas.map((cobranca) => `
    <tr>
      <td>${escapar(cobranca.orderReference)}</td>
      <td>${escapar(formatarMoeda(cobranca.amountCents, cobranca.currency))}</td>
      <td>${escapar(cobranca.customerEmail)}</td>
      <td>${escapar(formatarData(cobranca.dueDate))}</td>
      <td>${badge(rotuloStatusCobranca(cobranca.status), 'warning')}</td>
      <td>${escapar(cobranca.idempotencyKey)}</td>
      <td>
        ${acaoBotao('autorizar-cobranca', 'Tentar autorizar', cobranca.id, 'quiet')}
        <form class="${visual.inline}" data-action="notificar-cobranca" data-id="${escapar(cobranca.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="message" placeholder="Mensagem do aviso" aria-label="Mensagem do aviso" />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Enviar aviso por e-mail</button>
        </form>
      </td>
    </tr>`).join('');

  return `
    ${cartao('Nova cobrança', `
      <form class="${visual.stack}" data-action="criar-cobranca">
        ${campo('orderReference', 'Referência do pedido')}
        ${campo('amountCents', 'Valor em centavos', 'number')}
        ${campo('currency', 'Moeda', 'text', { valor: 'BRL' })}
        ${campo('dueDate', 'Vencimento', 'date')}
        ${campo('customerEmail', 'E-mail da pessoa', 'email')}
        ${botao('criar-cobranca', 'Registrar cobrança', 'primary')}
      </form>
      <p class="${visual.muted}">O registro fica pendente de homologação. Nenhum meio de pagamento é solicitado e nenhum valor é debitado.</p>`)}
    ${cartao('Cobranças registradas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Cobranças registradas — Pedido, Valor, E-mail, Vencimento, Situação, Chave de idempotência, Ações")}</caption>
        <thead><tr><th scope="col">Pedido</th><th scope="col">Valor</th><th scope="col">E-mail</th><th scope="col">Vencimento</th><th scope="col">Situação</th><th scope="col">Chave de idempotência</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="7">Nenhuma cobrança registrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderAssinaturas(assinaturas: Assinatura[]): string {
  const linhas = assinaturas.map((assinatura) => {
    const eventos = eventosDaAssinatura(assinatura).map((evento) =>
      `<li>${escapar(rotuloEvento(evento))}</li>`).join('');
    return `
    <tr>
      <td>${escapar(assinatura.name)}</td>
      <td>${escapar(formatarMoeda(assinatura.amountCents, assinatura.currency))}</td>
      <td>${escapar(rotuloCiclo(assinatura.cycle))}</td>
      <td>${badge(rotuloStatusAssinatura(assinatura.status ?? 'active'), 'warning')}</td>
      <td>
        <ul class="${visual.list}">${eventos || '<li>Nenhum evento registrado.</li>'}</ul>
      </td>
      <td>
        <form class="${visual.inline}" data-action="pausar-assinatura" data-id="${escapar(assinatura.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da pausa" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Pausar</button>
        </form>
        <form class="${visual.inline}" data-action="cancelar-assinatura" data-id="${escapar(assinatura.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável do cancelamento" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Cancelar</button>
        </form>
        <form class="${visual.inline}" data-action="renovar-assinatura" data-id="${escapar(assinatura.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da renovação" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Renovar</button>
        </form>
      </td>
    </tr>`;
  }).join('');

  return `
    ${cartao('Nova assinatura', `
      <form class="${visual.stack}" data-action="criar-assinatura">
        ${campo('name', 'Nome')}
        ${campo('amountCents', 'Valor em centavos', 'number')}
        ${campo('currency', 'Moeda', 'text', { valor: 'BRL' })}
        <label class="${visual.field}">
          <span class="${visual.label}">Ciclo</span>
          <select class="${visual.select}" name="cycle" required>
            <option value="weekly">Semanal</option>
            <option value="monthly">Mensal</option>
            <option value="yearly">Anual</option>
          </select>
        </label>
        ${botao('criar-assinatura', 'Cadastrar', 'primary')}
      </form>
      <p class="${visual.muted}">Pausa, cancelamento e renovação são registrados como eventos internos. Nenhuma cobrança recorrente é executada.</p>`)}
    ${cartao('Assinaturas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Assinaturas — Nome, Valor, Ciclo, Situação, Eventos, Ações")}</caption>
        <thead><tr><th scope="col">Nome</th><th scope="col">Valor</th><th scope="col">Ciclo</th><th scope="col">Situação</th><th scope="col">Eventos</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma assinatura cadastrada.</td></tr>'}</tbody>
      </table>`)}`;
}

function opcoesCobrancas(cobrancas: Cobranca[]): string {
  return cobrancas.map((cobranca) =>
    `<option value="${escapar(cobranca.id)}">${escapar(cobranca.orderReference)} — ${escapar(formatarMoeda(cobranca.amountCents, cobranca.currency))}</option>`
  ).join('');
}

export function renderReembolsos(
  reembolsos: Reembolso[],
  cobrancas: Cobranca[],
): string {
  const linhas = reembolsos.map((reembolso) => `
    <tr>
      <td>${escapar(reembolso.chargeId)}</td>
      <td>${escapar(formatarMoeda(reembolso.amountCents))}</td>
      <td>${escapar(reembolso.reason)}</td>
      <td>${escapar(reembolso.actor)}</td>
      <td>${badge(rotuloStatusReembolso(reembolso.status ?? 'pending_homologacao'), 'warning')}</td>
      <td>${acaoBotao('autorizar-reembolso', 'Tentar autorizar', reembolso.id, 'quiet')}</td>
    </tr>`).join('');

  return `
    ${cartao('Novo reembolso', `
      <form class="${visual.stack}" data-action="criar-reembolso">
        <label class="${visual.field}">
          <span class="${visual.label}">Cobrança</span>
          <select class="${visual.select}" name="chargeId" required>${opcoesCobrancas(cobrancas)}</select>
        </label>
        ${campo('amountCents', 'Valor em centavos', 'number')}
        ${campo('actor', 'Responsável')}
        ${areaTexto('reason', 'Motivo')}
        ${botao('criar-reembolso', 'Registrar reembolso', 'primary')}
      </form>
      <p class="${visual.muted}">O valor informado é validado localmente e não pode ultrapassar o valor da cobrança. O registro fica pendente de homologação; nenhum estorno é executado.</p>`)}
    ${cartao('Reembolsos registrados', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Reembolsos registrados — Cobrança, Valor, Motivo, Responsável, Situação, Ações")}</caption>
        <thead><tr><th scope="col">Cobrança</th><th scope="col">Valor</th><th scope="col">Motivo</th><th scope="col">Responsável</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhum reembolso registrado.</td></tr>'}</tbody>
      </table>`)}`;
}

function valorOuTraco(valor: unknown, moeda = 'BRL'): string {
  return typeof valor === 'number' ? escapar(formatarMoeda(valor, moeda)) : '—';
}

export function renderConciliacao(revisoes: Revisao[], cobrancas: Cobranca[]): string {
  const linhas = revisoes.map((revisao) => `
    <tr>
      <td>${escapar(revisao.chargeId ?? '—')}</td>
      <td>${escapar(revisao.externalId ?? '—')}</td>
      <td>${valorOuTraco(revisao.differenceCents ?? revisao.amountCents)}</td>
      <td>${escapar(revisao.status ?? 'Divergência para revisão')}</td>
      <td>${escapar(revisao.reason ?? '—')}</td>
    </tr>`).join('');

  return `
    ${cartao('Novo extrato', `
      <form class="${visual.stack}" data-action="criar-extrato">
        <label class="${visual.field}">
          <span class="${visual.label}">Cobrança</span>
          <select class="${visual.select}" name="chargeId" required>${opcoesCobrancas(cobrancas)}</select>
        </label>
        ${campo('externalId', 'Identificador externo')}
        ${campo('amountCents', 'Valor em centavos', 'number')}
        ${campo('currency', 'Moeda', 'text', { valor: 'BRL' })}
        ${campo('occurredAt', 'Data da ocorrência', 'date')}
        ${botao('criar-extrato', 'Cadastrar extrato', 'primary')}
      </form>`)}
    ${cartao('Executar conciliação', `
      <form class="${visual.inline}" data-action="executar-conciliacao">
        ${botao('executar-conciliacao', 'Comparar extratos', 'primary')}
      </form>
      <p class="${visual.muted}">A comparação é interna. Nenhum evento de pagamento é confirmado pelo navegador.</p>`)}
    ${cartao('Revisões por divergência', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Revisões por divergência — Cobrança, Extrato, Valor divergente, Situação, Motivo")}</caption>
        <thead><tr><th scope="col">Cobrança</th><th scope="col">Extrato</th><th scope="col">Valor divergente</th><th scope="col">Situação</th><th scope="col">Motivo</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="5">Nenhuma divergência registrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderDisputas(disputas: Disputa[], cobrancas: Cobranca[]): string {
  const linhas = disputas.map((disputa) => `
    <tr>
      <td>${escapar(disputa.chargeId)}</td>
      <td>${escapar(disputa.reason)}</td>
      <td>${escapar(disputa.evidence)}</td>
      <td>${escapar(disputa.responsible)}</td>
      <td>${escapar(formatarData(disputa.deadline))}</td>
      <td>${badge(disputa.status ?? 'Registrada', 'warning')}</td>
    </tr>`).join('');

  return `
    ${cartao('Registrar contestação', `
      <form class="${visual.stack}" data-action="criar-disputa">
        <label class="${visual.field}">
          <span class="${visual.label}">Cobrança</span>
          <select class="${visual.select}" name="chargeId" required>${opcoesCobrancas(cobrancas)}</select>
        </label>
        ${campo('reason', 'Motivo')}
        ${areaTexto('evidence', 'Evidências')}
        ${campo('responsible', 'Responsável')}
        ${campo('deadline', 'Prazo', 'date')}
        ${botao('criar-disputa', 'Registrar', 'primary')}
      </form>`)}
    ${cartao('Disputas registradas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Disputas registradas — Cobrança, Motivo, Evidências, Responsável, Prazo, Situação")}</caption>
        <thead><tr><th scope="col">Cobrança</th><th scope="col">Motivo</th><th scope="col">Evidências</th><th scope="col">Responsável</th><th scope="col">Prazo</th><th scope="col">Situação</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma disputa registrada.</td></tr>'}</tbody>
      </table>`)}`;
}
