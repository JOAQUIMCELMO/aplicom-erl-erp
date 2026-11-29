import { describe, expect, it } from 'vitest';
import type { ConnectorContext } from '../../src/modules/connectors/connector.interface.js';
import {
  criptografarSecreto,
  descriptografarSecreto,
  localSecretProvider,
} from '../../src/modules/connectors/secret-provider.js';

const TENANT_A = '018f3c2a-7b4e-7c11-9a03-4f2d8e1b6c90';
const TENANT_B = '018f3c2a-7b4e-7c11-9a03-4f2d8e1b6c91';
const SEGREDO = { secret: 'JBSWY3DPEHPK3PXP' };

describe('Cofre local AES-256-GCM por tenant', () => {
  it('cifra e decifra com chave derivada e AAD do tenant', () => {
    const referencia = criptografarSecreto(SEGREDO, TENANT_A);
    expect(referencia.startsWith('v2:')).toBe(true);
    expect(referencia.split(':')).toHaveLength(5);
    expect(referencia).not.toContain(SEGREDO.secret);
    expect(descriptografarSecreto(referencia, TENANT_A)).toEqual(SEGREDO);
  });

  it('nega referência de outro tenant e sem tenant', () => {
    const referencia = criptografarSecreto(SEGREDO, TENANT_A);
    expect(() => descriptografarSecreto(referencia, TENANT_B))
      .toThrow(/outro tenant/);
    expect(() => descriptografarSecreto(referencia))
      .toThrow(/outro tenant/);
  });

  it('mantém legíveis as referências v1 gravadas antes da derivação', () => {
    const legada = criptografarSecreto(SEGREDO);
    expect(legada.split(':')).toHaveLength(3);
    expect(descriptografarSecreto(legada)).toEqual(SEGREDO);
    expect(descriptografarSecreto(legada, TENANT_A)).toEqual(SEGREDO);
  });

  it('rejeita referência malformada', () => {
    expect(() => descriptografarSecreto('invalida')).toThrow();
    expect(() => descriptografarSecreto(`v2:${TENANT_A}:a:b`)).toThrow();
  });

  it('rejeita tag de autenticação adulterada', () => {
    const [versao, tenant, iv, tag, ciphertext] =
      criptografarSecreto(SEGREDO, TENANT_A).split(':');
    const bytes = Buffer.from(tag!, 'base64');
    bytes[0] = bytes[0]! ^ 0x01;
    const tagAdulterada = bytes.toString('base64');
    const adulterada = [versao, tenant, iv, tagAdulterada, ciphertext].join(':');
    expect(() => descriptografarSecreto(adulterada, TENANT_A)).toThrow();
  });

  it('resolver usa o tenant do contexto do conector', async () => {
    const referencia = criptografarSecreto(SEGREDO, TENANT_A);
    const context: ConnectorContext = {
      tenantId: TENANT_A,
      appId: 'APLICOM_RCAFACIL',
      capabilityCode: 'email.send',
      operationCode: 'send',
      parameters: {},
      timeoutMs: 1000,
    };
    await expect(localSecretProvider.resolver(referencia, context))
      .resolves.toEqual(SEGREDO);
    await expect(localSecretProvider.resolver(referencia, {
      ...context, tenantId: TENANT_B,
    })).rejects.toThrow(/outro tenant/);
  });
});
