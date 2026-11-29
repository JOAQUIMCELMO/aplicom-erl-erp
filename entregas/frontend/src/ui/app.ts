import {
  criarClienteEntregas, type ClienteEntregas,
} from '../api/entregas.js';
import type { FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  AgrupamentoEntregas, Contadores, Entrega, Entregador, OpcaoEntrega,
  PreferenciaVisual, RelatorioEntregas, Rota, Veiculo, Zona,
} from '../types.js';
import {
  chaveIdempotencia, validarAtribuicao, validarConclusao, validarEntrega,
  validarEntregador, validarOpcao, validarRota, validarVeiculo, validarZona,
} from './validacao.js';
import { textoDe } from './format.js';
import { mensagemDeBloqueio, mensagemSegura } from './mensagens.js';
import {
  AVISO_FINAL, renderAviso, renderCobertura, renderEntregas, renderErro,
  renderHomologacao, renderLogin, renderMfa, renderRotas, renderShell,
  renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'cobertura-frota' | 'rotas' | 'entregas' | 'homologacao';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  contadores?: Contadores;
  zonas?: Zona[];
  opcoes?: OpcaoEntrega[];
  veiculos?: Veiculo[];
  entregadores?: Entregador[];
  rotas?: Rota[];
  entregas?: Entrega[];
  rotaId?: string | null;
  entregaId?: string | null;
  relatorio?: RelatorioEntregas;
  chaveSugerida?: string;
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteEntregas | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (entregasUrl: string, token: string) => ClienteEntregas;
  fetchImpl?: FetchImpl;
}

export interface Aplicacao {
  iniciar(): void;
}

function campos(formulario: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(formulario).entries()].map(([chave, valor]) => [chave, String(valor)]),
  );
}

function vazio<T>(valor: readonly T[] | undefined): T[] {
  return valor ? [...valor] : [];
}

