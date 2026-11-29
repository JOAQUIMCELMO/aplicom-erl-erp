import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Contadores, EventoFormulario, Formulario, Pergunta, PreferenciaVisual,
  Relatorio, Resposta,
} from '../types.js';
import {
  distribuicaoComoTexto, eventosDoFormulario, formatarData, rotuloEvento,
  rotuloStatusFormulario, rotuloTipoPergunta,
} from './format.js';

/** Aviso permanente: nada aqui publica pesquisa externa nem realiza lembrete push. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: survey.create e notification.push estão A HOMOLOGAR. Nenhuma '
  + 'publicação externa de pesquisa é feita e nenhum lembrete push é realizado. '
  + 'Somente convites por e-mail (email.send, demo determinística do Core) são '
  + 'executados de verdade.';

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
  { id: 'formularios', rotulo: 'Formulários' },
  { id: 'respostas', rotulo: 'Respostas' },
  { id: 'relatorios', rotulo: 'Relatórios' },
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

function listaSimples(itens: string[]): string {
  return `<ul class="${visual.list}">${itens.map((item) => `<li>${escapar(item)}</li>`).join('') || '<li>Nenhum registro.</li>'}</ul>`;
}

function opcoesFormularios(formularios: Formulario[]): Array<{ valor: string; texto: string }> {
  return formularios.map((formulario) => ({
    valor: formulario.id,
    texto: `${formulario.title} — ${formulario.id}`,
  }));
}

function seletorFormularios(formularios: Formulario[]): string {
  return `
    <div class="${visual.toolbar}">
      ${formularios.map((formulario) =>
    acaoBotao('selecionar-formulario', formulario.title, formulario.id)).join('')
    || `<span class="${visual.muted}">Nenhum formulário cadastrado.</span>`}
    </div>`;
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
        <h1 class="${visual.heading}">APLICOM CLASSIXQUESTY</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXQUESTY</footer>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXQUESTY</footer>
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
          <h1 class="${visual.heading}">APLICOM CLASSIXQUESTY</h1>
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
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXQUESTY</footer>
    </div>`;
}

export function renderVisaoGeral(contadores: Contadores): string {
  const linhas = [
    ['Formulários cadastrados', contadores.formularios],
    ['Respostas registradas', contadores.respostas],
    ['Convites por e-mail (email.send)', contadores.convites],
  ].map(([rotulo, valor]) => `
    <tr>
      <td>${escapar(rotulo)}</td>
      <td>${escapar(valor)}</td>
    </tr>`).join('');

  return `
    ${cartao('Indicadores do CLASSIXQUESTY', `
      <p class="${visual.muted}">Contadores calculados a partir dos dados devolvidos pela API do aplicativo. Nenhuma publicação externa de pesquisa foi feita e nenhum lembrete push foi realizado.</p>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Indicadores do CLASSIXQUESTY — Indicador, Quantidade")}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Quantidade</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${renderAviso(AVISO_HOMOLOGACAO)}`;
}

export function renderFormularios(
  formularios: Formulario[],
  perguntas: Pergunta[],
  formularioSelecionado?: string,
  eventos: EventoFormulario[] = [],
): string {
  const selecionado = formularios.find((formulario) =>
    formulario.id === formularioSelecionado);

  const linhas = formularios.map((formulario) => `
    <tr>
      <td>${escapar(formulario.title)}</td>
      <td>${badge(rotuloStatusFormulario(formulario.status), formulario.status === 'published' ? 'success' : formulario.status === 'closed' ? 'warning' : 'neutral')}</td>
      <td>${badge(formulario.anonymous ? 'Anônima' : 'Identificável', formulario.anonymous ? 'warning' : 'neutral')}</td>
      <td>${badge(formulario.consentRequired ? 'Obrigatório' : 'Opcional', formulario.consentRequired ? 'success' : 'neutral')}</td>
      <td>${escapar(formatarData(formulario.closesAt))}</td>
      <td>${escapar(formulario.version)}</td>
      <td>
        ${acaoBotao('selecionar-formulario', 'Gerenciar', formulario.id)}
        <form class="${visual.inline}" data-action="publicar-formulario" data-id="${escapar(formulario.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da publicação" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Publicar (interno)</button>
        </form>
        <form class="${visual.inline}" data-action="encerrar-formulario" data-id="${escapar(formulario.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável do encerramento" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Encerrar</button>
        </form>
        <form class="${visual.inline}" data-action="convidar-email" data-id="${escapar(formulario.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" type="email" name="email" placeholder="E-mail do participante" aria-label="E-mail do participante" required />
          <input class="${visual.input} ${visual.inputCompacto}" name="message" placeholder="Mensagem" aria-label="Mensagem do convite" />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Convidar por e-mail</button>
        </form>
        <form class="${visual.inline}" data-action="publicar-externo" data-id="${escapar(formulario.id)}">
          <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar publicar externamente (bloqueado)</button>
        </form>
        <form class="${visual.inline}" data-action="lembrar" data-id="${escapar(formulario.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" type="email" name="email" placeholder="E-mail (opcional)" aria-label="E-mail para lembrete" />
          <button type="submit" class="${visual.button} ${visual.buttonDanger}">Tentar lembrar (bloqueado)</button>
        </form>
      </td>
    </tr>`).join('');

  const perguntasLinhas = perguntas.map((pergunta) => `
    <tr>
      <td>${escapar(pergunta.key)}</td>
      <td>${escapar(pergunta.label)}</td>
      <td>${escapar(rotuloTipoPergunta(pergunta.type))}</td>
      <td>${badge(pergunta.required ? 'Obrigatória' : 'Opcional', pergunta.required ? 'warning' : 'neutral')}</td>
      <td>${escapar((pergunta.options ?? []).join(', ') || '—')}</td>
      <td>${escapar(pergunta.position ?? '—')}</td>
    </tr>`).join('');

  const detalhe = selecionado
    ? `${cartao(`Perguntas — ${selecionado.title}`, `
        <form class="${visual.stack}" data-action="criar-pergunta" data-id="${escapar(selecionado.id)}">
          ${campo('key', 'Chave da pergunta', 'text', { placeholder: 'ex.: nota' })}
          ${campo('label', 'Enunciado', 'text', { placeholder: 'Texto da pergunta' })}
          ${selecao('type', 'Tipo', [
    { valor: 'text', texto: 'Texto livre' },
    { valor: 'single_choice', texto: 'Escolha única' },
    { valor: 'multiple_choice', texto: 'Múltipla escolha' },
    { valor: 'scale', texto: 'Escala' },
  ])}
          ${selecao('required', 'Obrigatória', [
    { valor: 'true', texto: 'Sim' },
    { valor: 'false', texto: 'Não' },
  ])}
          ${campo('options', 'Opções (separadas por vírgula)', 'text', {
    obrigatorio: false, placeholder: 'Ótimo, Bom, Regular',
  })}
          ${campo('position', 'Posição', 'number', {
    obrigatorio: false, placeholder: '1',
  })}
          ${botao('criar-pergunta', 'Adicionar pergunta', 'primary', selecionado.id)}
        </form>
        <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Perguntas — Chave, Enunciado, Tipo, Requisito, Opções, Posição")}</caption>
          <thead><tr><th scope="col">Chave</th><th scope="col">Enunciado</th><th scope="col">Tipo</th><th scope="col">Requisito</th><th scope="col">Opções</th><th scope="col">Posição</th></tr></thead>
          <tbody>${perguntasLinhas || '<tr><td colspan="6">Nenhuma pergunta cadastrada.</td></tr>'}</tbody>
        </table>`)}
      ${cartao('Auditoria do formulário', listaSimples(eventosDoFormulario(eventos).map(rotuloEvento)))}`
    : '';

  return `
    ${cartao('Novo formulário', `
      <form class="${visual.stack}" data-action="criar-formulario">
        ${campo('title', 'Título')}
        ${areaTexto('description', 'Descrição', 'Finalidade da pesquisa')}
        ${selecao('anonymous', 'Pesquisa anônima', [
    { valor: 'true', texto: 'Sim — sem identidade do participante' },
    { valor: 'false', texto: 'Não' },
  ])}
        ${selecao('consentRequired', 'Consentimento obrigatório', [
    { valor: 'true', texto: 'Sim' },
    { valor: 'false', texto: 'Não' },
  ])}
        ${campo('closesAt', 'Prazo para respostas (data e hora)', 'datetime-local')}
        ${botao('criar-formulario', 'Criar formulário', 'primary')}
      </form>
      <p class="${visual.muted}">O formulário é criado como rascunho. survey.create e notification.push estão A HOMOLOGAR: nenhuma publicação externa e nenhum lembrete push são realizados.</p>`)}
    ${cartao('Formulários', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Formulários — Título, Situação, Anonimato, Consentimento, Prazo, Versão, Ações")}</caption>
        <thead><tr><th scope="col">Título</th><th scope="col">Situação</th><th scope="col">Anonimato</th><th scope="col">Consentimento</th><th scope="col">Prazo</th><th scope="col">Versão</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="7">Nenhum formulário cadastrado.</td></tr>'}</tbody>
      </table>`)}
    ${detalhe}`;
}

export function renderRespostas(
  respostas: Resposta[],
  formularios: Formulario[],
  perguntas: Pergunta[],
  formularioSelecionado?: string,
): string {
  const perguntasDoFormulario = perguntas.filter((pergunta) =>
    pergunta.formId === formularioSelecionado);

  const camposResposta = perguntasDoFormulario.map((pergunta) =>
    campo(`answer_${pergunta.key}`, pergunta.label, 'text', {
      obrigatorio: false,
      placeholder: rotuloTipoPergunta(pergunta.type),
    })).join('');

  const linhas = respostas.map((resposta) => {
    const respostasTexto = (resposta.answers ?? []).map((respostaItem) =>
      `${respostaItem.key}: ${String(respostaItem.value)}`);
    return `
    <tr>
      <td>${escapar(resposta.formId)}</td>
      <td>${badge(resposta.anonymous ? 'Anônima — sem identidade' : 'Identidade não exibida', resposta.anonymous ? 'warning' : 'neutral')}</td>
      <td>${badge(resposta.consent ? 'Consentimento registrado' : 'Sem consentimento', resposta.consent ? 'success' : 'danger')}</td>
      <td>${listaSimples(respostasTexto)}</td>
      <td>${escapar(formatarData(resposta.createdAt))}</td>
      <td>
        <form class="${visual.inline}" data-action="anonimizar-resposta" data-id="${escapar(resposta.id)}">
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da anonimização" required />
          <button type="submit" class="${visual.button} ${visual.buttonQuiet}">Anonimizar (LGPD)</button>
        </form>
        <form class="${visual.inline}" data-action="excluir-resposta" data-id="${escapar(resposta.id)}">
          <select class="${visual.select}" name="policy" aria-label="Política de exclusão">
            <option value="delete">Excluir</option>
            <option value="anonymize">Anonimizar</option>
          </select>
          <input class="${visual.input} ${visual.inputCompacto}" name="actor" placeholder="Responsável" aria-label="Responsável da exclusão" required />
          <button type="submit" class="${visual.button} ${visual.buttonDanger}">Aplicar LGPD</button>
        </form>
      </td>
    </tr>`;
  }).join('');

  return `
    ${cartao('Selecionar formulário', seletorFormularios(formularios))}
    ${cartao('Registrar resposta (participante)', `
      <form class="${visual.stack}" data-action="registrar-resposta">
        ${selecao('formId', 'Formulário', opcoesFormularios(formularios))}
        ${campo('participantKey', 'Chave do participante', 'text', {
    placeholder: 'Chave devolvida no convite',
  })}
        <label class="${visual.field}">
          <input class="${visual.input}" type="checkbox" name="consent" value="true" required />
          <span class="${visual.label}">Consentimento explícito para responder</span>
        </label>
        ${camposResposta}
        ${botao('registrar-resposta', 'Registrar resposta', 'primary')}
      </form>
      <p class="${visual.muted}">Uma resposta por participante: duplicatas são recusadas. Nenhuma identidade de participante é exibida nesta tela; pesquisas anônimas não mostram e-mail, IP ou identificador.</p>`)}
    ${cartao('Respostas registradas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Respostas registradas — Formulário, Anonimato, Consentimento, Respostas agregadas, Criada em, Ações")}</caption>
        <thead><tr><th scope="col">Formulário</th><th scope="col">Anonimato</th><th scope="col">Consentimento</th><th scope="col">Respostas agregadas</th><th scope="col">Criada em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma resposta registrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderRelatorios(
  relatorio: Relatorio | undefined,
  formularios: Formulario[],
  formularioSelecionado?: string,
): string {
  const linhas = (relatorio?.porPergunta ?? []).map((pergunta) => `
    <tr>
      <td>${escapar(pergunta.key)}</td>
      <td>${escapar(pergunta.label)}</td>
      <td>${escapar(rotuloTipoPergunta(pergunta.type))}</td>
      <td>${escapar(pergunta.contagem)}</td>
      <td>${escapar(distribuicaoComoTexto(pergunta.distribuicao))}</td>
      <td>${escapar(pergunta.motivo ?? '—')}</td>
    </tr>`).join('');

  const minimo = relatorio?.minimoAmostral ?? 5;

  return `
    ${cartao('Selecionar formulário', seletorFormularios(formularios))}
    ${cartao('Relatório agregado', `
      ${relatorio ? `
        <p class="${visual.muted}">Total de respostas: ${escapar(relatorio.total)}. Mínimo amostral: ${escapar(minimo)}.</p>
        <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Relatório agregado — Chave, Pergunta, Tipo, Contagem, Distribuição, Motivo")}</caption>
          <thead><tr><th scope="col">Chave</th><th scope="col">Pergunta</th><th scope="col">Tipo</th><th scope="col">Contagem</th><th scope="col">Distribuição</th><th scope="col">Motivo</th></tr></thead>
          <tbody>${linhas || '<tr><td colspan="6">Nenhuma pergunta agregada.</td></tr>'}</tbody>
        </table>`
    : `<p class="${visual.muted}">Selecione um formulário para ver o relatório agregado.</p>`}
      ${renderAviso(`Aviso de amostragem: o relatório considera o mínimo amostral de ${minimo} respostas. Distribuições abaixo desse limite podem ser suprimidas para evitar reidentificação. Nenhum dado de participante aparece neste relatório.`)}`)}
    ${renderAviso(AVISO_HOMOLOGACAO)}`;
}

export function renderHomologacao(): string {
  return `
    ${cartao('Situação das capacidades', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar("Situação das capacidades — Capacidade, Uso no CLASSIXQUESTY, Situação, Evidência")}</caption>
        <thead><tr><th scope="col">Capacidade</th><th scope="col">Uso no CLASSIXQUESTY</th><th scope="col">Situação</th><th scope="col">Evidência</th></tr></thead>
        <tbody>
          <tr>
            <td>email.send</td>
            <td>Convites por e-mail</td>
            <td>${badge('Executável — demo determinística', 'success')}</td>
            <td>Execução registrada com execution_id e trace_id. Não é envio real de e-mail.</td>
          </tr>
          <tr>
            <td>survey.create</td>
            <td>Publicação externa de pesquisa</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhuma publicação externa de pesquisa é feita.</td>
          </tr>
          <tr>
            <td>notification.push</td>
            <td>Lembrete de prazo</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>Nenhum lembrete push é realizado.</td>
          </tr>
        </tbody>
      </table>
      <p class="${visual.muted}">Nenhuma credencial de provedor é exibida, coletada ou armazenada nesta interface. Nenhum serviço externo de pesquisa é acessado.</p>`)}
    ${renderAviso(AVISO_HOMOLOGACAO)}`;
}
