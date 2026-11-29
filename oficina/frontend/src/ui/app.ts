import {
  criarClienteOficina, type ClienteOficina,
} from '../api/oficina.js';
import { ApiError, type FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Agendamento, Box, Contadores, EventoOrdem, Inspecao, ItemOrdem,
  OrdemServico, Peca, Placa, PreferenciaVisual, ResultadoAviso, Veiculo,
} from '../types.js';
import { centavosDe, ordemEstaAberta, quantidadeDe, textoDe } from './format.js';
import { normalizarPlaca } from './placas.js';
import {
  AVISO_FINAL, renderAgenda, renderAviso, renderErro, renderHomologacao,
  renderLogin, renderMfa, renderOrdens, renderShell, renderVeiculos,
  renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'veiculos' | 'ordens' | 'agenda' | 'homologacao';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  contadores?: Contadores;
  veiculos?: Veiculo[];
  veiculoSelecionado?: Veiculo;
  placas?: Placa[];
  busca?: string;
  ordens?: OrdemServico[];
  ordemSelecionada?: OrdemServico;
  itens?: ItemOrdem[];
  inspecoes?: Inspecao[];
  eventos?: EventoOrdem[];
  aviso?: ResultadoAviso;
  boxes?: Box[];
  agendamentos?: Agendamento[];
  pecas?: Peca[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteOficina | null;
  veiculoId: string | null;
  ordemId: string | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (oficinaUrl: string, token: string) => ClienteOficina;
  fetchImpl?: FetchImpl;
}

export interface Aplicacao {
  iniciar(): void;
}

/** Nenhum detalhe técnico de fornecedor aparece na tela em caso de bloqueio. */
function mensagemDeBloqueio(
  erro: unknown,
  capacidade: string,
  efeito: string,
): string | null {
  if (erro instanceof ApiError
    && erro.status === 403
    && erro.code === 'CAPABILITY_NOT_PUBLISHED') {
    return `Ação bloqueada com segurança: a capacidade ${capacidade} ainda não está publicada. ${efeito}`;
  }
  return null;
}

function ehConflitoDeAgenda(erro: unknown): boolean {
  return erro instanceof ApiError && erro.code === 'SCHEDULE_CONFLICT';
}

const MENSAGENS_ERRO: Record<string, string> = {
  PLATE_CONFLICT: 'Esta placa já está registrada. Nada foi alterado.',
  SCHEDULE_CONFLICT: 'Horário indisponível para este box e equipe. Nada foi alterado.',
  ESTOQUE_INSUFICIENTE: 'Não há estoque suficiente. Nada foi alterado.',
  BUDGET_NOT_APPROVED: 'O orçamento ainda não foi aprovado. Nada foi alterado.',
  PLATE_NOT_VALID: 'A placa informada é inválida. Nada foi alterado.',
  CODE_CONFLICT: 'Este código já está registrado. Nada foi alterado.',
  INVALID_STATE: 'A operação não é permitida no estado atual do registro.',
  NOT_FOUND: 'Registro não encontrado. Nada foi alterado.',
  INVALID_REQUEST: 'Dados inválidos. Confira os campos informados; nada foi alterado.',
  UNAUTHORIZED: 'Sua sessão expirou. Entre novamente para continuar.',
  CONNECTOR_UNAVAILABLE: 'O serviço está temporariamente indisponível. Nada foi alterado.',
};

function textoDeErro(erro: unknown): string {
  if (erro instanceof ApiError) {
    return MENSAGENS_ERRO[erro.code] ?? 'Não foi possível concluir a solicitação. Nada foi alterado.';
  }
  return 'Não foi possível concluir a solicitação. Nada foi alterado.';
}

function campos(formulario: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(formulario).entries()].map(([chave, valor]) => [chave, String(valor)]),
  );
}

function vazio<T>(valor: readonly T[] | undefined): T[] {
  return valor ? [...valor] : [];
}

