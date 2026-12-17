import { describe, expect, it } from 'vitest';
import {
  CABECALHOS_PROIBIDOS,
  MODO_ATIVACAO,
  ORDEM_PROTOCOLOS,
  POLITICA_ATIVACAO,
  PROTOCOLOS_CONTROLE,
  codigoProtocoloValido,
  exigirObedencia,
  listarProtocolos,
  modoAtivacao,
  protocoloPrimario,
} from '../../src/core/protocolos.js';

describe('protocolos de controle AIDIA', () => {
  it('coloca OBDC no topo e preserva a ordem fixa dos cinco códigos', () => {
    expect(ORDEM_PROTOCOLOS).toEqual(['OBDC', 'IIII', 'PPPP', 'OODA', 'EEEE']);
    expect(protocoloPrimario()).toBe('OBDC');
    expect(PROTOCOLOS_CONTROLE).toHaveLength(5);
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

  it('reconhece somente os cinco códigos vigentes', () => {
    expect(codigoProtocoloValido('OBDC')).toBe(true);
    expect(codigoProtocoloValido('OODA')).toBe(true);
    expect(codigoProtocoloValido('EEEE')).toBe(true);
    for (const removido of ['OOOO', 'AAAA', 'MMMM', 'CCCC', 'RRRR', 'ODSO']) {
      expect(codigoProtocoloValido(removido)).toBe(false);
    }
    expect(codigoProtocoloValido('GHST')).toBe(false);
    expect(codigoProtocoloValido('L99')).toBe(false);
    expect(codigoProtocoloValido('')).toBe(false);
  });

  it('opera em STANDBY_FIRST: sem ativação espontânea e com confirmação para gravar', () => {
    expect(MODO_ATIVACAO).toBe('STANDBY_FIRST');
    expect(modoAtivacao()).toBe('STANDBY_FIRST');
    expect(POLITICA_ATIVACAO).toEqual({
      modo: 'STANDBY_FIRST',
      ativacaoEspontanea: false,
      gatilhoObrigatorio: true,
      confirmacaoParaGravacao: true,
      eventosEncerradosSemModelo: true,
    });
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
