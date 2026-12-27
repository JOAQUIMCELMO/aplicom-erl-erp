import type { HttpReply, HttpRequest } from '../http.js';
import { newTraceId } from '../../shared/ids.js';
import { validarTraceId } from '../../shared/trace.js';

export async function traceHook(
  request: HttpRequest,
  reply: HttpReply,
): Promise<void> {
  // Garante trace até mesmo na resposta de erro de um cabeçalho inválido.
  request.traceId = newTraceId();
  const recebido = validarTraceId(request.headers['x-trace-id']);
  if (recebido) request.traceId = recebido;
  reply.header('x-trace-id', request.traceId);
}
