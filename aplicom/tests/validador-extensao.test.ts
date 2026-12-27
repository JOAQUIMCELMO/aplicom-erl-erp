import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  conjuntoPadraoManifestos,
  validarExtensao,
  type ConjuntoManifestos,
  type EntradaValidacaoExtensao,
  type RelatorioExtensao,
} from '../src/extensoes/index.js';
import type { ManifestoAplicacao } from '../src/motor/manifestos/tipos.js';

const raiz = fileURLToPath(new URL('../../', import.meta.url));

function ler(rel: string): string {
  return readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
}

function validar(
  substituicoes?: Record<string, string | null>,
  manifestos?: EntradaValidacaoExtensao['manifestos'],
): RelatorioExtensao {
  return validarExtensao({ raiz, substituicoes, manifestos });
}

function contem(lista: readonly string[], trecho: string): boolean {
  return lista.some((item) => item.includes(trecho));
}

function conjunto(): ConjuntoManifestos {
  return JSON.parse(JSON.stringify(conjuntoPadraoManifestos())) as ConjuntoManifestos;
}

describe('validador único de extensão — repositório real', () => {
  it('aprova o repositório corrente sem violações', () => {
    const relatorio = validar();
    expect(relatorio.violacoes).toEqual([]);
    expect(relatorio.conforme).toBe(true);
    expect(relatorio.codigo).toBe('EXTENSAO-APLICOM');
    expect(contem(relatorio.verificacoes, '12 manifestos MA')).toBe(true);
    expect(contem(relatorio.verificacoes, '15 capacidades no catálogo universal')).toBe(true);
    expect(contem(relatorio.verificacoes, '14 cópias')).toBe(true);
    expect(contem(relatorio.verificacoes, 'OpenAPI: duas cópias')).toBe(true);
  });

  it('trata .env.example ausente (ERLY e AIDIA) como não verificável, não como violação', () => {
    const relatorio = validar();
    expect(relatorio.violacoes).toEqual([]);
    expect(contem(relatorio.naoVerificaveis, 'APLICOM_ERLY')).toBe(true);
    expect(contem(relatorio.naoVerificaveis, 'APLICOM_AIDIA')).toBe(true);
    const oculto = validar({ 'convens/backend/.env.example': null });
    expect(oculto.violacoes).toEqual([]);
    expect(contem(oculto.naoVerificaveis, 'APLICOM_CONVENS')).toBe(true);
  });

  it('aceita seed parcial do Core (10 apps; ERLY e CLINIC ausentes são permitidos)', () => {
    const seed = ler('aplicom-core/tests/helpers/seed.ts');
    expect(seed).toContain("code: 'APLICOM_CONVENS'");
    expect(seed).not.toContain('APLICOM_ERLY');
    expect(seed).not.toContain('APLICOM_CLINIC');
    expect(validar().violacoes).toEqual([]);
  });
});

