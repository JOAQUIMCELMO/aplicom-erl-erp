import { describe, expect, it } from 'vitest';
import {
  formatarData, formatarMoeda, rotuloAtividade, rotuloEtapa, rotuloStatus,
} from '../../src/ui/format.js';

describe('formatação de apresentação', () => {
  it('mostra centavos como reais brasileiros', () => {
    expect(formatarMoeda(123_456)).toContain('1.234,56');
  });

  it('não inventa data para valor ausente ou inválido', () => {
    expect(formatarData(null)).toBe('—');
    expect(formatarData('não é data')).toBe('—');
  });

  it('traduz rótulos de etapa, status e atividade', () => {
    expect(rotuloEtapa('closed_won')).toBe('Fechada ganha');
    expect(rotuloStatus('pending_approval')).toBe('Aguardando aprovação');
    expect(rotuloAtividade('meeting')).toBe('Reunião');
  });
});
