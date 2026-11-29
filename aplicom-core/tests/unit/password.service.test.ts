import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hashSenha,
  verificarSenha,
} from '../../src/modules/auth/password.service.js';

describe('Hash de credenciais', () => {
  it('gera Argon2id com os parâmetros definidos', async () => {
    const hash = await hashSenha('senha-teste');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it('aceita a senha correta e rejeita a incorreta', async () => {
    const hash = await hashSenha('senha-teste');
    expect(await verificarSenha('senha-teste', hash)).toBe(true);
    expect(await verificarSenha('outra-senha', hash)).toBe(false);
  });

  it('rejeita hash SHA-256 legado sem fallback inseguro', async () => {
    const legado = createHash('sha256').update('senha-teste').digest('hex');
    expect(await verificarSenha('senha-teste', legado)).toBe(false);
  });
});
