import {
  criarClienteWebnetshop, type ClienteWebnetshop, type DadosCheckout,
} from '../api/webnetshop.js';
import type { FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  AgrupamentoVendas, Categoria, Carrinho, Contadores, Devolucao, OpcaoFrete,
  Pedido, Preco, PreferenciaVisual, Produto, RelatorioVendas, Variante,
} from '../types.js';
import {
  validarCheckout, validarDevolucao, validarItem, chaveIdempotencia,
} from './checkout.js';
import { centavosDe, textoDe } from './format.js';
import { IdentificadorInvalido, mensagemDeBloqueio, mensagemSegura } from './mensagens.js';
import {
  AVISO_FINAL, renderAviso, renderCarrinho, renderCatalogo, renderErro,
  renderHomologacao, renderLogin, renderMfa, renderPedidos, renderShell,
  renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'catalogo' | 'carrinho-checkout'
  | 'pedidos-devolucoes' | 'homologacao';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** O backend aceita UUID; texto livre da tela é recusado antes da requisição. */
function idOpcional(valor: string): string {
  const texto = valor.trim();
  if (!UUID.test(texto)) throw new IdentificadorInvalido();
  return texto;
}

interface Dados {
  contadores?: Contadores;
  categorias?: Categoria[];
  produtos?: Produto[];
  variantes?: Variante[];
  precos?: Preco[];
  fretes?: OpcaoFrete[];
  carrinho?: Carrinho;
  pedidos?: Pedido[];
  pedidoId?: string | null;
  devolucoes?: Devolucao[];
  relatorio?: RelatorioVendas;
  chaveSugerida?: string;
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteWebnetshop | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (webnetshopUrl: string, token: string) => ClienteWebnetshop;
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
      criarClienteWebnetshop(url, token, dependencias.fetchImpl));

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
        return renderVisaoGeral(estado.dados.contadores ?? {
          categorias: 0, produtos: 0, variantes: 0, pedidos: 0,
        });
      case 'catalogo':
        return renderCatalogo({
          categorias: vazio(estado.dados.categorias),
          produtos: vazio(estado.dados.produtos),
          variantes: vazio(estado.dados.variantes),
          precos: vazio(estado.dados.precos),
          fretes: vazio(estado.dados.fretes),
        });
      case 'carrinho-checkout':
        return renderCarrinho({
          carrinhos: estado.dados.carrinho ? [estado.dados.carrinho] : [],
          carrinho: estado.dados.carrinho,
          variantes: vazio(estado.dados.variantes),
          fretes: vazio(estado.dados.fretes),
          chaveSugerida: estado.dados.chaveSugerida,
        });
      case 'pedidos-devolucoes':
        return renderPedidos({
          pedidos: vazio(estado.dados.pedidos),
          pedido: vazio(estado.dados.pedidos).find(
            (pedido) => pedido.id === estado.dados.pedidoId,
          ),
          devolucoes: vazio(estado.dados.devolucoes),
          relatorio: estado.dados.relatorio,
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
        const [categorias, produtos, variantes, pedidos] = await Promise.all([
          listaOuVazia(cliente.listarCategorias()),
          listaOuVazia(cliente.listarProdutos()),
          listaOuVazia(cliente.listarVariantes()),
          listaOuVazia(cliente.listarPedidos()),
        ]);
        estado.dados.categorias = categorias;
        estado.dados.produtos = produtos;
        estado.dados.variantes = variantes;
        estado.dados.pedidos = pedidos;
        estado.dados.contadores = {
          categorias: categorias.length,
          produtos: produtos.length,
          variantes: variantes.length,
          pedidos: pedidos.length,
        };
        break;
      }
      case 'catalogo': {
        const [categorias, produtos, variantes, fretes] = await Promise.all([
          listaOuVazia(cliente.listarCategorias()),
          listaOuVazia(cliente.listarProdutos()),
          listaOuVazia(cliente.listarVariantes()),
          listaOuVazia(cliente.listarOpcoesFrete()),
        ]);
        estado.dados.categorias = categorias;
        estado.dados.produtos = produtos;
        estado.dados.variantes = variantes;
        estado.dados.fretes = fretes;
        const listas = await Promise.all(
          variantes.map((variante) => listaOuVazia(cliente.listarPrecos(variante.id))),
        );
        estado.dados.precos = listas.flat();
        break;
      }
      case 'carrinho-checkout': {
        const [variantes, fretes] = await Promise.all([
          listaOuVazia(cliente.listarVariantes()),
          listaOuVazia(cliente.listarOpcoesFrete()),
        ]);
        estado.dados.variantes = variantes;
        estado.dados.fretes = fretes;
        const carrinhoId = estado.dados.carrinho?.id;
        if (carrinhoId) {
          estado.dados.carrinho = await cliente.buscarCarrinho(carrinhoId)
            .catch(() => undefined);
        }
        break;
      }
      case 'pedidos-devolucoes': {
        const pedidos = await listaOuVazia(cliente.listarPedidos());
        estado.dados.pedidos = pedidos;
        if (estado.dados.pedidoId) {
          const detalhes = await listaOuVazia(
            cliente.buscarPedido(estado.dados.pedidoId).then((pedido) => [pedido]),
          );
          if (detalhes[0]) {
            const indice = pedidos.findIndex((pedido) => pedido.id === detalhes[0].id);
            if (indice >= 0) pedidos[indice] = detalhes[0];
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
    estado.cliente = clienteFactory(configuracao.webnetshopUrl, token);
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
      case 'selecionar-carrinho': {
        if (!cliente || !id) return;
        estado.dados.carrinho = await cliente.buscarCarrinho(id)
          .catch(() => estado.dados.carrinho);
        await recarregar();
        return;
      }
      case 'selecionar-pedido': {
        estado.dados.pedidoId = id;
        await recarregar();
        return;
      }
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-categoria': {
          await cliente.criarCategoria({
            code: textoDe(dados.code), name: textoDe(dados.name),
            ...(dados.parentId ? { parentId: idOpcional(textoDe(dados.parentId)) } : {}),
          });
          await avisar('Categoria cadastrada no backend da WEBNETSHOP.');
          return;
        }
        case 'criar-produto': {
          await cliente.criarProduto({
            code: textoDe(dados.code), name: textoDe(dados.name),
            ...(dados.categoryId ? { categoryId: idOpcional(textoDe(dados.categoryId)) } : {}),
            ...(dados.description ? { description: textoDe(dados.description) } : {}),
          });
          await avisar('Produto cadastrado como rascunho; a publicação é controlada.');
          return;
        }
        case 'publicar-produto': {
          await cliente.publicarProduto(id);
          await avisar('Produto publicado no catálogo do tenant.');
          return;
        }
        case 'criar-variante': {
          const textoEstoque = textoDe(dados.stockOnHand);
          const stockOnHand = Number(textoEstoque);
          if (!/^\d+$/.test(textoEstoque) || !Number.isSafeInteger(stockOnHand)
            || stockOnHand < 0) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Estoque inválido. Informe um inteiro não negativo. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          await cliente.criarVariante({
            productId: textoDe(dados.productId), sku: textoDe(dados.sku),
            ...(dados.description ? { description: textoDe(dados.description) } : {}),
            stockOnHand,
          });
          await avisar('Variante cadastrada com estoque inicial.');
          return;
        }
        case 'criar-preco': {
          const amountCents = centavosDe(dados.amountCents);
          if (Number.isNaN(amountCents) || amountCents < 0) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Preço inválido. Informe reais com vírgula ou ponto decimal. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          await cliente.criarPreco({
            variantId: textoDe(dados.variantId), amountCents,
            ...(dados.validFrom ? { validFrom: textoDe(dados.validFrom) } : {}),
          });
          await avisar('Preço registrado com vigência; o anterior foi encerrado.');
          return;
        }
        case 'criar-frete': {
          const amountCents = centavosDe(dados.amountCents);
          if (Number.isNaN(amountCents) || amountCents < 0) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Valor de entrega inválido. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          await cliente.criarOpcaoFrete({
            code: textoDe(dados.code), description: textoDe(dados.description),
            amountCents,
          });
          await avisar('Opção de entrega local cadastrada.');
          return;
        }
        case 'criar-carrinho': {
          estado.dados.carrinho = await cliente.criarCarrinho(
            dados.sessionId ? textoDe(dados.sessionId) : undefined,
          );
          await avisar('Carrinho criado para esta sessão.');
          return;
        }
        case 'adicionar-item': {
          const validacao = validarItem(dados);
          if (!validacao.ok || !validacao.dados) {
            estado.mensagem = {
              tipo: 'erro',
              texto: validacao.mensagem ?? 'Item inválido. Nada foi alterado.',
            };
            desenhar();
            return;
          }
          if (!estado.dados.carrinho) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Crie ou abra um carrinho antes de adicionar itens. Nada foi alterado.',
            };
            desenhar();
            return;
          }
          await cliente.adicionarItem(estado.dados.carrinho.id, validacao.dados);
          await avisar('Item adicionado; o preço será recalculado no checkout.');
          return;
        }
        case 'finalizar-checkout': {
          const validacao = validarCheckout(dados);
          if (!validacao.ok || !validacao.dados) {
            estado.mensagem = {
              tipo: 'erro',
              texto: validacao.mensagem ?? 'Checkout inválido. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          const pedido = await cliente.finalizarCheckout(
            validacao.dados as DadosCheckout,
          );
          estado.dados.pedidoId = pedido.id;
          estado.dados.pedidos = await listaOuVazia(cliente.listarPedidos());
          estado.dados.chaveSugerida = chaveIdempotencia();
          const aviso = Array.isArray(pedido.notifications)
            ? pedido.notifications[0] : undefined;
          const execucao = aviso
            ? ` Confirmação via email.send: execução ${aviso.executionId}, rastro ${aviso.traceId}.`
            : '';
          await avisar(`Pedido ${pedido.orderNumber} registrado, aguardando pagamento.${execucao}`);
          return;
        }
        case 'cancelar-pedido': {
          const cancelado = await cliente.cancelarPedido(id, textoDe(dados.actor));
          estado.dados.pedidoId = cancelado.id;
          await avisar('Pedido cancelado e estoque devolvido com movimento compensatório.');
          return;
        }
        case 'criar-devolucao': {
          const validacao = validarDevolucao(dados);
          if (!validacao.ok || !validacao.dados) {
            estado.mensagem = {
              tipo: 'erro',
              texto: validacao.mensagem ?? 'Devolução inválida. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          const devolucao = await cliente.criarDevolucao(validacao.dados);
          estado.dados.devolucoes = [
            ...vazio(estado.dados.devolucoes), devolucao,
          ];
          await avisar('Devolução solicitada; o estoque só volta após aprovação.');
          return;
        }
        case 'aprovar-devolucao': {
          const aprovada = await cliente.aprovarDevolucao(id, textoDe(dados.actor));
          estado.dados.devolucoes = vazio(estado.dados.devolucoes).map((item) =>
            item.id === aprovada.id ? { ...item, ...aprovada } : item);
          await avisar('Devolução aprovada e estoque devolvido. Nenhum estorno foi emitido.');
          return;
        }
        case 'gerar-relatorio': {
          const from = new Date(textoDe(dados.from));
          const to = new Date(textoDe(dados.to));
          if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())
            || to <= from) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Informe um intervalo válido para o relatório. Nada foi alterado.',
            };
            desenhar();
            return;
          }
          const groupBy = dados.groupBy === 'channel' || dados.groupBy === 'product'
            ? dados.groupBy as AgrupamentoVendas
            : 'day';
          estado.dados.relatorio = await cliente.relatorioVendas(
            from.toISOString(), to.toISOString(), groupBy,
          );
          await avisar('Relatório gerado a partir dos pedidos não cancelados do tenant.');
          return;
        }
        case 'tentar-cobranca': {
          await tentarCapacidadeBloqueada(
            () => cliente.cobrar({ orderId: estado.dados.pedidoId ?? undefined }),
            'payment.charge',
            'Nenhuma cobrança foi realizada e nenhum pedido mudou de status.',
          );
          return;
        }
        case 'tentar-estorno': {
          await tentarCapacidadeBloqueada(
            () => cliente.estornar({ orderId: id }),
            'payment.refund',
            'Nenhum estorno foi emitido e nenhum saldo foi alterado.',
          );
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
