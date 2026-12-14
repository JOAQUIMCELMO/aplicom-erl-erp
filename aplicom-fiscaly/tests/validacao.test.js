import test from 'node:test';
import assert from 'node:assert/strict';

import {
  carregarDominios,
  codigoDoRotulo,
  obterDominio,
  rotuloDoCodigo,
  validarCatalogo,
  validarCodigo,
  validarGrupo,
  validarValor,
  ErroFiscal
} from '../src/index.js';

test('catálogo estrutural está íntegro', () => {
  const resultado = validarCatalogo();
  assert.deepEqual(resultado.erros, []);
  assert.equal(resultado.ok, true);
  assert.deepEqual(resultado.resumo, {
    grupos: 14,
    campos: 113,
    dominios: 9,
    normalizacoes: 3
  });
});

test('domínios fechados têm os códigos extraídos', () => {
  assert.deepEqual(
    obterDominio('zfmTipoCredito').valores.map((valor) => valor.codigo),
    ['0', '1', '2', '3', '4']
  );
  assert.deepEqual(
    obterDominio('creditoPresumido').valores.map((valor) => valor.codigo),
    ['1', '2', '3', '4', '5']
  );
  assert.deepEqual(
    obterDominio('issExigibilidade').valores.map((valor) => valor.codigo),
    ['1', '2', '3', '4', '5', '6', '7']
  );
});

test('domínios não se repetem', () => {
  const ids = carregarDominios().dominios.map((dominio) => dominio.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('código fora do domínio falha', () => {
  assert.throws(() => validarCodigo('zfmTipoCredito', '9'), /fora do domínio/);
  assert.equal(validarCodigo('zfmTipoCredito', '4'), true);
});

test('rótulo e código são conversíveis nos dois sentidos', () => {
  assert.equal(rotuloDoCodigo('tipoEnte', '3'), 'Distrito Federal');
  assert.equal(codigoDoRotulo('tipoEnte', 'Distrito Federal'), '3');
  assert.equal(rotuloDoCodigo('tipoEnte', '9'), null);
});

test('valida grupo completo com domínio', () => {
  const resultado = validarGrupo('ibsZfm', {
    tipoCredito: '1',
    valorCredito: '10.00'
  });
  assert.deepEqual(resultado, { ok: true, erros: [] });
});

test('campo não declarado é erro, não é ignorado', () => {
  const resultado = validarGrupo('ibsZfm', { tipoCredito: '1', campoInventado: 'x' });
  assert.equal(resultado.ok, false);
  assert.equal(resultado.erros[0].codigo, 'CAMPO_DESCONHECIDO');
});

test('código inválido é reportado por campo', () => {
  const resultado = validarGrupo('ibsZfm', { tipoCredito: '9' });
  assert.equal(resultado.ok, false);
  assert.equal(resultado.erros[0].campo, 'tipoCredito');
  assert.match(resultado.erros[0].mensagem, /fora do domínio/);
});

test('exigirTodos reporta ausência', () => {
  const resultado = validarGrupo('transferenciaCredito', { valorIbs: '1.00' }, { exigirTodos: true });
  assert.equal(resultado.ok, false);
  assert.deepEqual(resultado.erros.map((erro) => erro.codigo), ['CAMPO_OBRIGATORIO']);
});

test('percentual fora da faixa é rejeitado no grupo', () => {
  const resultado = validarGrupo('compraGovernamental', { percentualReducao: '110' });
  assert.equal(resultado.ok, false);
  assert.equal(resultado.erros[0].codigo, 'PERCENTUAL_FORA_DA_FAIXA');
});

test('inteiro recusa valor fora do intervalo seguro', () => {
  assert.equal(validarValor('inteiro', '9007199254740991'), Number.MAX_SAFE_INTEGER);
  assert.throws(() => validarValor('inteiro', '9007199254740993'), (erro) => {
    assert.ok(erro instanceof ErroFiscal);
    assert.equal(erro.codigo, 'VALOR_INVALIDO');
    return true;
  });
});
