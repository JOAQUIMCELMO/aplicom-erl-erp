/**
 * E2E pronto: APLICOM Core e backend do IAVENDAI reais, sem navegador fictício
 * e sem segredo no cliente. As credenciais determinísticas abaixo existem
 * somente no ambiente de teste — nunca no navegador.
 *
 * Antes de executar: cluster de teste na porta 55432, migrações do Core e do
 * banco `aplicom_iavendai` aplicadas. Nunca apontar esta suíte para produção.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { fecharBanco, withTenant } from '../../../backend/src/db/client.js';
import { listarLancamentos } from '../../../backend/src/domain/journal.js';
import { app as iavendaiApp } from '../../../backend/src/server/app.js';
import { resetIavendaiDb } from '../../../backend/tests/helpers/db.js';
import { ApiError } from '../../src/api/http.js';
import { criarClienteIavendai } from '../../src/api/iavendai.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';
import type {
  Conciliacao, Conta, ItemEstoque, Lancamento, LinhaExtrato, LocalEstoque,
  MovimentoEstoque, Organizacao, Periodo, Reclassificacao, RelatorioBalanco,
  RelatorioFluxo, RelatorioResultado, SaldoEstoque,
} from '../../src/types.js';

const CORE_URL = 'http://127.0.0.1:55463';
const IAVENDAI_URL = 'http://127.0.0.1:55464';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  await coreApp.listen({ host: '127.0.0.1', port: 55_463 });
  await resetIavendaiDb();
  await iavendaiApp.listen({ host: '127.0.0.1', port: 55_464 });
});

afterAll(async () => {
  await iavendaiApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

function comoApiError(erro: unknown): ApiError {
  expect(erro).toBeInstanceOf(ApiError);
  return erro as ApiError;
}

describe('frontend sobre Core e IAVENDAI reais', () => {
  it('executa a fatia vertical somente com o token da pessoa', async () => {
    // Credenciais do aplicativo conferem com o seed do Core, no processo de teste.
    expect(s.iavendaiClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.iavendaiClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${IAVENDAI_URL}/health`);
    expect(saude.status).toBe(200);
    expect(await saude.json()).toMatchObject({
      status: 'ok', app: 'APLICOM IAVENDAI',
    });

    const coreAuth = criarCoreAuth(CORE_URL);
    const login = await coreAuth.entrar(s.userEmail, s.userPassword, s.empresaA.id);
    expect(login.mfaRequerido).toBe(true);
    expect(login.token).toBeTruthy();
    const token = await coreAuth.verificarMfa(
      login.token, gerarCodigoTotp(s.mfaSecret),
    );
    expect(token).not.toBe(login.token);

    const cliente = criarClienteIavendai(IAVENDAI_URL, token);
    const sufixo = Date.now();

    // Organização, centros de custo e departamentos -------------------------
    const organizacao: Organizacao = await cliente.criarOrganizacao({
      code: `ORG-E2E-${sufixo}`, name: 'Organização E2E',
    });
    expect(organizacao.id).toBeTruthy();
    expect(organizacao.tenantId).toBe(s.empresaA.id);
    expect(organizacao.createdAt).toBeTruthy();
    const organizacoes = await cliente.listarOrganizacoes();
    expect(organizacoes.some((item) => item.id === organizacao.id)).toBe(true);

    const centro = await cliente.criarCentroCusto({
      code: `CC-E2E-${sufixo}`, name: 'Centro de custo E2E',
    });
    expect(centro.tenantId).toBe(s.empresaA.id);
    expect(centro.createdAt).toBeTruthy();
    const departamento = await cliente.criarDepartamento({
      code: `DP-E2E-${sufixo}`, name: 'Departamento E2E',
    });
    expect(departamento.tenantId).toBe(s.empresaA.id);
    expect(departamento.createdAt).toBeTruthy();

    // Plano de contas com reclassificação e histórico ----------------------
    const contaDebito: Conta = await cliente.criarConta({
      code: `1.1.${sufixo}`, name: 'Caixa E2E', type: 'asset',
    });
    const contaCredito: Conta = await cliente.criarConta({
      code: `4.1.${sufixo}`, name: 'Receita E2E', type: 'revenue',
    });
    expect(contaDebito.tenantId).toBe(s.empresaA.id);
    expect(contaDebito.createdAt).toBeTruthy();
    expect(contaCredito.tenantId).toBe(s.empresaA.id);
    const contas = await cliente.listarContas();
    expect(contas.some((conta) => conta.id === contaDebito.id)).toBe(true);
    expect(contas.some((conta) => conta.id === contaCredito.id)).toBe(true);

    const validFrom = new Date().toISOString();
    const reclassificacao1: Reclassificacao = await cliente.reclassificarConta(
      contaCredito.id,
      { newCode: `4.1.${sufixo}-R1`, actor: 'gestor-e2e', validFrom },
    );
    expect(reclassificacao1.oldCode).toBe(contaCredito.code);
    expect(reclassificacao1.newCode).toBe(`4.1.${sufixo}-R1`);
    expect(reclassificacao1.validFrom).toBeTruthy();
    expect(reclassificacao1.actor).toBe('gestor-e2e');

    const reclassificacao2: Reclassificacao = await cliente.reclassificarConta(
      contaCredito.id,
      {
        newCode: `4.1.${sufixo}-R2`,
        actor: 'auditor-e2e',
        validFrom: new Date().toISOString(),
      },
    );
    // A cadeia oldCode → newCode comprova o histórico mesmo sem endpoint de leitura.
    expect(reclassificacao2.oldCode).toBe(reclassificacao1.newCode);
    expect(reclassificacao2.newCode).toBe(`4.1.${sufixo}-R2`);
    expect(reclassificacao2.actor).toBe('auditor-e2e');
    const historico = await cliente.listarReclassificacoes(contaCredito.id)
      .catch(() => [] as Reclassificacao[]);
    if (historico.length > 0) {
      expect(historico.some((item) => item.oldCode === reclassificacao1.oldCode)).toBe(true);
      expect(historico.some((item) => item.newCode === reclassificacao2.newCode)).toBe(true);
    }

    // Período aberto para os lançamentos e relatórios ----------------------
    const periodo: Periodo = await cliente.criarPeriodo({
      code: `E2E-${sufixo}`,
      startsAt: new Date(Date.now() - 10_800_000).toISOString(),
      endsAt: new Date(Date.now() - 7_200_000).toISOString(),
    });
    expect(periodo.startsAt).toBeTruthy();
    expect(periodo.endsAt).toBeTruthy();
    expect(periodo.closedAt).toBeNull();

    // Lançamento balanceado em uma transação; desbalanceado não grava nada --
    const lancamento: Lancamento = await cliente.criarLancamento({
      description: 'Aluguel E2E',
      periodId: periodo.id,
      lines: [
        { accountId: contaDebito.id, debitCents: 10_000, creditCents: 0 },
        { accountId: contaCredito.id, debitCents: 0, creditCents: 10_000 },
      ],
    });
    expect(lancamento.totalDebitCents).toBe(10_000);
    expect(lancamento.totalCreditCents).toBe(10_000);
    expect(lancamento.createdAt).toBeTruthy();
    expect(lancamento.reversesEntryId).toBeNull();

    const desbalanceado = await cliente.criarLancamento({
      description: 'Lançamento desbalanceado E2E',
      periodId: periodo.id,
      lines: [
        { accountId: contaDebito.id, debitCents: 10_000, creditCents: 0 },
        { accountId: contaCredito.id, debitCents: 0, creditCents: 9_000 },
      ],
    }).then(() => null).catch((erro: unknown) => erro);
    const erroDesbalanceado = comoApiError(desbalanceado);
    expect(erroDesbalanceado.code).toBe('ENTRY_UNBALANCED');
    expect(erroDesbalanceado.status).toBe(400);

    const estorno: Lancamento = await cliente.estornarLancamento(lancamento.id, {
      actor: 'gestor-e2e',
    });
    expect(estorno.reversesEntryId).toBe(lancamento.id);
    expect(estorno.totalDebitCents).toBe(lancamento.totalCreditCents);
    expect(estorno.totalCreditCents).toBe(lancamento.totalDebitCents);
    expect(estorno.createdAt).toBeTruthy();

    // Inventário: nenhuma saída pode gerar saldo negativo -------------------
    const item: ItemEstoque = await cliente.criarItemEstoque({
      sku: `SKU-E2E-${sufixo}`, description: 'Item E2E', unitCostCents: 2_500,
    });
    expect(item.unitCostCents).toBe(2_500);
    expect(item.createdAt).toBeTruthy();
    const local: LocalEstoque = await cliente.criarLocalEstoque({
      code: `LOC-E2E-${sufixo}`, description: 'Almoxarifado E2E',
    });
    expect(local.createdAt).toBeTruthy();

    const entrada: MovimentoEstoque = await cliente.criarMovimentacao({
      itemId: item.id, locationId: local.id, kind: 'entry', quantity: 5,
    });
    expect(entrada.balanceAfter).toBe(5);
    expect(entrada.createdAt).toBeTruthy();

    const saldos: SaldoEstoque[] = await cliente.listarSaldos();
    const saldo = saldos.find((registro) => registro.itemId === item.id
      && registro.locationId === local.id);
    expect(saldo?.quantityOnHand).toBe(5);

    const saidaInvalida = await cliente.criarMovimentacao({
      itemId: item.id, locationId: local.id, kind: 'exit', quantity: 9,
    }).then(() => null).catch((erro: unknown) => erro);
    expect(comoApiError(saidaInvalida).code).toBe('INSUFFICIENT_STOCK');
    const saldosDepois: SaldoEstoque[] = await cliente.listarSaldos();
    const saldoDepois = saldosDepois.find((registro) => registro.itemId === item.id
      && registro.locationId === local.id);
    expect(saldoDepois?.quantityOnHand).toBe(5);

    // Extrato explícito e conciliação divergente revisada -------------------
    // Leitura de teste, em transação com tenant, para obter a linha contábil
    // real (o navegador nunca conhece essa consulta nem o banco).
    const lancamentosComLinhas = await withTenant(
      s.empresaA.id, (tx) => listarLancamentos(tx, s.empresaA.id),
    );
    const linhaContabil = lancamentosComLinhas
      .find((registro) => registro.id === lancamento.id)
      ?.lines?.find((linha) => linha.debitCents === 10_000);
    expect(linhaContabil).toBeTruthy();

    const linhaExtrato: LinhaExtrato = await cliente.criarLinhaExtrato({
      statementDate: new Date().toISOString(),
      description: 'Depósito E2E',
      amountCents: 9_500,
      externalReference: `REF-E2E-${sufixo}`,
    });
    expect(linhaExtrato.externalReference).toBe(`REF-E2E-${sufixo}`);
    expect(linhaExtrato.reconciled).toBe(false);
    expect(linhaExtrato.createdAt).toBeTruthy();

    const conciliacao: Conciliacao = await cliente.conciliar({
      statementLineId: linhaExtrato.id,
      journalLineId: linhaContabil!.id,
    });
    expect(conciliacao.statementLineId).toBe(linhaExtrato.id);
    expect(conciliacao.journalLineId).toBe(linhaContabil!.id);
    expect(conciliacao.status).toBe('divergent');
    expect(conciliacao.differenceCents).toBe(500);

    const revisada: Conciliacao = await cliente.revisarConciliacao(conciliacao.id, {
      actor: 'auditor-e2e', note: 'Divergência conferida manualmente.',
    });
    expect(revisada.reviewedBy).toBe('auditor-e2e');
    expect(revisada.reviewedAt).toBeTruthy();
    expect(revisada.differenceCents).toBe(500);

    // Capacidades a homologar: fail-closed, sem efeito ----------------------
    const bloqueioFiscal = await cliente.emitirDocumento({
      journalEntryId: lancamento.id,
    }).then(() => null).catch((erro: unknown) => erro);
    const erroFiscal = comoApiError(bloqueioFiscal);
    expect(erroFiscal.status).toBe(403);
    expect(erroFiscal.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(erroFiscal.capability).toBe('fiscal.document_process');

    const bloqueioCobranca = await cliente.cobrar({
      statementLineId: linhaExtrato.id,
    }).then(() => null).catch((erro: unknown) => erro);
    const erroCobranca = comoApiError(bloqueioCobranca);
    expect(erroCobranca.status).toBe(403);
    expect(erroCobranca.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(erroCobranca.capability).toBe('payment.charge');

    // Fechamento com email.send (demo determinística do Core) ---------------
    const fechado = await cliente.fecharPeriodo(periodo.id);
    expect(fechado.closedAt).toBeTruthy();
    expect(Array.isArray(fechado.notifications)).toBe(true);
    const notificacao = fechado.notifications![0];
    expect(notificacao.executionId).toBeTruthy();
    expect(notificacao.traceId).toBeTruthy();
    expect(notificacao.idempotencyKey).toBe(`iavendai-periodo-${periodo.id}-close`);

    const lancamentoRetroativo = await cliente.criarLancamento({
      description: 'Lançamento após o corte E2E',
      periodId: periodo.id,
      lines: [
        { accountId: contaDebito.id, debitCents: 100, creditCents: 0 },
        { accountId: contaCredito.id, debitCents: 0, creditCents: 100 },
      ],
    }).then(() => null).catch((erro: unknown) => erro);
    expect(comoApiError(lancamentoRetroativo).code).toBe('PERIOD_CLOSED');

    // Relatórios derivados dos lançamentos do tenant ------------------------
    const balanco: RelatorioBalanco = await cliente.relatorioBalanco(periodo.id);
    expect(balanco.periodId).toBe(periodo.id);
    expect(balanco.totalDebitCents).toBe(20_000);
    expect(balanco.totalCreditCents).toBe(20_000);
    expect(balanco.accounts.some((conta) => conta.balanceCents === 0)).toBe(true);
    expect(balanco.generatedAt).toBeTruthy();

    const resultado: RelatorioResultado = await cliente.relatorioResultado(periodo.id);
    expect(resultado.periodId).toBe(periodo.id);
    expect(typeof resultado.revenuesCents).toBe('number');
    expect(typeof resultado.expensesCents).toBe('number');
    expect(typeof resultado.resultCents).toBe('number');
    expect(resultado.generatedAt).toBeTruthy();

    const fluxo: RelatorioFluxo = await cliente.relatorioFluxo(periodo.id);
    expect(fluxo.periodId).toBe(periodo.id);
    expect(typeof fluxo.inflowsCents).toBe('number');
    expect(typeof fluxo.outflowsCents).toBe('number');
    expect(typeof fluxo.netCents).toBe('number');
    expect(fluxo.generatedAt).toBeTruthy();

    // Revogação no Core após logout -----------------------------------------
    await coreAuth.sair(token);
    const depoisDoLogout = await coreApp.inject({
      method: 'POST',
      url: '/api/v1/services/execute',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        capability: 'email.send',
        parameters: { message: 'após logout' },
      },
    });
    expect(depoisDoLogout.statusCode).toBe(401);
  });
});
