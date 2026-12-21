import { describe, expect, it } from 'vitest';
import {
  METADADO_PLANO_COTA, publicarResposta, responderManual, TOPICOS_MANUAL,
} from '../../src/core/conhecimento.js';

describe('ERLy — manual de uso do ecossistema', () => {
  it('cobre a hierarquia canônica e os aplicativos do catálogo oficial', () => {
    const apps = TOPICOS_MANUAL.map((topico) => topico.app
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
    const esperados = [
      'rcafacil', 'classixmail', 'classixpay', 'convens', 'classixquesty',
      'classixpresto', 'oficina', 'iavendai', 'webnetshop', 'entregas', 'erly', 'clinic',
    ];
    for (const app of esperados) {
      expect(apps.some((valor) => valor.includes(app))).toBe(true);
    }
    const hierarquia = TOPICOS_MANUAL.find((topico) => topico.id === 'hierarquia');
    expect(hierarquia?.resumo).toContain('6 Base');
    expect(hierarquia?.resumo).toContain('12 aplicações filhas');
    expect(hierarquia?.resumo).toContain('entregas');
    expect(hierarquia?.resumo).toContain('APLICOM CLINIC');
    expect(hierarquia?.resumo).not.toContain('aguardam definição de enquadramento');
    expect(hierarquia?.resumo).toContain('não existe categoria orquestrador');
    const ecossistema = TOPICOS_MANUAL.find((topico) => topico.id === 'ecossistema');
    expect(ecossistema?.resumo).not.toContain('12º aplicativo');
    const clinic = TOPICOS_MANUAL.find((topico) => topico.id === 'clinic');
    expect(clinic?.resumo).toContain('12ª aplicação filha');
    expect(clinic?.resumo).not.toContain('aguarda definição');
    expect(clinic?.resumo).not.toContain('12º aplicativo');
    const aidia = TOPICOS_MANUAL.find((topico) => topico.id === 'aidia');
    expect(aidia?.resumo).toContain('6ª Base');
    expect(aidia?.resumo).toContain('governança de IA');
    expect(aidia?.resumo).not.toContain('aplicação filha');
    expect(TOPICOS_MANUAL.every((topico) => topico.fonte.length > 0)).toBe(true);
  });

  it('responde com fonte e modo determinístico', () => {
    const primeira = responderManual('Como funciona a AIDIA?');
    const segunda = responderManual('Como funciona a AIDIA?');
    expect(primeira).toEqual(segunda);
    expect(primeira.situacao).toBe('fundamentado');
    expect(primeira.modo).toBe('consulta_oficial');
    expect(primeira.texto).toContain('AIDIA');
    expect(primeira.fontes.length).toBeGreaterThan(0);
  });

  it('não inventa resposta sem fundamento documental', () => {
    const resposta = responderManual('xyzqwert');
    expect(resposta.situacao).toBe('sem_fundamento');
    expect(resposta.texto).toContain('Não vou inventar');
  });

  it('usa o contexto autorizado do tenant com origem declarada e ordem fixa', () => {
    const contexto = [
      { origem: 'zeta', trecho: 'Trecho Z' },
      { origem: 'alfa', trecho: 'Trecho A' },
    ];
    const resposta = responderManual('Como funciona o isolamento por tenant?', contexto);
    expect(resposta.texto.indexOf('alfa: Trecho A'))
      .toBeLessThan(resposta.texto.indexOf('zeta: Trecho Z'));
    expect(resposta.fontes).toContain('alfa');
    expect(resposta.fontes).toContain('zeta');
    expect(responderManual('Explique o sistema', contexto))
      .toEqual(responderManual('Explique o sistema', contexto));
  });

  it('remove fontes e situação de fundamento quando a saída é bloqueada', () => {
    const manual = responderManual('Como funciona a AIDIA?');
    const bloqueada = publicarResposta(manual, true);
    expect(bloqueada.situacao).toBe('bloqueado_pela_politica');
    expect(bloqueada.fontes).toEqual([]);
    expect(bloqueada.texto).not.toContain('AIDIA');
    expect(publicarResposta(manual, false)).toEqual(manual);
  });

  it('expõe metadado de plano e cota sem valores e sem leitura da AIDIA', () => {
    expect(METADADO_PLANO_COTA.plano).toBeNull();
    expect(METADADO_PLANO_COTA.cota).toBeNull();
    expect(METADADO_PLANO_COTA.situacao).toBe('nao_publicado_nesta_fatia');
    expect(METADADO_PLANO_COTA.fontes.length).toBeGreaterThan(0);
  });

  it('não afirma fora da fonte declarada que o ERLy consulta a AIDIA diretamente', () => {
    const aidia = TOPICOS_MANUAL.find((topico) => topico.id === 'aidia');
    const custo = TOPICOS_MANUAL.find((topico) => topico.id === 'custo');
    expect(aidia?.resumo).not.toContain('ERLy consulta');
    expect(custo?.resumo).not.toContain('fase final');
  });
});
