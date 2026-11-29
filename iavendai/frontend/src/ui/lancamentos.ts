import { centavosDe, textoDe } from './format.js';
import type { DadosLancamento } from '../api/iavendai.js';
import type { LinhaLancamento } from '../types.js';

/** Até quatro linhas no formulário; o backend continua sendo a autoridade. */
export const TOTAL_LINHAS_FORMULARIO = 4;

export interface ResultadoValidacao {
  ok: boolean;
  dados?: DadosLancamento;
  mensagem?: string;
}

function valor(nome: string, dados: Record<string, string>, indice: number): string {
  return dados[`${nome}${indice}`] ?? '';
}

export function linhasDoFormulario(dados: Record<string, string>): LinhaLancamento[] {
  const linhas: LinhaLancamento[] = [];
  for (let indice = 1; indice <= TOTAL_LINHAS_FORMULARIO; indice += 1) {
    const accountId = textoDe(valor('accountId', dados, indice));
    const debito = valor('debito', dados, indice);
    const credito = valor('credito', dados, indice);
    if (!accountId && !debito && !credito) continue;
    linhas.push({
      accountId,
      debitCents: debito ? centavosDe(debito) : 0,
      creditCents: credito ? centavosDe(credito) : 0,
    });
  }
  return linhas;
}

/**
 * Validação local estrita do formulário: débito igual a crédito, valores
 * inteiros positivos e ao menos duas linhas. Nenhuma regra universal é
 * acrescentada; o backend grava, valida a vigência e registra a auditoria.
 */
export function validarLancamento(
  dados: Record<string, string>,
): ResultadoValidacao {
  const description = textoDe(dados.description);
  if (!description) {
    return { ok: false, mensagem: 'Informe a descrição do lançamento. Nada foi gravado.' };
  }

  const linhas = linhasDoFormulario(dados);
  if (linhas.length < 2) {
    return {
      ok: false,
      mensagem: 'Informe ao menos duas linhas de lançamento. Nada foi gravado.',
    };
  }

  let totalDebito = 0;
  let totalCredito = 0;
  for (const linha of linhas) {
    if (!linha.accountId) {
      return { ok: false, mensagem: 'Informe a conta de cada linha. Nada foi gravado.' };
    }
    if (!Number.isSafeInteger(linha.debitCents)
      || !Number.isSafeInteger(linha.creditCents)
      || linha.debitCents < 0 || linha.creditCents < 0) {
      return {
        ok: false,
        mensagem: 'Valores inválidos. Use reais com vírgula ou ponto decimal. Nada foi gravado.',
      };
    }
    if ((linha.debitCents > 0) === (linha.creditCents > 0)) {
      return {
        ok: false,
        mensagem: 'Cada linha deve ter débito ou crédito, nunca ambos e nunca nenhum. Nada foi gravado.',
      };
    }
    totalDebito += linha.debitCents;
    totalCredito += linha.creditCents;
  }

  if (totalDebito === 0 || totalDebito !== totalCredito) {
    return {
      ok: false,
      mensagem: 'Lançamento desbalanceado: o total de débitos deve ser igual ao total de créditos. Nada foi gravado.',
    };
  }

  const entryDate = textoDe(dados.entryDate);
  const periodId = textoDe(dados.periodId);
  return {
    ok: true,
    dados: {
      description,
      lines: linhas,
      ...(entryDate ? { entryDate } : {}),
      ...(periodId ? { periodId } : {}),
    },
  };
}
