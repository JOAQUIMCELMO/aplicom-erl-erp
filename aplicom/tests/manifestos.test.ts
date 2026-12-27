import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ALIASES_APLICATIVOS,
  APLICATIVOS_OFICIAIS,
  CAPACIDADES_UNIVERSAIS,
  COMPONENTES_BASE,
  DEPENDENCIAS_APLICATIVOS,
  PERFIL_BASE_AIDIA,
  PERFIS_APLICATIVOS,
} from '../src/index.js';
import {
  MANIFESTOS_APLICACOES,
  ORDEM_PERFIS,
  obterManifestoAplicacao,
} from '../src/motor/manifestos/aplicacoes/indice.js';
import { DEPENDENCIAS_MANIFESTADAS } from '../src/motor/manifestos/dependencias.js';
import { MANIFESTOS_EVENTOS } from '../src/motor/manifestos/eventos/indice.js';
import {
  MANIFESTOS_FERRAMENTAS,
  obterManifestoFerramenta,
} from '../src/motor/manifestos/ferramentas/indice.js';
import type {
  ConjuntoManifestos,
  ManifestoAplicacao,
  ManifestoFerramenta,
} from '../src/motor/manifestos/tipos.js';
import {
  PORTAS_BASE,
  conjuntoPadraoManifestos,
  derivarCapacidadesUniversais,
  validarDerivados,
  validarManifestos,
} from '../src/extensoes/index.js';