describe('validador único de extensão — manifestos e segredos', () => {
  it('reprova aplicação duplicada e segredo em manifesto sobrescrito', () => {
    const c = conjunto();
    const apps = JSON.parse(JSON.stringify(c.aplicacoes)) as ManifestoAplicacao[];
    apps.push(JSON.parse(JSON.stringify(apps[0])) as ManifestoAplicacao);
    const duplicado = validar(undefined, { aplicacoes: apps });
    expect(contem(duplicado.violacoes, 'código de aplicação duplicado')).toBe(true);
    expect(duplicado.conforme).toBe(false);

    const c2 = conjunto();
    const apps2 = JSON.parse(JSON.stringify(c2.aplicacoes)) as ManifestoAplicacao[];
    apps2[0].publico = 'postgres://usuario:segredo@127.0.0.1:5432/db';
    const vazado = validar(undefined, { aplicacoes: apps2 });
    expect(contem(vazado.violacoes, '[SEGREDO] manifesto')).toBe(true);
    expect(vazado.conforme).toBe(false);
  });

  it('reprova APP_FANTASMA no seed e divergência de timeout entre seed e MF', () => {
    const seed = ler('aplicom-core/tests/helpers/seed.ts');
    const fantasma = validar({
      'aplicom-core/tests/helpers/seed.ts': seed.replace(
        "code: 'APLICOM_CONVENS'",
        "code: 'APLICOM_FANTASMA'",
      ),
    });
    expect(contem(fantasma.violacoes, "seed: app 'APLICOM_FANTASMA' não declarado em MA")).toBe(true);

    const timeout = validar({
      'aplicom-core/tests/helpers/seed.ts': seed.replace('timeoutMs: 2000', 'timeoutMs: 2500'),
    });
    expect(contem(timeout.violacoes, "seed x MF 'email.send': timeoutMs")).toBe(true);
  });

  it('reprova drift entre SQL de publicação e MF de email.inbox_sync', () => {
    const sql = ler('erlmail/scripts/publicar_inbox_sync.sql');
    const relatorio = validar({
      'erlmail/scripts/publicar_inbox_sync.sql': sql.replace(
        '15000,',
        '16000,',
      ),
    });
    expect(contem(relatorio.violacoes, 'SQL email.inbox_sync: timeout/retry/idempotência divergem')).toBe(true);
  });

  it('reprova divergência entre as duas cópias do OpenAPI e ausência de CAPABILITY_NOT_PUBLISHED', () => {
    const core = ler('aplicom-core/openapi/applicom-core.v2.yaml');
    const base = ler('aplicom/openapi/applicom-core.v2.yaml');
    expect(core).toBe(base);
    const relatorio = validar({
      'aplicom/openapi/applicom-core.v2.yaml': `${base}\n`,
      'aplicom-core/openapi/applicom-core.v2.yaml': core.replace(
        'CAPABILITY_NOT_PUBLISHED',
        'CAPABILITY_OUTRA',
      ),
    });
    expect(contem(relatorio.violacoes, 'OpenAPI: cópias divergem')).toBe(true);
    expect(contem(relatorio.violacoes, 'CAPABILITY_NOT_PUBLISHED ausente')).toBe(true);
  });

  it('reprova drift de config.ts, .env.example e frontend/config.ts', () => {
    const config = ler('Clinic/backend/src/config.ts');
    const env = ler('Clinic/backend/.env.example');
    const fe = ler('convens/frontend/src/config.ts');
    const relatorio = validar({
      'Clinic/backend/src/config.ts': config
        .replace("appCode: 'APLICOM_CLINIC'", "appCode: 'APLICOM_OUTRO'")
        .replace("intEnv('CLINIC_PORT', 3013", "intEnv('CLINIC_PORT', 3011"),
      'Clinic/backend/.env.example': env
        .replace(/clinic_app/g, 'outra_app')
        .replace('CLINIC_PORT=3013', 'CLINIC_PORT=9999'),
      'convens/frontend/src/config.ts': fe
        .replace("APP_ID = 'APLICOM_CONVENS'", "APP_ID = 'APLICOM_OUTRO'")
        .replace(/3004/g, '9999'),
    });
    expect(contem(relatorio.violacoes, 'porta padrão 3011 diverge do MA (3013)')).toBe(true);
    expect(contem(relatorio.violacoes, "appCode diverge de 'APLICOM_CLINIC'")).toBe(true);
    expect(contem(relatorio.violacoes, "role 'outra_app' diverge do MA ('clinic_app')")).toBe(true);
    expect(contem(relatorio.violacoes, 'porta 9999 diverge do MA (3013)')).toBe(true);
    expect(contem(relatorio.violacoes, "APP_ID diverge de 'APLICOM_CONVENS'")).toBe(true);
    expect(contem(relatorio.violacoes, 'URL padrão na porta 9999 diverge do MA (3004)')).toBe(true);
  });
});

describe('validador único de extensão — rotas, capacidades, eventos e logs', () => {
  it('reprova PREFIXO divergente, rota de app irmão e rota fora do prefixo', () => {
    const rotas = ler('convens/backend/src/server/routes.ts');
    const relatorio = validar({
      'convens/backend/src/server/routes.ts': rotas.replace(
        "const PREFIXO = '/api/v1/convens'",
        "const PREFIXO = '/api/v1/outro'",
      ),
      'convens/backend/src/rota-irma.ts': "export const r = '/api/v1/erlpay/charge';\n",
    });
    expect(contem(relatorio.violacoes, "PREFIXO '/api/v1/outro' diverge do MA")).toBe(true);
    expect(contem(relatorio.violacoes, "prefixo '/api/v1/convens' não declarado no backend")).toBe(true);
    expect(contem(relatorio.violacoes, "rota '/api/v1/erlpay/charge' não pertence")).toBe(true);
    expect(contem(relatorio.violacoes, 'do app erlpay')).toBe(true);
  });

  it('reprova capacidade e evento não declarados em MF/ME', () => {
    const relatorio = validar({
      'convens/backend/src/nao-declarado.ts': [
        "export const a = { capability: 'fantasma.executa' };",
        "export const b = { eventType: 'fantasma.criado' };",
        '',
      ].join('\n'),
    });
    expect(contem(relatorio.violacoes, "capacidade 'fantasma.executa' não declarada em MF")).toBe(true);
    expect(contem(relatorio.violacoes, "evento 'fantasma.criado' não declarado em ME")).toBe(true);
  });

  it('reprova log com dado sensível na janela do console', () => {
    const relatorio = validar({
      'convens/backend/src/log-sensivel.ts': [
        "export function falha(valor: unknown) {",
        "  console.error('erro ao processar', { token: valor });",
        '}',
        '',
      ].join('\n'),
    });
    expect(contem(relatorio.violacoes, '[LOG] convens/backend/src/log-sensivel.ts')).toBe(true);
  });
});

