/**
 * Protocolos de controle das ações do AIDIA.
 *
 * Não são credenciais, comandos ocultos nem capacidades do Core. São rótulos
 * executáveis que ordenam as camadas de controle já implementadas no AIDIA.
 * A consolidação EI DI EI mantém cinco códigos, em ordem fixa:
 * OBDC → IIII → PPPP → OODA → EEEE. OBDC é a regra primária e o modo padrão
 * é STANDBY_FIRST: nada começa sozinho e toda gravação exige gatilho e
 * confirmação prévia.
 */

import { AppError } from '../errors.js';

export const ORDEM_PROTOCOLOS = ['OBDC', 'IIII', 'PPPP', 'OODA', 'EEEE'] as const;

export type CodigoProtocolo = (typeof ORDEM_PROTOCOLOS)[number];

/** Política padrão: a IA fica em espera e só age por gatilho explícito. */
export const MODO_ATIVACAO = 'STANDBY_FIRST' as const;

export interface PoliticaAtivacao {
  modo: typeof MODO_ATIVACAO;
  ativacaoEspontanea: false;
  gatilhoObrigatorio: true;
  confirmacaoParaGravacao: true;
  eventosEncerradosSemModelo: true;
}

export const POLITICA_ATIVACAO: PoliticaAtivacao = {
  modo: MODO_ATIVACAO,
  ativacaoEspontanea: false,
  gatilhoObrigatorio: true,
  confirmacaoParaGravacao: true,
  eventosEncerradosSemModelo: true,
};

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
      'Regra primária de submissão da IA às diretivas, limites, formatos e políticas do AIDIA antes de qualquer ação, sem atalhos ou improvisos. Nenhuma ativação espontânea: o modo padrão é STANDBY_FIRST.',
    mecanismo:
      'Gate exigirObedencia() no adaptador, em onRequest: bloqueia cabeçalhos de tenant/app antes de qualquer efeito; corpo, projeto, token e homologação são validados em sequência no handler. Toda gravação exige gatilho e confirmação prévia; eventos encerrados são registrados sem modelo generativo.',
    adaptacaoErl: null,
  },
  {
    codigo: 'IIII',
    ordem: 2,
    expansao: 'Isolar · Integrar · Intervir · Impulsionar',
    funcao:
      'Camada de fronteira, identidade, integração e cirurgia de contexto: isola contextos, credenciais e orçamentos, integra sistemas por contrato único, intervém em execuções críticas e trata a entrada de forma cirúrgica, mapeando só o necessário, minimizando tokens, mascarando dados sensíveis e moldando o envelope exato.',
    mecanismo:
      'Tenant sempre do token validado, x-aidia-project-id somente para rateio, contrato OpenAPI imutável, payload mínimo sem PII nem segredo, bloqueios do guard e intervenção apenas após decisão registrada.',
    adaptacaoErl:
      'Nunca enviar x-aidia-tenant-id ou x-aidia-app-code; origin_app_code=OPENCODE é fixo no servidor; PII, credenciais e dados sensíveis não entram no payload.',
  },
  {
    codigo: 'PPPP',
    ordem: 3,
    expansao: 'Proteger · Prevenir · Preservar · Provar',
    funcao:
      'Camada imunológica, de auditoria e FinOps: blinda segredos, previne loops e excessos, preserva disponibilidade, controla cotas e orçamento, contabiliza custo exato, corrige por degradação controlada, consolida relatórios e mantém trilha auditável.',
    mecanismo:
      'Validação de token de usuário, circuit breaker por workflow_ref, cota, teto mensal, custo informado pelo Core em aidia_usage, degradação economy, painel finops/semanal e registro imutável.',
    adaptacaoErl:
      'Segredos ficam no secret-provider.ts do Core; Vault, chave estática e api_key_hash são proibidos. Custo ausente permanece null como "não informado pelo Core"; nunca 0, estimativa local ou ledger paralelo.',
  },
  {
    codigo: 'OODA',
    ordem: 4,
    expansao: 'Observar · Orientar · Decidir · Agir',
    funcao:
      'Camada sensorial, analítica e de decisão: observa telemetria de cada chamada, detecta anomalias e loops, analisa histórico de qualidade, custo e velocidade, orienta pela política, decide pelo gate e age somente após a decisão.',
    mecanismo:
      'Metadados A1 (workflow_ref, attempt, primary_error_code, latency_ms), evals, agregação por app_code + task_type, aliases determinísticos aidia-auto-code / aidia-fast-agent e sequência exigirObedencia() → guard → adaptador → registro de uso.',
    adaptacaoErl:
      'Sem ML local e sem cache de resposta: aprendizado de modelo e cache pertencem ao Core após homologação ERL. Evals são determinísticos e nenhuma decisão contorna o OBDC.',
  },
  {
    codigo: 'EEEE',
    ordem: 5,
    expansao: 'Executar · Equilibrar · Escalar · Estabilizar',
    funcao:
      'Motor de execução, resiliência e fechamento: despacha requisições, equilibra carga, escala capacidade, estabiliza falhas, registra custo e tokens reais, rastreia o retorno até workflow_id e solicitante, responde no contrato exato e revisa o resultado.',
    mecanismo:
      'Adaptador OpenAI→Core com timeout e resposta não-streaming; registro de custo real e tokens no ledger, rastreio de workflow_ref e solicitante, resposta no contrato existente e revisão pós-auditoria. Balanceamento, filas, fallback e retry ficam no Core.',
    adaptacaoErl:
      'O AIDIA não escolhe provedor, não faz fallback local e não envia stream, workflow_id nem budget_mode ao Core. Nenhum protocolo autoriza burlar a homologação ERL ou promover capacidade.',
  },
];

/** OBDC precede todos os demais protocolos, sem exceção. */
export function protocoloPrimario(): CodigoProtocolo {
  return 'OBDC';
}

/** Modo padrão de ativação: a IA espera gatilho explícito antes de agir. */
export function modoAtivacao(): typeof MODO_ATIVACAO {
  return MODO_ATIVACAO;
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
