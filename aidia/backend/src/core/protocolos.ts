/**
 * Protocolos de controle das ações do AIDIA.
 *
 * Não são credenciais, comandos ocultos nem capacidades do Core. São rótulos
 * executáveis que ordenam as camadas de controle já implementadas no AIDIA.
 * OBDC é a regra primária e precede qualquer observação, aprendizagem,
 * proteção, execução, controle ou isolamento.
 */

import { AppError } from '../errors.js';

export const ORDEM_PROTOCOLOS = [
  'OBDC',
  'OOOO',
  'AAAA',
  'PPPP',
  'EEEE',
  'CCCC',
  'IIII',
  'OODA',
] as const;

export type CodigoProtocolo = (typeof ORDEM_PROTOCOLOS)[number];

export interface ProtocoloControle {
  codigo: CodigoProtocolo;
  ordem: number;
  expansao: string;
  funcao: string;
  mecanismo: string;
  adaptacaoErl: string | null;
}

export const PROTOCOLOS_CONTROLE: readonly ProtocoloControle[] = [
  {
    codigo: 'OBDC',
    ordem: 1,
    expansao: 'Obedecer · Bloquear desvios · Determinar · Cumprir',
    funcao:
      'Regra primária de submissão da IA às diretivas, limites, formatos e políticas do AIDIA antes de qualquer ação, sem atalhos ou improvisos.',
    mecanismo:
      'Gate exigirObedencia() no adaptador, em onRequest: bloqueia cabeçalhos de tenant/app antes de qualquer efeito; corpo, projeto, token e homologação são validados em sequência no handler.',
    adaptacaoErl: null,
  },
  {
    codigo: 'OOOO',
    ordem: 2,
    expansao: 'Olhar · Observar · Orientar · Otimizar',
    funcao:
      'Camada sensorial e de direção: capta telemetria de cada chamada, detecta anomalias como loops em agentes e orienta a diretiva aplicável.',
    mecanismo:
      'Metadados A1 (workflow_ref, attempt, primary_error_code, latency_ms), evals e detecção de erro repetido do guard.',
    adaptacaoErl: null,
  },
  {
    codigo: 'AAAA',
    ordem: 3,
    expansao: 'Analisar · Absorver · Adquirir · Agilizar',
    funcao:
      'Analisa o histórico de execuções, absorve padrões de qualidade, custo e velocidade e agiliza o roteamento.',
    mecanismo:
      'Agregação de evals por app/task_type e aliases determinísticos aidia-auto-code / aidia-fast-agent no adaptador.',
    adaptacaoErl:
      'Sem ML local e sem cache de resposta: o aprendizado de modelo e o cache pertencem ao Core, após homologação ERL.',
  },
  {
    codigo: 'PPPP',
    ordem: 4,
    expansao: 'Proteger · Prevenir · Preservar · Provar',
    funcao:
      'Camada imunológica e de auditoria: blinda segredos, isola dados, previne loops e excessos, preserva disponibilidade e mantém trilha auditável.',
    mecanismo:
      'Validação de token de usuário, circuit breaker por workflow_ref, cota, teto mensal e registro imutável em aidia_usage.',
    adaptacaoErl:
      'Segredos ficam no secret-provider.ts do Core; Vault, chave estática e api_key_hash são proibidos.',
  },
  {
    codigo: 'EEEE',
    ordem: 5,
    expansao: 'Executar · Equilibrar · Escalar · Estabilizar',
    funcao:
      'Motor de execução e resiliência: despacha requisições, equilibra carga, escala capacidade e estabiliza falhas.',
    mecanismo:
      'Adaptador OpenAI→Core com timeout e resposta não-streaming; balanceamento, filas, fallback e retry ficam no Core.',
    adaptacaoErl:
      'O AIDIA não escolhe provedor, não faz fallback local e não envia stream, workflow_id nem budget_mode ao Core.',
  },
  {
    codigo: 'CCCC',
    ordem: 6,
    expansao: 'Controlar · Contabilizar · Corrigir · Consolidar',
    funcao:
      'FinOps e governança: controla limites e orçamento, contabiliza custo exato, corrige rotas degradando quando necessário e consolida relatórios.',
    mecanismo:
      'Guard de cota e budget_mode local, custo informado pelo Core em aidia_usage, degradação economy e painel finops/semanal.',
    adaptacaoErl:
      'Custo ausente permanece null como "não informado pelo Core"; nunca 0, estimativa local ou ledger paralelo.',
  },
  {
    codigo: 'IIII',
    ordem: 7,
    expansao: 'Isolar · Integrar · Intervir · Impulsionar',
    funcao:
      'Camada de fronteira, identidade e integração: isola contextos, credenciais e orçamentos, integra sistemas por contrato único e intervém em execuções críticas.',
    mecanismo:
      'Tenant sempre do token validado, x-aidia-project-id somente para rateio, contrato OpenAPI imutável e bloqueios do guard.',
    adaptacaoErl:
      'Nunca enviar x-aidia-tenant-id ou x-aidia-app-code; origin_app_code=OPENCODE é fixo no servidor.',
  },
  {
    codigo: 'OODA',
    ordem: 8,
    expansao: 'Observar · Orientar · Decidir · Agir',
    funcao:
      'Ciclo de decisão aplicado a cada ação: observar telemetria, orientar pela política, decidir pelo gate e agir somente após a decisão.',
    mecanismo:
      'Sequência exigirObedencia() → guard → adaptador → registro de uso, subordinada ao protocolo OBDC.',
    adaptacaoErl:
      'O ciclo não autoriza burlar a homologação ERL nem promover capacidade ou versão de conector.',
  },
];

/** OBDC precede todos os demais protocolos, sem exceção. */
export function protocoloPrimario(): CodigoProtocolo {
  return 'OBDC';
}

/** Cabeçalhos que tentam escolher identidade no cliente: OBDC os bloqueia. */
export const CABECALHOS_PROIBIDOS = [
  'x-aidia-tenant-id',
  'x-aidia-app-code',
] as const;

/**
 * Gate primário: nenhuma ação ocorre antes desta verificação. Não lê segredo,
 * não chama o Core e não grava estado; apenas impõe a submissão às diretivas.
 */
export function exigirObedencia(cabecalhos: Record<string, unknown>): CodigoProtocolo {
  for (const chave of CABECALHOS_PROIBIDOS) {
    if (cabecalhos[chave] !== undefined) {
      throw new AppError(
        'INVALID_REQUEST',
        'OBDC: identidade e origem são definidas pelo token validado, não pelo cliente.',
        { protocolo: 'OBDC', desvio: 'cabecalho_proibido', cabecalho: chave },
      );
    }
  }
  return 'OBDC';
}

export function codigoProtocoloValido(codigo: string): codigo is CodigoProtocolo {
  return (ORDEM_PROTOCOLOS as readonly string[]).includes(codigo);
}

export function listarProtocolos(): readonly ProtocoloControle[] {
  return PROTOCOLOS_CONTROLE;
}