describe('validador único de extensão — base, fronteiras, AIDIA, papéis, eventos e kit', () => {
  it('reprova URL de banco e framework proibido dentro de aplicom/src', () => {
    const relatorio = validar({
      'aplicom/src/vazamento.ts': [
        "export const banco = 'postgres://u:senha@127.0.0.1:5432/db';",
        "export const env = 'DATABASE_URL=segredo';",
        "export const framework = 'fastify';",
        '',
      ].join('\n'),
    });
    expect(contem(relatorio.violacoes, '[BASE] aplicom/src/vazamento.ts: conteúdo proibido na base (URL de banco)')).toBe(true);
    expect(contem(relatorio.violacoes, '[BASE] aplicom/src/vazamento.ts: conteúdo proibido na base (DATABASE_URL literal)')).toBe(true);
    expect(contem(relatorio.violacoes, '[BASE] aplicom/src/vazamento.ts: conteúdo proibido na base (framework HTTP proibido)')).toBe(true);
  });

  it('reprova import cruzado entre apps e segredo no frontend', () => {
    const relatorio = validar({
      'convens/backend/src/import-cruzado.ts':
        "import { main } from '../../../erlpay/backend/src/main.js';\nexport { main };\n",
      'convens/frontend/src/segredo.ts':
        "export const url = 'postgres://u:senha@127.0.0.1:5432/db';\n",
    });
    expect(contem(relatorio.violacoes, '[FRONTEIRA] convens/backend/src/import-cruzado.ts')).toBe(true);
    expect(contem(relatorio.violacoes, '[SEGREDO] convens/frontend/src/segredo.ts')).toBe(true);
  });

  it('reprova SDK, endpoint e variável de segredo de provedor na AIDIA', () => {
    const relatorio = validar({
      'aplicom-aidia/backend/src/provedor.ts': [
        "import OpenAI from 'openai';",
        "const endpoint = 'https://api.openai.com/v1/chat/completions';",
        'const chave = process.env.OPENAI_API_KEY;',
        'export { OpenAI, endpoint, chave };',
        '',
      ].join('\n'),
    });
    expect(contem(relatorio.violacoes, '[AIDIA] aplicom-aidia/backend/src/provedor.ts: fronteira violada (SDK de provedor)')).toBe(true);
    expect(contem(relatorio.violacoes, 'endpoint de provedor')).toBe(true);
    expect(contem(relatorio.violacoes, 'variável de segredo de provedor')).toBe(true);
  });

  it('reprova BYPASSRLS fora do operador do Core e bootstrap sem NOBYPASSRLS', () => {
    const relatorio = validar({
      'convens/backend/drizzle/9999_bypass.sql': 'ALTER ROLE convens_app BYPASSRLS;\n',
      'convens/backend/scripts/bootstrap.ts': '// bootstrap sem conferência\nexport {};\n',
    });
    expect(contem(relatorio.violacoes, 'role convens_app não pode receber BYPASSRLS')).toBe(true);
    expect(contem(relatorio.violacoes, 'bootstrap deve declarar ALTER ROLE convens_app NOBYPASSRLS')).toBe(true);
  });

  it('reprova status e RLS divergentes na tabela email_outbox', () => {
    const sql = ler('convens/backend/drizzle/0002_email_outbox.sql');
    const relatorio = validar({
      'convens/backend/drizzle/0002_email_outbox.sql': sql
        .replace("'publicado'", "'enviado'")
        .replace(/FORCE ROW LEVEL SECURITY/g, 'SELECT 1'),
    });
    expect(contem(relatorio.violacoes, 'status (enviado, falhou, pendente) diverge do ME')).toBe(true);
    expect(contem(relatorio.violacoes, 'convens: email_outbox sem RLS forçada por tenant')).toBe(true);
  });

  it('reprova arquivo obrigatório ausente e SQL sem NOBYPASSRLS no kit', () => {
    const sql = ler('aplicom/kit/backend/drizzle/0001_init.sql');
    const relatorio = validar({
      'aplicom/kit/manifesto-aplicacao.ts': null,
      'aplicom/kit/backend/drizzle/0001_init.sql': sql.replace(
        'ALTER ROLE __ROLE__ NOBYPASSRLS;',
        '-- sem declaração de role',
      ),
    });
    expect(contem(relatorio.violacoes, '[KIT] aplicom/kit/manifesto-aplicacao.ts: arquivo obrigatório do kit ausente')).toBe(true);
    expect(contem(relatorio.violacoes, '[KIT] SQL do kit deve declarar role sem BYPASSRLS')).toBe(true);
  });
});
