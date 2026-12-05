import {
  AMBIENTES, densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  AnexoResumo, Classificacao, ContaEmail, FiltrosMensagens, LeitorConta,
  MensagemComAnotacao, PreferenciaVisual, RegrasClassificacao,
} from '../types.js';
import {
  formatarData, formatarTamanho, rotuloTipoClassificacao,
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
  { id: 'acervo', rotulo: 'Acervo' },
  { id: 'contas', rotulo: 'Contas' },
  { id: 'etiquetas', rotulo: 'Etiquetas' },
] as const;

type Opcao = { valor: string; rotulo: string };

function campo(
  nome: string,
  rotulo: string,
  tipo = 'text',
  opcoes: {
    obrigatorio?: boolean;
    placeholder?: string;
    autocomplete?: string;
    inputmode?: string;
    maxlength?: number;
    valor?: string;
  } = {},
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

function areaTexto(
  nome: string,
  rotulo: string,
  opcoes: {
    placeholder?: string;
    valor?: string;
    obrigatorio?: boolean;
  } = {},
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

function selecao(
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
  extras: Record<string, string> = {},
): string {
  const classe = variante === 'normal'
    ? visual.button
    : `${visual.button} ${variante === 'primary' ? visual.buttonPrimary
      : variante === 'quiet' ? visual.buttonQuiet : visual.buttonDanger}`;
  const atributos = Object.entries(extras)
    .map(([chave, valor]) => ` data-${escapar(chave)}="${escapar(valor)}"`)
    .join('');
  return `<button type="button" class="${classe}" data-action="${escapar(acao)}" data-id="${escapar(id)}"${atributos}>${escapar(rotulo)}</button>`;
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
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma credencial de fornecedor é usada nesta tela.</p>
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
  mensagem?: AvisoTela,
  preferencia?: PreferenciaVisual,
): string {
  const navegacao = SECOES.map((secao) => {
    const atual = secao.id === secaoAtual ? ' aria-current="page"' : '';
    return `
    <button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="nav" data-secao="${secao.id}"${atual}>${escapar(secao.rotulo)}</button>`;
  }).join('');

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
          ${avisoTela(mensagem)}
          ${conteudo}
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM CLASSIXMAIL</footer>
    </div>`;
}

function opcoesEtiquetas(
  classificacoes: Classificacao[], selecionada = '',
): Opcao[] {
  return [
    { valor: '', rotulo: 'Todas as etiquetas' },
    ...classificacoes.map((item) => ({
      valor: item.nomeCurto,
      rotulo: `${item.nomeCurto} — ${rotuloTipoClassificacao(item.tipo)}`,
    })),
  ].map((opcao) => ({ ...opcao }));
}

function opcoesContas(contas: ContaEmail[], selecionada = ''): Opcao[] {
  return [
    { valor: '', rotulo: 'Todas as contas' },
    ...contas.map((item) => ({
      valor: item.id,
      rotulo: `${item.providerDisplayName} — ${item.externalAccountRef}`,
    })),
  ];
}

export function renderAcervo(
  mensagens: MensagemComAnotacao[],
  filtros: FiltrosMensagens,
  contas: ContaEmail[],
  classificacoes: Classificacao[],
): string {
  const linhas = mensagens.map(({ mensagem, anotacao }) => {
    const remetente = mensagem.fromName
      ? `${mensagem.fromName} <${mensagem.fromAddress}>`
      : mensagem.fromAddress;
    const etiqueta = anotacao?.etiqueta ?? '—';
    return `
      <tr>
        <td>${escapar(mensagem.subject || '(sem assunto)')}</td>
        <td>${escapar(remetente || '—')}</td>
        <td>${badge(etiqueta)}</td>
        <td>${escapar(formatarData(mensagem.receivedAt ?? mensagem.sentAt ?? mensagem.createdAt))}</td>
        <td>${escapar(mensagem.attachmentCount)}</td>
        <td>${acaoBotao('abrir-mensagem', 'Abrir', mensagem.id, 'primary')}</td>
      </tr>`;
  }).join('');

  return `
    ${renderAviso('O CLASSIXMAIL não envia nem recebe e-mail. A sincronização de caixa está a homologar; o acervo mostra apenas cópias fiéis já registradas.')}
    ${cartao('Filtrar acervo', `
      <form class="${visual.inline}" data-action="filtrar-mensagens">
        ${selecao('etiqueta', 'Etiqueta', opcoesEtiquetas(classificacoes, filtros.etiqueta ?? ''), filtros.etiqueta ?? '')}
        ${selecao('accountId', 'Conta', opcoesContas(contas, filtros.accountId ?? ''), filtros.accountId ?? '')}
        ${campo('texto', 'Busca', 'search', { obrigatorio: false, valor: filtros.texto ?? '', placeholder: 'assunto, remetente ou corpo' })}
        ${botao('filtrar-mensagens', 'Aplicar filtros', 'primary')}
        ${acaoBotao('limpar-filtros', 'Limpar', '')}
      </form>`)}
    ${cartao('Mensagens arquivadas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Acervo — Assunto, Remetente, Etiqueta, Recebida em, Anexos, Ações')}</caption>
        <thead><tr><th scope="col">Assunto</th><th scope="col">Remetente</th><th scope="col">Etiqueta</th><th scope="col">Recebida em</th><th scope="col">Anexos</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma mensagem arquivada. O acervo não é simulado: aguarde a homologação da sincronização ou registre uma cópia pelo fluxo autorizado.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderContas(
  contas: ContaEmail[],
  usuarioIdAtual: string,
  contaGerenciadaId: string | null = null,
  leitores: LeitorConta[] = [],
): string {
  const linhas = contas.map((conta) => {
    const dono = Boolean(usuarioIdAtual) && conta.ownerUserId === usuarioIdAtual;
    const acoes = dono
      ? [
        acaoBotao('sincronizar-conta', 'Sincronizar', conta.id, 'primary'),
        acaoBotao('gerenciar-leitores', 'Leitores', conta.id),
      ].join(' ')
      : badge('Leitor autorizado', 'neutral');
    return `
      <tr>
        <td>${escapar(conta.providerDisplayName)}</td>
        <td>${escapar(conta.provider)}</td>
        <td>${escapar(conta.imapUsername ?? conta.externalAccountRef)}</td>
        <td>${badge(conta.status, conta.status === 'active' ? 'success' : 'warning')}</td>
        <td>${escapar(formatarData(conta.lastSyncedAt))}</td>
        <td>${dono ? badge('Dono', 'success') : badge('Convidado', 'neutral')}</td>
        <td>${acoes}</td>
      </tr>`;
  }).join('');

  const gerenciada = contaGerenciadaId
    ? contas.find((conta) => conta.id === contaGerenciadaId)
    : undefined;
  const painelLeitores = gerenciada
    ? cartao(`Leitores de ${gerenciada.providerDisplayName}`, `
      <p class="${visual.muted}">Somente o dono sincroniza. Os leitores autorizados podem consultar e classificar o acervo, mas nunca copiar a caixa.</p>
      <form class="${visual.inline}" data-action="adicionar-leitor">
        ${campo('userId', 'Identificador do usuário', 'text', {
          placeholder: 'UUID do usuário no Core',
        })}
        ${botao('adicionar-leitor', 'Autorizar leitor', 'primary', gerenciada.id)}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Leitores autorizados — Usuário, Autorizado em, Ações')}</caption>
        <thead><tr><th scope="col">Usuário</th><th scope="col">Autorizado em</th><th scope="col">Ações</th></tr></thead>
        <tbody>${leitores.map((leitor) => `
          <tr>
            <td>${escapar(leitor.userId)}</td>
            <td>${escapar(formatarData(leitor.createdAt))}</td>
            <td>${acaoBotao('remover-leitor', 'Revogar', leitor.userId, 'danger')}</td>
          </tr>`).join('') || '<tr><td colspan="3">Nenhum leitor autorizado.</td></tr>'}</tbody>
      </table>
      ${acaoBotao('fechar-leitores', 'Fechar', gerenciada.id)}`)
    : '';

  return `
    ${renderAviso('A senha IMAP vai cifrada diretamente ao APLICOM Core e nunca é gravada nesta tela nem no banco do CLASSIXMAIL. Somente o dono da conta sincroniza; os leitores autorizados apenas consultam e classificam o acervo.')}
    ${cartao('Conectar conta IMAP', `
      <form class="${visual.stack}" data-action="criar-conta">
        ${campo('provider', 'Provedor', 'text', { obrigatorio: false, valor: 'imap', placeholder: 'imap, gmail, outlook' })}
        ${campo('providerDisplayName', 'Nome exibido do provedor', 'text', { obrigatorio: false, placeholder: 'Conta principal' })}
        ${campo('externalAccountRef', 'Referência externa da conta', 'text', { obrigatorio: false, placeholder: 'vazio usa o usuário IMAP' })}
        ${campo('imapHost', 'Servidor IMAP', 'text', { placeholder: 'imap.empresa.com' })}
        ${campo('imapPort', 'Porta IMAP', 'number', { placeholder: '993' })}
        ${selecao('imapSecure', 'Conexão segura (TLS)', [
          { valor: 'true', rotulo: 'Sim — obrigatório fora de loopback' },
          { valor: 'false', rotulo: 'Não — apenas teste local' },
        ], 'true')}
        ${campo('imapUsername', 'Usuário IMAP', 'text', { autocomplete: 'username', placeholder: 'caixa@empresa.com' })}
        ${campo('mailbox', 'Caixa', 'text', { obrigatorio: false, valor: 'INBOX', placeholder: 'INBOX' })}
        ${campo('password', 'Senha IMAP', 'password', { autocomplete: 'off', placeholder: 'enviada cifrada ao Core' })}
        <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Conectar</button>
      </form>`)}
    ${painelLeitores}
    ${cartao('Contas conectadas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Contas — Nome, Provedor, Usuário, Situação, Última sincronização, Papel, Ações')}</caption>
        <thead><tr><th scope="col">Nome</th><th scope="col">Provedor</th><th scope="col">Usuário</th><th scope="col">Situação</th><th scope="col">Última sincronização</th><th scope="col">Papel</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="7">Nenhuma conta conectada.</td></tr>'}</tbody>
      </table>`)}`;
}

function textoRegras(
  regras: RegrasClassificacao | undefined,
  chave: keyof RegrasClassificacao,
): string {
  return (regras?.[chave] ?? []).join('\n');
}

function resumoRegras(regras: RegrasClassificacao | undefined): string {
  const partes = [
    ['remetentes', 'Remetentes'],
    ['dominios', 'Domínios'],
    ['assuntos', 'Assuntos'],
    ['palavras', 'Palavras'],
  ].map(([chave, rotulo]) => {
    const total = regras?.[chave as keyof RegrasClassificacao]?.length ?? 0;
    return total > 0 ? `${rotulo}: ${total}` : '';
  }).filter(Boolean);
  return partes.join(' · ') || 'Sem regras';
}

function formularioEtiqueta(
  acao: string,
  classificacao: Classificacao | undefined,
  id?: string,
): string {
  const tipo = classificacao?.tipo === 'diversos'
    ? 'diversos'
    : classificacao?.tipo === 'pessoa' ? 'pessoa' : 'fabrica';
  const atributoId = id ? ` data-id="${escapar(id)}"` : '';
  return `
    <form class="${visual.stack}" data-action="${escapar(acao)}"${atributoId}>
      ${selecao('tipo', 'Tipo', [
        { valor: 'fabrica', rotulo: 'Fábrica' },
        { valor: 'pessoa', rotulo: 'Pessoa' },
        ...(classificacao?.tipo === 'diversos'
          ? [{ valor: 'diversos', rotulo: 'Diversos (fallback)' }]
          : []),
      ], tipo)}
      ${campo('nomeCurto', 'Etiqueta curta', 'text', {
        valor: classificacao?.nomeCurto ?? '',
        maxlength: 24,
        placeholder: 'Ex.: Metalúrgica Silva',
      })}
      ${campo('nomeExibicao', 'Nome de exibição', 'text', {
        valor: classificacao?.nomeExibicao ?? '',
        obrigatorio: false,
        placeholder: 'Opcional; usa a etiqueta curta se vazio',
      })}
      ${areaTexto('remetentes', 'Remetentes (um por linha)', {
        valor: textoRegras(classificacao?.regras, 'remetentes'),
        obrigatorio: false,
        placeholder: 'financeiro@fabrica.com',
      })}
      ${areaTexto('dominios', 'Domínios (um por linha)', {
        valor: textoRegras(classificacao?.regras, 'dominios'),
        obrigatorio: false,
        placeholder: 'fabrica.com',
      })}
      ${areaTexto('assuntos', 'Assuntos (um por linha)', {
        valor: textoRegras(classificacao?.regras, 'assuntos'),
        obrigatorio: false,
        placeholder: 'pedido de cotação',
      })}
      ${areaTexto('palavras', 'Palavras (uma por linha)', {
        valor: textoRegras(classificacao?.regras, 'palavras'),
        obrigatorio: false,
        placeholder: 'urgente',
      })}
      ${classificacao ? selecao('ativo', 'Ativa', [
        { valor: 'true', rotulo: 'Sim' },
        { valor: 'false', rotulo: 'Não' },
      ], classificacao.ativo ? 'true' : 'false') : ''}
      <button type="submit" class="${visual.button} ${visual.buttonPrimary}">${escapar(classificacao ? 'Salvar etiqueta' : 'Cadastrar etiqueta')}</button>
      ${classificacao ? acaoBotao('cancelar-edicao-etiqueta', 'Cancelar', id ?? '') : ''}
    </form>`;
}

export function renderEtiquetas(
  classificacoes: Classificacao[],
  classificacaoEditando?: Classificacao | null,
): string {
  const linhas = classificacoes.map((item) => `
    <tr>
      <td>${badge(item.nomeCurto, item.tipo === 'diversos' ? 'warning' : 'neutral')}</td>
      <td>${escapar(rotuloTipoClassificacao(item.tipo))}</td>
      <td>${escapar(item.nomeExibicao)}</td>
      <td>${escapar(resumoRegras(item.regras))}</td>
      <td>${badge(item.ativo ? 'Ativa' : 'Inativa', item.ativo ? 'success' : 'warning')}</td>
      <td>${acaoBotao('editar-etiqueta', 'Editar', item.id)}</td>
    </tr>`).join('');

  return `
    ${renderAviso('A etiqueta é curta, social e editável. A classificação por regras é determinística; o ajuste manual da mensagem sempre prevalece sobre a regra.')}
    ${cartao('Nova etiqueta', formularioEtiqueta('criar-etiqueta', undefined))}
    ${classificacaoEditando
      ? cartao(`Editar etiqueta ${classificacaoEditando.nomeCurto}`,
        formularioEtiqueta('atualizar-etiqueta', classificacaoEditando, classificacaoEditando.id))
      : ''}
    ${cartao('Etiquetas cadastradas', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Etiquetas — Etiqueta, Tipo, Exibição, Regras, Situação, Ações')}</caption>
        <thead><tr><th scope="col">Etiqueta</th><th scope="col">Tipo</th><th scope="col">Exibição</th><th scope="col">Regras</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="6">Nenhuma etiqueta cadastrada.</td></tr>'}</tbody>
      </table>`)}`;
}

export function renderDetalheMensagem(
  registro: MensagemComAnotacao,
  anexos: AnexoResumo[],
  classificacoes: Classificacao[],
): string {
  const { mensagem, anotacao } = registro;
  const destinatarios = mensagem.toAddresses.length
    ? mensagem.toAddresses.join(', ')
    : '—';
  const copias = mensagem.ccAddresses.length
    ? mensagem.ccAddresses.join(', ')
    : '—';
  const palavras = anotacao?.etiqueta ?? '';
  const linhasAnexos = anexos.map((anexo) => `
    <tr>
      <td>${escapar(anexo.filename)}</td>
      <td>${escapar(anexo.contentType)}</td>
      <td>${escapar(formatarTamanho(anexo.sizeBytes))}</td>
      <td>${escapar(anexo.sha256)}</td>
      <td>${acaoBotao('baixar-anexo', 'Baixar', mensagem.id, 'quiet', {
        'attachment-id': anexo.id,
      })}</td>
    </tr>`).join('');
  const corpo = mensagem.bodyText
    ? escapar(mensagem.bodyText).replaceAll('\n', '<br />')
    : '<span class="' + visual.muted + '">Corpo textual não informado na cópia.</span>';

  return `
    ${acaoBotao('voltar-acervo', 'Voltar ao acervo', '', 'quiet')}
    ${cartao(mensagem.subject || '(sem assunto)', `
      <p>${badge(anotacao?.etiqueta ?? '—')} ${anotacao?.etiquetaManual ? badge('Ajuste manual', 'warning') : ''}</p>
      <p class="${visual.muted}">De ${escapar(mensagem.fromName ?? '')} &lt;${escapar(mensagem.fromAddress || '—')}&gt; · Para ${escapar(destinatarios)} · Cc ${escapar(copias)}</p>
      <p class="${visual.muted}">Recebida em ${escapar(formatarData(mensagem.receivedAt ?? mensagem.createdAt))} · Enviada em ${escapar(formatarData(mensagem.sentAt))} · Provedor ${escapar(mensagem.providerDisplayName)}</p>
      <p class="${visual.muted}">ID externo ${escapar(mensagem.externalMessageId)} · SHA-256 ${escapar(mensagem.rawSha256)}</p>
      ${acaoBotao('baixar-eml', 'Baixar cópia .eml', mensagem.id, 'primary')}`)}
    ${cartao('Corpo textual', `
      <p class="${visual.muted}">O HTML original não é renderizado nesta tela. A cópia fiel permanece no .eml.</p>
      <div class="${visual.cardBody}">${corpo}</div>`)}
    ${cartao('Anexos', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Anexos — Arquivo, Tipo, Tamanho, SHA-256, Ações')}</caption>
        <thead><tr><th scope="col">Arquivo</th><th scope="col">Tipo</th><th scope="col">Tamanho</th><th scope="col">SHA-256</th><th scope="col">Ações</th></tr></thead>
        <tbody>${linhasAnexos || '<tr><td colspan="5">Nenhum anexo.</td></tr>'}</tbody>
      </table>`)}
    ${cartao('Ajustar classificação', `
      <form class="${visual.stack}" data-action="anotar-mensagem" data-id="${escapar(mensagem.id)}">
        ${selecao('classificationId', 'Classificação', [
          { valor: '', rotulo: 'Manter a classificação atual' },
          ...classificacoes.filter((item) => item.ativo).map((item) => ({
            valor: item.id,
            rotulo: `${item.nomeCurto} — ${rotuloTipoClassificacao(item.tipo)}`,
          })),
        ], anotacao?.classificationId ?? '')}
        ${campo('etiqueta', 'Etiqueta manual (opcional)', 'text', {
          valor: anotacao?.etiquetaManual ? palavras : '',
          obrigatorio: false,
          maxlength: 24,
          placeholder: 'Sobrescreve a etiqueta da regra',
        })}
        <button type="submit" class="${visual.button} ${visual.buttonPrimary}">Salvar ajuste</button>
      </form>
      <p class="${visual.muted}">Uma etiqueta manual não é sobrescrita quando a classificação é renomeada. Para voltar à regra, escolha uma classificação e deixe a etiqueta manual vazia.</p>`)}`;
}
