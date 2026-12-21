/**
 * Manual de uso do ecossistema. Base de conhecimento LOCAL, CURADA e
 * DETERMINÍSTICA: o agente responde consultando documentação oficial, sem
 * modelo de linguagem, sem provedor, sem sync externo e sem invenção.
 *
 * Toda resposta carrega a fonte. Se não há fundamento, o agente diz isso.
 */
export interface TopicoManual {
  id: string;
  titulo: string;
  app: string;
  palavras: readonly string[];
  resumo: string;
  fonte: string;
}

export const TOPICOS_MANUAL: readonly TopicoManual[] = [
  {
    id: 'ecossistema',
    titulo: 'Visão geral do ecossistema APLICOM',
    app: 'APLICOM',
    palavras: ['ecossistema', 'geral', 'visao', 'sistema', 'arquitetura', 'como', 'funciona', 'aplicom'],
    resumo: 'O ecossistema APLICOM tem 6 Base (aplicom/@aplicom/base, APLICOM Core, APLICOM Back, APLICOM Vision, APLICOM Fiscaly e APLICOM AIDIA) e as 12 aplicações filhas: classixmail, classixpay, classixpresto, classixquesty, oficina, rcafacil, webnetshop, entregas, ERLy (agente principal), IAVENDAI, CONVENS e APLICOM CLINIC. Não existe categoria orquestrador. APLICOM CLINIC tem fatia implementada em agenda e pacientes (cadastro de pacientes e agendamento/cancelamento de consultas). O ERLy é o agente principal; cada app consome somente sua parte conversacional, como espelho de configuração, sem copiar código. Capacidades clínicas externas permanecem fail-closed (403 CAPABILITY_NOT_PUBLISHED) antes de qualquer chamada ao Core, gravação em executions ou mudança de estado.',
    fonte: 'PROTOCOLO_OPERACIONAL.md',
  },
  {
    id: 'hierarquia',
    titulo: 'Hierarquia canônica: 6 Base e 12 aplicações filhas',
    app: 'APLICOM',
    palavras: ['hierarquia', 'base', 'aplicacoes', 'filhas', 'estrutura', 'camada'],
    resumo: 'A hierarquia canônica tem dois níveis: 6 Base (aplicom, APLICOM Core, APLICOM Back, APLICOM Vision, APLICOM Fiscaly e APLICOM AIDIA) e as 12 aplicações filhas (classixmail, classixpay, classixpresto, classixquesty, oficina, rcafacil, webnetshop, entregas, ERLy como agente principal, IAVENDAI, CONVENS e APLICOM CLINIC). Todas são aplicações filhas; não existe categoria orquestrador. A AIDIA é a 6ª Base, de governança de IA, e governa IA sem guardar segredos e sem executar capacidades: o Core continua sendo o executor, guardião de segredos e fonte de custo. Estado global convive com estado escopado por tenant, aplicativo e projeto.',
    fonte: 'PROTOCOLO_OPERACIONAL.md',
  },
  {
    id: 'core',
    titulo: 'APLICOM Core',
    app: 'APLICOM Core',
    palavras: ['core', 'autorizacao', 'execucao', 'servicos', 'execute', 'capacidade', 'token', 'jwks'],
    resumo: 'O Core é o primeiro backend: identidade, MFA, tenant, políticas, autorização de capacidade, execução, idempotência, auditoria, medição e segredos. Nenhum aplicativo guarda chave privada de modelo; a execução acontece em /api/v1/services/execute.',
    fonte: 'aplicom-core/README.md',
  },
  {
    id: 'base',
    titulo: 'Base única @aplicom/base',
    app: 'APLICOM',
    palavras: ['base', 'contratos', 'contrato', 'pacote', 'erros', 'catalogo', 'unica', 'unico'],
    resumo: 'A base única é o pacote @aplicom/base, que concentra contratos, erros, catálogo de capacidades, perfis e regras universais. O antigo @aplicom/contracts foi absorvido e removido: não existe segunda versão de contrato.',
    fonte: 'aplicom/README.md',
  },
  {
    id: 'vision',
    titulo: 'APLICOM Vision — layout',
    app: 'APLICOM Vision',
    palavras: ['vision', 'layout', 'design', 'css', 'tema', 'shell', 'interface', 'visual', 'v1'],
    resumo: 'O Vision publica exclusivamente aparência: tokens de design, componentes e regiões do shell no padrão APLICOM_V1. O aplicativo consome os CSS publicados; não cria CSS local, estilo inline, lógica de negócio, tenant nem chamada de API na camada de layout.',
    fonte: 'aplicom-vision/README.md',
  },
  {
    id: 'back',
    titulo: 'APLICOM Back — padrão de dados',
    app: 'APLICOM Back',
    palavras: ['back', 'dados', 'rls', 'migracao', 'tenant', 'schema', 'tabela', 'banco', 'repositorio'],
    resumo: 'O APLICOM Back publica APLICOM_DADOS_V1 (DB-001 a DB-012): tenant_id nas tabelas sob RLS, carimbo temporal, RLS ENABLE e FORCE com app.current_tenant, migrações versionadas, banco próprio por aplicativo e proibição de BYPASSRLS.',
    fonte: 'aplicom-back/README.md',
  },
  {
    id: 'fiscaly',
    titulo: 'APLICOM Fiscaly — norma fiscal',
    app: 'APLICOM Fiscaly',
    palavras: ['fiscal', 'fiscaly', 'tributario', 'ibs', 'cbs', 'imposto', 'cst', 'cfop', 'ncm', 'catalogo'],
    resumo: 'O Fiscaly publica a norma fiscal comum: catálogos versionados, domínios fechados, aritmética em centavos e validação determinística. Não guarda tenant, credencial, certificado, HTTP ou tela, e não publica CST, cClassTrib, CFOP, NCM ou alíquota sem fonte e versão declaradas.',
    fonte: 'aplicom-fiscaly/README.md',
  },
  {
    id: 'identidade',
    titulo: 'Identidade, login e MFA',
    app: 'APLICOM Core',
    palavras: ['login', 'mfa', 'senha', 'usuario', 'jwt', 'token', 'sessao', 'autenticar', 'acessar'],
    resumo: 'O usuário faz login e MFA no Core. O Core emite JWT RS256 com app_id, tenant_id, subject_type e scope; cada backend valida o token pelo JWKS público. Token com scope mfa_pending ou de outra finalidade é recusado antes de qualquer dado.',
    fonte: 'GUIA_EXECUCAO.md',
  },
  {
    id: 'tenant',
    titulo: 'Isolamento por tenant',
    app: 'APLICOM',
    palavras: ['tenant', 'empresa', 'isolamento', 'rls', 'contexto', 'outro', 'alheio', 'dados'],
    resumo: 'O tenant vem do token validado, nunca do corpo da requisição. O banco aplica RLS fail-closed por tenant_id e os repositórios filtram novamente; divergência entre token e corpo resulta em erro. Documento de um tenant nunca entra no contexto de outro.',
    fonte: 'PROTOCOLO_OPERACIONAL.md',
  },
  {
    id: 'capacidades',
    titulo: 'Capacidades e homologação ERL',
    app: 'APLICOM Core',
    palavras: ['homologacao', 'homologar', 'capacidade', 'erlb', 'erl', 'd17', 'a_homologar', 'modelo', 'publicar'],
    resumo: 'Somente email.send é executável, como demo determinística (echo). As demais capacidades ficam a homologar: sem documentação oficial do fornecedor e autorização ERL, não são reais e não podem ser apresentadas como disponíveis. O bloqueio é fail-closed, antes de corpo, Core, execução e estado.',
    fonte: 'aplicom/src/motor/capacidades.ts',
  },
  {
    id: 'idempotencia',
    titulo: 'Idempotência, execução e auditoria',
    app: 'APLICOM Core',
    palavras: ['idempotencia', 'execucao', 'auditoria', 'trace', 'execution', 'chave', 'log'],
    resumo: 'Efeitos externos passam pelo Core com chave de idempotência e x-trace-id. O resultado traz execution_id; o aplicativo registra execution_id e trace_id. Repetir a mesma chave reaproveita o resultado, sem duplicar efeito.',
    fonte: 'aplicom/README.md',
  },
  {
    id: 'governanca',
    titulo: 'Governança: uma fatia por vez',
    app: 'APLICOM',
    palavras: ['governanca', 'fatia', 'autorizacao', 'escopo', 'spec', 'regra', 'aprovacao', 'proximo', 'passo'],
    resumo: 'Uma fatia por vez, com autorização expressa e específica para mudanças persistentes. SPEC é alvo normativo e só muda com autorização. Nada de provedor, chave de modelo, sync externo, licença, Premium, MCP ou integração externa sem decisão formal.',
    fonte: 'PROTOCOLO_OPERACIONAL.md',
  },
  {
    id: 'validacao',
    titulo: 'Validação encadeada',
    app: 'APLICOM',
    palavras: ['validacao', 'teste', 'cadeia', 'build', 'npm', 'auditoria', 'hash', 'openapi', 'etalo'],
    resumo: 'A cadeia encadeada executa build e testes da base, do Core, do Back, do Vision e de cada aplicativo, além dos validadores APLICOM_DADOS_V1 e APLICOM_V1. As duas cópias do OpenAPI devem manter o mesmo hash SHA-256. O número de etapas cresce conforme novas fatias são entregues.',
    fonte: 'GUIA_EXECUCAO.md',
  },
  {
    id: 'pmeu',
    titulo: 'PMEU 1.2',
    app: 'APLICOM',
    palavras: ['pmeu', 'validacao', 'cruzada', 'homologado', 'homologacao', 'versao'],
    resumo: 'O PMEU 1.2 é candidato à validação cruzada e não está homologado. O pacote existe, mas aguarda limpeza editorial antes da distribuição, sem acesso aos aplicativos consolidados.',
    fonte: 'PROTOCOLO_OPERACIONAL.md',
  },
  {
    id: 'custo',
    titulo: 'Custo financeiro do consumo de IA',
    app: 'APLICOM AIDIA',
    palavras: ['custo', 'preco', 'financeiro', 'ledger', 'centavos', 'valor', 'cobranca'],
    resumo: 'A API do Core ainda não expõe o custo financeiro do ledger. Por isso nenhum aplicativo estima valor localmente: o relatório mostra “não informado pelo Core”.',
    fonte: 'aplicom-aidia/README.md',
  },
  {
    id: 'aidia',
    titulo: 'APLICOM AIDIA — planos, cotas e assinaturas',
    app: 'APLICOM AIDIA',
    palavras: ['aidia', 'plano', 'cota', 'assinatura', 'rateio', 'consumo', 'ia', 'upgrade', 'downgrade'],
    resumo: 'A AIDIA é a 6ª Base, de governança de IA: planos por tenant, assinaturas com upgrade imediato e downgrade no ciclo, cotas com rateio determinístico por projeto e consumo idempotente. Não guarda segredo de provedor, não escolhe modelo, não executa capacidade e não estima custo; o Core é o executor, guardião de segredos e fonte de custo. Usa o banco aplicom_aidia e a role aidia_app sem BYPASSRLS, com estado escopado por tenant, app e projeto.',
    fonte: 'aplicom-aidia/README.md',
  },
  {
    id: 'erly',
    titulo: 'APLICOM ERLy — agente e manual de uso',
    app: 'APLICOM ERLy',
    palavras: ['erly', 'agente', 'manual', 'conversa', 'ajuda', 'duvida', 'pergunta', 'resposta', 'documentacao'],
    resumo: 'O ERLy é o agente principal do ecossistema: conversa com o usuário, conhece o sistema e serve como manual de uso vivo. Hoje responde por consulta determinística à documentação oficial, com fonte declarada. Geração por ai.completion, busca por embedding.create e moderação externa permanecem a homologar. Nos demais aplicativos, o espelho conversacional é perfil/escopo, não cópia de código. O plano e a cota da AIDIA são reconhecidos como metadado, sem leitura direta e sem valores publicados nesta fatia.',
    fonte: 'erly/SPEC.md',
  },
  {
    id: 'rcafacil',
    titulo: 'APLICOM RCAFácil — representadas e oportunidades',
    app: 'APLICOM RCAFácil',
    palavras: ['rcafacil', 'rca', 'representada', 'representante', 'oportunidade', 'venda', 'comercial'],
    resumo: 'O RCAFácil organiza representadas, prepostos, visitas e oportunidades da equipe comercial. Suas particularidades ficam no backend próprio; identidade, tenant e auditoria vêm da base e do Core.',
    fonte: 'README.md',
  },
  {
    id: 'classixmail',
    titulo: 'APLICOM CLASSIXMAIL — arquivo de e-mails',
    app: 'APLICOM CLASSIXMAIL',
    palavras: ['classixmail', 'email', 'e-mail', 'mensagem', 'arquivo', 'etiqueta'],
    resumo: 'O CLASSIXMAIL arquiva e classifica e-mails de várias contas com identidade, tenant e auditoria universais. Ele não envia nem recebe e-mail: guarda a cópia fiel do original e a leitura da caixa depende da capacidade email.inbox_sync, ainda a homologar.',
    fonte: 'README.md',
  },
  {
    id: 'classixpay',
    titulo: 'APLICOM CLASSIXPAY — pagamentos',
    app: 'APLICOM CLASSIXPAY',
    palavras: ['classixpay', 'pagamento', 'cobranca', 'pagar', 'checkout', 'financeiro'],
    resumo: 'O CLASSIXPAY cuida da parte de cobrança do ecossistema. Capacidades de cobrança como payment.charge permanecem a homologar: nenhum pagamento é simulado como real e nenhuma credencial de gateway fica no aplicativo.',
    fonte: 'README.md',
  },
  {
    id: 'convens',
    titulo: 'APLICOM CONVENS — conversas e WhatsApp',
    app: 'APLICOM CONVENS',
    palavras: ['convens', 'whatsapp', 'crm', 'contato', 'atendimento', 'conversa', 'comprador'],
    resumo: 'O CONVENS reúne contatos, empresas compradoras, atendimento e catálogo conversacional. whatsapp.send segue a homologar; o aplicativo registra consentimento e anonimização por tenant conforme LGPD.',
    fonte: 'README.md',
  },
  {
    id: 'classixquesty',
    titulo: 'APLICOM CLASSIXQUESTY — pesquisas',
    app: 'APLICOM CLASSIXQUESTY',
    palavras: ['classixquesty', 'pesquisa', 'questionario', 'survey', 'pergunta', 'resposta'],
    resumo: 'O CLASSIXQUESTY publica e acompanha pesquisas. survey.create depende de homologação ERL; enquanto isso, o aplicativo trabalha com rascunhos e resultados locais, sem publicação externa fictícia.',
    fonte: 'README.md',
  },
  {
    id: 'classixpresto',
    titulo: 'APLICOM CLASSIXPRESTO — serviços',
    app: 'APLICOM CLASSIXPRESTO',
    palavras: ['classixpresto', 'servico', 'prestador', 'ordem', 'agenda', 'execucao'],
    resumo: 'O CLASSIXPRESTO organiza serviços, ordens e prestadores por tenant, usando identidade, política e auditoria do Core. Regras de domínio ficam no backend próprio do aplicativo.',
    fonte: 'README.md',
  },
  {
    id: 'oficina',
    titulo: 'APLICOM OFICINA — oficina mecânica',
    app: 'APLICOM OFICINA',
    palavras: ['oficina', 'veiculo', 'placa', 'frota', 'mecanica', 'manutencao'],
    resumo: 'A OFICINA gere veículos, ordens de serviço e manutenção. Consultas externas de placa, frota ou fornecedor dependem de vehicle.data_query, que está a homologar e nunca é chamada.',
    fonte: 'README.md',
  },
  {
    id: 'iavendai',
    titulo: 'APLICOM IAVENDAI — vendas',
    app: 'APLICOM IAVENDAI',
    palavras: ['iavendai', 'venda', 'pedido', 'catalogo', 'cliente', 'comercial'],
    resumo: 'A IAVENDAI organiza vendas, catálogo e pedidos por tenant, com frontend estritamente APLICOM_V1. Nenhuma capacidade de IA ou pagamento é executada localmente.',
    fonte: 'README.md',
  },
  {
    id: 'webnetshop',
    titulo: 'APLICOM WEBNETSHOP — loja online',
    app: 'APLICOM WEBNETSHOP',
    palavras: ['webnetshop', 'loja', 'ecommerce', 'produto', 'carrinho', 'pedido', 'shop'],
    resumo: 'A WEBNETSHOP é a loja online do ecossistema: produtos, carrinho e pedidos com isolamento por tenant. Frete e rastreio dependem de capacidades a homologar e não são simulados.',
    fonte: 'README.md',
  },
  {
    id: 'entregas',
    titulo: 'APLICOM ENTREGAS — entregas',
    app: 'APLICOM ENTREGAS',
    palavras: ['entregas', 'entrega', 'rota', 'pedido', 'transportadora', 'logistica'],
    resumo: 'A APLICOM ENTREGAS acompanha entregas e rotas por tenant. O frontend exibe aviso permanente de homologação e usa somente o APLICOM Vision para layout.',
    fonte: 'README.md',
  },
  {
    id: 'clinic',
    titulo: 'APLICOM CLINIC — aplicação filha de saúde',
    app: 'APLICOM CLINIC',
    palavras: ['clinic', 'clinica', 'saude', 'aplicativo', 'registrado'],
    resumo: 'APLICOM CLINIC é a 12ª aplicação filha do catálogo, presente no repositório e no catálogo de código. A fatia implementada foca em agenda e pacientes: cadastro de pacientes e agendamento/cancelamento de consultas. As regras de domínio ficam no backend próprio. Capacidades clínicas externas permanecem fail-closed (403 CAPABILITY_NOT_PUBLISHED) antes de qualquer chamada ao Core, gravação em executions ou mudança de estado.',
    fonte: 'README.md',
  },
];

