import { visual } from '@aplicom/vision';
import {
  acaoBotao, areaTexto, avisoErro, avisoInfo, badge, botao, campo, cartao,
  escapar, renderLogin as renderLoginKit, renderMfa as renderMfaKit,
  renderShell as renderShellKit, type AvisoTela,
} from '@aplicom/vision/kit';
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

export { escapar };

/** Aviso permanente: nenhuma cobrança, estorno ou evento de pagamento é real aqui. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: cobrança, estorno e recebimento de webhook de pagamento '
  + '(payment.charge, payment.refund e payment.webhook_ingest) estão A HOMOLOGAR. '
  + 'Nenhum pagamento é confirmado por esta interface. '
  + 'Somente avisos por e-mail (email.send, demo determinística do Core) são executados.';

const SECOES = [
  { id: 'visao-geral', rotulo: 'Visão geral' },
  { id: 'cobrancas', rotulo: 'Cobranças' },
  { id: 'assinaturas', rotulo: 'Assinaturas' },
  { id: 'reembolsos', rotulo: 'Reembolsos' },
  { id: 'conciliacao', rotulo: 'Conciliação' },
  { id: 'disputas', rotulo: 'Disputas' },
] as const;

export function renderErro(mensagem: string): string {
  return avisoErro(mensagem);
}

export function renderAviso(mensagem: string): string {
  return avisoInfo(mensagem);
}

function blocoHomologacao(): string {
  return `
    <div class="${visual.alert} ${visual.alertInfo}" role="status">
      ${badge('A HOMOLOGAR', 'warning')}
      <span>${escapar(AVISO_HOMOLOGACAO)}</span>
    </div>`;
}

export function renderLogin(mensagem?: AvisoTela): string {
  return renderLoginKit({
    titulo: 'APLICOM CLASSIXPAY',
    campos: [
      campo('email', 'E-mail', 'email', {
        placeholder: 'usuario@empresa.com',
        autocomplete: 'username',
      }),
      campo('password', 'Senha da conta', 'password', { autocomplete: 'current-password' }),
      campo('tenantId', 'Identificador da empresa', 'text', {
        placeholder: 'UUID do tenant',
        autocomplete: 'off',
      }),
    ].join(''),
    mensagem,
    antesDoCartao: blocoHomologacao(),
    nota: `Aplicativo público: ${APP_ID}. Nenhuma chave de API nem segredo de gateway é usado nesta tela.`,
  });
}

export function renderMfa(mensagem?: AvisoTela): string {
  return renderMfaKit({
    titulo: 'APLICOM CLASSIXPAY',
    mensagem,
    antesDoCartao: blocoHomologacao(),
    rotuloBotao: 'Confirmar etapa',
  });
}

export function renderShell(
  secaoAtual: string,
  conteudo: string,
  mensagem?: AvisoTela,
  preferencia?: PreferenciaVisual,
): string {
  return renderShellKit({
    titulo: 'APLICOM CLASSIXPAY',
    secoes: SECOES,
    secaoAtual,
    conteudo,
    mensagem,
    preferencia,
    antesDoConteudo: blocoHomologacao(),
  });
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