const baseline = JSON.parse(
  readFileSync(new URL('./fixtures/catalogo-baseline.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

function clone<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

function conjunto(): ConjuntoManifestos {
  return clone(conjuntoPadraoManifestos());
}

describe('manifestos MA/MF/ME — equivalência exata ao catálogo congelado', () => {
  it('mantém idênticos os 7 catálogos públicos do motor', () => {
    expect(APLICATIVOS_OFICIAIS).toEqual(baseline.APLICATIVOS_OFICIAIS);
    expect(DEPENDENCIAS_APLICATIVOS).toEqual(baseline.DEPENDENCIAS_APLICATIVOS);
    expect(ALIASES_APLICATIVOS).toEqual(baseline.ALIASES_APLICATIVOS);
    expect(COMPONENTES_BASE).toEqual(baseline.COMPONENTES_BASE);
    expect(PERFIS_APLICATIVOS).toEqual(baseline.PERFIS_APLICATIVOS);
    expect(PERFIL_BASE_AIDIA).toEqual(baseline.PERFIL_BASE_AIDIA);
    expect(CAPACIDADES_UNIVERSAIS).toEqual(baseline.CAPACIDADES_UNIVERSAIS);
  });

  it('publica as quantidades canônicas: 12 apps, 6 Base, 15 universais, 13 dependências, 2 eventos', () => {
    expect(MANIFESTOS_APLICACOES).toHaveLength(12);
    expect(ORDEM_PERFIS).toHaveLength(12);
    expect(COMPONENTES_BASE).toHaveLength(6);
    expect(DEPENDENCIAS_MANIFESTADAS).toHaveLength(13);
    expect(MANIFESTOS_FERRAMENTAS).toHaveLength(16);
    expect(MANIFESTOS_FERRAMENTAS.filter((f) => f.universo === 'universal')).toHaveLength(15);
    expect(MANIFESTOS_FERRAMENTAS.filter((f) => f.universo === 'teste')).toHaveLength(1);
    expect(CAPACIDADES_UNIVERSAIS).toHaveLength(15);
    expect(MANIFESTOS_EVENTOS).toHaveLength(2);
    expect(derivarCapacidadesUniversais(MANIFESTOS_FERRAMENTAS)).toEqual(CAPACIDADES_UNIVERSAIS);
  });

  it('mantém alias legado APLICOM_RCA apenas no MA do RCAFácil', () => {
    expect(ALIASES_APLICATIVOS).toEqual({ APLICOM_RCA: 'APLICOM_RCAFACIL' });
    expect(obterManifestoAplicacao('APLICOM_RCAFACIL')?.aliases).toEqual(['APLICOM_RCA']);
    expect(obterManifestoAplicacao('APLICOM_RCA')).toBeUndefined();
  });

  it('declara a AIDIA somente como 6ª Base, fora dos manifestos de aplicação', () => {
    expect(COMPONENTES_BASE.find((c) => c.codigo === 'APLICOM_AIDIA')?.tipo).toBe('governanca_ia');
    expect(MANIFESTOS_APLICACOES.some((a) =>
      a.codigo === 'APLICOM_AIDIA' || (a.aliases ?? []).includes('APLICOM_AIDIA'))).toBe(false);
    expect(PERFIL_BASE_AIDIA.guardaSegredos).toBe(false);
    expect(PERFIL_BASE_AIDIA.executaCapacidades).toBe(false);
  });

  it('mantém email.version_probe como ferramenta de teste, fora do catálogo universal', () => {
    const sonda = obterManifestoFerramenta('email.version_probe');
    expect(sonda?.universo).toBe('teste');
    expect(sonda?.conector?.codigo).toBe('demo_version_probe');
    expect(CAPACIDADES_UNIVERSAIS.some((c) => c.codigo === 'email.version_probe')).toBe(false);
  });

  it('CLINIC tem especialidades próprias, runtime 3013 e não colide com a porta 3011 da AIDIA', () => {
    const clinic = obterManifestoAplicacao('APLICOM_CLINIC');
    expect(clinic?.especialidades?.length).toBeGreaterThanOrEqual(10);
    expect(clinic?.runtime.portaPadrao).toBe(3013);
    expect(PORTAS_BASE.APLICOM_AIDIA).toBe(3011);
  });

  it('declara status implementada/a_homologar coerente e capacidades a_homologar sem conector', () => {
    const universais = MANIFESTOS_FERRAMENTAS.filter((f) => f.universo === 'universal');
    const implementadas = universais.filter((f) => f.status === 'implementada');
    const aHomologar = universais.filter((f) => f.status === 'a_homologar');
    expect(implementadas.map((f) => f.codigo).sort()).toEqual(['email.inbox_sync', 'email.send']);
    expect(aHomologar).toHaveLength(13);
    for (const ferramenta of aHomologar) expect(ferramenta.conector).toBeNull();
    for (const ferramenta of implementadas) {
      expect(ferramenta.conector).not.toBeNull();
      expect(ferramenta.documentacaoOficial).toBe(true);
      expect(ferramenta.autorizacaoErel).toBe(true);
      expect(ferramenta.conector?.idempotenciaObrigatoria).toBe(true);
    }
  });

  it('o conjunto padrão corrente não tem violação de manifestos nem de derivados', () => {
    expect(validarManifestos(conjuntoPadraoManifestos())).toEqual([]);
    expect(validarDerivados()).toEqual([]);
  });
});

describe('manifestos MA/MF/ME — regras puras do validador', () => {
  it('reprova código duplicado, colisão com componente da Base e AIDIA como app', () => {
    const c = conjunto();
    const apps = c.aplicacoes as ManifestoAplicacao[];
    apps.push(clone(apps[0]));
    apps[1].codigo = 'APLICOM_CORE';
    apps[2].codigo = 'APLICOM_AIDIA';
    const violacoes = validarManifestos(c);
    expect(violacoes.some((v) => v.includes('código de aplicação duplicado'))).toBe(true);
    expect(violacoes.some((v) => v.includes('colide com componente da Base'))).toBe(true);
  });

  it('reprova colisão de porta, prefixo HTTP e banco entre apps ou com a Base', () => {
    const c = conjunto();
    const apps = c.aplicacoes as ManifestoAplicacao[];
    apps[0].runtime.portaPadrao = 3011;
    apps[1].runtime.portaPadrao = apps[2].runtime.portaPadrao;
    apps[3].runtime.prefixoHttp = '/api/v1/auth';
    apps[4].runtime.prefixoHttp = apps[5].runtime.prefixoHttp;
    apps[6].runtime.banco = apps[7].runtime.banco;
    const violacoes = validarManifestos(c).join('\n');
    expect(violacoes).toContain('colide com a Base APLICOM_AIDIA');
    expect(violacoes).toContain('porta');
    expect(violacoes).toContain('colide com o Core');
    expect(violacoes).toContain('prefixo');
    expect(violacoes).toContain('banco');
  });

  it('reprova particularidade fora do backend do app e app sem backend/banco próprios', () => {
    const c = conjunto();
    const apps = c.aplicacoes as ManifestoAplicacao[];
    apps[0].particularidades = [{
      nome: 'Regra local',
      isolamento: 'outro' as 'backend_do_aplicativo',
      descricao: 'x',
    }];
    apps[0].backendProprio = false;
    apps[0].bancoProprio = false;
    const violacoes = validarManifestos(c).join('\n');
    expect(violacoes).toContain('particularidade');
    expect(violacoes).toContain('backendProprio');
  });

  it('reprova MF implementada sem documentação, autorização, conector ou idempotência', () => {
    const c = conjunto();
    const ferramentas = c.ferramentas as ManifestoFerramenta[];
    const send = ferramentas.find((f) => f.codigo === 'email.send')!;
    send.documentacaoOficial = false;
    send.autorizacaoErel = false;
    send.conector!.timeoutMs = 15_001;
    send.conector!.tentativas = 0;
    send.conector!.backoffMs = -1;
    send.conector!.idempotenciaObrigatoria = false;
    const violacoes = validarManifestos(c).join('\n');
    expect(violacoes).toContain('documentacaoOficial');
    expect(violacoes).toContain('autorizacaoErel');
    expect(violacoes).toContain('timeoutMs');
    expect(violacoes).toContain('tentativas');
    expect(violacoes).toContain('backoffMs');
    expect(violacoes).toContain('idempotenciaObrigatoria');
  });

  it('reprova a_homologar com conector e implementada sem conector', () => {
    const c = conjunto();
    const ferramentas = c.ferramentas as ManifestoFerramenta[];
    const homologar = ferramentas.find((f) => f.status === 'a_homologar')!;
    homologar.conector = {
      codigo: 'x_conector', versao: '1.0.0', operacao: 'x',
      timeoutMs: 100, tentativas: 1, backoffMs: 0, idempotenciaObrigatoria: true,
    };
    const send = ferramentas.find((f) => f.codigo === 'email.send')!;
    send.conector = null;
    const violacoes = validarManifestos(c).join('\n');
    expect(violacoes).toContain('a_homologar não pode declarar conector');
    expect(violacoes).toContain('implementada exige conector declarado');
  });

  it('reprova evento com produtor inválido e dependência com origem/destino inválidos', () => {
    const c = conjunto();
    const eventos = c.eventos as Array<{ produtor: string; contrato: string }>;
    eventos[0].produtor = 'APP_FANTASMA';
    eventos[0].contrato = '/absoluto';
    const deps = c.dependencias as Array<{ origem: string; destino: string }>;
    deps[0].origem = 'APLICOM_INEXISTENTE';
    deps[1].destino = 'TAMBEM_INEXISTENTE';
    const violacoes = validarManifestos(c).join('\n');
    expect(violacoes).toContain('produtor inválido');
    expect(violacoes).toContain('caminho relativo');
    expect(violacoes).toContain('origem não é aplicação');
    expect(violacoes).toContain('destino não é aplicação');
  });

  it('reprova ordem de perfis incompleta e duplicada', () => {
    const c = conjunto();
    (c.ordemPerfis as string[]).pop();
    (c.ordemPerfis as string[]).push(c.ordemPerfis[0]);
    const violacoes = validarManifestos(c).join('\n');
    expect(violacoes).toContain('duplicada');
    expect(violacoes).toContain('ausente da ordem de perfis');
  });
});