export function criarApp(
  root: HTMLElement,
  dependencias: Dependencias = {},
): Aplicacao {
  const configuracao = dependencias.configuracao ?? lerConfig();
  const armazenamento = dependencias.armazenamento ?? armazenamentoSessao();
  const coreAuth = dependencias.coreAuth
    ?? criarCoreAuth(configuracao.coreUrl, dependencias.fetchImpl);
  const clienteFactory = dependencias.clienteFactory
    ?? ((url: string, token: string) =>
      criarClienteOficina(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'visao-geral',
    tokenPendente: null,
    cliente: null,
    veiculoId: null,
    ordemId: null,
    dados: {},
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'visao-geral':
        return renderVisaoGeral(estado.dados.contadores ?? {
          veiculos: 0, ordensAbertas: 0, agendamentos: 0, pecasSaldoBaixo: 0,
        });
      case 'veiculos':
        return renderVeiculos(
          vazio(estado.dados.veiculos),
          estado.dados.veiculoSelecionado,
          vazio(estado.dados.placas),
          estado.dados.busca ?? '',
        );
      case 'ordens':
        return renderOrdens(
          vazio(estado.dados.ordens),
          estado.dados.ordemSelecionada,
          vazio(estado.dados.itens),
          vazio(estado.dados.inspecoes),
          vazio(estado.dados.eventos),
          estado.dados.aviso,
        );
      case 'agenda':
        return renderAgenda(
          vazio(estado.dados.boxes),
          vazio(estado.dados.agendamentos),
        );
      case 'homologacao':
        return renderHomologacao();
    }
  }

  function aplicarAtributosVisuais(): void {
    const casca = root.firstElementChild;
    if (!casca) return;
    if (estado.preferenciaVisual?.ambiente) {
      casca.setAttribute('data-apc-ambiente', estado.preferenciaVisual.ambiente);
      casca.setAttribute('data-apc-modo', estado.preferenciaVisual.modo);
    } else {
      casca.removeAttribute('data-apc-ambiente');
      casca.removeAttribute('data-apc-modo');
    }
    const ambiente = root.querySelector<HTMLSelectElement>('select[name="ambiente"]');
    if (ambiente) ambiente.value = estado.preferenciaVisual?.ambiente ?? '';
    const modo = root.querySelector<HTMLSelectElement>('select[name="modo"]');
    if (modo) modo.value = estado.preferenciaVisual?.modo ?? 'claro';
  }

  function restaurarFoco(anterior: HTMLElement | null): void {
    const alerta = root.querySelector<HTMLElement>('[role="alert"]');
    let equivalente: HTMLElement | null = null;
    if (anterior && !alerta) {
      const partes = ['data-action', 'data-id', 'data-secao']
        .map((atributo) => {
          const valor = anterior.getAttribute(atributo);
          return valor ? '[' + atributo + '="' + valor.replace(/"/g, '\\"') + '"]' : '';
        })
        .filter(Boolean);
      if (partes.length) equivalente = root.querySelector<HTMLElement>(partes.join(''));
    }
    const destino = alerta ?? equivalente ?? (anterior ? root.querySelector<HTMLElement>('h1') : null);
    if (!destino) return;
    destino.setAttribute('tabindex', '-1');
    destino.focus();
  }

  function desenhar(): void {
    const anterior = root.contains(document.activeElement)
      ? document.activeElement as HTMLElement
      : null;
    root.innerHTML = estado.vista === 'login'
      ? renderLogin(estado.mensagem)
      : estado.vista === 'mfa'
        ? renderMfa(estado.mensagem)
        : renderShell(
          estado.secao, conteudo(), estado.mensagem,
          estado.preferenciaVisual ?? undefined,
        );
    aplicarAtributosVisuais();
    restaurarFoco(anterior);
  }

  async function carregar(secao: Secao): Promise<void> {
    const cliente = estado.cliente;
    if (!cliente) return;

    switch (secao) {
      case 'visao-geral': {
        const [veiculos, ordens, agendamentos, pecas] = await Promise.all([
          cliente.listarVeiculos(),
          cliente.listarOrdens(),
          cliente.listarAgendamentos(),
          cliente.listarPecas(),
        ]);
        estado.dados.veiculos = veiculos;
        estado.dados.ordens = ordens;
        estado.dados.agendamentos = agendamentos;
        estado.dados.pecas = pecas;
        estado.dados.contadores = {
          veiculos: veiculos.length,
          ordensAbertas: ordens.filter((ordem) => ordemEstaAberta(ordem.status)).length,
          agendamentos: agendamentos.length,
          pecasSaldoBaixo: pecas.filter((peca) =>
            peca.quantityOnHand <= (peca.minQuantity ?? 0)).length,
        };
        break;
      }
      case 'veiculos': {
        const busca = estado.dados.busca ?? '';
        const veiculos = await cliente.listarVeiculos(busca || undefined);
        estado.dados.veiculos = veiculos;
        const selecionado = estado.veiculoId
          ? veiculos.find((veiculo) => veiculo.id === estado.veiculoId)
          : undefined;
        estado.dados.veiculoSelecionado = selecionado;
        estado.dados.placas = selecionado
          ? await cliente.listarPlacas(selecionado.id)
          : [];
        break;
      }
      case 'ordens': {
        const ordens = await cliente.listarOrdens();
        estado.dados.ordens = ordens;
        if (estado.ordemId) {
          const [ordem, eventos] = await Promise.all([
            cliente.buscarOrdem(estado.ordemId),
            cliente.listarEventos(estado.ordemId),
          ]);
          estado.dados.ordemSelecionada = ordem;
          estado.dados.itens = await cliente.listarItens(estado.ordemId);
          estado.dados.inspecoes = await cliente.listarInspecoes(estado.ordemId);
          estado.dados.eventos = eventos;
        }
        break;
      }
      case 'agenda': {
        const [boxes, agendamentos] = await Promise.all([
          cliente.listarBoxes(),
          cliente.listarAgendamentos(),
        ]);
        estado.dados.boxes = boxes;
        estado.dados.agendamentos = agendamentos;
        break;
      }
      case 'homologacao':
        break;
    }
  }

  async function recarregar(mensagem?: Mensagem): Promise<void> {
    estado.mensagem = undefined;
    try {
      await carregar(estado.secao);
      estado.mensagem = mensagem;
    } catch (erro) {
      estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
    }
    desenhar();
  }

  async function carregarVisual(): Promise<void> {
    if (!estado.cliente) return;
    estado.preferenciaVisual = await estado.cliente.visualPreferences();
  }

  async function entrar(token: string): Promise<void> {
    armazenamento.salvar(token);
    estado.cliente = clienteFactory(configuracao.oficinaUrl, token);
    estado.tokenPendente = null;
    estado.vista = 'app';
    estado.secao = 'visao-geral';
    estado.veiculoId = null;
    estado.ordemId = null;
    estado.dados = {};
    await carregarVisual();
    await recarregar();
  }

  function avisar(mensagem: string): Promise<void> {
    return recarregar({ tipo: 'aviso', texto: `${mensagem}${AVISO_FINAL}` });
  }

  async function tentarCapacidadeBloqueada(
    acao: () => Promise<unknown>,
    capacidade: string,
    efeito: string,
  ): Promise<void> {
    try {
      await acao();
      await recarregar({
        tipo: 'aviso',
        texto: `Ação bloqueada com segurança: a capacidade ${capacidade} ainda não está publicada. ${efeito}`,
      });
    } catch (erro) {
      const bloqueio = mensagemDeBloqueio(erro, capacidade, efeito);
      await recarregar({
        tipo: bloqueio ? 'aviso' : 'erro',
        texto: bloqueio ?? textoDeErro(erro),
      });
    }
  }

  async function processar(acao: string, elemento: HTMLElement): Promise<void> {
    const formulario = elemento instanceof HTMLFormElement
      ? elemento
      : elemento.closest('form');
    const dados = formulario ? campos(formulario) : {};
    const id = elemento.dataset.id ?? '';
    const cliente = estado.cliente;

    switch (acao) {
      case 'login': {
        estado.mensagem = undefined;
        try {
          const resultado = await coreAuth.entrar(
            dados.email ?? '', dados.password ?? '', dados.tenantId ?? '',
          );
          if (resultado.mfaRequerido) {
            estado.vista = 'mfa';
            estado.tokenPendente = resultado.token;
            desenhar();
          } else {
            await entrar(resultado.token);
          }
        } catch (erro) {
          estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
          desenhar();
        }
        return;
      }
      case 'mfa': {
        if (!estado.tokenPendente) return;
        try {
          const token = await coreAuth.verificarMfa(
            estado.tokenPendente, dados.code ?? '',
          );
          await entrar(token);
        } catch (erro) {
          estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
          desenhar();
        }
        return;
      }
      case 'visual': {
        if (!cliente) return;
        const ambiente = dados.ambiente || null;
        try {
          estado.preferenciaVisual = await cliente.salvarVisualPreferences({
            ambiente,
            modo: dados.modo === 'escuro' ? 'escuro' : 'claro',
          });
          await recarregar({
            tipo: 'aviso',
            texto: ambiente
              ? `Ambiente ${ambiente} aplicado.${AVISO_FINAL}`
              : `Padrão oficial restaurado.${AVISO_FINAL}`,
          });
        } catch (erro) {
          estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
          desenhar();
        }
        return;
      }
      case 'logout': {
        const token = armazenamento.obter();
        if (token) {
          try {
            await coreAuth.sair(token);
          } catch {
            // A revogação local acontece mesmo se a rede falhar.
          }
        }
        armazenamento.limpar();
        estado.cliente = null;
        estado.dados = {};
        estado.preferenciaVisual = null;
        estado.veiculoId = null;
        estado.ordemId = null;
        estado.vista = 'login';
        estado.mensagem = undefined;
        desenhar();
        return;
      }
      case 'nav': {
        const secao = elemento.dataset.secao as Secao | undefined;
        if (!secao) return;
        estado.secao = secao;
        await recarregar();
        return;
      }
      case 'selecionar-veiculo': {
        estado.veiculoId = id;
        await recarregar();
        return;
      }
      case 'selecionar-ordem': {
        estado.ordemId = id;
        estado.dados.aviso = undefined;
        await recarregar();
        return;
      }
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-veiculo': {
          const modelYear = dados.modelYear
            ? Number(dados.modelYear) : undefined;
          await cliente.criarVeiculo({
            plate: normalizarPlaca(dados.plate),
            make: textoDe(dados.make),
            model: textoDe(dados.model),
            customerName: textoDe(dados.customerName),
            customerEmail: textoDe(dados.customerEmail),
            ...(Number.isInteger(modelYear) ? { modelYear } : {}),
          });
          await avisar('Veículo cadastrado. A validação da placa e a vigência são do backend; nenhum serviço externo foi consultado.');
          return;
        }
        case 'buscar-veiculo': {
          estado.dados.busca = normalizarPlaca(dados.placa);
          await avisar('Busca por placa realizada somente no backend da OFICINA.');
          return;
        }
        case 'converter-placa': {
          const actor = textoDe(dados.actor);
          if (!actor) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Informe o responsável pela conversão. Nenhuma placa foi alterada.',
            };
            desenhar();
            return;
          }
          await cliente.converterPlaca(id, { actor });
          await avisar('Conversão legada → Mercosul registrada pelo backend, com origem e vigência no histórico.');
          return;
        }
        case 'consultar-placa': {
          await tentarCapacidadeBloqueada(
            () => cliente.consultarDadosPlaca(id),
            'vehicle.data_query',
            'Nenhum dado de placa, frota ou fornecedor foi consultado e nenhum registro foi alterado.',
          );
          return;
        }
        case 'criar-ordem': {
          await cliente.criarOrdem({
            vehicleId: textoDe(dados.vehicleId),
            diagnostic: textoDe(dados.diagnostic),
            entryAt: textoDe(dados.entryAt),
            ...(dados.customerEmail
              ? { customerEmail: textoDe(dados.customerEmail) } : {}),
          });
          await avisar('Ordem de serviço aberta no backend da OFICINA.');
          return;
        }
        case 'adicionar-item': {
          const quantidade = quantidadeDe(dados.quantity);
          if (Number.isNaN(quantidade)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Quantidade inválida. Informe um número inteiro positivo. Nenhum item foi adicionado.',
            };
            desenhar();
            return;
          }
          if (dados.kind === 'labor') {
            const unitPriceCents = centavosDe(dados.unitPriceCents);
            if (Number.isNaN(unitPriceCents)) {
              estado.mensagem = {
                tipo: 'erro',
                texto: 'Valor unitário inválido. Informe o valor em reais com vírgula ou ponto decimal. Nenhum item foi adicionado.',
              };
              desenhar();
              return;
            }
            await cliente.adicionarItem(id, {
              kind: 'labor',
              description: textoDe(dados.description),
              quantity: quantidade,
              unitPriceCents,
            });
          } else {
            const partId = textoDe(dados.partId);
            if (!partId) {
              estado.mensagem = {
                tipo: 'erro',
                texto: 'Informe o identificador de uma peça cadastrada. Nenhum item foi adicionado.',
              };
              desenhar();
              return;
            }
            await cliente.adicionarItem(id, {
              kind: 'part',
              partId,
              quantity: quantidade,
            });
          }
          await avisar('Item registrado na ordem de serviço pelo backend.');
          return;
        }
        case 'gerar-orcamento': {
          await cliente.gerarOrcamento(id);
          await avisar('Orçamento gerado a partir dos itens da ordem. Nenhum documento fiscal foi processado.');
          return;
        }
        case 'aprovar-orcamento': {
          await cliente.aprovarOrcamento(id, {
            actor: textoDe(dados.actor),
            approvalRecord: textoDe(dados.approvalRecord),
          });
          await avisar('Aprovação do cliente registrada no backend da OFICINA.');
          return;
        }
        case 'iniciar-ordem': {
          await cliente.iniciarOrdem(id);
          await avisar('Ordem iniciada; a baixa de estoque é feita pelo backend somente se houver saldo.');
          return;
        }
        case 'adicionar-inspecao': {
          const checklist = dados.checklist
            .split('\n')
            .map((linha) => linha.trim())
            .filter(Boolean)
            .map((item) => ({ item, ok: true }));
          const photoKeys = dados.photoKeys
            .split(',')
            .map((chave) => chave.trim())
            .filter(Boolean);
          await cliente.adicionarInspecao(id, {
            phase: dados.phase === 'exit' ? 'exit' : 'entry',
            checklist,
            photoKeys,
          });
          await avisar('Inspeção registrada com referências externas de foto. Nenhum arquivo foi enviado.');
          return;
        }
        case 'concluir-ordem': {
          const resultado = await cliente.concluirOrdem(id);
          const execucao = 'execution_id' in resultado && resultado.execution_id
            ? ` Execução: ${String(resultado.execution_id)}.` : '';
          const rastro = 'trace_id' in resultado && resultado.trace_id
            ? ` Rastro: ${String(resultado.trace_id)}.` : '';
          if ('execution_id' in resultado) {
            estado.dados.aviso = resultado;
          }
          await avisar(`Ordem concluída. Aviso ao cliente por email.send (demo determinística do Core).${execucao}${rastro}`);
          return;
        }
        case 'fechar-ordem': {
          await cliente.fecharOrdem(id);
          await avisar('Ordem fechada no backend. O metadado contábil para IAVENDAI permanece apenas declarado via Core.');
          return;
        }
        case 'emitir-documento': {
          await tentarCapacidadeBloqueada(
            () => cliente.emitirDocumentoFiscal(id),
            'fiscal.document_process',
            'Nenhum documento fiscal foi processado e nenhum status da ordem foi alterado.',
          );
          return;
        }
        case 'criar-box': {
          await cliente.criarBox({ code: textoDe(dados.code) });
          await avisar('Box cadastrado na agenda da OFICINA.');
          return;
        }
        case 'criar-agendamento': {
          try {
            await cliente.criarAgendamento(textoDe(dados.serviceOrderId), {
              bayId: textoDe(dados.bayId),
              team: textoDe(dados.team),
              startsAt: textoDe(dados.startsAt),
              endsAt: textoDe(dados.endsAt),
            });
          } catch (erro) {
            if (ehConflitoDeAgenda(erro)) {
              await recarregar({
                tipo: 'aviso',
                texto: 'Horário indisponível para este box e equipe. Escolha outro intervalo ou box. Nenhum agendamento existente foi alterado.',
              });
              return;
            }
            throw erro;
          }
          await avisar('Agendamento registrado sem sobreposição de horário.');
          return;
        }
        default:
          return;
      }
    } catch (erro) {
      estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
      desenhar();
    }
  }

  root.addEventListener('submit', (evento) => {
    const formulario = (evento.target as HTMLElement | null)?.closest?.('form');
    const acao = formulario?.dataset.action;
    if (!formulario || !acao) return;
    evento.preventDefault();
    void processar(acao, formulario);
  });

  root.addEventListener('click', (evento) => {
    const alvo = (evento.target as HTMLElement | null)?.closest?.('[data-action]') as HTMLElement | null | undefined;
    if (!alvo || alvo instanceof HTMLFormElement) return;
    if (alvo.closest('form')) return;
    const acao = alvo.dataset.action;
    if (!acao) return;
    void processar(acao, alvo);
  });

  return {
    iniciar: desenhar,
  };
}

/** Reexportado para testes de mensagem segura sem acoplar ao render. */
export { renderAviso, renderErro };
