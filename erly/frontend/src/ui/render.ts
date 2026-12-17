import { densities, layout, shellRegions, visual } from '@aplicom/vision';
import { APP_ID } from '../config.js';
import type {
  Avaliacao, Conversa, Documento, Mensagem, MetadadoPlanoCota, ModelosPublicados,
  RespostaErly, ResultadoPrivacidade, Template,
} from '../types.js';

/** Aviso permanente: nada aqui gera texto por modelo, envia dado ou inventa fonte. */
export const AVISO_HOMOLOGACAO =
  'ATENÇÃO: ai.completion, embedding.create e moderation.check estão A HOMOLOGAR. '
  + 'As respostas vêm de consulta determinística à documentação oficial, com fonte '
  + 'declarada. Nenhum modelo é usado, nenhuma credencial existe no navegador e '
  + 'nenhum provedor é contatado.';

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
  { id: 'conversa', rotulo: 'Conversa' },
  { id: 'manual', rotulo: 'Manual de uso' },
  { id: 'prompts', rotulo: 'Prompts' },
  { id: 'contexto', rotulo: 'Contexto' },
  { id: 'homologacao', rotulo: 'Homologação' },
] as const;

export type Secao = (typeof SECOES)[number]['id'];

function campo(
  nome: string,
  rotulo: string,
  tipo = 'text',
  opcoes: {
    placeholder?: string; obrigatorio?: boolean; valor?: string;
    autocomplete?: string; inputmode?: string; maxlength?: number;
  } = {},
): string {
  const obrigatorio = opcoes.obrigatorio === false ? '' : ' required';
  const placeholder = opcoes.placeholder
    ? ` placeholder="${escapar(opcoes.placeholder)}"` : '';
  const valor = opcoes.valor ? ` value="${escapar(opcoes.valor)}"` : '';
  const autocomplete = opcoes.autocomplete
    ? ` autocomplete="${escapar(opcoes.autocomplete)}"` : '';
  const inputmode = opcoes.inputmode
    ? ` inputmode="${escapar(opcoes.inputmode)}"` : '';
  const maxlength = opcoes.maxlength
    ? ` maxlength="${opcoes.maxlength}"` : '';
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <input class="${visual.input}" type="${escapar(tipo)}" name="${escapar(nome)}"${obrigatorio}${placeholder}${valor}${autocomplete}${inputmode}${maxlength} />
    </label>`;
}

function areaTexto(nome: string, rotulo: string, placeholder?: string): string {
  const texto = placeholder ? ` placeholder="${escapar(placeholder)}"` : '';
  return `
    <label class="${visual.field}">
      <span class="${visual.label}">${escapar(rotulo)}</span>
      <textarea class="${visual.textarea}" name="${escapar(nome)}"${texto}></textarea>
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
  variante: 'quiet' | 'primary' | 'danger' = 'quiet',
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

export function cartao(titulo: string, corpo: string): string {
  return `
    <section class="${visual.card}">
      <div class="${visual.cardHeader}"><h2 class="${visual.heading}">${escapar(titulo)}</h2></div>
      <div class="${visual.cardBody}">${corpo}</div>
    </section>`;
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
        <h1 class="${visual.heading}">APLICOM ERLy</h1>
        <span class="${visual.muted}">Agente do ecossistema — acesso pelo APLICOM Core</span>
      </header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${blocoHomologacao()}
          ${avisoTela(mensagem)}
          ${cartao('Entrar', `
            <form class="${visual.stack}" data-action="login">
              ${campo('email', 'E-mail', 'email', { placeholder: 'usuario@empresa.com', autocomplete: 'username' })}
              ${campo('password', 'Senha da conta', 'password', { autocomplete: 'current-password' })}
              ${campo('tenantId', 'Identificador da empresa', 'text', { placeholder: 'UUID do tenant', autocomplete: 'off' })}
              ${botao('login', 'Entrar', 'primary')}
            </form>`)}
          <p class="${visual.muted}">Aplicativo público: ${escapar(APP_ID)}. Nenhuma chave de modelo, segredo de provedor ou credencial de mensageria é usada nesta tela.</p>
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM ERLy</footer>
    </div>`;
}

export function renderMfa(mensagem?: AvisoTela): string {
  return `
    <div class="${shellRegions.root} ${densities.confortavel}">
      <header class="${shellRegions.header}">
        <h1 class="${visual.heading}">Verificação em duas etapas</h1>
      </header>
      <main class="${shellRegions.main}">
        <div class="${layout.container}">
          ${blocoHomologacao()}
          ${avisoTela(mensagem)}
          ${cartao('Código de verificação', `
            <form class="${visual.stack}" data-action="mfa">
              ${campo('code', 'Código de 6 dígitos', 'text', {
    placeholder: '000000', autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: 6,
  })}
              ${botao('mfa', 'Confirmar etapa', 'primary')}
            </form>`)}
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM ERLy</footer>
    </div>`;
}

export function renderShell(
  secaoAtual: Secao,
  conteudo: string,
  mensagem?: { tipo: 'erro' | 'aviso'; texto: string },
): string {
  const navegacao = SECOES.map((secao) => {
    const atual = secao.id === secaoAtual ? ' aria-current="page"' : '';
    return `<button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="nav" data-secao="${secao.id}"${atual}>${escapar(secao.rotulo)}</button>`;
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
        <h1 class="${visual.heading}">APLICOM ERLy</h1>
        <button type="button" class="${visual.button} ${visual.buttonQuiet}" data-action="logout">Sair</button>
      </header>
      <nav class="${shellRegions.nav}" aria-label="Seções">${navegacao}</nav>
      <main class="${shellRegions.main}" id="conteudo">
        <div class="${layout.container} ${layout.sections}">
          ${blocoHomologacao()}
          ${aviso}
          ${conteudo}
        </div>
      </main>
      <footer class="${shellRegions.footer}">E R L TECNOLOGIAS — APLICOM ERLy</footer>
    </div>`;
}

const PERGUNTAS_SUGERIDAS = [
  'Como funciona a AIDIA?',
  'O que é o APLICOM Core?',
  'Como funciona o isolamento por tenant?',
  'Quais capacidades estão a homologar?',
  'O que é o APLICOM Vision?',
] as const;

export function renderManual(): string {
  const sugestoes = PERGUNTAS_SUGERIDAS.map((pergunta) =>
    `<li>${escapar(pergunta)}</li>`).join('');
  return `
    ${cartao('Manual de uso vivo', `
      <p class="${visual.muted}">O ERLy conhece o ecossistema e responde por consulta determinística à documentação oficial local. Toda resposta traz a fonte. Se não há fundamento, o agente diz que não encontrou — nunca inventa.</p>
      <ul class="${visual.list}">${sugestoes}</ul>
      <p class="${visual.muted}">Abra a seção Conversa para perguntar. A base de conhecimento cobre a base única, os cinco serviços universais (Core, Back, Vision, Fiscaly e AIDIA), os onze aplicativos do catálogo, homologação, LGPD e validação encadeada.</p>`)}
    ${cartao('Fontes oficiais', `
      <ul class="${visual.list}">
        <li>PROTOCOLO_OPERACIONAL.md — orientação operacional vigente</li>
        <li>GUIA_EXECUCAO.md — execução e cadeia encadeada</li>
        <li>aplicom/README.md — base única @aplicom/base</li>
        <li>aplicom-core/README.md — identidade, execução e auditoria</li>
        <li>aplicom-vision/README.md — layout APLICOM_V1</li>
        <li>aplicom-fiscaly/README.md — norma fiscal: catálogos e validação</li>
        <li>aplicom-back/README.md — padrão APLICOM_DADOS_V1</li>
        <li>aplicom-aidia/README.md — planos, cotas e custo não informado pelo Core</li>
      </ul>`)}
    ${blocoHomologacao()}`;
}

export interface DadosConversa {
  conversas: Conversa[];
  conversaSelecionada: Conversa | null;
  historico: Mensagem[];
  resposta: RespostaErly | null;
  avaliacoes: Avaliacao[];
  documentos?: Documento[];
}

function linhasHistorico(mensagens: Mensagem[]): string {
  return mensagens.map((mensagem) => {
    const autor = mensagem.role === 'user' ? 'Você' : 'ERLy';
    const fonte = mensagem.role === 'assistant' ? ` · origem: ${mensagem.origem}` : '';
    const rastro = mensagem.traceId ? ` · rastro: ${mensagem.traceId}` : '';
    return `
      <tr>
        <td>${escapar(autor)}</td>
        <td>${escapar(mensagem.content)}</td>
        <td>${escapar(`${fonte}${rastro}`.trim() || '—')}</td>
      </tr>`;
  }).join('') || '<tr><td colspan="3">Nenhuma mensagem nesta conversa.</td></tr>';
}

export function renderConversa(dados: DadosConversa): string {
  const lista = dados.conversas.map((conversa) => {
    const selecionada = dados.conversaSelecionada?.id === conversa.id;
    return `<tr>
      <td>${escapar(conversa.titulo)}</td>
      <td>${badge(conversa.status, conversa.status === 'aberta' ? 'success' : 'neutral')}</td>
      <td>${escapar(conversa.retentionDays)} dia(s)</td>
      <td>${acaoBotao('selecionar-conversa', selecionada ? 'Selecionada' : 'Abrir', conversa.id)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="4">Nenhuma conversa aberta.</td></tr>';

  const resposta = dados.resposta
    ? cartao('Última resposta do manual', `
      <p>${escapar(dados.resposta.resposta.texto)}</p>
      <p class="${visual.muted}">Mensagem: ${escapar(dados.resposta.resposta.mensagem_id)} · modo: ${escapar(dados.resposta.resposta.modo)} · situação: ${escapar(dados.resposta.resposta.situacao)} · rastro: ${escapar(dados.resposta.trace_id)}</p>
      <p class="${visual.muted}">Fontes: ${escapar(dados.resposta.resposta.fontes.join(' · ') || (
  dados.resposta.resposta.situacao === 'bloqueado_pela_politica'
    ? 'nenhuma — saída bloqueada antes da exibição'
    : 'nenhuma'))}</p>
      ${dados.resposta.contexto.length > 0
    ? `<p class="${visual.muted}">Contexto do tenant: ${escapar(dados.resposta.contexto
      .map((item) => `${item.origem} (${item.trecho})`).join(' · '))}</p>`
    : ''}
      <p>${badge('ai.completion — a homologar', 'warning')}</p>`)
    : '';

  const avaliacoes = dados.avaliacoes.length
    ? cartao('Avaliações registradas', `
      <ul class="${visual.list}">${dados.avaliacoes.map((item) =>
    `<li>Nota ${escapar(item.nota)} · ${escapar(item.motivo)} · correção: ${escapar(item.correcao || '—')}</li>`).join('')}</ul>`)
    : '';

  const selecaoContexto = (dados.documentos ?? []).map((documento) => `
        <label class="${visual.field}">
          <input class="${visual.input}" type="checkbox" name="documento_ids" value="${escapar(documento.id)}" />
          <span class="${visual.muted}">${escapar(documento.titulo)} — ${escapar(documento.origem)}: ${escapar(documento.trecho)}</span>
        </label>`).join('');
  const conversa = dados.conversaSelecionada;
  const area = conversa
    ? `
      ${cartao(`Conversa — ${conversa.titulo}`, `
        <p class="${visual.muted}">Retenção: ${escapar(conversa.retentionDays)} dia(s). O histórico é filtrado pela política de retenção no backend.</p>
        <table class="${visual.table}">
          <caption class="${visual.muted}">${escapar('Histórico da conversa — Autor, Conteúdo, Origem / rastro')}</caption>
          <thead><tr><th scope="col">Autor</th><th scope="col">Conteúdo</th><th scope="col">Origem / rastro</th></tr></thead>
          <tbody>${linhasHistorico(dados.historico)}</tbody>
        </table>`)}
      ${cartao('Perguntar ao ERLy', `
        <form class="${visual.stack}" data-action="enviar-mensagem">
          ${areaTexto('conteudo', 'Sua pergunta', 'Ex.: Como funciona a AIDIA?')}
          ${selecaoContexto
    ? `<span class="${visual.muted}">Contexto autorizado do tenant (opcional):</span>${selecaoContexto}`
    : ''}
          ${botao('enviar-mensagem', 'Consultar documentação oficial', 'primary')}
        </form>
        <form class="${visual.stack}" data-action="avaliar">
          ${campo('messageId', 'ID da mensagem avaliada', 'text', {
    placeholder: 'UUID da resposta',
    valor: dados.resposta?.resposta.mensagem_id,
  })}
          ${campo('nota', 'Nota (1 a 5)', 'text', { placeholder: '4' })}
          ${campo('motivo', 'Motivo da avaliação')}
          ${campo('correcao', 'Correção sugerida', 'text', { obrigatorio: false })}
          ${botao('avaliar', 'Registrar avaliação')}
        </form>
        <form class="${visual.stack}" data-action="relatorio">
          ${campo('recipient', 'Destinatário do relatório', 'email', { placeholder: 'usuario@empresa.com' })}
          ${campo('subject', 'Assunto', 'text', { placeholder: 'Relatório de avaliação' })}
          ${botao('relatorio', 'Enviar relatório via email.send')}
        </form>`)}
      ${resposta}
      ${avaliacoes}`
    : renderAviso('Selecione ou crie uma conversa para começar.');

  return `
    ${cartao('Sessões de conversa', `
      <form class="${visual.stack}" data-action="criar-conversa">
        ${campo('titulo', 'Título da conversa', 'text', { placeholder: 'Dúvida sobre o ecossistema' })}
        ${botao('criar-conversa', 'Nova conversa', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Sessões de conversa — Título, Situação, Retenção, Ação')}</caption>
        <thead><tr><th scope="col">Título</th><th scope="col">Situação</th><th scope="col">Retenção</th><th scope="col">Ação</th></tr></thead>
        <tbody>${lista}</tbody>
      </table>`)}
    ${area}
    ${blocoHomologacao()}`;
}

export function renderPrompts(templates: Template[]): string {
  const linhas = templates.map((template) => `
    <tr>
      <td>${escapar(template.code)}</td>
      <td>${escapar(template.version)}</td>
      <td>${escapar(template.body)}</td>
      <td>${escapar(template.variables.join(', ') || 'nenhuma')}</td>
      <td>${badge(template.status, template.status === 'aprovado' ? 'success' : 'warning')}</td>
      <td>${template.status === 'aprovado' ? '—' : acaoBotao('aprovar-template', 'Aprovar', template.id)}</td>
    </tr>`).join('') || '<tr><td colspan="6">Nenhum template cadastrado.</td></tr>';

  return `
    ${cartao('Templates versionados', `
      <p class="${visual.muted}">O corpo só pode usar variáveis declaradas. Texto com o que parece ser credencial é recusado no backend antes de gravar.</p>
      <form class="${visual.stack}" data-action="criar-template">
        ${campo('code', 'Código', 'text', { placeholder: 'SAUDACAO' })}
        ${campo('version', 'Versão', 'text', { placeholder: '1' })}
        ${areaTexto('body', 'Corpo do template', 'Olá, {{nome}}!')}
        ${campo('variables', 'Variáveis (separadas por vírgula)', 'text', { placeholder: 'nome' })}
        ${botao('criar-template', 'Cadastrar template', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Templates versionados — Código, Versão, Corpo, Variáveis, Situação, Ação')}</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Versão</th><th scope="col">Corpo</th><th scope="col">Variáveis</th><th scope="col">Situação</th><th scope="col">Ação</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${blocoHomologacao()}`;
}

export function renderContexto(
  documentos: Documento[],
  exportacao?: ResultadoPrivacidade | null,
): string {
  const linhas = documentos.map((documento) => `
    <tr>
      <td>${escapar(documento.titulo)}</td>
      <td>${escapar(documento.trecho)}</td>
      <td>${escapar(documento.origem)}</td>
    </tr>`).join('') || '<tr><td colspan="3">Nenhum documento cadastrado.</td></tr>';

  return `
    ${cartao('Documentos do tenant', `
      <p class="${visual.muted}">A seleção de contexto é filtrada por tenant no backend. Documento alheio é recusado antes de qualquer mensagem ser gravada.</p>
      <form class="${visual.stack}" data-action="criar-documento">
        ${campo('titulo', 'Título', 'text', { placeholder: 'Guia interno' })}
        ${areaTexto('trecho', 'Trecho autorizado')}
        ${campo('origem', 'Origem', 'text', { placeholder: 'documentacao-oficial' })}
        ${botao('criar-documento', 'Cadastrar documento', 'primary')}
      </form>
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Documentos do tenant — Título, Trecho, Origem')}</caption>
        <thead><tr><th scope="col">Título</th><th scope="col">Trecho</th><th scope="col">Origem</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>`)}
    ${cartao('Privacidade (LGPD)', `
      <form class="${visual.inline}" data-action="privacidade" data-tipo="exportar">
        ${botao('privacidade', 'Exportar meus dados', 'quiet')}
      </form>
      <form class="${visual.inline}" data-action="privacidade" data-tipo="anonimizar">
        ${botao('privacidade', 'Anonimizar meus dados', 'quiet')}
      </form>
      <form class="${visual.inline}" data-action="privacidade" data-tipo="excluir">
        ${botao('privacidade', 'Excluir minhas conversas', 'danger')}
      </form>
      ${exportacao?.dados
    ? `<p class="${visual.muted}">Exportação: ${escapar(exportacao.registros)} conversa(s), ${escapar(exportacao.dados.mensagens.length)} mensagem(ns), ${escapar(exportacao.dados.avaliacoes.length)} avaliação(ões).</p>
           <div class="${visual.muted}">${escapar(JSON.stringify(exportacao.dados, null, 2))}</div>`
    : ''}`)}
    ${blocoHomologacao()}`;
}

export function renderHomologacao(
  modelos: ModelosPublicados | null,
  metadado?: MetadadoPlanoCota | null,
): string {
  const situacao = modelos
    ? cartao('Modelos publicados', `
      <p class="${visual.muted}">${escapar(modelos.motivo)}</p>
      <p>${badge(modelos.situacao, 'warning')} · total: ${escapar(modelos.modelos.length)}</p>`)
    : '';
  const metadadoCartao = metadado
    ? cartao('Metadado de plano e cota (AIDIA)', `
      <p class="${visual.muted}">${escapar(metadado.motivo)}</p>
      <p>${badge(metadado.situacao, 'warning')} · plano: ${escapar(metadado.plano ?? 'não informado')} · cota: ${escapar(metadado.cota ?? 'não informada')}</p>
      <p class="${visual.muted}">Fontes: ${escapar(metadado.fontes.join(' · '))}</p>`)
    : '';

  return `
    ${situacao}
    ${metadadoCartao}
    ${cartao('Situação das capacidades', `
      <table class="${visual.table}">
        <caption class="${visual.muted}">${escapar('Situação das capacidades — Capacidade, Uso previsto, Situação, Bloqueio')}</caption>
        <thead><tr><th scope="col">Capacidade</th><th scope="col">Uso previsto no ERLy</th><th scope="col">Situação</th><th scope="col">Bloqueio</th></tr></thead>
        <tbody>
          <tr>
            <td>ai.completion</td><td>Geração de respostas</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>${acaoBotao('testar-capacidade', 'Testar bloqueio', 'ai.completion', 'danger')}</td>
          </tr>
          <tr>
            <td>embedding.create</td><td>Indexação e busca semântica</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>${acaoBotao('testar-capacidade', 'Testar bloqueio', 'embedding.create', 'danger')}</td>
          </tr>
          <tr>
            <td>moderation.check</td><td>Verificação externa de conteúdo</td>
            <td>${badge('A HOMOLOGAR', 'warning')}</td>
            <td>${acaoBotao('testar-capacidade', 'Testar bloqueio', 'moderation.check', 'danger')}</td>
          </tr>
          <tr>
            <td>email.send</td><td>Relatório de avaliação</td>
            <td>${badge('Executável — demo determinística', 'success')}</td>
            <td>executionId e rastro registrados; não é envio real.</td>
          </tr>
        </tbody>
      </table>
      <p class="${visual.muted}">O bloqueio das três capacidades acontece antes de ler corpo, autenticar, chamar o Core, registrar execução ou mudar estado.</p>`)}
    ${blocoHomologacao()}`;
}
