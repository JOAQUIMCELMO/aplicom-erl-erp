import { describe, expect, it } from 'vitest';
import {
  CABECALHOS_PROIBIDOS,
  ORDEM_PROTOCOLOS,
  PROTOCOLOS_CONTROLE,
  codigoProtocoloValido,
  exigirObedencia,
  listarProtocolos,
  protocoloPrimario,
} from '../../src/core/protocolos.js';

describe('protocolos de controle AIDIA', () => {
  it('coloca OBDC no topo e preserva a ordem dos oito códigos', () => {
    expect(ORDEM_PROTOCOLOS).toEqual([
      'OBDC',
      'OOOO',
      'AAAA',
      'PPPP',
      'EEEE',
      'CCCC',
      'IIII',
      'OODA',
    ]);
    expect(protocoloPrimario()).toBe('OBDC');
    expect(PROTOCOLOS_CONTROLE).toHaveLength(8);
  });

  it('define expansão, função e mecanismo executável para cada código', () => {
    for (const [indice, protocolo] of PROTOCOLOS_CONTROLE.entries()) {
      expect(protocolo.ordem).toBe(indice + 1);
      expect(protocolo.codigo).toBe(ORDEM_PROTOCOLOS[indice]);
      expect(protocolo.expansao.length).toBeGreaterThan(10);
      expect(protocolo.funcao.length).toBeGreaterThan(30);
      expect(protocolo.mecanismo.length).toBeGreaterThan(20);
    }
  });

  it('reconhece somente os oito códigos normativos', () => {
    expect(codigoProtocoloValido('OBDC')).toBe(true);
    expect(codigoProtocoloValido('OODA')).toBe(true);
    expect(codigoProtocoloValido('GHST')).toBe(false);
    expect(codigoProtocoloValido('L99')).toBe(false);
    expect(codigoProtocoloValido('')).toBe(false);
  });

  it('registra as adaptações ERL que impedem Vault, ML local, cache e promoção', () => {
    const Adaptacoes = PROTOCOLOS_CONTROLE.map((p) => p.adaptacaoErl).filter(
      (texto): texto is string => texto !== null,
    ).join(' ').toLowerCase();

    expect(Adaptacoes).toContain('secret-provider.ts');
    expect(Adaptacoes).toContain('ml local');
    expect(Adaptacoes).toContain('cache de resposta');
    expect(Adaptacoes).toContain('homologação erl');
    expect(Adaptacoes).not.toContain('vault_read_secret');
  });

  it('OBDC bloqueia cabeçalhos que tentam definir tenant ou aplicativo', () => {
    expect(CABECALHOS_PROIBIDOS).toEqual(['x-aidia-tenant-id', 'x-aidia-app-code']);
    expect(exigirObedencia({ 'x-aidia-project-id': 'uuid' })).toBe('OBDC');

    for (const cabecalho of CABECALHOS_PROIBIDOS) {
      expect(() => exigirObedencia({ [cabecalho]: 'valor' })).toThrowError(
        /OBDC: identidade e origem/,
      );
    }
  });

  it('não expõe segredos nem credenciais na listagem', () => {
    const serializado = JSON.stringify(listarProtocolos()).toLowerCase();
    expect(serializado).not.toContain('"apikey"');
    expect(serializado).not.toContain('supabase_service_role_key');
    expect(serializado).not.toContain('token=');
  });
});