const PARADAS = new Set([
  'a', 'as', 'e', 'o', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das',
  'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'com', 'sem', 'que', 'qual', 'como',
  'quando', 'onde', 'quem', 'sao', 'e', 'no', 'se', 'ao', 'aos', 'me', 'mais', 'pode',
]);

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function termos(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((termo) => termo.length >= 3 && !PARADAS.has(termo));
}

export interface ContextoManual {
  origem: string;
  trecho: string;
}

export interface RespostaManual {
  texto: string;
  fontes: readonly string[];
  modo: 'consulta_oficial';
  situacao: 'fundamentado' | 'sem_fundamento';
}

export interface RespostaPublicada extends Omit<RespostaManual, 'situacao'> {
  situacao: RespostaManual['situacao'] | 'bloqueado_pela_politica';
}

/** RF-ERL-010: metadado reconhecido, sem leitura direta e sem valores inventados. */
export const METADADO_PLANO_COTA = {
  aplicativo: 'APLICOM AIDIA',
  plano: null,
  cota: null,
  situacao: 'nao_publicado_nesta_fatia',
  fontes: ['PROTOCOLO_OPERACIONAL.md', 'aplicom-aidia/README.md'],
  motivo: 'O ERLy reconhece a AIDIA como fonte de plano e cota do tenant, mas não lê '
    + 'tabela, código ou banco da AIDIA e não informa valores sem publicação oficial.',
} as const;

