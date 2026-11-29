import { PADRAO_APLICOM_V1, type Padrao } from './padrao.js';
import type { Regra, Severidade } from './regras.js';

/** Observações que o SaaS declara ou que a ferramenta consegue medir. */
export interface UsoPadrao {
  cores?: readonly string[];
  /** Cores geradas por cssPaletaPersonalizada(), declaradas pelo consumidor. */
  coresPersonalizadas?: readonly string[];
  contrasteTexto?: number;
  contrasteTextoGrande?: number;
  familiaFonte?: string;
  tamanhosFonte?: readonly string[];
  pesosFonte?: readonly string[];
  espacamentos?: readonly string[];
  raios?: readonly string[];
  classes?: readonly string[];
  estadosBotao?: readonly string[];
  estilosInline?: boolean;
  regioesShell?: readonly string[];
  breakpoints?: readonly string[];
  densidades?: readonly string[];
  focoVisivel?: boolean;
  movimentoReduzido?: boolean;
  usaApiOuTenant?: boolean;
  cssLocal?: boolean;
}

export interface Violacao {
  regraId: string;
  titulo: string;
  severidade: Severidade;
  mensagem: string;
}

export interface RelatorioConformidade {
  padrao: string;
  versao: string;
  conforme: boolean;
  totalRegras: number;
  violacoes: Violacao[];
  naoVerificaveis: string[];
}

function permitidos(regra: Regra): readonly string[] {
  const valor = regra.parametros.permitidos
    ?? regra.parametros.exigidos
    ?? regra.parametros.permitidas
    ?? [];
  return Array.isArray(valor) ? valor as readonly string[] : [];
}

/**
 * Compara cores de forma equivalente: `#ffffff`, `#fff` e `rgb(255, 255, 255)`
 * são a mesma cor do padrão. O canal alfa não muda a identidade da cor.
 * Valores que não são cor (px, rem, pesos, classes) seguem intactos.
 */
