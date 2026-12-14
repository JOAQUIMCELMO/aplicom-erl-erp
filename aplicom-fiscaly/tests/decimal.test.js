import test from 'node:test';
import assert from 'node:assert/strict';

import {
  aplicarPercentual,
  centavosDe,
  dividirArredondando,
  formatarCentavos,
  normalizarQuantidade,
  somarValores,
  unidadesDePercentual,
  ErroFiscal
} from '../src/index.js';

test('converte valor monetário em centavos sem ponto flutuante', () => {
  assert.equal(centavosDe('0.10'), 10n);
  assert.equal(centavosDe('1234.56'), 123456n);
  assert.equal(centavosDe('-1.5'), -150n);
  assert.equal(centavosDe('7'), 700n);
});

test('recusa number como valor monetário', () => {
  assert.throws(() => centavosDe(1.5), (erro) => {
    assert.ok(erro instanceof ErroFiscal);
    assert.equal(erro.codigo, 'VALOR_NAO_TEXTO');
    return true;
  });
});

test('recusa mais de 2 casas monetárias', () => {
  assert.throws(() => centavosDe('1.005'), (erro) => {
    assert.equal(erro.codigo, 'CASAS_DEMAIS');
    return true;
  });
});

test('formata centavos com 2 casas', () => {
  assert.equal(formatarCentavos(10n), '0.10');
  assert.equal(formatarCentavos(-150n), '-1.50');
  assert.equal(formatarCentavos(0n), '0.00');
});

test('soma valores sem acumular erro de ponto flutuante', () => {
  assert.equal(somarValores(['0.10', '0.20']), '0.30');
  assert.equal(somarValores(['0.07', '0.01', '0.01']), '0.09');
});

test('percentual usa escala de 4 casas', () => {
  assert.equal(unidadesDePercentual('18'), 180000n);
  assert.equal(unidadesDePercentual('7.5'), 75000n);
  assert.equal(unidadesDePercentual('0.0050'), 50n);
  assert.throws(() => unidadesDePercentual('100.0001'), /entre 0 e 100/);
  assert.throws(() => unidadesDePercentual('abc'), /percentual inválido/);
});

test('aplica percentual com arredondamento half-up explícito', () => {
  assert.equal(aplicarPercentual('100.00', '18'), '18.00');
  assert.equal(aplicarPercentual('0.01', '50'), '0.01');
  assert.equal(aplicarPercentual('1.00', '7.5'), '0.08');
  assert.equal(aplicarPercentual(10000n, '0'), '0.00');
});

test('divisão arredonda metade para longe do zero', () => {
  assert.equal(dividirArredondando(5n, 2n), 3n);
  assert.equal(dividirArredondando(-5n, 2n), -3n);
  assert.equal(dividirArredondando(4n, 2n), 2n);
  assert.throws(() => dividirArredondando(1n, 0n), /divisão por zero/);
});

test('quantidade aceita até 4 casas e devolve forma canônica', () => {
  assert.equal(normalizarQuantidade('1.2345'), '1.2345');
  assert.equal(normalizarQuantidade('0001.2000'), '1.2');
  assert.equal(normalizarQuantidade('0.5000'), '0.5');
  assert.equal(normalizarQuantidade('1.0000'), '1');
  assert.throws(() => normalizarQuantidade('1.23456'), /quantidade inválida/);
  assert.throws(() => normalizarQuantidade('-1'), /quantidade inválida/);
});

test('divisão recusa número em vez de bigint', () => {
  assert.throws(() => dividirArredondando(5, 2n), (erro) => {
    assert.ok(erro instanceof ErroFiscal);
    assert.equal(erro.codigo, 'VALOR_NAO_TEXTO');
    return true;
  });
});