/** Leituras auxiliares nunca impedem a tela: o backend continua a autoridade. */
async function listaOuVazia<T>(promessa: Promise<T[]>): Promise<T[]> {
  try {
    return await promessa;
  } catch {
    return [];
  }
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
      criarClienteEntregas(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'visao-geral',
    tokenPendente: null,
    cliente: null,
    dados: { chaveSugerida: chaveIdempotencia() },
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'visao-geral':
        return renderVisaoGeral({
          contadores: estado.dados.contadores ?? {
            zonas: 0, opcoes: 0, veiculos: 0, entregadores: 0, rotas: 0, entregas: 0,
          },
          relatorio: estado.dados.relatorio,
        });
      case 'cobertura-frota':
        return renderCobertura({
          zonas: vazio(estado.dados.zonas),
          opcoes: vazio(estado.dados.opcoes),
          veiculos: vazio(estado.dados.veiculos),
          entregadores: vazio(estado.dados.entregadores),
        });
      case 'rotas':
        return renderRotas({
          rotas: vazio(estado.dados.rotas),
          rota: vazio(estado.dados.rotas).find(
            (rota) => rota.id === estado.dados.rotaId,
          ),
          veiculos: vazio(estado.dados.veiculos),
          entregadores: vazio(estado.dados.entregadores),
        });
      case 'entregas':
        return renderEntregas({
          entregas: vazio(estado.dados.entregas),
          entrega: vazio(estado.dados.entregas).find(
            (entrega) => entrega.id === estado.dados.entregaId,
          ),
          zonas: vazio(estado.dados.zonas),
          opcoes: vazio(estado.dados.opcoes),
          rotas: vazio(estado.dados.rotas),
          chaveSugerida: estado.dados.chaveSugerida,
        });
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
          estado.secao,
          conteudo(),
          estado.mensagem,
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
        const [zonas, opcoes, veiculos, entregadores, rotas, entregas] =
          await Promise.all([
            listaOuVazia(cliente.listarZonas()),
            listaOuVazia(cliente.listarOpcoes()),
            listaOuVazia(cliente.listarVeiculos()),
            listaOuVazia(cliente.listarEntregadores()),
            listaOuVazia(cliente.listarRotas()),
            listaOuVazia(cliente.listarEntregas()),
          ]);
        estado.dados.zonas = zonas;
        estado.dados.opcoes = opcoes;
        estado.dados.veiculos = veiculos;
        estado.dados.entregadores = entregadores;
        estado.dados.rotas = rotas;
        estado.dados.entregas = entregas;
        estado.dados.contadores = {
          zonas: zonas.length,
          opcoes: opcoes.length,
          veiculos: veiculos.length,
          entregadores: entregadores.length,
          rotas: rotas.length,
          entregas: entregas.length,
        };
        break;
      }
      case 'cobertura-frota': {
        const [zonas, opcoes, veiculos, entregadores] = await Promise.all([
          listaOuVazia(cliente.listarZonas()),
          listaOuVazia(cliente.listarOpcoes()),
          listaOuVazia(cliente.listarVeiculos()),
          listaOuVazia(cliente.listarEntregadores()),
        ]);
        estado.dados.zonas = zonas;
        estado.dados.opcoes = opcoes;
        estado.dados.veiculos = veiculos;
        estado.dados.entregadores = entregadores;
        break;
      }
      case 'rotas': {
        const [rotas, veiculos, entregadores] = await Promise.all([
          listaOuVazia(cliente.listarRotas()),
          listaOuVazia(cliente.listarVeiculos()),
          listaOuVazia(cliente.listarEntregadores()),
        ]);
        estado.dados.rotas = rotas;
        estado.dados.veiculos = veiculos;
        estado.dados.entregadores = entregadores;
        if (estado.dados.rotaId) {
          const detalhes = await listaOuVazia(
            cliente.buscarRota(estado.dados.rotaId).then((rota) => [rota]),
          );
          if (detalhes[0]) {
            const indice = rotas.findIndex((rota) => rota.id === detalhes[0].id);
            if (indice >= 0) rotas[indice] = detalhes[0];
          }
        }
        break;
      }
      case 'entregas': {
        const [entregas, zonas, opcoes, rotas] = await Promise.all([
          listaOuVazia(cliente.listarEntregas()),
          listaOuVazia(cliente.listarZonas()),
          listaOuVazia(cliente.listarOpcoes()),
          listaOuVazia(cliente.listarRotas()),
        ]);
        estado.dados.entregas = entregas;
        estado.dados.zonas = zonas;
        estado.dados.opcoes = opcoes;
        estado.dados.rotas = rotas;
        if (estado.dados.entregaId) {
          const detalhes = await listaOuVazia(
            cliente.buscarEntrega(estado.dados.entregaId).then((entrega) => [entrega]),
          );
          if (detalhes[0]) {
            const indice = entregas.findIndex(
              (entrega) => entrega.id === detalhes[0].id,
            );
            if (indice >= 0) entregas[indice] = detalhes[0];
          }
        }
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
      estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
    }
    desenhar();
  }

  async function carregarVisual(): Promise<void> {
    if (!estado.cliente) return;
    estado.preferenciaVisual = await estado.cliente.visualPreferences();
  }

  async function entrar(token: string): Promise<void> {
    armazenamento.salvar(token);
    estado.cliente = clienteFactory(configuracao.entregasUrl, token);
    estado.tokenPendente = null;
    estado.vista = 'app';
    estado.secao = 'visao-geral';
    estado.dados = { chaveSugerida: chaveIdempotencia() };
    await carregarVisual();
    await recarregar();
  }

  function avisar(mensagem: string): Promise<void> {
    return recarregar({ tipo: 'aviso', texto: `${mensagem}${AVISO_FINAL}` });
  }

  function falhaLocal(mensagem: string): void {
    estado.mensagem = { tipo: 'erro', texto: mensagem };
    desenhar();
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
        texto: bloqueio ?? mensagemSegura(erro),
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
          estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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
          estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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
              ? `Ambiente ${ambiente} aplicado.`
              : 'Padrão oficial restaurado.',
          });
        } catch (erro) {
          estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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
        estado.dados = { chaveSugerida: chaveIdempotencia() };
        estado.preferenciaVisual = null;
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
      case 'selecionar-rota': {
        estado.dados.rotaId = id;
        await recarregar();
        return;
      }
      case 'selecionar-entrega': {
        estado.dados.entregaId = id;
        await recarregar();
        return;
      }
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-zona': {
          const validacao = validarZona(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Zona inválida. Nada foi gravado.');
            return;
          }
          await cliente.criarZona(validacao.dados);
          await avisar('Zona cadastrada com prefixo de CEP local.');
          return;
        }
        case 'criar-opcao': {
          const validacao = validarOpcao(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Opção inválida. Nada foi gravado.');
            return;
          }
          await cliente.criarOpcao(validacao.dados);
          await avisar('Opção de entrega local cadastrada; nenhuma transportadora foi consultada.');
          return;
        }
        case 'criar-veiculo': {
          const validacao = validarVeiculo(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Veículo inválido. Nada foi gravado.');
            return;
          }
          await cliente.criarVeiculo(validacao.dados);
          await avisar('Veículo cadastrado; a placa legada foi convertida localmente quando aplicável.');
          return;
        }
        case 'criar-entregador': {
          const validacao = validarEntregador(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Entregador inválido. Nada foi gravado.');
            return;
          }
          await cliente.criarEntregador(validacao.dados);
          await avisar('Entregador cadastrado no tenant.');
          return;
        }
        case 'criar-rota': {
          const validacao = validarRota(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Rota inválida. Nada foi gravado.');
            return;
          }
          const rota = await cliente.criarRota(validacao.dados);
          estado.dados.rotaId = rota.id;
          await avisar('Rota planejada; veículo e entregador ficaram reservados no intervalo informado.');
          return;
        }
        case 'iniciar-rota': {
          const resultado = await cliente.iniciarRota(id);
          estado.dados.rotaId = resultado.id;
          await avisar(`Saída da rota registrada${resultado.replay ? ' (operação repetida, sem efeito extra)' : ''}.`);
          return;
        }
        case 'cancelar-rota': {
          await cliente.cancelarRota(id, textoDe(dados.actor));
          await avisar('Rota cancelada e entregas atribuídas liberadas.');
          return;
        }
        case 'criar-entrega': {
          const validacao = validarEntrega(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Entrega inválida. Nada foi gravado.');
            return;
          }
          const entrega = await cliente.criarEntrega(validacao.dados);
          estado.dados.entregaId = entrega.id;
          estado.dados.chaveSugerida = chaveIdempotencia();
          await avisar(`Entrega ${entrega.deliveryNumber} registrada; referência opaca preservada como texto.`);
          return;
        }
        case 'atribuir-entrega': {
          const validacao = validarAtribuicao(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Atribuição inválida. Nada foi alterado.');
            return;
          }
          await cliente.atribuirEntrega(id, validacao.dados);
          await avisar('Entrega atribuída à rota na posição informada; sobreposições são recusadas pelo backend.');
          return;
        }
        case 'concluir-entrega': {
          const validacao = validarConclusao(dados);
          if (!validacao.ok || !validacao.dados) {
            falhaLocal(validacao.mensagem ?? 'Conclusão inválida. Nada foi gravado.');
            return;
          }
          const resultado = await cliente.concluirEntrega(id, validacao.dados);
          estado.dados.entregaId = resultado.id;
          const aviso = resultado.notifications?.[0];
          const execucao = aviso
            ? ` Aviso de conclusão via email.send: execução ${aviso.executionId}, rastro ${aviso.traceId}.`
            : '';
          await avisar(`Entrega ${resultado.deliveryNumber} concluída com comprovante local.${execucao}`);
          return;
        }
        case 'cancelar-entrega': {
          await cliente.cancelarEntrega(id, textoDe(dados.actor));
          await avisar('Entrega cancelada; a posição da rota foi liberada.');
          return;
        }
        case 'falhar-entrega': {
          await cliente.falharEntrega(
            id, textoDe(dados.actor), textoDe(dados.reason),
          );
          await avisar('Falha registrada como checkpoint; o estado da entrega foi atualizado.');
          return;
        }
        case 'gerar-relatorio': {
          const from = new Date(textoDe(dados.from));
          const to = new Date(textoDe(dados.to));
          if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())
            || to <= from) {
            falhaLocal('Informe um intervalo válido para o relatório. Nada foi alterado.');
            return;
          }
          const groupBy: AgrupamentoEntregas =
            dados.groupBy === 'status' || dados.groupBy === 'zone'
              ? dados.groupBy
              : 'day';
          estado.dados.relatorio = await cliente.relatorioEntregas(
            from.toISOString(), to.toISOString(), groupBy,
          );
          await avisar('Relatório gerado somente com entregas do tenant no período informado.');
          return;
        }
        case 'tentar-cotacao': {
          await tentarCapacidadeBloqueada(
            () => cliente.cotarFrete({}),
            'shipping.quote',
            'Nenhuma cotação externa foi consultada.',
          );
          return;
        }
        case 'tentar-rastreio': {
          await tentarCapacidadeBloqueada(
            () => cliente.consultarRastreio({}),
            'tracking.query',
            'Nenhum rastreio externo foi efetuado.',
          );
          return;
        }
        default:
          return;
      }
    } catch (erro) {
      estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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
