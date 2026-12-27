import type { ManifestoAplicacao } from '../tipos.js';
import { manifestoAplicacao as aplicomIavendai } from './aplicom-iavendai.js';
import { manifestoAplicacao as aplicomRcafacil } from './aplicom-rcafacil.js';
import { manifestoAplicacao as aplicomOficina } from './aplicom-oficina.js';
import { manifestoAplicacao as webnetshop } from './webnetshop.js';
import { manifestoAplicacao as aplicomErlog } from './aplicom-erlog.js';
import { manifestoAplicacao as aplicomErlmail } from './aplicom-erlmail.js';
import { manifestoAplicacao as aplicomErlpay } from './aplicom-erlpay.js';
import { manifestoAplicacao as aplicomErlpresto } from './aplicom-erlpresto.js';
import { manifestoAplicacao as aplicomErlquesty } from './aplicom-erlquesty.js';
import { manifestoAplicacao as aplicomErly } from './aplicom-erly.js';
import { manifestoAplicacao as aplicomConvens } from './aplicom-convens.js';
import { manifestoAplicacao as aplicomClinic } from './aplicom-clinic.js';

/** MA oficiais na ordem do catálogo público; a AIDIA é a 6ª Base e não entra aqui. */
export const MANIFESTOS_APLICACOES: readonly ManifestoAplicacao[] = [
  aplicomIavendai,
  aplicomRcafacil,
  aplicomOficina,
  webnetshop,
  aplicomErlog,
  aplicomErlmail,
  aplicomErlpay,
  aplicomErlpresto,
  aplicomErlquesty,
  aplicomErly,
  aplicomConvens,
  aplicomClinic,
] as const;

/** Ordem estável dos perfis derivados dos manifestos. */
export const ORDEM_PERFIS: readonly string[] = ["APLICOM_RCAFACIL","ERLMAIL","ERLPAY","ERLPRESTO","APLICOM_OFICINA","APLICOM_IAVENDAI","WEBNETSHOP","ERLOG","ERLQUESTY","APLICOM_ERLY","APLICOM_CONVENS","APLICOM_CLINIC"] as const;

export function obterManifestoAplicacao(codigo: string): ManifestoAplicacao | undefined {
  return MANIFESTOS_APLICACOES.find((manifesto) => manifesto.codigo === codigo);
}
