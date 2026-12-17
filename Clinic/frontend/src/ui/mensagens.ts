import type { ErroApi } from '../api/http.js';

const MENSAGENS: Record<string, string> = {
  INVALID_REQUEST: 'Revise os dados informados e tente novamente.',
  UNAUTHORIZED: 'Sessão inválida ou expirada. Faça login novamente.',
  NOT_FOUND: 'Registro não encontrado.',
  CODE_CONFLICT: 'Já existe um registro com este código.',
  INVALID_STATE: 'Esta ação não é permitida no estado atual.',
  CAPABILITY_NOT_PUBLISHED: 'Esta capacidade ainda não foi homologada para o CLINIC.',
  CONNECTOR_UNAVAILABLE: 'O serviço externo não respondeu. Tente novamente com segurança.',
  INTERNAL_ERROR: 'Não foi possível concluir a operação agora.',
};

export function mensagemSegura(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro) {
    const code = String((erro as ErroApi).code ?? '');
    return MENSAGENS[code] ?? MENSAGENS.INTERNAL_ERROR;
  }
  return MENSAGENS.INTERNAL_ERROR;
}

export function mensagemDeBloqueio(code: string): string {
  return MENSAGENS[code] ?? MENSAGENS.INTERNAL_ERROR;
}
