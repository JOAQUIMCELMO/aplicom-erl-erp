import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  normalizarValor, obterPadrao, obterRegra, PADRAO_APLICOM_V1,
  regrasPorCategoria, validarUso,
} from '../src/index.js';

describe('padrão pré-definido', () => {
  it('cataloga o padrão APLICOM_V1 com regras específicas por detalhe', () => {
    expect(PADRAO_APLICOM_V1.codigo).toBe('APLICOM_V1');
    expect(PADRAO_APLICOM_V1.regras.length).toBeGreaterThanOrEqual(17);
    expect(obterPadrao('APLICOM_V1')).toBe(PADRAO_APLICOM_V1);
    expect(obterPadrao('INEZISTENTE')).toBeUndefined();

    expect(obterRegra('CX-COR-002')?.parametros.textoNormal).toBe(4.5);
    expect(obterRegra('CX-COR-002')?.parametros.textoGrande).toBe(3);
    expect(obterRegra('CX-ESP-001')?.parametros.permitidos).toContain('16px');
    expect(obterRegra('CX-LAY-002')?.parametros.permitidos).toContain('768px');
    expect(obterRegra('CX-COMP-002')?.parametros.exigidos).toContain('focus-visible');
    expect(regrasPorCategoria('layout')).toHaveLength(3);
  });

  it('sem observações, nada é inventado: regras ficam não verificáveis', () => {
    const relatorio = validarUso({});
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.violacoes).toEqual([]);
    expect(relatorio.naoVerificaveis.length).toBe(relatorio.totalRegras);
  });

  it('listas vazias são ausência de observação, não aprovação', () => {
    const relatorio = validarUso({
      cores: [], classes: [], focoVisivel: true,
    });
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.naoVerificaveis).toContain('CX-COR-001');
    expect(relatorio.naoVerificaveis).toContain('CX-COMP-001');
    expect(relatorio.naoVerificaveis).not.toContain('CX-ACE-001');
  });

  it('aceita um uso declarado dentro do padrão', () => {
    const relatorio = validarUso({
      cores: ['#ffffff', '#0b5fff'],
      contrasteTexto: 7,
      contrasteTextoGrande: 4.5,
      familiaFonte: PADRAO_APLICOM_V1.tokens.typography.family,
      tamanhosFonte: ['0.875rem', '1rem'],
      espacamentos: ['8px', '16px'],
      classes: ['cm-button', 'cm-card'],
      estadosBotao: ['normal', 'hover', 'disabled', 'focus-visible'],
      estilosInline: false,
      regioesShell: ['cm-shell__header', 'cm-shell__nav', 'cm-shell__main', 'cm-shell__footer'],
      breakpoints: ['768px'],
      densidades: ['cm-density--confortavel'],
      focoVisivel: true,
      movimentoReduzido: true,
      usaApiOuTenant: false,
      cssLocal: false,
    });
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.violacoes).toEqual([]);
  });

  it('compara cores por identidade, ignorando notação e alfa', () => {
    expect(normalizarValor('#fff')).toBe(normalizarValor('#ffffff'));
    expect(normalizarValor('rgba(22, 32, 44, 0.08)')).toBe(normalizarValor('#16202c'));

    const relatorio = validarUso({
      cores: ['rgb(255, 255, 255)', 'rgba(22, 32, 44, 0.12)'],
    });
    expect(relatorio.violacoes).toEqual([]);
    expect(relatorio.naoVerificaveis).not.toContain('CX-COR-001');
  });

  it('recusa classe publicada com prefixo, mas fora do catálogo', () => {
    const relatorio = validarUso({ classes: ['cm-button', 'cm-inexistente'] });
    expect(relatorio.violacoes.map((v) => v.regraId)).toEqual(['CX-COMP-001']);
    expect(relatorio.violacoes[0]?.mensagem).toMatch(/não publicada/);
  });

  it('recusa cor fora da paleta, estilo inline e CSS local', () => {
    const relatorio = validarUso({
      cores: ['#123456'],
      estilosInline: true,
      cssLocal: true,
    });
    expect(relatorio.conforme).toBe(false);
    expect(relatorio.violacoes.map((v) => v.regraId)).toEqual([
      'CX-COR-001', 'CX-COMP-003', 'CX-FRO-002',
    ]);
    expect(relatorio.violacoes.every((v) => v.severidade === 'obrigatoria')).toBe(true);
  });

  it('recomendações não impedem a conformidade', () => {
    const relatorio = validarUso({
      pesosFonte: ['900'],
      raios: ['40px'],
      densidades: ['cm-density--inexistente'],
    });
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.violacoes.map((v) => v.regraId)).toEqual([
      'CX-TIP-003', 'CX-ESP-002', 'CX-LAY-003',
    ]);
    expect(relatorio.violacoes.every((v) => v.severidade === 'recomendada')).toBe(true);
  });

  it('mantém a fronteira: o pacote não contém API, tenant ou credencial', () => {
    const diretorio = fileURLToPath(new URL('../src/', import.meta.url));
    const visitar = (atual: string): string[] => readdirSync(atual, { withFileTypes: true })
      .flatMap((entrada) => {
        const completo = `${atual}/${entrada.name}`;
        return entrada.isDirectory()
          ? visitar(completo)
          : entrada.name.endsWith('.ts') && entrada.name !== 'regras.ts'
            ? [readFileSync(completo, 'utf8')]
            : [];
      });
    const codigo = visitar(diretorio).join('\n');
    expect(codigo).not.toMatch(/fetch\(|tenantId|Authorization|client_secret|\/api\/v1/);
  });
});
