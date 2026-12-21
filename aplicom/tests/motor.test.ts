import {
  APLICATIVOS_OFICIAIS,
  CAPACIDADES_UNIVERSAIS,
  COMPONENTES_BASE,
  REGRAS_UNIVERSAIS,
  avaliarTenant,
  capacidadeExecutavel,
  codigoCanonicoAplicativo,
  comporDecisao,
  dependenciasDe,
  ERROR_CODES,
  hashRequest,
  HTTP_STATUS_BY_ERROR,
  MESSAGES_PT_BR,
  obterAplicativo,
  obterCapacidade,
  obterComponenteBase,
  obterPerfil,
  PERFIL_BASE_AIDIA,
  RETRYABLE,
  aidiaRespeitaFronteiras,
  particularidadesIsoladas,
  usaSegundoBackend,
  ehComponenteBase,
  prazoAuditoriaMs,
  redactParameters,
  regrasObrigatorias,
  scopePermiteExecucao,
  stableStringify,
  timeoutValido,
  validarParametros,
  versaoCoerente,
} from '../src/index.js';

describe('base APLICOM — regras universais', () => {
  it('publica os 12 aplicativos oficiais com nomes exatos', () => {
    expect(APLICATIVOS_OFICIAIS).toHaveLength(12);
    expect(obterAplicativo('APLICOM_ERLY')?.nomeOficial).toBe('APLICOM ERLy');
    expect(obterAplicativo('WEBNETSHOP')?.codigo).toBe('WEBNETSHOP');
    expect(obterAplicativo('APLICOM_CONVENS')?.nomeOficial).toBe('APLICOM CONVENS');
    expect(obterAplicativo('APLICOM_RCAFACIL')?.nomeOficial).toBe('APLICOM RCAFácil');
    expect(obterAplicativo('APLICOM_RCAFACIL')?.repositorio).toBe('rcafacil');
    expect(obterAplicativo('APLICOM_RCA')?.nomeOficial).toBe('APLICOM RCAFácil');
    expect(codigoCanonicoAplicativo('APLICOM_RCA')).toBe('APLICOM_RCAFACIL');
  });

  it('registra Clinic como aplicativo sem atribuir backend ou banco inexistentes', () => {
    expect(obterAplicativo('APLICOM_CLINIC')?.nomeOficial).toBe('APLICOM CLINIC');
    expect(obterAplicativo('APLICOM_CLINIC')?.repositorio).toBe('Clinic');
    expect(obterAplicativo('APLICOM_CLINIC')?.categoria).toBe('saude');
    expect(obterPerfil('APLICOM_CLINIC')?.backendProprio).toBe(true);
    expect(obterPerfil('APLICOM_CLINIC')?.bancoProprio).toBe(true);
    expect(particularidadesIsoladas('APLICOM_CLINIC')).toBe(true);
    expect(usaSegundoBackend('APLICOM_CLINIC')).toBe(true);
  });

  it('isola as particularidades do RCAFácil no backend próprio', () => {
    const perfil = obterPerfil('APLICOM_RCAFACIL');
    expect(perfil?.publico).toBe('Representantes comerciais');
    expect(perfil?.fatiasBase).toContain('regras_universais');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Representadas',
      'Prepostos',
      'Tabelas de comissão',
      'Funil e atividades',
      'Propostas, metas e comissões',
    ]);
    expect(particularidadesIsoladas('APLICOM_RCAFACIL')).toBe(true);
    expect(usaSegundoBackend('APLICOM_RCAFACIL')).toBe(true);
  });

  it('mantém a OFICINA fail-closed e com placa canônica no backend próprio', () => {
    const perfil = obterPerfil('APLICOM_OFICINA');
    expect(perfil?.publico).toContain('ordens de serviço');
    expect(perfil?.fatiasBase).toContain('capacidades');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Placa canônica e histórico',
      'Ordens de serviço e orçamento',
      'Agenda e boxes',
      'Estoque e inspeções',
      'Avisos e faturamento',
    ]);
    expect(particularidadesIsoladas('APLICOM_OFICINA')).toBe(true);
    expect(usaSegundoBackend('APLICOM_OFICINA')).toBe(true);
    expect(capacidadeExecutavel('vehicle.data_query')).toBe(false);
    expect(capacidadeExecutavel('fiscal.document_process')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    const dependencias = dependenciasDe('APLICOM_OFICINA');
    expect(dependencias.some((item) =>
      item.destino === 'APLICOM_CLASSIXMAIL')).toBe(false);
    expect(dependencias.some((item) =>
      item.destino === 'APLICOM_IAVENDAI' && item.via === 'metadado')).toBe(true);
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
  });

  it('mantém a IAVENDAI com lançamentos balanceados e fail-closed fiscal/de cobrança', () => {
    const perfil = obterPerfil('APLICOM_IAVENDAI');
    expect(perfil?.publico).toContain('contabilidade');
    expect(perfil?.fatiasBase).toContain('auditoria');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Organização e plano de contas',
      'Lançamentos balanceados',
      'Inventário e conciliação',
      'Fechamento e relatórios',
      'Avisos e emissão fiscal',
    ]);
    expect(particularidadesIsoladas('APLICOM_IAVENDAI')).toBe(true);
    expect(usaSegundoBackend('APLICOM_IAVENDAI')).toBe(true);
    expect(capacidadeExecutavel('fiscal.document_process')).toBe(false);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    const dependencias = dependenciasDe('APLICOM_IAVENDAI');
    expect(dependencias.some((item) =>
      item.destino === 'APLICOM_CLASSIXPAY' && item.via === 'core')).toBe(true);
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
  });

  it('mantém o WEBNETSHOP com checkout idempotente e fail-closed de cobrança, estorno e frete', () => {
    const perfil = obterPerfil('WEBNETSHOP');
    expect(perfil?.publico).toContain('vitrine');
    expect(perfil?.fatiasBase).toContain('execucao');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Catálogo e carrinho',
      'Checkout idempotente',
      'Frete local e devoluções',
      'Pedidos e relatórios',
      'Avisos e cobrança',
    ]);
    expect(particularidadesIsoladas('WEBNETSHOP')).toBe(true);
    expect(usaSegundoBackend('WEBNETSHOP')).toBe(true);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    expect(capacidadeExecutavel('payment.refund')).toBe(false);
    expect(capacidadeExecutavel('shipping.quote')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    const dependencias = dependenciasDe('WEBNETSHOP');
    expect(dependencias.some((item) =>
      item.destino === 'APLICOM_CLASSIXPAY' && item.via === 'core')).toBe(true);
    expect(dependencias.some((item) =>
      item.destino === 'APLICOM_ENTREGAS' && item.via === 'core')).toBe(true);
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
  });

  it('mantém ENTREGAS fail-closed até a homologação de cotação e rastreio', () => {
    const perfil = obterPerfil('APLICOM_ENTREGAS');
    expect(perfil?.publico).toContain('rotas');
    expect(perfil?.fatiasBase).toContain('auditoria');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Cobertura e frota',
      'Pedidos idempotentes',
      'Rotas e atribuição',
      'Checkpoints e comprovante',
      'Avisos e rastreio',
    ]);
    expect(particularidadesIsoladas('APLICOM_ENTREGAS')).toBe(true);
    expect(usaSegundoBackend('APLICOM_ENTREGAS')).toBe(true);
    expect(capacidadeExecutavel('shipping.quote')).toBe(false);
    expect(capacidadeExecutavel('tracking.query')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    const dependencias = dependenciasDe('APLICOM_ENTREGAS');
    expect(dependencias.some((item) =>
      item.destino === 'APLICOM_CLASSIXMAIL')).toBe(false);
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
  });

  it('mantém CLASSIXPRESTO fail-closed até a homologação fiscal e de reembolso', () => {
    const perfil = obterPerfil('APLICOM_CLASSIXPRESTO');
    expect(perfil?.publico).toContain('adiantamentos');
    expect(perfil?.fatiasBase).toContain('politica');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Solicitações e política',
      'Alçadas de aprovação',
      'Documento e reembolso',
      'Adiantamentos e fechamento',
      'Exportação contábil',
    ]);
    expect(particularidadesIsoladas('APLICOM_CLASSIXPRESTO')).toBe(true);
    expect(usaSegundoBackend('APLICOM_CLASSIXPRESTO')).toBe(true);
    expect(capacidadeExecutavel('fiscal.document_process')).toBe(false);
    expect(capacidadeExecutavel('payment.refund')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    expect(dependenciasDe('APLICOM_CLASSIXPRESTO').some((item) =>
      item.destino === 'APLICOM_IAVENDAI' && item.via === 'metadado')).toBe(true);
    expect(dependenciasDe('APLICOM_CLASSIXPRESTO').some((item) =>
      item.destino === 'APLICOM_CLASSIXPAY' && item.via === 'core')).toBe(true);
  });

  it('mantém CLASSIXQUESTY fail-closed até a homologação de pesquisa e push', () => {
    const perfil = obterPerfil('APLICOM_CLASSIXQUESTY');
    expect(perfil?.publico).toContain('relatórios agregados');
    expect(perfil?.fatiasBase).toContain('capacidades');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Formulários versionados',
      'Distribuição e convites',
      'Respostas e anonimato',
      'Prazos e relatórios',
      'Consentimento e LGPD',
    ]);
    expect(particularidadesIsoladas('APLICOM_CLASSIXQUESTY')).toBe(true);
    expect(usaSegundoBackend('APLICOM_CLASSIXQUESTY')).toBe(true);
    expect(capacidadeExecutavel('survey.create')).toBe(false);
    expect(capacidadeExecutavel('notification.push')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    expect(dependenciasDe('APLICOM_RCAFACIL').some((item) =>
      item.destino === 'APLICOM_CLASSIXQUESTY' && item.via === 'core')).toBe(true);
  });

  it('registra a AIDIA como 6ª Base de governança de IA', () => {
    const componente = obterComponenteBase('APLICOM_AIDIA');
    expect(ehComponenteBase('APLICOM_AIDIA')).toBe(true);
    expect(componente?.tipo).toBe('governanca_ia');
    expect(componente?.repositorio).toBe('aplicom-aidia');
    expect(obterPerfil('APLICOM_AIDIA')).toBeUndefined();
    expect(obterAplicativo('APLICOM_AIDIA')).toBeUndefined();
    expect(APLICATIVOS_OFICIAIS.some((app) => app.codigo === 'APLICOM_AIDIA')).toBe(false);
    expect(particularidadesIsoladas('APLICOM_AIDIA')).toBe(false);
    expect(usaSegundoBackend('APLICOM_AIDIA')).toBe(false);

    expect(PERFIL_BASE_AIDIA.publico).toContain('planos e cotas de IA');
    expect(PERFIL_BASE_AIDIA.particularidades.map((item) => item.nome)).toEqual([
      'Planos e catálogo',
      'Assinaturas e ciclos',
      'Cotas e rateio por projeto',
      'Consumo e relatórios',
      'Gate de capacidades a homologar',
    ]);
    expect(PERFIL_BASE_AIDIA.backendProprio).toBe(true);
    expect(PERFIL_BASE_AIDIA.bancoProprio).toBe(true);
    expect(PERFIL_BASE_AIDIA.responsabilidades).toContain('Avaliar, medir e limitar o consumo por aplicativo e projeto');
    expect(PERFIL_BASE_AIDIA.fronteiras).toContain('Não guarda segredo de provedor nem chave de modelo');
    expect(PERFIL_BASE_AIDIA.guardaSegredos).toBe(false);
    expect(PERFIL_BASE_AIDIA.executaCapacidades).toBe(false);
    expect(PERFIL_BASE_AIDIA.escopoEstado).toBe('tenant_app_projeto');
    expect(aidiaRespeitaFronteiras('APLICOM_AIDIA')).toBe(true);
    expect(aidiaRespeitaFronteiras('APLICOM_CORE')).toBe(false);

    expect(capacidadeExecutavel('ai.completion')).toBe(false);
    expect(capacidadeExecutavel('embedding.create')).toBe(false);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);

    expect(dependenciasDe('APLICOM_AIDIA')).toEqual([]);
  });

  it('mantém o ERLy como agente e manual de uso, sem modelo publicado', () => {
    const perfil = obterPerfil('APLICOM_ERLY');
    expect(perfil?.publico).toContain('manual vivo do ecossistema');
    expect(perfil?.fatiasBase).toContain('auditoria');
    expect(perfil?.fatiasBase).toContain('regras_universais');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Manual oficial determinístico',
      'Conversas e retenção',
      'Templates versionados',
      'Contexto por tenant',
      'Avaliação e moderação local',
      'Privacidade e relatórios',
      'Espelho conversacional por aplicativo',
    ]);
    expect(particularidadesIsoladas('APLICOM_ERLY')).toBe(true);
    expect(usaSegundoBackend('APLICOM_ERLY')).toBe(true);
    expect(capacidadeExecutavel('ai.completion')).toBe(false);
    expect(capacidadeExecutavel('embedding.create')).toBe(false);
    expect(capacidadeExecutavel('moderation.check')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    expect(dependenciasDe('APLICOM_ERLY').some((item) =>
      item.destino === 'APLICOM_AIDIA' && item.via === 'metadado')).toBe(true);
  });

  it('mantém o CONVENS fail-closed e isolado até a homologação do WhatsApp', () => {
    const perfil = obterPerfil('APLICOM_CONVENS');
    expect(perfil?.publico).toBe('Clientes e empresas compradoras via WhatsApp');
    expect(perfil?.fatiasBase).toContain('capacidades');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Contatos e empresas compradoras',
      'Conversas e atendimento',
      'Catálogo conversacional',
      'Pedidos via conversa',
      'Consentimento e anonimização',
    ]);
    expect(particularidadesIsoladas('APLICOM_CONVENS')).toBe(true);
    expect(usaSegundoBackend('APLICOM_CONVENS')).toBe(true);
    expect(capacidadeExecutavel('whatsapp.send')).toBe(false);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
    const dependencias = dependenciasDe('APLICOM_CONVENS');
    expect(dependencias.some((item) => item.destino === 'APLICOM_RCAFACIL' && item.via === 'metadado')).toBe(true);
    expect(dependencias.some((item) => item.destino === 'APLICOM_CLASSIXMAIL')).toBe(false);
    expect(dependencias.some((item) => item.destino === 'APLICOM_CLASSIXPAY' && item.via === 'core')).toBe(true);
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
  });

  it('isola as particularidades do CLASSIXMAIL no backend próprio', () => {
    const perfil = obterPerfil('APLICOM_CLASSIXMAIL');
    expect(perfil?.publico).toContain('arquivam e classificam e-mails');
    expect(perfil?.fatiasBase).toContain('capacidades');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Contas conectadas',
      'Cópia fiel imutável',
      'Etiqueta e classificação',
      'Sincronização homologada',
    ]);
    expect(particularidadesIsoladas('APLICOM_CLASSIXMAIL')).toBe(true);
    expect(usaSegundoBackend('APLICOM_CLASSIXMAIL')).toBe(true);
    expect(capacidadeExecutavel('email.inbox_sync')).toBe(true);
    expect(dependenciasDe('APLICOM_CLASSIXMAIL')).toEqual([]);
  });

  it('mantém CLASSIXPAY fail-closed até a homologação de pagamentos', () => {
    const perfil = obterPerfil('APLICOM_CLASSIXPAY');
    expect(perfil?.publico).toContain('conciliação');
    expect(perfil?.fatiasBase).toContain('capacidades');
    expect(perfil?.particularidades.map((item) => item.nome)).toEqual([
      'Cobranças e idempotência',
      'Assinaturas e eventos',
      'Reembolsos e disputas',
      'Conciliação e avisos',
    ]);
    expect(particularidadesIsoladas('APLICOM_CLASSIXPAY')).toBe(true);
    expect(usaSegundoBackend('APLICOM_CLASSIXPAY')).toBe(true);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    expect(capacidadeExecutavel('payment.refund')).toBe(false);
    expect(capacidadeExecutavel('payment.webhook_ingest')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
  });

  it('separa a Base das aplicações filhas', () => {
    expect(COMPONENTES_BASE.map((item) => item.nome)).toEqual([
      'APLICOM',
      'APLICOM Core',
      'APLICOM Back',
      'APLICOM Vision',
      'APLICOM Fiscaly',
      'APLICOM AIDIA',
    ]);
    expect(COMPONENTES_BASE).toHaveLength(6);
    expect(obterComponenteBase('APLICOM_CORE')?.repositorio).toBe('aplicom-core');
    expect(obterComponenteBase('APLICOM_AIDIA')?.repositorio).toBe('aplicom-aidia');
    expect(ehComponenteBase('APLICOM_CORE')).toBe(true);
    expect(ehComponenteBase('APLICOM_BACK')).toBe(true);
    expect(ehComponenteBase('APLICOM_FISCALY')).toBe(true);
    expect(ehComponenteBase('APLICOM_AIDIA')).toBe(true);
    expect(ehComponenteBase('APLICOM_RCAFACIL')).toBe(false);
    expect(APLICATIVOS_OFICIAIS.some((app) => ehComponenteBase(app.codigo))).toBe(false);
  });

  it('classifica dependências entre apps sem importar nenhum app', () => {
    const dependencias = dependenciasDe('WEBNETSHOP');
    expect(dependencias.length).toBeGreaterThan(0);
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
  });

  it('nega divergência de tenant e token pendente de MFA', () => {
    expect(avaliarTenant('tenant-a', 'tenant-b')).toEqual({
      aprovado: false,
      code: 'TENANT_MISMATCH',
    });
    expect(avaliarTenant('tenant-a')).toEqual({ aprovado: true });
    expect(scopePermiteExecucao('mfa_pending')).toBe(false);
    expect(scopePermiteExecucao('full')).toBe(true);
  });

  it('compõe as camadas com AND e fail-closed em divergência', () => {
    const aprovado = comporDecisao(
      { aprovado: true, motivos: [] },
      { aprovado: true, motivos: [] },
    );
    expect(aprovado).toEqual({ aprovado: true, motivos: [] });

    const divergente = comporDecisao(
      { aprovado: true, motivos: [] },
      { aprovado: false, motivos: ['rls_sem_permissao'], code: 'NOT_ENTITLED' },
    );
    expect(divergente.code).toBe('PDP_DISAGREEMENT');
    expect(divergente.divergencia).toBe(true);
    expect(divergente.motivos).toEqual(['rls_sem_permissao']);

    const negado = comporDecisao(
      { aprovado: false, motivos: ['permissao_ausente'], code: 'NOT_ENTITLED' },
      { aprovado: false, motivos: ['rls_sem_permissao'], code: 'NOT_ENTITLED' },
    );
    expect(negado.code).toBe('NOT_ENTITLED');
    expect(negado.motivos).toHaveLength(2);
  });

  it('usa hash estável e limites de tempo publicados', () => {
    expect(stableStringify({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
    expect(hashRequest({ b: 1, a: 2 })).toBe(hashRequest({ a: 2, b: 1 }));
    expect(timeoutValido(0)).toBe(false);
    expect(timeoutValido(15_000)).toBe(true);
    expect(timeoutValido(15_001)).toBe(false);
  });

  it('valida parâmetros com Ajv e compara versão publicada', () => {
    const schema = {
      type: 'object',
      properties: { message: { type: 'string', minLength: 1 } },
      required: ['message'],
      additionalProperties: false,
    };
    expect(validarParametros(schema, { message: 'ok' }).valido).toBe(true);
    const invalido = validarParametros(schema, {});
    expect(invalido.valido).toBe(false);
    expect(invalido.erros[0].campo).toBe('/message');
    expect(versaoCoerente('v2', 'v2')).toBe(true);
    expect(versaoCoerente('v1', 'v2')).toBe(false);
  });

  it('redata segredos e calcula retenção de cinco anos', () => {
    const redatado = redactParameters({
      message: 'ok',
      client_secret: 'segredo',
      aninhado: { api_key: 'chave', visivel: 'sim' },
    });
    expect(redatado).toEqual({
      message: 'ok',
      client_secret: '[REDACTED]',
      aninhado: { api_key: '[REDACTED]', visivel: 'sim' },
    });
    const inicio = new Date('2026-01-01T00:00:00.000Z');
    expect(new Date(prazoAuditoriaMs(inicio)).getUTCFullYear()).toBe(2031);
  });

  it('não apresenta capacidade a homologar como disponível', () => {
    expect(capacidadeExecutavel('email.send')).toBe(true);
    expect(capacidadeExecutavel('email.inbox_sync')).toBe(true);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    expect(CAPACIDADES_UNIVERSAIS.every((item) => item.documentacaoOficial || item.status === 'a_homologar')).toBe(true);
  });

  it('mantém o registro normativo completo', () => {
    expect(REGRAS_UNIVERSAIS.length).toBeGreaterThanOrEqual(20);
    expect(regrasObrigatorias().every((regra) => regra.severidade === 'obrigatoria')).toBe(true);
    expect(REGRAS_UNIVERSAIS.every((regra) => regra.id.startsWith('UM-'))).toBe(true);
  });

  it('publica os códigos de regra de negócio no catálogo canônico', () => {
    const codigos = [
      'CODE_CONFLICT', 'INVALID_STATE', 'PLANO_INCOMPATIVEL', 'PERIOD_CLOSED',
      'SALDO_INSUFICIENTE', 'ROUTE_CONFLICT', 'CONTEUDO_BLOQUEADO',
      'CONTEXTO_ALHEIO', 'TEMPLATE_INVALIDO', 'ENTRY_UNBALANCED',
      'INSUFFICIENT_STOCK', 'ACCOUNT_INACTIVE', 'PLATE_CONFLICT',
      'SCHEDULE_CONFLICT', 'ESTOQUE_INSUFICIENTE', 'BUDGET_NOT_APPROVED',
      'PLATE_NOT_VALID', 'PRODUCT_NOT_PUBLISHED', 'OUT_OF_STOCK',
    ] as const;
    for (const codigo of codigos) {
      expect(ERROR_CODES).toContain(codigo);
      expect(HTTP_STATUS_BY_ERROR[codigo]).toBeGreaterThanOrEqual(400);
      expect(MESSAGES_PT_BR[codigo]).toBeTruthy();
      expect(RETRYABLE[codigo]).toBe(false);
    }
    expect(obterCapacidade('moderation.check')?.status).toBe('a_homologar');
  });
});
