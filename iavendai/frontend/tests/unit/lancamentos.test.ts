import { describe, expect, it } from 'vitest';
import {
  linhasDoFormulario, validarLancamento,
} from '../../src/ui/lancamentos.js';

/** Formulário mínimo: duas linhas, débito igual a crédito. */
const base: Record<string, string> = {
  description: 'Aluguel de janeiro',
  accountId1: 'conta-debito',
  debito1: '100,00',
  credito1: '',
  accountId2: 'conta-credito',
  debito2: '',
  credito2: '100,00',
};

describe('formulário de lançamento balanceado', () => {
  it('monta as linhas somente com contas preenchidas e normalityza centavos', () => {
    const linhas = linhasDoFormulario({
      ...base,
      accountId3: 'conta-extra',
      credito3: '2.5',
    });
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toEqual({
      accountId: 'conta-debito', debitCents: 10000, creditCents: 0,
    });
    expect(linhas[2].creditCents).toBe(250);
  });

  it('aceita débito igual a crédito e preserva campos opcionais', () => {
    const resultado = validarLancamento({
      ...base, entryDate: '2026-01-01', periodId: 'periodo-1',
    });
    expect(resultado.ok).toBe(true);
    expect(resultado.dados).toEqual({
      description: 'Aluguel de janeiro',
      lines: [
        { accountId: 'conta-debito', debitCents: 10000, creditCents: 0 },
        { accountId: 'conta-credito', debitCents: 0, creditCents: 10000 },
      ],
      entryDate: '2026-01-01',
      periodId: 'periodo-1',
    });
  });

  it('rejeita lançamento desbalanceado sem enviar nada', () => {
    const resultado = validarLancamento({ ...base, credito2: '99,90' });
    expect(resultado.ok).toBe(false);
    expect(resultado.dados).toBeUndefined();
    expect(resultado.mensagem).toContain('desbalanceado');
    expect(resultado.mensagem).toContain('Nada foi gravado');
  });

  it('rejeita linha com débito e crédito ao mesmo tempo', () => {
    const resultado = validarLancamento({ ...base, credito1: '100,00' });
    expect(resultado.ok).toBe(false);
    expect(resultado.mensagem).toContain('nunca ambos');
  });

  it('rejeita valores inválidos, conta ausente e linha vazia', () => {
    expect(validarLancamento({ ...base, debito1: '-10' }).mensagem)
      .toContain('Valores inválidos');
    expect(validarLancamento({ ...base, accountId1: '' }).mensagem)
      .toContain('Informe a conta');
    expect(validarLancamento({
      description: 'Sem linhas', accountId1: 'a', debito1: '1', credito1: '',
    }).mensagem).toContain('ao menos duas linhas');
  });

  it('exige descrição antes de qualquer cálculo', () => {
    const resultado = validarLancamento({ ...base, description: '  ' });
    expect(resultado.ok).toBe(false);
    expect(resultado.mensagem).toContain('descrição');
  });
});
