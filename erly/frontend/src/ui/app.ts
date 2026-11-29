import { criarClienteErly, type ClienteErly } from '../api/erly.js';
import { ApiError } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig } from '../config.js';
import type {
  Avaliacao, Conversa, Documento, Mensagem, MetadadoPlanoCota, ModelosPublicados,
  RespostaErly, ResultadoPrivacidade, Template,
} from '../types.js';
import {
  renderAviso, renderConversa, renderContexto, renderErro, renderHomologacao,
  renderLogin, renderManual, renderMfa, renderPrompts, renderShell,
  type Secao,
} from './render.js';

interface Servicos {
  coreAuth: CoreAuth;
  cliente: (token: string) => ClienteErly;
  sessao: ArmazenamentoToken;
}

interface Estado {
  token: string | null;
  tokenPendente: string | null;
  secao: Secao;
  conversas: Conversa[];
  conversaSelecionada: Conversa | null;
  historico: Mensagem[];
  resposta: RespostaErly | null;
  avaliacoes: Avaliacao[];
  documentos: Documento[];
  templates: Template[];
  modelos: ModelosPublicados | null;
  metadado: MetadadoPlanoCota | null;
  exportacao: ResultadoPrivacidade | null;
  aviso: { tipo: 'erro' | 'aviso'; texto: string } | null;
}

function texto(dados: FormData, nome: string): string {
  const valor = dados.get(nome);
  return typeof valor === 'string' ? valor.trim() : '';
}

function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ApiError) return erro.message;
  if (erro instanceof Error && erro.message) return erro.message;
  return 'Não foi possível concluir a solicitação.';
}