/**
 * Consulta determinística: mesma pergunta e mesmo contexto, mesma resposta.
 * O contexto vem do tenant autenticado, entra no texto e declara sua origem.
 */
export function responderManual(
  pergunta: string,
  contexto: readonly ContextoManual[] = [],
): RespostaManual {
  const Termos = termos(pergunta);
  const contextoOrdenado = [...contexto].sort((a, b) =>
    a.origem.localeCompare(b.origem) || a.trecho.localeCompare(b.trecho));
  const blocoContexto = contextoOrdenado.length > 0
    ? `\n\nContexto autorizado do tenant:\n\n${contextoOrdenado
      .map((item) => `${item.origem}: ${item.trecho}`).join('\n\n')}`
    : '';
  const fontesContexto = contextoOrdenado.map((item) => item.origem);
  const pontuados = TOPICOS_MANUAL.map((topico) => {
    const palavras = new Set(topico.palavras.map(normalizar));
    const titulo = normalizar(topico.titulo);
    const app = normalizar(topico.app);
    const resumo = normalizar(topico.resumo);
    const pontos = Termos.reduce((total, termo) => total
      + (palavras.has(termo) ? 3 : 0)
      + (titulo.includes(termo) ? 2 : 0)
      + (app.includes(termo) ? 1 : 0)
      + (resumo.includes(termo) ? 1 : 0), 0);
    return { topico, pontos };
  })
    .filter((item) => item.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos || a.topico.id.localeCompare(b.topico.id))
    .slice(0, 3);

  if (pontuados.length === 0) {
    return {
      texto: 'Não encontrei essa informação na documentação oficial do ecossistema. Não vou inventar uma resposta: reformule a pergunta ou consulte o PROTOCOLO_OPERACIONAL.md e o README da raiz.'
        + blocoContexto,
      fontes: [...new Set(['PROTOCOLO_OPERACIONAL.md', 'README.md', ...fontesContexto])],
      modo: 'consulta_oficial',
      situacao: 'sem_fundamento',
    };
  }

  return {
    texto: pontuados.map((item) => `${item.topico.titulo}: ${item.topico.resumo}`).join('\n\n')
      + blocoContexto,
    fontes: [...new Set([...pontuados.map((item) => item.topico.fonte), ...fontesContexto])],
    modo: 'consulta_oficial',
    situacao: 'fundamentado',
  };
}

/** Nenhuma fonte sobrevive a uma saída bloqueada pela moderação local. */
export function publicarResposta(
  manual: RespostaManual,
  saidaBloqueada: boolean,
): RespostaPublicada {
  if (saidaBloqueada) {
    return {
      texto: 'A resposta foi bloqueada pela política local antes de ser exibida.',
      fontes: [],
      modo: 'consulta_oficial',
      situacao: 'bloqueado_pela_politica',
    };
  }
  return manual;
}
