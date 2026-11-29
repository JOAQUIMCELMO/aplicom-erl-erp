import { hash, verify } from '@node-rs/argon2';

/**
 * Hash de credenciais (A03). `@node-rs/argon2` usa Argon2id por padrão;
 * os parâmetros abaixo seguem a recomendação OWASP: 19 MiB, 2 passos, 1 thread.
 * O hash gerado é PHC string e carrega seus próprios parâmetros.
 */
const PARAMETROS = {
  memoryCost: 19_456,
  timeCost: 2,
  outputLen: 32,
  parallelism: 1,
} as const;

export async function hashSenha(valor: string): Promise<string> {
  return hash(valor, PARAMETROS);
}

/** Hash antigo SHA-256 não é aceito: falha fechada, sem compatibilidade insegura. */
export async function verificarSenha(
  valor: string,
  hashArmazenado: string,
): Promise<boolean> {
  try {
    return await verify(hashArmazenado, valor);
  } catch {
    return false;
  }
}
