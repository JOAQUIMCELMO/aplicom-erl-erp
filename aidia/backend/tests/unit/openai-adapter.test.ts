import type { ExecuteResponse } from '@aplicom/base';
import { describe, expect, it } from 'vitest';
import {
  parametrosParaCore, respostaOpenAI, resolverModelo, workflowRefOpenCode,
} from '../../src/domain/openai-adapter.js';

describe('AIDIA — adaptador OpenAI compatível, sem streaming e sem provedor', () => {
  it('mapeia aliases locais para task_type e budget_mode', () => {
    expect(resolverModelo('aidia-auto-code')).toEqual({
      alias: 'aidia-auto-code', taskType: 'opencode_code_edit', budgetMode: 'auto',
    });
    expect(resolverModelo('aidia-fast-agent')).toEqual({
      alias: 'aidia-fast-agent', taskType: 'opencode_fast_search', budgetMode: 'economy',
    });
    expect(() => resolverModelo('gpt-4o-mini')).toThrow('MODELO_INVALIDO');
  });

  it('usa sessão explícita ou hash opaco das mensagens', () => {
    expect(workflowRefOpenCode('sessao-42', [{ role: 'user' }])).toBe('sessao-42');
    const mensagens = [{ role: 'user', content: 'Explique o arquivo' }];
    const primeiro = workflowRefOpenCode(null, mensagens);
    expect(primeiro).toMatch(/^opencode_[a-f0-9]{64}$/);
    expect(workflowRefOpenCode(null, mensagens)).toBe(primeiro);
    expect(primeiro).not.toContain('Explique');
  });

  it('nunca aceita streaming e não inventa provedor nos parâmetros', () => {
    const params = parametrosParaCore({
      model: 'aidia-fast-agent',
      messages: [{ role: 'user', content: 'oi' }],
      tools: [{ type: 'function' }],
    });
    expect(params).toMatchObject({ stream: false, model_hint: 'aidia-fast-agent' });
    expect(JSON.stringify(params)).not.toMatch(/gemini|claude|openai|api[_-]?key/i);
  });

  it('devolve envelope OpenAI com tokens do Core', () => {
    const resposta: ExecuteResponse = {
      success: true,
      execution_id: '6d3a2ac8-5e7b-4f1a-9c2d-1f0e9b8a7c6d',
      capability: 'ai.completion',
      status: 'completed',
      data: { content: 'dif pronto', tokens_in: 12, tokens_out: 4 },
      error: null,
      trace_id: 'tr-1',
      connector_version: null,
    };
    const envelope = respostaOpenAI(resposta, 'aidia-auto-code');
    expect(envelope).toMatchObject({
      object: 'chat.completion',
      model: 'aidia-auto-code',
      choices: [{ message: { role: 'assistant', content: 'dif pronto' } }],
      usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
    });
  });
});