/** A interface apenas apresenta e envia dados. Toda regra fica no backend. */
export function criarApp(
  raiz: HTMLElement,
  servicos?: Partial<Servicos>,
) {
  const config = lerConfig();
  const coreAuth = servicos?.coreAuth ?? criarCoreAuth(config.coreUrl);
  const cliente = servicos?.cliente
    ?? ((token: string) => criarClienteErly(config.erlyUrl, token));
  const sessao = servicos?.sessao ?? armazenamentoSessao();

  const estado: Estado = {
    token: sessao.obter(),
    tokenPendente: null,
    secao: 'conversa',
    conversas: [],
    conversaSelecionada: null,
    historico: [],
    resposta: null,
    avaliacoes: [],
    documentos: [],
    templates: [],
    modelos: null,
    metadado: null,
    exportacao: null,
    aviso: null,
  };

  function restaurarFoco(anterior: HTMLElement | null): void {
    const alerta = raiz.querySelector<HTMLElement>('[role="alert"]');
    let equivalente: HTMLElement | null = null;
    if (anterior && !alerta) {
      const partes = ['data-action', 'data-id', 'data-secao', 'data-tipo']
        .map((atributo) => {
          const valor = anterior.getAttribute(atributo);
          return valor ? '[' + atributo + '="' + valor.replace(/"/g, '\\"') + '"]' : '';
        })
        .filter(Boolean);
      if (partes.length) equivalente = raiz.querySelector<HTMLElement>(partes.join(''));
    }
    const destino = alerta ?? equivalente ?? (anterior ? raiz.querySelector<HTMLElement>('h1') : null);
    if (!destino) return;
    destino.setAttribute('tabindex', '-1');
    destino.focus();
  }

  function pintar(conteudo: string): void {
    const anterior = raiz.contains(document.activeElement)
      ? document.activeElement as HTMLElement
      : null;
    raiz.innerHTML = estado.token
      ? renderShell(estado.secao, conteudo, estado.aviso ?? undefined)
      : estado.tokenPendente
        ? renderMfa(estado.aviso ?? undefined)
        : renderLogin(estado.aviso ?? undefined);
    restaurarFoco(anterior);
  }

  function avisar(textoAviso: string, tipo: 'erro' | 'aviso' = 'aviso'): void {
    estado.aviso = { tipo, texto: textoAviso };
  }

  function sessaoExpirada(): boolean {
    if (!estado.token) return false;
    sessao.limpar();
    estado.token = null;
    estado.tokenPendente = null;
    estado.conversaSelecionada = null;
    estado.resposta = null;
    avisar('Sua sessão expirou. Entre novamente pelo APLICOM Core.', 'erro');
    pintar('');
    return true;
  }

  async function carregarSecao(): Promise<void> {
    if (!estado.token) {
      pintar('');
      return;
    }
    const api = cliente(estado.token);
    try {
      if (estado.secao === 'conversa') {
        const [conversas, documentos] = await Promise.all([
          api.listarConversas(), api.listarDocumentos(),
        ]);
        estado.conversas = conversas;
        estado.documentos = documentos;
        const selecionada = estado.conversas.find((item) =>
          item.id === estado.conversaSelecionada?.id);
        estado.conversaSelecionada = selecionada ?? estado.conversas[0] ?? null;
        if (selecionada) {
          estado.historico = await api.historico(selecionada.id);
          estado.avaliacoes = await api.listarAvaliacoes(selecionada.id);
        } else {
          estado.historico = [];
          estado.avaliacoes = [];
          estado.resposta = null;
        }
        pintar(renderConversa({
          conversas: estado.conversas,
          conversaSelecionada: estado.conversaSelecionada,
          historico: estado.historico,
          resposta: estado.resposta,
          avaliacoes: estado.avaliacoes,
          documentos: estado.documentos,
        }));
      } else if (estado.secao === 'manual') {
        pintar(renderManual());
      } else if (estado.secao === 'prompts') {
        estado.templates = await api.listarTemplates();
        pintar(renderPrompts(estado.templates));
      } else if (estado.secao === 'contexto') {
        estado.documentos = await api.listarDocumentos();
        pintar(renderContexto(estado.documentos, estado.exportacao));
      } else {
        const [modelos, metadado] = await Promise.all([
          api.modelos(), api.metadadoPlanoCota(),
        ]);
        estado.modelos = modelos;
        estado.metadado = metadado;
        pintar(renderHomologacao(estado.modelos, estado.metadado));
      }
    } catch (erro) {
      if (erro instanceof ApiError && erro.status === 401 && sessaoExpirada()) return;
      avisar(mensagemDoErro(erro), 'erro');
      pintar(estado.secao === 'manual' ? renderManual() : '');
    }
  }

  async function tratarFormulario(formulario: HTMLFormElement): Promise<void> {
    const dados = new FormData(formulario);
    const acao = formulario.querySelector<HTMLElement>('[data-action]')?.dataset.action
      ?? formulario.dataset.action ?? '';
    if (acao === 'login') {
      try {
        const resultado = await coreAuth.entrar(
          texto(dados, 'email'), texto(dados, 'password'), texto(dados, 'tenantId'),
        );
        if (resultado.mfaRequerido) {
          estado.tokenPendente = resultado.token;
          pintar('');
        } else {
          estado.token = resultado.token;
          sessao.salvar(resultado.token);
          estado.aviso = null;
          await carregarSecao();
        }
      } catch (erro) {
        avisar(mensagemDoErro(erro), 'erro');
        pintar('');
      }
      return;
    }

    if (acao === 'mfa') {
      if (!estado.tokenPendente) return;
      try {
        const token = await coreAuth.verificarMfa(
          estado.tokenPendente, texto(dados, 'code'),
        );
        estado.token = token;
        estado.tokenPendente = null;
        sessao.salvar(token);
        estado.aviso = null;
        await carregarSecao();
      } catch (erro) {
        avisar(mensagemDoErro(erro), 'erro');
        pintar('');
      }
      return;
    }

    if (!estado.token) return;
    const api = cliente(estado.token);
    try {
      if (acao === 'criar-conversa') {
        await api.criarConversa(texto(dados, 'titulo'));
      } else if (acao === 'enviar-mensagem' && estado.conversaSelecionada) {
        estado.resposta = await api.enviarMensagem(estado.conversaSelecionada.id, {
          conteudo: texto(dados, 'conteudo'),
          documentoIds: dados.getAll('documento_ids')
            .filter((valor): valor is string => typeof valor === 'string'),
        });
        avisar(estado.resposta.resposta.situacao === 'bloqueado_pela_politica'
          ? 'Resposta bloqueada pela política local: nenhuma fonte é apresentada.'
          : 'Resposta consultada na documentação oficial. Fonte declarada no card abaixo.');
      } else if (acao === 'avaliar' && estado.conversaSelecionada) {
        await api.registrarAvaliacao({
          messageId: texto(dados, 'messageId'),
          nota: Number(texto(dados, 'nota')),
          motivo: texto(dados, 'motivo'),
          correcao: texto(dados, 'correcao'),
        });
        avisar('Avaliação registrada para revisão humana.');
      } else if (acao === 'relatorio' && estado.conversaSelecionada) {
        const chave = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-relatorio`;
        await api.relatorio({
          conversationId: estado.conversaSelecionada.id,
          recipient: texto(dados, 'recipient'),
          subject: texto(dados, 'subject'),
          message: 'Relatório de avaliação do agente ERLy.',
          idempotencyKey: chave,
        });
        avisar('Relatório enviado ao Core via email.send (demo determinística).');
      } else if (acao === 'criar-template') {
        await api.criarTemplate({
          code: texto(dados, 'code').toUpperCase(),
          version: Number(texto(dados, 'version')),
          body: texto(dados, 'body'),
          variables: texto(dados, 'variables').split(',').map((item) => item.trim())
            .filter((item) => item.length > 0),
        });
      } else if (acao === 'criar-documento') {
        await api.criarDocumento({
          titulo: texto(dados, 'titulo'),
          trecho: texto(dados, 'trecho'),
          origem: texto(dados, 'origem'),
        });
      } else if (acao === 'privacidade') {
        const tipo = formulario.dataset.tipo;
        if (tipo === 'anonimizar' || tipo === 'excluir' || tipo === 'exportar') {
          const resultado = await api.privacidade(tipo);
          estado.exportacao = tipo === 'exportar' ? resultado : null;
          if (tipo !== 'exportar') {
            estado.conversaSelecionada = null;
            estado.resposta = null;
          }
          avisar(tipo === 'exportar'
            ? `Exportação concluída: ${resultado.registros} conversa(s).`
            : `Solicitação de ${tipo} concluída e registrada.`);
        }
      }
      await carregarSecao();
    } catch (erro) {
      if (erro instanceof ApiError && erro.status === 401 && sessaoExpirada()) return;
      avisar(mensagemDoErro(erro), 'erro');
      await carregarSecao();
    }
  }

  async function tratarClique(botao: HTMLButtonElement): Promise<void> {
    const acao = botao.dataset.action ?? '';
    if (acao === 'nav') {
      const secao = botao.dataset.secao;
      if (secao === 'conversa' || secao === 'manual' || secao === 'prompts'
        || secao === 'contexto' || secao === 'homologacao') {
        estado.secao = secao;
        estado.aviso = null;
        await carregarSecao();
      }
      return;
    }
    if (acao === 'logout') {
      if (estado.token) {
        try {
          await coreAuth.sair(estado.token);
        } catch {
          // A sessão local é encerrada mesmo se o Core não responder.
        }
      }
      sessao.limpar();
      estado.token = null;
      estado.conversaSelecionada = null;
      estado.resposta = null;
      estado.aviso = null;
      pintar('');
      return;
    }
    if (!estado.token) return;
    const api = cliente(estado.token);

    if (acao === 'selecionar-conversa') {
      const id = botao.dataset.id ?? '';
      estado.conversaSelecionada = estado.conversas.find((item) => item.id === id) ?? null;
      estado.resposta = null;
      await carregarSecao();
      return;
    }
    if (acao === 'aprovar-template') {
      try {
        await api.aprovarTemplate(botao.dataset.id ?? '');
        avisar('Template aprovado e disponível para uso.');
      } catch (erro) {
        avisar(mensagemDoErro(erro), 'erro');
      }
      await carregarSecao();
      return;
    }
    if (acao === 'testar-capacidade') {
      const codigo = botao.dataset.id ?? '';
      try {
        await api.tentarCapacidade(codigo);
        avisar(`A capacidade ${codigo} não foi bloqueada. Isso não deveria acontecer.`, 'erro');
      } catch (erro) {
        if (erro instanceof ApiError && erro.status === 403
          && erro.code === 'CAPABILITY_NOT_PUBLISHED') {
          avisar(`Bloqueio confirmado antes de corpo, Core, execução e estado: ${codigo}.`);
        } else {
          avisar(mensagemDoErro(erro), 'erro');
        }
      }
      await carregarSecao();
    }
  }

  return {
    async iniciar(): Promise<void> {
      raiz.addEventListener('submit', (evento) => {
        const alvo = evento.target;
        if (alvo instanceof HTMLFormElement) {
          evento.preventDefault();
          void tratarFormulario(alvo);
        }
      });
      raiz.addEventListener('click', (evento) => {
        const alvo = evento.target;
        if (alvo instanceof HTMLElement) {
          const botao = alvo.closest('button');
          if (botao instanceof HTMLButtonElement) void tratarClique(botao);
        }
      });
      if (estado.token) await carregarSecao();
      else pintar('');
    },
  };
}

/** Reexportado para testes de fronteira conferirem o aviso sem depender do DOM. */
export { renderAviso, renderErro };
