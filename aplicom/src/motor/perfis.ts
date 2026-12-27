import {
  MANIFESTOS_APLICACOES,
  ORDEM_PERFIS,
} from './manifestos/aplicacoes/indice.js';
import type {
  FatiaBase,
  ManifestoAplicacao,
  Particularidade,
  PerfilAplicativo,
} from './manifestos/tipos.js';

export type { FatiaBase, Particularidade, PerfilAplicativo };

/**
 * UM-006/UM-010: cada aplicação filha recebe da base geral somente o que lhe
 * pertence. A particularidade do domínio fica isolada no backend da própria
 * aplicação — o "segundo backend", distinto do Core. As 12 aplicações filhas
 * estão em PERFIS_APLICATIVOS (derivados dos manifestos MA); a AIDIA é a 6ª
 * Base, de governança de IA, e tem perfil próprio fora desse catálogo.
 */
function perfilDe(manifesto: ManifestoAplicacao): PerfilAplicativo {
  return {
    codigo: manifesto.codigo,
    publico: manifesto.publico,
    fatiasBase: manifesto.fatiasBase,
    particularidades: manifesto.particularidades,
    backendProprio: manifesto.backendProprio,
    bancoProprio: manifesto.bancoProprio,
    ...(manifesto.especialidades ? { especialidades: manifesto.especialidades } : {}),
  };
}

const MANIFESTOS_POR_CODIGO = new Map(
  MANIFESTOS_APLICACOES.map((manifesto) => [manifesto.codigo, manifesto] as const),
);

export const PERFIS_APLICATIVOS: readonly PerfilAplicativo[] = ORDEM_PERFIS.map((codigo) => {
  const manifesto = MANIFESTOS_POR_CODIGO.get(codigo);
  if (!manifesto) {
    throw new Error(`Perfil sem manifesto de aplicação (MA): ${codigo}`);
  }
  return perfilDe(manifesto);
});

export function obterPerfil(codigo: string): PerfilAplicativo | undefined {
  return PERFIS_APLICATIVOS.find((perfil) => perfil.codigo === codigo);
}

/** Perfil da 6ª Base (APLICOM AIDIA), fora do catálogo das 12 filhas. */
export interface PerfilBaseAidia {
  codigo: 'APLICOM_AIDIA';
  publico: string;
  particularidades: readonly Particularidade[];
  backendProprio: boolean;
  bancoProprio: boolean;
  responsabilidades: readonly string[];
  fronteiras: readonly string[];
  /** Catálogos e políticas são globais; consumo e decisões são escopados. */
  escopoEstado: 'tenant_app_projeto';
  guardaSegredos: false;
  executaCapacidades: false;
}

export const PERFIL_BASE_AIDIA: PerfilBaseAidia = {
  codigo: 'APLICOM_AIDIA',
  publico: 'Empresas que contratam planos e cotas de IA',
  particularidades: [
    { nome: 'Planos e catálogo', isolamento: 'backend_do_aplicativo', descricao: 'Planos por tenant com limites de requisições, tokens e preço; nenhum modelo é publicado sem homologação ERL.' },
    { nome: 'Assinaturas e ciclos', isolamento: 'backend_do_aplicativo', descricao: 'Upgrade imediato e downgrade no início do ciclo, com pausa e cancelamento no backend do aplicativo.' },
    { nome: 'Cotas e rateio por projeto', isolamento: 'backend_do_aplicativo', descricao: 'Rateio determinístico por projeto e verificação de cota antes de qualquer chamada ao Core.' },
    { nome: 'Consumo e relatórios', isolamento: 'backend_do_aplicativo', descricao: 'Registro idempotente de consumo; custo financeiro apenas quando devolvido pelo Core.' },
    { nome: 'Gate de capacidades a homologar', isolamento: 'backend_do_aplicativo', descricao: 'ai.completion, embedding.create e payment.charge retornam 403 antes de validar corpo, sem chamada ao Core, sem execução e sem estado.' },
  ],
  backendProprio: true,
  bancoProprio: true,
  responsabilidades: [
    'Catalogar políticas, planos e cotas por tenant',
    'Avaliar, medir e limitar o consumo por aplicativo e projeto',
    'Aplicar protocolos de controle com gatilho explícito e STANDBY_FIRST',
  ],
  fronteiras: [
    'Não guarda segredo de provedor nem chave de modelo',
    'Não escolhe provedor, não faz fallback local e não estima custo',
    'Não executa capacidades: o Core é o único executor, guardião de segredos e fonte de custo',
    'Não duplica a parte conversacional dos aplicativos; o espelho do ERLy é configuração e escopo',
  ],
  escopoEstado: 'tenant_app_projeto',
  guardaSegredos: false,
  executaCapacidades: false,
};

/** A AIDIA é a 6ª Base, mas governa IA sem guardar segredo nem executar capacidade. */
export function aidiaRespeitaFronteiras(codigo: string): boolean {
  return codigo === PERFIL_BASE_AIDIA.codigo
    && PERFIL_BASE_AIDIA.guardaSegredos === false
    && PERFIL_BASE_AIDIA.executaCapacidades === false
    && PERFIL_BASE_AIDIA.escopoEstado === 'tenant_app_projeto';
}

/** Nenhuma particularidade pode ser implementada na base ou no Core. */
export function particularidadesIsoladas(codigo: string): boolean {
  const perfil = obterPerfil(codigo);
  return perfil !== undefined
    && perfil.particularidades.every((item) => item.isolamento === 'backend_do_aplicativo');
}

/** Um aplicativo com backend próprio usa o Core como primeiro backend. */
export function usaSegundoBackend(codigo: string): boolean {
  return obterPerfil(codigo)?.backendProprio ?? false;
}
