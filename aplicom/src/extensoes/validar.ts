import { resolve } from 'node:path';
import { COMPONENTES_BASE } from '../motor/base.js';
import { MANIFESTOS_APLICACOES, ORDEM_PERFIS } from '../motor/manifestos/aplicacoes/indice.js';
import { DEPENDENCIAS_MANIFESTADAS } from '../motor/manifestos/dependencias.js';
import { MANIFESTOS_EVENTOS } from '../motor/manifestos/eventos/indice.js';
import { MANIFESTOS_FERRAMENTAS } from '../motor/manifestos/ferramentas/indice.js';
import { validarDerivados, validarManifestos } from './manifestos.js';
import {
  criarContextoRepositorio,
  raizPadraoRepositorio,
  validarRepositorioExtensao,
  verificarKernelHttp,
} from './repositorio.js';
import {
  CODIGO_VALIDADOR,
  VERSAO_VALIDADOR,
  type ConjuntoManifestos,
  type EntradaValidacaoExtensao,
  type RelatorioExtensao,
} from './tipos.js';

/** Conjunto corrente dos manifestos MA, MF, ME, dependências, perfis e Base. */
export function conjuntoPadraoManifestos(): ConjuntoManifestos {
  return {
    aplicacoes: MANIFESTOS_APLICACOES,
    ferramentas: MANIFESTOS_FERRAMENTAS,
    eventos: MANIFESTOS_EVENTOS,
    dependencias: DEPENDENCIAS_MANIFESTADAS,
    ordemPerfis: ORDEM_PERFIS,
    base: COMPONENTES_BASE,
  };
}

/**
 * Validador único de extensão: regras puras dos manifestos, equivalência dos
 * catálogos derivados e drift contra o repositório (config, rotas, env, seed,
 * OpenAPI, SQL de publicação, papéis, eventos, fronteiras, segredos e kit).
 */
export function validarExtensao(
  entrada: EntradaValidacaoExtensao = {},
): RelatorioExtensao {
  const raiz = resolve(entrada.raiz ?? raizPadraoRepositorio());
  const padrao = conjuntoPadraoManifestos();
  const conjunto: ConjuntoManifestos = {
    ...padrao,
    ...entrada.manifestos,
  };

  const violacoes: string[] = [
    ...validarManifestos(conjunto),
    ...validarDerivados(),
  ];
  const naoVerificaveis: string[] = [];

  const ctx = criarContextoRepositorio(raiz, entrada.substituicoes);
  const repositorio = validarRepositorioExtensao(ctx, conjunto);
  violacoes.push(...repositorio.violacoes);

  // O kernel HTTP é conferido também isoladamente para o relatório público.
  const kernel = verificarKernelHttp({ raiz, substituicoes: entrada.substituicoes });
  if (!kernel.conforme && !repositorio.violacoes.some((v) => v.startsWith('[KERNEL]'))) {
    violacoes.push(...kernel.divergencias.map((d) => `[KERNEL] ${d}`));
  }

  for (const app of conjunto.aplicacoes) {
    if (!ctx.ler(`${app.repositorio}/backend/.env.example`)) {
      naoVerificaveis.push(
        `${app.codigo}: .env.example ausente em ${app.repositorio}/backend; drift de env não aplicável.`,
      );
    }
  }
  if (!ctx.ler('aplicom-aidia/backend/.env.example')) {
    naoVerificaveis.push('APLICOM_AIDIA: .env.example ausente; drift de env não aplicável.');
  }

  return {
    codigo: CODIGO_VALIDADOR,
    versao: VERSAO_VALIDADOR,
    raiz,
    conforme: violacoes.length === 0,
    violacoes,
    verificacoes: repositorio.verificacoes,
    naoVerificaveis,
  };
}

export {
  CODIGO_VALIDADOR,
  VERSAO_VALIDADOR,
  type ConjuntoManifestos,
  type EntradaValidacaoExtensao,
  type RelatorioExtensao,
};
