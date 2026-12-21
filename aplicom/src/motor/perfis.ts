/**
 * UM-006/UM-010: cada aplicação filha recebe da base geral somente o que lhe
 * pertence. A particularidade do domínio fica isolada no backend da própria
 * aplicação — o "segundo backend", distinto do Core. As 12 aplicações filhas
 * estão em PERFIS_APLICATIVOS; a AIDIA é a 6ª Base, de governança de IA, e tem
 * perfil próprio fora desse catálogo.
 */
export type FatiaBase =
  | 'identidade'
  | 'tenant'
  | 'politica'
  | 'execucao'
  | 'capacidades'
  | 'auditoria'
  | 'catalogo_aplicativos'
  | 'regras_universais';

export interface Particularidade {
  nome: string;
  isolamento: 'backend_do_aplicativo';
  descricao: string;
}

export interface PerfilAplicativo {
  codigo: string;
  publico: string;
  fatiasBase: readonly FatiaBase[];
  particularidades: readonly Particularidade[];
  backendProprio: boolean;
  bancoProprio: boolean;
  especialidades?: readonly string[];
}

export const PERFIS_APLICATIVOS: readonly PerfilAplicativo[] = [
  {
    codigo: 'APLICOM_RCAFACIL',
    publico: 'Representantes comerciais',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Representadas', isolamento: 'backend_do_aplicativo', descricao: 'Empresas representadas pelo representante comercial.' },
      { nome: 'Prepostos', isolamento: 'backend_do_aplicativo', descricao: 'Pessoas que atuam em nome da representada.' },
      { nome: 'Tabelas de comissão', isolamento: 'backend_do_aplicativo', descricao: 'Tabelas, faixas e regras de cálculo da representação.' },
      { nome: 'Funil e atividades', isolamento: 'backend_do_aplicativo', descricao: 'Contatos, oportunidades, etapas e atividades.' },
      { nome: 'Propostas, metas e comissões', isolamento: 'backend_do_aplicativo', descricao: 'Domínio comercial do RCAFácil.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_CLASSIXMAIL',
    publico: 'Empresas que arquivam e classificam e-mails de várias contas',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Contas conectadas', isolamento: 'backend_do_aplicativo', descricao: 'Conta por tenant com dono e leitores; o segredo real fica no Core e o aplicativo guarda só o envelope cifrado.' },
      { nome: 'Cópia fiel imutável', isolamento: 'backend_do_aplicativo', descricao: 'Mensagem original e anexos guardados byte a byte, sem edição ou reenvio.' },
      { nome: 'Etiqueta e classificação', isolamento: 'backend_do_aplicativo', descricao: 'Etiqueta curta, origem social e responsável em camada editável; regras por fábrica/pessoa com fallback Diversos.' },
      { nome: 'Sincronização homologada', isolamento: 'backend_do_aplicativo', descricao: 'email.inbox_sync está implementada no catálogo base; a execução no ambiente depende de publicação/configuração no Core/admin. Sem publicação efetiva, o Core nega (403) e o aplicativo não improvisa gate local.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_CLASSIXPAY',
    publico: 'Empresas que organizam cobranças, assinaturas, reembolsos e conciliação',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Cobranças e idempotência', isolamento: 'backend_do_aplicativo', descricao: 'Cobranças por pedido, chave determinística e nenhuma confirmação sem capacidade homologada.' },
      { nome: 'Assinaturas e eventos', isolamento: 'backend_do_aplicativo', descricao: 'Ciclos, pausa, cancelamento e renovação registrados como eventos internos.' },
      { nome: 'Reembolsos e disputas', isolamento: 'backend_do_aplicativo', descricao: 'Aprovação interna, limite de valor e prazo de contestação.' },
      { nome: 'Conciliação e avisos', isolamento: 'backend_do_aplicativo', descricao: 'Extratos confrontados com cobranças; avisos por email.send, a única capacidade executável.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_CLASSIXPRESTO',
    publico: 'Empresas que controlam despesas, alçadas, adiantamentos e reembolsos',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Solicitações e política', isolamento: 'backend_do_aplicativo', descricao: 'Despesa por tenant com valor, categoria, centro de custo e validação de limites.' },
      { nome: 'Alçadas de aprovação', isolamento: 'backend_do_aplicativo', descricao: 'Hierarquia por valor com aprovador, data e parecer registrados no backend.' },
      { nome: 'Documento e reembolso', isolamento: 'backend_do_aplicativo', descricao: 'fiscal.document_process e payment.refund ficam a homologar; somente email.send é executado.' },
      { nome: 'Adiantamentos e fechamento', isolamento: 'backend_do_aplicativo', descricao: 'Saldo por colaborador, prestação de contas e bloqueio retroativo após a data de corte.' },
      { nome: 'Exportação contábil', isolamento: 'backend_do_aplicativo', descricao: 'Lote contábil para o ERP do mesmo tenant declarado como metadado/capacidade via Core.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_OFICINA',
    publico: 'Oficinas que gerenciam veículos, ordens de serviço, peças e agendamentos',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Placa canônica e histórico', isolamento: 'backend_do_aplicativo', descricao: 'Validação local LLLNLNN, conversão determinística 0→A…9→J e vigência por placa; vehicle.data_query fica a homologar.' },
      { nome: 'Ordens de serviço e orçamento', isolamento: 'backend_do_aplicativo', descricao: 'Diagnóstico, itens, aprovação registrada do cliente e status de execução no backend da oficina.' },
      { nome: 'Agenda e boxes', isolamento: 'backend_do_aplicativo', descricao: 'Reserva por equipe e box sem sobreposição de horário, com conflito explícito por tenant.' },
      { nome: 'Estoque e inspeções', isolamento: 'backend_do_aplicativo', descricao: 'Baixa atômica de peças sem saldo negativo e checklist com referências de foto fora do navegador.' },
      { nome: 'Avisos e faturamento', isolamento: 'backend_do_aplicativo', descricao: 'Aviso de OS pronta somente por email.send; fiscal.document_process fica a homologar e o vínculo contábil com IAVENDAI é metadado via Core.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_IAVENDAI',
    publico: 'Empresas que gerenciam contabilidade, inventário, fechamento e relatórios gerenciais',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Organização e plano de contas', isolamento: 'backend_do_aplicativo', descricao: 'Empresas, filiais, centros de custo e contas hierárquicas com reclassificação histórica.' },
      { nome: 'Lançamentos balanceados', isolamento: 'backend_do_aplicativo', descricao: 'Débito igual a crédito na mesma transação, linhas append-only e estorno por lançamento compensatório.' },
      { nome: 'Inventário e conciliação', isolamento: 'backend_do_aplicativo', descricao: 'Movimentações com saldo não negativo e extratos registrados no backend; vínculo com CLASSIXPAY é metadado via Core.' },
      { nome: 'Fechamento e relatórios', isolamento: 'backend_do_aplicativo', descricao: 'Data de corte que bloqueia lançamento retroativo e relatórios derivados de lançamentos publicados.' },
      { nome: 'Avisos e emissão fiscal', isolamento: 'backend_do_aplicativo', descricao: 'Aviso de fechamento somente por email.send; fiscal.document_process e payment.charge ficam a homologar e são negados antes de validar corpo.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'WEBNETSHOP',
    publico: 'Lojas que operam vitrine, carrinho, pedidos e devoluções',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Catálogo e carrinho', isolamento: 'backend_do_aplicativo', descricao: 'Produtos publicados, variantes, preços vigentes e carrinho por sessão com recálculo no checkout.' },
      { nome: 'Checkout idempotente', isolamento: 'backend_do_aplicativo', descricao: 'Pedido único por chave de idempotência, preço travado e baixa atômica de estoque sem saldo negativo.' },
      { nome: 'Frete local e devoluções', isolamento: 'backend_do_aplicativo', descricao: 'Opções de entrega cadastradas pelo tenant e devoluções com aprovação interna; cotação externa fica a homologar.' },
      { nome: 'Pedidos e relatórios', isolamento: 'backend_do_aplicativo', descricao: 'Pedido nasce pendente de pagamento, cancelamento devolve estoque e vendas são agregadas por período, produto e canal.' },
      { nome: 'Avisos e cobrança', isolamento: 'backend_do_aplicativo', descricao: 'Confirmação somente por email.send; payment.charge, payment.refund e shipping.quote ficam a homologar e são negados antes de validar corpo.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_ENTREGAS',
    publico: 'Empresas que operam entregas, rotas e rastreio',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Cobertura e frota', isolamento: 'backend_do_aplicativo', descricao: 'Zonas por CEP, opções locais de entrega, veículos e entregadores por tenant.' },
      { nome: 'Pedidos idempotentes', isolamento: 'backend_do_aplicativo', descricao: 'Pedido único por chave de idempotência com referência opaca a pedidos de outros apps.' },
      { nome: 'Rotas e atribuição', isolamento: 'backend_do_aplicativo', descricao: 'Paradas ordenadas e atribuição de veículo e entregador sem sobreposição sob bloqueio de linha.' },
      { nome: 'Checkpoints e comprovante', isolamento: 'backend_do_aplicativo', descricao: 'Eventos append-only, transições de status e comprovante com metadado no backend; rastreio externo fica a homologar.' },
      { nome: 'Avisos e rastreio', isolamento: 'backend_do_aplicativo', descricao: 'Saída e conclusão somente por email.send; shipping.quote e tracking.query ficam a homologar e são negados antes de validar corpo.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_CLASSIXQUESTY',
    publico: 'Equipes que aplicam pesquisas, formulários e relatórios agregados',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Formulários versionados', isolamento: 'backend_do_aplicativo', descricao: 'Perguntas, tipos, validações e lógica condicional com versão a cada publicação.' },
      { nome: 'Distribuição e convites', isolamento: 'backend_do_aplicativo', descricao: 'Links por tenant e convites por email.send; survey.create e notification.push ficam a homologar.' },
      { nome: 'Respostas e anonimato', isolamento: 'backend_do_aplicativo', descricao: 'Submissão única por participante, sem expor identidade em pesquisas anônimas.' },
      { nome: 'Prazos e relatórios', isolamento: 'backend_do_aplicativo', descricao: 'Encerramento automático e agregação com mínimo amostral para evitar reidentificação.' },
      { nome: 'Consentimento e LGPD', isolamento: 'backend_do_aplicativo', descricao: 'Registro de consentimento, anonimização e exclusão conforme política do tenant.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_ERLY',
    publico: 'Pessoas que precisam conversar com o manual vivo do ecossistema',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Manual oficial determinístico', isolamento: 'backend_do_aplicativo', descricao: 'Base local curada do ecossistema: resposta com fonte declarada e nenhuma invenção quando não há fundamento.' },
      { nome: 'Conversas e retenção', isolamento: 'backend_do_aplicativo', descricao: 'Sessões por usuário e tenant com histórico limitado pela política de retenção da conversa.' },
      { nome: 'Templates versionados', isolamento: 'backend_do_aplicativo', descricao: 'Prompts aprovados, com variáveis explícitas e proibição de texto que pareça segredo.' },
      { nome: 'Contexto por tenant', isolamento: 'backend_do_aplicativo', descricao: 'Documentos selecionados somente do tenant autenticado, com trilha de origem.' },
      { nome: 'Avaliação e moderação local', isolamento: 'backend_do_aplicativo', descricao: 'Nota, correção e motivo para revisão humana; bloqueio local de credencial e tentativa de injunção antes de exibir ou gravar.' },
      { nome: 'Privacidade e relatórios', isolamento: 'backend_do_aplicativo', descricao: 'Anonimização, exclusão e exportação conforme solicitação registrada; relatório apenas por email.send, com idempotência e rastro.' },
      { nome: 'Espelho conversacional por aplicativo', isolamento: 'backend_do_aplicativo', descricao: 'Cada aplicativo consome somente a fatia conversacional do ERLy como perfil/escopo configurado; não há cópia, fork ou importação de código entre apps.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  {
    codigo: 'APLICOM_CONVENS',
    publico: 'Clientes e empresas compradoras via WhatsApp',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [
      { nome: 'Contatos e empresas compradoras', isolamento: 'backend_do_aplicativo', descricao: 'Cadastro do público do CRM por tenant, com vínculo declarativo a oportunidades do RCAFácil.' },
      { nome: 'Conversas e atendimento', isolamento: 'backend_do_aplicativo', descricao: 'Histórico, operadores, tags e roteamento; whatsapp.send fica a homologar e nunca é chamado.' },
      { nome: 'Catálogo conversacional', isolamento: 'backend_do_aplicativo', descricao: 'Produtos e preços usados na conversa, com disponibilidade do próprio app.' },
      { nome: 'Pedidos via conversa', isolamento: 'backend_do_aplicativo', descricao: 'Conversão da conversa em pedido pendente; cobrança depende de capacidade homologada no Core.' },
      { nome: 'Consentimento e anonimização', isolamento: 'backend_do_aplicativo', descricao: 'Registro de consentimento e anonimização por tenant, conforme LGPD.' },
    ],
    backendProprio: true,
    bancoProprio: true,
  },
  /**
   * Clinic é o 12º aplicativo do catálogo. A fatia implementada foca em
   * agenda e pacientes: cadastro de pacientes e agendamento/cancelamento de
   * consultas. A pasta Clinic/ já contém código, banco e contrato. Categoria
   * e nome oficial são declarados no perfil e no SPEC. Os marcadores descrevem
   * o estado observado após a fatia: segundo backend próprio, banco próprio,
   * role próprio e capacidades homologadas.
   */
  {
    codigo: 'APLICOM_CLINIC',
    publico: 'Médicos individuais, clínicas, redes de clínicas e hospitais',
    fatiasBase: [
      'identidade',
      'tenant',
      'politica',
      'execucao',
      'capacidades',
      'auditoria',
      'catalogo_aplicativos',
      'regras_universais',
    ],
    particularidades: [],
    backendProprio: true,
    bancoProprio: true,
especialidades: ['clinica_geral',
      'pediatria',
      'cardiology',
      'ortopedics',
      'dermatology',
      'ginecologia',
      'urologia',
      'neurology',
      'oncology',
      'oftalmologia',
      'otorrinolaringologia',
      'radiologia',
      'geriatria',
      'medicina_do_trabalho',
      'medicina_preventiva'],
  },
] as const;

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
