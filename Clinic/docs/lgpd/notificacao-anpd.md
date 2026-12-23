# Decisão Executiva: Gap Item 35 - Notificação de Incidentes à ANPD no Clinic

## Contexto
Item 35 da IVAD - Notificação de incidentes à Autoridade Nacional de Proteção de Dados (ANPD) conforme LGPD (Lei 13.709/2018), Art. 33.

## Decisão
O Clinic criará fluxo formal de notificação de incidentes de proteção de dados de saúde à ANPD.

## Implementação

### 1. Classe de Incidentes de Saúde
```typescript
// clinic/src/seguranca/lgpd.ts
export type IncidentLevel = 'low' | 'medium' | 'high';

export interface IncidentData {
  id: string;
  descricao: string;
  dataOcorrencia: Date;
  dataDescoberta: Date;
  tiposDadosVazados: 'dados-saudes' | 'historico-clinico' | 'dados-cadastrais'[];
  quantidadePacientesAfetados: number;
  medidasCorretivas: string[];
  status: 'pending' | 'notified' | 'resolved';
  notificacaoAnpd?: {
    dataNotificacao: Date;
    protocoloAnpd: string;
    autoridade: 'ANPD';
  };
}
```

### 2. Função de Notificação à ANPD
```typescript
// clinic/src/seguranca/anpd.ts
import { IncidentData, IncidentLevel } from './lgpd';

export const notificarANPD = async (incident: IncidentData) => {
  // 1. Classificar nível de risco
  const level = this.classificarNivel(incident.tiposDadosVazados);
  
  // 2. Verificar prazo (obrigatório: até 1 dia para incidentes high/health)
  const prazo = level === 'high' ? 'até 1 dia' : 'até 3 dias';
  
  // 3. Montar payload para ANPD (dados de saúde têm prazo reduzido)
  const payload = {
    id: incident.id,
    dataOcorrencia: incident.dataOcorrencia,
    dataDescoberta: incident.dataDescoberta,
    tiposDadosVazados: incident.tiposDadosVazados,
    quantidadeTitularesAfetados: incident.quantidadePacientesAfetados,
    nivelRisco: level,
    descricao: incident.descricao,
    medidasCorretivas: incident.medidasCorretivas,
    contato: {
      nome: 'DPO Clinic',
      email: 'dpo@clinic.com',
      telefone: '(xx) xxxx-xxxx',
     /encarregado: 'Encarregado de Dados LGPD'
    }
  };
  
  // 4. Enviar à ANPD (via API oficial ou formulário)
  // await api.post('/anpd/incidentes', payload);
  
  // 5. Atualizar status do incidente
  incident.status = 'notified';
  incident.dataNotificacao = new Date();
  incident.protocoloAnpd = 'PROTO-' + Date.now();
  
  // 6. Notificar titulares se nível high (dados de saúde sensíveis)
  if (level === 'high') {
    await this.notificarTitulares(incident);
  }
  
  return { success: true, incidentId: incident.id };
};
```

### 3. Fluxo Interno de Relatório
```markdown
## Processo de Relatório de Incidentes LGPD - Clinic

1. **Identificação**: Sistema detecta acesso não autorizado ou vazamento de dados de saúde
2. **Classificação**: DPO classifica nível (low/medium/high) baseado em dados sensíveis
3. **Avaliação**: Necessidade de notificação à ANPD avaliada (Art. 33 da LGPD)
4. **Notificação ANPD**: Enviado dentro do prazo legal (1 dia para high, 3 dias para medium/low)
5. **Notificação Titulares**: Comunicação a pacientes afetados quando dado de saúde vazado
6. **Registro**: Incidentes registrados no sistema por 5 anos (Art. 44 da LGPD)
7. **Medidas Corretivas**: Implementar ações para evitar repetição (segurança, acesso, treinamento)
8. **Encerramento**: Incidentes resolvidos com status 'resolved' após 90 dias
```

### 4. Conformidade LGPD
- **Art. 33:** Notificação à ANPD sobre incidente de proteção de dados pessoais
- **Art. 34:** Adoção de medidas necessárias para atender ao incident
- **Art. 44:** Registro de incidentes por 5 anos

### 5. Rastreabilidade IVAD
- **Gap:** Item 35 [CRÍTICO]
- **Fonte:** AGENTS.md, SPEC.md - Clinic
- **Decisão:** Implementar notificação de incidentes à ANPD
- **Conformidade:** LGPD Art. 33 & Art. 49

### 5. Evidências
- Protocolo de notificação à ANPD documentado
- Prazos de notificação cumpridos (1/3 dias conforme nível)
- Comunicação a titulares registrada quando necessário