export function normalizarValor(valor: string): string {
  const texto = valor.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(texto);
  if (hex) {
    let digitos = hex[1];
    if (digitos.length === 3 || digitos.length === 4) {
      digitos = digitos.slice(0, 3).split('').map((digito) => digito + digito).join('');
    } else {
      digitos = digitos.slice(0, 6);
    }
    const canais = [0, 2, 4].map((indice) => parseInt(digitos.slice(indice, indice + 2), 16));
    return `rgb(${canais.join(', ')})`;
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(texto);
  if (rgb) return `rgb(${rgb[1]}, ${rgb[2]}, ${rgb[3]})`;
  return texto;
}

function dentroDoConjunto(
  valores: readonly string[] | undefined,
  conjunto: readonly string[],
): boolean {
  if (!valores) return true;
  const normalizados = new Set(conjunto.map(normalizarValor));
  return valores.every((item) => normalizados.has(normalizarValor(item)));
}

interface ResultadoRegra {
  verificavel: boolean;
  mensagem: string | null;
}

function avaliar(regra: Regra, uso: UsoPadrao): ResultadoRegra {
  const falha = (mensagem: string): ResultadoRegra => ({ verificavel: true, mensagem });
  const ok = (): ResultadoRegra => ({ verificavel: true, mensagem: null });
  const ignorado = (): ResultadoRegra => ({ verificavel: false, mensagem: null });
  const conjunto = permitidos(regra);

  switch (regra.id) {
    case 'CX-COR-001':
      return uso.cores === undefined
        ? ignorado()
        : dentroDoConjunto(
          uso.cores,
          [...conjunto, ...(uso.coresPersonalizadas ?? [])],
        )
          ? ok()
          : falha('Foi encontrada cor fora da paleta do padrão.');
    case 'CX-COR-002':
      if (uso.contrasteTexto === undefined && uso.contrasteTextoGrande === undefined) {
        return ignorado();
      }
      if (uso.contrasteTexto !== undefined && uso.contrasteTexto < 4.5) {
        return falha('Contraste do texto normal abaixo de 4,5:1.');
      }
      if (uso.contrasteTextoGrande !== undefined && uso.contrasteTextoGrande < 3) {
        return falha('Contraste do texto grande abaixo de 3:1.');
      }
      return ok();
    case 'CX-TIP-001':
      return uso.familiaFonte === undefined
        ? ignorado()
        : uso.familiaFonte === regra.parametros.familia
          ? ok()
          : falha('Família tipográfica diferente do padrão.');
    case 'CX-TIP-002':
      return uso.tamanhosFonte === undefined
        ? ignorado()
        : dentroDoConjunto(uso.tamanhosFonte, conjunto)
          ? ok()
          : falha('Tamanho de fonte fora da escala publicada.');
    case 'CX-TIP-003':
      return uso.pesosFonte === undefined
        ? ignorado()
        : dentroDoConjunto(uso.pesosFonte, conjunto)
          ? ok()
          : falha('Peso de fonte não publicado.');
    case 'CX-ESP-001':
      return uso.espacamentos === undefined
        ? ignorado()
        : dentroDoConjunto(uso.espacamentos, conjunto)
          ? ok()
          : falha('Espaçamento fora da escala publicada.');
    case 'CX-ESP-002':
      return uso.raios === undefined
        ? ignorado()
        : dentroDoConjunto(uso.raios, conjunto)
          ? ok()
          : falha('Raio de borda não publicado.');
    case 'CX-COMP-001': {
      const publicadas = new Set(
        (Array.isArray(regra.parametros.classes) ? regra.parametros.classes : []).map(String),
      );
      const prefixo = String(regra.parametros.prefixo ?? 'cm-');
      return uso.classes === undefined
        ? ignorado()
        : uso.classes.every((classe) => classe.startsWith(prefixo) && publicadas.has(classe))
          ? ok()
          : falha('Classe visual não publicada no padrão (prefixo cm- obrigatório).');
    }
    case 'CX-COMP-002':
      return uso.estadosBotao === undefined
        ? ignorado()
        : conjunto.every((estado) => uso.estadosBotao?.includes(estado))
          ? ok()
          : falha('Botão não cobre todos os estados exigidos.');
    case 'CX-COMP-003':
      return uso.estilosInline === undefined
        ? ignorado()
        : uso.estilosInline
          ? falha('Estilo inline encontrado no aplicativo.')
          : ok();
    case 'CX-LAY-001':
      return uso.regioesShell === undefined
        ? ignorado()
        : conjunto.every((regiao) => uso.regioesShell?.includes(regiao))
          ? ok()
          : falha('Shell sem todas as regiões obrigatórias.');
    case 'CX-LAY-002':
      return uso.breakpoints === undefined
        ? ignorado()
        : dentroDoConjunto(uso.breakpoints, conjunto)
          ? ok()
          : falha('Breakpoint fora do padrão.');
    case 'CX-LAY-003':
      return uso.densidades === undefined
        ? ignorado()
        : dentroDoConjunto(uso.densidades, conjunto)
          ? ok()
          : falha('Densidade não publicada.');
    case 'CX-ACE-001':
      return uso.focoVisivel === undefined
        ? ignorado()
        : uso.focoVisivel
          ? ok()
          : falha('Foco visível não garantido.');
    case 'CX-ACE-002':
      return uso.movimentoReduzido === undefined
        ? ignorado()
        : uso.movimentoReduzido
          ? ok()
          : falha('prefers-reduced-motion não respeitado.');
    case 'CX-FRO-001':
      return uso.usaApiOuTenant === undefined
        ? ignorado()
        : uso.usaApiOuTenant
          ? falha('APLICOM Vision contém código de API, tenant ou credencial.')
          : ok();
    case 'CX-FRO-002':
      return uso.cssLocal === undefined
        ? ignorado()
        : uso.cssLocal
          ? falha('Aplicativo define CSS próprio em vez de consumir o padrão.')
          : ok();
    default:
      return ignorado();
  }
}

/**
 * Diz se o uso observado está dentro do padrão escolhido. Nada aqui conhece
 * domínio, aplicativo específico ou fornecedor — apenas regras de aparência e
 * composição.
 */
export function validarUso(
  observado: UsoPadrao,
  padrao: Padrao = PADRAO_APLICOM_V1,
): RelatorioConformidade {
  // Lista vazia não é prova de conformidade: é ausência de observação.
  const uso: UsoPadrao = { ...observado };
  const listas = [
    'cores', 'coresPersonalizadas', 'tamanhosFonte', 'pesosFonte', 'espacamentos', 'raios',
    'classes', 'estadosBotao', 'regioesShell', 'breakpoints', 'densidades',
  ] as const;
  for (const chave of listas) {
    if (uso[chave]?.length === 0) delete uso[chave];
  }

  const violacoes: Violacao[] = [];
  const naoVerificaveis: string[] = [];

  for (const regra of padrao.regras) {
    const resultado = avaliar(regra, uso);
    if (resultado.mensagem) {
      violacoes.push({
        regraId: regra.id,
        titulo: regra.titulo,
        severidade: regra.severidade,
        mensagem: resultado.mensagem,
      });
    } else if (!resultado.verificavel) {
      naoVerificaveis.push(regra.id);
    }
  }

  return {
    padrao: padrao.codigo,
    versao: padrao.versao,
    conforme: !violacoes.some((violacao) => violacao.severidade === 'obrigatoria'),
    totalRegras: padrao.regras.length,
    violacoes,
    naoVerificaveis,
  };
}
