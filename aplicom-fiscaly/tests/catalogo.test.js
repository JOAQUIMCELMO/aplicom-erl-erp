import test from 'node:test';
import assert from 'node:assert/strict';

import {
  carregarGrupos,
  listarGrupos,
  obterCampo,
  obterGrupo,
  ErroFiscal
} from '../src/index.js';

test('catálogo declara 14 grupos', () => {
  const { grupos } = carregarGrupos();
  assert.equal(grupos.length, 14);
});

test('ids de grupo são únicos', () => {
  const ids = listarGrupos().map((grupo) => grupo.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('todo grupo tem nível e campos', () => {
  for (const grupo of carregarGrupos().grupos) {
    assert.ok(['item', 'cabecalho'].includes(grupo.nivel), grupo.id);
    assert.ok(grupo.campos.length > 0, grupo.id);
  }
});

test('grupo desconhecido falha com código estável', () => {
  assert.throws(() => obterGrupo('naoExiste'), (erro) => {
    assert.ok(erro instanceof ErroFiscal);
    assert.equal(erro.codigo, 'GRUPO_DESCONHECIDO');
    return true;
  });
});

test('campos da reforma estão declarados', () => {
  const ibsUf = obterGrupo('ibsUf');
  assert.deepEqual(
    ibsUf.campos.map((campo) => campo.nome),
    [
      'cst',
      'codigoClassificacaoTributaria',
      'valorBaseCalculo',
      'aliquota',
      'percentualDiferimento',
      'valorDiferimento',
      'valorTributoDevolvido',
      'percentualReducaoAliquota',
      'aliquotaEfetiva',
      'valor'
    ]
  );
  assert.equal(obterCampo('ibsUf', 'valor').tipo, 'valor');
});

test('compra governamental é grupo de cabeçalho', () => {
  assert.equal(obterGrupo('compraGovernamental').nivel, 'cabecalho');
  assert.equal(obterGrupo('compraGovernamentalItem').nivel, 'item');
});

test('catálogo em cache é imutável', () => {
  const grupo = obterGrupo('ibsUf');
  assert.ok(Object.isFrozen(grupo));
  assert.ok(Object.isFrozen(grupo.campos));
  assert.throws(() => {
    grupo.campos.push({ nome: 'inventado' });
  }, TypeError);
});
