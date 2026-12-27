import { describe, expect, it } from 'vitest';
import {
  distribuicaoComoTexto, eventosDoFormulario, formatarData, opcoesDe,
  posicaoDe, rotuloEvento, rotuloStatusFormulario, rotuloTipoPergunta,
  valorDaResposta,
} from '../../src/ui/format.js';

describe('formatação de apresentação', () => {
  it('não inventa data para valor ausente ou inválido', () => {
    expect(formatarData(null)).toBe('—');
    expect(formatarData('não é data')).toBe('—');
    expect(formatarData('2026-01-01T00:00:00.000Z')).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it('interpreta opções e posição opcional sem inventar valor', () => {
    expect(opcoesDe(' Ótimo, Bom , , Regular ')).toEqual(['Ótimo', 'Bom', 'Regular']);
    expect(opcoesDe(undefined)).toEqual([]);
    expect(posicaoDe('')).toBeUndefined();
    expect(posicaoDe(undefined)).toBeUndefined();
    expect(posicaoDe('2')).toBe(2);
    expect(Number.isNaN(posicaoDe('-1'))).toBe(true);
    expect(Number.isNaN(posicaoDe('x'))).toBe(true);
  });

  it('normaliza valores digitados conforme o tipo da pergunta', () => {
    expect(valorDaResposta({ type: 'text' }, 'Ana')).toBe('Ana');
    expect(valorDaResposta({ type: 'scale' }, '4')).toBe(4);
    expect(valorDaResposta({ type: 'multiple_choice' }, 'A, B')).toEqual(['A', 'B']);
  });

  it('traduz rótulos sem sugerir capacidade publicada', () => {
    expect(rotuloStatusFormulario('draft')).toBe('Rascunho');
    expect(rotuloStatusFormulario('published')).toContain('interno');
    expect(rotuloTipoPergunta('multiple_choice')).toBe('Múltipla escolha');
  });

  it('apresenta eventos e distribuições devolvidos pelo backend', () => {
    const eventos = [
      { type: 'invite', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' },
    ];
    expect(eventosDoFormulario(eventos)).toHaveLength(1);
    expect(rotuloEvento(eventos[0])).toContain('invite');
    expect(rotuloEvento(eventos[0])).toContain('gestor');
    expect(eventosDoFormulario(undefined)).toEqual([]);
    expect(distribuicaoComoTexto({ Sim: 3, Não: 1 })).toContain('Sim: 3');
    expect(distribuicaoComoTexto(null)).toBe('—');
  });
});
