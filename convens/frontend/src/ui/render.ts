import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Contato, Contadores, Conversa, EventoConversa, ItemCatalogo, Mensagem,
  Pedido, PreferenciaVisual, TagConversa,
} from '../types.js';
import {
  eventosDaConversa, formatarData, formatarMoeda, rotuloCanal,
  rotuloEvento, rotuloStatusConversa, rotuloStatusPedido, rotuloTipoContato,
} from './format.js';

/** Aviso permanente: nada aqui entrega mensagem externa nem confirma pagamento. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: whatsapp.send, payment.charge e a integração "tipo Bolten" '
  + 'estão A HOMOLOGAR. Nenhuma mensagem externa é enviada. Nenhum pagamento '
  + 'é confirmado por esta interface. Somente avisos por e-mail (email.send, '
  + 'demo determinística do Core) são executados de verdade.';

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
  { id: 'contatos', rotulo: 'Contatos' },
  { id: 'conversas', rotulo: 'Conversas' },
  { id: 'catalogo', rotulo: 'Catálogo conversacional' },
  { id: 'pedidos', rotulo: 'Pedidos via conversa' },
  { id: 'integracoes', rotulo: 'Integrações' },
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

function selecao(
  nome: string,
  rotulo: string,
  opcoes: Array<{ valor: string; texto: string }>,
): string {
  const itens = opcoes.map((opcao) =>
    `<option value="${escapar(opcao.valor)}">${escapar(opcao.texto)}</option>`
  ).join('');
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <select class="${visual.select}" name="${escapar(nome)}" required>${itens}</select>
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
        <h1 class="${visual.heading}">APLICOM CONVENS</h1>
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
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma credencial de provedor é usada nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CONVENS</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CONVENS</footer>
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
          <h1 class="${visual.heading}">APLICOM CONVENS</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CONVENS</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Contatos cadastrados', contadores.contatos],
    ['Conversas abertas', contadores.conversasAbertas],
    ['Pedidos registrados', contadores.pedidos],
    ['Itens de catálogo', contadores.itensCatalogo],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores do CONVENS', `
      <p class="${visual.muted}">Contadores calculados a partir dos dados devolvidos pela API do aplicativo. Registrar mensagem ou pedido não entrega mensagem externa nem confirma pagamento.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores do CONVENS — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}`;
}

export function renderContatos(contatos: Contato[]): string {
  const linhas = contatos.map((contato) => `
    <tr>
      <td>${escapar(contato.name)}</td>
      <td>${escapar(contato.email)}</td>
      <td>${escapar(contato.phone)}</td>
      <td>${escapar(rotuloTipoContato(contato.tipo))}</td>
      <td>${escapar(contato.origem)}</td>
      <td>${escapar(contato.oportunidadeRef ?? '—')}</td>
      <td>${badge(contato.consentimento ? 'Consentimento registrado' : 'Sem consentimento', contato.consentimento ? 'success' : 'danger')}</td>
      <td>${badge(contato.anonimizado ? 'Anonimizado (LGPD)' : 'Ativo', contato.anonimizado ? 'warning' : 'neutral')}</td>
      <td>${escapar(formatarData(contato.createdAt))}</td>
      <td>
        <form class="${visual.inline}" data-action="anonimizar-contato" data-id="${escapar(contato.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da anonimização" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Anonimizar (LGPD)</button>
        </form>
        <form class="${visual.inline}" data-action="vincular-oportunidade" data-id="${escapar(contato.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="oportunidadeRef" placeholder="Ref. oportunidade RCAFácil" aria-label="Referência da oportunidade" required />
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável do vínculo" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Vincular oportunidade</button>
        </form>
      </td>
    </tr>`).join('');

  return `
    ${cartao('Novo contato', `
      <form class="${visual.stack}" data-action="criar-contato">
        ${campo('name', 'Nome')}
        ${campo('email', 'E-mail', 'email')}
        ${campo('phone', 'Telefone')}
        ${selecao('tipo', 'Tipo', [
    { valor: 'cliente', texto: 'Cliente' },
    { valor: 'empresa_compradora', texto: 'Empresa compradora' },
  ])}
        ${campo('origem', 'Origem do relacionamento')}
        <label class="${visual.field}">
          <input class="${visual.input}" type="checkbox" name="consentimento" value="true" required />
          <span class="${visual.label}">Consentimento explícito para contato (LGPD)</span>
        </label>
        ${botao('criar-contato', 'Cadastrar contato', 'primary')}
      </form>
      <p class="${visual.muted}">O vínculo com oportunidade do RCAFácil é metadado declarativo. Nenhuma chamada ao RCAFácil é feita.</p>`)}
    ${cartao('Contatos', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Contatos — Nome, E-mail, Telefone, Tipo, Origem, Oportunidade (RCAFácil), Consentimento, Situação, Criado em, Ações")}</caption>
        <thead><tr><th scope="col">Nome</th><th scope="col">E-mail</th><th scope="col">Telefone</th><th scope="col">Tipo</th><th scope="col">Origem</th><th scope="col">Oportunidade (RCAFácil)</th><th scope="col">Consentimento</th><th scope="col">Situação</th><th scope="col">Criado em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="10">Nenhum contato cadastrado.</td></tr>'}</tbody>
      </table>`)}`;
}

function opcoesContatos(contatos: Contato[]): Array<{ valor: string; texto: string }> {
  return contatos.map((contato) => ({
    valor: contato.id,
    texto: `${contato.name} — ${contato.email}`,
  }));
}

function listaSimples(itens: string[]): string {
  return `<ul class="${visual.list}">${itens.map((item) => `<li>${escapar(item)}</li>`).join('') || '<li>Nenhum registro.</li>'}</ul>`;
}

export interface DetalheConversaRender {
  conversa?: Conversa;
  eventos?: EventoConversa[];
  tags?: TagConversa[];
  mensagens?: Mensagem[];
}

export function renderConversas(
  conversas: Conversa[],
  contatos: Contato[],
  detalhe?: DetalheConversaRender,
): string {
  const nomeContato = (id: string): string =>
    contatos.find((contato) => contato.id === id)?.name ?? id;

  const linhas = conversas.map((conversa) => `
    <tr>
      <td>${escapar(conversa.assunto)}</td>
      <td>${escapar(nomeContato(conversa.contactId))}</td>
      <td>${escapar(rotuloCanal(conversa.channel))}</td>
      <td>${badge(rotuloStatusConversa(conversa.status), conversa.status === 'aberta' ? 'success' : 'neutral')}</td>
      <td>${escapar(conversa.operator ?? 'Não atribuída')}</td>
      <td>${escapar(formatarData(conversa.createdAt))}</td>
      <td>
        ${acaoBotao('abrir-conversa', 'Abrir', conversa.id)}
        <form class="${visual.inline}" data-action="atribuir-conversa" data-id="${escapar(conversa.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="operator" placeholder="Operador" aria-label="Operador" required />
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da atribuição" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Atribuir</button>
        </form>
        <form class="${visual.inline}" data-action="encerrar-conversa" data-id="${escapar(conversa.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável do encerramento" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Encerrar</button>
        </form>
        <form class="${visual.inline}" data-action="registrar-tag" data-id="${escapar(conversa.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="tag" placeholder="Tag" aria-label="Tag" required />
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da tag" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Registrar tag</button>
        </form>
      </td>
    </tr>`).join('');

  const eventos = eventosDaConversa(detalhe?.eventos).map((evento) =>
    rotuloEvento(evento));
  const tags = (detalhe?.tags ?? []).map((tag) =>
    `${tag.tag}${tag.actor ? ` · ${tag.actor}` : ''}`);
  const mensagens = (detalhe?.mensagens ?? []).map((mensagem) =>
    `${mensagem.direction} · ${mensagem.body} · ${rotuloStatusMensagem(mensagem)}`);

  const detalheHtml = detalhe
    ? cartao(`Conversa ${detalhe.conversa?.id ?? ''}`, `
      <p class="${visual.muted}">${escapar(detalhe.conversa?.assunto ?? '')} — ${escapar(rotuloStatusConversa(detalhe.conversa?.status ?? 'aberta'))}</p>
      ${cartao('Eventos', listaSimples(eventos))}
      ${cartao('Tags', listaSimples(tags))}
      ${cartao('Mensagens registradas', listaSimples(mensagens))}
      <form class="${visual.stack}" data-action="registrar-mensagem" data-id="${escapar(detalhe.conversa?.id ?? '')}">
        ${areaTexto('body', 'Mensagem recebida', 'Texto informado pela pessoa')}
        ${campo('actor', 'Responsável pelo registro')}
        ${botao('registrar-mensagem', 'Registrar mensagem recebida', 'primary')}
      </form>
      <form class="${visual.inline}" data-action="notificar-email" data-id="${escapar(detalhe.conversa?.id ?? '')}">
        <input class="${visual.input} ${visual.inputCompacto}" name="message" placeholder="Mensagem do aviso" aria-label="Mensagem do aviso" />
        <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Notificar por e-mail (demo determinística)</button>
      </form>
      <form class="${visual.stack}" data-action="enviar-whatsapp" data-id="${escapar(detalhe.conversa?.id ?? '')}">
        ${areaTexto('message', 'Mensagem para WhatsApp (sem entrega)', 'Texto que não será entregue')}
        ${botao('enviar-whatsapp', 'Tentar enviar WhatsApp (bloqueado)', 'danger')}
      </form>
      <p class="${visual.muted}">whatsapp.send está A HOMOLOGAR. Nenhuma mensagem externa é entregue. Somente email.send é executado, como demo determinística do Core.</p>`)
    : '';

  return `
    ${cartao('Nova conversa', `
      <form class="${visual.stack}" data-action="criar-conversa">
        ${selecao('contactId', 'Contato', opcoesContatos(contatos))}
        ${selecao('channel', 'Canal', [
    { valor: 'whatsapp', texto: 'WhatsApp (registro local)' },
    { valor: 'email', texto: 'E-mail' },
  ])}
        ${campo('assunto', 'Assunto')}
        ${botao('criar-conversa', 'Registrar conversa', 'primary')}
      </form>
      <p class="${visual.muted}">O canal WhatsApp registra a conversa localmente; o envio depende de capacidade a homologar.</p>`)}
    ${cartao('Conversas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Conversas — Assunto, Contato, Canal, Situação, Operador, Criada em, Ações")}</caption>
        <thead><tr><th scope="col">Assunto</th><th scope="col">Contato</th><th scope="col">Canal</th><th scope="col">Situação</th><th scope="col">Operador</th><th scope="col">Criada em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="7">Nenhuma conversa registrada.</td></tr>'}</tbody>
      </table>`)}
    ${detalheHtml}`;
}

function rotuloStatusMensagem(mensagem: Mensagem): string {
  return `${mensagem.status} · ${formatarData(mensagem.createdAt)}`;
}

function opcoesItens(itens: ItemCatalogo[]): Array<{ valor: string; texto: string }> {
  return itens.map((item) => ({
    valor: item.sku,
    texto: `${item.sku} — ${item.name} — ${formatarMoeda(item.amountCents, item.currency)}`,
  }));
}

export function renderCatalogo(itens: ItemCatalogo[]): string {
  const linhas = itens.map((item) => `
    <tr>
      <td>${escapar(item.sku)}</td>
      <td>${escapar(item.name)}</td>
      <td>${escapar(formatarMoeda(item.amountCents, item.currency))}</td>
      <td>${badge(item.available ? 'Disponível' : 'Indisponível', item.available ? 'success' : 'warning')}</td>
      <td>
        <form class="${visual.inline}" data-action="alternar-disponibilidade" data-id="${escapar(item.id ?? item.sku)}">
          ${selecao('available', 'Disponibilidade', [
    { valor: 'true', texto: 'Disponível' },
    { valor: 'false', texto: 'Indisponível' },
  ])}
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da alteração" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Alterar disponibilidade</button>
        </form>
      </td>
    </tr>`).join('');

  return `
    ${cartao('Novo item de catálogo', `
      <form class="${visual.stack}" data-action="criar-item-catalogo">
        ${campo('sku', 'SKU')}
        ${campo('name', 'Nome')}
        ${campo('amountCents', 'Valor em centavos', 'number')}
        ${campo('currency', 'Moeda', 'text', { valor: 'BRL' })}
        ${selecao('available', 'Disponibilidade', [
    { valor: 'true', texto: 'Disponível' },
    { valor: 'false', texto: 'Indisponível' },
  ])}
        ${botao('criar-item-catalogo', 'Cadastrar item', 'primary')}
      </form>`)}
    ${cartao('Catálogo conversacional', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Catálogo conversacional — SKU, Nome, Valor, Disponibilidade, Ações")}</caption>
        <thead><tr><th scope="col">SKU</th><th scope="col">Nome</th><th scope="col">Valor</th><th scope="col">Disponibilidade</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="5">Nenhum item cadastrado.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderPedidos(
  pedidos: Pedido[],
  conversas: Conversa[],
  itens: ItemCatalogo[],
): string {
  const linhas = pedidos.map((pedido) => {
    const itensPedido = pedido.items.map((item) =>
      `${item.sku} · ${item.quantity} × ${formatarMoeda(item.unitAmountCents, pedido.currency)}`);
    return `
    <tr>
      <td>${escapar(pedido.conversationId)}</td>
      <td>${escapar(formatarMoeda(pedido.totalCents, pedido.currency))}</td>
      <td>${badge(rotuloStatusPedido(pedido.status), 'warning')}</td>
      <td>${escapar(pedido.actor)}</td>
      <td>${escapar(pedido.idempotencyKey)}</td>
      <td>${listaSimples(itensPedido)}</td>
      <td>${acaoBotao('cobrar-pedido', 'Tentar cobrar (bloqueado)', pedido.id, 'danger')}</td>
    </tr>`;
  }).join('');

  const opcoesConversas = conversas.map((conversa) => ({
    valor: conversa.id,
    texto: `${conversa.assunto} — ${conversa.id}`,
  }));

  return `
    ${cartao('Novo pedido via conversa', `
      <form class="${visual.stack}" data-action="criar-pedido">
        ${selecao('conversationId', 'Conversa', opcoesConversas)}
        ${selecao('sku', 'Item do catálogo', opcoesItens(itens))}
        ${campo('quantity', 'Quantidade', 'number', { valor: '1' })}
        ${campo('actor', 'Responsável')}
        ${botao('criar-pedido', 'Registrar pedido', 'primary')}
      </form>
      <p class="${visual.muted}">A quantidade é validada localmente. O pedido fica pendente de homologação: payment.charge não é executada e nenhum pagamento é confirmado.</p>`)}
    ${cartao('Pedidos registrados', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Pedidos registrados — Conversa, Total, Situação, Responsável, Chave de idempotência, Itens, Ações")}</caption>
        <thead><tr><th scope="col">Conversa</th><th scope="col">Total</th><th scope="col">Situação</th><th scope="col">Responsável</th><th scope="col">Chave de idempotência</th><th scope="col">Itens</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="7">Nenhum pedido registrado.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderIntegracoes(): string {
  return `
    ${cartao('Dependências declaradas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Dependências declaradas — Dependência, Forma de integração, Estado, Evidência")}</caption>
        <thead><tr><th scope="col">Dependência</th><th scope="col">Forma de integração</th><th scope="col">Estado</th><th scope="col">Evidência</th></tr></thead>
        <tbody>
          <tr>
            <td>RCAFácil</td>
            <td>Metadado na base: oportunidadeRef no contato</td>
            <td>${badge('Declarada', 'neutral')}</td>
            <td>Vínculo referencial; nenhuma chamada ao RCAFácil é feita.</td>
          </tr>
          <tr>
            <td>CLASSIXMAIL</td>
            <td>Capacidade via APLICOM Core: email.send</td>
            <td>${badge('Publicada — demo determinística', 'success')}</td>
            <td>Execução registrada com execution_id e trace_id.</td>
          </tr>
          <tr>
            <td>CLASSIXPAY</td>
            <td>Capacidade via APLICOM Core: payment.charge</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum pagamento é confirmado por esta interface.</td>
          </tr>
          <tr>
            <td>WhatsApp</td>
            <td>Capacidade via APLICOM Core: whatsapp.send</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhuma mensagem externa é entregue.</td>
          </tr>
          <tr>
            <td>Integração "tipo Bolten"</td>
            <td>Somente declarada na base, sem acesso direto a fornecedor</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Sem documento oficial e autorização ERL. Nenhuma credencial é exibida.</td>
          </tr>
        </tbody>
      </table>`)}
    ${renderAviso(AVISO_HOMOLOGACAO)}`;
}
