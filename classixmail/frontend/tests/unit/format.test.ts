import { describe, expect, it } from 'vitest';
import {
  campanhaEnviada, destinatarioOptOut, dominioVerificado, formatarData,
  rotuloStatusCampanha, rotuloStatusDominio, rotuloStatusEnvio,
  rotuloStatusTemplate, templateAprovado,
} from '../../src/ui/format.js';

describe('formatação de apresentação', () => {
  it('não inventa data para valor ausente ou inválido', () => {
    expect(formatarData(null)).toBe('—');
    expect(formatarData('não é data')).toBe('—');
  });

  it('traduz rótulos de domínio, template, campanha e envio', () => {
    expect(rotuloStatusDominio('verified')).toBe('Verificado');
    expect(rotuloStatusTemplate('approved')).toBe('Aprovado');
    expect(rotuloStatusCampanha('scheduled')).toBe('Agendada');
    expect(rotuloStatusEnvio('sent')).toBe('Enviado');
    expect(rotuloStatusEnvio(null)).toBe('Pendente');
  });

  it('reconhece situações publicadas pelo backend', () => {
    expect(dominioVerificado({
      id: 'd', domain: 'exemplo.com', status: 'verified', verifiedAt: null,
    })).toBe(true);
    expect(templateAprovado({
      id: 't', name: 'n', subject: 's', body: 'b', status: 'approved',
    })).toBe(true);
    expect(campanhaEnviada({
      id: 'c', name: 'n', mailboxId: 'm', domainId: 'd', templateId: 't',
      status: 'sent',
    })).toBe(true);
    expect(destinatarioOptOut({
      id: 'r', campaignId: 'c', email: 'a@exemplo.com', optOut: true,
    })).toBe(true);
  });
});
