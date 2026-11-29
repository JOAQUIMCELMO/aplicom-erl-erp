// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteErly } from '../../src/api/erly.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import { criarApp } from '../../src/ui/app.js';

function montar(): HTMLElement {
  document.body.innerHTML = '<div id="app"></div>';
  return document.getElementById('app')!;
}

function enviar(form: HTMLFormElement): void {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

async function estabilizar(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

const coreAuthQueFalha = (mfaRequerido = false): CoreAuth => ({
  entrar: async () => {
    if (mfaRequerido) return { token: 'pendente', mfaRequerido: true };
    throw new Error('Credenciais recusadas pelo Core.');
  },
  verificarMfa: async () => {
    throw new Error('Código de verificação inválido.');
  },
  sair: async () => undefined,
});

describe('fluxo de interface do ERLy', () => {
  it('exibe erro quando login é recusado', async () => {
    const raiz = montar();
    const app = criarApp(raiz, { coreAuth: coreAuthQueFalha() });
    await app.iniciar();
    const form = raiz.querySelector<HTMLFormElement>('form[data-action="login"]')!;
    form.querySelector<HTMLInputElement>('input[name="email"]')!.focus();
    enviar(form);
    await estabilizar();
    expect(raiz.textContent).toContain('Credenciais recusadas pelo Core.');
    expect(raiz.innerHTML).toContain('cm-alert--error');
    expect(document.activeElement).toBe(raiz.querySelector('[role="alert"]'));
  });

  it('exibe erro quando o código MFA é recusado', async () => {
    const raiz = montar();
    const app = criarApp(raiz, { coreAuth: coreAuthQueFalha(true) });
    await app.iniciar();
    enviar(raiz.querySelector<HTMLFormElement>('form[data-action="login"]')!);
    await estabilizar();
    expect(raiz.textContent).toContain('Verificação em duas etapas');
    enviar(raiz.querySelector<HTMLFormElement>('form[data-action="mfa"]')!);
    await estabilizar();
    expect(raiz.textContent).toContain('Código de verificação inválido.');
  });

  it('volta ao login quando o token expirou', async () => {
    const raiz = montar();
    let limpou = false;
    let chamou = false;
    const cliente = {
      listarConversas: async () => {
        chamou = true;
        throw new ApiError(
          { code: 'UNAUTHORIZED', message: 'Token expirado.' },
          401,
          'rastro-local',
        );
      },
      listarDocumentos: async () => [],
    } as unknown as ClienteErly;
    const app = criarApp(raiz, {
      coreAuth: coreAuthQueFalha(),
      cliente: () => cliente,
      sessao: {
        obter: () => 'token-expirado',
        salvar: () => undefined,
        limpar: () => { limpou = true; },
      },
    });
    await app.iniciar();
    expect(chamou).toBe(true);
    expect(limpou).toBe(true);
    expect(raiz.textContent).toContain('Sua sessão expirou.');
    expect(raiz.querySelector('form[data-action="login"]')).not.toBeNull();
  });
});
