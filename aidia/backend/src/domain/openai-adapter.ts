import { createHash } from 'node:crypto';
import type { ExecuteResponse } from '@aplicom/base';
import { textoOpaco } from './consumo.js';
import type { BudgetMode } from './guard.js';

export interface ResolucaoModelo {
  alias: string;
  taskType: string;
  budgetMode: BudgetMode;
}

/**
 * Aliases locais do AIDIA. Não são modelos de provedor nem entradas do catálogo:
 * apenas mapeiam intenção de engenharia para task_type + budget_mode.
 */
export function resolverModelo(model: string): ResolucaoModelo {
  if (model === 'aidia-auto-code') {
    return { alias: model, taskType: 'opencode_code_edit', budgetMode: 'auto' };
  }
  if (model === 'aidia-fast-agent') {
    return { alias: model, taskType: 'opencode_fast_search', budgetMode: 'economy' };
  }
  if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+){0,2}$/.test(model)) {
    throw new Error('MODELO_INVALIDO');
  }
  return { alias: model, taskType: model, budgetMode: 'auto' };
}

/** O hash é opaco: o conteúdo das mensagens nunca é gravado no AIDIA. */
export function workflowRefOpenCode(sessao: string | null | undefined, mensagens: unknown[]): string {
  const explicito = textoOpaco(sessao, 128, 'x-session-id');
  if (explicito !== null) return explicito;
  const resumo = JSON.stringify(mensagens.slice(0, 2));
  return `opencode_${createHash('sha256').update(resumo).digest('hex')}`;
}

function inteiro(valor: unknown): number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0 ? valor : 0;
}

/** Converte somente o formato de mensagens; nunca escolhe provedor nem preço. */
export function parametrosParaCore(corpo: {
  model: string;
  messages: unknown[];
  tools?: unknown[];
}): Record<string, unknown> {
  return {
    messages: corpo.messages,
    ...(corpo.tools ? { tools: corpo.tools } : {}),
    model_hint: corpo.model,
    stream: false,
  };
}

export function respostaOpenAI(resposta: ExecuteResponse, alias: string) {
  const dados = resposta.data ?? {};
  const conteudo = typeof dados['content'] === 'string'
    ? dados['content']
    : typeof dados['text'] === 'string' ? dados['text'] : '';
  const tokensIn = inteiro(dados['tokens_in'] ?? dados['prompt_tokens']);
  const tokensOut = inteiro(dados['tokens_out'] ?? dados['completion_tokens']);
  const tokensTotal = inteiro(dados['tokens']) || tokensIn + tokensOut;
  return {
    id: `chatcmpl-${resposta.execution_id}`,
    object: 'chat.completion' as const,
    created: Math.floor(Date.now() / 1000),
    model: alias,
    choices: [{
      index: 0,
      message: { role: 'assistant' as const, content: conteudo },
      finish_reason: 'stop' as const,
    }],
    usage: {
      prompt_tokens: tokensIn,
      completion_tokens: tokensOut,
      total_tokens: tokensTotal,
    },
  };
}
