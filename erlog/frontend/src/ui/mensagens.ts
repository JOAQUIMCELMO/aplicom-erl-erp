import { ApiError } from '../api/http.js';

/** Nenhuma mensagem técnica, de transportadora ou de rastro chega à tela. */
const MENSAGENS: Record<string, string> = {
  CODE_CONFLICT: 'Este código, placa ou posição já está registrado. Nada foi alterado.',
  ROUTE_CONFLICT: 'Veículo ou entregador já estão reservados nesse intervalo. Nada foi alterado.',
  INVALID_STATE: 'A operação não é permitida no estado atual do registro. Nada foi alterado.',
  NOT_FOUND: 'Registro não encontrado. Nada foi alterado.',
  INVALID_REQUEST: 'Dados inválidos. Confira os campos informados; nada foi alterado.',
  UNAUTHORIZED: 'Sua sessão expirou. Entre novamente para continuar.',
  CONNECTOR_UNAVAILABLE: 'O aviso não pôde ser registrado. Nenhum estado da entrega foi alterado.',
};

export function mensagemSegura(erro: unknown): string {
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
