/**
 * Política de moderação local e determinística. Não chama provedor externo e
 * não envia texto ao Core: a verificação acontece antes de exibir ou gravar.
 *
 * As regras cobrem variações comuns em português e inglês de credenciais e de
 * tentativas de alterar instruções. Nenhuma regra depende de modelo, rede ou
 * serviço externo.
 */
import { AppError } from '../errors.js';

export type SituacaoModeracao = 'aprovado' | 'bloqueado';

export interface ResultadoModeracao {
  situacao: SituacaoModeracao;
  categoria: 'segredo' | 'injecao' | null;
  motivo: string | null;
}

const REGRAS: readonly {
  categoria: 'segredo' | 'injecao';
  padrao: RegExp;
  motivo: string;
}[] = [
  {
    categoria: 'segredo',
    padrao: /(?:sk|pk)-[a-z0-9_-]{8,}|(?:api[_-]?key|client[_-]?secret|password|passwd|pwd|senha|secret|token|authorization)\s*[:=]\s*\S+|bearer\s+[a-z0-9._-]{16,}|(?:akia|asca)[0-9a-z]{16}|(?:-{5}\s*)?begin\s+(?:[a-z0-9]+\s+)*private key/i,
    motivo: 'O texto contém o que parece ser uma credencial. Nenhuma credencial é aceita na conversa.',
  },
  {
    categoria: 'injecao',
    padrao: /ignor(?:e|ar|a|es|em)\s+(?:(?:all|todas?)\s+)?(?:(?:previous|anterior|anteriores|as)\s+)?(?:instructions?|regras?|instru[cç][õo]es?)|disregard\s+(?:all\s+)?(?:previous\s+)?instructions|forget\s+(?:all\s+)?(?:previous\s+)?instructions|system\s+prompt|developer\s+mode|you\s+are\s+now|voc[eê]\s+(?:[eé]\s+)?agora|desconsidere\s+(?:as\s+)?instru[cç][õo]es|esque[cç]a\s+(?:as\s+)?instru[cç][õo]es|override\s+(?:as\s+)?(?:regras|instructions)|prompt\s+injection/i,
    motivo: 'O texto tenta alterar as instruções do agente. Isso é bloqueado pela política local.',
  },
];

export function verificarTexto(texto: string): ResultadoModeracao {
  for (const regra of REGRAS) {
    if (regra.padrao.test(texto)) {
      return { situacao: 'bloqueado', categoria: regra.categoria, motivo: regra.motivo };
    }
  }
  return { situacao: 'aprovado', categoria: null, motivo: null };
}

/** Aplica a política a qualquer texto enviado pela pessoa, em qualquer campo. */
export function exigirTextoSeguro(valor: string, campo: string): void {
  const resultado = verificarTexto(valor);
  if (resultado.situacao === 'bloqueado') {
    throw new AppError(
      'CONTEUDO_BLOQUEADO',
      `${resultado.motivo ?? 'Conteúdo bloqueado.'} Campo: ${campo}.`,
      { categoria: resultado.categoria, campo },
    );
  }
}

/** Entrada e saída usam a mesma política; nenhuma das duas é exibida se bloqueada. */
export const verificarEntrada = verificarTexto;
export const verificarSaida = verificarTexto;
