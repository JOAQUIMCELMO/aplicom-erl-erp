import { ApiError } from '../api/http.js';

export class IdentificadorInvalido extends Error {
  constructor() {
    super('IDENTIFICADOR_INVALIDO');
    this.name = 'IdentificadorInvalido';
  }
}

/** Nenhuma mensagem técnica, de fornecedor ou de rastro chega à tela. */
const MENSAGENS: Record<string, string> = {
  PRODUCT_NOT_PUBLISHED: 'Só produtos publicados podem entrar no carrinho. Nada foi alterado.',
  OUT_OF_STOCK: 'Estoque insuficiente para a quantidade pedida. Nenhum pedido foi criado.',
  CODE_CONFLICT: 'Este código ou SKU já está registrado. Nenhum registro foi alterado.',
  INVALID_STATE: 'A operação não é permitida no estado atual do registro. Nada foi alterado.',
  NOT_FOUND: 'Registro não encontrado. Nada foi alterado.',
  INVALID_REQUEST: 'Dados inválidos. Confira os campos informados; nada foi alterado.',
  UNAUTHORIZED: 'Sua sessão expirou. Entre novamente para continuar.',
};

export function mensagemSegura(erro: unknown): string {
  if (erro instanceof IdentificadorInvalido) {
    return 'Identificador informado é inválido. Informe um UUID existente ou deixe em branco. Nada foi gravado.';
  }
  if (erro instanceof ApiError) {
    return MENSAGENS[erro.code] ?? 'Não foi possível concluir a solicitação. Nada foi alterado.';
  }
  return 'Não foi possível concluir a solicitação. Nada foi alterado.';
}

/** Capacidade em homologação: bloqueio fail-closed, sem detalhe técnico. */
export function mensagemDeBloqueio(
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
